package uz.anncorp.smeta.feature.omborasbob

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.db.OutboxState

class OmborAsbobTest {
    private fun j(s: String) = Json.parseToJsonElement(s)
    private fun a(id: Long, omborda: Int, otgan: Boolean? = null) = OmborAsbob(id, "Drel", null, false, "шт", omborda, 0, 0, otgan, null)
    private fun q(asbob: Long, kadr: Long, soni: Int, obyekt: Long? = 5, kech: Int = 0, ism: String = "K$kadr") = AsbobQolda(asbob, "Drel", null, "шт", kadr, ism, null, obyekt, null, soni, null, null, kech)
    private val bugun = "2026-12-31"
    private val b = Berish(mapOf(1L to "2"), 7, 5, bugun)
    private fun nav(harakat: String, yuk: kotlinx.serialization.json.JsonObject, holat: String = OutboxState.PENDING) = asbobNavbatdan("x", KIND_OMBOR_ASBOB, asbobYozBody(9, 3, harakat, yuk, "x").toString(), holat, null, null)!!

    @Test fun lists_are_read_as_the_server_sends_them() {
        val r = parseAsboblar(j("""{"ok":true,"bugun":"2026-12-31","jami":3,"xulosa":{},"qatorlar":[
          {"id":1,"nom":"Drel","inv_raqam":"A-7","hisob_turi":"dona","birlik":"шт","soni":{"jami":1,"ombor":1,"kadr":0},"kimda":[],"qiyoslash_otgan":null},
          {"id":2,"nom":"Nivelir","hisob_turi":"dona","soni":{"ombor":0,"kadr":1},"qiyoslash_otgan":true,"qiyoslash_muddat":"2026-01-01"},{"id":3,"nom":"X"}]}"""))!!
        assertEquals(listOf("Drel · № A-7", "Nivelir"), r.qatorlar.map { it.toliqNom }); assertNull("unknown calibration", r.qatorlar[0].qiyoslashOtgan); assertEquals(3, r.jami)
        val k = parseKimda(j("""{"ok":true,"bugun":"2026-12-31","shaxs":true,"yashirin_soni":2,"xodimlar":[{"kadr_id":7,"ism":"Ali","lavozim":null}],"qatorlar":[{"asbob_id":1,"nom":"Drel","kadr_id":7,"ism":"Ali","soni":1,"kechikkan":0,"obyekt_id":null}]}"""))!!
        assertEquals(2, k.yashirin); assertNull(k.qatorlar.single().obyektId)
        assertNull(parseAsboblar(j("""{"ok":true}"""))); assertNull(parseKimda(j("""{"ok":true,"qatorlar":[]}""")))
        assertEquals(listOf(AsbobOmbori(3, "Asosiy")), parseOmborlar(j("""{"ok":true,"omborlar":[{"id":3,"kompaniya_id":9,"nomi":"Asosiy"},{"id":4,"kompaniya_id":8,"nomi":"Begona"}]}"""), 9))
    }

    @Test fun issue_rules() {
        assertNull(berishSababi(b, listOf(a(1, 2)), bugun))
        assertEquals("Sonini tekshiring: omborda bor sonidan oshmasin.", berishSababi(b, listOf(a(1, 1)), bugun))
        assertEquals("Sonini tekshiring: omborda bor sonidan oshmasin.", berishSababi(b.copy(soni = mapOf(1L to "1,5")), listOf(a(1, 9)), bugun))
        assertEquals("Qiyoslash muddati o‘tgan asbob berilmaydi.", berishSababi(b, listOf(a(1, 2, true)), bugun))
        assertEquals("Xodimni ro‘yxatdan tanlang.", berishSababi(b.copy(kadrId = null), listOf(a(1, 2)), bugun))
        assertEquals("Sana noto‘g‘ri yoki kelajakda.", berishSababi(b.copy(sana = "2027-01-01"), listOf(a(1, 2)), bugun))
        assertEquals("Qaytarish kuni berilgan kundan oldin bo‘lishi mumkin emas.", berishSababi(b.copy(muddat = "2026-12-01"), listOf(a(1, 2)), bugun))
        assertEquals("Kamida bitta asbobni belgilang.", berishSababi(b.copy(soni = emptyMap()), emptyList(), bugun))
    }

    @Test fun issue_and_return_bodies_have_only_fields_the_route_accepts() {
        val y = berishYuki(b)
        assertEquals(setOf("kadr_id", "obyekt_id", "sana", "qatorlar"), y.keys); assertEquals(setOf("asbob_id", "soni"), y["qatorlar"]!!.jsonArray.single().jsonObject.keys)
        assertFalse("obyekt_id" in berishYuki(b.copy(obyektId = null)))
        val l = listOf(q(1, 7, 3), q(2, 7, 1, null))
        val t = mapOf("1:5" to QaytarishSatri(true, "2", "shikastlangan", "sindi"), "2:" to QaytarishSatri(true, "1"))
        assertNull(qaytarishSababi(l, t))
        val s = qaytarishYuki(l, t, bugun)["qatorlar"]!!.jsonArray.map { it.jsonObject }
        assertEquals(setOf("asbob_id", "soni", "obyekt_id", "holat", "sabab"), s[0].keys); assertEquals(setOf("asbob_id", "soni", "holat"), s[1].keys)
        assertEquals("asbob_yoz", asbobYozBody(9, 3, "berish", y, "op")["amal"]!!.jsonPrimitive.content)
    }

    @Test fun return_rules() {
        val l = listOf(q(1, 7, 3))
        assertEquals("Kamida bitta asbobni belgilang.", qaytarishSababi(l, emptyMap()))
        assertEquals("Sonini tekshiring: odamda bor sonidan oshmasin.", qaytarishSababi(l, mapOf("1:5" to QaytarishSatri(true, "4"))))
        assertEquals("Nima bo‘lganini yozing (kamida 3 belgi).", qaytarishSababi(l, mapOf("1:5" to QaytarishSatri(true, "1", "yoqolgan", " a "))))
    }

    @Test fun a_queued_issue_reserves_the_tool_but_a_queued_return_does_not_free_it() {
        val ber = nav("berish", berishYuki(b)); val qayt = nav("qaytarish", qaytarishYuki(listOf(q(1, 7, 3)), mapOf("1:5" to QaytarishSatri(true, "3")), bugun))
        assertEquals(1, navbatBilan(listOf(a(1, 3)), listOf(ber)).single().omborda)
        assertEquals(3, navbatBilan(listOf(a(1, 3)), listOf(qayt)).single().omborda)
        assertEquals("refused by the server: nothing is reserved", 3, navbatBilan(listOf(a(1, 3)), listOf(nav("berish", berishYuki(b), OutboxState.FAILED))).single().omborda)
        assertTrue(qoldaNavbatsiz(listOf(q(1, 7, 3)), listOf(qayt)).isEmpty())
        assertEquals("another object is another line", 1, qoldaNavbatsiz(listOf(q(1, 7, 3, 6)), listOf(qayt)).size)
        assertEquals("another person", 1, qoldaNavbatsiz(listOf(q(1, 8, 3)), listOf(qayt)).size)
    }

    @Test fun overdue_people_first() {
        assertEquals(listOf(9L, 7L, 8L), odamBoyicha(listOf(q(1, 8, 1, ism = "Vali"), q(1, 7, 1, ism = "ali"), q(1, 9, 1, kech = 1, ism = "Zokir"))).map { it.first.kadrId })
    }

    @Test fun closed_gateway_is_not_a_network_problem() {
        assertTrue(asbobYopiq(ApiResult(400, null, "TARGET_INVALID"))); assertTrue(asbobYopiq(ApiResult(501, null, "MIGRATSIYA_YOQ"))); assertTrue(asbobYopiq(ApiResult(400, null, "AMAL_NOMALUM")))
        assertFalse(asbobYopiq(ApiResult(0, null))); assertFalse(asbobYopiq(ApiResult(502, null, "SERVER_XATO")))
    }

    @Test fun who_writes() { assertTrue(asbobYozadi("omborchi")); assertTrue(asbobYozadi("prorab")); listOf("usta", "brigadir", "pto", null).forEach { assertFalse("$it", asbobYozadi(it)) } }
}
