package uz.anncorp.smeta.core.data

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.CoroutineWorker
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.db.OutboxDao
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import java.util.concurrent.TimeUnit

/**
 * Room-backed face of the shared [OutboxEngine] (judge / rejectionReason / rejectionInfo / DrainResult live in :shared and are the same
 * code the Windows app runs). Behaviour and constructor are unchanged.
 */
class OutboxProcessor(
    private val dao: OutboxDao,
    private val send: suspend (OutboxEntity) -> ApiResult,
    private val json: Json,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private val engine = OutboxEngine(DaoStore(dao), { r -> send(r.toEntity()) }, json, now, setOf(KIND_PHOTO, uz.anncorp.smeta.core.skaner.KIND_SKAN, uz.anncorp.smeta.feature.hse.KIND_HODISA))

    suspend fun drain(): DrainResult = engine.drain()

    private class DaoStore(private val dao: OutboxDao) : OutboxStore {
        override suspend fun nextPending() = dao.nextPending()?.toRow()
        override suspend fun get(id: String) = dao.get(id)?.toRow()
        override suspend fun upsert(row: OutboxRow) = dao.upsert(row.toEntity())
        override suspend fun pauseAllPending() = dao.pauseAllPending()
        override suspend fun purgeDoneBefore(before: Long) = dao.purgeDoneBefore(before)
    }
}

private fun OutboxEntity.toRow() = OutboxRow(id, kind, payloadJson, obyektId, obyektNom, lineCount, state, attempts, lastError, info, createdAt)
private fun OutboxRow.toEntity() = OutboxEntity(id, kind, payloadJson, obyektId, obyektNom, lineCount, state, attempts, lastError, info, createdAt)

/** UI-side facade: enqueue (idempotent), resume after login, retry, edit-as-draft, delete. */
class OutboxRepository(private val dao: OutboxDao, private val scheduler: OutboxScheduler, private val cleanup: (OutboxEntity) -> Unit = {}) {
    /** Returns false when this operation id is already queued (a duplicate replay): nothing new is created. */
    suspend fun enqueue(e: OutboxEntity): Boolean {
        val fresh = dao.insertIgnore(e) != -1L
        scheduler.schedule()
        return fresh
    }

    suspend fun retry(id: String) {
        dao.get(id)?.takeIf { it.state == OutboxState.FAILED }?.let { dao.upsert(it.copy(state = OutboxState.PENDING, lastError = null)) }
        scheduler.schedule()
    }

    suspend fun delete(id: String) {
        dao.get(id)?.takeIf { it.state != OutboxState.DONE }?.let(cleanup)
        dao.delete(id)
    }

    /** Everything not yet delivered (queued / paused / rejected). */
    suspend fun unsent(): List<OutboxEntity> = dao.unsent()

    /** Drops every undelivered entry (and its local photo files). */
    suspend fun deleteUnsent() {
        dao.unsent().forEach(cleanup)
        dao.deleteUnsent()
    }

    /** After a successful login/session check: paused entries continue. */
    suspend fun resumeAfterLogin() { dao.resumePaused(); scheduler.schedule() }

    suspend fun get(id: String) = dao.get(id)
    val active = dao.observeActive()
    val recentDone = dao.observeRecentDone()
    val queuedCount = dao.observeQueuedCount()
    val failedCount = dao.observeFailedCount()
}

interface OutboxScheduler { fun schedule() }

class WorkManagerScheduler(private val context: Context) : OutboxScheduler {
    override fun schedule() {
        val req = OneTimeWorkRequestBuilder<OutboxWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(UNIQUE, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }
    companion object { const val UNIQUE = "qurai-outbox" }
}

@EntryPoint
@InstallIn(SingletonComponent::class)
interface OutboxEntryPoint {
    fun processor(): OutboxProcessor
}

class OutboxWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val processor = EntryPointAccessors.fromApplication(applicationContext, OutboxEntryPoint::class.java).processor()
        return when (processor.drain()) {
            DrainResult.IDLE, DrainResult.NEEDS_LOGIN -> Result.success()
            DrainResult.RETRY_LATER -> Result.retry()
        }
    }
}
