package uz.anncorp.smeta.feature.haydovchi

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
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
 * yolda / yetkazdi), `dalil` and `bekor`. The web has NO odometer or fuel entry on the driver page, so none is invented here.
 * Photos: the file goes to POST /api/mobil/yuk-dalil (multipart `fayl` + `operation_id`, same server code as the site's /api/yuk-dalil; the R2 key
 * comes back under the driver's own prefix `yb/u<actor>/`), then the `dalil` write links it to the trip. `yetkazdi` is sent from the phone with the
 * receiver's name, after a delivery photo, optionally with a signature image (same rule as the web: photo + receiver name required, signature
 * optional). Uploads need the network (no file is queued); the step writes go through the outbox. Pure (no Android): unit-tested.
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

/** Steps sent by the single big button. `yetkazdi` needs a photo and the receiver's name, so it has its own form ([yetkazishTekshir]). */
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

data class YtProfil(val id: Long, val ism: String, val tur: String, val reytingOrtacha: Double?, val telefon: String? = null, val reytingSoni: Int = 0)

data class YtMashina(val id: Long, val raqam: String, val turi: String, val tonna: Double?)

/** null = the answer is not the expected shape (never read `.rows` of an unchecked response); profil null inside = no driver profile yet. */
data class YtProfilJavob(val profil: YtProfil?, val mashinalar: List<YtMashina> = emptyList())

fun parseProfil(body: JsonElement?): YtProfilJavob? {
    val n = natija(body) ?: return null
    if (!n.containsKey("tashuvchi")) return null
    val t = n["tashuvchi"]
    if (t == null || t is JsonNull) return YtProfilJavob(null)
    val o = t.obj() ?: return null
    val mashinalar = n["mashinalar"].arr().orEmpty().mapNotNull { e ->
        val m = e.obj() ?: return@mapNotNull null
        YtMashina(m["id"].num()?.toLong() ?: return@mapNotNull null, m["davlat_raqami"].str().orEmpty(), m["turi"].str().orEmpty(), m["yuk_t"].num())
    }
    return YtProfilJavob(
        YtProfil(o["id"].num()?.toLong() ?: return null, o["ism"].str().orEmpty(), o["tur"].str() ?: "yakka", o["reyting_ortacha"].num(), o["telefon"].str(), o["reyting_soni"].num()?.toInt() ?: 0),
        mashinalar,
    )
}

data class YtReys(
    val id: Long, val yukId: Long, val holat: String, val qadam: String, val narx: Double?, val yuk: String, val aNom: String?, val bNom: String?,
    val yetkazildiVaqt: String?, val mening: Boolean,
    /** Loading / unloading points: only for the navigator, never shown. */
    val a: uz.anncorp.smeta.feature.logistika.Nuqta? = null, val b: uz.anncorp.smeta.feature.logistika.Nuqta? = null,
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
            uz.anncorp.smeta.feature.logistika.nuqta(o["a_lat"].num(), o["a_lng"].num()), uz.anncorp.smeta.feature.logistika.nuqta(o["b_lat"].num(), o["b_lng"].num()),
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
data class YtNavbat(
    val id: String, val amal: String, val bronId: Long, val qadam: String?, val holat: String, val xato: String?,
    /** `bekat_belgi` writes: which stop and what was pressed. */
    val bekatId: Long? = null, val belgi: String? = null,
)

/** Outbox row -> [YtNavbat]; null for foreign or unreadable rows. [holat] is an [OutboxState] value. */
fun navbatdan(id: String, kind: String, payloadJson: String, holat: String, lastError: String?): YtNavbat? {
    if (!isYukKind(kind)) return null
    val o = runCatching { kotlinx.serialization.json.Json.parseToJsonElement(payloadJson).obj() }.getOrNull() ?: return null
    val d = o["data"].obj() ?: return null
    return YtNavbat(id, o["amal"].str().orEmpty(), d["bron_id"].num()?.toLong() ?: return null, d["qadam"].str(), holat, lastError, d["bekat_id"].num()?.toLong(), d["belgi"].str())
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
    /** Delivery is not a one-press step: it needs a photo and the receiver's name (the delivery form on the phone, or the site). */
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

// ---- Proof photos and delivery (POST /api/mobil/yuk-dalil, then `dalil` / `qadam yetkazdi` through /api/yuk-tashish) ----

const val YT_DALIL_PATH = "/api/mobil/yuk-dalil"

/** Server file cap of /api/yuk-dalil (2 MiB). The phone re-encodes below it; a bigger file is never sent. */
const val YT_DALIL_MAX_BYTES = 2 * 1024 * 1024

/** Receiver name limit of the server (t2_yb_p2_qadam_v1 reads `qabul_nom` up to 200 characters). */
const val YT_QABUL_NOM_MAX = 200

val YT_DALIL_MIME = setOf("image/jpeg", "image/png", "image/webp")

/** Proof kind: loading photo (needed before `yuklandi` / `yolda`) or delivery photo (needed before `yetkazdi`). */
val YT_DALIL_TURLAR = listOf("yuklash", "yetkazish")

/** A file the server stored: its R2 key (always under the driver's own prefix) and the SHA-256 the server computed. */
data class YtFayl(val r2Kalit: String, val sha256: String)

private val SHA256_HEX = Regex("^[0-9a-f]{64}$")

/**
 * Upload answer `{ok:true, r2_kalit, sha256}` -> [YtFayl]; anything else (rejection, missing key, a key outside `yb/u<n>/`, `..`, bad hash) -> null.
 * The gateway re-checks the prefix against the session actor; this only refuses to forward a malformed answer.
 */
fun parseYukDalil(body: JsonElement?): YtFayl? {
    val o = body.obj() ?: return null
    if ((o["ok"] as? JsonPrimitive)?.booleanOrNull != true) return null
    val k = o["r2_kalit"].str() ?: return null
    val sha = o["sha256"].str()?.lowercase() ?: return null
    if (!Regex("^yb/u\\d+/").containsMatchIn(k) || k.contains("..") || k.length > 300 || !SHA256_HEX.matches(sha)) return null
    return YtFayl(k, sha)
}

/** Upload rejection code (`{ok:false, code}` or plain HTTP), for the message shown to the driver. */
fun yukDalilRadKodi(r: ApiResult): String = when {
    r.networkError -> "NETWORK"
    r.status == 413 -> "FAYL_KATTA"
    else -> r.body.obj()?.get("code").str() ?: r.code ?: "XATO"
}

/** One capture = one upload id (fresh per photo); a retry of the SAME capture reuses it, so the server stores one file. */
fun faylOperationId(): String = UUID.randomUUID().toString()

/** Linking a stored file to a trip is one write per (trip, kind, file): replaying it never adds a second proof. */
fun dalilOperationId(bronId: Long, tur: String, r2Kalit: String): String = UUID.nameUUIDFromBytes("yt:dalil:$bronId:$tur:$r2Kalit".toByteArray()).toString()

fun dalilBody(bronId: Long, tur: String, fayl: YtFayl): JsonObject = buildJsonObject {
    put("amal", "dalil")
    put("data", buildJsonObject { put("bron_id", bronId); put("tur", tur); put("r2_kalit", fayl.r2Kalit); put("sha256", fayl.sha256) })
    put("operation_id", dalilOperationId(bronId, tur, fayl.r2Kalit))
}

/** `yetkazdi` with the receiver (and the signature key when drawn). Same deterministic id as every other step of this trip. */
fun yetkazdiBody(bronId: Long, qabulNom: String, imzoKalit: String?): JsonObject = buildJsonObject {
    put("amal", "qadam")
    put("data", buildJsonObject {
        put("bron_id", bronId); put("qadam", "yetkazdi"); put("qabul_nom", qabulNom.trim().take(YT_QABUL_NOM_MAX))
        if (imzoKalit != null) put("imzo_r2_kalit", imzoKalit)
    })
    put("operation_id", qadamOperationId(bronId, "yetkazdi"))
}

/** Multipart body of one proof file: fields `fayl` (the image, with its MIME) and `operation_id`. Refuses an unsupported MIME or an over-cap file. */
fun yukDalilMultipart(bytes: ByteArray, mime: String, operationId: String): okhttp3.MultipartBody? {
    if (mime !in YT_DALIL_MIME || bytes.isEmpty() || bytes.size > YT_DALIL_MAX_BYTES) return null
    val ext = when (mime) { "image/png" -> "png"; "image/webp" -> "webp"; else -> "jpg" }
    return okhttp3.MultipartBody.Builder().setType(okhttp3.MultipartBody.FORM)
        .addFormDataPart("fayl", "dalil.$ext", bytes.toRequestBody(mime.toMediaType()))
        .addFormDataPart("operation_id", operationId)
        .build()
}

/** Why the delivery form cannot be sent yet (null = it can). */
sealed interface YetkazishRad {
    /** The trip is not on the road (or a cancel / an earlier step is still waiting). */
    data object TartibYoq : YetkazishRad
    data object FotoKerak : YetkazishRad
    data object QabulNomKerak : YetkazishRad
    /** `yetkazdi` for this trip is already in the outbox. */
    data object Kutilmoqda : YetkazishRad
}

/** Delivery is possible only right after `yolda` (server order), with a stored delivery photo and the receiver's name (signature optional, like the web). */
fun yetkazishTekshir(reys: YtReys, navbat: List<YtNavbat>, fotoBor: Boolean, qabulNom: String): YetkazishRad? {
    if (!reys.faol || bekorKutilmoqda(reys, navbat)) return YetkazishRad.TartibYoq
    if (navbat.any { it.bronId == reys.id && it.amal == "qadam" && it.qadam == "yetkazdi" && it.yuborilmagan() }) return YetkazishRad.Kutilmoqda
    if (keyingiQadam(korinadiganQadam(reys, navbat)) != "yetkazdi") return YetkazishRad.TartibYoq
    if (!fotoBor) return YetkazishRad.FotoKerak
    if (qabulNom.trim().isEmpty()) return YetkazishRad.QabulNomKerak
    return null
}

/** A loading photo is offered while the next step is `yuklandi` or `yolda` (the server refuses both without one). */
fun yuklashFotoKerak(reys: YtReys, navbat: List<YtNavbat>): Boolean =
    reys.faol && !bekorKutilmoqda(reys, navbat) && keyingiQadam(korinadiganQadam(reys, navbat)) in setOf("yuklandi", "yolda")

/** Server code -> the Uzbek key of a message the site already translates (`YT_XATO`, i18n in `site-i18n`). Unknown code -> generic. */
val YT_XATO: Map<String, String> = mapOf(
    "NETWORK" to "Tarmoq xatosi. Qayta urining.", "AUTH_REQUIRED" to "Tizimga qayta kiring.", "PERMISSION_DENIED" to "Ruxsat yo‘q.",
    "SERVER_YANGILANMAGAN" to "Server hali yangilanmagan.", "HOLAT" to "Yuk endi band yoki holati o‘zgargan.", "QADAM_TARTIB" to "Qadam tartibi buzildi.",
    "DALIL_KERAK" to "Avval foto qo‘shing.", "BRON_TOPILMADI" to "Reys topilmadi.", "REYS_FAOL_EMAS" to "Reys faol emas.",
    "QABUL_NOM_KERAK" to "Qabul qiluvchi nomini kiriting.", "KOD_NOTOGRI" to "Kod noto‘g‘ri.",
)

fun ytXatoKaliti(kod: String?): String = YT_XATO[kod] ?: "Xatolik yuz berdi. Qayta urining."

/*
 * Trip result (server `yakun`, t2_yb_p4_yakun_v1): step times and the photos the server already holds, so a photo is not asked twice.
 * A server without this function answers with an error: the card then simply shows nothing extra.
 */
fun yakunBody(bronId: Long): JsonObject = buildJsonObject { put("amal", "yakun"); put("data", buildJsonObject { put("bron_id", bronId) }) }

/** [vaqtlar] step -> server time (only known ones); [fotoSoni] photo kind -> count on the server. */
data class YtYakun(val vaqtlar: Map<String, String>, val fotoSoni: Map<String, Int>)

val YT_VAQT_QADAMLARI = listOf("qabul", "keldi", "yuklandi", "yetkazildi")

/** null = not available or not the expected shape. */
fun parseYakun(body: JsonElement?): YtYakun? {
    val n = natija(body) ?: return null
    val v = n["vaqtlar"].obj() ?: return null
    val d = n["dalillar"].arr() ?: return null
    return YtYakun(
        YT_VAQT_QADAMLARI.mapNotNull { k -> v[k].str()?.let { k to it } }.toMap(),
        d.mapNotNull { it.obj()?.get("tur").str() }.groupingBy { it }.eachCount(),
    )
}

/** «21.12 14:05» in Tashkent time; null when the time is not readable. */
fun yakunVaqti(s: String): String? = runCatching {
    OffsetDateTime.parse(s.replace(' ', 'T')).atZoneSameInstant(ZoneId.of("Asia/Tashkent")).format(java.time.format.DateTimeFormatter.ofPattern("dd.MM HH:mm"))
}.getOrNull()
