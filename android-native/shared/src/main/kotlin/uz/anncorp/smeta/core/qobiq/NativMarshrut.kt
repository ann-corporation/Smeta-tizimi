package uz.anncorp.smeta.core.qobiq

/*
 * Catalog tools whose screen already exists in the Android app (cabinets, logistics) but whose tile still carried a signed site link.
 * Only an EXACT page link is taken over; a link with a query stays on the site. «/admin/subpudrat» is not here on purpose: the tools
 * «Subchilar» and «Sub ajratish» share it, so each opens its own screen by tool code ([AsbobKatalog.ANDROID_YOL]).
 */
private val KABINET_EKRAN = mapOf(
    "zakazchik" to "kabinet/zakazchik",
    "nazorat" to "kabinet/nazorat",
    "nazorat/tekshiruv" to "kabinet/nazorat-tekshiruv",
    "nazorat/jurnal" to "kabinet/nazorat-jurnal",
    "laboratoriya" to "kabinet/laboratoriya",
)
private val BITIM_EKRAN = listOf("subpudratchi", "yetkazuvchi", "tender", "tender-ochiq", "taqdimlar", "murojaatlar", "loyihachi")
    .associateWith { "bitim-kabinet/$it" }

/** App route for a `/admin/<page>` link, or null: the site page. */
fun nativMarshrut(biletYol: String): String? {
    if (!biletYol.startsWith("/admin/")) return null
    val k = biletYol.removePrefix("/admin/")
    return KABINET_EKRAN[k] ?: BITIM_EKRAN[k] ?: "logistika".takeIf { k == "yuk-birjasi" }
}