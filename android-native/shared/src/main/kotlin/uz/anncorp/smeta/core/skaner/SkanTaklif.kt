package uz.anncorp.smeta.core.skaner

/*
 * Pure logic of the scanner: what the recognised text suggests (number / date / supplier) and which destinations to offer first.
 * Everything here is a SUGGESTION that the user confirms; nothing is saved from it automatically.
 */

/** Fields read from the first page. null = not found (unknown, never invented). */
data class SkanMaydon(val raqam: String? = null, val sana: String? = null, val yetkazuvchi: String? = null)

private val RAQAM = Regex("(?:№|\\bN[o0o]\\.?|#|\\braqam[i]?\\b|\\bsonli\\b)\\s*[:.]?\\s*([0-9A-Za-zА-Яа-я][0-9A-Za-zА-Яа-я/\\-]{0,30})", RegexOption.IGNORE_CASE)
private val SANA_DMY = Regex("(?<!\\d)(\\d{1,2})[./](\\d{1,2})[./](\\d{4}|\\d{2})(?!\\d)")
private val SANA_ISO = Regex("(?<!\\d)(20\\d{2})-(\\d{2})-(\\d{2})(?!\\d)")
private val YETKAZUVCHI = Regex("(?:yetkazib beruvchi|jo'natuvchi|sotuvchi|supplier|поставщик|продавец|грузоотправитель)\\s*[:\\-]?\\s*(.+)", RegexOption.IGNORE_CASE)
private val FIRMA = Regex("^.*\\b(MCHJ|OOO|AJ|XK|QK|LLC|ООО|МЧЖ)\\b.*$", RegexOption.IGNORE_CASE)

private fun iso(y: Int, m: Int, d: Int): String? =
    runCatching { java.time.LocalDate.of(y, m, d).toString() }.getOrNull()?.takeIf { y in 2000..2099 }

fun skanMaydonlari(matn: String): SkanMaydon {
    val qatorlar = matn.lines().map { it.trim() }.filter { it.isNotEmpty() }
    val raqam = qatorlar.firstNotNullOfOrNull { q -> RAQAM.findAll(q).map { it.groupValues[1].trimEnd('-', '/') }.firstOrNull { v -> v.any(Char::isDigit) } }
    val sana = SANA_ISO.find(matn)?.let { iso(it.groupValues[1].toInt(), it.groupValues[2].toInt(), it.groupValues[3].toInt()) }
        ?: SANA_DMY.findAll(matn).firstNotNullOfOrNull { m ->
            val y = m.groupValues[3].toInt()
            iso(if (y < 100) 2000 + y else y, m.groupValues[2].toInt(), m.groupValues[1].toInt())
        }
    val yetkazuvchi = (qatorlar.firstNotNullOfOrNull { YETKAZUVCHI.find(it)?.groupValues?.get(1) } ?: qatorlar.firstOrNull { FIRMA.matches(it) })
        ?.trim()?.take(120)?.takeIf { it.length >= 3 }
    return SkanMaydon(raqam, sana, yetkazuvchi)
}

/** Where a scan can go. [FAYL] is always possible (object files, offline too). */
enum class SkanManzil { AOSR, F2, KIRIM, SHARTNOMA, CHAT, FAYL }

/** A pending thing on the server side that may be waiting for this scan. */
data class SkanNomzod(
    val manzil: SkanManzil, val id: Long, val nom: String, val izoh: String = "",
    val raqam: String? = null, val sana: String? = null, val yetkazuvchi: String? = null,
)

data class SkanTaklif(val nomzod: SkanNomzod, val ball: Int, val raqamMos: Boolean = false)

private val TUR_SOZ = mapOf(
    SkanManzil.KIRIM to listOf("nakladnoy", "nakladnaya", "yuk xati", "schet-faktura", "hisob-faktura", "waybill", "invoice", "накладная", "счет-фактура"),
    SkanManzil.AOSR to listOf("aosr", "yashirin ishlar", "dalolatnoma", "освидетельствования", "аоср"),
    SkanManzil.F2 to listOf("f-2", "ф-2", "кс-2", "bajarilgan ishlar", "выполненных работ"),
    SkanManzil.SHARTNOMA to listOf("shartnoma", "kelishuv", "contract", "договор"),
)

private val ASOS = mapOf(SkanManzil.KIRIM to 40, SkanManzil.AOSR to 35, SkanManzil.F2 to 30, SkanManzil.SHARTNOMA to 15, SkanManzil.CHAT to 5, SkanManzil.FAYL to 1)

private fun sodda(s: String) = s.lowercase().filter { it.isLetterOrDigit() }

/**
 * Ranks the candidates for one scan: the document's own words (kind), then number, supplier and date matches, then recency
 * ([bugun]). Stable for equal scores (the caller's order, usually newest first, is kept).
 */
fun skanTakliflari(nomzodlar: List<SkanNomzod>, matn: String, m: SkanMaydon, bugun: String): List<SkanTaklif> {
    val past = matn.lowercase()
    return nomzodlar.map { n ->
        var ball = ASOS.getValue(n.manzil)
        if (TUR_SOZ[n.manzil]?.any { it in past } == true) ball += 50
        val raqamMos = m.raqam != null && n.raqam != null && sodda(m.raqam).isNotEmpty() && sodda(m.raqam) == sodda(n.raqam)
        if (raqamMos) ball += 100
        val y = m.yetkazuvchi?.let(::sodda).orEmpty()
        val ny = n.yetkazuvchi?.let(::sodda).orEmpty()
        if (y.length >= 3 && ny.length >= 3 && (ny in y || y in ny)) ball += 45
        if (n.sana != null && n.sana.take(10) == m.sana) ball += 15
        if (n.sana != null && n.sana.take(10) == bugun) ball += 10
        SkanTaklif(n, ball, raqamMos)
    }.sortedByDescending { it.ball }
}

/** Addresses QURAI has printed on paper over time. A scanned link is only recognised by them; the question always goes to our current server. */
private val QURAI_HOSTLAR = setOf("qurai.uz", "www.qurai.uz", "smeta-tizimi.pages.dev")

/**
 * A QURAI document QR: only our own server's public verification pages: `/t/<token>`, `/tekshir[/<code>]` and the inspector's
 * `/tekshiruv/<token>` (same token). Paper printed under an older address of ours is accepted too; the result is always a link on
 * [base] without the query. Any other QR content returns null and is never opened.
 */
fun quraiQrHavola(qiymat: String?, base: String): String? = runCatching {
    val u = java.net.URI(qiymat!!.trim())
    val b = java.net.URI(base)
    val yol = u.rawPath.orEmpty().trimEnd('/').let { if (it.startsWith("/tekshiruv/")) "/t/" + it.removePrefix("/tekshiruv/") else it }
    val shu = u.scheme.equals(b.scheme, true) && u.host.equals(b.host, true) && u.port == b.port
    val eski = u.scheme.equals("https", true) && u.port == -1 && u.host?.lowercase() in QURAI_HOSTLAR
    if ((shu || eski) && u.userInfo == null && Regex("^/(t/[A-Za-z0-9_.\\-]{6,200}|tekshir(/[A-Za-z0-9_\\-]{1,80})?)$").matches(yol)) base.trimEnd('/') + yol else null
}.getOrNull()
