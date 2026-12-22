package uz.anncorp.qurai.desktop

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma

/**
 * Every Asboblar entry opens ITS OWN destination on Windows: the assistant (Jarvis) is only the target of the AI group, never the fall-through of another tool
 * (the owner once saw Jarvis after launching Ombor). Two different tools never share one screen unless the catalogue says they are one screen.
 */
class AsbobYonaltirishTest {
    private val win = QobiqPlatforma.WINDOWS

    @Test fun har_asbob_oz_manziliga_ochiladi() {
        AsbobKatalog.asboblar.forEach { a ->
            val n = QobiqNav.asbobNishoni(a, Mod.ids, win)
            when {
                a.keyin -> assertEquals("${a.id}: keyin bosilmaydi", QobiqNishon.Yoq, n)
                a.ai -> assertEquals("${a.id}: AI guruhi Jarvis'ga", QobiqNishon.Ai, n)
                a.ilovaId != null -> assertEquals("${a.id}: o'z ekraniga", QobiqNishon.Modul(a.ilovaId!!), n)
                else -> assertTrue("${a.id}: ekrani yo'q asbob sayt sahifasiga ($n)", n is QobiqNishon.Veb)
            }
            // Jarvis only from the AI group.
            if (!a.ai) assertNotEquals("${a.id}: yordamchiga tushib qoldi", QobiqNishon.Ai, n)
        }
    }

    @Test fun ombor_xodim_boshqa_asbob_yordamchiga_tushmaydi() {
        val ombor = AsbobKatalog.asboblar.first { it.id == "ombor" }
        assertEquals(QobiqNishon.Modul("ombor"), QobiqNav.asbobNishoni(ombor, Mod.ids, win))
        assertEquals(Mod.Ombor, Mod.of("ombor"))
        // The site page of Ombor («logistika») and the bare key open the same screen; the second tool of that page (Ta'minot) has its own.
        assertEquals(QobiqNishon.Modul("ombor"), QobiqNav.hal("logistika", Mod.ids, p = win))
        assertEquals(QobiqNishon.Modul("ombor"), QobiqNav.hal("/admin/logistika", Mod.ids, p = win))
        assertEquals(QobiqNishon.Modul("zayavka"), QobiqNav.asbobNishoni(AsbobKatalog.asboblar.first { it.id == "taminot" }, Mod.ids, win))
    }

    @Test fun ikki_xil_asbob_bitta_ekranga_jim_tushmaydi() {
        val ekranlar = AsbobKatalog.asboblar.filter { !it.keyin && !it.ai }.mapNotNull { a -> (QobiqNav.asbobNishoni(a, Mod.ids, win) as? QobiqNishon.Modul)?.let { a.id to it.kod } }
        val takror = ekranlar.groupBy({ it.second }, { it.first }).filterValues { it.size > 1 }
        // Allowed sharing is explicit: the F-2 reestri («paket») opens the Hujjatlar hub as Disk does on Windows; nothing else.
        assertTrue("bir ekranga tushgan asboblar: $takror", takror.keys.all { it == "hujjat" })
    }

    @Test fun faqat_ai_kalitlari_yordamchiga_olib_boradi() {
        val aiKalitlar = QobiqIlova.barchaKalitlar().filter { QobiqNav.hal(it, Mod.ids, p = win) == QobiqNishon.Ai }
        val ruxsat = AsbobKatalog.asboblar.filter { it.ai }.flatMap { it.sahifalar }.toSet()
        assertTrue("AI bo'lmagan kalit yordamchiga tushadi: $aiKalitlar", aiKalitlar.all { it in ruxsat })
        // Quick actions of Bosh and the «+» entries.
        QobiqBoshTarkib.tezAmallar(Mod.ids, win).forEach { assertNotEquals(it.kalit, QobiqNishon.Ai, it.nishon) }
        QobiqNav.qoshish(Mod.ids, p = win).forEach { assertNotEquals(it.kod, QobiqNishon.Ai, it.nishon) }
    }
}
