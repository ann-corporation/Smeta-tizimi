package uz.anncorp.qurai.ui

import uz.anncorp.qurai.ui.nav.QLimit
import uz.anncorp.qurai.ui.nav.QLimitDaraja
import kotlin.test.Test
import kotlin.test.assertEquals

/** Halqa chegaralari (kontrakt): 80%+ ogohlantirish, 100% xavf; yoy 0..360 gradus, qiymat qisiladi. */
class ObunaHalqaTest {
    @Test fun darajalar_chegaralari() {
        assertEquals(QLimitDaraja.Normal, QLimit.daraja(0))
        assertEquals(QLimitDaraja.Normal, QLimit.daraja(79))
        assertEquals(QLimitDaraja.Ogohlantirish, QLimit.daraja(80))
        assertEquals(QLimitDaraja.Ogohlantirish, QLimit.daraja(99))
        assertEquals(QLimitDaraja.Xavf, QLimit.daraja(100))
        assertEquals(QLimitDaraja.Xavf, QLimit.daraja(130))
    }

    @Test fun yoy_burchagi_qisiladi() {
        assertEquals(0f, QLimit.sweep(0))
        assertEquals(180f, QLimit.sweep(50))
        assertEquals(360f, QLimit.sweep(100))
        assertEquals(360f, QLimit.sweep(250))
        assertEquals(0f, QLimit.sweep(-5))
    }
}
