package uz.anncorp.smeta.core.obuna

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import java.time.Instant
import java.time.ZoneId

class ObunaTest {
    private val j = Json
    private val toshkent = ZoneId.of("Asia/Tashkent")
    private val t: (String) -> String = { it }

    private val toliq = """{"ok":true,"obuna":{"reja_kod":"pro","nom":"Pro","daraja":"shaxsiy","davr":"oylik","tugaydi":"2026-12-24T10:00:00Z","ortiqcha_ruxsat":true,"ortiqcha_kim":"shaxsiy"},
        "oyna_5soat":{"foiz":42,"tiklanadi":"2026-12-18T09:30:00Z"},"hafta":{"foiz":18.4,"tiklanadi":"2026-12-24T10:00:00Z"},"balans":839782}"""

    @Test fun holat_toliq_oqiladi() {
        val h = ObunaJson.holat(j.parseToJsonElement(toliq))!!
        assertEquals("pro", h.obuna!!.rejaKod)
        assertTrue(h.obuna!!.ortiqchaRuxsat)
        assertEquals(42, h.oyna5!!.foiz)
        assertEquals(18, h.hafta!!.foiz)
        assertEquals(839782L, h.balans)
        assertEquals(42, h.halqaFoiz)
    }

    @Test fun holat_natija_konvertida_va_foiz_qisiladi() {
        val h = ObunaJson.holat(j.parseToJsonElement("""{"natija":{"ok":true,"obuna":{"reja_kod":"max","nom":"Max"},"oyna_5soat":{"foiz":140,"tiklanadi":null},"hafta":null}}"""))!!
        assertEquals(100, h.oyna5!!.foiz)
        assertNull(h.oyna5!!.tiklanadi)
        assertNull(h.hafta)
        assertFalse(h.obuna!!.ortiqchaRuxsat)
    }

    @Test fun obunasiz_halqa_yoq() {
        val h = ObunaJson.holat(j.parseToJsonElement("""{"ok":true,"obuna":null,"oyna_5soat":null,"hafta":null,"balans":1200}"""))!!
        assertNull(h.obuna)
        assertNull(h.halqaFoiz)
        assertEquals(1200L, h.balans)
    }

    @Test fun xato_yoki_yoq_rpc_null() {
        assertNull(ObunaJson.holat(null))
        assertNull(ObunaJson.holat(j.parseToJsonElement("""{"ok":false,"code":"RPC_YOQ"}""")))
        assertNull(ObunaJson.holat(j.parseToJsonElement("""{"error":"function t2_obuna_holat_v1 does not exist"}""")))
        assertNull(ObunaJson.holat(JsonPrimitive("x")))
        assertNull(ObunaJson.rejalar(j.parseToJsonElement("""{"ok":false}""")))
    }

    @Test fun rejalar_oqiladi_va_narx_qqs_bilan() {
        val r = ObunaJson.rejalar(j.parseToJsonElement("""{"ok":true,"rejalar":[
            {"kod":"bepul","nom":"Bepul","daraja":"shaxsiy","tavsif":"","oylik_som":null,"yillik_som":null,"narx_belgilandi":false,"imkoniyatlar":["A"]},
            {"kod":"pro","nom":"Pro","daraja":"shaxsiy","tavsif":"t","oylik_som":100000,"yillik_som":1000000,"narx_belgilandi":true,"imkoniyatlar":["X","Y"]},
            {"kod":"jamoa_pro","nom":"Jamoa Pro","daraja":"kompaniya","oylik_som":200000,"yillik_som":null,"narx_belgilandi":true,"imkoniyatlar":[]},{"nom":"kodsiz"}]}"""))!!
        assertEquals(3, r.rejalar.size)
        assertFalse(r.rejalar[0].sotiladi(false))
        assertNull(r.rejalar[0].narx(false))
        assertEquals(112_000L, ObunaNarx.qqsBilan(100_000, r.qqsFoiz))
        assertNull(ObunaNarx.qqsBilan(null))
        val shaxsiy = ObunaKorinish.kartalar(r, "shaxsiy", yillik = false, joriyKod = "pro", t)
        assertEquals(listOf("bepul", "pro"), shaxsiy.map { it.kod })
        assertNull(shaxsiy[0].narx)
        assertFalse(shaxsiy[0].sotiladi)
        assertTrue(shaxsiy[1].joriy)
        assertEquals("112 000 so'm / oyiga", shaxsiy[1].narx)
        assertEquals("1 120 000 so'm / yiliga", ObunaKorinish.kartalar(r, "shaxsiy", true, null, t)[1].narx)
        // yillik narx belgilanmagan kompaniya rejasi sotilmaydi
        assertFalse(ObunaKorinish.kartalar(r, "kompaniya", true, null, t)[0].sotiladi)
        assertEquals(1, ObunaKorinish.kartalar(r, "kompaniya", false, null, t).size)
    }

    @Test fun qqs_foizi_serverdan_bolsa_ishlatiladi() {
        val r = ObunaJson.rejalar(j.parseToJsonElement("""{"ok":true,"qqs_foiz":15,"rejalar":[]}"""))!!
        assertEquals(15.0, r.qqsFoiz, 0.0)
        assertEquals(115_000L, ObunaNarx.qqsBilan(100_000, r.qqsFoiz))
    }

    @Test fun sorov_va_ortiqcha_tanalari() {
        val s = ObunaJson.sorovTanasi(7, "jamoa_pro", "yillik", 0, "op-1")
        assertEquals("obuna_sorov_v1", s["amal"]!!.jsonPrimitive.content)
        assertEquals(7, s["kompaniya_id"]!!.jsonPrimitive.int)
        assertEquals("jamoa_pro", s["reja_kod"]!!.jsonPrimitive.content)
        assertEquals("yillik", s["davr"]!!.jsonPrimitive.content)
        assertEquals(1, s["orinlar"]!!.jsonPrimitive.int)
        assertEquals("op-1", s["operation_id"]!!.jsonPrimitive.content)
        val o = ObunaJson.ortiqchaTanasi(7, true, "op-2")
        assertEquals("obuna_ortiqcha_v1", o["amal"]!!.jsonPrimitive.content)
        assertTrue(o["ruxsat"]!!.jsonPrimitive.boolean)
        assertEquals("op-2", o["operation_id"]!!.jsonPrimitive.content)
        val q = ObunaJson.oqishTanasi("obuna_holat_v1", 5)
        assertEquals("obuna_holat_v1", q["soro"]!!.jsonPrimitive.content)
        assertEquals(setOf("soro", "kompaniya_id"), q.keys)
        assertEquals(setOf("amal", "kompaniya_id", "reja_kod", "davr", "orinlar", "operation_id"), s.jsonObject.keys)
    }

    @Test fun vaqt_bugun_soat_boshqa_kun_sana() {
        val now = Instant.parse("2026-12-18T06:00:00Z") // Toshkent 11:00
        assertEquals("14:30", ObunaVaqt.qisqa("2026-12-18T09:30:00Z", now, toshkent))
        assertEquals("24-dek", ObunaVaqt.qisqa("2026-12-24T10:00:00Z", now, toshkent))
        assertEquals("24-dek", ObunaVaqt.qisqa("2026-12-24T10:00:00Z", now, toshkent, vaqtli = false))
        assertEquals("24-дек", ObunaVaqt.qisqa("2026-12-24T10:00:00Z", now, toshkent, "ru"))
        assertEquals("Dec 24", ObunaVaqt.qisqa("2026-12-24T10:00:00Z", now, toshkent, "en"))
        assertNull(ObunaVaqt.qisqa(null, now, toshkent))
        assertNull(ObunaVaqt.qisqa("kecha", now, toshkent))
    }

    @Test fun popover_matni() {
        val now = Instant.parse("2026-12-18T06:00:00Z")
        val h = ObunaJson.holat(j.parseToJsonElement(toliq))!!
        val p = ObunaKorinish.popover(h, t, null, now, toshkent)
        assertEquals("Pro", p.rejaNom)
        assertEquals("24-dek gacha", p.muddat)
        assertTrue(p.ortiqcha)
        assertEquals(listOf("5 soatlik limit", "Haftalik limit"), p.limitlar.map { it.nom })
        assertEquals("42% · 14:30 da tiklanadi", p.limitlar[0].tafsilot)
        assertEquals("18% · 24-dek da tiklanadi", p.limitlar[1].tafsilot)
        // tiklanish vaqti yo'q -> faqat foiz
        val bosh = ObunaKorinish.popover(ObunaHolat(h.obuna, ObunaOyna(5, null), null, null), t, null, now, toshkent)
        assertEquals("5%", bosh.limitlar[0].tafsilot)
        assertEquals(1, bosh.limitlar.size)
    }

    @Test fun yozish_xatosi_matni() {
        assertEquals(ObunaMatn.OFFLINE, ObunaKorinish.xatoMatni(ObunaYozNatija.Xato(null, null, offline = true), t))
        assertEquals(ObunaMatn.RUXSAT_YOQ, ObunaKorinish.xatoMatni(ObunaYozNatija.Xato("FORBIDDEN", null), t))
        assertEquals(ObunaMatn.SOROV_XATO, ObunaKorinish.xatoMatni(ObunaYozNatija.Xato("SERVER", "x"), t))
    }

    @Test fun barcha_kalitlar_ru_en_tarjimali() {
        // saytdagi bilan bir xil kalit: lug'atda (qism/obuna-native.json yoki mavjud) ru va en tarjimasi bor
        ObunaMatn.hammasi.forEach { k ->
            assertTrue("ru: $k", SiteI18n.has(k, Lang.Ru))
            assertTrue("en: $k", SiteI18n.has(k, Lang.En))
        }
        assertEquals("Лимит на 5 часов", SiteI18n.t(ObunaMatn.OYNA_5SOAT, "ru"))
    }

    @Test fun narx_faqat_somda_bepul_sotilmaydi_usd_yoq() {
        val r = ObunaJson.rejalar(j.parseToJsonElement("""{"ok":true,"qqs_foiz":12,"rejalar":[
            {"kod":"bepul","nom":"Bepul","daraja":"shaxsiy","oylik_som":0,"yillik_som":0,"narx_belgilandi":true,"imkoniyatlar":[]},
            {"kod":"oddiy","nom":"Oddiy","daraja":"shaxsiy","oylik_som":50000,"yillik_som":480000,"narx_belgilandi":true,"imkoniyatlar":[]},
            {"kod":"jamoa_oddiy","nom":"Jamoa Oddiy","daraja":"kompaniya","oylik_som":155000,"yillik_som":null,"narx_belgilandi":true,"imkoniyatlar":[]}]}"""))!!
        val k = ObunaKorinish.kartalar(r, "shaxsiy", yillik = false, joriyKod = null, t)
        assertEquals("Bepul", k[0].bepulMatn)
        assertNull(k[0].narx)
        assertFalse(k[0].sotiladi)
        assertNull(k[1].bepulMatn)
        assertTrue(k[1].narx!!.contains("56") && k[1].narx!!.contains("oyiga"))   // 50 000 + 12% QQS
        assertTrue(k[1].sotiladi)
        assertTrue(ObunaKorinish.kartalar(r, "shaxsiy", true, null, t)[1].narx!!.contains("537"))   // 480 000 + 12% QQS
        assertFalse(ObunaKorinish.kartalar(r, "kompaniya", true, null, t)[0].sotiladi)   // yillik narx yo'q
        // mijoz kartasida dollar belgisi yo'q
        assertFalse(k.joinToString { (it.narx ?: "") + (it.bepulMatn ?: "") }.contains("$"))
    }

    @Test fun yuk_kartasi_faqat_somda_yuk_kvota_qoshimcha_va_jami() {
        val y = ObunaJson.yuk(j.parseToJsonElement("""{"natija":{"ok":true,"reja_kod":"jamoa_oddiy","nom":"Jamoa Oddiy","obuna_faol":true,"baza_som":150000,
            "yuk":{"azo":5,"obyekt":8,"disk_mb":1800,"oylik_sarf":1200},"kvota":{"azo":3,"obyekt":5,"disk_mb":1000,"oylik_sarf":20000},
            "qoshimcha":[{"ulchov":"azo","nom":"x","ortiqcha":2,"qadam":1,"birlik_soni":2,"qadam_som":40000,"som":80000}],"jami_som":230000,"qqs_foiz":12}}"""))!!
        assertEquals(230000L, y.jamiSom)
        assertEquals(5.0, y.yuk["azo"]!!, 0.0)
        val k = ObunaKorinish.yukKarta(y, t)
        assertEquals(listOf("A'zolar", "Obyektlar", "Disk, MB", "Oylik sarf, token"), k.yuk.map { it.nom })
        assertTrue(k.yuk[0].qiymat.startsWith("5") && k.yuk[0].qiymat.endsWith("3"))
        assertEquals("Jamoa Oddiy · baza", k.baza.nom)
        assertTrue(k.baza.qiymat.contains("168"))   // 150 000 + 12% QQS
        assertTrue(k.qoshimcha[0].nom.startsWith("Qo'shimcha a'zo: 2 × 44") )   // qadam 40 000 + 12% QQS
        assertTrue(k.qoshimcha[0].qiymat.contains("89"))   // 80 000 + 12% QQS
        assertTrue(k.jami.qiymat.contains("257") && k.jami.qiymat.contains("oyiga"))   // 230 000 + 12% QQS
        assertEquals("QQS bilan", k.somQqs)
        assertFalse((k.yuk + k.baza + k.qoshimcha + k.jami).joinToString { it.nom + it.qiymat }.contains("$"))
        // ruxsat yo'q (boss/admin emas) -> null: UI kalkulyatorni ko'rsatmaydi
        assertNull(ObunaJson.yuk(j.parseToJsonElement("""{"natija":{"ok":false,"code":"RUXSAT_YOQ"}}""")))
    }
}