package uz.anncorp.smeta.feature.haydovchi

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.db.OutboxState
import java.time.OffsetDateTime
import java.time.ZoneId
import java.util.UUID

/*
 * Driver workplace (haydovchi) wire contract. Same server calls as the web page `frontend/src/admin/yuk-tashish/HaydovchiSahifa.tsx`
 * (client `frontend/src/api/t2-yuk-tashish.ts`): POST /api/yuk-tashish { amal, data, operation_id }; the amal list is the server white-list
 * (`_shared/yuk-tashish.ts` AMALLAR), already open on the mobile gateway. Reads: `profil`, `reys`. Writes used here: `qadam` (keldi / yuklandi /
 * yolda) and `bekor`. The web has NO odometer or fuel entry on the driver page, so none is invented here. `yetkazdi` needs a delivery photo
 * (POST /api/yuk-dalil, not on the mobile gateway) and a signature: it stays a web step. Pure (no Android): unit-tested.
 */

const val YT_PATH = "/api/yuk-tashish"

/** Outbox kind of every queued driver write. The row id IS the server operation_id; the payload is the whole request body. */
const val KIND_YT = "yt_yoz"

fun isYukKind(kind: String) = kind == KIND_YT

/** Server step order (20261216400000 t2_yb_p1_qadam_v1; web `lib/yuk-tashish/qadam.ts`). */
val YT_QADAMLAR = listOf("bron", "keldi", "yuklandi", "yolda", "yetkazdi")

/** The next step after [joriy] (one button), null after the last or for an unknown value. Same as web `keyingiQadam`. */
fun keyingiQadam(joriy: String): String? {
    val i = YT_QADAMLAR.indexOf(joriy)
    return if (i < 0 || i >= YT_QADAMLAR.size - 1) null else YT_QADAMLAR[i + 1]
}

/** Steps the phone sends itself. `yetkazdi` needs photo + receiver + signature (web), so the app hands it to the site. */
fun qadamTelefondaMumkin(qadam: String?): Boolean = qadam == "keldi" || qadam == "yuklandi" || qadam == "yolda"

/** Cancel reasons: same list and wording as the web (`YT_BEKOR_SABAB`; the key is the Uzbek text the server stores). */
val YT_BEKOR_SABAB = listOf("Mashina buzildi", "Yuk egasi bilan kelisha olmadik", "Manzil noto‘g‘ri", "Shaxsiy sabab", "Boshqa")

private val TOSHKENT: ZoneId = ZoneId.of("Asia/Tashkent")

/**
 * Deterministic operation id: one step of one trip is ONE write for ever. Pressing twice, restarting the app or retrying all produce the same id,
 * so the outbox ignores the duplicate and the server recognises a replay. It is a valid UUID (version 3, RFC variant) as `operationIdYaroqli` demands.
 */
fun qadamOperationId(bronId: Long, qadam: String): String = UUID.nameUUIDFromBytes("yt:qadam:$bronId:$qadam".toByteArray()).toString()
fun bekorOperationId(bronId: Long): String = UUID.nameUUIDFromBytes("yt:bekor:$bronId".toByteArray()).toString()

fun profilBody(): JsonObject = buildJsonObject { put("amal", "profil") }
fun reysBody(): JsonObject = buildJsonObject { put("amal", "reys") }

fun qadamBody(bronId: Long, qadam: String): JsonObject = buildJsonObject {
    put("amal", "qadam")
    put("data", buildJsonObject { put("bron_id", bronId); put("qadam", qadam) })
    put("operation_id", qadamOperationId(bronId, qadam))
}

fun bekorBody(bronId: Long, sabab: String): JsonObject = buildJsonObject {
    put("amal", "bekor")
    put("data", buildJsonObject { put("bron_id", bronId); put("sabab", sabab) })
    put("operation_id", bekorOperationId(bronId))
}

/** `{ok:true, natija:{ok:true, ...}}` -> inner object; `ok:false` at either level -> null. */
private fun natija(body: JsonElement?): JsonObject? {
    val o = body.obj() ?: return null
    if ((o["ok"] as? JsonPrimitive)?.booleanOrNull == false) return null
    val inner = o["natija"].obj() ?: return null
    if ((inner["ok"] as? JsonPrimitive)?.booleanOrNull == false) return null
    return inner
}

/** Server code of a rejection (`{ok:true, natija:{ok:false, code}}` or `{ok:false, code}`), null when the answer is not a rejection. */
fun yukRadKodi(body: JsonElement?): String? {
    val o = body.obj() ?: return null
    val top = (o["ok"] as? JsonPrimitive)?.booleanOrNull
    val inner = o["natija"].obj()
    val innerOk = (inner?.get("ok") as? JsonPrimitive)?.booleanOrNull
    return when {
        innerOk == false -> inner?.get("code").str() ?: "XATO"
        top == false -> o["code"].str() ?: "XATO"
        else -> null
    }
}

/**
 * The gateway answers 200 even for a business rejection (`natija.ok=false`). The outbox judges by HTTP status, so a rejection is turned into a 422
 * carrying the server code: it becomes a visible FAILED entry instead of a silent «sent». Network / auth / 5xx pass through untouched.
 */
fun yukNatijasi(r: ApiResult): ApiResult {
    if (!r.ok) return r
    val kod = yukRadKodi(r.body) ?: return if (natija(r.body) == null) r.copy(status = 422, code = "BAD_SHAPE") else r
    return r.copy(status = 422, code = kod)
}

data class YtProfil(val id: Long, val ism: String, val tur: String, val reytingOrtacha: Double?)

/** null = the answer is not the expected shape (never read `.rows` of an unchecked response); profil null inside = no driver profile yet. */
data class YtProfilJavob(val profil: YtProfil?)

fun parseProfil(body: JsonElement?): YtProfilJavob? {
    val n = natija(body) ?: return null
    if (!n.containsKey("tashuvchi")) return null
    val t = n["tashuvchi"]
    if (t == null || t is JsonNull) return YtProfilJavob(null)
    val o = t.obj() ?: return null
    return YtProfilJavob(YtProfil(o["id"].num()?.toLong() ?: return null, o["ism"].str().orEmpty(), o["tur"].str() ?: "yakka", o["reyting_ortacha"].num()))
}

data class YtReys(
    val id: Long, val yukId: Long, val holat: String, val qadam: String, val narx: Double?, val yuk: String, val aNom: String?, val bNom: String?,
    val yetkazildiVaqt: String?, val mening: Boolean,
) {
    /** Active trip of this driver: booked or on the road, and it is his own. */
    val faol: Boolean get() = mening && (holat == "bron" || holat == "yolda")
}

/** `bronlar` must be an array; anything else -> null. Rows without an id are skipped. Price stays null when unknown (never 0). */
fun parseReys(body: JsonElement?): List<YtReys>? {
    val n = natija(body) ?: return null
    val list = n["bronlar"].arr() ?: return null
    return list.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        YtReys(
            o["id"].num()?.toLong() ?: return@mapNotNull null, o["yuk_id"].num()?.toLong() ?: 0L, o["holat"].str().orEmpty(), o["qadam"].str() ?: "bron",
            o["narx_qqs_siz"].num(), o["yuk"].str().orEmpty(), o["a_nom"].str(), o["b_nom"].str(), o["yetkazildi_vaqt"].str(),
            (o["mening"] as? JsonPrimitive)?.booleanOrNull == true,
        )
    }
}

/** Calendar date (yyyy-MM-dd) of a server timestamp in Asia/Tashkent; null when absent or unreadable. */
fun toshkentSana(iso: String?): String? = iso?.let { runCatching { OffsetDateTime.parse(it).atZoneSameInstant(TOSHKENT).toLocalDate().toString() }.getOrNull() }

/** What the screen lists for one day: active trips first, then those delivered / closed on [bugun] (Tashkent date). Others' trips are never shown. */
fun bugungiReyslar(reyslar: List<YtReys>, bugun: String): List<YtReys> {
    val faol = reyslar.filter { it.faol }
    val tugagan = reyslar.filter { it.mening && !it.faol && (it.holat == "yetkazildi" || it.holat == "yopildi") && toshkentSana(it.yetkazildiVaqt) == bugun }
    return faol + tugagan
}

/** One queued driver write as the screen sees it (from an outbox row of kind [KIND_YT]). */
data class YtNavbat(val id: String, val amal: String, val bronId: Long, val qadam: String?, val holat: String, val xato: String?)

/** Outbox row -> [YtNavbat]; null for foreign or unreadable rows. [holat] is an [OutboxState] value. */
fun navbatdan(id: String, kind: String, payloadJson: String, holat: String, lastError: String?): YtNavbat? {
    if (!isYukKind(kind)) return null
    val o = runCatching { kotlinx.serialization.json.Json.parseToJsonElement(payloadJson).obj() }.getOrNull() ?: return null
    val d = o["data"].obj() ?: return null
    return YtNavbat(id, o["amal"].str().orEmpty(), d["bron_id"].num()?.toLong() ?: return null, d["qadam"].str(), holat, lastError)
}

/** Undelivered = still to be sent (queued or paused for login). A rejected write is NOT pending: it needs the driver's decision. */
fun YtNavbat.yuborilmagan(): Boolean = holat == OutboxState.PENDING || holat == OutboxState.PAUSED
fun YtNavbat.radEtilgan(): Boolean = holat == OutboxState.FAILED

/**
 * The step to show for a trip: the server's step, or a later one the phone already holds in its queue. Local steps count only while
 * they are waiting (a rejected one is not applied); the latest by server order wins.
 */
fun korinadiganQadam(reys: YtReys, navbat: List<YtNavbat>): String {
    val kutilayotgan = navbat.filter { it.bronId == reys.id && it.amal == "qadam" && it.yuborilmagan() }.mapNotNull { it.qadam }
    val eng = (kutilayotgan + reys.qadam).maxByOrNull { YT_QADAMLAR.indexOf(it) } ?: reys.qadam
    return if (YT_QADAMLAR.indexOf(eng) >= YT_QADAMLAR.indexOf(reys.qadam)) eng else reys.qadam
}

/** True when a cancel for this trip is waiting to be sent: the trip is shown as «cancelling» and offers no more steps. */
fun bekorKutilmoqda(reys: YtReys, navbat: List<YtNavbat>): Boolean = navbat.any { it.bronId == reys.id && it.amal == "bekor" && it.yuborilmagan() }

/** Why a press on the next-step button is not allowed (null = allowed). Mirrors the server order check so the phone never queues a step the server would refuse. */
sealed interface QadamRad {
    data object TartibYoq : QadamRad
    /** Delivery needs a photo and a signature: opens on the site. */
    data object SaytdaYakunlash : QadamRad
    data object Kutilmoqda : QadamRad
}

fun qadamTekshir(reys: YtReys, navbat: List<YtNavbat>): Pair<String?, QadamRad?> {
    if (!reys.faol || bekorKutilmoqda(reys, navbat)) return null to QadamRad.TartibYoq
    val joriy = korinadiganQadam(reys, navbat)
    val keyingi = keyingiQadam(joriy) ?: return null to QadamRad.TartibYoq
    if (!qadamTelefondaMumkin(keyingi)) return keyingi to QadamRad.SaytdaYakunlash
    if (navbat.any { it.bronId == reys.id && it.amal == "qadam" && it.qadam == keyingi && it.yuborilmagan() }) return keyingi to QadamRad.Kutilmoqda
    return keyingi to null
}

/** Cancel is allowed only before loading (server: bron / keldi), same as the web. */
fun bekorMumkin(reys: YtReys, navbat: List<YtNavbat>): Boolean {
    val q = korinadiganQadam(reys, navbat)
    return reys.faol && (q == "bron" || q == "keldi") && !bekorKutilmoqda(reys, navbat) && reys.qadam in setOf("bron", "keldi")
}

fun bekorTekshir(sabab: String?): Boolean = sabab != null && sabab in YT_BEKOR_SABAB

/** Server code -> the Uzbek key of a message the site already translates (`YT_XATO`, i18n in `site-i18n`). Unknown code -> generic. */
val YT_XATO: Map<String, String> = mapOf(
    "NETWORK" to "Tarmoq xatosi. Qayta urining.", "AUTH_REQUIRED" to "Tizimga qayta kiring.", "PERMISSION_DENIED" to "Ruxsat yo‘q.",
    "SERVER_YANGILANMAGAN" to "Server hali yangilanmagan.", "HOLAT" to "Yuk endi band yoki holati o‘zgargan.", "QADAM_TARTIB" to "Qadam tartibi buzildi.",
    "DALIL_KERAK" to "Avval foto qo‘shing.", "BRON_TOPILMADI" to "Reys topilmadi.", "REYS_FAOL_EMAS" to "Reys faol emas.",
)

fun ytXatoKaliti(kod: String?): String = YT_XATO[kod] ?: "Xatolik yuz berdi. Qayta urining."
