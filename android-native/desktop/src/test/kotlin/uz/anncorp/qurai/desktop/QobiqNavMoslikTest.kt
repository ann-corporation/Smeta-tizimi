package uz.anncorp.qurai.desktop

import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.nav.QNav
import uz.anncorp.smeta.core.qobiq.QobiqIlova

/** Yangi qobiq reestridagi har sahifa ilovada mavjud umumiy navigatsiya (QNav) bandiga boradi yoki aniq «vebda ochiladi» (null). */
class QobiqNavMoslikTest {
    @Test fun ilova_idlari_umumiy_navigatsiyada_bor() {
        val navIds = QNav.sections.flatMap { s -> s.items.map { it.id } }.toSet()
        // Bitim kabinetlari menyu bandi emas: Bitimlar ekranining tablaridan ochiladi (BitimTab.nishon), shuning uchun QNav'da emas, lekin Windows Mod'da o'z ekrani bor.
        val kabinetIdlari = uz.anncorp.smeta.core.qobiq.QobiqBitim.kabinetlar().map { it.sahifa }.toSet()
        val yoq = QobiqIlova.ILOVA_ID.values.filterNotNull().toSet() - navIds - kabinetIdlari
        assertTrue("QNav da yo'q ilova id lari: $yoq", yoq.isEmpty())
        val modsiz = QobiqIlova.ILOVA_ID.filterValues { it != null && it in kabinetIdlari }.values.filterNotNull().toSet() - Mod.ids
        assertTrue("Bitim kabineti ilova id si Windows Mod'da yo'q: $modsiz", modsiz.isEmpty())
    }

    /** F2: Shell.kt aynan obyektTablariIlovada ni ko'rsatadi: saytdagi tablar (Boshqa plitkalari alohida tab) hammasi o'z ekranida, Bitimlar bundan mustasno (vebda). */
    @Test fun windows_obyekt_tablari_hammasi_oz_ekranida() {
        val hammasi = QobiqIlova.obyektSahifaTablari(Mod.ids)
        assertTrue(hammasi.map { it.kod } == listOf("holat", "fakt", "hujjatlar", "f2", "pul", "ombor", "bitimlar"))
        val veb = hammasi.filterNot { it.sahifa.native }.map { it.kod }
        assertTrue("Windows'da faqat Bitimlar vebda bo'lishi kerak: $veb", veb == listOf("bitimlar"))
        val shell = QobiqIlova.obyektTablariIlovada(Mod.ids)
        assertTrue("Shell tablari: ${shell.map { it.kod }}", shell.map { it.kod } == listOf("holat", "fakt", "hujjatlar", "f2", "pul", "ombor"))
        // Eski tablar (F-2 tayyorlash, Pul, Ombor) yo'qolmagan: har biri Shell ro'yxatida o'z ekrani bilan.
        QobiqIlova.reestr.obyektTablari.forEach { eski ->
            assertTrue("Eski obyekt tabi Shell'da yo'q: ${eski.kod}", shell.any { it.sahifa.kalit == eski.sahifa })
        }
    }

    /** E3/E4: asboblar panjarasida har sahifa yo'qolmaydi; o'z ekrani yo'qlari vebda `/q/a/<kalit>` da ochiladi. */
    @Test fun asboblar_native_yoki_vebda_ochiladi() {
        val barchasi = QobiqIlova.asboblar(Mod.ids).flatMap { it.sahifalar }
        assertTrue(barchasi.isNotEmpty())
        barchasi.forEach { s ->
            if (s.native) assertTrue("${s.kalit}: ${s.ilovaId} Mod da yo'q", s.ilovaId in Mod.ids)
            else assertTrue(QobiqIlova.vebYol(s.kalit) == "/q/a/${s.kalit}")
        }
        assertTrue("Smeta studiyasi Windows'da vebda ochilishi kerak", barchasi.single { it.kalit == "smeta-studio" }.native.not())
    }
}
