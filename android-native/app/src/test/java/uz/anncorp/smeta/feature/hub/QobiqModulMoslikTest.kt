package uz.anncorp.smeta.feature.hub

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ModuleCatalog
import uz.anncorp.smeta.core.qobiq.QobiqIlova

/** Sayt reestri (QobiqIlova.ANDROID_MODUL) Android modul katalogi bilan mos: noma'lum kod yo'q, guruhlashda modul yo'qolmaydi. */
class QobiqModulMoslikTest {
    private val kodlar = ModuleCatalog.all.map { it.code }

    @Test fun xaritadagi_har_kod_ModuleCatalog_da_bor() {
        val yoq = QobiqIlova.ANDROID_MODUL.values.filterNotNull().toSet() - kodlar.toSet()
        assertTrue("ModuleCatalog da yo'q modul kodlari: $yoq", yoq.isEmpty())
    }

    @Test fun guruhlash_hech_bir_modulni_yoqotmaydi_va_takrorlamaydi() {
        val chiqdi = guruhla(ModuleCatalog.all) { it.code }.flatMap { (_, mods) -> mods.map { it.code } }
        assertEquals(kodlar.sorted(), chiqdi.sorted())
        assertEquals(chiqdi.distinct(), chiqdi)
    }

    @Test fun reestr_guruhlari_uchun_satr_bor() {
        QobiqIlova.reestr.asboblar.forEach { assertNotNull("'${it.guruh}' guruhi uchun qobiq_g_* satri yo'q", guruhSatri(it.guruh)) }
    }
}
