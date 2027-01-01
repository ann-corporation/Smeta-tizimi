package uz.anncorp.smeta.core.data

import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.db.OutboxState

/*
 * Pure outbox core, moved from :app Outbox.kt so the Android app (Room) and the Windows app (encrypted file) run the SAME state machine.
 * Nothing here knows about Room, WorkManager or files: a storage backend implements [OutboxStore].
 */

/** How one send attempt is judged. */
enum class SendVerdict { SUCCESS, UNAUTHORIZED, REJECTED, RETRY }

/**
 * 2xx with ok != false -> SUCCESS. 401 -> UNAUTHORIZED (pause, login). Other 4xx, or a 2xx carrying ok:false
 * (the write endpoint reports validation problems that way) -> REJECTED (user must fix). 408/429/5xx/network -> RETRY.
 */
fun judge(r: ApiResult): SendVerdict = when {
    r.networkError -> SendVerdict.RETRY
    r.unauthorized -> SendVerdict.UNAUTHORIZED
    // A version conflict is final whatever status carries it: resending the same version can never succeed (#1324).
    isVersionConflict(r) -> SendVerdict.REJECTED
    r.status == 408 || r.status == 429 || r.status >= 500 -> SendVerdict.RETRY
    r.status in 400..499 -> SendVerdict.REJECTED
    r.ok -> if (parseFaktResult(r.body)?.ok == false) SendVerdict.REJECTED else SendVerdict.SUCCESS
    else -> SendVerdict.RETRY
}

/** Raw database codes of a stale version (40001 / PT409) or the server's 409 for them (unctions/_shared/xato.ts: CONFLICT). */
private val VERSION_CONFLICT_CODES = setOf("PT409", "40001", "CONFLICT")

const val VERSION_CONFLICT_TEXT = "Ma'lumot boshqa joyda o'zgargan. Yangilab, qayta yuboring."

fun isVersionConflict(r: ApiResult): Boolean = r.code in VERSION_CONFLICT_CODES

fun rejectionReason(r: ApiResult): String {
    val fr = parseFaktResult(r.body)
    fr?.error?.takeIf { it.isNotBlank() && it !in VERSION_CONFLICT_CODES }?.let { return it }
    if (isVersionConflict(r) || (r.status == 409 && r.code == null)) return VERSION_CONFLICT_TEXT
    return r.code ?: "HTTP ${r.status}"
}

/**
 * Machine-readable part of a rejection (the server code and, for M-29, the stock shortages), kept on the FAILED entry so a screen can offer
 * the consent the server asked for. Null when the answer carries neither. Done entries use [OutboxRow.info] for their summary instead.
 */
fun rejectionInfo(r: ApiResult): String? {
    val o = r.body as? JsonObject ?: return null
    val code = r.code ?: o["code"].str()
    val short = o["yetmaydi"].arr()
    if (code == null && short == null) return null
    return buildJsonObject {
        code?.let { put("kod", it) }
        if (short != null) put("yetmaydi", JsonArray(short.take(8)))
    }.toString()
}

enum class DrainResult { IDLE, RETRY_LATER, NEEDS_LOGIN }

/**
 * Bounds for transient retries. Server answers (408/429/5xx) are capped by attempts; being offline is capped only by age, so a week in the
 * field never loses the entry. A parked entry is FAILED with its reason and the user's manual retry still works.
 */
object RetryLimits {
    const val MAX_ATTEMPTS = 50
    const val MAX_AGE_MS = 7L * 24 * 3600 * 1000
    const val MIN_AGED_ATTEMPTS = 10
    fun exhausted(networkError: Boolean, attempts: Int, ageMs: Long): Boolean = (ageMs >= MAX_AGE_MS && attempts >= MIN_AGED_ATTEMPTS) || (!networkError && attempts >= MAX_ATTEMPTS)

    /** Exponential backoff with jitter in [half, full]; [random] is 0..1. */
    fun backoffMs(failures: Int, baseMs: Long, random: Double, capMs: Long = 15 * 60_000): Long {
        val d = minOf(capMs, baseMs shl (failures - 1).coerceIn(0, 20))
        return d / 2 + (d / 2 * random).toLong()
    }
}

/** The queued write. [id] IS the server operation_id, so queueing the same id twice is a no-op and a replay is harmless. */
@Serializable
data class OutboxRow(
    val id: String,
    val kind: String,
    val payloadJson: String,
    val obyektId: Long,
    val obyektNom: String,
    val lineCount: Int,
    val state: String,
    val attempts: Int,
    val lastError: String?,
    /** Server result summary for DONE rows (JSON of the warnings), or the machine-readable rejection for FAILED rows. */
    val info: String?,
    val createdAt: Long,
    /** When the server accepted it. Null = not delivered yet, or delivered before this field existed. */
    val deliveredAt: Long? = null,
)

/** The few storage operations the state machine needs (Room DAO on Android, encrypted file on Windows). */
interface OutboxStore {
    /** FIFO: oldest PENDING first (createdAt, then id). */
    suspend fun nextPending(): OutboxRow?
    suspend fun get(id: String): OutboxRow?
    suspend fun upsert(row: OutboxRow)
    suspend fun pauseAllPending()
    suspend fun purgeDoneBefore(before: Long)
}

/**
 * FIFO outbox state machine, independent of Android so it can be unit-tested. Entries move
 * PENDING -> DONE | FAILED(visible reason) | back to PENDING (retry) | PAUSED (401, until login).
 * A rejected (FAILED) entry does not block the entries behind it. Nothing is ever dropped silently.
 * [noSummaryKinds]: kinds whose DONE row carries no server summary (e.g. photo uploads).
 */
class OutboxEngine(
    private val store: OutboxStore,
    private val send: suspend (OutboxRow) -> ApiResult,
    private val json: Json,
    private val now: () -> Long = System::currentTimeMillis,
    private val noSummaryKinds: Set<String> = emptySet(),
) {
    private val navbat = Mutex()

    /**
     * One drain at a time. The background worker and an open screen both start one; without the lock both would send the same entry, and the slower one
     * (its photo already delivered and deleted by the other) would mark a delivered entry as failed.
     */
    suspend fun drain(): DrainResult = navbat.withLock { birma() }

    private suspend fun birma(): DrainResult {
        while (true) {
            val e = store.nextPending() ?: return DrainResult.IDLE.also { store.purgeDoneBefore(now() - KEEP_DONE_MS) }
            val r = send(e)
            // A multi-step entry (photo) may have saved progress while sending: always build on the stored row, not the stale copy.
            val cur = store.get(e.id) ?: e
            when (judge(r)) {
                SendVerdict.SUCCESS -> store.upsert(cur.copy(state = OutboxState.DONE, attempts = e.attempts + 1, lastError = null, info = if (e.kind in noSummaryKinds) null else summarise(r), deliveredAt = now()))
                SendVerdict.UNAUTHORIZED -> { store.pauseAllPending(); return DrainResult.NEEDS_LOGIN }
                SendVerdict.REJECTED -> store.upsert(cur.copy(state = OutboxState.FAILED, attempts = e.attempts + 1, lastError = rejectionReason(r), info = rejectionInfo(r)))
                SendVerdict.RETRY -> {
                    val why = if (r.networkError) "network" else "HTTP ${r.status}"
                    if (RetryLimits.exhausted(r.networkError, e.attempts + 1, now() - e.createdAt)) {
                        store.upsert(cur.copy(state = OutboxState.FAILED, attempts = e.attempts + 1, lastError = "rad etildi: $why, ${e.attempts + 1}"))
                    } else {
                        store.upsert(cur.copy(attempts = e.attempts + 1, lastError = why))
                        return DrainResult.RETRY_LATER
                    }
                }
            }
        }
    }

    private fun summarise(r: ApiResult): String? {
        val fr = parseFaktResult(r.body) ?: return null
        val o: JsonObject = buildJsonObject {
            fr.raqam?.let { put("raqam", it) }
            fr.jami?.let { put("jami", it) }
            put("over", buildJsonArray { fr.over.forEach { add(buildJsonObject { put("nom", it.nom); it.chegara?.let { c -> put("chegara", c) }; it.bor?.let { b -> put("bor", b) }; it.qoshilmoqda?.let { q -> put("qosh", q) } }) } })
            put("narxsiz", fr.unpricedCount)
            put("takror", fr.replay)
        }
        return json.encodeToString(JsonObject.serializer(), o)
    }

    private companion object { const val KEEP_DONE_MS = 7L * 24 * 3600 * 1000 }
}
