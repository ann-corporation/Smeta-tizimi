package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NativMarshrutTest {
    /** Catalog tools that open an app screen through their first site page. */
    private val otgan = setOf("nazorat", "laboratoriya", "loyihachi", "zakazchik", "yetkazuvchi", "subpudrat", "qabul", "murojaat", "transport")

    @Test fun these_tools_open_in_the_app() {
        val bor = AsbobKatalog.asboblar
            .filter { a -> a.androidModul == null && a.veb?.let { nativMarshrut(QobiqIlova.biletYol(it)) } != null }
            .map { it.id }.toSet()
        assertEquals(otgan, bor)
    }

    @Test fun shared_or_parameterised_pages_stay_on_the_site() {
        assertNull(nativMarshrut("/admin/subpudrat"))
        assertNull(nativMarshrut("/admin/zakazchik?obyekt=1"))
        assertNull(nativMarshrut("/admin/sverka"))
        assertNull(nativMarshrut("/q/a/zakazchik"))
    }
}