package uz.anncorp.smeta.core.data

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import java.util.concurrent.TimeUnit

/*
 * Offline photo queue (ROADMAP "oflayn foto navbati"). The queue itself is the existing outbox (kind [KIND_PHOTO]): the JPEG sits in
 * app-private storage (noBackupFilesDir, never the gallery), the entry id is the client-generated operation id (a replay can not
 * duplicate), the sender is resumable ([PhotoSender]) and deletes the local file only after the server confirmed upload + link.
 * This file adds: the upload size ceiling, the battery-aware WorkManager schedule, a typed failure reason and the bulk actions the
 * queue screen needs. Nothing here touches OutboxProcessor / the generic scheduler.
 */

/** Largest JPEG the app will upload. The server hard limit is 12 MiB for the whole multipart body (MOBIL_YUKLA_MAX_BYTES). */
const val PHOTO_MAX_UPLOAD_BYTES = 8 * 1024 * 1024

enum class PhotoFailure { NONE, FILE_MISSING, FILE_CORRUPT, TOO_LARGE, BAD_PAYLOAD, NETWORK, SERVER, REJECTED }

/** Maps the machine reason stored in [OutboxEntity.lastError] to a failure the UI can translate. */
fun photoFailure(lastError: String?): PhotoFailure = when {
    lastError.isNullOrBlank() -> PhotoFailure.NONE
    lastError == "FILE_MISSING" -> PhotoFailure.FILE_MISSING
    lastError == "FILE_CORRUPT" -> PhotoFailure.FILE_CORRUPT
    lastError == "TOO_LARGE" || lastError == "BODY_TOO_LARGE" || lastError == "HTTP 413" -> PhotoFailure.TOO_LARGE
    lastError == "BAD_PAYLOAD" -> PhotoFailure.BAD_PAYLOAD
    lastError == "network" -> PhotoFailure.NETWORK
    lastError.startsWith("HTTP 5") || lastError == "HTTP 408" || lastError == "HTTP 429" -> PhotoFailure.SERVER
    else -> PhotoFailure.REJECTED
}

/** One row of the queue screen. */
data class PhotoQueueItem(
    val id: String, val state: String, val obyektNom: String, val file: String, val size: Int, val hasRow: Boolean, val naryad: Boolean,
    val note: String?, val attempts: Int, val failure: PhotoFailure, val rawReason: String?, val createdAt: Long,
)

fun toPhotoQueueItem(e: OutboxEntity): PhotoQueueItem? {
    if (e.kind != KIND_PHOTO) return null
    val j = parsePhotoJob(e.payloadJson) ?: return PhotoQueueItem(e.id, e.state, e.obyektNom, "", 0, false, false, null, e.attempts, PhotoFailure.BAD_PAYLOAD, e.lastError, e.createdAt)
    return PhotoQueueItem(e.id, e.state, e.obyektNom, j.file, j.size, j.qatorId != null, j.naryadId != null, j.izoh, e.attempts, photoFailure(e.lastError), e.lastError, e.createdAt)
}

/** Photos still to deliver or recently delivered, oldest first (the order they will be sent). */
fun photoQueueItems(entries: List<OutboxEntity>): List<PhotoQueueItem> = entries.mapNotNull(::toPhotoQueueItem).sortedBy { it.createdAt }

/** Bulk actions of the queue screen. [outbox] must be the repository whose cleanup removes the local file. */
class PhotoQueueActions(private val outbox: OutboxRepository, private val scheduler: OutboxScheduler) {
    /** Every rejected photo goes back to PENDING and the drain is scheduled. Returns how many were re-queued. */
    suspend fun retryAllFailed(): Int {
        val failed = outbox.unsent().filter { it.kind == KIND_PHOTO && it.state == OutboxState.FAILED }
        failed.forEach { outbox.retry(it.id) }
        scheduler.schedule()                       // also drains entries that are already PENDING
        return failed.size
    }

    suspend fun retry(id: String) = outbox.retry(id)

    /** Explicit user decision: drops one undelivered photo and its local file. Delivered entries are never touched. */
    suspend fun discard(id: String) = outbox.delete(id)

    /** Drops every rejected photo (and files); queued ones stay. */
    suspend fun discardFailed(): Int {
        val failed = outbox.unsent().filter { it.kind == KIND_PHOTO && it.state == OutboxState.FAILED }
        failed.forEach { outbox.delete(it.id) }
        return failed.size
    }
}

/** Photo drain: needs a network and a battery that is not low (the camera roll can be big). The user's "send now" uses the generic scheduler and ignores the battery rule. */
class PhotoWorkScheduler(private val context: Context) : OutboxScheduler {
    override fun schedule() {
        val req = OneTimeWorkRequestBuilder<OutboxWorker>()
            .setConstraints(photoConstraints())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(UNIQUE, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }
    companion object { const val UNIQUE = "qurai-foto-navbat" }
}

fun photoConstraints(): Constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build()
