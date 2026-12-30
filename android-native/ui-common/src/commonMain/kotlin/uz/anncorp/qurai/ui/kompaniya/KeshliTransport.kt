package uz.anncorp.qurai.ui.kompaniya

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.aosr.bugunToshkent
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.components.isoToDisplay
import kotlin.coroutines.cancellation.CancellationException

/*
 * Offline reading for the shared screens (dala, kabinet, asbob). Only server READS are kept; a write passes through untouched and fails with the
 * screen's own «online only» message. The rules are the ones of the existing encrypted read cache (72 h, per user, wiped on sign-out).
 */

/** Where the copies live. The answers hold prices and pay: an implementation MUST encrypt them, keep users apart and be wiped on sign-out. */
interface KXotira {
    /** (saved at, answer) or null. */
    suspend fun ol(kalit: String): Pair<Long, String>?
    suspend fun yoz(kalit: String, vaqt: Long, matn: String)
}

const val KESH_MUDDATI_MS = 72L * 3_600_000L
/** Longer answers are not kept (characters, about 1 MB). */
const val KESH_MAX_BELGI = 1_000_000

/** Files, credentials, sessions, the app lock, chats with a model and one-time answers are never kept. */
private val HECH_QACHON = setOf(
    "/api/hujjat-ol", "/api/hujjat-maydoni-ol", "/api/hujjat-paket", "/api/hujjat-yarat", "/api/sessiya", "/api/sessiyalar", "/api/qulf", "/api/profil",
    "/api/telegram", "/api/kirish-taklif", "/api/ai-savol", "/api/agent-ish", "/api/qr-holat", "/api/imzo",
)
private val OMBOR_OQISH = setOf("kontekst", "qoldiq", "royxat", "tarix", "kochirish_royxat")
/** The two read actions of `/api/logistika` the device gateway opens (bff.ts `yolRuxsat`). */
private val LOGISTIKA_OQISH = setOf("joylar_ol", "doska")

/** A request that only reads and may be answered from a stored copy: any GET outside [HECH_QACHON], and the read actions of three POST endpoints. */
fun oflaynOqish(path: String, method: String, body: JsonObject?): Boolean {
    val p = path.substringBefore('?')
    if (p in HECH_QACHON || p.startsWith("/api/mobil/")) return false
    if (method == "GET") return true
    if (method != "POST" || body == null) return false
    return when (p) {
        "/api/sb" -> body["soro"].str() != null || body["jadval"].str() != null
        "/api/ombor-buyruq" -> body["amal"].str() in OMBOR_OQISH
        "/api/logistika" -> body["amal"].str() in LOGISTIKA_OQISH
        else -> false
    }
}

/**
 * [KTransport] decorator: a good answer of a read is stored; when the network is down ([KRes.status] == 0) the last stored one answers instead and [onEski]
 * gets its time (the oldest copy shown since the last live answer). A live answer of a read reports `onEski(null)`. A refusal (401 / 403), an error and an
 * `ok:false` answer are passed on as they are: never stored, never replaced by a copy.
 *
 * [kalitOldi] = user + company, so one person's or company's copy can never answer for another. [oqish] narrows what is kept (Android: the
 * platform's own cache already covers a part).
 */
class KeshliTransport(
    private val asl: KTransport,
    private val xotira: KXotira,
    private val kalitOldi: String,
    private val hozir: () -> Long,
    private val onEski: (Long?) -> Unit,
    private val oqish: (String, String, JsonObject?) -> Boolean = ::oflaynOqish,
) : KTransport {
    private var engEski: Long? = null

    override suspend fun call(path: String, method: String, body: JsonObject?): KRes {
        val r = asl.call(path, method, body)
        if (!oqish(path, method, body)) return r
        val kalit = "$kalitOldi|$method $path ${body ?: ""}"
        if (r.status != 0) {
            engEski = null
            onEski(null)
            val matn = r.body?.takeIf { r.ok && yaxshi(it) }?.toString()
            if (matn != null && matn.length <= KESH_MAX_BELGI) xotirada { xotira.yoz(kalit, hozir(), matn) }
            return r
        }
        val (vaqt, matn) = xotirada { xotira.ol(kalit) } ?: return r
        if (hozir() - vaqt > KESH_MUDDATI_MS) return r
        val javob = runCatching { Json.parseToJsonElement(matn) }.getOrNull() ?: return r
        val eski = minOf(engEski ?: vaqt, vaqt)
        engEski = eski
        onEski(eski)
        return KRes(200, javob)
    }

    /** `{ok:false}` and `{natija:{ok:false}}` are refusals even with HTTP 200 (same rule as [out]). */
    private fun yaxshi(b: JsonElement): Boolean = b.obj()?.let { it["ok"].bool() != false && it["natija"].obj()?.get("ok").bool() != false } == true

    /** A broken store never breaks a screen: the read then behaves as if there were no copy. */
    private suspend fun <T> xotirada(blok: suspend () -> T): T? =
        try { blok() } catch (e: CancellationException) { throw e } catch (e: Exception) { null }
}

/** «30.12.2026 14:05», Tashkent time (UTC+5, no summer time). */
fun eskiVaqtMatni(ms: Long): String {
    val daqiqa = (ms + 5L * 3_600_000L).floorDiv(60_000L).mod(1_440L)
    return isoToDisplay(bugunToshkent(ms)) + " " + (daqiqa / 60).toString().padStart(2, '0') + ":" + (daqiqa % 60).toString().padStart(2, '0')
}

/** The single line over a screen that shows stored data; nothing while the data is live ([vaqt] == null). */
@Composable
fun KEskiQator(vaqt: Long?, t: (String) -> String, modifier: Modifier = Modifier) {
    if (vaqt != null) QNote(t("Internet yo‘q. Ko‘rsatilgan ma’lumot") + ": " + eskiVaqtMatni(vaqt), modifier, tone = QTone.Warn)
}
