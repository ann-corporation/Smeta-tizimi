package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

/** Ilova katalogi (`AsbobKatalog`) reestrning `asbobKatalog` bo'limidan quriladi; ilovaga xos faqat `NATIV` xaritasi. */
class AsbobKatalogTest {
    private val r = QobiqIlova.reestr

    @Test fun guruhlar_reestrdagidek_tartibda() {
        assertEquals(r.asbobKatalog.guruhlar.map { it.kod }, AsbobKatalog.guruhlar.map { it.id })
        assertEquals(r.asbobKatalog.guruhlar.map { it.nom }, AsbobKatalog.guruhlar.map { it.nom })
        assertEquals(listOf("Smeta va narx", "Ijro va hujjat", "Moliya", "Ombor va ta'minot", "Kadr", "AI ishchilar"), AsbobKatalog.guruhlar.map { it.nom })
        assertEquals(6, AsbobKatalog.guruhlab().size)
    }

    @Test fun idlar_takrorlanmaydi_va_guruhi_bor() {
        val ids = AsbobKatalog.asboblar.map { it.id }
        assertEquals(ids.distinct(), ids)
        val g = AsbobKatalog.guruhlar.map { it.id }.toSet()
        assertTrue(AsbobKatalog.asboblar.all { it.guruh in g })
    }

    /** Katalog reestrning aynan o'zi: har asbob (tartib, guruh, ikon, sahifalar) tushib qolmaydi va o'ylab topilmaydi. */
    @Test fun katalog_reestr_bilan_bir_xil() {
        val web = r.asbobKatalog.asboblar
        assertEquals(web.map { it.kod }, AsbobKatalog.asboblar.map { it.id })
        web.zip(AsbobKatalog.asboblar).forEach { (w, a) ->
            assertEquals(w.guruh, a.guruh); assertEquals(w.nom, a.nom); assertEquals(w.tavsif, a.tavsif)
            assertEquals(w.ikon, a.ikon); assertEquals(w.sahifalar, a.sahifalar)
            assertTrue(a.id, a.ikon.isNotBlank() && a.tavsif.isNotBlank())
        }
    }

    /** Ilovaga xos xarita reestrda yo'q asbobga ishora qilmasin (reestrdan asbob olib tashlansa test qizaradi). */
    @Test fun nativ_xarita_faqat_reestrdagi_asboblarga() {
        val yoq = AsbobKatalog.NATIV.keys - AsbobKatalog.asboblar.map { it.id }.toSet()
        assertTrue("Reestrda yo'q asboblar NATIV da: $yoq", yoq.isEmpty())
    }

    @Test fun yol_qoidalari() {
        val f2 = AsbobKatalog.asboblar.first { it.id == "f2" }
        assertEquals(AsbobKatalog.Yol.NATIV, AsbobKatalog.yol(f2, mavjudIdlar = setOf("f2")))
        assertEquals(AsbobKatalog.Yol.NATIV, AsbobKatalog.yol(f2, mavjudModul = setOf("f2")))
        assertEquals(AsbobKatalog.Yol.VEB, AsbobKatalog.yol(f2, mavjudIdlar = emptySet()))
        assertEquals("f2-tayyorlash", f2.veb)
        assertEquals(AsbobKatalog.Yol.KEYIN, AsbobKatalog.yol(AsbobKatalog.asboblar.first { it.id == "kalk" }, setOf("f2")))
        assertEquals(AsbobKatalog.Yol.AI, AsbobKatalog.yol(AsbobKatalog.asboblar.first { it.ai }))
        assertEquals(AsbobKatalog.Yol.VEB, AsbobKatalog.yol(AsbobKatalog.asboblar.first { it.id == "smeta-studiya" }, setOf("smeta")))
    }

    /** Reestrdagi `keyin` (yoki sahifasiz) asbob bosilmaydi; AI guruhi sahifasi bo'lmasa ham Jarvisga olib boradi. */
    @Test fun keyin_va_ai_reestrdan() {
        r.asbobKatalog.asboblar.forEach { w ->
            val a = AsbobKatalog.asboblar.first { it.id == w.kod }
            assertEquals(w.kod, w.guruh == "ai", a.ai)
            if (w.keyin) assertEquals(w.kod, AsbobKatalog.Yol.KEYIN, AsbobKatalog.yol(a, setOf("f2")))
        }
        assertTrue(AsbobKatalog.asboblar.any { it.keyin } && AsbobKatalog.asboblar.any { it.ai })
    }

    /** Hech bir asbob ochilmay qolmaydi: o'z ekrani, veb sahifasi, AI yoki aniq «Keyin». */
    @Test fun har_asbob_ochiladi_yoki_keyin() {
        AsbobKatalog.asboblar.filter { !it.keyin && !it.ai }.forEach { assertTrue(it.id, it.veb != null || it.ilovaId != null || it.androidModul != null) }
    }

    @Test fun android_korinishi_rolga_boglanadi() {
        val rahbar = AsbobKatalog.asboblar.first { it.id == "rahbar" }
        val katalog = setOf("rahbar", "fakt")
        assertTrue(!AsbobKatalog.androidKorinadimi(rahbar, katalog, setOf("fakt")))
        assertTrue(AsbobKatalog.androidKorinadimi(rahbar, katalog, setOf("rahbar")))
        assertTrue(AsbobKatalog.androidKorinadimi(AsbobKatalog.asboblar.first { it.id == "normativ" }, katalog, emptySet()))
    }

    /** Matnlar saytning mavjud i18n nusxasidan: ru/en tarjimasi bor (sayt testi ham shuni talab qiladi). */
    @Test fun matnlar_saytning_i18n_nusxasida() {
        val matn = AsbobKatalog.guruhlar.map { it.nom } + AsbobKatalog.asboblar.flatMap { listOf(it.nom, it.tavsif) }
        val yoq = matn.filter { !SiteI18n.has(it, Lang.Ru) || !SiteI18n.has(it, Lang.En) }
        assertTrue("ru/en tarjimasi yo'q: $yoq", yoq.isEmpty())
        val f2 = AsbobKatalog.asboblar.first { it.id == "f2" }
        assertEquals(f2.nom, AsbobKatalog.nomi(f2, "uz"))
        assertEquals(SiteI18n.t(f2.nom, Lang.Ru), AsbobKatalog.nomi(f2, "ru"))
        assertEquals(f2.nom, AsbobKatalog.nomi(f2, "xx"))
    }
}
