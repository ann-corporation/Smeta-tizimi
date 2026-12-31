package uz.anncorp.smeta.feature.logistika

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.Locale
import java.util.UUID
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/*
 * Logistics, platform-neutral part (docs/LOGISTIKA.md): navigator links, trip stops, the logist board, places and the customer order.
 * Same server calls as the site. Coordinates are used but NEVER shown to the user or typed by him. Unknown stays null (never 0).
 * The logist/place-book endpoint (/api/logistika) may be closed for devices or not migrated yet: callers then get an honest reason.
 */

const val LG_PATH = "/api/logistika"
private const val YT = "/api/yuk-tashish"

// ---------- points and navigator ----------

data class Nuqta(val lat: Double, val lng: Double)

/** A usable point or null (missing, out of range, or the 0;0 placeholder). */
fun nuqta(lat: Double?, lng: Double?): Nuqta? =
    if (lat == null || lng == null || !(lat in -90.0..90.0) || !(lng in -180.0..180.0) || (lat == 0.0 && lng == 0.0)) null else Nuqta(lat, lng)

private fun s(v: Double) = String.format(Locale.US, "%.6f", v)

/** One way to open a route: [paket] = the app that must take it (null = whoever can). */
data class Havola(val uri: String, val paket: String?)

/**
 * The attempts, best first: Yandex Navigator (no key, all stops), the Yandex Maps app (all stops), any maps app (`geo:`, the next stop only),
 * then the Yandex Maps page in a browser (all stops).
 * [nuqtalar] = stops in order, the last one is the final destination. Empty list in -> empty out (the button is hidden).
 */
fun navigatorHavolalar(nuqtalar: List<Nuqta>): List<Havola> {
    val oxiri = nuqtalar.lastOrNull() ?: return emptyList()
    val via = nuqtalar.dropLast(1)
    val navi = "yandexnavi://build_route_on_map?lat_to=${s(oxiri.lat)}&lon_to=${s(oxiri.lng)}" +
        via.mapIndexed { i, p -> "&lat_via_$i=${s(p.lat)}&lon_via_$i=${s(p.lng)}" }.joinToString("")
    val xarita = "https://yandex.com/maps/?rtext=" + nuqtalar.joinToString("") { "~${s(it.lat)},${s(it.lng)}" } + "&rtt=auto"
    val birinchi = nuqtalar.first()
    return listOf(
        Havola(navi, "ru.yandex.yandexnavi"), Havola(xarita, "ru.yandex.yandexmaps"),
        Havola("geo:${s(birinchi.lat)},${s(birinchi.lng)}?q=${s(birinchi.lat)},${s(birinchi.lng)}", null), Havola(xarita, null),
    )
}

/** `geo:` with the place name as the pin label (Android intents guide); without a name, the plain point. */
private fun geo(p: Nuqta, nom: String?): String {
    val joy = "${s(p.lat)},${s(p.lng)}"
    val belgi = nom?.replace(Regex("[()]"), " ")?.trim().orEmpty()
    return if (belgi.isEmpty()) "geo:$joy?q=$joy" else "geo:0,0?q=$joy(" + java.net.URLEncoder.encode(belgi, "UTF-8").replace("+", "%20") + ")"
}

/**
 * [navigatorHavolalar] plus Google Maps (all stops, up to 3 on the way) and 2GIS (one point only), tried after the Yandex apps and before `geo:`,
 * which knows only the next stop. An app that would silently drop a stop is left out. [nom] = pin label for `geo:`.
 */
fun navigatorYollari(nuqtalar: List<Nuqta>, nom: String? = null): List<Havola> {
    val asosiy = navigatorHavolalar(nuqtalar)
    val oxiri = nuqtalar.lastOrNull() ?: return asosiy
    val via = nuqtalar.dropLast(1)
    val google = if (nuqtalar.size > 4) null else Havola(
        "https://www.google.com/maps/dir/?api=1&destination=${s(oxiri.lat)}%2C${s(oxiri.lng)}" +
            (if (via.isEmpty()) "" else "&waypoints=" + via.joinToString("%7C") { "${s(it.lat)}%2C${s(it.lng)}" }) + "&travelmode=driving",
        "com.google.android.apps.maps",
    )
    val ikkiGis = if (via.isNotEmpty()) null else Havola("dgis://2gis.ru/routeSearch/rsType/car/to/${s(oxiri.lng)},${s(oxiri.lat)}", null)
    return asosiy.take(2) + listOfNotNull(google, ikkiGis) + asosiy.drop(2).map { if (it.uri.startsWith("geo:")) it.copy(uri = geo(nuqtalar.first(), nom)) else it }
}

/** Metres between two points (haversine); used only to NAME a place near the phone, never shown as a number to type. */
fun masofaM(a: Nuqta, b: Nuqta): Double {
    val r = 6_371_000.0
    val dLat = Math.toRadians(b.lat - a.lat); val dLng = Math.toRadians(b.lng - a.lng)
    val h = sin(dLat / 2).pow(2) + cos(Math.toRadians(a.lat)) * cos(Math.toRadians(b.lat)) * sin(dLng / 2).pow(2)
    return 2 * r * asin(sqrt(h.coerceIn(0.0, 1.0)))
}

// ---------- server answers ----------

private fun JsonObject.bool(k: String) = (this[k] as? JsonPrimitive)?.booleanOrNull

/** `{ok:true, natija:{ok:true,...}}` -> natija; anything else (rejection, bare `{ok:true}`) -> null. */
private fun natija(body: JsonElement?): JsonObject? {
    val o = body.obj() ?: return null
    if (o.bool("ok") == false) return null
    val n = o["natija"].obj() ?: return null
    return if (n.bool("ok") == false) null else n
}

/** Why a screen is degraded. */
enum class LgSabab { SERVER_ESKI, QURILMAGA_YOPIQ, RUXSAT, TARMOQ, BOSHQA }

/** The device gateway answers 400 TARGET_INVALID for an endpoint it does not open; a missing RPC is 503 SERVER_YANGILANMAGAN. */
fun lgSabab(r: ApiResult): LgSabab {
    val o = r.body.obj()
    val kod = o?.get("code").str() ?: o?.get("natija").obj()?.get("code").str() ?: r.code
    return when {
        r.networkError -> LgSabab.TARMOQ
        kod == "SERVER_YANGILANMAGAN" -> LgSabab.SERVER_ESKI
        kod == "TARGET_INVALID" -> LgSabab.QURILMAGA_YOPIQ
        r.status == 403 || kod == "PERMISSION_DENIED" -> LgSabab.RUXSAT
        else -> LgSabab.BOSHQA
    }
}

fun lgSababMatni(s: LgSabab): String = when (s) {
    LgSabab.SERVER_ESKI -> "Server hali yangilanmagan."
    LgSabab.QURILMAGA_YOPIQ -> "Bu ma’lumot ilovaga hali ochilmagan."
    LgSabab.RUXSAT -> "Ruxsat yo‘q."
    LgSabab.TARMOQ -> "Tarmoq xatosi. Qayta urining."
    LgSabab.BOSHQA -> "Xatolik yuz berdi. Qayta urining."
}

// ---------- trip stops (driver) ----------

data class Bekat(val id: Long, val yukId: Long, val tartib: Int, val nom: String, val tonna: Double?, val nuqta: Nuqta?, val kelgan: Boolean, val tushirilgan: Boolean)

fun bekatOlBody(yukIds: List<Long>): JsonObject = buildJsonObject {
    put("amal", "bekat_ol")
    put("data", buildJsonObject { put("yuk_ids", buildJsonArray { yukIds.forEach { add(JsonPrimitive(it)) } }) })
}

/** null = not available (old server) or not the expected shape; an empty list = the trip has no extra stops. */
fun parseBekatlar(body: JsonElement?): List<Bekat>? {
    val list = natija(body)?.get("bekatlar").arr() ?: return null
    return list.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        Bekat(
            o["id"].num()?.toLong() ?: return@mapNotNull null, o["yuk_id"].num()?.toLong() ?: return@mapNotNull null, o["tartib"].num()?.toInt() ?: 0,
            o["nom"].str().orEmpty(), o["tonna"].num(), nuqta(o["lat"].num(), o["lng"].num()), o["keldi_vaqt"].str() != null, o["tushirildi_vaqt"].str() != null,
        )
    }.sortedWith(compareBy({ it.yukId }, { it.tartib }))
}

fun bekatOperationId(bekatId: Long, belgi: String): String = UUID.nameUUIDFromBytes("yt:bekat:$bekatId:$belgi".toByteArray()).toString()

/** `bron_id` is only for the phone's queue (which card shows the pending write); the server white-list drops it. */
fun bekatBelgiBody(bronId: Long, bekatId: Long, belgi: String, joy: Nuqta?): JsonObject = buildJsonObject {
    put("amal", "bekat_belgi")
    put("data", buildJsonObject {
        put("bron_id", bronId); put("bekat_id", bekatId); put("belgi", belgi)
        if (joy != null) { put("lat", joy.lat); put("lng", joy.lng) }
    })
    put("operation_id", bekatOperationId(bekatId, belgi))
}

/** The phone's position at one step tap (sent only with consent). */
fun qadamJoyBody(bronId: Long, qadam: String, joy: Nuqta, aniqlikM: Double?): JsonObject = buildJsonObject {
    put("amal", "qadam_joy")
    put("data", buildJsonObject {
        put("bron_id", bronId); put("qadam", qadam); put("lat", joy.lat); put("lng", joy.lng)
        if (aniqlikM != null) put("aniqlik_m", aniqlikM)
    })
    put("operation_id", UUID.nameUUIDFromBytes("yt:joy:$bronId:$qadam".toByteArray()).toString())
}

/** Distance the server computed for a step, when it says one. */
fun joyMasofasi(body: JsonElement?): Int? = natija(body)?.get("masofa_m").num()?.toInt()

/** Stops as the screen shows them: what already waits in the phone's queue counts as done. [kutilayotgan] = (bekat id, belgi). */
fun korinadiganBekatlar(bekatlar: List<Bekat>, kutilayotgan: List<Pair<Long, String>>): List<Bekat> = bekatlar.map { b ->
    val t = b.tushirilgan || (b.id to "tushirildi") in kutilayotgan
    b.copy(kelgan = t || b.kelgan || (b.id to "keldi") in kutilayotgan, tushirilgan = t)
}

/** Where to drive now. [sarlavha] is the site's wording; [yol] = points still ahead (for the navigator), [nuqta] missing -> no button. */
data class Manzil(val sarlavha: String, val nom: String?, val yol: List<Nuqta>)

fun keyingiManzil(qadam: String, aNom: String?, a: Nuqta?, bNom: String?, b: Nuqta?, bekatlar: List<Bekat>): Manzil {
    if (qadam == "bron" || qadam == "keldi") return Manzil(if (qadam == "bron") "Yuklashga" else "Yuklash", aNom, listOfNotNull(a))
    val ochiq = bekatlar.filter { !it.tushirilgan }
    if (ochiq.isNotEmpty()) {
        val qolgan = ochiq.map { it.nuqta }
        // A stop without a point must not be silently skipped by the route: no button then.
        return Manzil("Tushirishga", ochiq.first().nom, if (qolgan.any { it == null }) emptyList() else qolgan.filterNotNull())
    }
    val oxirgi = bekatlar.lastOrNull()
    return Manzil("Tushirishga", oxirgi?.nom ?: bNom, listOfNotNull(oxirgi?.nuqta ?: b))
}

// ---------- the driver on the line: online switch, offers, what was earned ----------

/** An offer the dispatch queue sent to this driver. Price is the owner's proposal or unknown. */
data class Taklif(
    val yukId: Long, val nom: String, val aNom: String?, val bNom: String?, val joydanKm: Double?, val masofaKm: Double?,
    val tonna: Double?, val hajm: Double?, val sana: String?, val narx: Double?, val soniyaQoldi: Int,
    /** Road length to the loading point; null = not calculated. The straight-line joydanKm is never shown. */
    val yolKm: Double? = null,
)

fun takliflarBody(): JsonObject = buildJsonObject { put("amal", "menga_taklif"); put("yol_masofa", true) }

fun parseTakliflar(body: JsonElement?): List<Taklif>? = natija(body)?.get("takliflar").arr()?.mapNotNull { e ->
    val o = e.obj() ?: return@mapNotNull null
    Taklif(
        o["yuk_id"].num()?.toLong() ?: return@mapNotNull null, o["nom"].str().orEmpty(), o["a_nom"].str(), o["b_nom"].str(), o["joydan_km"].num(), o["masofa_km"].num(),
        o["tonna"].num(), o["hajm_m3"].num(), o["sana_dan"].str(), o["narx_taklif_qqs_siz"].num(), o["soniya_qoldi"].num()?.toInt() ?: 0,
        o["yol_km"].num(),
    )
}

/** «On the line»: the position (with consent) goes with this press only. A new press is a new write. */
fun holatBody(onlayn: Boolean, joy: Nuqta?, opId: String = UUID.randomUUID().toString()): JsonObject = buildJsonObject {
    put("amal", "holat"); put("operation_id", opId)
    put("data", buildJsonObject { put("onlayn", onlayn); if (joy != null) { put("lat", joy.lat); put("lng", joy.lng) } })
}

/** Accept / skip one offer; the same press retried keeps the same id. */
fun navbatJavobBody(yukId: Long, qabul: Boolean): JsonObject = buildJsonObject {
    val javob = if (qabul) "qabul" else "rad"
    put("amal", "navbat_javob"); put("operation_id", UUID.nameUUIDFromBytes("yt:taklif:$yukId:$javob".toByteArray()).toString())
    put("data", buildJsonObject { put("yuk_id", yukId); put("javob", javob) })
}

/** A free load near the driver. [qatiy] = fixed price (take it); otherwise the driver names a price. */
data class YaqinYuk(
    val id: Long, val nom: String, val aNom: String?, val bNom: String?, val joydanKm: Double?, val masofaKm: Double?,
    val tonna: Double?, val hajm: Double?, val sana: String?, val narx: Double?, val qatiy: Boolean,
    val yolKm: Double? = null,
)

/** Sent only from a press (after consent): the position of that press. */
fun yaqinBody(joy: Nuqta?): JsonObject = buildJsonObject {
    put("amal", "yaqin"); put("yol_masofa", true); put("data",buildJsonObject { if (joy != null) { put("lat", joy.lat); put("lng", joy.lng) } })
}

fun parseYaqin(body: JsonElement?): List<YaqinYuk>? = natija(body)?.takeIf { it.bool("ok") != false }?.get("yuklar").arr()?.mapNotNull { e ->
    val o = e.obj() ?: return@mapNotNull null
    YaqinYuk(
        o["id"].num()?.toLong() ?: return@mapNotNull null, o["nom"].str().orEmpty(), o["a_nom"].str(), o["b_nom"].str(), o["joydan_km"].num(), o["masofa_km"].num(),
        o["tonna"].num(), o["hajm_m3"].num(), o["sana_dan"].str(), o["narx_taklif_qqs_siz"].num(), o["narx_rejim"].str() == "qat_iy",
        o["yol_km"].num(),
    )
}

/** «Take» a fixed-price load, or offer [narx]; the same press retried keeps the same id. */
fun yukQabulBody(yukId: Long, qatiy: Boolean, narx: Double?): JsonObject = buildJsonObject {
    val harakat = if (qatiy) "bron" else "taklif"
    put("amal", "qabul"); put("operation_id", UUID.nameUUIDFromBytes("yt:qabul:$yukId:$harakat:$narx".toByteArray()).toString())
    put("data", buildJsonObject { put("yuk_id", yukId); put("harakat", harakat); if (!qatiy && narx != null) put("narx_qqs_siz", narx) })
}

/** True only for `{ok:true, natija:{ok:true,...}}`. */
fun bajarildi(body: JsonElement?): Boolean = natija(body)?.bool("ok") == true

/** The online flag of the profile answer; null when the server does not say. */
fun parseOnlayn(body: JsonElement?): Boolean? = natija(body)?.get("tashuvchi").obj()?.bool("onlayn")

/** [summa] adds only the known prices; [narxsiz] = trips whose price is unknown (never counted as zero). */
data class Daromad(val reys: Int, val summa: Double?, val narxsiz: Int)

/** Delivered trips of this driver whose delivery date (Tashkent) is in [dan]..[gacha]. Null = none: the block is not shown. */
fun daromad(reyslar: List<uz.anncorp.smeta.feature.haydovchi.YtReys>, dan: LocalDate, gacha: LocalDate): Daromad? {
    val l = reyslar.filter { r ->
        r.mening && (r.holat == "yetkazildi" || r.holat == "yopildi") &&
            uz.anncorp.smeta.feature.haydovchi.toshkentSana(r.yetkazildiVaqt)?.let { LocalDate.parse(it) in dan..gacha } == true
    }
    if (l.isEmpty()) return null
    val narxlar = l.mapNotNull { it.narx }
    return Daromad(l.size, if (narxlar.isEmpty()) null else narxlar.sum(), l.size - narxlar.size)
}

// ---------- logist board ----------

data class DoskaBron(val qadam: String, val haydovchi: String?, val telefon: String?, val mashina: String?)

data class DoskaYuk(
    val id: Long, val nom: String, val holat: String, val tonna: Double?, val hajm: Double?, val aNom: String?, val bNom: String?, val obyektId: Long?,
    val sanaDan: String?, val sanaGacha: String?, val kerakVaqt: String?, val takliflar: Int, val bekatJami: Int, val bekatTushirildi: Int,
    val bron: DoskaBron?, val joyVaqt: String?,
)

data class DoskaMashina(val id: Long, val nom: String, val holat: String)

/** [toliq] = the full board (driver, his position, trucks); false = only the company's load list. */
data class Doska(val yuklar: List<DoskaYuk>, val mashinalar: List<DoskaMashina>, val toliq: Boolean, val sabab: LgSabab? = null)

private fun yukdan(o: JsonObject): DoskaYuk? {
    val br = o["bron"].obj()
    return DoskaYuk(
        o["id"].num()?.toLong() ?: return null, o["nom"].str().orEmpty(), o["holat"].str() ?: return null, o["tonna"].num(), o["hajm_m3"].num(),
        o["a_nom"].str(), o["b_nom"].str(), o["obyekt_id"].num()?.toLong() ?: o["b_obyekt_id"].num()?.toLong(),
        o["sana_dan"].str(), o["sana_gacha"].str(), o["kerak_vaqt"].str(),
        o["takliflar"].num()?.toInt() ?: o["faol_takliflar"].num()?.toInt() ?: 0, o["bekat_jami"].num()?.toInt() ?: 0, o["bekat_tushirildi"].num()?.toInt() ?: 0,
        br?.let { DoskaBron(it["qadam"].str() ?: "bron", it["haydovchi"].str(), it["telefon"].str(), it["mashina"].str()) },
        o["joy"].obj()?.get("vaqt").str(),
    )
}

/** Full board answer; null for any other shape. */
fun parseDoska(body: JsonElement?): Doska? {
    val n = natija(body) ?: return null
    val y = n["yuklar"].arr() ?: return null
    val m = n["mashinalar"].arr() ?: return null
    return Doska(
        y.mapNotNull { it.obj()?.let(::yukdan) },
        m.mapNotNull { e -> e.obj()?.let { o -> o["id"].num()?.toLong()?.let { DoskaMashina(it, listOfNotNull(o["raqam"].str(), o["nom"].str()).joinToString(" "), o["holat"].str().orEmpty()) } } },
        toliq = true,
    )
}

/** The load list every server has (`yb_ol_v1` / yuklarim). */
fun parseYuklarim(body: JsonElement?): List<DoskaYuk>? = natija(body)?.get("yuklar").arr()?.mapNotNull { it.obj()?.let(::yukdan) }

fun doskaSoro(companyId: Long): JsonObject = buildJsonObject { put("amal", "doska"); put("kompaniya_id", companyId); put("data", buildJsonObject { }) }
fun yuklarimSoro(companyId: Long): JsonObject = buildJsonObject {
    put("soro", "yb_ol_v1"); put("kompaniya_id", companyId); put("bolim", "yuklarim"); put("filtr", buildJsonObject { put("limit", 100) })
}

/** The full board; when the device cannot have it, the plain load list with the reason. null + reason = nothing could be read. */
suspend fun doskaOqi(api: BffApi, companyId: Long): Pair<Doska?, LgSabab?> {
    val r = api.bff(LG_PATH, "POST", doskaSoro(companyId))
    if (r.ok) parseDoska(r.body)?.let { return it to null }
    val sabab = lgSabab(r)
    if (sabab == LgSabab.TARMOQ || sabab == LgSabab.RUXSAT) return null to sabab
    val e = api.bff("/api/sb", "POST", yuklarimSoro(companyId))
    val y = (if (e.ok) parseYuklarim(e.body) else null) ?: return null to (if (e.ok) LgSabab.BOSHQA else lgSabab(e))
    return Doska(y, emptyList(), toliq = false, sabab = sabab) to null
}

private val OCHIQ = setOf("elon", "takliflar", "bron", "yolda")

/** Time by which the load is needed: the exact time, else the end of the last day (Tashkent); unknown -> null. */
fun muddat(y: DoskaYuk): java.time.Instant? =
    y.kerakVaqt?.let { runCatching { OffsetDateTime.parse(it.replace(' ', 'T')).toInstant() }.getOrNull() }
        ?: y.sanaGacha?.let { runCatching { OffsetDateTime.parse(LocalDate.parse(it.take(10)).toString() + "T23:59:59+05:00").toInstant() }.getOrNull() }

fun kechikkanmi(y: DoskaYuk, hozir: java.time.Instant): Boolean = y.holat in OCHIQ && muddat(y)?.isBefore(hozir) == true

enum class DoskaGuruh(val nom: String) { KECHIKKAN("Kechikkan"), HAYDOVCHISIZ("Haydovchi kutmoqda"), YOLDA("Yo‘lda"), YETKAZILDI("Yetkazildi"), QORALAMA("Qoralama") }

/** null = a cancelled or unknown state: not listed. */
fun doskaGuruh(y: DoskaYuk, hozir: java.time.Instant): DoskaGuruh? = when {
    kechikkanmi(y, hozir) -> DoskaGuruh.KECHIKKAN
    y.holat == "elon" || y.holat == "takliflar" -> DoskaGuruh.HAYDOVCHISIZ
    y.holat == "bron" || y.holat == "yolda" -> DoskaGuruh.YOLDA
    y.holat == "yetkazildi" || y.holat == "yopildi" -> DoskaGuruh.YETKAZILDI
    y.holat == "qoralama" -> DoskaGuruh.QORALAMA
    else -> null
}

enum class Daraja { XAVF, OGOH, YAXSHI, TINCH }

/** The one conclusion on top. [soni] fills `{n}`. */
data class Xulosa(val matn: String, val soni: Int, val daraja: Daraja)

fun doskaXulosa(yuklar: List<DoskaYuk>, hozir: java.time.Instant): Xulosa {
    val g = yuklar.groupingBy { doskaGuruh(it, hozir) }.eachCount()
    val k = g[DoskaGuruh.KECHIKKAN] ?: 0; val h = g[DoskaGuruh.HAYDOVCHISIZ] ?: 0; val yolda = g[DoskaGuruh.YOLDA] ?: 0
    return when {
        k > 0 -> Xulosa("{n} ta reys kechikyapti", k, Daraja.XAVF)
        h > 0 -> Xulosa("{n} ta yukka haydovchi topilmagan", h, Daraja.OGOH)
        yolda > 0 -> Xulosa("{n} ta reys yo‘lda, kechikish yo‘q", yolda, Daraja.YAXSHI)
        else -> Xulosa("Hozir ochiq reys yo‘q", 0, Daraja.TINCH)
    }
}

val DOSKA_QADAM = mapOf("bron" to "yuklashga ketyapti", "keldi" to "yuklash joyida", "yuklandi" to "yuklandi", "yolda" to "yo‘lda", "yetkazdi" to "yetkazdi")
val MASHINA_HOLAT = mapOf("bosh" to "bo‘sh", "band" to "reysda", "remontda" to "ta’mirda", "nofaol" to "ishlatilmaydi")

// ---------- places ----------

/** A place the user can pick by name. [tur] = obyekt | sklad | yetkazuvchi | hozir | joy. */
data class Joy(val tur: String, val nom: String, val manzil: String?, val nuqta: Nuqta, val obyektId: Long?)

fun joylarSoro(companyId: Long): JsonObject = buildJsonObject { put("amal", "joylar_ol"); put("kompaniya_id", companyId); put("data", buildJsonObject { }) }

/** The address book; places without a point are not offered. null = unexpected shape. */
fun parseJoylar(body: JsonElement?): List<Joy>? {
    val l = natija(body)?.get("joylar").arr() ?: return null
    return l.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        Joy(o["tur"].str() ?: "joy", o["nom"].str() ?: return@mapNotNull null, o["manzil"].str(), nuqta(o["lat"].num(), o["lng"].num()) ?: return@mapNotNull null, o["obyekt_id"].num()?.toLong())
    }
}

fun obyektJoySoro(companyId: Long): JsonObject = buildJsonObject { put("jadval", "t2_obyekt"); put("filtr", "kompaniya_id=eq.$companyId"); put("ustunlar", "id,nom,lat,lng"); put("limit", 2000) }

/** Object id -> name, and the places among them (only those whose point is known). null = the read failed. */
data class Obyektlar(val nomlar: Map<Long, String>, val joylar: List<Joy>)

fun parseObyektlar(body: JsonElement?): Obyektlar? {
    val rows = uz.anncorp.smeta.core.data.parseSb(body)?.rows ?: return null
    val nomlar = LinkedHashMap<Long, String>(); val joylar = mutableListOf<Joy>()
    for (r in rows) {
        val id = r["id"].num()?.toLong() ?: continue
        val nom = r["nom"].str() ?: continue
        nomlar[id] = nom
        nuqta(r["lat"].num(), r["lng"].num())?.let { joylar += Joy("obyekt", nom, null, it, id) }
    }
    return Obyektlar(nomlar, joylar)
}

/** The address book first, then objects that are not already in it. */
fun joylarniQosh(daftar: List<Joy>, obyektlar: List<Joy>): List<Joy> {
    val bor = daftar.mapNotNull { it.obyektId }.toSet()
    return daftar + obyektlar.filter { it.obyektId !in bor }
}

/** The nearest known place within 300 m of the phone, to name «where I am». */
fun yaqinJoy(hozir: Nuqta, joylar: List<Joy>): Joy? = joylar.map { it to masofaM(hozir, it.nuqta) }.filter { it.second <= 300 }.minByOrNull { it.second }?.first

fun hozirgiJoy(hozir: Nuqta, joylar: List<Joy>, standartNom: String): Joy {
    val y = yaqinJoy(hozir, joylar)
    return Joy("hozir", y?.nom ?: standartNom, y?.manzil, hozir, y?.obyektId)
}

// ---------- customer order ----------

val YUK_TURI_NOMI = listOf("sochma" to "Sochiluvchan (qum, shag‘al)", "qoplangan" to "Qoplangan / dona", "mo_rt" to "Mo‘rt", "xavfli" to "Xavfli", "negabarit" to "Katta o‘lchamli")

data class Buyurtma(val nom: String = "", val turi: String = "sochma", val a: Joy? = null, val b: Joy? = null, val tonna: String = "", val hajm: String = "", val sana: String = "")

/** «12,5» and «12.5» are the same; blank = unknown; anything else (or not positive) is an error. */
fun miqdor(v: String): Double? = v.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 && it.isFinite() }

/** What is still missing, in the site's words (null = can be sent). */
fun buyurtmaKamchiligi(b: Buyurtma): String? = when {
    b.nom.isBlank() -> "Nima olib borishni yozing"
    b.a == null -> "Qayerdan olishni tanlang"
    b.b == null -> "Qayerga eltishni tanlang"
    (b.tonna.isNotBlank() && miqdor(b.tonna) == null) || (b.hajm.isNotBlank() && miqdor(b.hajm) == null) -> "Miqdor noto‘g‘ri"
    miqdor(b.tonna) == null && miqdor(b.hajm) == null -> "Tonna yoki m³ kiriting"
    runCatching { LocalDate.parse(b.sana) }.isFailure -> "Sanani tanlang"
    else -> null
}

/** One order = one set of operation ids, kept until it is sent whole: a retry never creates a second load. */
data class BuyurtmaKalit(val saqla: String = uuid(), val qosh: String = uuid(), val elon: String = uuid()) {
    private companion object { fun uuid() = UUID.randomUUID().toString() }
}

fun yukSaqlaBody(companyId: Long, b: Buyurtma, opId: String): JsonObject = buildJsonObject {
    put("amal", "yb_yuk_saqla_v1"); put("kompaniya_id", companyId); put("operation_id", opId)
    put("data", buildJsonObject {
        put("nom", b.nom.trim()); put("yuk_turi", b.turi)
        val a = b.a!!; val c = b.b!!
        put("a_nom", a.nom); put("a_lat", a.nuqta.lat); put("a_lng", a.nuqta.lng); a.obyektId?.let { put("a_obyekt_id", it) }
        put("b_nom", c.nom); put("b_lat", c.nuqta.lat); put("b_lng", c.nuqta.lng); c.obyektId?.let { put("b_obyekt_id", it) }
        miqdor(b.tonna)?.let { put("tonna", it) }
        miqdor(b.hajm)?.let { put("hajm_m3", it) }
        put("sana_dan", b.sana); put("sana_gacha", b.sana); put("tolov_shakli", "otkazma"); put("escrow", false)
    })
}

/** The dispatch queue entry; `taklif` = drivers propose their price, so the phone never computes money. */
fun yukQoshBody(companyId: Long, yukId: Long, opId: String): JsonObject = buildJsonObject {
    put("amal", "yuk_qosh"); put("kompaniya_id", companyId); put("operation_id", opId)
    put("data", buildJsonObject { put("yuk_id", yukId); put("narx_rejim", "taklif") })
}

fun yukElonBody(companyId: Long, yukId: Long, versiya: Long, opId: String): JsonObject = buildJsonObject {
    put("amal", "yb_yuk_elon_v1"); put("kompaniya_id", companyId); put("operation_id", opId)
    put("data", buildJsonObject { put("id", yukId); put("versiya", versiya) })
}

sealed interface BuyurtmaNatija {
    data class Yuborildi(val yukId: Long, val navbatda: Boolean) : BuyurtmaNatija
    /** [saqlandi] = the load exists on the server as a draft (step 1 passed). */
    data class Xato(val sabab: LgSabab, val saqlandi: Boolean) : BuyurtmaNatija
}

/** Save -> dispatch queue -> publish, the site's order. Every answer is checked; a bare `{ok:true}` is a failure. */
suspend fun buyurtmaYubor(api: BffApi, companyId: Long, b: Buyurtma, kalit: BuyurtmaKalit): BuyurtmaNatija {
    val s = api.bff("/api/sb-yoz", "POST", yukSaqlaBody(companyId, b, kalit.saqla))
    val so = s.body.obj()?.takeIf { s.ok && it.bool("ok") == true }
    val id = so?.get("id").num()?.toLong(); val versiya = so?.get("versiya").num()?.toLong()
    if (id == null || versiya == null) return BuyurtmaNatija.Xato(lgSabab(s), saqlandi = false)
    // The queue is a helper: a server without it still publishes the load to the exchange.
    val q = api.bff(YT, "POST", yukQoshBody(companyId, id, kalit.qosh))
    if (q.networkError) return BuyurtmaNatija.Xato(LgSabab.TARMOQ, saqlandi = true)
    val navbatda = q.ok && natija(q.body) != null
    val e = api.bff("/api/sb-yoz", "POST", yukElonBody(companyId, id, versiya, kalit.elon))
    return if (e.ok && e.body.obj()?.bool("ok") == true) BuyurtmaNatija.Yuborildi(id, navbatda) else BuyurtmaNatija.Xato(lgSabab(e), saqlandi = true)
}

// ---------- the driver's one big button ----------

sealed interface HaydovchiAmal {
    data class Qadam(val qadam: String) : HaydovchiAmal
    data class BekatKeldi(val bekat: Bekat) : HaydovchiAmal
    data class BekatTushirdim(val bekat: Bekat) : HaydovchiAmal
    /** The delivery form (photo + receiver). */
    data object Yetkazish : HaydovchiAmal
}

/** [keyingi] = the next trip step; on the road the unfinished stops come before `yetkazdi` (web rule). [bekatlar] of THIS load, queue already applied. */
fun haydovchiAmal(joriy: String, keyingi: String?, bekatlar: List<Bekat>): HaydovchiAmal? {
    val ochiq = if (joriy == "yolda") bekatlar.firstOrNull { !it.tushirilgan } else null
    return when {
        ochiq != null -> if (ochiq.kelgan) HaydovchiAmal.BekatTushirdim(ochiq) else HaydovchiAmal.BekatKeldi(ochiq)
        keyingi == null -> null
        keyingi == "yetkazdi" -> HaydovchiAmal.Yetkazish
        else -> HaydovchiAmal.Qadam(keyingi)
    }
}

fun haydovchiTugmaMatni(a: HaydovchiAmal): String = when (a) {
    is HaydovchiAmal.Qadam -> when (a.qadam) { "keldi" -> "Yuklash joyiga keldim"; "yuklandi" -> "Yukladim"; else -> "Yo‘lga chiqdim" }
    is HaydovchiAmal.BekatKeldi -> "Tushirish joyiga keldim"
    is HaydovchiAmal.BekatTushirdim -> "Tushirdim"
    HaydovchiAmal.Yetkazish -> "Yetkazib berdim"
}

/** Toast after a step the server measured: within 500 m = confirmed. Second = what fills `{n}` (kilometres). */
fun joyXabari(masofaM: Int): Pair<String, String?> =
    if (masofaM <= 500) "Joyda ekaningiz tasdiqlandi." to null
    else "Belgilangan joydan {n} km uzoqdasiz." to String.format(Locale.US, "%.1f", masofaM / 1000.0)

// ---------- board tree: loyiha -> shartnoma -> obyekt ----------

/** One object with its loads; [loyiha] / [shartnoma] are null for the «without» groups. [obyekt] null = the load names no object. */
data class DoskaTugun(val loyiha: String?, val shartnoma: String?, val obyekt: String?, val yuklar: List<DoskaYuk>)

fun doskaDaraxt(yuklar: List<DoskaYuk>, nomlar: Map<Long, String>, src: uz.anncorp.smeta.core.data.HierarchySource?): List<DoskaTugun> {
    val byObyekt = yuklar.groupBy { it.obyektId }
    val leaves = byObyekt.keys.filterNotNull().map { uz.anncorp.smeta.core.data.ObjectLeaf(it, nomlar[it] ?: "#$it") }
    val t = uz.anncorp.smeta.core.data.buildObjectTree(leaves, src)
    val out = mutableListOf<DoskaTugun>()
    t.flat?.forEach { out += DoskaTugun(null, null, it.name, byObyekt.getValue(it.id)) }
    for (l in t.roots) for (c in l.contracts) for (o in c.leaves) out += DoskaTugun(l.title, c.title, o.name, byObyekt.getValue(o.id))
    byObyekt[null]?.let { out += DoskaTugun(null, null, null, it) }
    return out
}

/** Places for the order form: the address book (when open) plus the company's objects, with the reason when the book is not available. */
data class JoyManbasi(val joylar: List<Joy>, val daftarSababi: LgSabab?, val obyektSababi: LgSabab?)

suspend fun joylarOqi(api: BffApi, companyId: Long): JoyManbasi {
    val d = api.bff(LG_PATH, "POST", joylarSoro(companyId))
    val daftar = if (d.ok) parseJoylar(d.body) else null
    val o = api.bff("/api/sb", "POST", obyektJoySoro(companyId))
    val ob = if (o.ok) parseObyektlar(o.body) else null
    return JoyManbasi(joylarniQosh(daftar.orEmpty(), ob?.joylar.orEmpty()), if (daftar == null) lgSabab(d) else null, if (ob == null) lgSabab(o) else null)
}
