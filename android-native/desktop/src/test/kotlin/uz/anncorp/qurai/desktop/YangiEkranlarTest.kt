package uz.anncorp.qurai.desktop

import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.ASBOB_EKRANLARI
import uz.anncorp.qurai.ui.dala.DalaBolim
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma
import java.io.File

/** The tools that stopped opening the website: each opens in the real shell (DEMO data, no network) at a wide and a narrow window; pictures go to `build/yangi-ekranlar`. */
class YangiEkranlarTest {
    private val yangi = listOf(
        Mod.Versiya, Mod.SubAjratish, Mod.Chizma, Mod.F3, Mod.Kontragent, Mod.TaminotNazorat, Mod.Sverka, Mod.Taqdimlar, Mod.Murojaatlar, Mod.Loyihachi,
        Mod.Bitimlar, Mod.Transport, Mod.Sotuv, Mod.Buxg, Mod.Kochirish, Mod.F2Izoh, Mod.Kassa, Mod.Chegara, Mod.Subpudrat, Mod.Subpudratchi,
    )

    @Test fun har_yangi_ekran_qobiqda_ochiladi() {
        val out = File("build/yangi-ekranlar").also { it.mkdirs() }
        val sv = Services("http://127.0.0.1:9").also { it.enterDemo() }
        val men = SessionUser(1L, "demo@example.test", "admin", offline = false)
        for ((en, boy) in listOf(1360 to 820, 700 to 820)) for (m in yangi) {
            val scene = ImageComposeScene(en, boy, Density(1f)) { QobiqATheme(false) { MainScreen(sv, men, null, m.id, null) } }
            try {
                var vaqt = 0L
                var png = ByteArray(0)
                repeat(12) { Thread.sleep(40); vaqt += 60_000_000L; png = scene.render(vaqt).encodeToData(EncodedImageFormat.PNG)!!.bytes }
                File(out, "${m.id}-$en.png").writeBytes(png)
                assertTrue("${m.id} $en: bo'sh rasm", png.size > 4_000)
            } finally { scene.close() }
        }
    }

    @Test fun umumiy_ekran_kodlari_Mod_bilan_bir_xil() {
        ASBOB_EKRANLARI.keys.forEach { Mod.of(it) }
        DalaBolim.entries.forEach { Mod.of(it.kod) }
    }

    /** The freight page key now opens the own board; the map button must still name the site page itself, not come back to the board. */
    @Test fun transport_oz_ekranida_xarita_saytda() {
        assertEquals(QobiqNishon.Modul("transport"), QobiqNav.hal("yuk-birjasi", Mod.ids, p = QobiqPlatforma.WINDOWS))
        assertEquals(null, vebNativ("/admin/yuk-birjasi"))
        assertEquals("transport", AsbobKatalog.NATIV.getValue("transport").ilovaId)
    }
}
