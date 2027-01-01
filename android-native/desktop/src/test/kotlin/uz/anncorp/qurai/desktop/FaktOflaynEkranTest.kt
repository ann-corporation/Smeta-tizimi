@file:OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)

package uz.anncorp.qurai.desktop

import androidx.compose.ui.graphics.toAwtImage
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performSemanticsAction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** The whole Windows shell on DEMO data with the demo network off: the Fakt page saves into the offline queue, counts what waits there, and sends it once. */
class FaktOflaynEkranTest {
    @get:Rule val ui = createComposeRule()

    private fun yur(n: Int = 10) { repeat(n) { ui.mainClock.advanceTimeBy(100); Thread.sleep(20) } }
    private fun bor(matn: String) = ui.onAllNodesWithText(matn, substring = true, useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()
    /** false = not seen in time; asserted at the call, so that the CI log names the step. */
    private fun kut(matn: String, bolsin: Boolean = true): Boolean { repeat(200) { if (bor(matn) == bolsin) return true; yur(1); Thread.sleep(40) }; return false }
    /** Exact text: section rows are clickable too and carry percents of their own. */
    private fun bos(matn: String): Boolean {
        val tugma = hasText(matn) and hasClickAction()
        repeat(100) { if (ui.onAllNodes(tugma).fetchSemanticsNodes().isNotEmpty()) { ui.onAllNodes(tugma).onFirst().performSemanticsAction(SemanticsActions.OnClick); yur(); return true }; yur(1) }
        return false
    }

    /** A failure leaves a picture of the screen in build/ (uploaded by the Windows workflow). */
    @Test fun offline_fakt_is_queued_counted_and_sent_once() = try { yol() } catch (e: Throwable) {
        runCatching { javax.imageio.ImageIO.write(ui.onRoot().captureToImage().toAwtImage(), "png", java.io.File("build/fakt-oflayn.png")) }
        throw e
    }

    private fun yol() {
        val sv = Services("http://127.0.0.1:9").also { it.enterDemo() }
        sv.demoNet!!.offline = true
        ui.mainClock.autoAdvance = false
        ui.setContent { QobiqATheme(false) { MainScreen(sv, SessionUser(1L, "demo@example.test", "admin", offline = false), null, "fakt", null) } }
        assertTrue(kut("Jami %:"))
        val oldin = sv.offline.rows.value.map { it.id }.toSet()
        fun yangi() = sv.offline.rows.value.filter { it.id !in oldin }

        assertTrue(bos("75%"))
        assertTrue(bos("Saqlash (Ctrl+S)"))
        assertTrue(kut("navbatga qo'yildi"))
        assertTrue(kut("qator fakt bor"))
        assertEquals(1, yangi().size)
        assertTrue(yangi().single().kutadi())
        val birinchi = navbatdagiFakt(yangi(), yangi().single().obyektId, 0L)

        // The same totals once more: they are already waiting, so nothing is added to them.
        assertTrue(bos("75%"))
        bos("Saqlash (Ctrl+S)"); yur(20)
        assertEquals(1, yangi().size)
        assertEquals(birinchi, navbatdagiFakt(yangi(), yangi().first().obyektId, 0L))
        // «Fakt = F2» computes from the server's fakt: it waits for the queue.
        assertTrue(bos("Fakt = F2: obyekt [Shift+F]"))
        assertTrue(kut("Avval u yuborilsin"))

        sv.demoNet!!.offline = false; sv.offline.kick()
        assertTrue(kut("qator fakt bor", bolsin = false))
        assertEquals(listOf(yangi().single().id), (sv.api as DemoOfflineApi).receipts.filter { it == yangi().single().id })
    }
}
