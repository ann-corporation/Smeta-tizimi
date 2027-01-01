package uz.anncorp.qurai.ui.asbob

import androidx.compose.runtime.Composable
import uz.anncorp.qurai.ui.components.QHint

/**
 * Tool code (site catalogue `asbobKatalog`) -> shared screen and its title key. Android opens it as `asbob/{kod}`, Windows as the `Mod` with the same id.
 * `kochirish` is not a catalogue tool: it opens from Ombor.
 */
val ASBOB_EKRANLARI: Map<String, String> = linkedMapOf(
    "versiya" to "Smeta versiyalari",
    "sub-ajratish" to "Ishlarni ajratish",
    "chizma" to "Chizmalar",
    "f3" to "F-3 sotuv",
    "kontragent" to "Kontragentlar",
    "taminot-nazorat" to "Ta'minot nazorati",
    "kochirish" to "Boshqa obyektga ko‘chirish",
)

/** The screen of one tool. The host gives a BOUNDED height (no outer scroll): the wide layouts hold tables. */
@Composable
fun AsbobEkrani(kod: String, ctx: AsbobCtx) {
    when (kod) {
        "versiya" -> VersiyaEkran(ctx)
        "sub-ajratish" -> AjratishEkran(ctx)
        "chizma" -> ChizmaEkran(ctx)
        "f3" -> F3Ekran(ctx)
        "kontragent" -> KontragentEkran(ctx)
        "taminot-nazorat" -> TaminotNazoratEkran(ctx)
        "kochirish" -> KochirishEkran(ctx)
        else -> QHint(ctx.t("Bu bo‘lim hozircha ilovada yo‘q."))
    }
}
