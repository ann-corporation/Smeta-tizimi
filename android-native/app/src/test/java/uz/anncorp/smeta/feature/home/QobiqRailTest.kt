package uz.anncorp.smeta.feature.home

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.smeta.core.data.ModuleCatalog
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqIlova

/** Android qobig'i (rail va tabbar) reestr v3 dan quriladi; asbob katalogi reestr bilan mos va Android modul kodlari bor. */
class QobiqRailTest {
    private fun w(rol: String, turi: String = "tashkilot") = Workplace(companyId = 1, nom = "K", turi = turi, rol = rol)

    @Test fun tabbar_beshta_pultsiz_kompaniyasiz() {
        assertEquals(listOf("bosh", "suhbat", "asboblar", "ai", "men"), qobiqRail(w("prorab"), "uz", tabbar = true).map { it.id })
        assertEquals(listOf("bosh", "suhbat", "asboblar", "ai", "men"), qobiqRail(w("boss"), "uz", tabbar = true).map { it.id })
    }

    @Test fun rail_rahbarga_kompaniya_qoshiladi_pult_hech_qachon() {
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "men"), qobiqRail(w("prorab"), "uz").map { it.id })
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "kompaniya", "men"), qobiqRail(w("boss"), "uz").map { it.id })
        assertTrue("pult" !in qobiqRail(w("superadmin"), "uz").map { it.id })
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "men"), qobiqRail(null, "uz").map { it.id })
    }

    @Test fun nomlar_saytning_i18n_nusxasidan_va_ikonkalar_bor() {
        val uz = qobiqRail(w("boss"), "uz")
        val ru = qobiqRail(w("boss"), "ru")
        assertEquals(uz.map { it.id }, ru.map { it.id })
        assertEquals(QobiqIlova.reestr.bolimlar("android").map { it.nom }, uz.map { it.title })
        assertEquals(uz.map { it.icon }, uz.map { QIcons.byName[QobiqIlova.reestr.bolimlar.first { b -> b.kod == it.id }.belgi] })
    }

    @Test fun tab_xaritasi_hamma_ilova_bolimi_uchun() {
        listOf("bosh", "suhbat", "asboblar", "ai", "men").forEach { assertNotNull(it, qobiqTabOf(it)); assertEquals(it, qobiqKodOf(qobiqTabOf(it)!!)) }
        assertNull("Kompaniyaning o'z ekrani yo'q: sayt sahifasi ochiladi", qobiqTabOf("kompaniya"))
    }

    @Test fun katalogdagi_android_modul_kodlari_ModuleCatalog_da_bor() {
        val yoq = AsbobKatalog.NATIV.values.mapNotNull { it.androidModul }.toSet() - ModuleCatalog.all.map { it.code }.toSet()
        assertTrue("ModuleCatalog da yo'q modul kodlari: $yoq", yoq.isEmpty())
    }
}
