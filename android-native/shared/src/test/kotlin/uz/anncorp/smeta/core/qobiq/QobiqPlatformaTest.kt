package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Ikkala qobiq (Android, Windows) reestrning HAR bandini BIR XIL kod bilan hal qiladi: [QobiqNav.hal] / [QobiqNav.asbobNishoni] / [QobiqNav.qoshish] /
 * [QobiqNav.menAmal] / [QobiqMen] — platformalar faqat [QobiqPlatforma] ma'lumoti bilan farq qiladi. Desktop `QobiqBirYolTest` esa Windows qobig'ining
 * boshqa yo'l topuvchisi yo'qligini va `MainScreen` shu funksiyalarni chaqirishini tekshiradi.
 */
class QobiqPlatformaTest {
    private val r = QobiqIlova.reestr
    /** Platformaning o'z ekranlari — uning jadvallarida aytilgan hamma kod (rol filtri yo'q). */
    private fun ekranlar(p: QobiqPlatforma): Set<String> = (p.sahifaJadvali.values.filterNotNull() + AsbobKatalog.asboblar.mapNotNull(p.asbobEkrani)).toSet()

    /** Reestrning hamma bandi: sahifa kalitlari, `/q/a/` va `/admin/` ko'rinishlari, asboblar, «+», Men va Kompaniya bo'limlari, Bitim kabinetlari, bo'limlar. */
    private fun manzillar(): List<String> =
        QobiqIlova.barchaKalitlar().flatMap { listOf(it, QobiqIlova.vebYol(it), QobiqIlova.biletYol(it)) } +
            r.qoshish.mapNotNull { it.yol ?: it.sahifa } +
            // Pult is web-only (registry `platforma`): neither app opens it — asserted below.
            r.bolimlar.filter { b -> QobiqPlatforma.HAMMASI.all { it.kod in b.platforma } }.map { "/q/${it.kod}" } +
            QobiqBitim.kabinetlar(r).map { "/admin/${it.sahifa}" } +
            QobiqNav.menBolimlari(r).map { "/q/men/${it.kod}" } +
            r.sozlamaBolimlari(QobiqKompaniya.QATLAM).map { QobiqKompaniya.vebYol(it.kod) }

    @Test fun har_band_ikkala_platformada_ochiladi_va_yoqolmaydi() {
        QobiqPlatforma.HAMMASI.forEach { p ->
            val mavjud = ekranlar(p)
            manzillar().forEach { m ->
                val n = QobiqNav.hal(m, mavjud, r, p = p)
                assertNotEquals("${p.kod}: $m yo'qoldi", QobiqNishon.Yoq, n)
                if (n is QobiqNishon.Modul) assertTrue("${p.kod}: $m -> ${n.kod} bu platformaning ekrani emas", n.kod in mavjud)
                if (n is QobiqNishon.Veb) assertTrue("${p.kod}: $m -> ${n.biletYol}", QobiqNav.biletYolYaroqli(n.biletYol))
            }
            AsbobKatalog.asboblar.forEach { a ->
                val n = QobiqNav.asbobNishoni(a, mavjud, p)
                if (a.keyin) assertEquals(QobiqNishon.Yoq, n) else assertNotEquals("${p.kod}: ${a.id}", QobiqNishon.Yoq, n)
                if (n is QobiqNishon.Modul) assertEquals(p.asbobEkrani(a), n.kod)
            }
            assertEquals(r.qoshish.map { it.kod }, QobiqNav.qoshish(mavjud, r, p).map { it.kod })
            r.bolimlar.filter { p.kod !in it.platforma }.forEach { b -> assertEquals("${p.kod}: ${b.kod} faqat saytda", QobiqNishon.Yoq, QobiqNav.hal("/q/${b.kod}", mavjud, r, p = p)) }
        }
    }

    /**
     * Bir xil qoida: ikki platformada natija TURI faqat ekran bor-yo'qligida farq qiladi. Agar ikkalasida ham o'z ekran bo'lmasa — ikkalasi bir xil sayt
     * sahifasi (bir xil bilet yo'li); bo'lim / bitim / AI / sozlama nishonlari esa platformaga bog'liq emas.
     */
    @Test fun platformalar_faqat_ekran_jadvali_bilan_farq_qiladi() {
        val a = QobiqPlatforma.ANDROID; val w = QobiqPlatforma.WINDOWS
        val am = ekranlar(a); val wm = ekranlar(w)
        manzillar().forEach { m ->
            val na = QobiqNav.hal(m, am, r, p = a); val nw = QobiqNav.hal(m, wm, r, p = w)
            when {
                na is QobiqNishon.Modul || nw is QobiqNishon.Modul -> Unit
                else -> assertEquals("$m: Android va Windows boshqa-boshqa hal qildi", na, nw)
            }
        }
        // Ekran ham yo'q joyda ikkalasi bir xil: aniq so'rovli manzil doim sayt sahifasi.
        assertEquals(QobiqNav.hal("/q/a/obyektlar?yangi=1", am, r, aniq = true, p = a), QobiqNav.hal("/q/a/obyektlar?yangi=1", wm, r, aniq = true, p = w))
    }

    @Test fun men_royxati_ikkala_ilovada_bitta() {
        val k = QobiqKontekst(rahbar = true)
        QobiqPlatforma.HAMMASI.forEach { p ->
            val b = QobiqMen.bandlar(k, p, r)
            assertEquals(QobiqNav.menBolimlari(r).map { it.kod }, b.filterIsInstance<QobiqMen.Band.Bolim>().map { it.bolim.kod })
            assertEquals(QobiqMen.Band.Chiqish, b.last())
            assertTrue(p.kod, b.filterIsInstance<QobiqMen.Band.Qatlam>().any { it.bolim.kod == "kompaniya" })
            // Profil menyusi (Windows) va Men tabi (telefon) — o'sha ro'yxatning ikki kesimi.
            assertEquals(b.filter { it !is QobiqMen.Band.Bolim }, QobiqMen.profilMenyu(k, p, r))
            assertEquals(b.filterNot { it is QobiqMen.Band.Qatlam && it.bolim.kod == "men" }, QobiqMen.menTab(k, p, r))
            b.filterIsInstance<QobiqMen.Band.Bolim>().forEach { x ->
                if (x.bolim.kod in p.menNativ) assertFalse(x.amal is QobiqNav.MenAmal.Veb)
                else assertEquals(QobiqNav.MenAmal.Veb(QobiqNav.menVebYol(x.bolim.kod)), x.amal)
            }
        }
        assertFalse(QobiqMen.bandlar(QobiqKontekst(), QobiqPlatforma.ANDROID, r).any { it is QobiqMen.Band.Qatlam && it.bolim.kod == "kompaniya" })
    }

    @Test fun boshqa_guruhi_bir_qoida() {
        QobiqPlatforma.HAMMASI.forEach { p ->
            val asbobda = AsbobKatalog.asboblar.mapNotNull(p.asbobEkrani).toSet()
            val e = listOf("bugun", "kompaniya", "tasdiq", "yangi-ekran", "yangi-ekran") + asbobda
            val b = QobiqNav.boshqa(e, p, r)
            assertTrue(p.kod, "yangi-ekran" in b)
            assertEquals("takror yo'q", b.distinct(), b)
            assertTrue(b.none { it in asbobda || it in p.qobiqJoylari })
        }
    }

    @Test fun bosh_tarkibi_saytdagi_tartib() {
        assertEquals(listOf("kutilmoqda", "ai", "tarmoq", "obyektlar"), QobiqBoshTarkib.tepa(birUstun = false).map { it.kod })
        assertEquals(listOf("kutilmoqda", "ai", "tarmoq", "obyektlar", "bugun"), QobiqBoshTarkib.tepa(birUstun = true).map { it.kod })
        assertEquals(QobiqNishon.Bitim(null), QobiqBoshTarkib.tepaNishon("tarmoq"))
        assertEquals(QobiqNishon.Ai, QobiqBoshTarkib.tepaNishon("ai"))
        val h = QobiqBoshTarkib.holat(3, null, 0, 2)
        assertEquals(listOf("obyektlar", "kutilmoqda", "oqilmagan"), h.map { it.kod })
        assertEquals("yuklanmagan = noma'lum, 0 emas", null, h[1].qiymat)
        assertEquals("warn", QobiqBoshTarkib.holat(0, 4, 1, 0)[1].rang)
        QobiqPlatforma.HAMMASI.forEach { p -> assertEquals(QobiqBoshTarkib.TEZ_AMALLAR, QobiqBoshTarkib.tezAmallar(ekranlar(p), p, r).map { it.kalit }) }
        assertEquals(listOf("b", "a", "c"), QobiqBoshTarkib.pinlabTartib(listOf("a", "b", "c"), setOf("b")) { it })
    }

    @Test fun sayt_manzili_biletdan() {
        assertEquals("/q/bosh?yangi=1", QobiqVeb.saytYol(QobiqNav.YANGI_SUHBAT))
        assertEquals("/q/men/kirish", QobiqVeb.saytYol("/admin/akkaunt?bolim=kirish"))
        assertEquals("/q/kompaniya", QobiqVeb.saytYol(QobiqKompaniya.BILET_YOL))
        assertEquals("/q/a/smeta-studio", QobiqVeb.saytYol("/admin/smeta-studio"))
        assertEquals("/q/a/obyektlar?yangi=1", QobiqVeb.saytYol("/admin/obyektlar?yangi=1"))
    }
}
