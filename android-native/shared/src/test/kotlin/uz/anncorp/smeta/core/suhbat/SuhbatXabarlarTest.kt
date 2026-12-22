package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Suhbat ichi: so'rov tanasi saytdagi `suhbatApi` bilan bir xil, javoblar o'qiladi, holat seq/klient_id bo'yicha birlashadi (sintetik ma'lumot). */
class SuhbatXabarlarTest {
    private fun x(seq: Long, kid: String = "k$seq", matn: String? = "m$seq", suhbat: String = "dm-1-2", muallif: Long = 1) =
        SuhbatXabar(suhbat = suhbat, seq = seq, klientId = kid, muallif = muallif, vaqt = 1_800_000_000_000L, turi = "matn", matn = matn)

    @Test fun sorov_tanalari_saytdagidek() {
        assertEquals("""{"amal":"tarix","suhbat":"dm-1-2","oldin":null,"limit":50}""", SuhbatSorov.tarix("dm-1-2", null).toString())
        assertEquals("""{"amal":"tarix","suhbat":"dm-1-2","oldin":40,"limit":50}""", SuhbatSorov.tarix("dm-1-2", 40).toString())
        assertEquals("""{"amal":"yubor","suhbat":"dm-1-2","klient_id":"u","matn":"salom","javob_seq":null}""", SuhbatSorov.yubor("dm-1-2", "u", "salom", null).toString())
        assertEquals("""{"amal":"oqildi","suhbat":"dm-1-2","seq":5}""", SuhbatSorov.oqildi("dm-1-2", 5).toString())
        assertEquals("""{"amal":"dm","hamroh":7}""", SuhbatSorov.dm(7).toString())
        assertEquals("""{"amal":"guruh","klient_id":"u","nom":"Brigada","azolar":[3,4],"kompaniya_id":null}""", SuhbatSorov.guruh("u", "Brigada", listOf(3, 4), null).toString())
        assertEquals("""{"amal":"qidir","soz":"ali"}""", SuhbatSorov.qidir("ali").toString())
        // Istisnolar yo'qolmaydi: rejim o'zgarsa ham doim/hech qayta yuboriladi.
        assertEquals("""{"amal":"sozlama_yoz","sozlama":{"yozish":{"m":"kontakt","doim":[9],"hech":[]}}}""", SuhbatSorov.sozlamaYoz("yozish", SuhbatQoida("kontakt", listOf(9), emptyList())).toString())
        assertEquals("""{"amal":"sozlama_yoz","sozlama":{"rasm":{"m":"hamma"}}}""", SuhbatSorov.sozlamaYoz("rasm", SuhbatQoida("hamma")).toString())
    }

    @Test fun blok_va_kontakt_tanasi() {
        assertEquals("""{"amal":"blok","id":7,"yoq":true}""", SuhbatSorov.blok(7, true).toString())
        assertEquals("""{"amal":"kontakt","id":7,"yoq":false}""", SuhbatSorov.kontakt(7, false).toString())
    }

    @Test fun xabarlar_seq_boyicha_birlashadi() {
        val a = SuhbatOynaMantiq.xabarQosh(listOf(x(3), x(1)), listOf(x(2), x(3, matn = "tahrir")))
        assertEquals(listOf(1L, 2L, 3L), a.map { it.seq })
        assertEquals("tahrir", a.last().matn)
    }

    @Test fun yuborish_navbati() {
        var h = SuhbatOynaHolat("dm-1-2")
        val k = KutilayotganXabar("u1", "dm-1-2", "salom", null, 0)
        h = SuhbatOynaMantiq.kutilmoqda(h, k)
        h = SuhbatOynaMantiq.kutilmoqda(h, k)
        assertEquals(1, h.kutilayotgan.size)
        h = SuhbatOynaMantiq.xato(h, "u1", "TARMOQ")
        assertEquals("TARMOQ", h.kutilayotgan.single().xato)
        h = SuhbatOynaMantiq.qayta(h, "u1")
        assertNull(h.kutilayotgan.single().xato)
        // Boshqa suhbat xabari bu oynaga tushmaydi.
        assertEquals(h, SuhbatOynaMantiq.qabulQilindi(h, x(9, kid = "u1", suhbat = "g-x")))
        h = SuhbatOynaMantiq.qabulQilindi(h, x(4, kid = "u1"))
        assertTrue(h.kutilayotgan.isEmpty())
        assertEquals(listOf(4L), h.xabarlar.map { it.seq })
    }

    @Test fun tarix_keldi_va_kursorlar() {
        var h = SuhbatOynaHolat("dm-1-2")
        assertNull(SuhbatOynaMantiq.oldin(h))
        assertNull(SuhbatOynaMantiq.oqildiSeq(h))
        h = SuhbatOynaMantiq.kutilmoqda(h, KutilayotganXabar("k12", "dm-1-2", "m", null, 0))
        h = SuhbatOynaMantiq.tarixKeldi(h, TarixJavob(listOf(x(11), x(12), x(5, suhbat = "boshqa")), yana = true), eski = false)
        assertEquals(listOf(11L, 12L), h.xabarlar.map { it.seq })
        assertTrue(h.yana)
        assertTrue("server tasdiqlagan yuborilayotgan navbatdan chiqadi", h.kutilayotgan.isEmpty())
        assertEquals(11L, SuhbatOynaMantiq.oldin(h))
        assertEquals(12L, SuhbatOynaMantiq.oqildiSeq(h))
        // Yangi xabarlar (eski emas) `yana` ni o'zgartirmaydi; eski sahifa — o'zgartiradi.
        h = SuhbatOynaMantiq.tarixKeldi(h, TarixJavob(listOf(x(13)), yana = false), eski = false)
        assertTrue(h.yana)
        h = SuhbatOynaMantiq.tarixKeldi(h, TarixJavob(listOf(x(10)), yana = false), eski = true)
        assertFalse(h.yana)
        assertEquals(listOf(10L, 11L, 12L, 13L), h.xabarlar.map { it.seq })
    }

    @Test fun korinish_va_yaroqlilik() {
        assertEquals("o'chirildi", SuhbatOynaMantiq.korinish(x(1).copy(ochirildi = true), "o'chirildi", "fayl"))
        assertEquals("fayl", SuhbatOynaMantiq.korinish(x(1, matn = null).copy(turi = "media"), "o'chirildi", "fayl"))
        assertEquals("m1", SuhbatOynaMantiq.korinish(x(1), "o'chirildi", "fayl"))
        assertEquals("#5", SuhbatOynaMantiq.muallif(emptyMap(), 5))
        assertEquals("Ali", SuhbatOynaMantiq.muallif(mapOf("5" to SuhbatProfil(5, "Ali")), 5))
        assertFalse(SuhbatOynaMantiq.yaroqli("   "))
        assertTrue(SuhbatOynaMantiq.yaroqli("salom"))
        assertFalse(SuhbatOynaMantiq.yaroqli("a".repeat(SuhbatOynaMantiq.MATN_MAX + 1)))
        assertFalse(SuhbatOynaMantiq.qidirsaBoladi("al"))
        assertTrue(SuhbatOynaMantiq.qidirsaBoladi("ali"))
        assertTrue(SuhbatOynaMantiq.qidirsaBoladi("@a"))
        assertTrue(SuhbatOynaMantiq.qidirsaBoladi("+998901"))
    }

    @Test fun klient_javoblarni_oqiydi() = runTest {
        var yuborildi: JsonObject? = null
        val javoblar = ArrayDeque(listOf(
            SuhbatXabarKlient.javob(200, """{"ok":true,"xabarlar":[{"suhbat":"dm-1-2","seq":1,"klient_id":"a","muallif":1,"vaqt":1,"turi":"matn","matn":"x"}],"yana":true}"""),
            SuhbatXabarKlient.javob(200, """{"ok":true,"xabar":{"suhbat":"dm-1-2","seq":2,"klient_id":"b","muallif":1,"vaqt":2,"turi":"matn","matn":"y"}}"""),
            SuhbatXabarKlient.javob(403, """{"ok":false,"code":"RUXSAT_YOQ"}"""),
            SuhbatXabarKlient.javob(503, """{"ok":false,"code":"SUHBAT_OCHIQ_EMAS"}"""),
            SuhbatXabarKlient.javob(200, """{"ok":true,"info":{"id":"dm-1-7","turi":"dm","oxirgi_seq":0},"profillar":{"7":{"id":7,"ism":"Vali"}}}"""),
            SuhbatXabarKlient.javob(200, """{"ok":true,"sozlama":{"yozish":{"m":"hamma"}},"bloklangan":[],"kontaktlar":[{"id":3,"ism":"Soli"}]}"""),
            SuhbatXabarKlient.javob(200, """{"ok":true,"royxat":[{"id":7,"ism":"Vali","umumiy_kompaniya":true}]}"""),
        ))
        val k = SuhbatXabarKlient({ b -> yuborildi = b; javoblar.removeFirst() })
        val t = k.tarix("dm-1-2", null) as SuhbatNatija.Tayyor
        assertEquals(1, t.qiymat.xabarlar.size); assertTrue(t.qiymat.yana)
        assertEquals("tarix", yuborildi!!["amal"]!!.jsonPrimitive.content)
        assertEquals(2L, (k.yubor("dm-1-2", "b", "y") as SuhbatNatija.Tayyor).qiymat.seq)
        assertEquals("RUXSAT_YOQ", (k.oqildi("dm-1-2", 2) as SuhbatNatija.Xato).kod)
        assertEquals(SuhbatNatija.Yopiq, k.dm(7))
        val dm = (k.dm(7) as SuhbatNatija.Tayyor).qiymat
        assertEquals("dm-1-7", dm.info.id); assertEquals("Vali", dm.profillar["7"]!!.ism)
        val s = (k.sozlama() as SuhbatNatija.Tayyor).qiymat
        assertEquals("hamma", s.sozlama["yozish"]!!.m); assertEquals(3L, s.kontaktlar.single().id)
        assertTrue((k.qidir("val") as SuhbatNatija.Tayyor).qiymat.single().umumiyKompaniya)
    }

    @Test fun http_transport() = runTest {
        val server = MockWebServer().apply { start() }
        try {
            server.enqueue(MockResponse().setBody("""{"ok":true,"xabarlar":[],"yana":false}"""))
            val k = SuhbatXabarKlient.http(OkHttpClient.Builder().retryOnConnectionFailure(false).build(), server.url("/"))
            assertTrue(k.tarix("dm-1-2", null) is SuhbatNatija.Tayyor)
            val r = server.takeRequest()
            assertEquals("/api/suhbat", r.path); assertEquals("POST", r.method)
            assertEquals("tarix", Json.parseToJsonElement(r.body.readUtf8()).jsonObject["amal"]!!.jsonPrimitive.content)
            server.shutdown()
            // Server yo'q (ulanish rad etildi) — tarmoq xatosi, xabar yo'qolmaydi (chaqiruvchi navbatda saqlaydi).
            assertEquals(SuhbatNatija.Tarmoq, k.tarix("dm-1-2", null))
        } finally { runCatching { server.shutdown() } }
    }
}
