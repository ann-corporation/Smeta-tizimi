package uz.anncorp.smeta.core.nazorat

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.feature.haydovchi.parseYakun
import uz.anncorp.smeta.feature.quruvchi.kunlikNiyat
import uz.anncorp.smeta.feature.quruvchi.kunlikYubor

/** Synthetic data only. */
class Tolqin6Test {
    private val t = NMatn(Lang.Uz)
    private fun js(s: String): JsonElement = Json.parseToJsonElement(s)

    private class Api(val javob: (String, JsonObject?) -> ApiResult) : BffApi {
        val yuborilgan = mutableListOf<JsonObject>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            val o = body.obj()
            if (path == "/api/sb-yoz" && o != null) yuborilgan.add(o)
            return javob(path, o)
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
    }

    private fun ok(s: String) = ApiResult(200, js(s))
    private val niyat = kunlikNiyat(8, 5, "2026-03-10", " izoh ", "00000000-0000-4000-8000-000000000001")

    @Test fun `an unread fact list is never sent as an empty report`() = runBlocking {
        val yalang = Api { _, _ -> ok("""{"ok":true}""") }
        assertEquals(422, kunlikYubor(yalang, niyat).status)
        assertTrue(yalang.yuborilgan.isEmpty())
        val oflayn = Api { _, _ -> ApiResult(0, null) }
        assertTrue(kunlikYubor(oflayn, niyat).networkError)
        assertTrue(oflayn.yuborilgan.isEmpty())
    }

    @Test fun `what the phone cannot gather is carried over from today's report`() = runBlocking {
        val api = Api { path, b ->
            val bolim = b?.get("bolim").toString().trim('"')
            when {
                path == "/api/sb-yoz" -> ok("""{"ok":true,"id":3}""")
                bolim == "hisobotlar" -> ok("""{"ok":true,"natija":{"ok":true,"qatorlar":[{"id":2,"sana":"2026-03-10","yaratildi":"2026-03-10T08:00:00Z"}]}}""")
                bolim == "hisobot" -> ok("""{"ok":true,"natija":{"ok":true,"hisobot":{"tarkib":{"texnika":[{"nom":"Kran"}],"foto_soni":4,"izoh":"eski"}}}}""")
                else -> ok("""{"ok":true,"qatorlar":[]}""")
            }
        }
        assertTrue(kunlikYubor(api, niyat).ok)
        val x = api.yuborilgan.single()["bolimlar"].obj()!!
        assertEquals("""[{"nom":"Kran"}]""", x["texnika"].toString())
        assertEquals("""{"soni":4}""", x["foto"].toString())
        assertEquals("\"izoh\"", x["izoh"].toString())
        assertEquals("[]", x["fakt"].toString())
    }

    @Test fun `a business rejection is not a success`() = runBlocking {
        val api = Api { path, b ->
            if (path == "/api/sb-yoz") ok("""{"ok":false,"code":"DOIRA_YOQ"}""")
            else if (b?.get("bolim") != null) ok("""{"ok":true,"natija":{"ok":true,"qatorlar":[]}}""")
            else ok("""{"ok":true,"qatorlar":[]}""")
        }
        val r = kunlikYubor(api, niyat)
        assertEquals(422, r.status)
        assertEquals("DOIRA_YOQ", r.code)
    }

    @Test fun `hse half answer is an error, a full one lists what is due`() = runBlocking {
        assertTrue(hseBugun(Api { _, _ -> ok("""{"ok":true}""") }, t, 8) is HseJavob.Xato)
        assertTrue(hseBugun(Api { _, _ -> ok("""{"ok":true,"natija":{"ok":true,"bugun":"2026-03-10"}}""") }, t, 8) is HseJavob.Xato)
        val body = """{"ok":true,"natija":{"ok":true,"bugun":"2026-03-10","obyektlar":[],"odamlar":[{"kadr_id":1,"ism":"Sinov Xodim"}],
            "naryadlar":[{"id":1,"holat":"ochiq","dan":"2026-03-09","gacha":"2026-03-11","ish_turi":"balandlik"}],
            "guvohnomalar":[{"id":1,"kadr_id":1,"tur":"tibbiy","amal_gacha":"2026-03-01","bekor":false},{"id":2,"kadr_id":1,"tur":"mm_bilim","amal_gacha":null}],
            "siz":[]}}"""
        val v = (hseBugun(Api { _, _ -> ok(body) }, t, 8) as HseJavob.Ok).v
        assertEquals(1, v.korinish.bolimlar[0].qatorlar.size)
        assertEquals(1, v.korinish.bolimlar[1].qatorlar.size)
        assertEquals(0, v.korinish.bolimlar[2].qatorlar.size)
    }

    @Test fun `ppe issue succeeds only on an accepted answer`() = runBlocking {
        val body = sizYozBody(8, "00000000-0000-4000-8000-000000000002", 1, "2026-03-10", "kaska", null, "", 2, true)
        assertNull(sizYoz(Api { _, _ -> ok("""{"ok":true}""") }, t, body))
        assertNotNull(sizYoz(Api { _, _ -> ok("""{"ok":false,"code":"KADR_YOQ"}""") }, t, body))
        assertNotNull(sizYoz(Api { _, _ -> ApiResult(0, null) }, t, body))
    }

    @Test fun `trend needs six known months`() {
        fun oy(f2: String, x: String) = js("""{"f2_ustamali":$f2,"xarajat":$x}""").obj()!!
        val olti = List(3) { oy("10", "1") } + List(3) { oy("5", "1") }
        assertEquals("yomon", trendHisobla(olti, 1.0).holat)
        assertEquals("nomalum", trendHisobla(olti.drop(1), 1.0).holat)
        assertEquals("nomalum", trendHisobla(olti.dropLast(1) + oy("null", "1"), 1.0).holat)
        assertEquals("toxtagan", trendHisobla(olti.take(3) + List(3) { oy("0", "0") }, 1.0).holat)
    }

    @Test fun `what is new is shown once per version`() = runBlocking {
        val xotira = object : YangilikXotira { override var versiya: String? = null; override var korilgan: Long? = null }
        val fayl = """{"yozuvlar":[{"id":2,"sana":"2026-03-02","sarlavha":"B","bandlar":["x"]},{"id":1,"sana":"2026-03-01","sarlavha":"A","bandlar":[]}]}"""
        assertTrue(yangiliklarKutilgan("1.0", xotira) { null }.isEmpty())
        assertNull(xotira.versiya)
        val birinchi = yangiliklarKutilgan("1.0", xotira) { fayl }
        assertEquals(listOf(2L), birinchi.map { it.id })
        yangiliklarKorildi("1.0", xotira, birinchi)
        assertTrue(yangiliklarKutilgan("1.0", xotira) { fayl }.isEmpty())
        assertTrue(yangiliklarKutilgan("1.1", xotira) { fayl }.isEmpty())
        assertEquals("1.1", xotira.versiya)
    }

    @Test fun `trip result tolerates a server without it`() {
        assertNull(parseYakun(js("""{"ok":false,"code":"SERVER_YANGILANMAGAN"}""")))
        assertNull(parseYakun(js("""{"ok":true}""")))
        val y = parseYakun(js("""{"ok":true,"natija":{"vaqtlar":{"qabul":"2026-03-10T05:00:00Z","keldi":null},"dalillar":[{"tur":"yuklash"}]}}"""))!!
        assertEquals(setOf("qabul"), y.vaqtlar.keys)
        assertEquals(1, y.fotoSoni["yuklash"])
    }
}
