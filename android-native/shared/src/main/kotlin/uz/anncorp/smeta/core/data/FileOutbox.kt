package uz.anncorp.smeta.core.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.db.OutboxState
import java.io.File
import java.io.FileOutputStream
import java.nio.channels.FileChannel
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.nio.file.StandardOpenOption

/** The queue file cannot be used right now (no signed-in device, unreadable / foreign / oversized file). Nothing is deleted when this is thrown. */
class OutboxUnavailable(message: String, cause: Throwable? = null) : Exception(message, cause)

@Serializable
private data class StoredOutbox(val version: Int, val device: String, val rows: List<OutboxRow>)

/**
 * Durable write queue for the Windows app: ONE encrypted file per device credential (`<device>.bin`, encrypted with the same [SecretCipher] as the
 * token store and the read cache, i.e. DPAPI on Windows). Never stores the bearer. Every change is an atomic replace (temp file + fsync + move) under an
 * in-process mutex and a cross-process file lock, so a crash or a second Windows instance cannot lose or double an entry.
 * A file that cannot be decrypted/parsed is NEVER overwritten or dropped: operations fail with [OutboxUnavailable] and the file stays for support.
 */
class FileOutboxStore(
    private val directory: File,
    private val cipher: SecretCipher,
    private val json: Json,
    private val credential: () -> String?,
) : OutboxStore {
    private val mutex = Mutex()

    private fun device(): String {
        val d = credential()
        if (d == null || !DEVICE.matches(d)) throw OutboxUnavailable("no signed-in device")
        return d
    }

    private fun load(file: File, device: String): List<OutboxRow> {
        if (!file.exists()) return emptyList()
        try {
            if (file.length() !in 1..MAX_BYTES) throw OutboxUnavailable("queue file size ${file.length()}")
            val stored = json.decodeFromString(StoredOutbox.serializer(), cipher.decrypt(file.readBytes()).decodeToString())
            if (stored.device != device) throw OutboxUnavailable("queue file belongs to another device")
            return stored.rows
        } catch (e: OutboxUnavailable) { throw e } catch (e: Exception) { throw OutboxUnavailable("queue file unreadable", e) }
    }

    private fun persist(file: File, device: String, rows: List<OutboxRow>) {
        val data = cipher.encrypt(json.encodeToString(StoredOutbox.serializer(), StoredOutbox(1, device, rows)).encodeToByteArray())
        if (data.size.toLong() > MAX_BYTES) throw OutboxUnavailable("queue file too large")
        val temp = File.createTempFile("outbox-", ".tmp", directory)
        try {
            FileOutputStream(temp).use { it.write(data); it.fd.sync() }
            Files.move(temp.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
        } finally { temp.delete() }
    }

    /** Runs [action] on the current rows under both locks; a non-null result of [action] replaces the stored rows. */
    private suspend fun <T> tx(action: (List<OutboxRow>) -> Pair<List<OutboxRow>?, T>): T = withContext(Dispatchers.IO) {
        mutex.withLock {
          try {
            val dev = device()
            try { check(directory.isDirectory || directory.mkdirs()) } catch (e: Exception) { throw OutboxUnavailable("queue directory", e) }
            FileChannel.open(File(directory, "$dev.lock").toPath(), StandardOpenOption.CREATE, StandardOpenOption.WRITE).use { ch ->
                ch.lock().use {
                    val file = File(directory, "$dev.bin")
                    val (next, result) = action(load(file, dev))
                    if (next != null) persist(file, dev, next)
                    result
                }
            }
          } catch (e: OutboxUnavailable) { throw e } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { throw OutboxUnavailable("queue io: ${e.message}", e) }
        }
    }

    /** Every row (also DONE ones kept for the history), oldest first. */
    suspend fun all(): List<OutboxRow> = tx { null to it.sortedWith(ORDER) }

    /** Adds [row]; false when this operation id is already queued (a duplicate replay): nothing new is created. */
    suspend fun insertIgnore(row: OutboxRow): Boolean = tx { rows -> if (rows.any { it.id == row.id }) null to false else (rows + row) to true }

    /** FAILED -> PENDING (user pressed retry). */
    suspend fun retry(id: String): Boolean = tx { rows ->
        val cur = rows.firstOrNull { it.id == id }
        if (cur == null || cur.state != OutboxState.FAILED) null to false
        else rows.map { if (it.id == id) it.copy(state = OutboxState.PENDING, lastError = null) else it } to true
    }

    /** Explicit user action only: removes an undelivered (not DONE) entry. */
    suspend fun discard(id: String): Boolean = tx { rows ->
        if (rows.none { it.id == id && it.state != OutboxState.DONE }) null to false else rows.filterNot { it.id == id } to true
    }

    suspend fun resumePaused() = tx { rows -> rows.map { if (it.state == OutboxState.PAUSED) it.copy(state = OutboxState.PENDING) else it } to Unit }

    override suspend fun nextPending(): OutboxRow? = tx { rows -> null to rows.filter { it.state == OutboxState.PENDING }.minWithOrNull(ORDER) }
    override suspend fun get(id: String): OutboxRow? = tx { rows -> null to rows.firstOrNull { it.id == id } }
    /**
     * Updates a stored row; a row that is no longer here is NOT brought back: the user discarded it while it was being sent, or another sign-in's file is
     * open by now (the entry then stays in its own file and is replayed under its own operation id).
     */
    override suspend fun upsert(row: OutboxRow) = tx { rows -> (if (rows.none { it.id == row.id }) null else rows.filter { it.id != row.id } + row) to Unit }
    override suspend fun pauseAllPending() = tx { rows -> rows.map { if (it.state == OutboxState.PENDING) it.copy(state = OutboxState.PAUSED) else it } to Unit }
    override suspend fun purgeDoneBefore(before: Long) = tx { rows ->
        val kept = rows.filterNot { it.state == OutboxState.DONE && it.createdAt < before }
        (if (kept.size == rows.size) null else kept) to Unit
    }

    /**
     * Every sign-in gets a new device id, so the entries a person could not send before an expired sign-in (or a sign-out) sit in a file of their old
     * device. This moves them here: only entries that carry [who] as their owner ([egaBilan]); another person's entries stay where they are. An entry is
     * first written here, then removed there, so a crash in between leaves two copies of ONE operation id, never none. Returns how many were moved.
     */
    suspend fun takeOver(who: Long): Int = withContext(Dispatchers.IO) {
        val own = device()
        var moved = 0
        for (f in directory.listFiles().orEmpty().filter { it.extension == "bin" && DEVICE.matches(it.nameWithoutExtension) && it.nameWithoutExtension != own }) {
            val dev = f.nameWithoutExtension
            // An unreadable file is kept for support.
            val theirs = try { locked(dev) { load(f, dev).filter { it.state != OutboxState.DONE && owner(it) == who } } } catch (e: OutboxUnavailable) { continue }
            if (theirs.isEmpty()) continue
            val ids = theirs.map { it.id }.toSet()
            tx { rows -> (rows + theirs.filter { t -> rows.none { it.id == t.id } }) to Unit }
            locked(dev) { persist(f, dev, load(f, dev).filter { it.id !in ids }) }
            moved += theirs.size
        }
        moved
    }

    private fun owner(r: OutboxRow): Long? = runCatching { egasi(json.parseToJsonElement(r.payloadJson)) }.getOrNull()

    private fun <T> locked(device: String, action: () -> T): T = try {
        FileChannel.open(File(directory, "$device.lock").toPath(), StandardOpenOption.CREATE, StandardOpenOption.WRITE).use { ch -> ch.lock().use { action() } }
    } catch (e: OutboxUnavailable) { throw e } catch (e: Exception) { throw OutboxUnavailable("queue io: ${e.message}", e) }

    companion object {
        private val DEVICE = Regex("^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$", RegexOption.IGNORE_CASE)
        private const val MAX_BYTES = 4_000_000L
        private val ORDER = compareBy<OutboxRow>({ it.createdAt }, { it.id })
    }
}
