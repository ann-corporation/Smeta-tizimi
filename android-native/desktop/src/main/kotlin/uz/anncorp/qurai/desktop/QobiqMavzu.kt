package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.platform.Font
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uz.anncorp.qurai.ui.theme.LocalQColors
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QColors
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.ui.QuraiPalette
import uz.anncorp.smeta.core.ui.QuraiTokens
import uz.anncorp.smeta.core.ui.VariantAPalette
import uz.anncorp.smeta.core.ui.VariantATokens
import java.io.File

/*
 * The look of the site's `/q` shell (Variant A) for the Windows app. The site does it in `frontend/src/qobiq/qobiq-a.css`: inside the shell the
 * ordinary names (--bg, --surface, --accent, ...) are ALIASED to the Variant A tokens (--a-*). This file is the same alias table for Compose:
 * every name of [QuraiPalette] that the site re-points is taken from [VariantATokens] (generated from design/tokens.json, the one design source),
 * the rest (info, kategoriya colours) stays as on the site. No colour is written here. `QobiqMavzuTest` reads the two CSS files and fails when
 * an alias or a token value on the site changes.
 */
object QobiqMavzu {
    /** One line of `qobiq-a.css`: site variable -> Variant A token -> the palette field it fills. */
    class Alias(val sayt: String, val a: String, val maydon: (QuraiPalette) -> Long)

    val ALIASLAR: List<Alias> = listOf(
        Alias("--bg", "bg") { it.bg },
        Alias("--surface", "surface") { it.surface },
        Alias("--surface-2", "surface2") { it.surface2 },
        Alias("--surface-3", "hover") { it.surface3 },
        Alias("--border", "border") { it.border },
        Alias("--border-strong", "border2") { it.borderStrong },
        Alias("--text", "text") { it.text },
        Alias("--text-dim", "dim") { it.textDim },
        Alias("--text-mute", "dim") { it.textMute },
        Alias("--accent", "accent") { it.accent },
        Alias("--accent-text", "accent-text") { it.accentText },
        Alias("--on-accent", "on-accent") { it.onAccent },
        Alias("--accent-soft", "accent-soft") { it.accentSoft },
        Alias("--ok", "ok") { it.ok },
        Alias("--ok-soft", "ok-soft") { it.okSoft },
        Alias("--warn", "warn") { it.warn },
        Alias("--warn-soft", "warn-soft") { it.warnSoft },
        Alias("--danger", "danger") { it.danger },
        Alias("--danger-soft", "danger-soft") { it.dangerSoft },
    )

    /** The shell palette: `dark` = site `data-mavzu="tun"`, light = `ganch`. */
    fun palitra(dark: Boolean): QuraiPalette {
        val a: VariantAPalette = if (dark) VariantATokens.dark else VariantATokens.light
        val asos: QuraiPalette = if (dark) QuraiTokens.dark else QuraiTokens.light
        fun r(k: String): Long = a.colors[k] ?: error("Variant A tokeni yo'q: $k")
        return asos.copy(
            bg = r("bg"), surface = r("surface"), surface2 = r("surface2"), surface3 = r("hover"), border = r("border"), borderStrong = r("border2"),
            text = r("text"), textDim = r("dim"), textMute = r("dim"),
            accent = r("accent"), accentText = r("accent-text"), onAccent = r("on-accent"), accentSoft = r("accent-soft"),
            ok = r("ok"), okSoft = r("ok-soft"), warn = r("warn"), warnSoft = r("warn-soft"), danger = r("danger"), dangerSoft = r("danger-soft"),
        )
    }

    /** Sizes of the shell (`--a-f*`), radii (`--a-r*`) and the frame measures of `QobiqShell.tsx` (Tailwind classes there: h-14, w-[72px], md:w-[360px], md:w-80). */
    const val F12 = VariantATokens.TYPE_F12; const val F13 = VariantATokens.TYPE_F13; const val F15 = VariantATokens.TYPE_F15
    const val F17 = VariantATokens.TYPE_F17; const val F20 = VariantATokens.TYPE_F20; const val F24 = VariantATokens.TYPE_F24
    const val R10 = VariantATokens.RADIUS_R10; const val R12 = VariantATokens.RADIUS_R12
    const val USTBAR = 56; const val RELS = 72; const val BOSH_ROYXAT = 360; const val SUHBAT_ROYXAT = 320
    const val QIDIRUV_MAX = 512; const val ASBOBLAR_MAX = 1100; const val BUGUN_MAX = 760

    /** First family of the site's `--a-font` stack that Windows ships as plain files (`Segoe UI`); missing files -> the platform sans, as the stack falls back. */
    val shrift: FontFamily by lazy {
        val papka = File(System.getenv("WINDIR") ?: "C:\\Windows", "Fonts")
        val fayllar = listOf("segoeui.ttf" to FontWeight.Normal, "seguisb.ttf" to FontWeight.SemiBold, "segoeuib.ttf" to FontWeight.Bold)
            .map { (n, w) -> File(papka, n) to w }.filter { it.first.isFile }
        if (VariantATokens.FONT.contains("Segoe UI") && fayllar.size == 3) runCatching { FontFamily(fayllar.map { (f, w) -> Font(f, w) }) }.getOrDefault(FontFamily.SansSerif)
        else FontFamily.SansSerif
    }
}

/** Shell text of a Variant A size (`text-[13px]`, `text-[15px] font-semibold`, ...). */
@Composable
fun aMatn(olcham: Int, vazn: FontWeight = FontWeight.Normal): TextStyle =
    Q.type.bodyMedium.copy(fontSize = olcham.sp, lineHeight = (olcham * 1.35f).sp, fontWeight = vazn)

private fun Typography.shriftBilan(f: FontFamily) = copy(
    displayLarge = displayLarge.copy(fontFamily = f), displayMedium = displayMedium.copy(fontFamily = f), displaySmall = displaySmall.copy(fontFamily = f),
    headlineLarge = headlineLarge.copy(fontFamily = f), headlineMedium = headlineMedium.copy(fontFamily = f), headlineSmall = headlineSmall.copy(fontFamily = f),
    titleLarge = titleLarge.copy(fontFamily = f), titleMedium = titleMedium.copy(fontFamily = f), titleSmall = titleSmall.copy(fontFamily = f),
    bodyLarge = bodyLarge.copy(fontFamily = f), bodyMedium = bodyMedium.copy(fontFamily = f), bodySmall = bodySmall.copy(fontFamily = f),
    labelLarge = labelLarge.copy(fontFamily = f), labelMedium = labelMedium.copy(fontFamily = f), labelSmall = labelSmall.copy(fontFamily = f),
)

/**
 * App theme = [QuraiTheme] (window measuring, type scale of the pages) with the Variant A palette, radii and font laid over it, exactly as the
 * site lays `[data-variant="a"]` over its page tokens. Every `Q.colors` reader (shell AND the existing screens) gets the same colours as `/q`.
 */
@Composable
fun QobiqATheme(dark: Boolean, content: @Composable () -> Unit) {
    QuraiTheme(dark) {
        val p = remember(dark) { QobiqMavzu.palitra(dark) }
        val colors = remember(p) { QColors(p, dark) }
        fun c(v: Long) = Color(v)
        val asos = if (dark) darkColorScheme() else lightColorScheme()
        val sxema = asos.copy(
            primary = c(p.accent), onPrimary = c(p.onAccent), primaryContainer = c(p.accentSoft), onPrimaryContainer = c(p.accentText),
            secondary = c(p.ok), onSecondary = c(p.onAccent), secondaryContainer = c(p.surface3), onSecondaryContainer = c(p.text),
            tertiary = c(p.warn), error = c(p.danger), onError = c(p.onAccent), errorContainer = c(p.dangerSoft), onErrorContainer = c(p.danger),
            background = c(p.bg), onBackground = c(p.text), surface = c(p.bg), onSurface = c(p.text),
            surfaceVariant = c(p.surface2), onSurfaceVariant = c(p.textDim),
            surfaceContainerLowest = c(p.bg), surfaceContainerLow = c(p.surface), surfaceContainer = c(p.surface), surfaceContainerHigh = c(p.surface2), surfaceContainerHighest = c(p.surface3),
            outline = c(p.borderStrong), outlineVariant = c(p.border),
        )
        val shakl = MaterialTheme.shapes.copy(medium = RoundedCornerShape(QobiqMavzu.R10.dp), large = RoundedCornerShape(QobiqMavzu.R12.dp))
        MaterialTheme(colorScheme = sxema, shapes = shakl, typography = MaterialTheme.typography.shriftBilan(QobiqMavzu.shrift)) {
            CompositionLocalProvider(LocalQColors provides colors) {
                Surface(color = colors.bg, contentColor = colors.text, modifier = Modifier.fillMaxSize(), content = content)
            }
        }
    }
}
