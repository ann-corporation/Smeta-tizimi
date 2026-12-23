package uz.anncorp.smeta.core.skaner

import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str

/*
 * Who signed or approved, when, how, who has not yet, and who issued this copy (`imzo_yoli` of `/api/qr-holat`, frontend/src/lib/imzo/qr-dalil.ts).
 * The server orders and words the steps; the app only draws them. A time that was not recorded stays null and is shown as «not recorded».
 */

enum class QadamHolat(val kod: String) { BAJARILDI("bajarildi"), NAVBATDA("navbatda"), KUTILMOQDA("kutilmoqda"), QOGOZDA("qogozda"), RAD("rad"), YAROQSIZ("yaroqsiz") }

data class QrQadam(
    val nom: String, val holat: QadamHolat, val holatNom: String, val kim: String? = null, val rol: String? = null, val tashkilot: String? = null,
    val vaqt: String? = null, val sana: String? = null, val muddat: String? = null, val usul: String? = null,
)

data class QrYoli(
    val matn: String, val qadamlar: List<QrQadam>, val chiqarganKim: String? = null, val chiqarganTashkilot: String? = null, val chiqarilgan: String? = null,
    /** loyiha › shartnoma › obyekt; sent only to a party of the document. */
    val yol: List<String> = emptyList(),
    /** Sent only to the owner company's finance roles; null = not shown (never 0). */
    val summa: Double? = null, val summaNom: String? = null,
)

private fun JsonObject.m(k: String): String? = this[k].str()?.trim()?.takeIf { it.isNotEmpty() }

/** null when the server is older and sends no signing timeline (or its shape is broken). */
fun qrYoli(o: JsonObject?): QrYoli? {
    val matn = o?.m("matn") ?: return null
    val qadamlar = o["qadamlar"].arr() ?: return null
    val c = o["chiqargan"].obj()
    val s = o["summa"].obj()
    return QrYoli(
        matn,
        qadamlar.mapNotNull { e ->
            val q = e.obj() ?: return@mapNotNull null
            val h = QadamHolat.entries.firstOrNull { it.kod == q.m("holat") } ?: return@mapNotNull null
            QrQadam(q.m("nom") ?: return@mapNotNull null, h, q.m("holat_nom").orEmpty(), q.m("kim"), q.m("rol"), q.m("tashkilot"), q.m("vaqt"), q.m("sana"), q.m("muddat"), q.m("usul"))
        },
        c?.m("kim"), c?.m("tashkilot"), c?.m("vaqt"),
        o["yol"].arr().orEmpty().mapNotNull { it.obj()?.m("nom") },
        s?.get("qiymat").num(), s?.m("nom"),
    )
}

private val TOSHKENT = ZoneOffset.ofHours(5)
private val VAQT = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm")
private val KUN = DateTimeFormatter.ofPattern("dd.MM.yyyy")

/** «18.12.2026 15:04» in Tashkent time; a plain date gives «18.12.2026» (an hour is never invented). null = unreadable. */
fun qrVaqt(s: String?): String? {
    val x = s?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    if (x.length == 10) return runCatching { LocalDate.parse(x).format(KUN) }.getOrNull()
    val i: Instant = runCatching { OffsetDateTime.parse(x).toInstant() }.getOrNull() ?: runCatching { Instant.parse(x) }.getOrNull() ?: return null
    return i.atOffset(TOSHKENT).format(VAQT)
}

private val ISO_KUN = Regex("(?<!\\d)(\\d{4})-(\\d{2})-(\\d{2})(?!\\d)")

/** ISO dates inside a ready label become «kk.oo.yyyy». */
fun qrSanaMatn(s: String): String = ISO_KUN.replace(s) { m -> "${m.groupValues[3]}.${m.groupValues[2]}.${m.groupValues[1]}" }
