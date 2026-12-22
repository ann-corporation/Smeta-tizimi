package uz.anncorp.smeta.feature.home

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ModuleCatalog
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon

/** Yagona qobiq qoidalari: birinchi ekran, «Orqaga», ichki sahifaning bo'limi, obyektli marshrut va hech bir native ekran yo'qolmasligi. */
class QobiqYolTest {
    private fun w(rol: String) = Workplace(companyId = 1, nom = "K", turi = "tashkilot", rol = rol)
    private val hammaModul = ModuleCatalog.all.filter { it.target != null }
    private val hammaKod = hammaModul.map { it.code }.toSet()

    @Test fun birinchi_ekran_har_rolda_reestr_uy_bolimi() {
        listOf("prorab", "pto", "bugalter", "omborchi", "boss", "direktor").forEach { rol ->
            assertEquals(rol, TAB_BOSH, qobiqTabOf(QobiqNav.birinchiEkran()))
            assertEquals(rol, QobiqNav.tabbar(w(rol)).map { it.kod }, qobiqRail(w(rol), "uz", tabbar = true).map { it.id })
            // Tabbar'dagi har bo'limning ilovada o'z tabi bor.
            QobiqNav.tabbar(w(rol)).forEach { assertTrue(it.kod, qobiqTabOf(it.kod) != null) }
        }
        assertEquals(QobiqHolat(), QobiqHolat(tab = qobiqTabOf(QobiqNav.birinchiEkran())!!))
    }

    @Test fun orqaga_hech_qachon_eski_hubga_olib_bormaydi() {
        assertNull("Bosh'da tizim Orqaga'si", qobiqOrqaga(QobiqHolat()))
        assertEquals(QobiqHolat(TAB_ASBOB), qobiqOrqaga(QobiqHolat(TAB_OMBOR)))
        assertEquals(QobiqHolat(TAB_BOSH), qobiqOrqaga(QobiqHolat(TAB_OBYEKTLAR)))
        assertEquals(QobiqHolat(TAB_BOSH), qobiqOrqaga(QobiqHolat(TAB_BUGUN)))
        listOf(TAB_MEN, TAB_ASBOB, TAB_SUHBAT, TAB_AI).forEach { assertEquals(QobiqHolat(TAB_BOSH), qobiqOrqaga(QobiqHolat(it))) }
        // Ustki sahifa avval yopiladi, tab o'zgarmaydi.
        assertEquals(QobiqHolat(TAB_SUHBAT), qobiqOrqaga(QobiqHolat(TAB_SUHBAT, bitim = true)))
        assertEquals(QobiqHolat(TAB_ASBOB, bitim = true), qobiqOrqaga(QobiqHolat(TAB_ASBOB, bitim = true, obuna = true)))
        assertEquals(QobiqHolat(TAB_BOSH), qobiqOrqaga(QobiqHolat(TAB_BOSH, kut = true)))
        // Har qanday holatdan cheklangan qadamda Bosh'ga yetadi; 0 (eski hub) tabi hech qachon chiqmaydi.
        for (tab in listOf(TAB_OBYEKTLAR, TAB_BOSH, TAB_MEN, TAB_OMBOR, TAB_ASBOB, TAB_SUHBAT, TAB_AI, TAB_BUGUN)) {
            var h: QobiqHolat? = QobiqHolat(tab, bitim = true, obuna = true, kut = true)
            var qadam = 0
            while (h != null && qadam < 10) { assertTrue(h.tab != 0); val keyingi = qobiqOrqaga(h); if (keyingi == null) assertEquals(QobiqHolat(), h); h = keyingi; qadam++ }
            assertTrue("tab $tab: $qadam qadam", qadam <= 6)
        }
    }

    @Test fun ichki_sahifa_oz_bolimini_yoritadi() {
        assertEquals("bosh", qobiqFaolBolim(QobiqHolat(TAB_OBYEKTLAR)))
        assertEquals("bosh", qobiqFaolBolim(QobiqHolat(TAB_BUGUN)))
        assertEquals("asboblar", qobiqFaolBolim(QobiqHolat(TAB_OMBOR)))
        assertEquals("suhbat", qobiqFaolBolim(QobiqHolat(TAB_SUHBAT, bitim = true)))
        assertEquals("men", qobiqFaolBolim(QobiqHolat(TAB_MEN)))
        assertEquals("ai", qobiqFaolBolim(QobiqHolat(TAB_AI)))
    }

    @Test fun obyektli_chuqur_havola_obyekt_tanlashsiz_ochiladi() {
        assertEquals("f2/42", (QobiqNav.hal("/q/a/f2-tayyorlash?obyekt=42", hammaKod) as QobiqNishon.Modul).let { modulObyektYoli(it.kod, it.obyektId!!) })
        assertEquals("smeta/7", modulObyektYoli("smeta", 7))
        assertEquals("photo/7", modulObyektYoli("foto", 7))
        assertNull(modulObyektYoli("ombor", 7))
    }

    @Test fun hech_bir_native_ekran_yangi_qobiqda_yoqolmaydi() {
        val katalog = ModuleCatalog.all.map { it.code }.toSet()
        val asboblar = AsbobKatalog.asboblar.filter { AsbobKatalog.androidKorinadimi(it, katalog, hammaKod) }
        val asbobModul = asboblar.mapNotNull { it.androidModul }.toSet()
        val boshqa = boshqaModullar(hammaModul, asbobModul).map { it.code }.toSet()
        // Har modul: katalog asbobi orqali, «Boshqa» guruhida yoki qobiqning o'z joyida (Bosh qatori, AI tabi, Men -> Kompaniya).
        val yetmaydi = hammaKod - asbobModul - boshqa - QOBIQ_JOYI_BOR
        assertTrue("yetib bo'lmaydigan modullar: $yetmaydi", yetmaydi.isEmpty())
        assertTrue("takror yo'q", (boshqa intersect asbobModul).isEmpty() && (boshqa intersect QOBIQ_JOYI_BOR).isEmpty())
        // Katalogdagi native asbob bosilganda aynan o'sha modul ochiladi.
        asboblar.filter { it.androidModul != null && !it.keyin && !it.ai }.forEach { a ->
            assertEquals(a.id, QobiqNishon.Modul(a.androidModul!!), QobiqNav.asbobNishoni(a, hammaKod))
        }
        // Rolga yopiq modul «Boshqa»da ham chiqmaydi.
        assertTrue(boshqaModullar(emptyList(), emptySet()).isEmpty())
    }
}
