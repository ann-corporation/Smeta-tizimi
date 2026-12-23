package uz.anncorp.smeta.core.skaner

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi

class QrHolatShlyuzTest {
    private val link = "https://app.example.test/t/abcDEF123456"
    private fun j(s: String) = Json.parseToJsonElement(s).jsonObject
    private fun javob(xulosa: String, amallar: String = "[]") = """{"ok":true,"xulosa":"$xulosa","sarlavha":"Sinov xulosa","izoh":"Sinov izoh","hujjat":{"turi":"f2","turi_nom":"Forma-2","raqam":"7","kompaniya":"SINOV"},
        "dalil":{"ozgargan":[{"kalit":"narxlar","nom":"Narx va summalar"}]},"korish_izoh":"","amallar":$amallar,"tomon":{"bogliq":[{"tur":"forma3","raqam":"3","sana":"2027-01-31"},{"tur":"begona"}]},"imzolar":[]}"""

    private class Api(val r: ApiResult) : BffApi {
        val calls = mutableListOf<String>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult { calls += "$method $path"; return r }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult = ApiResult(404, null)
    }
    private class Ochiq : QrHolatManba {
        var soni = 0
        override suspend fun holat(havola: String): QrNatija { soni++; return QrNatija(QrXulosa.IMZOSIZ, amal = QrAmal(QrAmal.Tur.SAYTDA, havola)) }
    }

    @Test fun everyServerVerdictHasItsOwnMeaning() {
        val kutilgan = mapOf("amalda" to QrXulosa.HAQIQIY, "qoralama" to QrXulosa.IMZOSIZ, "bekor" to QrXulosa.BEKOR, "yangi_tahrir" to QrXulosa.ESKIRGAN, "ozgargan" to QrXulosa.OZGARGAN,
            "kuzatilmaydi" to QrXulosa.ANIQLANMADI, "imzo_yaroqsiz" to QrXulosa.NOTOGRI, "yangi_kod" to QrXulosa.ANIQLANMADI)
        kutilgan.forEach { (k, v) -> assertEquals(k, v, qrHolatNatija(j(javob(k)), link)?.xulosa) }
        val n = qrHolatNatija(j(javob("ozgargan")), link)!!
        assertEquals("Sinov xulosa", n.sarlavha); assertEquals(listOf("Narx va summalar"), n.ozgargan); assertEquals(listOf("Forma-3 № 3 2027-01-31"), n.bogliq.map { it.nom })
        assertNull(qrHolatNatija(j("""{"ok":true}"""), link))
    }

    @Test fun nextActionStaysOnOurSite() {
        val n = qrHolatNatija(j(javob("qoralama", """[{"kalit":"x","nom":"Yomon","havola":"https://evil.test/a"},{"kalit":"y","nom":"Yomon","havola":"//evil.test"},{"kalit":"taqdim_qaror","nom":"Qabul qilish","izoh":"Kutilmoqda","havola":"/admin/taqdimlar?id=4"}]""")), link)!!
        assertEquals(QrAmal(QrAmal.Tur.SERVER, "https://app.example.test/admin/taqdimlar?id=4", "Qabul qilish", "Kutilmoqda"), n.amal)
        assertEquals(QrAmal(QrAmal.Tur.JORIY_NUSXA, "https://app.example.test/t/NEWtoken123"), qrHolatNatija(j(javob("yangi_tahrir", """[{"kalit":"joriy_nusxa","nom":"J","havola":"/t/NEWtoken123"}]""")), link)!!.amal)
    }

    @Test fun publicCheckOnlyWhenTheGatewayCannotServe() = runTest {
        suspend fun sina(r: ApiResult, h: String = link): Triple<QrXulosa, Int, List<String>> { val a = Api(r); val o = Ochiq(); val x = ShlyuzQrManba(a, o).holat(h).xulosa; return Triple(x, o.soni, a.calls) }
        assertEquals(Triple(QrXulosa.BEKOR, 0, listOf("GET /api/qr-holat?token=abcDEF123456")), sina(ApiResult(200, j(javob("bekor")))))
        assertEquals(QrXulosa.TOPILMADI to 0, sina(ApiResult(404, j("""{"ok":false,"code":"TOPILMADI"}"""), "TOPILMADI")).let { it.first to it.second })
        for (r in listOf(ApiResult(401, null), ApiResult(403, null), ApiResult(404, null), ApiResult(503, null, "SERVER_YANGILANMAGAN"))) assertEquals(1, sina(r).second)
        // «Could not read» stays «unknown»: a stornoed act must not turn into a valid signature.
        for (r in listOf(ApiResult(500, null, "SERVER_XATO"), ApiResult(0, null), ApiResult(429, null), ApiResult(200, j("""{"ok":true}""")))) assertEquals(QrXulosa.ANIQLANMADI to 0, sina(r).let { it.first to it.second })
        assertTrue(sina(ApiResult(500, null), "https://app.example.test/tekshir/04HMA-SW9NF").let { it.second == 1 && it.third.isEmpty() })
    }

    @Test fun shortCodeUsesTheSameVerdict() {
        val kod = "https://app.example.test/tekshir/04HMA-SW9NF"
        val n = qrNatija(200, j("""{"ok":true,"imzolar":[{"imzolovchi":"Sinov","holat":"haqiqiy"}],"qr":${javob("bekor")}}"""), kod)
        assertEquals(QrXulosa.BEKOR, n.xulosa); assertEquals(1, n.imzolar.size)
        assertEquals(QrXulosa.HAQIQIY, qrNatija(200, j("""{"ok":true,"imzolar":[{"holat":"haqiqiy"}]}"""), kod).xulosa)
    }
}
