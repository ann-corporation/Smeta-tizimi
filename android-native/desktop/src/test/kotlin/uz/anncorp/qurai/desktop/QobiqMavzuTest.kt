package uz.anncorp.qurai.desktop

import uz.anncorp.qurai.ui.theme.QVariantA
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The Windows shell has the SAME colours, sizes and radii as the site's `/q`: the values are read from the site's own CSS
 * (`tokens.generated.css`, blocks `[data-variant="a"]` and its `tun` override) and the alias table of `qobiq-a.css`.
 * A changed token value or a re-pointed alias on the site fails here until the app follows.
 */
class QobiqMavzuTest {
    private val tokenlar = File("../../frontend/src/dizayn/tokens.generated.css")
    private val aCss = File("../../frontend/src/qobiq/qobiq-a.css")

    /** `--a-*` declarations of one CSS block (selector line exactly [selektor] + " {"). */
    private fun blok(selektor: String): Map<String, String> {
        val qatorlar = tokenlar.readLines()
        val bosh = qatorlar.indexOfFirst { it.trim() == "$selektor {" }
        assertTrue("blok topilmadi: $selektor", bosh >= 0)
        return qatorlar.drop(bosh + 1).takeWhile { it.trim() != "}" }.mapNotNull { Regex("""^\s*--a-([a-z0-9-]+):\s*(.+);\s*$""").find(it)?.let { m -> m.groupValues[1] to m.groupValues[2].trim() } }.toMap()
    }
    private val yorug by lazy { blok("""[data-variant="a"]""") }
    private val tun by lazy { yorug + blok("""[data-variant="a"][data-mavzu="tun"]""") }
    private fun rang(hex: String): Long { assertTrue("hex emas: $hex", Regex("#[0-9A-Fa-f]{6}").matches(hex)); return 0xFF000000L or hex.drop(1).toLong(16) }

    @Test fun palitra_saytning_variant_a_qiymatlari_yorug_va_tun() {
        listOf(false to yorug, true to tun).forEach { (dark, css) ->
            val p = QobiqMavzu.palitra(dark)
            // The one alias table now lives in ui-common QVariantA (Android paints with it too); the CSS check is unchanged.
            QVariantA.ALIAS.forEach { (saytNom, aNom) ->
                val sayt = css[aNom] ?: error("saytda --a-$aNom yo'q")
                assertEquals("${if (dark) "tun" else "ganch"} --$saytNom = --a-$aNom", rang(sayt), QVariantA.MAYDON.getValue(saytNom)(p))
            }
            assertEquals("har alias palitra maydoniga ega", QVariantA.ALIAS.keys, QVariantA.MAYDON.keys)
        }
        assertTrue("tun va ganch bir xil bo'lmasligi kerak", QobiqMavzu.palitra(true).bg != QobiqMavzu.palitra(false).bg)
    }

    /** Every site variable the app re-points goes to the same `--a-*` token as in `qobiq-a.css`, and none of the site's colour aliases is missing. */
    @Test fun alias_jadvali_qobiq_a_css_bilan_bir_xil() {
        val sayt = aCss.readLines().mapNotNull { Regex("""^\s*(--[a-z0-9-]+):\s*var\(--a-([a-z0-9-]+)\);""").find(it)?.let { m -> m.groupValues[1] to m.groupValues[2] } }
            .distinct()
        val ranglar = sayt.filter { !it.first.startsWith("--color-") && !it.first.startsWith("--shadow-") && !it.first.startsWith("--radius-") && it.first != "--focus" }
        assertEquals(ranglar.sortedBy { it.first }, QVariantA.ALIAS.map { (s, a) -> "--$s" to a }.sortedBy { it.first })
        // Radii: the theme's medium / large shapes are the tokens the site points --radius-md / --radius-lg at.
        assertTrue("--radius-md" to "r10" in sayt); assertTrue("--radius-lg" to "r12" in sayt)
    }

    @Test fun olcham_va_radius_saytdagidek() {
        fun px(k: String) = yorug[k]?.removeSuffix("px")?.toInt() ?: error("saytda --a-$k yo'q")
        assertEquals(px("f12"), QobiqMavzu.F12); assertEquals(px("f13"), QobiqMavzu.F13); assertEquals(px("f15"), QobiqMavzu.F15)
        assertEquals(px("f17"), QobiqMavzu.F17); assertEquals(px("f20"), QobiqMavzu.F20); assertEquals(px("f24"), QobiqMavzu.F24)
        assertEquals(px("r10"), QobiqMavzu.R10); assertEquals(px("r12"), QobiqMavzu.R12)
    }

    /** Frame measures are the Tailwind classes of the site's shell: header h-14, rail w-[72px], list columns 360 / 320 (w-80), search max-w-lg. */
    @Test fun ramka_olchamlari_sayt_qobigidagi_klasslar() {
        val shell = File("../../frontend/src/qobiq/QobiqShell.tsx").readText()
        val ustbar = File("../../frontend/src/qobiq/QobiqUstBar.tsx").readText()
        assertTrue("h-14", "h-14" in ustbar || "h-14" in shell); assertEquals(56, QobiqMavzu.USTBAR)
        assertTrue("w-[72px]", "w-[72px]" in shell); assertEquals(72, QobiqMavzu.RELS)
        val royxat = File("../../frontend/src/suhbat/SuhbatlarSahifa.tsx").readText()
        assertTrue("md:w-[360px]", "md:w-[360px]" in royxat); assertEquals(360, QobiqMavzu.BOSH_ROYXAT)
        assertTrue("md:w-80", "md:w-80" in royxat); assertEquals(320, QobiqMavzu.SUHBAT_ROYXAT)
        assertTrue("max-w-lg", "max-w-lg" in ustbar); assertEquals(512, QobiqMavzu.QIDIRUV_MAX)
    }
}
