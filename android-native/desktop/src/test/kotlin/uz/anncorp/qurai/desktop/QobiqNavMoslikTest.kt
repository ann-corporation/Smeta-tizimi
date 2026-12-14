package uz.anncorp.qurai.desktop

import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.nav.QNav
import uz.anncorp.smeta.core.qobiq.QobiqIlova

/** Yangi qobiq reestridagi har sahifa ilovada mavjud umumiy navigatsiya (QNav) bandiga boradi yoki aniq «vebda ochiladi» (null). */
class QobiqNavMoslikTest {
    @Test fun ilova_idlari_umumiy_navigatsiyada_bor() {
        val navIds = QNav.sections.flatMap { s -> s.items.map { it.id } }.toSet()
        val yoq = QobiqIlova.ILOVA_ID.values.filterNotNull().toSet() - navIds
        assertTrue("QNav da yo'q ilova id lari: $yoq", yoq.isEmpty())
    }

    @Test fun windows_obyekt_tablari_hammasi_oz_ekranida() {
        val tablar = QobiqIlova.obyektTablari(Mod.ids)
        val veb = tablar.filterNot { it.sahifa.native }.map { it.kod }
        assertTrue("Windows'da o'z ekrani yo'q obyekt tablari: $veb", veb.isEmpty())
    }

    /** F2: saytdagi Obyekt sahifasi tablari Windows'da: o'z ekrani borlari mavjud ekranga o'raladi, Bitimlar (o'z ekrani yo'q) vebda. */
    @Test fun f2_obyekt_sahifasi_tablari_ekranga_oraladi() {
        val tablar = QobiqIlova.obyektSahifaTablari(Mod.ids)
        assertTrue(tablar.map { it.kod } == listOf("holat", "fakt", "hujjatlar", "bitimlar"))
        val veb = tablar.filterNot { it.sahifa.native }.map { it.kod }
        assertTrue("Windows'da faqat Bitimlar vebda bo'lishi kerak: $veb", veb == listOf("bitimlar"))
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
