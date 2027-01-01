@file:OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)

package uz.anncorp.qurai.desktop

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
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
    private fun kut(matn: String, bolsin: Boolean = true) { repeat(200) { if (bor(matn) == bolsin) return; yur(1); Thread.sleep(40) }; throw AssertionError((if (bolsin) "ekranda yo'q: " else "ekranda qoldi: ") + matn) }
    private fun bos(matn: String) { kut(matn); ui.onAllNodes(hasText(matn, substring = true) and hasClickAction()).onFirst().performSemanticsAction(SemanticsActions.OnClick); yur() }

    @Test fun offline_fakt_is_queued_counted_and_sent_once() {
        val sv = Services("http://127.0.0.1:9").also { it.enterDemo() }
        sv.demoNet!!.offline = true
        ui.mainClock.autoAdvance = false
        ui.setContent { QobiqATheme(false) { MainScreen(sv, SessionUser(1L, "demo@example.test", "admin", offline = false), null, "fakt", null) } }
        kut("Jami %:"); val oldin = sv.offline.rows.value.map { it.id }.toSet()
        fun yangi() = sv.offline.rows.value.filter { it.id !in oldin }

        bos("75%"); bos("Saqlash (Ctrl+S)")
        kut("navbatga qo'yildi"); kut("qator fakt bor")
        assertEquals(1, yangi().size); assertTrue(yangi().single().kutadi())
        val birinchi = navbatdagiFakt(yangi(), yangi().single().obyektId, 0L)

        // The same totals once more: they are already waiting, so nothing is added to them.
        bos("75%"); bos("Saqlash (Ctrl+S)"); yur(20)
        assertEquals(birinchi, navbatdagiFakt(yangi(), yangi().first().obyektId, 0L)); assertEquals(1, yangi().size)
        // «Fakt = F2» computes from the server's fakt: it waits for the queue.
        bos("Fakt = F2: obyekt"); kut("Avval u yuborilsin")

        sv.demoNet!!.offline = false; sv.offline.kick()
        kut("qator fakt bor", bolsin = false)
        assertEquals(listOf(yangi().single().id), (sv.api as DemoOfflineApi).receipts.filter { it == yangi().single().id })
    }
}
