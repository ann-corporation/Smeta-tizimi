package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.QXabarHolat
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.suhbat.KutilayotganXabar
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.PushSignal
import uz.anncorp.smeta.core.suhbat.RoyxatElement
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatOynaHolat
import uz.anncorp.smeta.core.suhbat.SuhbatProfil
import uz.anncorp.smeta.core.suhbat.SuhbatQoida
import uz.anncorp.smeta.core.suhbat.SuhbatXabar
import uz.anncorp.smeta.feature.hujjat.PaketEstimate
import java.time.ZoneOffset

/** Native chat / «+» dialogs / Bitimlar tab / tray / web re-sign-in rules of the Windows shell (synthetic data only). */
class SuhbatNativTest {
    private val z = ZoneOffset.UTC
    private val hozir = 1_800_000_000_000L // fixed instant

    private fun x(seq: Long, muallif: Long, matn: String? = "m$seq", vaqt: Long = hozir - 60_000) = SuhbatXabar("g-x", seq, "k$seq", muallif, vaqt, "matn", matn)

    @Test fun pufaklar_meniki_muallif_va_yuborilayotgan() {
        val h = SuhbatOynaHolat("g-x", listOf(x(1, 2), x(2, 1), x(3, 3).copy(ochirildi = true, matn = null)),
            kutilayotgan = listOf(KutilayotganXabar("u1", "g-x", "salom", null, hozir), KutilayotganXabar("u2", "g-x", "xato", null, hozir, "TARMOQ")))
        val p = SuhbatNativ.pufaklar(h, men = 1, profillar = mapOf("2" to SuhbatProfil(2, "Aziz")), guruh = true, hozir = hozir, ochirildi = "O'chirildi", media = "Fayl", zona = z)
        assertEquals(listOf("s1", "s2", "s3", "u1", "u2"), p.map { it.kalit })
        assertEquals("Aziz", p[0].muallif); assertFalse(p[0].meniki)
        assertTrue(p[1].meniki); assertNull("o'z xabarida ism yo'q", p[1].muallif)
        assertEquals("#3", p[2].muallif); assertEquals("O'chirildi", p[2].matn); assertTrue(p[2].ochirilgan)
        assertEquals(QXabarHolat.Yuborilmoqda, p[3].holat); assertEquals(QXabarHolat.Xato, p[4].holat)
        // 1:1 chat: no author names at all.
        assertTrue(SuhbatNativ.pufaklar(h, 1, emptyMap(), guruh = false, hozir = hozir, ochirildi = "", media = "", zona = z).all { it.muallif == null })
    }

    @Test fun vaqt_yorligi() {
        assertEquals("07:59", SuhbatNativ.vaqt(hozir - 60_000, hozir, z))
        assertEquals("14.01 08:00", SuhbatNativ.vaqt(hozir - 86_400_000, hozir, z))
        assertEquals("", SuhbatNativ.vaqt(0, hozir, z))
    }

    @Test fun natija_va_oqildi() {
        assertEquals(QSuhbatHolat.Oflayn, SuhbatNativ.natija(SuhbatNatija.Tarmoq))
        assertEquals(QSuhbatHolat.Yopiq, SuhbatNativ.natija(SuhbatNatija.Yopiq))
        assertEquals(QSuhbatHolat.Xato, SuhbatNativ.natija(SuhbatNatija.Xato("X", 500)))
        val e = RoyxatElement("g-x", "guruh", oqilgan = 5)
        assertFalse(SuhbatNativ.oqildiKerak(e, 5)); assertFalse(SuhbatNativ.oqildiKerak(e, 4))
        assertTrue(SuhbatNativ.oqildiKerak(e, 6)); assertTrue(SuhbatNativ.oqildiKerak(null, 1)); assertFalse(SuhbatNativ.oqildiKerak(e, null))
    }

    @Test fun yangi_obyekt_tanasi_va_javobi_saytdagidek() {
        val b = SuhbatNativ.obyektYaratTana(7, null, "  Yangi bino  ", "00000000-0000-4000-8000-000000000001")
        assertEquals("""{"amal":"obyekt_yarat","kompaniya_id":7,"loyiha_id":null,"nom":"Yangi bino","operation_id":"00000000-0000-4000-8000-000000000001"}""", b.toString())
        assertEquals(JsonPrimitive(3), SuhbatNativ.obyektYaratTana(7, 3, "a", "op")["loyiha_id"])
        assertEquals(300, SuhbatNativ.obyektYaratTana(7, null, "a".repeat(400), "op")["nom"]!!.jsonPrimitive.content.length)
        fun j(s: String) = Json.parseToJsonElement(s)
        assertEquals(SuhbatNativ.ObyektNatija.Yaratildi(55), SuhbatNativ.obyektNatija(200, j("""{"ok":true,"obyekt_id":55}""")))
        // sb-yoz answers 200 for a rejection: that is NOT a success.
        assertEquals(SuhbatNativ.ObyektNatija.Xato("nom bo'sh"), SuhbatNativ.obyektNatija(200, j("""{"ok":false,"error":"nom bo'sh"}""")))
        assertEquals(SuhbatNativ.ObyektNatija.Xato("HTTP 200"), SuhbatNativ.obyektNatija(200, j("""{"ok":true}""")))
        assertEquals(SuhbatNativ.ObyektNatija.Xato("RUXSAT_YOQ"), SuhbatNativ.obyektNatija(403, j("""{"ok":false,"code":"RUXSAT_YOQ"}""")))
        assertEquals(SuhbatNativ.ObyektNatija.Oflayn, SuhbatNativ.obyektNatija(0, null))
    }

    @Test fun bitimlar_tabi_saytdagi_yol() {
        assertEquals("/api/bitim?kompaniya_id=7&obyekt_id=101&sarlavha=1", SuhbatNativ.obyektBitimYoli(7, 101))
    }

    @Test fun demo_suhbat_yuborish_oqildi_qidiruv_sozlama() = runBlocking {
        var oflayn = false
        val k = DemoSuhbat.klient { oflayn }
        val r0 = DemoSuhbat.royxat()
        assertTrue(r0.royxat.isNotEmpty()); assertTrue(r0.royxat.all { uz.anncorp.smeta.core.suhbat.suhbatIdYaroqli(it.suhbat) })
        val t = (k.tarix("dm-1-2", null) as SuhbatNatija.Tayyor).qiymat
        val kid = "00000000-0000-4000-8000-0000000000aa"
        val y1 = (k.yubor("dm-1-2", kid, "salom") as SuhbatNatija.Tayyor).qiymat
        val y2 = (k.yubor("dm-1-2", kid, "salom") as SuhbatNatija.Tayyor).qiymat
        assertEquals("bir xil klient_id — bitta xabar", y1.seq, y2.seq)
        assertEquals(t.xabarlar.maxOf { it.seq } + 1, y1.seq)
        assertTrue((k.qidir("aziz") as SuhbatNatija.Tayyor).qiymat.isNotEmpty())
        val dm = (k.dm(3) as SuhbatNatija.Tayyor).qiymat
        assertEquals("dm-1-3", dm.info.id)
        assertTrue(k.sozlamaYoz("rasm", SuhbatQoida("kontakt")) is SuhbatNatija.Tayyor)
        assertEquals("kontakt", (k.sozlama() as SuhbatNatija.Tayyor).qiymat.sozlama["rasm"]!!.m)
        oflayn = true
        assertEquals(SuhbatNatija.Tarmoq, k.yubor("dm-1-2", "00000000-0000-4000-8000-0000000000bb", "x"))
    }

    private fun karta(id: Long, sarlavha: String = "Akt #$id", kimdan: String? = null) =
        KutilmoqdaKarta("imzo", "t2_hujjat_zanjir", id, null, sarlavha, kimdan, null, emptyList(), false, true)

    @Test fun tray_bildirishnomasi_faqat_yangi_kartaga() {
        val a = listOf(karta(1), karta(2))
        // First read of a workplace only remembers.
        assertTrue(WinBildirish.yangilari(null, 7, a).isEmpty())
        val oldin = 7L to a.map(WinBildirish::kalit).toSet()
        assertTrue(WinBildirish.yangilari(oldin, 7, a).isEmpty())
        assertEquals(listOf(3L), WinBildirish.yangilari(oldin, 7, a + karta(3)).map { it.manbaId })
        // Switching the workplace is not «new work».
        assertTrue(WinBildirish.yangilari(oldin, 8, listOf(karta(9))).isEmpty())
        assertNull(WinBildirish.matn(emptyList()))
        assertTrue(WinBildirish.matn(listOf(karta(3, "F-2 imzosi", "PTO")))!!.second.contains("F-2 imzosi — PTO"))
        assertTrue(WinBildirish.matn(listOf(karta(3), karta(4)))!!.second.contains("2"))
        assertNull(WinBildirish.nishon(0)); assertEquals("7", WinBildirish.nishon(7)); assertEquals("99+", WinBildirish.nishon(150))
        val img = WinBildirish.ikon(null, 5)
        assertEquals(64, img.width)
    }

    @Test fun push_signali_sarlavhani_qayta_oqitadi() {
        assertTrue(WinBildirish.qaytaOqish(PushHodisa.Signal(PushSignal.KUTILMOQDA, 7), 7))
        assertTrue(WinBildirish.qaytaOqish(PushHodisa.Signal(PushSignal.BALANS, null), 7))
        assertFalse("boshqa ish joyi", WinBildirish.qaytaOqish(PushHodisa.Signal(PushSignal.KUTILMOQDA, 8), 7))
        assertFalse(WinBildirish.qaytaOqish(PushHodisa.Signal(PushSignal.BILDIRISH, 7), 7))
        assertTrue(WinBildirish.qaytaOqish(PushHodisa.Qayta, 7))
        assertFalse(WinBildirish.qaytaOqish(PushHodisa.Xabar("dm-1-2"), 7))
    }

    @Test fun veb_sessiya_tugasa_jim_qayta_kirish() {
        val asos = "https://qurai.example"
        val joriy = "https://qurai.example/admin/solishtiruv?app=android&k=7&tema=dark"
        // The page's own API said 401: the page the user is on is signed in again.
        assertEquals("/admin/solishtiruv?app=android&k=7&tema=dark", VebMantiq.qaytaKirish(401, "https://qurai.example/api/sb", joriy, "/admin/hr", 7, true, 0, 1_000, asos))
        // Not the page's session: app API, another host, not 401.
        assertNull(VebMantiq.qaytaKirish(401, "https://qurai.example/api/mobil/web-bilet", joriy, "/admin/hr", 7, true, 0, 1_000, asos))
        assertNull(VebMantiq.qaytaKirish(401, "https://boshqa.example/api/sb", joriy, "/admin/hr", 7, true, 0, 1_000, asos))
        assertNull(VebMantiq.qaytaKirish(403, "https://qurai.example/api/sb", joriy, "/admin/hr", 7, true, 0, 1_000, asos))
        // At most once per 20 s (no loop on a page that keeps failing).
        assertNull(VebMantiq.qaytaKirish(401, "https://qurai.example/api/sb", joriy, "/admin/hr", 7, true, 1_000, 5_000, asos))
        // Off our pages (e.g. the sign-in page): the opened page.
        assertEquals("/admin/hr?app=android&k=7&tema=dark", VebMantiq.qaytaKirish(401, "https://qurai.example/api/sb", "https://qurai.example/kirish", "/admin/hr", 7, true, 0, 30_000, asos))
        assertTrue(VebMantiq.SESSIYA_JS.contains("QuraiBridge.s401"))
    }

    @Test fun bosh_menyu_veb_panel_ustida() {
        val yozildi = HashMap<String, String>()
        assertEquals("WINDOW", OynaQatlam.qoy({ null }, { k, v -> yozildi[k] = v }))
        assertEquals("WINDOW", yozildi["compose.layers.type"])
        // An explicit -D value is kept.
        yozildi.clear()
        assertEquals("COMPONENT", OynaQatlam.qoy({ "COMPONENT" }, { k, v -> yozildi[k] = v }))
        assertTrue(yozildi.isEmpty())
    }

    @Test fun paket_bahosi_noma_lum_bolsa_taxmin_qilinmaydi() {
        assertFalse(PaketMatn.baho(null).contains("0"))
        assertFalse(PaketMatn.baho(PaketEstimate(2, 1, 1, null)).contains("token"))
        assertTrue(PaketMatn.baho(PaketEstimate(2, 1, 1, 12.0)).contains("12"))
    }
}
