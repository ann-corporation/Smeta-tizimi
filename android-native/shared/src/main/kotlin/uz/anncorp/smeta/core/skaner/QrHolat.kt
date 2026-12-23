package uz.anncorp.smeta.core.skaner

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str

/*
 * What a scanned QURAI QR says about the document. The screen depends only on [QrHolatManba]: [ShlyuzQrManba] answers for the person
 * who scanned, [OchiqQrManba] is the PUBLIC check (the endpoints the printed QR opens on the website) used when the gateway cannot answer.
 */

enum class QrXulosa { HAQIQIY, IMZOSIZ, ESKIRGAN, OZGARGAN, BEKOR, NOTOGRI, TOPILMADI, ANIQLANMADI }

data class QrImzo(val kim: String, val rol: String, val kompaniya: String, val vaqt: String, val holat: QrXulosa)

data class QrBogliq(val nom: String, val havola: String)

/** The one primary action for this person. [havola] is always our own server. */
data class QrAmal(val tur: Tur, val havola: String, val nom: String? = null, val izoh: String? = null) {
    /** SERVER: the action the server named for this person ([nom] is its button text). */
    enum class Tur { JORIY_NUSXA, SAYTDA, QAYTA, SERVER }
}

data class QrNatija(
    val xulosa: QrXulosa,
    val turi: String? = null,
    val kompaniya: String? = null,
    val sana: String? = null,
    val tahrir: String? = null,
    val imzolar: List<QrImzo> = emptyList(),
    val bogliq: List<QrBogliq> = emptyList(),
    val amal: QrAmal,
    /** Server texts (Uzbek dictionary keys); null = the screen uses its own text for [xulosa]. */
    val sarlavha: String? = null,
    val izoh: String? = null,
    val korishIzoh: String? = null,
    /** Parts changed after the paper was issued (names only, never values). */
    val ozgargan: List<String> = emptyList(),
    /** Who, when, how and who has not yet; null = the server did not send it. */
    val yoli: QrYoli? = null,
    /** Reporting month (ISO first day). */
    val davr: String? = null,
)

interface QrHolatManba {
    /** [havola] must already have passed [quraiQrHavola]. Never throws; an unreachable server is [QrXulosa.ANIQLANMADI]. */
    suspend fun holat(havola: String): QrNatija
}

private fun imzoXulosa(holat: String?): QrXulosa = when (holat) {
    "haqiqiy" -> QrXulosa.HAQIQIY
    "hujjat_ozgargan" -> QrXulosa.OZGARGAN
    "hujjat_almashtirilgan" -> QrXulosa.ESKIRGAN
    "hujjat_ochirilgan" -> QrXulosa.BEKOR
    "imzo_yaroqsiz", "shubhali" -> QrXulosa.NOTOGRI
    else -> QrXulosa.ANIQLANMADI
}

// The worst finding wins: one broken signature is never hidden behind a good one.
private val OGIRLIK = listOf(QrXulosa.NOTOGRI, QrXulosa.BEKOR, QrXulosa.OZGARGAN, QrXulosa.ESKIRGAN, QrXulosa.ANIQLANMADI)

internal fun qrImzolar(body: JsonObject): List<QrImzo> = body["imzolar"].arr()?.mapNotNull { it.obj() }.orEmpty().map { i ->
    QrImzo(i["imzolovchi"].str().orEmpty(), i["rol"].str().orEmpty(), i["imzolovchi_kompaniya"].str().orEmpty(), i["vaqt"].str().orEmpty(), imzoXulosa(i["holat"].str()))
}

/** Pure mapping of `/api/imzo-ochiq` and `/api/imzo-kod` answers. */
fun qrNatija(status: Int, body: JsonObject?, havola: String): QrNatija {
    val qayta = QrAmal(QrAmal.Tur.QAYTA, havola)
    val saytda = QrAmal(QrAmal.Tur.SAYTDA, havola)
    if (status == 404) return QrNatija(QrXulosa.TOPILMADI, amal = saytda)
    if (status !in 200..299 || body == null || (body["ok"] as? JsonPrimitive)?.booleanOrNull != true) return QrNatija(QrXulosa.ANIQLANMADI, amal = qayta)
    // `/api/imzo-kod` carries the full document verdict in `qr`: a valid signature on a cancelled act is not «valid».
    qrHolatNatija(body["qr"].obj(), havola)?.let { return it.copy(imzolar = qrImzolar(body)) }
    val nashr = body["nashr"].obj()
    val h = nashr ?: body["hujjat"].obj()
    val imzolar = qrImzolar(body)
    val eski = nashr != null && (nashr["joriy"] as? JsonPrimitive)?.booleanOrNull != true
    val topilgan = imzolar.map { it.holat } + listOfNotNull(QrXulosa.ESKIRGAN.takeIf { eski })
    val xulosa = OGIRLIK.firstOrNull { it in topilgan } ?: if (imzolar.isEmpty()) QrXulosa.IMZOSIZ else QrXulosa.HAQIQIY
    val joriy = nashr?.get("joriy_token").str()?.takeIf { eski && Regex("[A-Za-z0-9_\\-]{6,200}").matches(it) }
    val amal = if (joriy != null) runCatching { QrAmal(QrAmal.Tur.JORIY_NUSXA, java.net.URI(havola).resolve("/t/$joriy").toString()) }.getOrDefault(saytda) else saytda
    return QrNatija(xulosa, h?.get("turi").str(), h?.get("kompaniya").str(), h?.get("sana").str(), h?.get("tahrir").str(), imzolar, amal = amal)
}

/**
 * Public, sign-in free endpoints: [http] must be a client that adds no credentials. `/api/qr-holat` gives an anonymous scanner the same
 * verdict and signing timeline as the website; `/api/imzo-ochiq` is the older, poorer answer.
 */
class OchiqQrManba(private val http: OkHttpClient, private val base: HttpUrl) : QrHolatManba {
    override suspend fun holat(havola: String): QrNatija = withContext(Dispatchers.IO) {
        val yol = runCatching { java.net.URI(havola).path }.getOrNull().orEmpty()
        if (yol.startsWith("/t/")) {
            val url = base.newBuilder().encodedPath("/api/qr-holat").addQueryParameter("token", yol.removePrefix("/t/")).build()
            runCatching {
                http.newCall(Request.Builder().url(url).get().build()).execute().use { r ->
                    if (r.isSuccessful) qrHolatNatija(r.body?.string()?.let { Json.parseToJsonElement(it) as? JsonObject }, havola) else null
                }
            }.getOrNull()?.let { return@withContext it }
        }
        val url = when {
            yol.startsWith("/t/") -> base.newBuilder().encodedPath("/api/imzo-ochiq").addQueryParameter("token", yol.removePrefix("/t/")).build()
            yol.startsWith("/tekshir/") -> base.newBuilder().encodedPath("/api/imzo-kod").addQueryParameter("kod", yol.removePrefix("/tekshir/")).build()
            else -> return@withContext QrNatija(QrXulosa.ANIQLANMADI, amal = QrAmal(QrAmal.Tur.SAYTDA, havola))
        }
        runCatching {
            http.newCall(Request.Builder().url(url).get().build()).execute().use { r ->
                val body = r.body?.string()?.let { runCatching { Json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
                qrNatija(r.code, body, havola)
            }
        }.getOrElse { qrNatija(0, null, havola) }
    }
}
