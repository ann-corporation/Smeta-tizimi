package uz.anncorp.smeta.core.skaner

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str

/*
 * `/api/qr-holat` (docs/HUJJAT_ISHONCH.md §3): the server decides the verdict for the person who scanned and sends its texts.
 * Nothing here upgrades a verdict: an unknown code is ANIQLANMADI.
 */

private val XULOSA = mapOf(
    "amalda" to QrXulosa.HAQIQIY, "qoralama" to QrXulosa.IMZOSIZ, "bekor" to QrXulosa.BEKOR, "yangi_tahrir" to QrXulosa.ESKIRGAN,
    "ozgargan" to QrXulosa.OZGARGAN, "kuzatilmaydi" to QrXulosa.ANIQLANMADI, "imzo_yaroqsiz" to QrXulosa.NOTOGRI, "topilmadi" to QrXulosa.TOPILMADI,
)
private val BOGLIQ = mapOf("f2" to "Forma-2", "forma3" to "Forma-3", "tolov" to "To‘lov", "shartnoma_ds" to "Qo‘shimcha kelishuv")

private fun String?.bor(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

/** Own-site path only ("/admin/...", "/t/..."): the answer can never send the phone to another host. */
private fun ozHavola(yol: String?, havola: String): String? = yol?.takeIf { it.startsWith("/") && !it.startsWith("//") && '\\' !in it }
    ?.let { runCatching { java.net.URI(havola).resolve(it).toString() }.getOrNull() }

/** Pure mapping of one verdict object; null when its shape is incomplete (for example only `{ok:true}`). */
fun qrHolatNatija(body: JsonObject?, havola: String): QrNatija? {
    if (body == null || (body["ok"] as? JsonPrimitive)?.booleanOrNull != true) return null
    val kod = body["xulosa"].str().bor() ?: return null
    val sarlavha = body["sarlavha"].str().bor() ?: return null
    val h = body["hujjat"].obj() ?: return null
    val saytda = QrAmal(QrAmal.Tur.SAYTDA, havola)
    // The server lists the next actions in order; the first is the one waiting for this person.
    val amal = body["amallar"].arr()?.firstNotNullOfOrNull { e ->
        val a = e.obj() ?: return@firstNotNullOfOrNull null
        val url = ozHavola(a["havola"].str(), havola) ?: return@firstNotNullOfOrNull null
        if (a["kalit"].str() == "joriy_nusxa") QrAmal(QrAmal.Tur.JORIY_NUSXA, url) else a["nom"].str().bor()?.let { QrAmal(QrAmal.Tur.SERVER, url, it, a["izoh"].str().bor()) }
    } ?: saytda
    val turi = h["turi_nom"].str().bor()
    return QrNatija(
        xulosa = XULOSA[kod] ?: QrXulosa.ANIQLANMADI, turi = turi, kompaniya = h["kompaniya"].str().bor(), sana = (h["sana"].str() ?: h["chiqarilgan"].str()).bor(),
        tahrir = h["raqam"].str().bor()?.let { "№ $it" },
        imzolar = qrImzolar(body),
        bogliq = body["tomon"].obj()?.get("bogliq").arr().orEmpty().mapNotNull { e ->
            val b = e.obj() ?: return@mapNotNull null
            val tur = BOGLIQ[b["tur"].str()] ?: return@mapNotNull null
            QrBogliq(listOfNotNull(tur, b["raqam"].str().bor()?.let { "№ $it" }, b["sana"].str().bor()?.take(10)).joinToString(" "), havola)
        },
        amal = amal, sarlavha = sarlavha,
        izoh = body["izoh"].str().bor(), korishIzoh = body["korish_izoh"].str().bor(),
        ozgargan = body["dalil"].obj()?.get("ozgargan").arr().orEmpty().mapNotNull { it.obj()?.get("nom").str().bor() },
        yoli = qrYoli(body["imzo_yoli"].obj()), davr = h["oy"].str().bor(),
    )
}

/**
 * Viewer-aware verdict through the device gateway. The public check ([ochiq]) is used only when the gateway cannot serve this read
 * at all (not signed in, older server, short codes). A server that answered «could not read» is never replaced by a weaker check.
 */
class ShlyuzQrManba(private val api: BffApi, private val ochiq: QrHolatManba) : QrHolatManba {
    override suspend fun holat(havola: String): QrNatija {
        val token = runCatching { java.net.URI(havola).path }.getOrNull().orEmpty().removePrefix("/t/").takeIf { Regex("[A-Za-z0-9_\\-]{6,200}").matches(it) }
            ?: return ochiq.holat(havola)
        val r = try { api.bff("/api/qr-holat?token=$token") } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (_: Exception) { ApiResult(0, null) }
        val qayta = QrNatija(QrXulosa.ANIQLANMADI, amal = QrAmal(QrAmal.Tur.QAYTA, havola))
        val kod = r.code ?: r.body.obj()?.get("code").str()
        return when {
            r.ok -> qrHolatNatija(r.body.obj(), havola) ?: qayta
            r.status == 404 && kod == "TOPILMADI" -> QrNatija(QrXulosa.TOPILMADI, amal = QrAmal(QrAmal.Tur.SAYTDA, havola))
            r.status in setOf(400, 401, 403, 404) || kod == "SERVER_YANGILANMAGAN" -> ochiq.holat(havola)
            else -> qayta
        }
    }
}
