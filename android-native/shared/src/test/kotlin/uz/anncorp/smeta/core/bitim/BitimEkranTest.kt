package uz.anncorp.smeta.core.bitim

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi

/** `/api/bitim` ni o'rnini bosuvchi soxta server: so'rovlar yozib olinadi, javoblar [javob] dan. */
private class SoxtaApi(var javob: (String, String, JsonElement?) -> ApiResult) : BffApi {
    val sorovlar = mutableListOf<Triple<String, String, JsonElement?>>()
    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult { sorovlar += Triple(path, method, body); return javob(path, method, body) }
    override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
}

private fun ok(s: String) = ApiResult(200, Json.parseToJsonElement(s))

private const val ROYXAT = """{"ok":true,"bitimlar":[{"id":5,"turi":"pudrat","turi_nom":"Pudrat","nom":"Pudrat №1","mening_rolim":"buyurtmachi","holat":"faol","qarshi_tomon":"Ijrochi","obyektlar":[],"holat_chizigi":{"joriy":"ijro","qadamlar":[]}}]}"""
private const val TAFSILOT = """{"ok":true,"bitim":{"id":5,"turi":"pudrat","turi_nom":"Pudrat","nom":"Pudrat №1","mening_rolim":"buyurtmachi","holat":"faol","tomonlar":[{"rol":"buyurtmachi","nom":"Biz","holat":"faol","ozimiz":true}],"holat_chizigi":{"joriy":"ijro","qadamlar":[{"kalit":"kelishuv","bajarildi":true}]}}}"""
private const val SUHBAT = """{"ok":true,"mening_rolim":"buyurtmachi","kartalar":[{"id":10,"qadam":"ijro","turi":"imzo","sarlavha":"Akt","muallif_rol":"ijrochi","muallif_nom":"Ali","kutilgan_rol":"buyurtmachi","holat":"ochiq","yaratildi":"2026-12-17T09:05:00Z"}],"takliflar":[],"mehmonlar":[]}"""

@OptIn(ExperimentalCoroutinesApi::class)
class BitimEkranTest {
    private fun server(yoz: ApiResult = ok("""{"ok":true}""")) = SoxtaApi { path, metod, _ ->
        when {
            metod == "POST" -> yoz
            "suhbat=1" in path -> ok(SUHBAT)
            "bitim_id=" in path -> ok(TAFSILOT)
            else -> ok(ROYXAT)
        }
    }

    @Test fun royxat_tafsilot_va_suhbat_mavjud_endpointdan_oqiladi() = runTest {
        val api = server(); val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, kabinet = null, bitimId = 5L)
        testScheduler.advanceUntilIdle()
        val h = e.holat.value
        assertEquals(Yuk.TAYYOR, h.royxatYuk); assertEquals(1, h.royxat.size)
        assertEquals(Yuk.TAYYOR, h.tafsilotYuk); assertEquals("Pudrat №1", h.tafsilot?.nom)
        assertEquals(Yuk.TAYYOR, h.suhbatYuk); assertEquals(1, h.suhbat?.kartalar?.size)
        val yollar = api.sorovlar.map { it.first }
        assertTrue("/api/bitim?kompaniya_id=7" in yollar)
        assertTrue("/api/bitim?kompaniya_id=7&bitim_id=5" in yollar)
        assertTrue("/api/bitim?kompaniya_id=7&bitim_id=5&suhbat=1" in yollar)
        assertTrue(api.sorovlar.all { it.second == "GET" })
    }

    @Test fun imzola_serverga_karta_amal_yuboradi_va_lentani_qayta_oqiydi() = runTest {
        val api = server(); val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        api.sorovlar.clear()
        e.amal(10L, imzola = true); testScheduler.advanceUntilIdle()
        val post = api.sorovlar.first { it.second == "POST" }.third!!.jsonObject
        assertEquals("karta_amal", post["amal"]!!.jsonPrimitive.content)
        assertEquals("imzola", post["amal_turi"]!!.jsonPrimitive.content)
        assertEquals("10", post["karta_id"]!!.jsonPrimitive.content); assertEquals("7", post["kompaniya_id"]!!.jsonPrimitive.content); assertEquals("5", post["bitim_id"]!!.jsonPrimitive.content)
        assertTrue(api.sorovlar.any { it.first.endsWith("suhbat=1") })
        assertFalse(e.holat.value.band); assertNull(e.holat.value.xato)
    }

    @Test fun korildi_amali_va_xabar_yozish_payload() = runTest {
        var n = 0
        val api = server(); val e = BitimEkran(BitimKlient(api) { "uuid-${++n}" }, TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        e.amal(10L, imzola = false); testScheduler.advanceUntilIdle()
        assertEquals("korildi", api.sorovlar.last { it.second == "POST" }.third!!.jsonObject["amal_turi"]!!.jsonPrimitive.content)
        var natija: Boolean? = null
        e.yoz("Salom\nbitim") { natija = it }; testScheduler.advanceUntilIdle()
        assertEquals(true, natija)
        val p = api.sorovlar.last { it.second == "POST" }.third!!.jsonObject
        assertEquals("karta", p["amal"]!!.jsonPrimitive.content); assertEquals("xabar", p["turi"]!!.jsonPrimitive.content)
        assertEquals("ijro", p["qadam"]!!.jsonPrimitive.content); assertEquals("Salom", p["sarlavha"]!!.jsonPrimitive.content)
        assertEquals("uuid-1", p["operation_id"]!!.jsonPrimitive.content)
        assertEquals("null", p["ota_karta_id"]!!.jsonPrimitive.content); assertEquals("null", p["kutilgan_rol"]!!.jsonPrimitive.content)
    }

    @Test fun javob_ota_kartaga_bogllanadi_va_yuborilgach_tozalanadi() = runTest {
        val api = server(); val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        e.javob(10L); e.yoz("Roziman") {}; testScheduler.advanceUntilIdle()
        val p = api.sorovlar.last { it.second == "POST" }.third!!.jsonObject
        assertEquals("javob", p["turi"]!!.jsonPrimitive.content); assertEquals("10", p["ota_karta_id"]!!.jsonPrimitive.content); assertEquals("ijro", p["qadam"]!!.jsonPrimitive.content)
        assertNull(e.holat.value.javobKarta)
    }

    @Test fun oflayn_yozish_yuborilmaydi_aniq_xato_va_matn_saqlanadi() = runTest {
        val api = SoxtaApi { path, metod, _ ->
            if (metod == "POST") ApiResult(0, null) else if ("suhbat=1" in path) ok(SUHBAT) else if ("bitim_id=" in path) ok(TAFSILOT) else ok(ROYXAT)
        }
        val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        var natija: Boolean? = null
        e.yoz("Salom") { natija = it }; testScheduler.advanceUntilIdle()
        assertEquals(false, natija)
        assertEquals(BitimXato(oflayn = true), e.holat.value.xato)
        assertFalse(e.holat.value.band)
        e.amal(10L, true); testScheduler.advanceUntilIdle()
        assertTrue(e.holat.value.xato!!.oflayn)
    }

    @Test fun server_rad_etsa_serverning_matni_korsatiladi() = runTest {
        val api = SoxtaApi { path, metod, _ ->
            if (metod == "POST") ApiResult(403, Json.parseToJsonElement("""{"ok":false,"code":"RUXSAT_YOQ","error":"Bu karta sizga kutilmagan"}""")) else if ("suhbat=1" in path) ok(SUHBAT) else if ("bitim_id=" in path) ok(TAFSILOT) else ok(ROYXAT)
        }
        val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        e.amal(10L, true); testScheduler.advanceUntilIdle()
        assertEquals(BitimXato(false, "Bu karta sizga kutilmagan"), e.holat.value.xato)
    }

    @Test fun tomon_bolmagan_bitim_yopiq_holatda_suhbat_sorovi_yuborilmaydi() = runTest {
        val api = SoxtaApi { path, _, _ -> if ("bitim_id=" in path) ApiResult(404, Json.parseToJsonElement("""{"ok":false,"code":"TOPILMADI"}""")) else ok(ROYXAT) }
        val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        assertEquals(Yuk.YOPIQ, e.holat.value.tafsilotYuk)
        assertTrue(api.sorovlar.none { "suhbat=1" in it.first })
    }

    @Test fun royxat_oflayn_va_xato_holatlari() = runTest {
        val oflayn = SoxtaApi { _, _, _ -> ApiResult(0, null) }
        val e1 = BitimEkran(BitimKlient(oflayn), TestScope(StandardTestDispatcher(testScheduler)))
        e1.ochish(7L); testScheduler.advanceUntilIdle()
        assertEquals(Yuk.OFLAYN, e1.holat.value.royxatYuk)
        val xato = SoxtaApi { _, _, _ -> ApiResult(500, null) }
        val e2 = BitimEkran(BitimKlient(xato), TestScope(StandardTestDispatcher(testScheduler)))
        e2.ochish(7L); testScheduler.advanceUntilIdle()
        assertEquals(Yuk.XATO, e2.holat.value.royxatYuk)
    }

    @Test fun kompaniya_almashsa_oldingi_kompaniya_bitimi_qolmaydi_va_kompaniyasiz_sorov_yoq() = runTest {
        val api = server(); val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        e.ochish(8L); testScheduler.advanceUntilIdle()
        assertNull(e.holat.value.tafsilot); assertNull(e.holat.value.tanlangan)
        api.sorovlar.clear()
        e.ochish(null); testScheduler.advanceUntilIdle()
        assertTrue(api.sorovlar.isEmpty())
    }

    @Test fun korinadi_va_tablar_tur_rol_bilan() = runTest {
        val api = server(); val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        val kab = uz.anncorp.smeta.core.qobiq.QobiqBitim.kabinetlar()
        assertEquals(1, e.korinadi(e.holat.value, kab).size)
        e.kabinet("yetkazuvchi"); assertEquals(0, e.korinadi(e.holat.value, kab).size)
        e.kabinet("zakazchik"); assertEquals(1, e.korinadi(e.holat.value, kab).size)
        e.chip("subpudrat"); assertEquals(0, e.korinadi(e.holat.value, kab).size)
        assertTrue(e.tablar(e.holat.value).any { it.kod == "zakazchik" })
        assertNotNull(e.holat.value.tafsilot)
    }

    @Test fun ikki_marta_bosish_band_vaqtida_ushlanadi() = runTest {
        val api = server(); val e = BitimEkran(BitimKlient(api), TestScope(StandardTestDispatcher(testScheduler)))
        e.ochish(7L, bitimId = 5L); testScheduler.advanceUntilIdle()
        api.sorovlar.clear()
        e.amal(10L, true); e.amal(10L, true); testScheduler.advanceUntilIdle()
        assertEquals(1, api.sorovlar.count { it.second == "POST" })
    }
}
