package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import uz.anncorp.smeta.core.data.ANDROID_ORIGIN
import uz.anncorp.smeta.core.data.NativeHeadersInterceptor

/** Klient mavjud qurilma interceptor'i bilan POST /api/suhbat {amal:"royxat"} yuboradi va javobni saytdagi kodlar bilan o'qiydi. */
class SuhbatKlientTest {
    private lateinit var server: MockWebServer
    private var chiqdi = 0

    @Before fun setUp() { server = MockWebServer().apply { start() } }
    @After fun tearDown() { server.shutdown() }

    private fun klient(token: String? = "t".repeat(43)): SuhbatKlient {
        val http = OkHttpClient.Builder().addInterceptor(NativeHeadersInterceptor({ token }, "0.1.1") { chiqdi++ }).build()
        return SuhbatKlient(http, server.url("/"))
    }

    @Test fun royxat_sorovi_bearer_bilan_va_javob_oqiladi() = runTest {
        server.enqueue(MockResponse().setBody("""{"ok":true,"men":3,"royxat":[{"suhbat":"dm-3-17","turi":"dm","nom":null,"kompaniya_id":null,"hamroh":17,
            "oxirgi_seq":2,"oxirgi_vaqt":10,"oxirgi_muallif":17,"oxirgi_korinish":"Salom","oqilgan":1,"oqilmagan":1}],"profillar":{"17":{"id":17,"ism":"Ali"}}}"""))
        val r = klient().royxat()
        val req = server.takeRequest()
        assertEquals("/api/suhbat", req.path)
        assertEquals("POST", req.method)
        assertEquals("Bearer " + "t".repeat(43), req.getHeader("Authorization"))
        assertEquals(ANDROID_ORIGIN, req.getHeader("Origin"))
        assertEquals("royxat", Json.parseToJsonElement(req.body.readUtf8()).jsonObject["amal"]!!.jsonPrimitive.content)
        assertTrue(r is SuhbatNatija.Tayyor)
        val j = (r as SuhbatNatija.Tayyor).qiymat
        assertEquals(1, j.royxat.single().oqilmagan)
        assertEquals("Ali", j.profillar["17"]?.ism)
    }

    @Test fun suhbat_yoqilmagan_yopiq_qaytadi() = runTest {
        server.enqueue(MockResponse().setResponseCode(503).setBody("""{"ok":false,"code":"SUHBAT_OCHIQ_EMAS"}"""))
        assertEquals(SuhbatNatija.Yopiq, klient().royxat())
    }

    @Test fun server_xatosi_kod_bilan() = runTest {
        server.enqueue(MockResponse().setResponseCode(503).setBody("""{"ok":false,"code":"AUTHORITY_UNAVAILABLE"}"""))
        assertEquals(SuhbatNatija.Xato("AUTHORITY_UNAVAILABLE", 503), klient().royxat())
        server.enqueue(MockResponse().setResponseCode(502).setBody("<html>"))
        assertEquals(SuhbatNatija.Xato("HTTP 502", 502), klient().royxat())
        server.enqueue(MockResponse().setBody("""{"ok":true,"royxat":"buzuq"}"""))
        assertEquals(SuhbatNatija.Xato("SHAKL", 200), klient().royxat())
    }

    @Test fun sessiya_rad_etilsa_mavjud_chiqish_yoli_ishlaydi() = runTest {
        server.enqueue(MockResponse().setResponseCode(401).setBody("""{"ok":false,"code":"SESSIYA_YOQ"}"""))
        assertEquals(SuhbatNatija.Xato("SESSIYA_YOQ", 401), klient().royxat())
        assertEquals(1, chiqdi)
    }

    @Test fun tarmoq_yoq() = runTest {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        assertEquals(SuhbatNatija.Tarmoq, klient().royxat())
    }

    @Test fun sayt_yollari_faqat_yaroqli_id_bilan() {
        assertEquals("/admin/suhbatlar?s=dm-3-17", SuhbatYol.bilet("dm-3-17"))
        assertEquals("/q/bosh?s=dm-3-17", SuhbatYol.veb("dm-3-17"))
        assertNull(SuhbatYol.bilet("dm-3-17&next=//evil"))
        assertNull(SuhbatYol.veb("x"))
        // Server BILET_YOL naqshi (frontend/functions/_shared/mobil-bilet.ts) bilan mos: /admin/... + [A-Za-z0-9_=&.%-] so'rov qismi.
        val biletYol = Regex("^/admin(?:/[A-Za-z0-9_.~-]+)*(?:\\?[A-Za-z0-9_=&.%-]*)?$")
        listOf(SuhbatYol.bilet("g-0f8fad5b-d9cb-469f-a165-70867728950e")!!, SuhbatYol.ROYXAT_BILET, SuhbatYol.YANGI_BILET).forEach { assertTrue(it, biletYol.matches(it)) }
    }

    @Test fun bilet_havolasi_faqat_oz_serverga() {
        assertTrue(SuhbatYol.bizningServer("https://qurai.uz/api/mobil/web-kirish?b=x", "https://qurai.uz"))
        assertFalse(SuhbatYol.bizningServer("https://qurai.uz.evil.com/x", "https://qurai.uz"))
        assertFalse(SuhbatYol.bizningServer("http://qurai.uz/x", "https://qurai.uz"))
        assertFalse(SuhbatYol.bizningServer(null, "https://qurai.uz"))
        assertFalse(SuhbatYol.bizningServer("::", "https://qurai.uz"))
    }

    private class BiletApi(val javob: uz.anncorp.smeta.core.data.ApiResult) : uz.anncorp.smeta.core.data.BffApi {
        var soralgan: String? = null
        override suspend fun bff(path: String, method: String, body: kotlinx.serialization.json.JsonElement?, etag: String?) = uz.anncorp.smeta.core.data.ApiResult(404, null)
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = uz.anncorp.smeta.core.data.ApiResult(404, null)
        override suspend fun webTicket(path: String): uz.anncorp.smeta.core.data.ApiResult { soralgan = path; return javob }
    }

    @Test fun imzoli_url_bilet_yoki_oddiy_sahifa() = runTest {
        val id = "dm-3-17"
        val yaxshi = BiletApi(uz.anncorp.smeta.core.data.ApiResult(200, Json.parseToJsonElement("""{"ok":true,"url":"https://qurai.uz/api/mobil/web-kirish?b=x"}""")))
        assertEquals("https://qurai.uz/api/mobil/web-kirish?b=x", SuhbatYol.imzoliUrl(yaxshi, SuhbatYol.bilet(id)!!, SuhbatYol.veb(id)!!, "https://qurai.uz"))
        assertEquals("/admin/suhbatlar?s=dm-3-17", yaxshi.soralgan)
        // Begona server, rad etish va tarmoq xatosi — oddiy qobiq sahifasi.
        val begona = BiletApi(uz.anncorp.smeta.core.data.ApiResult(200, Json.parseToJsonElement("""{"ok":true,"url":"https://evil.example/x"}""")))
        assertEquals("https://qurai.uz/q/bosh?s=dm-3-17", SuhbatYol.imzoliUrl(begona, SuhbatYol.bilet(id)!!, SuhbatYol.veb(id)!!, "https://qurai.uz/"))
        val rad = BiletApi(uz.anncorp.smeta.core.data.ApiResult(401, null, "DEVICE_AUTH_REQUIRED"))
        assertEquals("https://qurai.uz/q/bosh?yangi=1", SuhbatYol.imzoliUrl(rad, SuhbatYol.YANGI_BILET, SuhbatYol.YANGI_VEB, "https://qurai.uz"))
        val tarmoq = BiletApi(uz.anncorp.smeta.core.data.ApiResult(0, null))
        assertEquals("https://qurai.uz/q/bosh", SuhbatYol.imzoliUrl(tarmoq, SuhbatYol.ROYXAT_BILET, SuhbatYol.ROYXAT_VEB, "https://qurai.uz"))
    }
}
