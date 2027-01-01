package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import uz.anncorp.smeta.core.data.SecretCipher

/** Ilova suhbat oynasi: kartalar, sozlama, manzil, fayl yo'li va yuborish navbati (sintetik ma'lumot). */
class SuhbatNativOynaTest {
    @get:Rule val papka = TemporaryFolder()

    private val cipher = object : SecretCipher {
        override fun encrypt(plain: ByteArray) = plain.map { (it.toInt() xor 0x5A).toByte() }.toByteArray()
        override fun decrypt(data: ByteArray) = encrypt(data)
    }

    private fun klient(javob: (JsonObject) -> SuhbatNatija<JsonObject>) = SuhbatXabarKlient(javob)
    private val okOnly = klient { SuhbatXabarKlient.javob(200, """{"ok":true}""") }

    @Test fun faqat_ok_javobi_bosh_royxatga_aylanmaydi() = runTest {
        assertTrue(okOnly.kartalar(listOf(KartaHavola("t2_akt", 1))) is SuhbatNatija.Xato)
        assertTrue(okOnly.info("dm-1-2") is SuhbatNatija.Xato)
        assertTrue(okOnly.yubor("dm-1-2", "u", "salom") is SuhbatNatija.Xato)
    }

    @Test fun karta_va_sozlama_sorovlari() {
        assertEquals("""{"amal":"kartalar","havolalar":[{"jadval":"t2_akt","id":5}]}""", SuhbatSorov2.kartalar(listOf(KartaHavola("t2_akt", 5))).toString())
        assertEquals("""{"amal":"sozla","suhbat":"dm-1-2","arxiv":true}""", SuhbatSorov2.sozla("dm-1-2", arxiv = true).toString())
    }

    @Test fun karta_holati_va_yoli() {
        val k = SuhbatKarta("t2_akt", 9, ochiq = true, obyektId = 3, ichkiHolat = "submitted", holat = "qoralama")
        assertEquals(KartaHolati("Tasdiq kutmoqda", KartaRang.OGOH), KartaKorinish.holat(k))
        assertEquals("Bekor qilingan", KartaKorinish.holat(k.copy(holat = "bekor"))?.matn)
        assertNull(KartaKorinish.holat(k.copy(holat = null, ichkiHolat = "yangi_kod")))
        assertNull(KartaKorinish.ochishYoli(k))
        assertEquals("/admin/xarid", KartaKorinish.ochishYoli(k.copy(amal = HujjatAmal("zayavka_tasdiqla"))))
        assertEquals("/admin/taqdimlar?id=4", KartaKorinish.ochishYoli(k.copy(ochish = HujjatAmal("taqdim", 4))))
        val x = SuhbatXabar("dm-1-2", 1, "k", 2, 1, "matn", "📄 F-2\nqarang", karta = buildJsonObject { put("jadval", "t2_akt"); put("id", 9) })
        assertEquals("qarang", xabarMatni(x))
        assertEquals("t2_akt:9", kartaHavola(x)?.kalit)
        assertNull(kartaHavola(x.copy(karta = buildJsonObject { put("jadval", "t2_boshqa"); put("id", 9) })))
    }

    @Test fun suhbat_manzili_faqat_suhbat_yollari() {
        assertEquals(SuhbatManzil("dm-1-2"), suhbatManzili("/admin/suhbatlar?s=dm-1-2"))
        assertEquals(SuhbatManzil(yangi = true), suhbatManzili("/admin/suhbatlar?yangi=1"))
        assertEquals(SuhbatManzil(), suhbatManzili("/admin/suhbatlar"))
        assertNull(suhbatManzili("/admin/suhbatlar?taklif=abc"))
        assertNull(suhbatManzili("/admin/suhbatlar?s=../x"))
        assertNull(suhbatManzili("/q/bosh"))
        assertNull(suhbatManzili("/admin/xarid"))
    }

    @Test fun royxat_bolimlari_arxiv_va_ovozsiz() {
        fun e(id: String, turi: String = "dm", k: Long? = null, soni: Int = 0) = RoyxatElement(id, turi, "n", k, null, 1, 1, null, "x", 0, soni)
        val r = listOf(e("dm-1-2", soni = 2), e("dm-1-3", soni = 5), e("g-00000000-0000-0000-0000-000000000001", "guruh", 7))
        val s = mapOf("dm-1-2" to SuhbatSozlama(qadalgan = true), "dm-1-3" to SuhbatSozlama(ovozsiz = true, arxiv = true))
        assertEquals(listOf(RoyxatBolim.QADALGAN, RoyxatBolim.KOMPANIYA), SuhbatBolimlar.guruhla(r, s, arxivda = false, qidiruv = false).map { it.bolim })
        assertEquals(listOf("dm-1-3"), SuhbatBolimlar.guruhla(r, s, arxivda = true, qidiruv = false).flatMap { it.elementlar }.map { it.suhbat })
        assertEquals(3, SuhbatBolimlar.guruhla(r, s, arxivda = false, qidiruv = true).sumOf { it.elementlar.size })
        assertEquals(1, SuhbatBolimlar.arxivSoni(r, s))
        assertEquals(2, SuhbatRoyxat.jamiOqilmagan(SuhbatRoyxatHolat(royxat = r, sozlama = s)))
    }

    private fun navbat(k: SuhbatXabarKlient, ega: () -> String? = { "d1" }, media: SuhbatMediaYol = SoxtaMedia()) =
        SuhbatNavbat({ k }, { media }, papka.root, cipher, ega) { 100L }

    @Test fun qoralama_qurilmadan_odamga_otadi_va_qayta_kirganda_qoladi() {
        val k = SuhbatXabarKlient({ SuhbatNatija.Tarmoq })
        navbat(k, { "d1" }).qoralamaYoz("dm-1-3", "tugallanmagan")
        fun odam(id: String, qurilma: String) = SuhbatNavbat({ k }, { SoxtaMedia() }, papka.root, cipher, { "kim:$id" }, avvalgiEga = { qurilma })
        assertEquals("tugallanmagan", odam("7", "d1").qoralama("dm-1-3"))   // yangilanishdan oldingi fayl
        assertEquals("", odam("8", "d2").qoralama("dm-1-3"))                // boshqa odam
        assertEquals("tugallanmagan", odam("7", "d3").qoralama("dm-1-3"))   // qayta kirish: qurilma raqami yangi
    }

    private class SoxtaMedia : SuhbatMediaYol {
        override suspend fun yukla(suhbat: String, klientId: String, fayl: SuhbatFayl, matn: String?, javobSeq: Long?): SuhbatNatija<SuhbatXabar> = SuhbatNatija.Tarmoq
        override suspend fun ol(suhbat: String, seq: Long): SuhbatNatija<ByteArray> = SuhbatNatija.Tarmoq
    }

    @Test fun navbat_diskda_qoladi_bir_xil_klient_id_bilan_ketadi() = runTest {
        var onlayn = false
        val idlar = mutableListOf<String>()
        val k = klient { b ->
            val id = b["klient_id"].toString().trim('"')
            idlar += id
            if (!onlayn) SuhbatNatija.Tarmoq
            else SuhbatXabarKlient.javob(200, """{"ok":true,"xabar":{"suhbat":"dm-1-2","seq":1,"klient_id":"$id","muallif":1,"vaqt":1,"turi":"matn","matn":"salom"}}""")
        }
        val a = navbat(k)
        a.qoralamaYoz("dm-1-3", "tugallanmagan")
        val id = a.qosh("dm-1-2", " salom ", null)
        a.hammasiniYubor()
        assertEquals(SuhbatNavbat.TARMOQ, a.kutilayotgan("dm-1-2").single().xato)
        // Ilova qayta ochildi: qoralama va navbat shifrlangan fayldan.
        val b = navbat(k)
        assertEquals("tugallanmagan", b.qoralama("dm-1-3"))
        assertTrue(papka.root.listFiles()!!.none { "tugallanmagan" in it.readText() })
        onlayn = true
        b.hammasiniYubor()
        assertTrue(b.kutilayotgan("dm-1-2").isEmpty())
        assertEquals(listOf(id, id), idlar)
    }

    @Test fun rad_etilgan_ozi_qayta_ketmaydi_va_boshqa_hisob_kormaydi() = runTest {
        var soni = 0
        var ega: String? = "d1"
        val n = navbat(klient { soni++; SuhbatXabarKlient.javob(403, """{"ok":false,"code":"RUXSAT_YOQ"}""") }, { ega })
        n.qosh("dm-1-2", "salom", null)
        n.hammasiniYubor()
        n.hammasiniYubor()
        assertEquals(1, soni)
        ega = "d2"
        n.yukla()
        assertTrue(n.holat.value.navbat.isEmpty())
    }

    @Test fun fayl_baytlari_saqlanmaydi() = runTest {
        val a = navbat(okOnly)
        val id = a.qoshFayl("dm-1-2", SuhbatFayl("a.jpg", "image/jpeg", byteArrayOf(1)), "", null)
        a.yubor(id)
        assertEquals(SuhbatNavbat.TARMOQ, a.kutilayotgan("dm-1-2").single().xato)
        val b = navbat(okOnly)
        b.yukla()
        assertEquals(SuhbatNavbat.FAYL_YOQOLDI, b.kutilayotgan("dm-1-2").single().xato)
    }

    @Test fun media_multipart_va_yuklab_olish() = runTest {
        val s = MockWebServer()
        s.enqueue(MockResponse().setBody("""{"ok":true,"xabar":{"suhbat":"dm-1-2","seq":2,"klient_id":"u","muallif":1,"vaqt":1,"turi":"media"}}"""))
        s.enqueue(MockResponse().setBody("abc"))
        s.enqueue(MockResponse().setBody("""{"ok":true}"""))
        s.start()
        val m = SuhbatMediaKlient(OkHttpClient(), s.url("/"))
        val r = m.yukla("dm-1-2", "u", SuhbatFayl("a.jpg", "image/jpeg", byteArrayOf(7)), "izoh", 1)
        assertTrue(r is SuhbatNatija.Tayyor)
        val tana = s.takeRequest().body.readUtf8()
        listOf("name=\"fayl\"; filename=\"a.jpg\"", "name=\"suhbat\"", "name=\"klient_id\"", "name=\"matn\"", "name=\"javob_seq\"").forEach { assertTrue(it, it in tana) }
        assertArrayEquals("abc".toByteArray(), (m.ol("dm-1-2", 2) as SuhbatNatija.Tayyor).qiymat)
        assertEquals("/api/suhbat-media?suhbat=dm-1-2&seq=2&korish=1", s.takeRequest().path)
        assertTrue(m.yukla("dm-1-2", "u", SuhbatFayl("a", "x/y", byteArrayOf(1)), null, null) is SuhbatNatija.Xato)
        s.shutdown()
    }

    @Test fun boglanganSuhbatlarLoyihaShartnomaObyektBoyicha() {
        fun e(id: String) = RoyxatElement(id, "dm")
        val src = uz.anncorp.smeta.core.data.HierarchySource(
            listOf(uz.anncorp.smeta.core.data.HLoyiha(1, "Bog'", null)),
            listOf(uz.anncorp.smeta.core.data.HShartnoma(10, "Pudrat", "17", 1)),
            listOf(uz.anncorp.smeta.core.data.HLink(3, 10)), mapOf(3L to 1L), emptyMap(),
        )
        val g = suhbatDaraxti(
            listOf(e("dm-1-2"), e("dm-1-3"), e("dm-1-4"), e("dm-1-5")),
            listOf(SuhbatBog("dm-1-3", obyektId = 3), SuhbatBog("dm-1-4", loyihaId = 1), SuhbatBog("dm-1-5", obyektId = 99)),
            src, mapOf(3L to "Maktab"), "Loyihasiz", "Shartnoma",
        )
        assertEquals(listOf(listOf("Bog'"), listOf("Bog'", "Shartnoma №17 Pudrat", "Maktab"), emptyList<String>()), g.map { it.yol })
        // havolasi yo'q va nishoni daraxtda yo'q — «Bog'lanmagan», oxirida, hech biri yo'qolmaydi
        assertEquals(listOf("dm-1-2", "dm-1-5"), g.last().elementlar.map { it.suhbat })
        assertTrue(g.last().bogsiz)
    }

    @Test fun havolalarFaqatToliqJavobdanOlinadi() = kotlinx.coroutines.runBlocking {
        fun api(status: Int, body: String) = object : uz.anncorp.smeta.core.data.BffApi {
            override suspend fun bff(path: String, method: String, body_: kotlinx.serialization.json.JsonElement?, etag: String?) =
                uz.anncorp.smeta.core.data.ApiResult(status, kotlinx.serialization.json.Json.parseToJsonElement(body))
            override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = uz.anncorp.smeta.core.data.ApiResult(404, null)
        }
        assertEquals(null, suhbatBoglari(api(200, """{"ok":true}"""), 7, listOf("dm-1-2")))
        assertEquals(null, suhbatBoglari(api(400, """{"ok":false,"code":"TARGET_INVALID"}"""), 7, listOf("dm-1-2")))
        assertEquals(emptyList<SuhbatBog>(), suhbatBoglari(api(200, """{"ok":true,"boglar":[]}"""), 7, listOf("dm-1-2")))
    }

    @Test fun oqildiFreymiAjratiladi() {
        assertEquals(PushFreym.Kursor("dm-1-2", 2, 9), pushFreym("""{"t":"kursor","suhbat":"dm-1-2","u":2,"seq":9}"""))
        assertEquals(null, pushFreym("""{"t":"kursor","suhbat":"dm-1-2"}"""))
    }
}
