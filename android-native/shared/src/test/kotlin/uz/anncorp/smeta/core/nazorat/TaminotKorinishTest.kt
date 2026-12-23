package uz.anncorp.smeta.core.nazorat

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.i18n.Lang

/** Synthetic data only. */
class TaminotKorinishTest {
    private val t = NMatn(Lang.Uz)
    private fun js(s: String): JsonElement = Json.parseToJsonElement(s)
    private val sent = mutableListOf<String>()

    /** Answers by the rpc name in the request body. */
    private fun api(status: Int = 200, javob: (String) -> String) = object : BffApi {
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            sent.add(body.toString())
            return ApiResult(status, js(javob(body.toString())))
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
    }

    private fun taminot(ruxsat: Boolean = true, narxli: Int = 6, summa: String = "1500", shubhali: Int = 1) = """{"ok":true,"narxRuxsat":$ruxsat,"kirimSoni":10,"narxliSoni":$narxli,"chetda":0,"nomalum":0,"taxminiy":0,
        "darajalar":{"shubhali":$shubhali,"kuzatuv":0,"normal":2,"kam":0},"ortiqcha":{"summa":$summa,"solishtirilgan":6,"kerak":5},
        "sabab":{"nomsiz":0,"nomTopilmadi":3,"yozilmagan":0,"sanaUzoq":1},
        "materiallar":[{"kalit":"a","nomi":"Sinov material","birligi":"t","oxirgi":{"sana":"2026-03-01","narx":120,"taminotchi":"Alfa"},"xavf":40,
          "xulosa":{"daraja":"shubhali","sabablar":[{"kod":"OY_BOSHQA","foiz":20,"narx":100,"nom":"Beta"},{"kod":"YANGI_KOD"}]}},
          {"kalit":"b","nomi":"Joyida material","birligi":"t","oxirgi":null,"xulosa":{"daraja":"normal","sabablar":[{"kod":"ODATDA"}]}}],
        "taminotchilar":[{"nom":"Alfa","solishtirilgan":4,"qimmatSoni":3,"ortachaFarq":18.4,"ortiqcha":1500,"xulosa":{"daraja":"shubhali","kod":"MUNTAZAM_QIMMAT"}},
          {"nom":"Beta","solishtirilgan":4,"qimmatSoni":0,"ortachaFarq":-9,"ortiqcha":0,"xulosa":{"daraja":"normal","kod":"ARZON"}}]}"""
    private val qator = """{"kalit":"1","ref":1,"nomi":"Sinov material","birligi":"t","akt":"SINOV-1","narx":80,"hajm":2,"foiz":-20,"zarar":40,"real":{"manba":"kirim","sana":"2026-03-01","taminotchi":"Alfa","narx":100,"hujjat":null,"nds":"nds_siz","ishonch":"kuzatilgan"}}"""
    private val yopilgan = """{"ok":true,"narxBor":true,"tekshirildi":3,"nomalum":1,"arzon":[$qator],"qimmat":[],"zarar":40,"foyda":0}"""

    @Test fun `conclusion first, then the suspicious material and the expensive supplier`() {
        val k = taminotKorinish(t, js(taminot()), js(yopilgan))
        assertEquals("1 ta materialning narxi shubhali.", k.bosh)
        assertEquals("10 ta kirimdan 6 tasida narx bor.", k.ikkinchi)
        assertEquals(TAMINOT_NAZORAT_YOL, k.birinchi?.yol)
        assertEquals("1 500,00", k.bolimlar[0].qiymat?.replace('\u00a0', ' '))
        val m = k.bolimlar[1].qatorlar.single()
        assertTrue(m.sub!!.contains("20% qimmat: Beta 100,00 dan bergan"))
        assertEquals(listOf("Alfa"), k.bolimlar[2].qatorlar.map { it.nom })
        assertTrue(k.bolimlar[3].savol!!.contains("40,00 so‘m zarar"))
        assertEquals("4 ta", k.bolimlar[4].qiymat)
    }

    @Test fun `without the price permission no number is shown`() {
        val k = taminotKorinish(t, js(taminot(ruxsat = false, narxli = 0, summa = "null", shubhali = 0)), null)
        assertTrue(k.bosh.contains("ruxsatingiz yo‘q"))
        assertNull(k.ikkinchi); assertNull(k.birinchi)
        assertTrue(k.bolimlar.isEmpty())
    }

    @Test fun `unknown overpayment is a dash and an unread closed check is said`() {
        val k = taminotKorinish(t, js(taminot(summa = "null")), null)
        assertEquals("—", k.bolimlar[0].qiymat)
        val y = k.bolimlar.first { it.nom == "Arzon yopilgan ishlar" }
        assertTrue(y.izohlar.single().contains("tekshirib bo‘lmadi")); assertNull(y.savol)
        assertTrue(taminotKorinish(t, js(taminot()), js("""{"ok":true}""")).bolimlar.any { it.izohlar.any { i -> i.contains("tekshirib bo‘lmadi") } })
    }

    @Test fun `screen reads both server answers with the page's default period`() = runBlocking {
        val j = NazoratManba(api { b -> """{"ok":true,"natija":${if (b.contains("yopilgan")) yopilgan else taminot()}}""" }, t) { "2026-03-10" }.ol(NazoratTuri.TAMINOT, 8)
        assertTrue(j is NJavob.Ok)
        assertTrue(sent[0].contains("t2_kesh_pul_taminot_v1") && sent[0].contains("\"davr\":\"12\""))
        assertEquals(2, sent.size)
    }

    @Test fun `f2 signal says the loss, and is hidden when there is nothing sure to say`() = runBlocking {
        val s = f2NarxSignali(api { """{"ok":true,"natija":$yopilgan}""" }, t, 8, 5)!!
        assertTrue(s.zararBor); assertTrue(s.matn.contains("1 ta material kirim narxidan arzon yopilyapti: 40,00"))
        assertTrue(s.qatorlar.single().sub!!.startsWith("Smeta narxi haqiqiy narxdan 20% past"))
        assertTrue(sent.single().contains("\"akt_id\":5"))
        val joyida = f2NarxSignali(api { """{"ok":true,"natija":{"ok":true,"narxBor":true,"tekshirildi":2,"nomalum":0,"arzon":[],"qimmat":[],"zarar":0,"foyda":0}}""" }, t, 8, 5)!!
        assertTrue(!joyida.zararBor)
        assertNull(f2NarxSignali(api { """{"ok":true,"natija":{"ok":true}}""" }, t, 8, 5))
        assertNull(f2NarxSignali(api { """{"ok":true,"natija":{"ok":true,"narxBor":false,"tekshirildi":0,"nomalum":2,"arzon":[],"qimmat":[],"zarar":null,"foyda":null}}""" }, t, 8, 5))
        assertNull(f2NarxSignali(api(501) { """{"ok":false,"code":"FUNKSIYA_YOQ"}""" }, t, 8, 5))
    }
}
