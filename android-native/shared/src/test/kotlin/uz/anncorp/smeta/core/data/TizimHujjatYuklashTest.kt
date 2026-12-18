package uz.anncorp.smeta.core.data

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.MultipartBody
import okio.Buffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Disk save of a generated system document: the same multipart fields and the same deterministic operation_id as the site (t2-hujjat-arxiv.ts / t2-hujjat-canonical.ts). */
class TizimHujjatYuklashTest {
    private val param = TizimHujjatYuklash.Param(8, null, null, "kompaniya_tender_bayonnoma", null, "kompaniya_tender_bayonnoma", 77, "kompaniya_tender_bayonnoma:k8:-:77", "Tender bayonnomasi — №", null, "tender-bayonnoma-T-1.xlsx", "hello".toByteArray())

    @Test fun operationIdEqualsTheSitesArxivOperationId() {
        val sha = sha256Hex("hello".toByteArray())
        assertEquals("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824", sha)
        // vector from node: arxivOperationId(8, null, 'kompaniya_tender_bayonnoma', sha)
        assertEquals("93809d89-96eb-44fc-8623-a4b7eebbc41f", TizimHujjatYuklash.operationId(8, null, "kompaniya_tender_bayonnoma", sha))
        assertEquals("1f087c97-c700-4881-a5f2-2b72ce859ec0", TizimHujjatYuklash.operationId(8, 21, "esf", sha))
    }

    private fun fields(b: MultipartBody): Map<String, String> = b.parts.associate { p ->
        val name = Regex("name=\"([^\"]+)\"").find(p.headers!!["Content-Disposition"]!!)!!.groupValues[1]
        name to (if (name == "fayl") "<file>" else Buffer().also { p.body.writeTo(it) }.readUtf8())
    }

    @Test fun formHasTheSitesFieldsAndNoObyektWhenCompanyLevel() {
        val f = fields(TizimHujjatYuklash.forma(param))
        assertEquals("8", f["kompaniya_id"]); assertNull(f["obyekt_id"]); assertNull(f["loyiha_id"]); assertNull(f["revision"]); assertNull(f["shartnoma_id"])
        assertEquals("kompaniya_tender_bayonnoma", f["turi"]); assertEquals("kompaniya_tender_bayonnoma", f["manba_turi"])
        assertEquals("kompaniya_tender_bayonnoma:k8:-:77", f["hujjat_kalit"]); assertEquals("Tender bayonnomasi — №", f["korinish_nom"]); assertEquals("77", f["manba_id"])
        assertEquals("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824", f["sha256"]); assertEquals("5", f["size"])
        assertEquals("93809d89-96eb-44fc-8623-a4b7eebbc41f", f["operation_id"])
        assertTrue(f.containsKey("fayl"))
        val w = fields(TizimHujjatYuklash.forma(TizimHujjatYuklash.Param(8, 21, 3, "esf", "2026-11", "esf", null, "esf:21:2026-11", "ESF", 9, "a.xlsx", "x".toByteArray())))
        assertEquals("21", w["obyekt_id"]); assertEquals("3", w["loyiha_id"]); assertEquals("2026-11", w["revision"]); assertEquals("9", w["shartnoma_id"]); assertNull(w["manba_id"])
    }

    private class Api(val javob: ApiResult) : BffApi {
        var company = -1L; var obyekt: Long? = -1L; var n = 0
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?) = ApiResult(404, null)
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
        override suspend fun tizimUpload(companyId: Long, obyektId: Long?, body: okhttp3.RequestBody): ApiResult { company = companyId; obyekt = obyektId; n++; return javob }
    }

    private fun ok(s: String) = ApiResult(200, kotlinx.serialization.json.Json.parseToJsonElement(s))

    @Test fun uploadReportsServerAnswerAndNeverThrows() = runBlocking {
        val a = Api(ok("""{"ok":true,"document_id":5"""+"}"))
        assertTrue(TizimHujjatYuklash.yukla(a, param)); assertEquals(8L, a.company); assertNull(a.obyekt)
        assertFalse(TizimHujjatYuklash.yukla(Api(ok("""{"ok":false,"code":"QUOTA"}""")), param))
        assertFalse(TizimHujjatYuklash.yukla(Api(ApiResult(0, null)), param))
        assertFalse(TizimHujjatYuklash.yukla(Api(ApiResult(500, null)), param))
        val big = Api(ok("""{"ok":true}"""))
        assertFalse(TizimHujjatYuklash.yukla(big, TizimHujjatYuklash.Param(8, null, null, "t", null, "t", null, "k", "n", null, "f.xlsx", ByteArray(UPLOAD_MAX_BYTES + 1))))
        assertEquals(0, big.n)
        val boom = object : BffApi {
            override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?) = ApiResult(404, null)
            override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
            override suspend fun tizimUpload(companyId: Long, obyektId: Long?, body: okhttp3.RequestBody): ApiResult = error("net")
        }
        assertFalse(TizimHujjatYuklash.yukla(boom, param))
    }

    @Suppress("unused") private val keep: JsonObject? = null
    @Suppress("unused") private val keep2 = JsonPrimitive(1)
}
