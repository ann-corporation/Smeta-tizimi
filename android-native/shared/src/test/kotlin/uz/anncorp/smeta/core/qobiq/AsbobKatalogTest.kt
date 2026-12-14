package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AsbobKatalogTest {
    private val r = QobiqIlova.reestr

    @Test fun olti_guruh_prototipdagidek() {
        assertEquals(listOf("Smeta va narx", "Ijro va hujjat", "Moliya", "Ombor va ta'minot", "Kadr", "AI ishchilar"), AsbobKatalog.guruhlar.map { it.nom })
        assertEquals(6, AsbobKatalog.guruhlab().size)
    }

    @Test fun idlar_takrorlanmaydi_va_guruhi_bor() {
        val ids = AsbobKatalog.asboblar.map { it.id }
        assertEquals(ids.distinct(), ids)
        val g = AsbobKatalog.guruhlar.map { it.id }.toSet()
        assertTrue(AsbobKatalog.asboblar.all { it.guruh in g })
    }

    /** Saytga reestrda yangi asbob qo'shilsa, A katalogida ham o'rni bo'lishi shart (jim yo'qolmaydi). */
    @Test fun reestrdagi_har_asbob_katalogda_bor() {
        val qoplangan = AsbobKatalog.asboblar.mapNotNull { it.reestr }.toSet()
        val yoq = r.asboblar.flatMap { it.sahifalar }.toSet() - qoplangan
        assertTrue("A katalogida yo'q reestr asboblari: $yoq", yoq.isEmpty())
    }

    @Test fun yol_qoidalari() {
        val f2 = AsbobKatalog.asboblar.first { it.id == "f2" }
        assertEquals(AsbobKatalog.Yol.NATIV, AsbobKatalog.yol(f2, mavjudIdlar = setOf("f2")))
        assertEquals(AsbobKatalog.Yol.NATIV, AsbobKatalog.yol(f2, mavjudModul = setOf("f2")))
        assertEquals(AsbobKatalog.Yol.VEB, AsbobKatalog.yol(f2, mavjudIdlar = emptySet()))
        assertEquals(AsbobKatalog.Yol.KEYIN, AsbobKatalog.yol(AsbobKatalog.asboblar.first { it.id == "kalk" }, setOf("f2")))
        assertEquals(AsbobKatalog.Yol.AI, AsbobKatalog.yol(AsbobKatalog.asboblar.first { it.ai }))
        assertEquals(AsbobKatalog.Yol.VEB, AsbobKatalog.yol(AsbobKatalog.asboblar.first { it.id == "smeta-studiya" }, setOf("smeta")))
    }

    @Test fun vebi_yoq_keyin_emas_asbob_nativ_ekranga_ega() {
        AsbobKatalog.asboblar.filter { !it.keyin && !it.ai && it.veb == null }.forEach { assertTrue(it.id, it.ilovaId != null || it.androidModul != null) }
    }

    @Test fun android_korinishi_rolga_boglanadi() {
        val rahbar = AsbobKatalog.asboblar.first { it.id == "rahbar" }
        val katalog = setOf("rahbar", "fakt")
        assertTrue(!AsbobKatalog.androidKorinadimi(rahbar, katalog, setOf("fakt")))
        assertTrue(AsbobKatalog.androidKorinadimi(rahbar, katalog, setOf("rahbar")))
        assertTrue(AsbobKatalog.androidKorinadimi(AsbobKatalog.asboblar.first { it.id == "normativ" }, katalog, emptySet()))
    }
}
