package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The boss panel contract now lives in :shared (moved from :app, same package); the Windows panel and the Android screen parse the same way. */
class RahbarContractTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun res(name: String) = checkNotNull(javaClass.classLoader!!.getResourceAsStream("demo/$name")) { name }.bufferedReader().readText()

    @Test fun bossRoles() {
        listOf("boss", "rahbar", "direktor", "superadmin", " Direktor ").forEach { assertTrue(it, isBossRole(it)) }
        listOf("prorab", "usta", "pto", "", null).forEach { assertFalse("$it", isBossRole(it)) }
    }

    @Test fun fullPanelKeepsServerPackagesAndUnknownsNull() {
        val d = parseRahbarFull(rahbarNatija(json.parseToJsonElement(res("panel.json"))))!!
        assertEquals(4, d.objectCount); assertEquals(4, d.objects.size)
        assertEquals(1232381500.0, d.objects.first { it.id == 101L }.smeta!!.ustamasiz, 0.0)
        assertNull(d.cards.payable); assertNull(d.cards.profitPercent)
        assertNull(d.months.last().paid)
        assertNull(d.objects.first { it.id == 103L }.smeta)
        assertNull(d.attention.first { it.code == "narxsiz" }.impact)
        assertEquals(2, d.approvals.size); assertNull(d.approvals.first { it.kind == "zayavka" }.sum)
        assertEquals(listOf(101L, 103L), d.problemObjects().map { it.id })
    }

    @Test fun malformedPanelIsRejectedAsAWhole() {
        assertNull(rahbarNatija(json.parseToJsonElement("""{"ok":false}""")))
        assertNull(parseRahbarFull(rahbarNatija(json.parseToJsonElement("""{"ok":true,"natija":{"ok":true}}"""))))
    }

    @Test fun debtorsGroupByCustomerWithoutAddingAnythingUp() {
        val body = json.parseToJsonElement(res("qarz_svod.json"))
        val lines = parseDebts(body)!!
        val parties = groupDebtsByCounterparty(lines)
        assertEquals(lines.size, parties.sumOf { it.lines.size })
        assertNotNull(parties.first().name)
        // a customer with two contracts: biggest known debt first, unknown last, newest payment date taken from the lines
        val two = listOf(
            DebtLine(1, "1", "A", " Buyurtmachi  MChJ", 10.0, null, null, null, null, emptyList()),
            DebtLine(2, "2", "B", "buyurtmachi mchj", 20.0, 5.0, 3.0, 7.0, "2026-10-01", emptyList()),
            DebtLine(3, "3", "C", "buyurtmachi mchj", 20.0, 5.0, 3.0, 9.0, "2026-11-01", emptyList()),
            DebtLine(4, "4", "D", null, null, null, null, 100.0, null, emptyList()),
        )
        val g = groupDebtsByCounterparty(two)
        assertEquals(2, g.size)
        assertTrue(g[0].name!!.contains("MChJ"))
        assertEquals(listOf(3L, 2L, 1L), g[0].lines.map { it.contractId })
        assertEquals("2026-11-01", g[0].lastPayment); assertEquals(1, g[0].unknownDebts)
        assertNull(g[1].name)                                  // unnamed customer last, even with the biggest debt
    }
}
