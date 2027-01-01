package uz.anncorp.qurai.desktop

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import uz.anncorp.qurai.ui.screens.QTreeGroup
import uz.anncorp.qurai.ui.screens.QTreeLeaf
import uz.anncorp.smeta.core.data.HLoyiha
import uz.anncorp.smeta.core.data.HierarchySource
import uz.anncorp.smeta.core.data.ObjectLeaf
import uz.anncorp.smeta.core.data.buildObjectTree
import uz.anncorp.smeta.core.data.flattenTree

/** «Obyektlar» on Windows: the sample object's line is marked and the project line shows the sum and count without it, and says so. Synthetic data only. */
class NamunaDaraxtTest {
    @Test fun loyihaQatoriNamunasizJamVaIzohniKorsatadi() {
        val src = HierarchySource(loyihalar = listOf(HLoyiha(1, "A")), obyektLoyiha = mapOf(1L to 1L, 2L to 1L), namuna = setOf(2L))
        val haqiqiy = ObjectLeaf(1, "Korpus", "bino", 3, 0, 112.0, 100.0, 90.0)
        fun qatorlar(l: List<ObjectLeaf>) = toQ(flattenTree(buildObjectTree(l, src), null), null)
        val bor = qatorlar(listOf(haqiqiy, ObjectLeaf(2, "Namuna obyekt", "bino", 72, 0, null, null, 491_629_000.0)))
        val yoq = qatorlar(listOf(haqiqiy))
        val g = bor.filterIsInstance<QTreeGroup>(); val g0 = yoq.filterIsInstance<QTreeGroup>()
        assertEquals(g0.map { listOf(it.count, it.qqsBilan, it.ustamali, it.ustamasiz) }, g.map { listOf(it.count, it.qqsBilan, it.ustamali, it.ustamasiz) })
        assertNull(g0.first().partial); assertEquals(I18n.s("ier_namuna_izoh", "Namuna obyekt jamiga kirmaydi."), g.first().partial)
        assertEquals(listOf("bino", I18n.s("ier_namuna", "Namuna")), bor.filterIsInstance<QTreeLeaf>().map { it.row.type })
    }
}
