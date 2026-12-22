package uz.anncorp.smeta.feature.hse

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.maydon.MAYDON_KALITLARI
import uz.anncorp.smeta.feature.maydon.MaydonAmal
import uz.anncorp.smeta.feature.maydon.maydonAmallari

/** Synthetic data only. Expected values are hand-computed from the site's rules (`frontend/src/lib/hse/hisob.ts`). */
class HseContractTest {
    private fun j(s: String) = Json.parseToJsonElement(s)
    private fun y(id: Long, kadr: Long, tur: String, sana: String, bekor: Boolean = false) = HseYozuv(id, kadr, 7, tur, sana, "Ali", null, bekor)

    @Test fun readBodyIsTheSitesRequest() {
        assertEquals(j("""{"soro":"hr_hse_royxat_v1","kompaniya_id":5}"""), royxatBody(5, null))
        assertEquals(j("""{"soro":"hr_hse_royxat_v1","kompaniya_id":5,"obyekt_id":7}"""), royxatBody(5, 7))
    }

    @Test fun writeBodyIsTheSitesRequest() {
        val b = yozBody(5, 7, "takroriy", "2026-12-20", "  Ali Valiyev ", " ", listOf(3, 4, 3), "00000000-0000-4000-8000-000000000001")
        assertEquals(j("""{"amal":"hse_instruktaj_yoz_v1","kompaniya_id":5,"obyekt_id":7,"tur":"takroriy","sana":"2026-12-20","instruktor":"Ali Valiyev","mavzu":null,"kadr_ids":[3,4],"operation_id":"00000000-0000-4000-8000-000000000001"}"""), b)
        assertEquals("Mavzu", yozBody(5, 7, "kirish", "2026-12-20", "Ali", " Mavzu ", listOf(1), "x")["mavzu"]!!.jsonPrimitive.content)
        assertEquals(1, yozBody(5, 7, "kirish", "2026-12-20", "Ali", null, listOf(1), "x")["kadr_ids"]!!.jsonArray.size)
    }

    @Test fun parsesOnlyTheExpectedShape() {
        assertNull(parseHse(j("""{"ok":false,"error":"x"}"""), false))
        assertNull(parseHse(j("""{"ok":true,"natija":{"obyektlar":{}}}"""), false))
        assertNull(parseHse(j("""{"ok":true,"natija":{"obyektlar":[]}}"""), true)) // object asked: people + records must be arrays
        val r = parseHse(j("""{"ok":true,"natija":{"obyektlar":[{"id":7,"nom":"Korpus A"},{"id":0,"nom":"bad"},{"nom":"no id"}],
            "odamlar":[{"kadr_id":3,"ism":"Odam Bir","lavozim":null,"dan":"2026-01-01","gacha":"2026-02-31"},{"kadr_id":4}],
            "yozuvlar":[{"id":1,"kadr_id":3,"obyekt_id":7,"tur":"takroriy","sana":"2026-06-01","instruktor":"Ali","bekor":false},
                        {"id":2,"kadr_id":3,"obyekt_id":7,"tur":"boshqa","sana":"2026-06-01"},{"id":3,"kadr_id":3,"obyekt_id":7,"tur":"kirish","sana":"2026-13-01"}]}}"""), true)!!
        assertEquals(listOf(HseObyekt(7, "Korpus A")), r.obyektlar)
        assertEquals(listOf(HseOdam(3, "Odam Bir", null, "2026-01-01", null)), r.odamlar) // 31 Feb is not a date
        assertEquals(listOf(1L), r.yozuvlar!!.map { it.id })
        assertEquals(listOf(HseObyekt(7, "A")), parseHse(j("""{"ok":true,"natija":{"obyektlar":[{"id":"7","nom":" A "}]}}"""), false)!!.obyektlar)
    }

    @Test fun statusNeverInventsADeadline() {
        val bugun = "2026-12-22"
        // No record -> «no data», not overdue.
        assertEquals(HseHolat.YOQ, odamHolati(3, emptyList(), bugun, 3).holat)
        // Record but no period -> not computed.
        assertEquals(HseHolat.DAVR_YOQ, odamHolati(3, listOf(y(1, 3, "takroriy", "2026-06-01")), bugun, null).holat)
        // 2026-06-01 + 3 months = 2026-09-01 < today -> overdue.
        odamHolati(3, listOf(y(1, 3, "takroriy", "2026-06-01")), bugun, 3).let { assertEquals(HseHolat.OTGAN, it.holat); assertEquals("2026-09-01", it.keyingi) }
        // 2026-10-01 + 3 = 2027-01-01, within 14 days of 2026-12-22 (limit 2027-01-05) -> due soon.
        assertEquals(HseHolat.YAQIN, odamHolati(3, listOf(y(1, 3, "birlamchi", "2026-10-01")), bugun, 3).holat)
        // 2026-10-10 + 3 = 2027-01-10 > 2027-01-05 -> fine.
        assertEquals(HseHolat.JOYIDA, odamHolati(3, listOf(y(1, 3, "birlamchi", "2026-10-10")), bugun, 3).holat)
        // A cancelled newer record does not count; «kirish» / «maqsadli» do not restart the period.
        val h = odamHolati(3, listOf(y(1, 3, "takroriy", "2026-06-01"), y(2, 3, "takroriy", "2026-12-01", bekor = true), y(3, 3, "maqsadli", "2026-12-10"), y(4, 3, "kirish", "2026-01-10")), bugun, 3)
        assertEquals(HseHolat.OTGAN, h.holat); assertEquals(1L, h.asos!!.id); assertEquals(3L, h.oxirgi!!.id); assertTrue(h.kirishBor)
        // Month end is clipped: 31 Jan + 1 month = 28 Feb (2027 is not a leap year).
        assertEquals("2027-02-28", oyQosh("2027-01-31", 1))
    }

    @Test fun dueSelectionAndPeriodField() {
        val odamlar = listOf(HseOdam(3, "A", null, null, null), HseOdam(4, "B", null, null, null), HseOdam(5, "C", null, null, null))
        val yz = listOf(y(1, 3, "takroriy", "2026-06-01"), y(2, 4, "takroriy", "2026-12-01"))
        assertEquals(setOf(3L), kerakIdlar(odamlar, yz, "2026-12-22", 3))
        assertEquals(emptySet<Long>(), kerakIdlar(odamlar, yz, "2026-12-22", null))
        assertNull(davrOyOqi("")); assertNull(davrOyOqi("0")); assertNull(davrOyOqi("61")); assertNull(davrOyOqi("2.5")); assertEquals(6, davrOyOqi(" 6 "))
        // Assigned from 2027-01-01: outside December 2026. Assigned until 2026-12-01: overlaps December.
        assertFalse(davrdaMi(HseOdam(1, "A", null, "2027-01-01", null), "2026-12-01", "2026-12-31"))
        assertTrue(davrdaMi(HseOdam(1, "A", null, null, "2026-12-01"), "2026-12-01", "2026-12-31"))
        assertFalse(davrdaMi(HseOdam(1, "A", null, null, "2026-11-30"), "2026-12-01", "2026-12-31"))
    }

    @Test fun sendRulesMatchTheSite() {
        val b = "2026-12-22"
        assertEquals("Avval obyektni tanlang.", yozishSababi(false, null, setOf(1), "Ali", b, b))
        assertEquals("Kamida bitta xodimni belgilang.", yozishSababi(false, 7, emptySet(), "Ali", b, b))
        assertEquals("Instruktaj o‘tkazgan odamning ismini yozing.", yozishSababi(false, 7, setOf(1), " A ", b, b))
        assertEquals("Instruktaj sanasi kelajakda bo‘lishi mumkin emas.", yozishSababi(false, 7, setOf(1), "Ali", "2026-12-23", b))
        assertTrue(yozishSababi(true, 7, setOf(1), "Ali", b, b)!!.startsWith("Mehnat muhofazasi bazasi"))
        assertNull(yozishSababi(false, 7, setOf(1), "Ali", b, b))
    }

    @Test fun businessRejectionBecomesAVisibleFailure() {
        assertEquals(200, hseNatijasi(ApiResult(200, j("""{"ok":true,"soni":2}"""))).status)
        // `{ok:true}` only — accepted, like the site (`r.ok && r.code == null`).
        assertEquals(200, hseNatijasi(ApiResult(200, j("""{"ok":true}"""))).status)
        hseNatijasi(ApiResult(200, j("""{"ok":true,"code":"KADR_OBYEKTDA_EMAS"}"""))).let { assertEquals(422, it.status); assertEquals("KADR_OBYEKTDA_EMAS", it.code) }
        hseNatijasi(ApiResult(200, j("""{"ok":false,"error":"Could not find the function t2_hr_hse_instruktaj_yoz_v1"}"""))).let { assertEquals(422, it.status); assertTrue(hseQollanmagan(it.code)) }
        assertEquals(0, hseNatijasi(ApiResult(0, null)).status) // network: retried, untouched
        assertEquals(503, hseNatijasi(ApiResult(503, null)).status)
        assertEquals("Tanlangan xodimlardan biri bu obyektga biriktirilmagan.", hseXatoKaliti("KADR_OBYEKTDA_EMAS"))
        assertEquals("Rad etildi", hseXatoKaliti("SOMETHING_NEW"))
    }

    @Test fun queuedRowIsReadBack() {
        val body = yozBody(5, 7, "kirish", "2026-12-20", "Ali", null, listOf(3, 4), "op1").toString()
        val n = hseNavbatdan("op1", KIND_HSE, body, OutboxState.PENDING, null)!!
        assertEquals(setOf(3L, 4L), n.kadrIds); assertEquals(7L, n.obyektId); assertTrue(n.yuborilmagan); assertFalse(n.radEtilgan)
        assertTrue(hseNavbatdan("op1", KIND_HSE, body, OutboxState.FAILED, "X")!!.radEtilgan)
        assertNull(hseNavbatdan("op1", "yt_yoz", body, OutboxState.PENDING, null))
        assertNull(hseNavbatdan("op1", KIND_HSE, "not json", OutboxState.PENDING, null))
    }

    @Test fun everyShownTextHasRussianAndEnglish() {
        val yoq = (HSE_KALITLARI + MAYDON_KALITLARI).distinct().filter { !SiteI18n.has(it, Lang.Ru) || !SiteI18n.has(it, Lang.En) }
        assertTrue("site-i18n da tarjimasi yo'q: $yoq", yoq.isEmpty())
        assertTrue(INSTRUKTAJ_TURLARI.all { it in INSTRUKTAJ_NOMI })
        assertFalse(SiteI18n.t("Mehnat muhofazasi", Lang.Ru) == "Mehnat muhofazasi")
    }

    @Test fun siteActionsFollowRoleAndModules() {
        val hammasi = setOf("fakt", "foto", "ombor", "aosr", "haydovchi", "jarvis")
        val prorab = maydonAmallari("prorab", hammasi)
        assertEquals(MaydonAmal.KUTILMOQDA, prorab.first()); assertEquals(MaydonAmal.BILDIRISH, prorab.last())
        assertEquals(listOf(MaydonAmal.FAKT, MaydonAmal.FOTO, MaydonAmal.JURNAL, MaydonAmal.HSE, MaydonAmal.ZAYAVKA), prorab.subList(1, 6))
        assertEquals(MaydonAmal.AOSR, maydonAmallari("pto", hammasi)[1])
        assertEquals(MaydonAmal.KIRIM, maydonAmallari("omborchi", hammasi)[1])
        assertFalse(MaydonAmal.HSE in maydonAmallari("omborchi", hammasi))
        // Module hidden by the hub gate -> no button (no grey tile).
        assertFalse(MaydonAmal.FAKT in maydonAmallari("prorab", setOf("foto")))
        assertEquals(listOf(MaydonAmal.KUTILMOQDA, MaydonAmal.BILDIRISH), maydonAmallari(null, emptySet()))
        assertEquals(prorab, prorab.distinct())
    }
}
