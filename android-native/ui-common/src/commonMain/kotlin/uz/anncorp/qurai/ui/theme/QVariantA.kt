package uz.anncorp.qurai.ui.theme

import uz.anncorp.smeta.core.ui.QuraiPalette
import uz.anncorp.smeta.core.ui.QuraiTokens
import uz.anncorp.smeta.core.ui.VariantATokens

/**
 * Variant A (Telegramday) palitrasi — saytning `/q` qobig'i bo'yaladigan ranglar. Qiymatlar bu yerda YOZILMAGAN: `design/tokens.json` `variantA`
 * dan generatsiya qilingan [VariantATokens] (`scripts/gen-design-tokens.mjs`) o'qiladi. Bu faylda faqat XARITA bor: saytning qaysi tokeni
 * qaysi A tokeniga teng — aynan `frontend/src/qobiq/qobiq-a.css` dagi `[data-variant="a"][data-qobiq]` bloki (`--bg: var(--a-bg)` ...).
 * `QVariantATest` shu CSS faylni o'qib xaritani solishtiradi: saytda alias o'zgarsa test yiqiladi.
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

    /** `--radius-md: var(--a-r10)`, `--radius-lg: var(--a-r12)`. */
    val RADIUS_ALIAS: Map<String, String> = linkedMapOf("radius-md" to "r10", "radius-lg" to "r12")
    const val RADIUS_MD = VariantATokens.RADIUS_R10
    const val RADIUS_LG = VariantATokens.RADIUS_R12

    /** Ro'yxat qatori matni: qobiqda 15px (`text-[15px]`), A shkalasidagi `f15`. */
    const val QATOR_MATN = VariantATokens.TYPE_F15

    /** A palitrasi sayt tokenlari nomida. A'da yo'q ranglar (info, kategoriya ranglari) sayt palitrasidan qoladi — sayt ham shunday qiladi (alias yo'q). */
    fun palette(dark: Boolean): QuraiPalette {
        val a = (if (dark) VariantATokens.dark else VariantATokens.light).colors
        val asos = if (dark) QuraiTokens.dark else QuraiTokens.light
        fun c(sayt: String): Long = a.getValue(ALIAS.getValue(sayt))
        return asos.copy(
            bg = c("bg"), surface = c("surface"), surface2 = c("surface-2"), surface3 = c("surface-3"), border = c("border"), borderStrong = c("border-strong"),
            text = c("text"), textDim = c("text-dim"), textMute = c("text-mute"),
            accent = c("accent"), accentText = c("accent-text"), onAccent = c("on-accent"), accentSoft = c("accent-soft"),
            ok = c("ok"), okSoft = c("ok-soft"), warn = c("warn"), warnSoft = c("warn-soft"), danger = c("danger"), dangerSoft = c("danger-soft"),
        )
    }
}
