package uz.anncorp.smeta.feature.naryad

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.db.OutboxState

class NaryadImzoTest {
    private fun j(s: String) = Json.parseToJsonElement(s)
    private val javob = j("""{"ok":true,"natija":{"ok":true,"kerak":["master","brigadir"],
      "qatorlar":[
        {"naryad_id":2,"rol":"master","imzolandi":"2026-12-30T10:00:00Z","ozgargan":false,"yaroqli":true},
        {"naryad_id":3,"rol":"master","imzolandi":"2026-12-30T10:00:00Z","ozgargan":true,"yaroqli":false},
        {"naryad_id":4,"rol":"master","imzolandi":"2026-12-30T10:00:00Z","ozgargan":false,"yaroqli":false},
        {"naryad_id":5,"rol":"master","imzolandi":"2026-12-30T10:00:00Z","ozgargan":false,"yaroqli":false}],
      "naryadlar":[
        {"id":1,"raqam":"N-1","usta_nom":"A","brigada":"1-brigada","holat":"bajarildi","ishlar":"Beton","versiya":7,"boshqa_brigadirniki":true,"satrlar":[{"nom":"Beton","birlik":"m3","kat":"ЧЕЛ","hajm":12.5},{"nom":"Kran","birlik":"mash-soat","kat":"МАШ","hajm":null}]},
        {"id":2,"raqam":"N-2","usta_nom":"A","holat":"bajarildi","versiya":1},
        {"id":3,"raqam":"N-3","usta_nom":"A","holat":"bajarildi","versiya":2},
        {"id":4,"raqam":"N-4","usta_nom":"A","holat":"bajarildi","versiya":3},
        {"id":5,"raqam":"N-5","usta_nom":"A","holat":"qabul","versiya":3}]}}""")

    @Test fun master_sees_unsigned_changed_and_invalid_orders_only() {
        val r = parseImzoRoyxat(javob)!!
        val l = imzoKutilgan(r, ORIN_USTA)
        assertEquals(listOf(1L, 3L, 4L), l.map { it.naryad.id })               // 2 is signed; 5 is already accepted, an old rule applies there
        assertEquals(listOf(false, true, true), l.map { it.qayta })
        assertEquals(12.5, l[0].naryad.satrlar[0].hajm!!, 0.0)
        assertNull("unknown volume is not zero", l[0].naryad.satrlar[1].hajm)
    }

    @Test fun brigade_leader_does_not_see_another_leaders_order() {
        assertEquals(listOf(2L, 3L, 4L, 5L), imzoKutilgan(parseImzoRoyxat(javob)!!, ORIN_BRIGADIR).map { it.naryad.id })
    }

    @Test fun who_signs_in_which_place() {
        assertEquals(ORIN_USTA, imzoOrni("usta")); assertEquals(ORIN_BRIGADIR, imzoOrni(" Brigadir "))
        listOf("prorab", "boss", "admin", "pto", "omborchi", null).forEach { assertNull("$it", imzoOrni(it)) }
    }

    @Test fun payload_carries_the_version_the_person_saw() {
        val p = imzoPayload(9, 1, ORIN_USTA, 7, "op-1").jsonObject
        assertEquals("maydon_naryad_imzo_v1", p["amal"]!!.jsonPrimitive.content); assertEquals("7", p["versiya"]!!.jsonPrimitive.content)
        assertEquals("op-1", p["operation_id"]!!.jsonPrimitive.content)
        assertFalse("versiya" in imzoPayload(9, 1, ORIN_USTA, null, "op-1"))   // old database has no version parameter
    }

    @Test fun a_signature_in_the_queue_is_not_asked_again_and_a_refusal_shows_its_reason() {
        val r = parseImzoRoyxat(javob)!!
        fun nav(holat: String, info: String?) = imzoNavbatdan("op", AMAL_NARYAD_IMZO, imzoPayload(9, 1, ORIN_USTA, 7, "op").toString(), holat, info, "matn")!!
        val kut = imzoKutilgan(r, ORIN_USTA, listOf(nav(OutboxState.PENDING, null)))
        assertTrue(kut.first { it.naryad.id == 1L }.navbat!!.kutmoqda); assertEquals(2, imzoSoni(kut))
        val rad = imzoKutilgan(r, ORIN_USTA, listOf(nav(OutboxState.FAILED, """{"kod":"STALE_VERSION"}""")))
        assertEquals(3, imzoSoni(rad)); assertEquals("STALE_VERSION", rad.first { it.naryad.id == 1L }.navbat!!.kod)
        assertEquals("Naryad siz ko‘rgandan keyin o‘zgargan. Yangi hajmni ko‘rib, qayta imzolang.", imzoXatoKaliti("STALE_VERSION"))
        // The other place's queue entry is not mine.
        assertNull(imzoKutilgan(r, ORIN_BRIGADIR, listOf(nav(OutboxState.PENDING, null))).firstOrNull { it.navbat != null })
        assertNull(imzoNavbatdan("op", AMAL_NARYAD_USTA, "{}", OutboxState.PENDING, null, null))
    }

    @Test fun a_delivered_signature_hides_the_row_until_the_volumes_change() {
        val r = parseImzoRoyxat(javob)!!
        fun yetdi(v: Int) = imzoNavbatdan("op", AMAL_NARYAD_IMZO, imzoPayload(9, 1, ORIN_USTA, v, "op").toString(), OutboxState.DONE, null, null)!!
        assertTrue(imzoKutilgan(r, ORIN_USTA, listOf(yetdi(7))).none { it.naryad.id == 1L })
        assertTrue("signed version 6, now it is 7", imzoKutilgan(r, ORIN_USTA, listOf(yetdi(6))).any { it.naryad.id == 1L })
    }

    @Test fun foreman_sees_what_is_missing_before_acceptance() {
        val r = parseImzoRoyxat(javob)
        assertEquals(listOf(ImzoHolat.YOQ, ImzoHolat.YOQ), qabulImzolari(r, 1)!!.map { it.second })
        assertEquals(listOf(ImzoHolat.BOR, ImzoHolat.YOQ), qabulImzolari(r, 2)!!.map { it.second })
        assertEquals("30.12.2026", qabulImzolari(r, 2)!!.first().third)
        assertEquals(ImzoHolat.ESKIRGAN, qabulImzolari(r, 3)!!.first().second)
    }

    @Test fun times_are_shown_in_tashkent() {
        assertEquals("31.12.2026 02:30", toshkentVaqti("2026-12-30T21:30:00Z")); assertEquals("31.12.2026 02:30", toshkentVaqti("2026-12-30 21:30:00.123+00"))
        assertEquals("kecha", toshkentVaqti("kecha"))
    }

    @Test fun small_firm_and_old_server_show_no_signature_block() {
        assertNull(qabulImzolari(null, 1))
        assertNull(qabulImzolari(parseImzoRoyxat(j("""{"ok":true,"natija":{"ok":true,"qatorlar":[],"naryadlar":[],"kerak":[]}}""")), 1))
        val eski = parseImzoRoyxat(j("""{"ok":true,"natija":{"ok":true,"qatorlar":[]}}"""))!!
        assertNull(eski.naryadlar); assertNull(eski.kerak); assertNull(qabulImzolari(eski, 1))
    }

    @Test fun an_unreadable_answer_is_not_an_empty_list() {
        listOf("""{"ok":false,"code":"FUNKSIYA_YOQ"}""", """{"ok":true,"natija":{"ok":false,"code":"DOIRA_YOQ"}}""", """{"ok":true,"natija":{"ok":true}}""", "[]").forEach { assertNull(it, parseImzoRoyxat(j(it))) }
    }
}
