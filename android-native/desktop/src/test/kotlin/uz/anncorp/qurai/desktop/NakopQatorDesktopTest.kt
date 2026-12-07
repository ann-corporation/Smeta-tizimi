package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.NakopPage
import uz.anncorp.smeta.core.data.NakopRow
import uz.anncorp.smeta.core.data.nakopPath
import uz.anncorp.smeta.core.data.parseNakopPage

/** Windows row-level cumulative statement: demo read, paging into one sheet, failure and offline rules (no silently cut statement). */
class NakopQatorDesktopTest {
    private val api = DesktopDemoApi(Json { ignoreUnknownKeys = true })

    private fun row(id: Long) = NakopRow(id, null, null, "r$id", null, "rs", null, false, false, null, null, null, null, null, null, null, null, null, null, null)
    private fun page(ids: List<Long>, next: Int?) = NakopPage(ids.map(::row), null, next, "2026-10-01", null, emptyList())

    @Test fun demoServesTheStatementWithNullsAndMinusKept() { runBlocking {
        val s = loadNakopSheet(101, null) { p -> parseNakopPage(api.bff(p).body)?.let { Loaded.Fresh(it) } ?: Loaded.Failed("SHAPE") }
        val sheet = (s as Loaded.Fresh).data
        assertEquals(4, sheet.rows.size)
        val minus = sheet.rows.first { it.id == 1004L }
        assertNull(minus.curSum); assertEquals(-1.0, minus.curQty!!, 0.0)
        assertEquals(118000000.0, sheet.first.totals!!.estMarkup!!, 0.0)
        assertEquals(listOf("2026-09", "2026-10"), sheet.first.periods.map { it.month })
    } }

    @Test fun pagesAreJoinedAndALaterFailureFailsTheWholeSheet() { runBlocking {
        val ok = loadNakopSheet(1, "2026-10") { p -> if (p.contains("offset=")) Loaded.Fresh(page(listOf(3), null)) else Loaded.Fresh(page(listOf(1, 2), 2)) }
        assertEquals(listOf(1L, 2L, 3L), (ok as Loaded.Fresh).data.rows.map { it.id })
        val bad = loadNakopSheet(1, null) { p -> if (p.contains("offset=")) Loaded.Failed("NET") else Loaded.Fresh(page(listOf(1), 1)) }
        assertTrue(bad is Loaded.Failed)
    } }

    @Test fun firstPageForbiddenStaysForbiddenAndCachedPageMarksOffline() { runBlocking {
        assertEquals(Loaded.Forbidden, loadNakopSheet(1, null) { Loaded.Forbidden })
        val off = loadNakopSheet(1, null) { Loaded.Offline(page(listOf(7), null), 1234L) }
        assertEquals(1234L, (off as Loaded.Offline).savedAt)
    } }

    @Test fun periodGoesToTheServerAsAFullDate() {
        assertTrue(nakopPath(5, "2026-10").contains("davr=2026-10-01"))
        assertEquals("[qo'shimcha]", nakopRowName(row(1).copy(extra = true)).substringAfter("  "))
    }
}
