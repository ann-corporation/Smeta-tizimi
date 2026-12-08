package uz.anncorp.smeta.core.data

import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue

class GenSectionsTest {
    private fun g(key: String, type: String, name: String? = null, price: Int? = null, free: Boolean = false, prev: Boolean = false) =
        GenItem(key, type, key, "x", null, emptyMap(), listOf("pdf"), typeName = name, priceTokens = price, free = free, previewable = prev)

    private val items = listOf(g("f2:1", "f2", "Forma-2", 12), g("aosr:1", "aosr", null, null, prev = true), g("f2:2", "f2", "Forma-2", 12), g("yangi:1", "yangi_tur"))

    @Test fun groupsByTypeInServerOrderWithCount() {
        val s = buildGenSections(items)
        assertEquals(listOf("Forma-2 (2)", "AOSR (yashirin ishlar dalolatnomasi) (1)", "yangi_tur (1)"), s.map { it.header })
    }

    @Test fun newTypeIsNeverHidden() = assertTrue(buildGenSections(items).any { it.items.any { i -> i.type == "yangi_tur" } })

    @Test fun f2OnlyIsAUserFilter() {
        val s = buildGenSections(items, f2Only = true)
        assertEquals(1, s.size); assertEquals(2, s[0].count)
    }

    @Test fun buttonLabelAndPreview() {
        assertEquals("PDF · 12 token", genButtonLabel(items[0], "pdf"))
        assertEquals("PDF · bepul", genButtonLabel(g("a", "f2", free = true, price = 5), "pdf"))
        assertEquals("PDF", genButtonLabel(items[1], "pdf"))
        assertTrue(genPreviewVisible(items[1])); assertFalse(genPreviewVisible(items[0]))
    }
}
