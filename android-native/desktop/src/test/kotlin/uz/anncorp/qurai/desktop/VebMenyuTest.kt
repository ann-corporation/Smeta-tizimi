package uz.anncorp.qurai.desktop

import org.junit.Assert.assertTrue
import org.junit.Test

class VebMenyuTest {
    @Test fun veb_standart_menyusi_bekor_qilinadi_sayt_menyusi_ozi_qoladi() {
        assertTrue(VebMantiq.MENYU_JS.contains("if (e.defaultPrevented) return"))
        assertTrue(VebMantiq.MENYU_JS.contains("e.preventDefault()"))
        assertTrue(VebMantiq.MENYU_JS.contains("input,textarea"))
    }
}
