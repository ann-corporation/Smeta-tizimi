package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.platform.Font
import uz.anncorp.qurai.ui.theme.QVariantA
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.ui.QuraiPalette
import uz.anncorp.smeta.core.ui.VariantATokens
import java.io.File

/*
 * The look of the site's `/q` shell (Variant A) for the Windows app. The alias table (site `--bg` -> `--a-bg` ...), the palette, the radii and the
 * FULL type scale live ONCE in ui-common [QVariantA] — the Android app paints with the same object. This file only adds what is Windows-specific:
 * the frame measures of `QobiqShell.tsx` and the Segoe UI font files. `QobiqMavzuTest` still reads the site's CSS and checks [QVariantA] against it.
 */
object QobiqMavzu {
    /** The shell palette: `dark` = site `data-mavzu="tun"`, light = `ganch` (same as Android: [QVariantA.palette]). */
    fun palitra(dark: Boolean): QuraiPalette = QVariantA.palette(dark)

    /** Sizes of the shell (`--a-f*`), radii (`--a-r*`): the shared scale. Frame measures of `QobiqShell.tsx` (h-14, w-[72px], md:w-[360px], md:w-80). */
    const val F12 = QVariantA.F12; const val F13 = QVariantA.F13; const val F15 = QVariantA.F15
    const val F17 = QVariantA.F17; const val F20 = QVariantA.F20; const val F24 = QVariantA.F24
    const val R10 = QVariantA.R10; const val R12 = QVariantA.R12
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

/** Shell text of a Variant A size: the shared ui-common [uz.anncorp.qurai.ui.theme.aMatn] (one rule for both apps). */
@Composable
fun aMatn(olcham: Int, vazn: FontWeight = FontWeight.Normal): TextStyle = uz.anncorp.qurai.ui.theme.aMatn(olcham, vazn)

/** App theme = the shared Variant A theme ([QuraiTheme] with `variantA = true`, the same as Android) in the Segoe UI font. */
@Composable
fun QobiqATheme(dark: Boolean, content: @Composable () -> Unit) = QuraiTheme(dark, variantA = true, shrift = QobiqMavzu.shrift) {
    // The text fields' own copy / paste menu (and the grid header menu) wear the theme too.
    val c = uz.anncorp.qurai.ui.theme.Q.colors
    androidx.compose.runtime.CompositionLocalProvider(
        androidx.compose.foundation.LocalContextMenuRepresentation provides androidx.compose.foundation.DefaultContextMenuRepresentation(c.surface2, c.text, c.surface3),
        content = content,
    )
}
