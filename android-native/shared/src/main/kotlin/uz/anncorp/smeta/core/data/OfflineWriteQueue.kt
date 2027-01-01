package uz.anncorp.smeta.core.data

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.db.OutboxState

/** What [OfflineWriteQueue.submit] did with one write. */
sealed interface SubmitResult {
    /** The server answered (success OR rejection): the caller shows it exactly as before. Nothing was queued. */
    data class Sent(val result: ApiResult) : SubmitResult
    /** No network: the write is saved (encrypted) under its operation id and will be replayed when the connection is back. [duplicate] = it was already queued. */
    data class Queued(val operationId: String, val duplicate: Boolean) : SubmitResult
    /** No network AND the queue could not take it (no operation_id, unreadable/full queue): the caller must show the offline error, nothing was saved. */
    data class NotQueued(val result: ApiResult, val reason: String) : SubmitResult
}

/**
 * Windows offline write queue over [FileOutboxStore] + the shared [OutboxEngine] (the same state machine as the Android outbox).
 * First try goes straight to the server; ONLY a network failure queues the write, keeping the SAME operation_id, so if the first request
 * actually reached the server before the link dropped, the replay is recognised (`takror`) and no second document is created.
 * Rejections stay in the queue as FAILED with the server's reason until the user retries or discards them: nothing is dropped silently.
 */
class OfflineWriteQueue(
    private val store: FileOutboxStore,
    private val send: suspend (OutboxRow) -> ApiResult,
    private val json: Json,
    private val now: () -> Long = System::currentTimeMillis,
    private val retryMs: Long = 30_000,
    noSummaryKinds: Set<String> = emptySet(),
    /** Who is signed in now (null = not known / demo): kept with every entry, so that a new sign-in of the SAME person takes the entries over ([resumeAfterLogin]). Never sent. */
    private val who: () -> Long? = { null },
) {
    private val engine = OutboxEngine(store, send, json, now, noSummaryKinds)
    private val drainLock = Mutex()
    private val kicks = Channel<Unit>(Channel.CONFLATED)

    /** Undelivered entries first (queued / paused / rejected), then recent DONE ones. Empty when the queue is unavailable (see [unavailable]). */
    val rows: StateFlow<List<OutboxRow>> get() = _rows
    private val _rows = MutableStateFlow<List<OutboxRow>>(emptyList())
    /** Non-null while the queue file cannot be used; the file is kept untouched. */
    val unavailable: StateFlow<String?> get() = _unavailable
    private val _unavailable = MutableStateFlow<String?>(null)
    /** True after a 401: entries are PAUSED until [resumeAfterLogin]. */
    val needsLogin: StateFlow<Boolean> get() = _needsLogin
    private val _needsLogin = MutableStateFlow(false)

    suspend fun refresh() {
        try {
            val all = store.all()
            _rows.value = all.filter { it.state != OutboxState.DONE } + all.filter { it.state == OutboxState.DONE }.takeLast(20).reversed()
            _unavailable.value = null
        } catch (e: OutboxUnavailable) { _rows.value = emptyList(); _unavailable.value = e.message ?: "queue unavailable" }
    }

    /** Attempt [call] now; on a network failure queue [payload] (needs `operation_id`) and report [SubmitResult.Queued]. */
    suspend fun submit(payload: JsonObject, obyektId: Long, obyektNom: String, lineCount: Int, call: suspend (JsonObject) -> ApiResult): SubmitResult {
        val r = call(payload)
        if (!r.networkError) { if (r.ok) kick(); return SubmitResult.Sent(r) }
        val op = (payload["operation_id"] as? kotlinx.serialization.json.JsonPrimitive)?.takeIf { it.isString }?.content?.takeIf { it.isNotBlank() }
            ?: return SubmitResult.NotQueued(r, "no operation_id")
        val kind = (payload["amal"] as? kotlinx.serialization.json.JsonPrimitive)?.content ?: AMAL_FAKT
        val row = OutboxRow(op, kind, egaBilan(payload, who()).toString(), obyektId, obyektNom, lineCount, OutboxState.PENDING, 1, "network", null, now())
        return try {
            val fresh = store.insertIgnore(row)
            refresh(); kick()
            SubmitResult.Queued(op, !fresh)
        } catch (e: OutboxUnavailable) { _unavailable.value = e.message; SubmitResult.NotQueued(r, e.message ?: "queue unavailable") }
    }

    /** One pass over the queue (FIFO). Safe to call concurrently: passes are serialised, and a replay is idempotent anyway. */
    suspend fun drainNow(): DrainResult = drainLock.withLock {
        val res = try { engine.drain() } catch (e: OutboxUnavailable) { _unavailable.value = e.message; return DrainResult.IDLE }
        _needsLogin.value = res == DrainResult.NEEDS_LOGIN
        refresh()
        res
    }

    suspend fun retry(id: String): Boolean = try { store.retry(id).also { refresh(); kick() } } catch (e: OutboxUnavailable) { _unavailable.value = e.message; false }

    /** Explicit user decision: forget an undelivered write. */
    suspend fun discard(id: String): Boolean = try { store.discard(id).also { refresh() } } catch (e: OutboxUnavailable) { _unavailable.value = e.message; false }

    /** After a successful sign-in / session check: what this person left under an earlier sign-in is taken over, paused entries continue. */
    suspend fun resumeAfterLogin() { try { who()?.let { try { store.takeOver(it) } catch (_: OutboxUnavailable) { 0 } }; store.resumePaused(); _needsLogin.value = false; refresh(); kick() } catch (e: OutboxUnavailable) { _unavailable.value = e.message } }

    /** Ask the background loop to try now (new entry, user pressed send, connection evidently back). */
    fun kick() { kicks.trySend(Unit) }

    /** Background replay loop: a pass at start, after each [kick], and with exponential backoff (from [retryMs]) while sends keep failing. */
    fun start(scope: CoroutineScope) = scope.launch {
        refresh()
        var failures = 0
        while (isActive) {
            val res = try { drainNow() } catch (e: CancellationException) { throw e } catch (_: Exception) { DrainResult.RETRY_LATER }
            if (res == DrainResult.RETRY_LATER) withTimeoutOrNull(RetryLimits.backoffMs(++failures, retryMs, Math.random())) { kicks.receive() }
            else { failures = 0; kicks.receive() }
        }
    }
}
