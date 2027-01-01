package uz.anncorp.smeta.core.skaner

import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.RetryLimits
import uz.anncorp.smeta.core.data.SecretCipher
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/*
 * Durable file-send queue (Windows): a confirmed send survives closing the app or losing the network. One folder per job, everything
 * encrypted at rest; the job id stays the idempotency key, so a retry resumes and never creates a second document. A job belongs to the
 * device credential it was created under and to the person who queued it: another person's sign-in neither sees nor sends it, the same
 * person's next sign-in does.
 */

@Serializable
data class SkanNavbatYozuv(
    val id: String, val egasi: String, val kompaniyaId: Long, val sarlavha: String, val payload: String, val yaratildi: Long,
    /** null = waiting (sends by itself). Set = the server refused: only the user may retry or delete it. */
    val rad: String? = null,
    /** Failed automatic-retry attempts, for the shared [RetryLimits] cap. */
    val urinish: Int = 0,
    /** The person who queued it: after an expired sign-in the device id is new, the person is the same. Null = queued before this field existed. */
    val kim: Long? = null,
)

/** Retry by itself: no network, server trouble, rate limit, expired sign-in. Everything else needs the user. */
fun skanKutadimi(r: ApiResult): Boolean = r.status == 0 || r.status == 401 || r.status == 408 || r.status == 429 || r.status >= 500

/** Parked after the shared retry cap: only the user may send it again or delete it. */
const val URINISH_TUGADI = "URINISH_TUGADI"

class SkanNavbat(private val papka: File, private val cipher: SecretCipher, private val soat: () -> Long = System::currentTimeMillis, private val kim: () -> Long? = { null }, private val egasi: () -> String?) {
    private val json = Json { ignoreUnknownKeys = true }
    private val qulf = Mutex()

    private fun jobPapka(id: String) = File(papka, id.also { require(Regex("[A-Za-z0-9-]{8,64}").matches(it)) })

    private fun yoz(f: File, bytes: ByteArray) {
        val tmp = File(f.parentFile, f.name + ".tmp")
        tmp.writeBytes(cipher.encrypt(bytes))
        Files.move(tmp.toPath(), f.toPath(), StandardCopyOption.REPLACE_EXISTING)
    }

    private fun saqla(y: SkanNavbatYozuv) = yoz(File(jobPapka(y.id), "ish.bin"), json.encodeToString(SkanNavbatYozuv.serializer(), y).toByteArray())

    /** Stores one file of a job (encrypted) and returns its reference for the payload; the hash is of the real content. */
    fun fayl(id: String, nom: String, bytes: ByteArray): SkanFayl {
        val d = jobPapka(id).apply { mkdirs() }
        val f = File(d, nom)
        yoz(f, bytes)
        return SkanFayl(f.absolutePath, uz.anncorp.smeta.core.data.sha256Hex(bytes))
    }

    /** null = not a file of this queue, missing or unreadable. */
    fun oqi(yol: String): ByteArray? = runCatching {
        val f = File(yol).canonicalFile
        require(f.path.startsWith(papka.canonicalPath + File.separator))
        cipher.decrypt(f.readBytes())
    }.getOrNull()

    /** false = no signed-in device: nothing was queued. */
    fun qosh(id: String, sarlavha: String, ish: SkanIsh, vaqt: Long = System.currentTimeMillis()): Boolean {
        val e = egasi() ?: return false
        jobPapka(id).mkdirs()
        saqla(SkanNavbatYozuv(id, e, ish.kompaniyaId, sarlavha, ish.json(), vaqt, kim = kim()))
        return true
    }

    private fun oqiYozuv(d: File): SkanNavbatYozuv? = runCatching {
        json.decodeFromString(SkanNavbatYozuv.serializer(), String(cipher.decrypt(File(d, "ish.bin").readBytes())))
    }.getOrNull()

    fun royxat(): List<SkanNavbatYozuv> {
        val e = egasi() ?: return emptyList()
        val k = kim()
        return papka.listFiles().orEmpty().filter { it.isDirectory }.mapNotNull(::oqiYozuv).filter { it.egasi == e || (k != null && it.kim == k) }.sortedBy { it.yaratildi }
    }

    fun ochir(id: String) { jobPapka(id).deleteRecursively() }

    /**
     * Sends one job. [yuborish] gets the current payload and a callback that records progress (so a retry resumes). Success removes the
     * job. null = the job is gone (already sent by the automatic pass or deleted).
     */
    suspend fun yubor(id: String, yuborish: suspend (payload: String, saqlaPayload: (String) -> Unit) -> ApiResult): ApiResult? = qulf.withLock {
        var y = royxat().firstOrNull { it.id == id } ?: return@withLock null
        val r = yuborish(y.payload) { p -> y = y.copy(payload = p); saqla(y) }
        if (r.ok) ochir(id)
        else {
            // A manual retry of a parked job starts a fresh count.
            val n = (if (y.rad == URINISH_TUGADI) 0 else y.urinish) + 1
            val tugadi = skanKutadimi(r) && r.status != 401 && RetryLimits.exhausted(r.status == 0, n, soat() - y.yaratildi)
            saqla(y.copy(urinish = n, rad = if (tugadi) URINISH_TUGADI else if (skanKutadimi(r)) null else (r.code ?: "HTTP ${r.status}")))
        }
        r
    }

    /** The automatic pass: every waiting job once, oldest first; stops at the first network/server trouble. Returns how many were sent. */
    suspend fun hammasi(yuborish: suspend (id: String, payload: String, saqlaPayload: (String) -> Unit) -> ApiResult): Int {
        var n = 0
        for (y in royxat().filter { it.rad == null }) {
            val r = yubor(y.id) { p, s -> yuborish(y.id, p, s) } ?: continue
            if (r.ok) n++ else if (skanKutadimi(r)) break
        }
        return n
    }
}
