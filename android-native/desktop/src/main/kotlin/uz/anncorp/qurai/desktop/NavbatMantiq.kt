package uz.anncorp.qurai.desktop

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull
import uz.anncorp.smeta.core.data.AMAL_FAKT
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.OutboxRow
import uz.anncorp.smeta.core.data.SubmitResult
import uz.anncorp.smeta.core.db.OutboxState
import java.util.UUID

/*
 * What the writing screens need from the offline queue, without Compose: one operation id per unchanged entry, and the volumes that wait in the queue
 * (the server does not know them yet, the screen must).
 */

/**
 * The operation id of one entry. The same content keeps the same id until the server accepts it or the queue takes it, so a second press after a lost answer
 * is a replay and not a second document.
 */
class BirAmal {
    private var bor: Pair<String, String>? = null
    fun id(mazmun: String): String = bor?.takeIf { it.first == mazmun }?.second ?: UUID.randomUUID().toString().also { bor = mazmun to it }
    fun tugadi() { bor = null }
}

/** The answer of a write that was not queued; null = it waits in the queue. */
val SubmitResult.javob: ApiResult?
    get() = when (this) { is SubmitResult.Sent -> result; is SubmitResult.NotQueued -> result; is SubmitResult.Queued -> null }

private fun tana(r: OutboxRow): JsonObject? = runCatching { Json.parseToJsonElement(r.payloadJson) as? JsonObject }.getOrNull()
private fun JsonObject.son(k: String): Double? = (this[k] as? JsonPrimitive)?.doubleOrNull
private fun JsonObject.id(k: String): Long? = (this[k] as? JsonPrimitive)?.longOrNull

/** Waiting for the network or for a sign-in. A rejected entry is not counted: it will not reach the server by itself. */
fun OutboxRow.kutadi() = state == OutboxState.PENDING || state == OutboxState.PAUSED

/**
 * Fakt volumes of [obyektId] that the copy on the screen (read at [nusxaVaqti]) does not contain: still waiting, or delivered after that read. Row id -> volume.
 * «=» entries are written as the difference from the current fakt, so without these a second offline entry for the same row would be counted twice.
 */
fun navbatdagiFakt(rows: List<OutboxRow>, obyektId: Long, nusxaVaqti: Long): Map<Long, Double> {
    val jami = LinkedHashMap<Long, Double>()
    for (r in rows) {
        if (r.obyektId != obyektId || !(r.kutadi() || keyinYetgan(r, nusxaVaqti))) continue
        val o = tana(r) ?: continue
        if (r.kind == AMAL_FAKT) (o["qatorlar"] as? JsonArray)?.forEach { q ->
            val x = q as? JsonObject ?: return@forEach
            jami[x.id("qator_id") ?: return@forEach] = (jami[x.id("qator_id")] ?: 0.0) + (x.son("hajm") ?: return@forEach)
        } else if (r.kind == AMAL_FAKT_JAMI) {
            val id = o.id("qator_id") ?: continue
            jami[id] = (jami[id] ?: 0.0) + (o.son("yangi_fakt_hajm") ?: continue) - (o.son("expected_fakt_hajm") ?: continue)
        }
    }
    return jami
}

const val AMAL_FAKT_JAMI = "fakt_belgila_v2"

private fun keyinYetgan(r: OutboxRow, nusxaVaqti: Long) = r.state == OutboxState.DONE && (r.deliveredAt ?: 0L) > nusxaVaqti

/** How many entries of the object reached the server after the copy on the screen was read: the screen reads again. */
fun yangiYetganlar(rows: List<OutboxRow>, obyektId: Long, nusxaVaqti: Long): Int = rows.count { it.obyektId == obyektId && keyinYetgan(it, nusxaVaqti) }

/** Is this «not done» mark ([qatorId]) or its cancellation ([belgiId]) already waiting? Pressing again must not queue it twice. */
fun bajarilmadiKutadi(rows: List<OutboxRow>, qatorId: Long? = null, belgiId: Long? = null): Boolean = rows.any { r ->
    if (!r.kutadi()) return@any false
    val o = tana(r) ?: return@any false
    if (belgiId != null) r.kind == "bajarilmadi_bekor" && o.id("id") == belgiId
    else r.kind == "bajarilmadi_belgila" && (o["qatorlar"] as? JsonArray)?.any { (it as? JsonObject)?.id("qator_id") == qatorId } == true
}
