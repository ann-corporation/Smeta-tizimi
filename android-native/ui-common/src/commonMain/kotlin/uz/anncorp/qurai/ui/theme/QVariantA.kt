package uz.anncorp.qurai.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import uz.anncorp.smeta.core.ui.QuraiPalette
import uz.anncorp.smeta.core.ui.QuraiTokens
import uz.anncorp.smeta.core.ui.VariantATokens

/**
 * Variant A (Telegramday) — saytning `/q` qobig'i ko'rinishi, Android VA Windows uchun YAGONA manba. Qiymatlar bu yerda YOZILMAGAN:
 * `design/tokens.json` `variantA` dan generatsiya qilingan [VariantATokens] (`scripts/gen-design-tokens.mjs`) o'qiladi. Bu faylda faqat XARITA bor:
 * saytning qaysi tokeni qaysi A tokeniga teng — aynan `frontend/src/qobiq/qobiq-a.css` dagi `[data-variant="a"][data-qobiq]` bloki (`--bg: var(--a-bg)` ...).
 * `QVariantATest` (ui-common) va `QobiqMavzuTest` (desktop) shu CSS fayllarni o'qib solishtiradi: saytda alias yoki token o'zgarsa test yiqiladi.
 * Ilgari Windows'da (`desktop/QobiqMavzu.kt`) shu jadvalning ikkinchi nusxasi bor edi — olib tashlandi.
 */
object QVariantA {
    /** Sayt tokeni (`--<nom>`) -> A tokeni (`--a-<nom>`). `qobiq-a.css` bilan bir xil. */
    val ALIAS: Map<String, String> = linkedMapOf(
        "bg" to "bg", "surface" to "surface", "surface-2" to "surface2", "surface-3" to "hover",
        "border" to "border", "border-strong" to "border2",
        "text" to "text", "text-dim" to "dim", "text-mute" to "dim",
        "accent" to "accent", "accent-text" to "accent-text", "on-accent" to "on-accent", "accent-soft" to "accent-soft",
        "ok" to "ok", "ok-soft" to "ok-soft", "warn" to "warn", "warn-soft" to "warn-soft", "danger" to "danger", "danger-soft" to "danger-soft",
    )

    /** Sayt tokeni -> palitraning qaysi maydoni ([palette] shu bilan to'ldiriladi; testlar ham shu bilan o'qiydi). */
    val MAYDON: Map<String, (QuraiPalette) -> Long> = linkedMapOf(
        "bg" to { p -> p.bg }, "surface" to { p -> p.surface }, "surface-2" to { p -> p.surface2 }, "surface-3" to { p -> p.surface3 },
        "border" to { p -> p.border }, "border-strong" to { p -> p.borderStrong },
        "text" to { p -> p.text }, "text-dim" to { p -> p.textDim }, "text-mute" to { p -> p.textMute },
        "accent" to { p -> p.accent }, "accent-text" to { p -> p.accentText }, "on-accent" to { p -> p.onAccent }, "accent-soft" to { p -> p.accentSoft },
        "ok" to { p -> p.ok }, "ok-soft" to { p -> p.okSoft }, "warn" to { p -> p.warn }, "warn-soft" to { p -> p.warnSoft },
        "danger" to { p -> p.danger }, "danger-soft" to { p -> p.dangerSoft },
    )

    /** `--radius-md: var(--a-r10)`, `--radius-lg: var(--a-r12)`. */
    val RADIUS_ALIAS: Map<String, String> = linkedMapOf("radius-md" to "r10", "radius-lg" to "r12")
    const val RADIUS_MD = VariantATokens.RADIUS_R10
    const val RADIUS_LG = VariantATokens.RADIUS_R12
    const val R10 = VariantATokens.RADIUS_R10
    const val R12 = VariantATokens.RADIUS_R12

    /** A shkalasi (`--a-f12` … `--a-f24`): qobiqdagi BARCHA matn shu oltitadan. */
    const val F12 = VariantATokens.TYPE_F12
    const val F13 = VariantATokens.TYPE_F13
    const val F15 = VariantATokens.TYPE_F15
    const val F17 = VariantATokens.TYPE_F17
    const val F20 = VariantATokens.TYPE_F20
    const val F24 = VariantATokens.TYPE_F24
    val SHKALA: List<Int> = listOf(F12, F13, F15, F17, F20, F24)

    /** Ro'yxat qatori matni: qobiqda 15px (`text-[15px]`), A shkalasidagi `f15`. */
    const val QATOR_MATN = VariantATokens.TYPE_F15

    /** Qator balandligi: saytdagi `leading-[1.35]` (A matnlari uchun bitta qoida). */
    const val QATOR_KOEF = 1.35f

    /** A palitrasi sayt tokenlari nomida. A'da yo'q ranglar (info, kategoriya ranglari) sayt palitrasidan qoladi — sayt ham shunday qiladi (alias yo'q). */
    fun palette(dark: Boolean): QuraiPalette {
        val a = (if (dark) VariantATokens.dark else VariantATokens.light).colors
        val asos = if (dark) QuraiTokens.dark else QuraiTokens.light
        fun c(sayt: String): Long = a[ALIAS.getValue(sayt)] ?: error("Variant A tokeni yo'q: ${ALIAS.getValue(sayt)}")
        return asos.copy(
            bg = c("bg"), surface = c("surface"), surface2 = c("surface-2"), surface3 = c("surface-3"), border = c("border"), borderStrong = c("border-strong"),
            text = c("text"), textDim = c("text-dim"), textMute = c("text-mute"),
            accent = c("accent"), accentText = c("accent-text"), onAccent = c("on-accent"), accentSoft = c("accent-soft"),
            ok = c("ok"), okSoft = c("ok-soft"), warn = c("warn"), warnSoft = c("warn-soft"), danger = c("danger"), dangerSoft = c("danger-soft"),
        )
    }

    fun stil(olcham: Int, vazn: FontWeight = FontWeight.Normal, shrift: FontFamily = QFontSans): TextStyle =
        TextStyle(fontFamily = shrift, fontSize = olcham.sp, lineHeight = (olcham * QATOR_KOEF).sp, fontWeight = vazn)

    /**
     * To'liq A shkalasi Material slotlarida (ikkala ilovaning sahifalari ham shu bilan): 24 / 20 / 17 / 15 / 13 / 12. A'da 11 yo'q — eng kichigi 12.
     * `QVariantATest` har slot o'lchami shkaladan ekanini tekshiradi.
     */
    fun typography(shrift: FontFamily = QFontSans): Typography = Typography(
        // A has nothing above 24: the M3 display/headline sizes (57/45/32) would leave the scale.
        displayLarge = stil(F24, FontWeight.Bold, shrift),
        displayMedium = stil(F24, FontWeight.Bold, shrift),
        displaySmall = stil(F24, FontWeight.Bold, shrift),
        headlineLarge = stil(F24, FontWeight.Bold, shrift),
        headlineMedium = stil(F24, FontWeight.Bold, shrift),
        headlineSmall = stil(F20, FontWeight.Bold, shrift),
        titleLarge = stil(F20, FontWeight.SemiBold, shrift),
        titleMedium = stil(F17, FontWeight.SemiBold, shrift),
        titleSmall = stil(F15, FontWeight.SemiBold, shrift),
        bodyLarge = stil(F15, FontWeight.Normal, shrift),
        bodyMedium = stil(F13, FontWeight.Normal, shrift),
        bodySmall = stil(F12, FontWeight.Normal, shrift),
        labelLarge = stil(F13, FontWeight.Medium, shrift),
        labelMedium = stil(F12, FontWeight.Medium, shrift),
        labelSmall = stil(F12, FontWeight.Medium, shrift),
    )
}

/** Qobiq matni A o'lchamida (`text-[13px]`, `text-[15px] font-semibold` …): mavzu shriftida, qator balandligi [QVariantA.QATOR_KOEF]. */
@Composable
fun aMatn(olcham: Int, vazn: FontWeight = FontWeight.Normal): TextStyle =
    Q.type.bodyMedium.copy(fontSize = olcham.sp, lineHeight = (olcham * QVariantA.QATOR_KOEF).sp, fontWeight = vazn)
