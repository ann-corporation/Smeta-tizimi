package uz.anncorp.qurai.ui

import org.junit.Test
import uz.anncorp.qurai.ui.theme.QVariantA
import uz.anncorp.smeta.core.ui.QuraiTokens
import uz.anncorp.smeta.core.ui.VariantATokens
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/**
 * Ilova palitrasi saytning `/q` qobig'i bilan bir xil: xarita ([QVariantA.ALIAS]) saytning o'z faylidan (`frontend/src/qobiq/qobiq-a.css`) tekshiriladi.
 * Saytda alias o'zgarsa yoki yangi sayt tokeni A'ga bog'lansa — shu test yiqiladi (qiymatlarning o'zi `design/tokens.json` dan generatsiya qilinadi).
 */
class QVariantATest {
    private val css = File("../../frontend/src/qobiq/qobiq-a.css")

    /** Ilovada alohida ishlatilmaydigan aliaslar: fokus halqasi (accent bilan bir xil) va soyalar. Yangi alias shu ro'yxatda bo'lmasa test yiqiladi. */
    private val ILOVADA_YOQ = setOf("focus", "shadow-pop", "shadow-raise")

    private fun vebAlias(): Map<String, String> {
        assertTrue(css.isFile, "sayt fayli topilmadi: ${css.absolutePath}")
        val blok = css.readText(Charsets.UTF_8).substringAfter("[data-variant=\"a\"][data-qobiq] {").substringBefore("}")
        return Regex("--([a-z0-9-]+):\\s*var\\(--a-([a-z0-9-]+)\\)").findAll(blok)
            .map { it.groupValues[1] to it.groupValues[2] }.filter { !it.first.startsWith("color-") && it.first !in ILOVADA_YOQ }.toMap()
    }

    @Test fun xarita_saytdagi_alias_bilan_bir_xil() {
        assertEquals(vebAlias(), QVariantA.ALIAS + QVariantA.RADIUS_ALIAS)
    }

    @Test fun palitra_qiymatlari_generatsiya_qilingan_tokenlardan() {
        for (tun in listOf(true, false)) {
            val a = (if (tun) VariantATokens.dark else VariantATokens.light).colors
            val p = QVariantA.palette(tun)
            assertEquals(a.getValue("bg"), p.bg)
            assertEquals(a.getValue("surface"), p.surface)
            assertEquals(a.getValue("surface2"), p.surface2)
            assertEquals(a.getValue("hover"), p.surface3)
            assertEquals(a.getValue("border2"), p.borderStrong)
            assertEquals(a.getValue("dim"), p.textDim)
            assertEquals(a.getValue("dim"), p.textMute)
            assertEquals(a.getValue("accent"), p.accent)
            assertEquals(a.getValue("on-accent"), p.onAccent)
            assertEquals(a.getValue("accent-soft"), p.accentSoft)
            assertEquals(a.getValue("danger"), p.danger)
            // A'da yo'q rang sayt palitrasidan qoladi.
            assertEquals((if (tun) QuraiTokens.dark else QuraiTokens.light).info, p.info)
        }
        assertNotEquals(QVariantA.palette(true).bg, QVariantA.palette(false).bg)
        assertEquals(10, QVariantA.RADIUS_MD); assertEquals(12, QVariantA.RADIUS_LG); assertEquals(15, QVariantA.QATOR_MATN)
    }

    /** Android and Windows get the same full A type scale: every Material slot uses a size from the site's scale (12/13/15/17/20/24), none left at M3 defaults. */
    @Test fun shrift_shkalasi_toliq_A() {
        val t = QVariantA.typography(androidx.compose.ui.text.font.FontFamily.Default)
        val slotlar = listOf(
            t.displayLarge, t.displayMedium, t.displaySmall, t.headlineLarge, t.headlineMedium, t.headlineSmall, t.titleLarge, t.titleMedium, t.titleSmall,
            t.bodyLarge, t.bodyMedium, t.bodySmall, t.labelLarge, t.labelMedium, t.labelSmall,
        )
        for (s in slotlar) assertTrue(s.fontSize.value.toInt() in QVariantA.SHKALA, "shkalada yo'q o'lcham: ${s.fontSize}")
        assertEquals(QVariantA.QATOR_MATN, t.bodyLarge.fontSize.value.toInt())
    }
}
