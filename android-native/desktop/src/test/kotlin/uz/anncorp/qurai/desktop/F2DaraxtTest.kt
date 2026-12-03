package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import uz.anncorp.smeta.core.data.AktSumma
import uz.anncorp.smeta.core.data.aktSummaRequest
import uz.anncorp.smeta.core.data.f2ListRequest
import uz.anncorp.smeta.core.data.nodeSumsPath
import uz.anncorp.smeta.core.data.parseF2List
import uz.anncorp.smeta.core.data.parseNodeSums
import uz.anncorp.smeta.feature.common.f2ActRowsRequest
import uz.anncorp.smeta.feature.common.parseActRows
import uz.anncorp.smeta.feature.common.parsePacket
import org.junit.Test

class F2DaraxtTest {
    private val api = DesktopDemoApi(Json { ignoreUnknownKeys = true })

    @Test fun demoNodeSumsAreServerFormsAndUnpricedWorkStaysUnknown() { runBlocking {
        val pack = parseNodeSums(api.bff(nodeSumsPath(101)).body)!!
        assertTrue(pack.hasMarkup)
        val tree = parsePacket(api.bff("/api/obyekt-paket?obyekt_id=101").body)!!
        val unpriced = tree.nodes.first { it.isBl && it.summa == null }
        assertNull(pack.nodes[unpriced.id]!!.smeta.ustamali)           // unknown, never 0
        val priced = tree.nodes.first { it.isBl && it.summa != null }
        assertEquals(priced.summa!!, pack.nodes[priced.id]!!.smeta.ustamasiz!!, 0.0)
        assertTrue(pack.nodes[priced.id]!!.smeta.ustamali!! > pack.nodes[priced.id]!!.smeta.ustamasiz!!)
    } }

    @Test fun demoActListHasDraftAndSeparateSumsWithAnUnknown() { runBlocking {
        val acts = parseF2List(api.bff("/api/sb", "POST", f2ListRequest(101)).body)!!
        assertTrue(acts.any { it.state == uz.anncorp.smeta.core.data.F2Status.DRAFT })
        val known = uz.anncorp.smeta.core.data.AktSummaRepository(api).load(503) as AktSumma.Known
        assertTrue(known.pack.ustamali < known.pack.qqsBilan && known.pack.ustamasiz < known.pack.ustamali)
        val none = uz.anncorp.smeta.core.data.AktSummaRepository(api).load(499)
        assertTrue(none is AktSumma.Unknown)
        assertNull(actFigure(mapOf(499L to none), 499, { it.ustamali }))   // a dash in the list, not 0
        assertEquals(known.pack.ustamali, actFigure(mapOf(503L to known), 503) { it.ustamali }!!, 0.0)
        assertEquals("akt_summa_paket_v1", aktSummaRequest(503)["soro"].toString().trim('"'))
    } }

    @Test fun demoDraftActLinesOpenReadOnlyWithAnUnpricedRow() { runBlocking {
        val tree = parsePacket(api.bff("/api/obyekt-paket?obyekt_id=101").body)!!
        val rows = parseActRows(api.bff("/api/sb", "POST", f2ActRowsRequest(503)).body, tree.byId)!!
        assertEquals(4, rows.size)
        assertNotNull(rows.first { it.summa == null })                  // unpriced line keeps null
        assertTrue(rows.none { it.nom.startsWith("#") })                // all names resolved from the packet
        val minus = parseActRows(api.bff("/api/sb", "POST", f2ActRowsRequest(502)).body, tree.byId)!!
        assertTrue(minus.any { (it.hajm ?: 0.0) < 0 })
    } }
}
