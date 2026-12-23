package uz.anncorp.smeta.feature.logistika

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.HierarchySource
import uz.anncorp.smeta.core.data.HLink
import uz.anncorp.smeta.core.data.HLoyiha
import uz.anncorp.smeta.core.data.HShartnoma
import uz.anncorp.smeta.feature.haydovchi.navbatdan
import uz.anncorp.smeta.feature.haydovchi.parseReys

class LogistikaTest {
    private fun j(s: String): JsonElement = Json.parseToJsonElement(s)
    private val bare = j("""{"ok":true}""")

    private class Server(val javob: (String, JsonElement?) -> ApiResult) : BffApi {
        val sorovlar = mutableListOf<Pair<String, JsonElement?>>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult { sorovlar += path to body; return javob(path, body) }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
        override suspend fun bffBytes(path: String, maxBytes: Long) = uz.anncorp.smeta.core.data.BytesResult(404, null)
    }

    private fun amal(body: JsonElement?) = body!!.jsonObject["amal"]?.jsonPrimitive?.content

    @Test fun nuqta_faqat_toliq_va_chegarada() {
        assertNull(nuqta(null, 65.0)); assertNull(nuqta(91.0, 1.0)); assertNull(nuqta(0.0, 0.0))
        assertEquals(Nuqta(40.1, 65.3), nuqta(40.1, 65.3))
    }

    @Test fun navigator_hamma_bekat_va_zaxira_yollari() {
        assertTrue(navigatorHavolalar(emptyList()).isEmpty())
        val h = navigatorHavolalar(listOf(Nuqta(40.0, 65.0), Nuqta(40.5, 65.5)))
        assertEquals("yandexnavi://build_route_on_map?lat_to=40.500000&lon_to=65.500000&lat_via_0=40.000000&lon_via_0=65.000000", h[0].uri)
        assertEquals("ru.yandex.yandexnavi", h[0].paket)
        assertEquals("https://yandex.com/maps/?rtext=~40.000000,65.000000~40.500000,65.500000&rtt=auto", h[1].uri)
        assertEquals("geo:40.000000,65.000000?q=40.000000,65.000000", h[2].uri)
        assertNull(h[3].paket)
    }

    @Test fun manzil_qadamga_va_bekatlarga_qarab() {
        val a = Nuqta(40.0, 65.0); val b = Nuqta(41.0, 66.0)
        assertEquals("Yuklashga", keyingiManzil("bron", "A", a, "B", b, emptyList()).sarlavha)
        assertEquals(listOf(b), keyingiManzil("yolda", "A", a, "B", b, emptyList()).yol)
        val bk = listOf(Bekat(1, 9, 1, "J1", null, Nuqta(40.2, 65.0), true, true), Bekat(2, 9, 2, "J2", 5.0, Nuqta(40.3, 65.0), false, false), Bekat(3, 9, 3, "J3", null, Nuqta(40.4, 65.0), false, false))
        val m = keyingiManzil("yolda", "A", a, "B", b, bk)
        assertEquals("J2", m.nom); assertEquals(2, m.yol.size)
        // A stop without a point: no navigator rather than a route that skips it.
        assertTrue(keyingiManzil("yolda", "A", a, "B", b, bk.map { if (it.id == 3L) it.copy(nuqta = null) else it }).yol.isEmpty())
    }

    @Test fun katta_tugma_bekatlar_tugamaguncha_yetkazdi_bermaydi() {
        val ochiq = Bekat(2, 9, 1, "J", null, null, false, false)
        assertEquals(HaydovchiAmal.BekatKeldi(ochiq), haydovchiAmal("yolda", "yetkazdi", listOf(ochiq)))
        val kelgan = ochiq.copy(kelgan = true)
        assertEquals(HaydovchiAmal.BekatTushirdim(kelgan), haydovchiAmal("yolda", "yetkazdi", listOf(kelgan)))
        assertEquals(HaydovchiAmal.Yetkazish, haydovchiAmal("yolda", "yetkazdi", listOf(kelgan.copy(tushirilgan = true))))
        assertEquals(HaydovchiAmal.Qadam("keldi"), haydovchiAmal("bron", "keldi", listOf(ochiq)))
        // Queued presses count on the screen.
        assertTrue(korinadiganBekatlar(listOf(ochiq), listOf(2L to "tushirildi")).single().tushirilgan)
    }

    @Test fun bekat_yozuvi_navbatda_reysga_boglanadi_va_takrorlanmaydi() {
        val body = bekatBelgiBody(7, 3, "keldi", Nuqta(40.0, 65.0))
        assertEquals(bekatOperationId(3, "keldi"), body["operation_id"]!!.jsonPrimitive.content)
        val n = navbatdan("x", "yt_yoz", body.toString(), "PENDING", null)!!
        assertEquals(7L, n.bronId); assertEquals(3L, n.bekatId); assertEquals("keldi", n.belgi)
    }

    @Test fun reys_nuqtalari_oqiladi_nomalum_null() {
        val r = parseReys(j("""{"ok":true,"natija":{"ok":true,"bronlar":[{"id":1,"yuk_id":2,"holat":"bron","a_lat":40,"a_lng":65,"b_lat":null,"mening":true}]}}"""))!!.single()
        assertEquals(Nuqta(40.0, 65.0), r.a); assertNull(r.b)
    }

    @Test fun yalang_ok_javob_hech_qayerda_malumot_emas() {
        assertNull(parseBekatlar(bare)); assertNull(parseDoska(bare)); assertNull(parseYuklarim(bare)); assertNull(parseJoylar(bare))
        assertNull(parseObyektlar(bare)); assertNull(joyMasofasi(bare))
    }

    @Test fun taklif_liniya_va_daromad() {
        assertNull(parseTakliflar(bare)); assertNull(parseOnlayn(bare)); assertTrue(!uz.anncorp.smeta.feature.logistika.bajarildi(bare))
        val t = parseTakliflar(j("""{"ok":true,"natija":{"ok":true,"takliflar":[{"yuk_id":3,"nom":"Qum","a_nom":"A","b_nom":"B","joydan_km":2.4,"narx_taklif_qqs_siz":null,"soniya_qoldi":50}]}}"""))!!.single()
        assertEquals(3L, t.yukId); assertNull(t.narx)
        assertEquals(navbatJavobBody(3, true)["operation_id"], navbatJavobBody(3, true)["operation_id"])
        val r = parseReys(j("""{"ok":true,"natija":{"ok":true,"bronlar":[
            {"id":1,"holat":"yetkazildi","mening":true,"narx_qqs_siz":100,"yetkazildi_vaqt":"2026-12-23T10:00:00+05:00"},
            {"id":2,"holat":"yopildi","mening":true,"yetkazildi_vaqt":"2026-12-20T10:00:00+05:00"},
            {"id":3,"holat":"yetkazildi","mening":false,"narx_qqs_siz":900,"yetkazildi_vaqt":"2026-12-23T10:00:00+05:00"}]}}"""))!!
        val kun = java.time.LocalDate.parse("2026-12-23")
        assertEquals(Daromad(1, 100.0, 0), daromad(r, kun, kun))
        assertEquals(Daromad(2, 100.0, 1), daromad(r, kun.minusDays(6), kun))
        assertNull(daromad(r, kun.minusDays(30), kun.minusDays(20)))
    }

    @Test fun xulosa_va_guruh() {
        val now = java.time.Instant.parse("2026-12-23T10:00:00Z")
        fun y(holat: String, kerak: String? = null, gacha: String? = null) = DoskaYuk(1, "Qum", holat, null, null, null, null, 5, null, gacha, kerak, 0, 0, 0, null, null)
        assertEquals(DoskaGuruh.KECHIKKAN, doskaGuruh(y("yolda", kerak = "2026-12-23T09:00:00Z"), now))
        assertEquals(DoskaGuruh.YOLDA, doskaGuruh(y("bron", gacha = "2026-12-23"), now))
        assertEquals(DoskaGuruh.YOLDA, doskaGuruh(y("bron"), now))
        assertEquals(DoskaGuruh.YETKAZILDI, doskaGuruh(y("yopildi", kerak = "2020-01-01T00:00:00Z"), now))
        assertNull(doskaGuruh(y("bekor"), now))
        assertEquals(Daraja.XAVF, doskaXulosa(listOf(y("elon"), y("yolda", gacha = "2026-12-01")), now).daraja)
        assertEquals("{n} ta yukka haydovchi topilmagan", doskaXulosa(listOf(y("elon"), y("yolda")), now).matn)
        assertEquals(Daraja.TINCH, doskaXulosa(emptyList(), now).daraja)
    }

    @Test fun daraxt_loyiha_shartnoma_obyekt_va_obyektsiz() {
        val src = HierarchySource(listOf(HLoyiha(1, "Bog‘")), listOf(HShartnoma(10, "Obodonlashtirish", "7", 1)), listOf(HLink(5, 10)), mapOf(5L to 1L))
        fun y(id: Long, ob: Long?) = DoskaYuk(id, "Y$id", "elon", null, null, null, null, ob, null, null, null, 0, 0, 0, null, null)
        val t = doskaDaraxt(listOf(y(1, 5), y(2, null)), mapOf(5L to "Maktab"), src)
        assertEquals("Bog‘", t[0].loyiha); assertEquals("№7 Obodonlashtirish", t[0].shartnoma); assertEquals("Maktab", t[0].obyekt)
        assertNull(t[1].obyekt); assertEquals(2L, t[1].yuklar.single().id)
    }

    @Test fun doska_yopiq_yolda_royxatga_tushadi_va_sababini_aytadi() = runBlocking {
        val s = Server { path, _ ->
            if (path == LG_PATH) ApiResult(400, j("""{"ok":false,"code":"TARGET_INVALID"}"""))
            else ApiResult(200, j("""{"ok":true,"natija":{"ok":true,"yuklar":[{"id":1,"nom":"Qum","holat":"elon","faol_takliflar":2}]}}"""))
        }
        val (d, _) = doskaOqi(s, 7)
        assertEquals(false, d!!.toliq); assertEquals(LgSabab.QURILMAGA_YOPIQ, d.sabab); assertEquals(2, d.yuklar.single().takliflar)
        val (yoq, sabab) = doskaOqi(Server { _, _ -> ApiResult(200, bare) }, 7)
        assertNull(yoq); assertEquals(LgSabab.BOSHQA, sabab)
    }

    private val tayyor = Buyurtma("Qum", a = Joy("obyekt", "Karyer", null, Nuqta(40.0, 65.0), 4), b = Joy("hozir", "Maktab", null, Nuqta(40.1, 65.1), null), tonna = "12,5", sana = "2026-12-24")

    @Test fun buyurtma_kamchiligi_va_tanasi() {
        assertEquals("Nima olib borishni yozing", buyurtmaKamchiligi(Buyurtma()))
        assertEquals("Miqdor noto‘g‘ri", buyurtmaKamchiligi(tayyor.copy(tonna = "-1")))
        assertEquals("Tonna yoki m³ kiriting", buyurtmaKamchiligi(tayyor.copy(tonna = "")))
        assertNull(buyurtmaKamchiligi(tayyor))
        val d = yukSaqlaBody(7, tayyor, "op")["data"]!!.jsonObject
        assertEquals("12.5", d["tonna"]!!.jsonPrimitive.content); assertEquals("4", d["a_obyekt_id"]!!.jsonPrimitive.content)
        assertNull(d["hajm_m3"]); assertNull(d["narx_taklif_qqs_siz"])
    }

    @Test fun buyurtma_uch_qadam_va_yalang_ok_muvaffaqiyat_emas() = runBlocking {
        val s = Server { _, b ->
            when (amal(b)) {
                "yb_yuk_saqla_v1" -> ApiResult(200, j("""{"ok":true,"id":44,"versiya":1}"""))
                "yuk_qosh" -> ApiResult(200, j("""{"ok":true,"natija":{"ok":true}}"""))
                else -> ApiResult(200, j("""{"ok":true}"""))
            }
        }
        val kalit = BuyurtmaKalit()
        assertEquals(BuyurtmaNatija.Yuborildi(44, true), buyurtmaYubor(s, 7, tayyor, kalit))
        assertEquals(listOf("yb_yuk_saqla_v1", "yuk_qosh", "yb_yuk_elon_v1"), s.sorovlar.map { amal(it.second) })
        val yalang = buyurtmaYubor(Server { _, _ -> ApiResult(200, bare) }, 7, tayyor, kalit)
        assertEquals(BuyurtmaNatija.Xato(LgSabab.BOSHQA, false), yalang)
    }

    @Test fun joylar_daftar_yopiq_bolsa_obyektlar_va_sabab() = runBlocking {
        val s = Server { path, _ ->
            if (path == LG_PATH) ApiResult(400, j("""{"ok":false,"code":"TARGET_INVALID"}"""))
            else ApiResult(200, j("""{"ok":true,"qatorlar":[{"id":5,"nom":"Maktab","lat":40.1,"lng":65.3},{"id":6,"nom":"Bog","lat":null,"lng":null}]}"""))
        }
        val m = joylarOqi(s, 7)
        assertEquals(LgSabab.QURILMAGA_YOPIQ, m.daftarSababi)
        assertNull(m.obyektSababi)
        assertEquals(listOf("Maktab"), m.joylar.map { it.nom })
        assertEquals("Maktab", hozirgiJoy(Nuqta(40.1001, 65.3), m.joylar, "Hozir").nom)
        assertEquals("Hozir", hozirgiJoy(Nuqta(41.0, 65.3), m.joylar, "Hozir").nom)
    }
}
