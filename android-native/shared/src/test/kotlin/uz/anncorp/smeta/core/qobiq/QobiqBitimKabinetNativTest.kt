package uz.anncorp.smeta.core.qobiq

import uz.anncorp.smeta.core.bitim.BitimTab
import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue

/** The bitim cabinets taqdimlar / murojaatlar / loyihachi have a native screen: the bitim tab opens it when the platform lists it, otherwise the signed web page. */
class QobiqBitimKabinetNativTest {
    private val native = setOf("taqdimlar", "murojaatlar", "loyihachi")

    @Test fun ilova_id_resolves_for_the_three_cabinets_without_touching_the_nav_map() {
        native.forEach { assertEquals(it, QobiqIlova.ilovaId(it)) }
        assertTrue("ILOVA_ID (QNav-bound) must stay as it was", native.none { it in QobiqIlova.ILOVA_ID.keys && QobiqIlova.ILOVA_ID[it] != null })
        assertEquals(native, QobiqIlova.BITIM_ILOVA_ID.keys)
    }

    @Test fun bitim_tab_is_native_only_when_the_platform_lists_the_screen() {
        QobiqBitim.kabinetlar().filter { it.sahifa in native }.also { assertEquals(3, it.size) }.forEach { k ->
            assertTrue(BitimTab.nishon(k, native) is BitimTab.Nishon.Nativ)
            assertTrue(BitimTab.nishon(k, emptySet()) is BitimTab.Nishon.Veb)
        }
        QobiqBitim.kabinetlar().filter { it.sahifa !in native && QobiqIlova.ilovaId(it.sahifa) == null }.forEach { assertTrue(BitimTab.nishon(it, native) is BitimTab.Nishon.Veb) }
    }
}
