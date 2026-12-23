package uz.anncorp.smeta.feature.foto

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.DOC_MAX_BYTES
import uz.anncorp.smeta.feature.common.docPath

/** Outcome of loading one picture. A failure is always a value the screen can draw — never a silent empty frame. */
sealed interface FotoNatija<out T> {
    data class Tayyor<T>(val rasm: T) : FotoNatija<T>
    /** [qaytaBoladi]: network / server hiccup — «retry» makes sense; false: no access, deleted or not a picture. */
    data class Xato(val qaytaBoladi: Boolean) : FotoNatija<Nothing>
}

/**
 * Pictures of protected documents (`/api/hujjat-ol`) for both apps. They go through [BffApi] (device token), not through a cookie, so an
 * image never depends on an embedded web session. At most [parallel] downloads at a time — a feed of 200 photos used to start 200 at once
 * and most of them timed out; a passing failure is asked once more; decoded thumbnails are kept in a small LRU.
 * [ochuvchi] decodes the bytes so that the longest side is about the given pixels; null = not a readable picture.
 */
class FotoYuklagich<T : Any>(
    private val api: BffApi, parallel: Int = 3, private val sigim: Int = 90, private val kutishMs: Long = 600,
    private val ochuvchi: (ByteArray, Int) -> T?,
) {
    private val navbat = Semaphore(parallel)
    private val kesh = object : LinkedHashMap<Long, T>(32, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<Long, T>?): Boolean = size > sigim
    }

    fun keshdan(documentId: Long): T? = synchronized(kesh) { kesh[documentId] }

    suspend fun kichik(documentId: Long): FotoNatija<T> {
        keshdan(documentId)?.let { return FotoNatija.Tayyor(it) }
        return ol(documentId, KICHIK_PX).also { if (it is FotoNatija.Tayyor) synchronized(kesh) { kesh[documentId] = it.rasm } }
    }

    /** Full-screen size; not cached (one large picture is on screen at a time). */
    suspend fun katta(documentId: Long): FotoNatija<T> = ol(documentId, KATTA_PX)

    private suspend fun ol(documentId: Long, px: Int): FotoNatija<T> = navbat.withPermit {
        var urinish = 0
        while (true) {
            val r = api.bffBytes(docPath(documentId), DOC_MAX_BYTES)
            val b = r.bytes
            if (r.ok && b != null) {
                val rasm = withContext(Dispatchers.Default) { runCatching { ochuvchi(b, px) }.getOrNull() }
                return@withPermit if (rasm != null) FotoNatija.Tayyor(rasm) else FotoNatija.Xato(false)
            }
            val vaqtincha = r.status == 0 || r.status == 429 || r.status >= 500
            if (!vaqtincha || urinish++ >= 1) return@withPermit FotoNatija.Xato(vaqtincha)
            delay(kutishMs)
        }
        @Suppress("UNREACHABLE_CODE") FotoNatija.Xato(true)
    }

    companion object {
        const val KICHIK_PX = 360
        const val KATTA_PX = 1600
    }
}
