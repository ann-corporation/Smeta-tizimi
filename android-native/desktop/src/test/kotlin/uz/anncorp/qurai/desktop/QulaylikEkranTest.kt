@file:OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)

package uz.anncorp.qurai.desktop

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.rightClick
import org.junit.Rule
import org.junit.Test

/**
 * The whole shell on DEMO data (no login, no network; the Gradle test task points APPDATA at a scratch folder): a right click on a real row of a real
 * screen opens the menu that screen added.
 */
class QulaylikEkranTest {
    @get:Rule val ui = createComposeRule()

    private fun och(mod: String) {
        val sv = Services("http://127.0.0.1:9").also { it.enterDemo() }
        // The shell has endless spinners and timers, so it is never "idle" by itself: the clock is stepped by hand.
        ui.mainClock.autoAdvance = false
        ui.setContent { QobiqATheme(false) { MainScreen(sv, SessionUser(1L, "demo@example.test", "admin", offline = false), null, mod, null) } }
    }

    private fun kut(matn: String) {
        repeat(200) {
            ui.mainClock.advanceTimeBy(100)
            if (ui.onAllNodesWithText(matn, substring = true, useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()) return
            Thread.sleep(50)
        }
        throw AssertionError("ekranda yo'q: $matn")
    }

    private fun soni(matn: String) = ui.onAllNodesWithText(matn, substring = true, useUnmergedTree = true).fetchSemanticsNodes().size

    /** Right clicks the first node with [qator]; each menu entry must be NEW on screen. */
    private fun menyu(qator: String, vararg bandlar: String) {
        kut(qator)
        repeat(10) { ui.mainClock.advanceTimeBy(100); Thread.sleep(50) }
        val oldin = bandlar.associateWith(::soni)
        ui.onAllNodesWithText(qator, substring = true, useUnmergedTree = true).onFirst().performMouseInput { rightClick() }
        repeat(20) { ui.mainClock.advanceTimeBy(100) }
        bandlar.forEach { if (soni(it) <= oldin.getValue(it)) throw AssertionError("menyuda yo'q: $it (ekranda ${soni(it)}, oldin ${oldin[it]})") }
    }

    @Test fun f2_akt_qatori() { och("f2"); menyu("F2-0014", "F-2 tayyorlash") }

    @Test fun smeta_daraxti_qatori() { och("smeta"); menyu("Фундамент", "Hammasini yoyish", "Yig‘ish", "Qator tafsiloti") }

    @Test fun moliya_obyekt_qatori() { och("moliya"); kut("Obyektlar bo"); ui.onAllNodesWithText("Obyektlar bo", substring = true).onFirst().performClick(); menyu("Demo korpus A", "F-2 aktlar", "Hujjatlar") }

    @Test fun foto_dalil() { och("foto"); menyu("Beton quyildi", "Izohni nusxalash", "Shu bo‘limni ko‘rsatish") }

    @Test fun bosh_joy() { och("xodim"); kut("Xodim"); ui.onAllNodesWithText("Xodim", substring = true, useUnmergedTree = true).onFirst().performMouseInput { rightClick() }; kut("Yangi suhbat (Ctrl+N)") }
}
