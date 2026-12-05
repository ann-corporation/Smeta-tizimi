package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import uz.anncorp.smeta.core.data.parseSb
import uz.anncorp.smeta.feature.m29.filterDocs
import uz.anncorp.smeta.feature.m29.m29Diff
import uz.anncorp.smeta.feature.m29.m29LinesBody
import uz.anncorp.smeta.feature.m29.m29ListBody
import uz.anncorp.smeta.feature.m29.m29Qty
import uz.anncorp.smeta.feature.m29.parseM29DocLines
import uz.anncorp.smeta.feature.m29.parseM29Docs

class M29DemoTest {
    private val api = DesktopDemoApi(Json { ignoreUnknownKeys = true })

    @Test fun listAndLinesGoThroughTheSharedContract() { runBlocking {
        val docs = parseM29Docs(parseSb(api.bff("/api/sb", "POST", m29ListBody(1)).body)!!.rows)
        assertEquals(4, docs.size)
        assertEquals(listOf(9101L, 9100L, 9099L), filterDocs(docs, "all", 101).map { it.id })
        assertEquals(listOf(9099L), filterDocs(docs, "cancelled", 101).map { it.id })
        assertNull(docs.first { it.id == 9100L }.qatorSoni) // unknown count stays null (screen shows the dash)

        val lines = parseM29DocLines(parseSb(api.bff("/api/sb", "POST", m29LinesBody(1, 9101)).body)!!.rows)
        assertEquals(3, lines.size)
        assertNotNull(lines[0].fakt)
        assertNull(lines[2].fakt)
        // norm is not computed on Windows yet: unknown, so overspend is unknown too - never 0
        assertEquals("—", m29Qty(lines[2].fakt, null))
        assertEquals("—", m29Diff(lines[0].farq, null))
    } }
}
