package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi

/** A version conflict is sent exactly once more, with the same arguments, and ends with a plain message. */
class ZiddiyatTest {
    private data class Chaqiruv(val path: String, val method: String, val body: JsonElement?, val etag: String?)

    private class Soxta(private vararg val javoblar: ApiResult) : BffApi {
        val chaqiruvlar = mutableListOf<Chaqiruv>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            chaqiruvlar += Chaqiruv(path, method, body, etag)
            return javoblar[minOf(chaqiruvlar.size, javoblar.size) - 1]
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(200, null)
    }

    private val tana = Json.parseToJsonElement("""{"amal":"fakt_yoz_v2","operation_id":"00000000-0000-4000-8000-000000000001"}""")
    private fun javob(status: Int, json: String, code: String?) = ApiResult(status, Json.parseToJsonElement(json), code)
    private val ziddiyat = javob(409, """{"ok":false,"code":"CONFLICT"}""", "CONFLICT")

    @Test fun ikkinchi_urinish_bir_xil_argument_bilan() = runBlocking<Unit> {
        val s = Soxta(ziddiyat, javob(200, """{"ok":true}""", null))
        val r = ZiddiyatApi(s).bff("/api/sb-yoz", "POST", tana)
        assertEquals(200, r.status)
        val kutilgan = Chaqiruv("/api/sb-yoz", "POST", tana, null)
        assertEquals(listOf(kutilgan, kutilgan), s.chaqiruvlar)
    }

    @Test fun ikki_marta_ziddiyat_oddiy_xabar_va_boshqa_urinish_yoq() = runBlocking<Unit> {
        val s = Soxta(ziddiyat)
        val r = ZiddiyatApi(s).bff("/api/sb-yoz", "POST", tana)
        assertEquals(2, s.chaqiruvlar.size)
        assertEquals(409, r.status)
        assertEquals("CONFLICT", r.code)
        assertEquals(JsonPrimitive(st(ZIDDIYAT_MATNI)), (r.body as JsonObject)["error"])
        assertEquals(st(ZIDDIYAT_MATNI), ziddiyatMatni(r))
    }

    @Test fun pt409_kodi_tanadan_ham_taniladi() = runBlocking<Unit> {
        val s = Soxta(javob(409, """{"code":"PT409"}""", null))
        ZiddiyatApi(s).bff("/api/ombor-buyruq", "POST", tana)
        assertEquals(2, s.chaqiruvlar.size)
    }

    @Test fun boshqa_409_oqish_va_boshqa_xato_qayta_yuborilmaydi() = runBlocking<Unit> {
        val rad = javob(409, """{"ok":false,"code":"KIRISH_RAD_BLOK"}""", "KIRISH_RAD_BLOK")
        listOf(rad to "POST", ziddiyat to "GET", javob(503, "{}", null) to "POST", javob(409, """{"ok":false}""", null) to "POST").forEach { (j, usul) ->
            val s = Soxta(j)
            val r = ZiddiyatApi(s).bff("/api/sb-yoz", usul, tana)
            assertEquals(1, s.chaqiruvlar.size)
            assertEquals(j, r)
        }
        assertNull(ziddiyatMatni(rad))
    }

    @Test fun bosh_joy_menyusi_orqaga_faqat_mumkin_bolganda() {
        var soni = 0
        val bor = sahifaBandlari({ soni++ }, { soni += 10 }, { soni += 100 }, { soni += 1000 })
        assertEquals(4, bor.size)
        bor.forEach { it.ishlat() }
        assertEquals(1111, soni)
        assertEquals(3, sahifaBandlari({}, null, {}, {}).size)
    }
}
