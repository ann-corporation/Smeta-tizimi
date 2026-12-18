package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import uz.anncorp.qurai.ui.bitim.BBody
import uz.anncorp.qurai.ui.bitim.BTaqdim
import uz.anncorp.qurai.ui.bitim.BTekshir
import uz.anncorp.qurai.ui.bitim.BitimKabinetApi
import uz.anncorp.qurai.ui.bitim.murojaatDalilMumkin
import uz.anncorp.qurai.ui.bitim.taqdimQarorlari
import uz.anncorp.qurai.ui.bitim.taqdimQaytarishMumkin
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Bodies equal the site's api/t2-tomon.ts and api/t2-loyihachi.ts bodies; answers are read as the site reads them; failures keep their kind. */
class BitimKabinetApiTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject
    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var method = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.method = method; this.body = body; return answer }
    }
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))
    private fun api(f: Fake) = BitimKabinetApi(f, 7, { "op-1" })
    private fun taqdim(kelgan: Boolean, holat: String, butunlik: Boolean? = null) = BTaqdim(1, "f2", 5, holat, null, "", "", null, kelgan, butunlik)

    @Test fun request_bodies_match_the_site() {
        assertEquals(obj("""{"amal":"murojaat_yarat","kompaniya_id":7,"aloqa_id":2,"turi":"savol","sarlavha":"Sarlavha","muhimlik":"oddiy","operation_id":"o"}"""), BBody.murojaatYarat(7, 2, "savol", "Sarlavha", null, "oddiy", null, null, null, "o"))
        assertEquals(obj("""{"amal":"murojaat_javob","kompaniya_id":7,"murojaat_id":4,"matn":"ha"}"""), BBody.murojaatJavob(7, 4, "ha"))
        assertEquals(obj("""{"amal":"murojaat_javob","kompaniya_id":7,"murojaat_id":4,"matn":"ha","document_ids":[8,9]}"""), BBody.murojaatJavob(7, 4, "ha", listOf(8, 9)))
        assertEquals(
            obj("""{"amal":"murojaat_yarat","kompaniya_id":7,"aloqa_id":2,"turi":"remark","sarlavha":"S","muhimlik":"oddiy","obyekt_id":3,"qator_id":null,"document_ids":[5],"operation_id":"o"}"""),
            BBody.murojaatYarat(7, 2, "remark", "S", null, "oddiy", null, 3, null, "o", listOf(5)),
        )
        assertEquals(obj("""{"amal":"revizya_yarat","kompaniya_id":7,"toplam_id":1,"document_id":12,"ozgarish_izohi":"x","operation_id":"o"}"""), BBody.revizyaYarat(7, 1, "x", null, "o", 12))
        // dalil yaratishda faqat eslatma yadrosi (remark / predpisaniya + obyekt) uchun; `murojaat_hujjat` qurilmaga ochilmagan
        assertTrue(murojaatDalilMumkin("remark", 3)); assertTrue(murojaatDalilMumkin("predpisaniya", 3))
        assertFalse(murojaatDalilMumkin("remark", null)); assertFalse(murojaatDalilMumkin("savol", 3)); assertFalse(murojaatDalilMumkin(null, 3))
        assertEquals(obj("""{"amal":"murojaat_qaror","kompaniya_id":7,"murojaat_id":4,"qaror":"yopish"}"""), BBody.murojaatQaror(7, 4, "yopish", null))
        assertEquals(obj("""{"amal":"toplam_saqla","kompaniya_id":7,"aloqa_id":2,"obyekt_id":3,"bosqich":"RD","marka":"AR","varaq":"12","operation_id":"o"}"""), BBody.toplamSaqla(7, 2, 3, "RD", "AR", "12", null, "o"))
        assertEquals(obj("""{"amal":"revizya_yarat","kompaniya_id":7,"toplam_id":1,"ozgarish_izohi":"x","operation_id":"o"}"""), BBody.revizyaYarat(7, 1, "x", null, "o"))
        assertEquals(obj("""{"amal":"chiqar","kompaniya_id":7,"revizya_id":1,"aloqa_idlar":[2,3]}"""), BBody.chiqar(7, 1, listOf(2, 3), null))
        assertEquals(obj("""{"amal":"taklif_yoz","kompaniya_id":7,"revizya_id":1,"tur":"hajm","nom":"Beton","hajm":2.5}"""), BBody.taklifYoz(7, 1, "hajm", "Beton", null, 2.5, null))
    }

    @Test fun lists_read_the_natija_array_and_send_the_right_query() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":[{"id":3,"resurs":"f2","manba_id":8,"holat":"yuborilgan","butunlik_ok":false},{"x":1}]}"""))
        val r = (api(f).taqdimlar(true) as KOut.Ok).v
        assertEquals("/api/tomon?bolim=taqdimlar&yonalish=kelgan&kompaniya_id=7", f.path); assertEquals("GET", f.method)
        assertEquals(1, r.size); assertEquals(false, r[0].butunlikOk); assertTrue(r[0].kelgan)
        val f2 = Fake(ok("""{"ok":true,"natija":[{"id":5,"turi":"savol","sarlavha":"S","holat":"ochiq","menga":true}]}"""))
        val m = (api(f2).murojaatlar(false) as KOut.Ok).v
        assertEquals("/api/tomon?bolim=murojaatlar&yonalish=mendan&kompaniya_id=7", f2.path); assertEquals("S", m[0].sarlavha)
    }

    @Test fun writes_post_and_failures_keep_their_kind() = runBlocking {
        val f = Fake(ok("""{"ok":true}"""))
        assertIs<KOut.Ok<Unit>>(api(f).murojaatJavob(2, "ha"))
        assertEquals("POST", f.method); assertEquals("/api/tomon", f.path); assertEquals("murojaat_javob", f.body!!["amal"].toString().trim('"'))
        val off = api(Fake(KRes(0, null))).murojaatJavob(1, "ha")
        assertEquals(KFail.OFFLINE, (off as KOut.Fail).kind)
        val su = api(Fake(KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"STEP_UP_KERAK"}"""), "STEP_UP_KERAK"))).taqdimQaytar(1, null)
        assertEquals(KFail.STEP_UP, (su as KOut.Fail).kind)
        val lo = Fake(ok("""{"ok":true}"""))
        api(lo).toplamSaqla(2, 3, "PD", "AR", "1", null)
        assertEquals("/api/loyihachi", lo.path)
    }

    @Test fun decision_buttons_follow_the_site_rules() {
        assertEquals(listOf("korilmoqda", "qabul", "tuzatish", "rad"), taqdimQarorlari(taqdim(true, "yuborilgan")))
        assertEquals(listOf("qabul", "tuzatish", "rad"), taqdimQarorlari(taqdim(true, "ko_rilmoqda")))
        assertFalse("qabul" in taqdimQarorlari(taqdim(true, "yuborilgan", false)))
        assertTrue(taqdimQarorlari(taqdim(false, "yuborilgan")).isEmpty()); assertTrue(taqdimQarorlari(taqdim(true, "qabul")).isEmpty())
        assertTrue(taqdimQaytarishMumkin(taqdim(false, "yuborilgan"))); assertFalse(taqdimQaytarishMumkin(taqdim(true, "yuborilgan")))
        assertNull(BTekshir.sarlavha("abc")); assertEquals("Sarlavha kamida 3 belgi", BTekshir.sarlavha("ab"))
    }
}
