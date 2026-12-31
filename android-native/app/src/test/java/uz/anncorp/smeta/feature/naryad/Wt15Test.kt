package uz.anncorp.smeta.feature.naryad

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.feature.maydon.Manba
import uz.anncorp.smeta.feature.maydon.MaydonAmal
import uz.anncorp.smeta.feature.maydon.MaydonManba
import uz.anncorp.smeta.feature.maydon.maydonAmallari
import uz.anncorp.smeta.feature.ombor.KirimInput
import uz.anncorp.smeta.feature.ombor.PriceMode
import uz.anncorp.smeta.feature.ombor.narxHisob
import uz.anncorp.smeta.feature.ombor.priceNotStored
import uz.anncorp.smeta.feature.ombor.unitPriceWire
import uz.anncorp.smeta.feature.ombor.yozBody
import java.math.BigDecimal

private fun j(s: String): JsonElement = Json.parseToJsonElement(s)

private class Fake(val javob: (String, JsonElement?) -> ApiResult) : BffApi {
    val calls = mutableListOf<Pair<String, JsonElement?>>()
    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
        calls += path to body
        return javob(path, body)
    }
    override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
}

/** Naryad acceptance, priced warehouse receipt and the foreman's «today» readers. */
class Wt15Test {
    private val line = NaryadLine(11, 301, "Beton", "kvadrat", 10.0, 10.0, 4.0, null, null)
    private val detail = NaryadDetail(5, 1, "Korpus", "N-5", "bajarildi", 3, "Usta", null, null, null, null, null, null, null, listOf(line))

    @Test fun prefillAndVolumeParsing() {
        assertEquals("4", acceptPrefill(line))
        assertEquals("10", acceptPrefill(line.copy(bajarilgan = null)))
        assertEquals(0, acceptVolume("0")!!.signum())
        assertEquals(BigDecimal("1200.5"), acceptVolume("1 200,5"))
        assertNull(acceptVolume("-1")); assertNull(acceptVolume("")); assertNull(acceptVolume("2m"))
    }

    @Test fun acceptSendsEstimateUnitAndCurrentFact() = runBlocking {
        val api = Fake { p, _ ->
            if (p == "/api/sb") ApiResult(200, j("""{"ok":true,"qatorlar":[{"qator_id":301,"fakt_hajm":25,"smeta_hajm":100}]}"""))
            else ApiResult(200, j("""{"ok":true,"natija":{"ok":true}}"""))
        }
        val r = NaryadQabul(api).qabul(7, detail, mapOf(11L to BigDecimal("3.5")), "op-1")
        assertNull(r.code); assertEquals(false, r.faktNomalum)
        val b = api.calls.last().second!!.jsonObject
        assertEquals("/api/sb-yoz", api.calls.last().first)
        assertEquals("qabul", b["naryad_amal"]!!.jsonPrimitive.content); assertEquals("3", b["kutilgan_versiya"]!!.jsonPrimitive.content)
        val q = b["yuk"]!!.jsonObject["qatorlar"]!!.jsonArray[0].jsonObject
        assertEquals("35.0", q["qabul_hajm"]!!.jsonPrimitive.content); assertEquals("25.0", q["fakt_hozir"]!!.jsonPrimitive.content)
    }

    /** The signed volume can have more digits than the field accepts: an untouched row sends no volume, a changed one does. */
    @Test fun untouchedRowKeepsTheSignedVolume() = runBlocking {
        val uzun = line.copy(bajarilgan = 1.23456789)
        assertEquals(0, acceptValue(uzun, acceptPrefill(uzun))!!.compareTo(BigDecimal("1.23456789")))
        assertNull(acceptValue(uzun, "2m"))
        suspend fun satr(l: NaryadLine, v: BigDecimal): JsonObject {
            val api = Fake { _, _ -> ApiResult(200, j("""{"ok":true,"natija":{"ok":true}}""")) }
            NaryadQabul(api).qabul(7, detail.copy(lines = listOf(l)), mapOf(11L to v), "op-1")
            return api.calls.last().second!!.jsonObject["yuk"]!!.jsonObject["qatorlar"]!!.jsonArray[0].jsonObject
        }
        assertNull(satr(uzun, acceptValue(uzun, acceptPrefill(uzun))!!)["qabul_hajm"])
        assertEquals("12.0", satr(uzun, BigDecimal("1.2"))["qabul_hajm"]!!.jsonPrimitive.content)
        assertEquals("100.0", satr(uzun.copy(bajarilgan = null), BigDecimal.TEN)["qabul_hajm"]!!.jsonPrimitive.content)
    }

    /** A bare {ok:true} fact answer is not data: the fact stays unknown, never 0. */
    @Test fun okOnlyFactAnswerStaysUnknown() = runBlocking {
        val api = Fake { _, _ -> ApiResult(200, j("""{"ok":true}""")) }
        val r = NaryadQabul(api).qabul(7, detail, mapOf(11L to BigDecimal.ONE), "op-1")
        assertTrue(r.faktNomalum)
        assertEquals(JsonNull, api.calls.last().second!!.jsonObject["yuk"]!!.jsonObject["qatorlar"]!!.jsonArray[0].jsonObject["fakt_hozir"])
    }

    @Test fun acceptErrorsAndOperationId() {
        assertEquals("NETWORK", acceptCode(ApiResult(0, null)))
        assertEquals("STALE_VERSION", acceptCode(ApiResult(200, j("""{"ok":true,"natija":{"ok":false,"code":"STALE_VERSION"}}"""))))
        assertEquals("HTTP 500", acceptCode(ApiResult(500, null)))
        var n = 0
        val op = QabulOp { "op${++n}" }
        val a = op.idFor(5, 3, mapOf(1L to BigDecimal("2")))
        assertEquals(a, op.idFor(5, 3, mapOf(1L to BigDecimal("2.0"))))
        assertNotEquals(a, op.idFor(5, 3, mapOf(1L to BigDecimal("3"))))
    }

    @Test fun waitingGroupIsReportedOrdersOnly() {
        assertTrue(naryadInGroup("bajarildi", NaryadGroup.WAITING))
        assertEquals(false, naryadInGroup("berildi", NaryadGroup.WAITING))
        assertTrue(naryadInGroup("berildi", NaryadGroup.OPEN))
    }

    @Test fun unitPriceAndTotalComputeEachOther() {
        assertEquals(33.33, narxHisob("3", "100", true).unit!!, 0.0)
        assertEquals(300.0, narxHisob("3", "100", false).total!!, 0.0)
        assertNull(narxHisob("", "100", true).unit); assertNull(narxHisob("3", "", false).total)
        assertEquals("12.5", unitPriceWire("4", "50", true)); assertNull(unitPriceWire("", "50", true)); assertEquals("1200.5", unitPriceWire("", "1 200,5", false))
    }

    @Test fun receiptCarriesVatStateAndDocument() {
        val i = KirimInput("prixod", "Sement", "t", "2", "100", PriceMode.WITH, "2026-12-23", null, "op", vatUnknown = true, docNo = " SF-9 ", docDate = "2026-12-20")
        val b = yozBody(1, 2, i)
        assertEquals("nomalum", b["nds_holati"]!!.jsonPrimitive.content); assertNull(b["narx_rejim"])
        assertEquals("SF-9", b["sf"]!!.jsonPrimitive.content); assertEquals("Hujjat sanasi: 2026-12-20", b["izoh"]!!.jsonPrimitive.content)
        val out = yozBody(1, 2, i.copy(kind = "chiqim"))
        assertNull(out["narx"]); assertNull(out["sf"]); assertNull(out["nds_holati"])
        assertTrue(priceNotStored(ApiResult(200, j("""{"ok":true,"narx_saqlanmadi":true}"""))))
        assertEquals(false, priceNotStored(ApiResult(200, j("""{"ok":true}"""))))
    }

    @Test fun todayReadersRejectOkOnlyAndGroupWaiting() = runBlocking {
        val bare = MaydonManba(Fake { _, _ -> ApiResult(200, j("""{"ok":true}""")) })
        assertTrue(bare.qabulKutayotgan(1, 2) is Manba.Yoq)
        assertTrue(bare.texnikaKutishi(1, 2, "2026-12-23") is Manba.Yoq)
        val m = MaydonManba(Fake { _, b ->
            if (b!!.jsonObject["soro"]!!.jsonPrimitive.content == "naryad_ol_v1")
                ApiResult(200, j("""{"ok":true,"natija":{"ok":true,"naryadlar":[{"id":5,"raqam":"N-5","usta_nom":"Usta","holat":"bajarildi"},{"id":6,"holat":"berildi"}]}}"""))
            else ApiResult(200, j("""{"ok":true,"natija":{"ok":true,"reyslar":[
                {"sana":"2026-12-23","holat":"tugadi","mashina_nomi":"Mikser","taqsimot":[{"obyekt_id":2}],"kutish_daqiqa":30},
                {"sana":"2026-12-23","holat":"tugadi","mashina_nomi":"Mikser","taqsimot":[{"obyekt_id":2}],"kutish_daqiqa":15},
                {"sana":"2026-12-23","holat":"bekor","mashina_nomi":"Mikser","taqsimot":[{"obyekt_id":2}],"kutish_daqiqa":99},
                {"sana":"2026-12-23","holat":"tugadi","mashina_nomi":"Kran","taqsimot":[{"obyekt_id":3}],"kutish_daqiqa":20}]}}"""))
        })
        assertEquals(listOf(5L), (m.qabulKutayotgan(1, 2) as Manba.Bor).qatorlar.map { it.id })
        val k = (m.texnikaKutishi(1, 2, "2026-12-23") as Manba.Bor).qatorlar.single()
        assertEquals(45.0, k.daqiqa, 0.0); assertEquals(2, k.reys)
    }

    @Test fun foremanGetsTodayAndAcceptanceButtons() {
        val all = setOf("foto", "ombor", "naryad")
        assertTrue(MaydonAmal.HOLAT in maydonAmallari("prorab", all)); assertTrue(MaydonAmal.NARYAD in maydonAmallari("prorab", all))
        assertEquals(false, MaydonAmal.NARYAD in maydonAmallari("usta", all))
        assertEquals(false, MaydonAmal.HOLAT in maydonAmallari("omborchi", all))
    }
}
