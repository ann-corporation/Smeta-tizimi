package uz.anncorp.smeta.core.bitim

import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File

/**
 * Qoidalar (qaysi tab qaysi bitim turi va tomon uchun) saytdagi `frontend/src/qobiq/bitim/bitimTablar.ts` `BITIM_TABLAR` bilan AYNAN bir xil bo'lishi kerak:
 * sayt o'zgarsa va bu yerda unutilsa test qizil bo'ladi. Repo ildizi topilmasa (faqat android-native nusxasi) test o'tkazib yuboriladi.
 */
class BitimTabSaytBilanTest {
    private fun bitimTablarTs(): File? {
        var d: File? = File("").absoluteFile
        repeat(5) { val f = d?.resolve("frontend/src/qobiq/bitim/bitimTablar.ts"); if (f != null && f.isFile) return f; d = d?.parentFile }
        return null
    }

    private val rollarAlias = mapOf("HAMMA_ROL" to setOf("buyurtmachi", "ijrochi", "nazoratchi", "vakil"), "NAZORAT_ROL" to setOf("vakil", "nazoratchi", "buyurtmachi"))
    private fun toplam(s: String): Set<String> = rollarAlias[s.trim()] ?: Regex("'([a-z_]+)'").findAll(s).map { it.groupValues[1] }.toSet()

    @Test fun qoidalar_sayt_bilan_bir_xil() {
        val f = bitimTablarTs(); assumeTrue("frontend yo'q: o'tkazib yuborildi", f != null)
        val qatorlar = Regex("""\{ kod: '([^']+)', nom: '[^']*', sahifa: '[^']+', tavsif: '[^']*', turlar: \[([^\]]*)\], rollar: (\[[^\]]*\]|[A-Z_]+) \}""").findAll(f!!.readText(Charsets.UTF_8)).toList()
        assertEquals("BITIM_TABLAR qatorlari o'qildi", 13, qatorlar.size)
        val sayt = qatorlar.associate { m -> m.groupValues[1] to BitimTab.Qoida(toplam(m.groupValues[2]), toplam(m.groupValues[3])) }
        assertEquals(sayt.keys, BitimTab.QOIDALAR.keys)
        sayt.forEach { (kod, q) -> assertEquals("$kod qoidasi", q, BitimTab.QOIDALAR[kod]) }
    }
}
