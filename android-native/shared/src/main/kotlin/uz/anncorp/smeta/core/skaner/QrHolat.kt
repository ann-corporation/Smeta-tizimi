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
 * What a scanned QURAI QR says about the document. The screen depends only on [QrHolatManba]; today it is implemented over the
 * PUBLIC verification endpoints (the same ones the printed QR opens on the website).
 *
 * ADAPTER POINT: the gateway read «qr holati» (branch claude/wt17-hujjat-ishonch, docs/HUJJAT_ISHONCH.md) answers for the person
 * who scanned (verdict, state, linked documents, next action). When it lands, add a second [QrHolatManba] that maps its answer to
 * [QrNatija] and bind it in the app; nothing else changes.
 */

enum class QrXulosa { HAQIQIY, IMZOSIZ, ESKIRGAN, OZGARGAN, BEKOR, NOTOGRI, TOPILMADI, ANIQLANMADI }

data class QrImzo(val kim: String, val rol: String, val kompaniya: String, val vaqt: String, val holat: QrXulosa)

data class QrBogliq(val nom: String, val havola: String)

/** The one primary action for this person. [havola] is always our own server. */
data class QrAmal(val tur: Tur, val havola: String) {
    enum class Tur { JORIY_NUSXA, SAYTDA, QAYTA }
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

/** Pure mapping of `/api/imzo-ochiq` and `/api/imzo-kod` answers. */
fun qrNatija(status: Int, body: JsonObject?, havola: String): QrNatija {
    val qayta = QrAmal(QrAmal.Tur.QAYTA, havola)
    val saytda = QrAmal(QrAmal.Tur.SAYTDA, havola)
    if (status == 404) return QrNatija(QrXulosa.TOPILMADI, amal = saytda)
    if (status !in 200..299 || body == null || (body["ok"] as? JsonPrimitive)?.booleanOrNull != true) return QrNatija(QrXulosa.ANIQLANMADI, amal = qayta)
    val nashr = body["nashr"].obj()
    val h = nashr ?: body["hujjat"].obj()
    val imzolar = body["imzolar"].arr()?.mapNotNull { it.obj() }.orEmpty().map { i ->
        QrImzo(i["imzolovchi"].str().orEmpty(), i["rol"].str().orEmpty(), i["imzolovchi_kompaniya"].str().orEmpty(), i["vaqt"].str().orEmpty(), imzoXulosa(i["holat"].str()))
    }
    val eski = nashr != null && (nashr["joriy"] as? JsonPrimitive)?.booleanOrNull != true
    val topilgan = imzolar.map { it.holat } + listOfNotNull(QrXulosa.ESKIRGAN.takeIf { eski })
    val xulosa = OGIRLIK.firstOrNull { it in topilgan } ?: if (imzolar.isEmpty()) QrXulosa.IMZOSIZ else QrXulosa.HAQIQIY
    val joriy = nashr?.get("joriy_token").str()?.takeIf { eski && Regex("[A-Za-z0-9_\\-]{6,200}").matches(it) }
    val amal = if (joriy != null) runCatching { QrAmal(QrAmal.Tur.JORIY_NUSXA, java.net.URI(havola).resolve("/t/$joriy").toString()) }.getOrDefault(saytda) else saytda
    return QrNatija(xulosa, h?.get("turi").str(), h?.get("kompaniya").str(), h?.get("sana").str(), h?.get("tahrir").str(), imzolar, amal = amal)
}

/** Public, sign-in free endpoints: [http] must be a client that adds no credentials. */
class OchiqQrManba(private val http: OkHttpClient, private val base: HttpUrl) : QrHolatManba {
    override suspend fun holat(havola: String): QrNatija = withContext(Dispatchers.IO) {
        val yol = runCatching { java.net.URI(havola).path }.getOrNull().orEmpty()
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
