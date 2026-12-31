package uz.anncorp.smeta.feature.naryad

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.db.OutboxState

/*
 * Work-order signatures (migration 20270303205400): the master and the brigade leader sign the reported volumes, only then the foreman accepts.
 * Same server calls as the site (frontend/src/api/t2-maydon.ts `naryadImzolariOl` / `naryadImzola`, screen admin/sahifalar/UstaImzo.tsx):
 *   read   /api/sb     { soro: maydon_ol_v1, bolim: naryad_imzo, filtr: { obyekt_id } } -> { qatorlar (signatures), naryadlar, kerak }
 *   write  /api/sb-yoz { amal: maydon_naryad_imzo_v1, naryad_id, rol: master|brigadir, versiya, operation_id }
 * The signature carries the version the person SAW. A signature made without network is therefore safe: if the volumes changed meanwhile the
 * server refuses it (STALE_VERSION) and the person signs the new volumes. No money anywhere in this contract. Pure: unit-tested.
 */

const val AMAL_NARYAD_IMZO = "maydon_naryad_imzo_v1"

fun isImzoKind(kind: String) = kind == AMAL_NARYAD_IMZO

const val ORIN_USTA = "master"
const val ORIN_BRIGADIR = "brigadir"

/** Whose place this role signs in; null = this role does not sign (a foreman or a director cannot sign for them). */
fun imzoOrni(rol: String?): String? = when (rol.orEmpty().trim().lowercase()) { "usta" -> ORIN_USTA; "brigadir" -> ORIN_BRIGADIR; else -> null }

data class ImzoSatr(val nom: String, val birlik: String?, val kat: String?, /** null = unknown, never 0 */ val hajm: Double?)

data class ImzoNaryad(
    val id: Long, val raqam: String, val ustaNom: String, val brigada: String?, val holat: String, val ishlar: String?, val satrlar: List<ImzoSatr>,
    val versiya: Int?, /** The order is written to another brigade leader: only that person signs in the leader's place. */ val boshqaBrigadirniki: Boolean,
)

/** [ozgargan]: volume or price changed after signing (or the server no longer counts the signature): it must be signed again. */
data class NaryadImzosi(val naryadId: Long, val orin: String, val imzolandi: String?, val ozgargan: Boolean)

data class ImzoRoyxat(
    val imzolar: List<NaryadImzosi>, /** null = the server does not send the list yet */ val naryadlar: List<ImzoNaryad>?,
    /** Places required before acceptance; null = the server does not say yet (old database). Empty = nobody has to sign (small firm). */ val kerak: List<String>?,
)

fun imzoOlBody(companyId: Long, obyektId: Long): JsonObject = buildJsonObject {
    put("soro", "maydon_ol_v1"); put("kompaniya_id", companyId); put("bolim", "naryad_imzo")
    put("filtr", buildJsonObject { put("obyekt_id", obyektId) })
}

private fun rost(e: JsonElement?) = (e as? JsonPrimitive)?.booleanOrNull == true

/** null = not the expected answer (the screen says so; an unreadable list is never shown as «nothing to sign»). */
fun parseImzoRoyxat(body: JsonElement?): ImzoRoyxat? {
    if (!rost(body.obj()?.get("ok"))) return null
    val p = natija(body) ?: return null
    val im = p["qatorlar"].arr() ?: return null
    val naryadlar = p["naryadlar"].arr()?.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        ImzoNaryad(
            o["id"].num()?.toLong() ?: return@mapNotNull null, o["raqam"].str() ?: return@mapNotNull null, o["usta_nom"].str().orEmpty(), o["brigada"].str(), o["holat"].str().orEmpty(), o["ishlar"].str(),
            o["satrlar"].arr().orEmpty().mapNotNull { s -> s.obj()?.let { ImzoSatr(it["nom"].str().orEmpty(), it["birlik"].str(), it["kat"].str(), it["hajm"].num()) } },
            o["versiya"].num()?.toInt(), rost(o["boshqa_brigadirniki"]),
        )
    }
    val kutilgan = naryadlar.orEmpty().filter { it.holat == "bajarildi" }.map { it.id }.toSet()
    val imzolar = im.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        val nid = o["naryad_id"].num()?.toLong() ?: return@mapNotNull null
        val orin = o["rol"].str()?.takeIf { it == ORIN_USTA || it == ORIN_BRIGADIR } ?: return@mapNotNull null
        // Before acceptance a signature the server calls invalid has to be put again, exactly like a changed one (site: naryadImzolariOl).
        val yaroqsiz = (o["yaroqli"] as? JsonPrimitive)?.booleanOrNull == false && nid in kutilgan
        NaryadImzosi(nid, orin, o["imzolandi"].str(), rost(o["ozgargan"]) || yaroqsiz)
    }
    return ImzoRoyxat(imzolar, naryadlar, p["kerak"].arr()?.mapNotNull { x -> x.str()?.takeIf { it == ORIN_USTA || it == ORIN_BRIGADIR } })
}

/** One signature waiting on (or rejected from) this phone. */
data class ImzoNavbat(val id: String, val naryadId: Long, val orin: String, val versiya: Int?, val holat: String, /** server code of the refusal */ val kod: String?, val sabab: String?) {
    val kutmoqda get() = holat == OutboxState.PENDING || holat == OutboxState.PAUSED
    val rad get() = holat == OutboxState.FAILED
    val yetdi get() = holat == OutboxState.DONE
}

fun imzoNavbatdan(id: String, kind: String, payload: String, holat: String, info: String?, sabab: String?): ImzoNavbat? {
    if (!isImzoKind(kind)) return null
    val o = runCatching { Json.parseToJsonElement(payload) }.getOrNull().obj() ?: return null
    val kod = info?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull().obj()?.get("kod").str() }
    return ImzoNavbat(id, o["naryad_id"].num()?.toLong() ?: return null, o["rol"].str() ?: return null, o["versiya"].num()?.toInt(), holat, kod, sabab)
}

/** A row of «Your signature is needed». [navbat] = already signed on this phone, not delivered yet (or refused with a reason). */
data class ImzoKutilgan(val naryad: ImzoNaryad, /** signed before, changed since */ val qayta: Boolean, val navbat: ImzoNavbat?)

/** Orders this person still has to sign (site: UstaImzo). Someone else's brigade order is left out for a brigade leader. */
fun imzoKutilgan(r: ImzoRoyxat, orin: String, navbat: List<ImzoNavbat> = emptyList()): List<ImzoKutilgan> =
    r.naryadlar.orEmpty().filter { orin != ORIN_BRIGADIR || !it.boshqaBrigadirniki }.mapNotNull { n ->
        val h = r.imzolar.firstOrNull { it.naryadId == n.id && it.orin == orin }
        if (h != null && !h.ozgargan) return@mapNotNull null
        val nav = navbat.filter { it.naryadId == n.id && it.orin == orin }
        // Delivered from this phone for exactly these volumes, only the list here is older: not asked a second time. Without a version the list decides.
        if (nav.any { it.yetdi && it.versiya == n.versiya } && (n.versiya != null || h == null)) return@mapNotNull null
        ImzoKutilgan(n, h != null, nav.firstOrNull { it.kutmoqda } ?: nav.firstOrNull { it.rad })
    }

/** How many still need a tap: what already waits in the queue does not. */
fun imzoSoni(l: List<ImzoKutilgan>): Int = l.count { it.navbat?.kutmoqda != true }

fun imzoPayload(companyId: Long, naryadId: Long, orin: String, versiya: Int?, operationId: String): JsonObject = buildJsonObject {
    put("amal", AMAL_NARYAD_IMZO); put("kompaniya_id", companyId); put("naryad_id", naryadId); put("rol", orin)
    versiya?.let { put("versiya", it) }
    put("izoh", JsonNull); put("operation_id", operationId)
}

/** Server time -> «31.12.2026 14:05» in Tashkent; a text that is not a time is returned as it came. */
fun toshkentVaqti(iso: String): String = runCatching {
    java.time.OffsetDateTime.parse(iso.trim().replace(' ', 'T').replace(Regex("([+-]\\d{2})$"), "$1:00")).atZoneSameInstant(java.time.ZoneId.of("Asia/Tashkent")).format(java.time.format.DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm"))
}.getOrDefault(iso)

enum class ImzoHolat { BOR, ESKIRGAN, YOQ }

/** What the foreman sees next to «Accept»: every required place and its state. null = nobody has to sign, or the server does not say. */
fun qabulImzolari(r: ImzoRoyxat?, naryadId: Long): List<Triple<String, ImzoHolat, String?>>? {
    val kerak = r?.kerak?.takeIf { it.isNotEmpty() } ?: return null
    return kerak.map { o ->
        val h = r.imzolar.firstOrNull { it.naryadId == naryadId && it.orin == o }
        Triple(o, if (h == null) ImzoHolat.YOQ else if (h.ozgargan) ImzoHolat.ESKIRGAN else ImzoHolat.BOR, h?.imzolandi?.let(::toshkentVaqti)?.substringBefore(' '))
    }
}

/** Server refusal -> the site's own Uzbek key (KOD_MATNI in t2-maydon.ts). null = show the server's own text. */
fun imzoXatoKaliti(kod: String?): String? = when (kod) {
    "STALE_VERSION", "CONFLICT", "PT409", "40001" -> "Naryad siz ko‘rgandan keyin o‘zgargan. Yangi hajmni ko‘rib, qayta imzolang."
    "IMZO_ORNI_BOSHQA" -> "Bu o‘rin sizniki emas: usta usta o‘rnida, brigadir brigadir o‘rnida imzolaydi."
    "IMZO_EGASI_BOSHQA" -> "Bu naryad boshqa brigadirga yozilgan: brigadir imzosini o‘sha odam qo‘yadi."
    "IKKI_IMZO_BIR_ODAM" -> "Siz bu naryadga imzo qo‘ygansiz. Ikkinchi imzoni boshqa odam qo‘yadi."
    "OBYEKT_DOIRA", "DOIRA_YOQ" -> "Bu obyekt sizga biriktirilmagan."
    "NARYAD_BAJARILMAGAN" -> "Naryad hali bajarilmagan — imzolab bo‘lmaydi."
    "PERMISSION_DENIED" -> "Bu amal uchun huquqingiz yo‘q."
    "BOSHQA_ODAM" -> "Buni shu telefonda boshqa odam yozgan. U o‘z nomidan kirib, qayta yuborsin."
    else -> null
}
