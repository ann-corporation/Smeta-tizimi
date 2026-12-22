package uz.anncorp.smeta.core.qobiq

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/** The page-name table equals the site's own registry (`frontend/src/lib/reestr/sahifa.ts`): a page renamed or added on the site cannot show a stale or raw name in the apps. */
class QobiqSahifaNomiTest {
    private val sayt = listOf("../../frontend/src/lib/reestr/sahifa.ts", "../../../frontend/src/lib/reestr/sahifa.ts").map(::File).firstOrNull { it.exists() }

    @Test fun jadval_saytning_sahifa_reestri_bilan_bir_xil() {
        assumeTrue("sayt manbasi yonida emas", sayt != null)
        val qator = Regex("""^\s*\{ kalit: '([^']+)'.*?nom: '([^']*)'""")
        val saytda = sayt!!.readLines().mapNotNull { qator.find(it)?.let { m -> m.groupValues[1] to m.groupValues[2] } }.toMap()
        assertTrue("sahifa.ts o'qilmadi", saytda.size > 50)
        val yoq = saytda.keys - QobiqSahifaNomi.NOMLAR.keys
        assertTrue("jadvalda yo'q sayt sahifalari: $yoq", yoq.isEmpty())
        saytda.forEach { (k, n) -> assertEquals("nom farqi: $k", n, QobiqSahifaNomi.NOMLAR[k]) }
    }

    @Test fun reestr_kalitlari_xom_qaytmaydi() {
        QobiqIlova.barchaKalitlar().forEach { k -> assertTrue(k, QobiqIlova.reestr.sahifaNomi(k)?.let { it != k } == true) }
    }
}
