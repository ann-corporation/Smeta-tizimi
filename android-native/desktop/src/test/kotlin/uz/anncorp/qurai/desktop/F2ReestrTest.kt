package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.RegistryFilter
import uz.anncorp.smeta.core.data.buildRegistry
import uz.anncorp.smeta.core.data.filterRegistry
import uz.anncorp.smeta.core.data.parseRegistry
import uz.anncorp.smeta.core.data.registryRequest
import uz.anncorp.smeta.core.data.registryTotals

/** Windows F-2 registry: the demo serves the same company read as the server, and the screen's grouping / filters / per-object list hold. */
class F2ReestrTest {
    private val api = DesktopDemoApi(Json { ignoreUnknownKeys = true })

    private fun acts() = runBlocking { parseRegistry(api.bff("/api/sb", "POST", registryRequest(1)).body) }

    @Test fun demoRegistryGroupsByObjectAndCountsStages() {
        val all = acts(); assertNotNull(all)
        val rows = buildRegistry(all!!)
        assertEquals(setOf(101L, 102L, 104L), rows.map { it.objectId }.toSet())
        val a = rows.first { it.objectId == 101L }
        assertEquals(2, a.approved); assertEquals(1, a.draft); assertEquals(1, a.inFlow); assertEquals(1, a.rejected); assertTrue(a.hasDiff)
        assertEquals(101L, rows.first().objectId) // objects with work in progress first
        val t = registryTotals(rows)
        assertEquals(3, t.objects); assertEquals(4, t.approved); assertEquals(2, t.rejected)
    }

    @Test fun filtersAndCaseInsensitiveSearchUseTheSharedRules() {
        val rows = buildRegistry(acts()!!)
        assertEquals(listOf(104L), filterRegistry(rows, RegistryFilter.NO_APPROVED, "").map { it.objectId })
        assertTrue(filterRegistry(rows, RegistryFilter.PROBLEMS, "").any { it.objectId == 104L })
        assertTrue(filterRegistry(rows, RegistryFilter.ALL, "KORPUS").isNotEmpty())
    }

    @Test fun objectActsNewestFirstAndOnlyThatObject() {
        val list = objectActs(acts()!!, 101)
        assertEquals(listOf(503L, 502L, 501L, 500L, 499L), list.map { it.id })
        assertTrue(objectActs(acts()!!, 999).isEmpty())
    }

    @Test fun filterLabelsCoverEveryFilter() {
        assertEquals(RegistryFilter.entries.size, RegistryFilter.entries.map(::registryFilterLabel).toSet().size)
    }
}
