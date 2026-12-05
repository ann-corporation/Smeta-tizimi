package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.DocGenRepository
import uz.anncorp.smeta.core.data.GenResult
import uz.anncorp.smeta.core.data.genButtonLabel
import uz.anncorp.smeta.core.data.groupGenItems

/** Windows universal documents screen: every registry type from the server, prices on buttons, every refusal shown as text. */
class HujjatYasashTest {
    private val api = DesktopDemoApi(Json { ignoreUnknownKeys = true })

    @Test fun demoListShowsEveryTypeGroupedWithPrices() { runBlocking {
        val items = DocGenRepository(api).list(1, 101)
        assertNotNull(items)
        val groups = groupGenItems(items!!)
        assertEquals(listOf("f2", "nakopitelniy", "m29", "aosr"), groups.map { it.second.first().type })
        assertEquals("M-29 (material sarfi)", groups[2].first) // no server name: known label
        val f2 = items.first { it.key == "f2:501" }
        assertEquals("PDF · bepul", genButtonLabel(f2, "pdf"))
        assertEquals("XLSX · 12 token", genButtonLabel(items.first { it.key == "f2:503" }, "xlsx"))
        assertEquals("PDF", genButtonLabel(items.first { it.key == "m29:2026-09" }, "pdf"))
        assertTrue(f2.previewable)
    } }

    @Test fun everyRefusalHasUserText() {
        assertNull(genOutcomeText(GenResult.Ready("a.pdf", "application/pdf", byteArrayOf(1))))
        listOf(GenResult.NoTokens, GenResult.Offline, GenResult.Forbidden, GenResult.DataIncomplete, GenResult.Failed("X")).forEach {
            assertTrue(it.toString(), !genOutcomeText(it).isNullOrBlank())
        }
        assertTrue(genOutcomeText(GenResult.NoTokens)!!.contains("Token"))
    }
}
