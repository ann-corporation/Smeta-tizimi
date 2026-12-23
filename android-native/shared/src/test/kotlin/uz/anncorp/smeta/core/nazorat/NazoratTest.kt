package uz.anncorp.smeta.core.nazorat

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.i18n.Lang

/** Synthetic data only. */
class NazoratTest {
    private val t = NMatn(Lang.Uz)
    private fun js(s: String): JsonElement = Json.parseToJsonElement(s)

    private fun api(status: Int, body: String, code: String? = null, paths: MutableList<String> = mutableListOf()) = object : BffApi {
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            paths.add("$method $path")
            return ApiResult(status, if (body0.isEmpty()) null else js(body0), code)
        }
        private val body0 = body
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
    }

    private fun ol(turi: NazoratTuri, a: BffApi) = runBlocking { NazoratManba(a, t) { "2026-03-10" }.ol(turi, 8) }

    @Test fun `a bare ok answer is never shown as all fine`() {
        for (v in NazoratTuri.entries) assertTrue(v.name, ol(v, api(200, """{"ok":true}""")) is NJavob.Xato)
    }

    @Test fun `server without the function says not enabled yet`() {
        val j = ol(NazoratTuri.KECHIKISH, api(501, """{"ok":false,"code":"FUNKSIYA_YOQ"}""", "FUNKSIYA_YOQ")) as NJavob.Xato
        assertTrue(j.yoqilmagan)
        val old = ol(NazoratTuri.IMZO_NAZORAT, api(400, """{"ok":false,"code":"TARGET_INVALID"}""", "TARGET_INVALID")) as NJavob.Xato
        assertTrue(old.yoqilmagan)
        val ruxsat = ol(NazoratTuri.PUL, api(403, """{"ok":false}""")) as NJavob.Xato
        assertTrue(!ruxsat.yoqilmagan)
    }

    @Test fun `director views are hidden from other roles, own signatures are not`() {
        assertEquals(listOf(NazoratTuri.IMZOLARIM), NazoratTuri.korinadigan("prorab"))
        assertEquals(NazoratTuri.entries, NazoratTuri.korinadigan("boss"))
    }

    @Test fun `kechikish puts the longest delay first and says who has no name`() {
        val k = kechikishKorinish(
            t,
            js(
                """{"ok":true,"jami":{"kechikkan":1,"sanasiz":0,"ochiq":1,"kim_soni":1},"normalar":{},
                "kimlar":[{"kim_tur":"noaniq","kim":null,"kechikkan":1,"ochiq":1,"sanasiz":0,"eng_kun":12,
                  "ishlar":[{"bosqich":"m29","nom":"Sinov akti","kech":12,"obyekt_id":5,"summa":null}]}]}""",
            ),
        )
        assertEquals("/admin/m29?obyekt=5", k.birinchi?.yol)
        assertEquals("Javobgar yozilmagan", k.bolimlar.first().nom)
    }

    @Test fun `month shares skip Sundays and count unscheduled sections`() {
        // 2026-03-02 is a Monday; 160 person-hours with 10 x 8 = 2 days (ended before the 10th); the second section has money but no hours.
        val u = oyUlushlari(
            js(
                """{"ok":true,"bugun":"2026-03-10","qolgan_soni":0,"obyektlar":[{"ok":true,"bugun":"2026-03-10","obyekt":{"id":3,"nom":"Sinov"},
                "shartnoma_sana":"2026-03-02","sozlama":[],"razdellar":[{"id":1,"tartib":1,"chel_soat":160},{"id":2,"tartib":2,"chel_soat":0,"summa":5}]}]}""",
            ),
            "2026-03-10",
        )
        assertEquals(mapOf("1" to 1.0), u.ulush)
        assertEquals(listOf(1L), u.kech)
        assertEquals(1, u.grafiksizRazdel)
        assertEquals(6L, ishKunlari(java.time.LocalDate.parse("2026-03-02").toEpochDay(), java.time.LocalDate.parse("2026-03-08").toEpochDay()))
    }

    @Test fun `no schedule means the need is unknown, not zero`() {
        val x = js("""{"ok":true,"material":{"top":[],"summa":null},"ish_haqi":{},"mashina":{},"yetkazuvchi_qarz":{}}""")
        val v = oyKorinish(t, x, OyUlush(emptyMap(), emptyList(), 2, listOf(3L to "Sinov"), 1, 0), null)
        assertTrue(v.bosh.contains("grafigi yo‘q"))
        assertEquals("/admin/grafik?obyekt=3", v.birinchi?.yol)
        assertTrue(v.bolimlar.all { it.qiymat == "—" })
    }

    @Test fun `imzolarim keeps the half that was read`() {
        val v = imzolarimKorinish(t, null, js("""{"ok":true,"imzolar":[]}"""))
        assertTrue(v.bosh.contains("o‘qib bo‘lmadi"))
    }

    @Test fun `kunlik hisobot needs the real shape`() = runBlocking {
        assertTrue(kunlikHisobot(api(200, """{"ok":true}"""), t, 8, 3, "2026-03-10") is NJavob.Xato)
        val bosh = kunlikHisobot(api(200, """{"ok":true,"natija":{"ok":true,"qatorlar":[]}}"""), t, 8, 3, "2026-03-10") as NJavob.Ok
        assertEquals("/admin/maydon", bosh.v.birinchi?.yol)
    }

    @Test fun `only reads are sent`() {
        val paths = mutableListOf<String>()
        ol(NazoratTuri.IMZOLARIM, api(200, """{"ok":true}""", paths = paths))
        ol(NazoratTuri.IMZO_NAZORAT, api(200, """{"ok":true}""", paths = paths))
        assertTrue(paths.toString(), paths.all { it.startsWith("GET /api/") })
    }
}
