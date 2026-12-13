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
}
