package uz.anncorp.smeta.feature.logistika

import org.junit.Assert.assertEquals
import org.junit.Test

/** Google Maps / 2GIS / geo label formats (docs/XARITA_PROVAYDER.md). */
class NavigatorHavolaTest {
    @Test fun bitta_manzil_google_2gis_geo_nomi_bilan() {
        val h = navigatorHavolalar(listOf(Nuqta(40.2, 65.4)), "Qum (karyer)")
        assertEquals("https://www.google.com/maps/dir/?api=1&destination=40.200000%2C65.400000&travelmode=driving", h[2].uri)
        assertEquals("com.google.android.apps.maps", h[2].paket)
        assertEquals("dgis://2gis.ru/routeSearch/rsType/car/to/65.400000,40.200000", h[3].uri)
        assertEquals("geo:0,0?q=40.200000,65.400000(Qum%20%20karyer)", h[4].uri)
    }

    @Test fun bekatli_yolda_bekat_tashlab_yuborilmaydi() {
        val ikki = navigatorHavolalar(listOf(Nuqta(40.0, 65.0), Nuqta(40.5, 65.5)))
        assertEquals("https://www.google.com/maps/dir/?api=1&destination=40.500000%2C65.500000&waypoints=40.000000%2C65.000000&travelmode=driving", ikki[2].uri)
        assertEquals(false, ikki.any { it.uri.startsWith("dgis:") })
        val besh = navigatorHavolalar(List(5) { Nuqta(40.0 + it / 10.0, 65.0) })
        assertEquals(false, besh.any { it.uri.contains("google.com") })
    }
}
