package uz.anncorp.qurai.desktop

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma

/**
 * Both shells resolve every registry entry through the SAME code. Behaviour: every page key / tool / «+» entry goes through the shared [QobiqNav]
 * with the Windows descriptor and the real Windows screens ([Mod.ids]) and is never lost. Wiring: the Windows sources have no resolver of their own
 * (the former `QobiqYol` is gone) and `MainScreen` and the Android `HomeScreen` both call the shared functions.
 */
class QobiqBirYolTest {
    private val desktop = File("src/main/kotlin/uz/anncorp/qurai/desktop")
    private val android = File("../app/src/main/java/uz/anncorp/smeta/feature/home")

    @Test fun windows_har_bandni_umumiy_kod_bilan_hal_qiladi() {
        QobiqIlova.barchaKalitlar().forEach { k ->
            val n = QobiqNav.hal(k, Mod.ids, p = QobiqPlatforma.WINDOWS)
            assertNotEquals(k, QobiqNishon.Yoq, n)
            if (n is QobiqNishon.Modul) assertTrue("$k -> ${n.kod}", n.kod in Mod.ids)
        }
        AsbobKatalog.asboblar.filter { !it.keyin }.forEach { a -> assertNotEquals(a.id, QobiqNishon.Yoq, QobiqNav.asbobNishoni(a, Mod.ids, QobiqPlatforma.WINDOWS)) }
        assertEquals(QobiqIlova.reestr.qoshish.size, QobiqNav.qoshish(Mod.ids, p = QobiqPlatforma.WINDOWS).size)
        // Every screen id the shared Windows tables name exists in the app (no dead target).
        (QobiqIlova.ILOVA_ID.values.filterNotNull() + AsbobKatalog.asboblar.mapNotNull { it.ilovaId }).forEach { assertTrue(it, it in Mod.ids) }
    }

    @Test fun windows_oz_yol_topuvchisiga_ega_emas() {
        assertFalse("desktop/QobiqYol.kt qaytib kelmasin", File(desktop, "QobiqYol.kt").exists())
        desktop.walkTopDown().filter { it.extension == "kt" }.forEach { f ->
            val t = f.readText()
            assertFalse("${f.name}: eski QobiqYol", Regex("""\bQobiqYol\.""").containsMatchIn(t))
            assertFalse("${f.name}: ikkinchi alias jadvali", "ALIASLAR" in t)
        }
        val shell = File(desktop, "Shell.kt").readText()
        listOf("QobiqNav.hal(", "QobiqNav.asbobNishoni(", "QobiqNav.qoshish(", "QobiqMen.profilMenyu(", "QobiqPlatforma.WINDOWS").forEach { assertTrue("Shell.kt: $it", it in shell) }
        val home = File(android, "HomeScreen.kt").readText() + File(android, "QobiqUst.kt").readText()
        listOf("QobiqNav.hal(", "QobiqNav.asbobNishoni(").forEach { assertTrue("Android: $it", it in home) }
    }
}
