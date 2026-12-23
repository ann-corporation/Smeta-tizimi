package uz.anncorp.smeta.feature.photo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ModuleCatalog
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon

class FotoLentaTest {
    @Test fun katakka_kerakli_olcham_ochiladi() {
        assertEquals(4, kichraytirish(1600, 1200, 360)); assertEquals(8, kichraytirish(4000, 3000, 360))
        assertEquals(1, kichraytirish(1600, 1200, 1600)); assertEquals(1, kichraytirish(200, 100, 360))
    }

    /** Tiles that used to open the website although the app has the screen. */
    @Test fun maydon_tabel_ish_haqi_foto_vebga_ketmaydi() {
        val hammasi = ModuleCatalog.all.map { it.code }.toSet()
        for (k in listOf("maydon", "tabel", "ishhaqi", "foto")) assertTrue(k, QobiqNav.asbobNishoni(AsbobKatalog.asboblar.first { it.id == k }, hammasi) is QobiqNishon.Modul)
        assertTrue(QobiqNav.hal("/admin/haydovchi", hammasi) is QobiqNishon.Modul)
        assertTrue(QobiqNav.hal("/admin/maydon", hammasi) is QobiqNishon.Modul)
    }

    @Test fun ish_haqi_faqat_ruxsati_borga() {
        val pto = ModuleCatalog.visible(setOf("smeta.write", "fakt.write"), emptySet()).map { it.code }
        assertTrue("ishhaqi" !in pto && "tabel" !in pto && "maydon" in pto)
    }
}
