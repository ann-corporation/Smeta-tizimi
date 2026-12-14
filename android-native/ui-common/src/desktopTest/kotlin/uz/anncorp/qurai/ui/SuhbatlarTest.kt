package uz.anncorp.qurai.ui

import org.junit.Assert.assertEquals
import org.junit.Test
import uz.anncorp.qurai.ui.screens.QSuhbatQator
import uz.anncorp.qurai.ui.screens.qAvatarHarflar
import uz.anncorp.qurai.ui.screens.qJamiOqilmagan
import uz.anncorp.qurai.ui.screens.qKorinadigan

/** Bosh ro'yxati komponentining sof qismlari: avatar harflari, yig'ish qoidasi, jami o'qilmagan (obyekt nishoni hisobga kirmaydi). */
class SuhbatlarTest {
    @Test fun avatar_harflari() {
        assertEquals("AV", qAvatarHarflar("Ali Valiyev"))
        assertEquals("A", qAvatarHarflar("  ali  "))
        assertEquals("ОМ", qAvatarHarflar("объект «Мактаб» 7"))
        assertEquals("O7", qAvatarHarflar("Obyekt 7 guruhi"))
        assertEquals("?", qAvatarHarflar(""))
        assertEquals("?", qAvatarHarflar(" — "))
    }

    @Test fun yigish_qoidasi() {
        val r = (1..9).toList()
        assertEquals(listOf(1, 2, 3, 4, 5), qKorinadigan(r, ochiq = false, qisqa = 5))
        assertEquals(r, qKorinadigan(r, ochiq = true, qisqa = 5))
        assertEquals((1..6).toList(), qKorinadigan((1..6).toList(), ochiq = false, qisqa = 5))
        assertEquals(emptyList<Int>(), qKorinadigan(emptyList<Int>(), ochiq = false, qisqa = 5))
    }

    @Test fun jami_oqilmagan_faqat_suhbatlar() {
        val q = listOf(QSuhbatQator("c:1", "A", oqilmagan = 2), QSuhbatQator("o:1", "Obyekt", oqilmagan = 7, obyekt = true), QSuhbatQator("c:2", "B", oqilmagan = 3, guruh = true))
        assertEquals(5, qJamiOqilmagan(q))
    }
}
