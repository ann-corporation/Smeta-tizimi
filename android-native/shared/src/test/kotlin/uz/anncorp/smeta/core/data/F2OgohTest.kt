package uz.anncorp.smeta.core.data

import java.io.File
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

/**
 * PARITY: the same made-up sample the website (matn.test.ts) and the Telegram bot (telegram-f2-ogoh.test.ts) are tested with,
 * so a number or a source can not differ between the three places.
 */
class F2OgohTest {
    private val namuna: JsonObject = Json.parseToJsonElement(File("../../frontend/src/lib/korrektirovka/ogoh-namuna.json").readText()).jsonObject
    private fun javob(til: String): JsonElement = buildJsonObject {
        put("ok", true); put("natija", JsonObject(namuna["natija"]!!.jsonObject + ("matnlar" to namuna["matnlar"]!!.jsonObject[til]!!)))
    }
    private class Fake(val r: ApiResult) : BffApi {
        var path = ""; var body: JsonElement? = null
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult { this.path = "$method $path"; this.body = body; return r }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult = error("not used")
    }

    @Test fun showsExactlyTheServerTexts() = runTest {
        for (lang in Lang.entries) {
            val api = Fake(ApiResult(200, javob(lang.code)))
            val h = F2OgohRepository(api).load(17, 79, 30, lang) as F2OgohHolat.Ready
            assertEquals("POST /api/sb", api.path)
            val q = api.body.obj()!!
            assertEquals(listOf("f2_ogoh_v1", "17", "79", "30", lang.code), listOf("soro", "kompaniya_id", "obyekt_id", "akt_id", "matn_til").map { q[it].str() })
            val kutilgan = namuna["matnlar"]!!.jsonObject[lang.code].obj()!!
            val list = kutilgan["ogohlar"].arr()!!
            assertEquals(5, h.ogohlar.size); assertEquals(list.size, h.ogohlar.size)
            list.forEachIndexed { i, e ->
                val o = e.obj()!!; val x = h.ogohlar[i]
                assertEquals(o["kod"].str(), x.kod); assertEquals(o["sarlavha"].str(), x.sarlavha); assertEquals(o["matn"].str(), x.matn)
                assertEquals(o["qadam"].str(), x.qadam); assertEquals(o["manba"].str(), x.manba); assertEquals(o["qismlar"].arr()!!.map { it.str() }, x.qismlar)
            }
            assertEquals(kutilgan["tekshirilmadi"].arr()!!.map { it.str() }, h.tekshirilmadi)
        }
    }

    @Test fun silentOnlyWhenThereIsNothingToSay() {
        assertEquals(F2OgohHolat.None, parseF2Ogoh(ApiResult(200, Json.parseToJsonElement("""{"ok":false,"code":"FUNKSIYA_YOQ","error":"x"}"""))))
        assertEquals(F2OgohHolat.None, parseF2Ogoh(ApiResult(200, Json.parseToJsonElement("""{"ok":true,"natija":{"ok":true,"matnlar":{"ogohlar":[],"tekshirilmadi":[]}}}"""))))
        for (r in listOf(
            ApiResult(0, null), ApiResult(403, Json.parseToJsonElement("""{"ok":false}""")), ApiResult(200, Json.parseToJsonElement("""{"ok":false,"code":"X"}""")),
            ApiResult(200, Json.parseToJsonElement("""{"ok":true,"natija":{"ok":true,"ogohlar":[{"kod":"BOLIM_USTAMA"}]}}""")),   // an older server: warnings exist but no ready texts
        )) assertEquals(F2OgohHolat.Failed, parseF2Ogoh(r))
    }

    @Test fun ownLinesAreTranslated() {
        for (k in listOf(F2_OGOH_KUTILMOQDA, F2_OGOH_OQILMADI, F2_OGOH_MANBA)) for (l in Lang.entries) assertTrue("$k ${l.code}", SiteI18n.has(k, l))
    }
}
