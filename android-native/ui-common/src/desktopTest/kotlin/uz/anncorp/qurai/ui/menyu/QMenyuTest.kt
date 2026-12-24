package uz.anncorp.qurai.ui.menyu

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull

/** Item lists of the desktop right-click menu: what a row offers, and that destructive entries always ask first. */
class QMenyuTest {
    @Test fun qator_bandlari_faqat_bor_amallar() {
        var nusxa = ""
        var ochildi = 0
        val b = qQatorBandlari({ ochildi++ }, "a\tb", { nusxa = it })
        assertEquals(listOf("Ochish", "Nusxalash"), b.map { it.nom })
        b.forEach { it.ishlat() }
        assertEquals(1, ochildi)
        assertEquals("a\tb", nusxa)
        // A row that does not open has no «Ochish»; nothing to copy = no «Nusxalash».
        assertEquals(listOf("Nusxalash"), qQatorBandlari(null, "x", {}).map { it.nom })
        assertEquals(emptyList(), qQatorBandlari(null, "  ", {}).map { it.nom })
    }

    @Test fun xavfli_band_oxirida_va_tasdiq_soraydi() {
        val ochir = QBand("O'chirish", xavfli = true) {}
        val b = qQatorBandlari({}, "x", {}, listOf(ochir, QBand("Nomlash") {}))
        assertEquals(listOf("Ochish", "Nomlash", "Nusxalash", "O'chirish"), b.map { it.nom })
        assertNotNull(b.last().tasdiq)
        assertNull(b.first().tasdiq)
        assertEquals("Aniqmi?", QBand("O'chirish", xavfli = true, savol = "Aniqmi?") {}.tasdiq)
    }

    @Test fun xabar_bandlari() {
        val yuborilgan = qXabarBandlari("salom", false, {}, {}, {}, {})
        assertEquals(listOf("Nusxalash", "Xabar amallari"), yuborilgan.map { it.nom })
        val xato = qXabarBandlari(null, true, {}, {}, {}, {})
        assertEquals(listOf("Xabar amallari", "Qayta yuborish", "Olib tashlash"), xato.map { it.nom })
        assertNotNull(xato.last().tasdiq)
    }

    @Test fun suhbat_bandlari_holatga_va_aloqaga_qarab() {
        val on = qSuhbatBandlari(qadalgan = false, ovozsiz = true, arxiv = false, onlayn = true, t = { it }, och = {}, qada = {}, ovoz = {}, arxivla = {})
        assertEquals(listOf("Ochish", "Qadab qo‘yish", "Ovozini yoqish", "Arxivlash"), on.map { it.nom })
        assertEquals(listOf(true, true, true, true), on.map { it.yoqilgan })
        // Offline nothing can be saved; opening still works.
        val off = qSuhbatBandlari(true, false, true, onlayn = false, t = { it }, och = {}, qada = {}, ovoz = {}, arxivla = {})
        assertEquals(listOf("Ochish", "Qadashni olib tashlash", "Ovozsiz qilish", "Arxivdan chiqarish"), off.map { it.nom })
        assertEquals(listOf(true, false, false, false), off.map { it.yoqilgan })
    }
}
