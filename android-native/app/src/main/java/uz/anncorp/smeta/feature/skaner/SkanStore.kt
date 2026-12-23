package uz.anncorp.smeta.feature.skaner

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.sha256Hex
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.media.ImageMath
import uz.anncorp.smeta.core.media.PhotoProcessor
import uz.anncorp.smeta.core.skaner.KIND_SKAN
import uz.anncorp.smeta.core.skaner.SkanBet
import uz.anncorp.smeta.core.skaner.SkanFayl
import uz.anncorp.smeta.core.skaner.SkanIsh
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanMaydon
import uz.anncorp.smeta.core.skaner.skanIshOqi
import uz.anncorp.smeta.core.skaner.skanPdf
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.LocalDate
import java.util.UUID

/** Most pages of one document; keeps the PDF under the 12 MB upload limit with readable pages. */
const val SKAN_BET_MAX = 20
/** A warehouse receipt links its pages as photo evidence; more pages than this are only in the PDF. */
private const val KIRIM_BET_MAX = 10
private const val PDF_BUDJET = 11 * 1024 * 1024

/** A scan waiting in the «Skanerlar» tray: files stay in app-private storage (never backed up) until it is sent or deleted. */
@Serializable
data class SkanQoralama(
    val id: String,
    val companyId: Long,
    val yaratildi: Long,
    val nom: String,
    val betlar: List<String>,
    val matn: String = "",
    val raqam: String? = null,
    val sana: String? = null,
    val yetkazuvchi: String? = null,
    /** Verification link of a QURAI document QR found on a page. */
    val qr: String? = null,
) {
    val maydon get() = SkanMaydon(raqam, sana, yetkazuvchi)
}

class SkanStore(private val context: Context, private val now: () -> Long = System::currentTimeMillis) {
    private val json = Json { ignoreUnknownKeys = true }
    private val tray = File(ildiz(context), "tray")
    private val navbat = File(ildiz(context), "navbat")
    private val photos = PhotoProcessor(context)

    fun bet(q: SkanQoralama, nom: String) = File(File(tray, q.id), nom)

    suspend fun royxat(companyId: Long): List<SkanQoralama> = withContext(Dispatchers.IO) {
        tray.listFiles().orEmpty()
            .mapNotNull { d -> runCatching { json.decodeFromString(SkanQoralama.serializer(), File(d, "meta.json").readText()) }.getOrNull() }
            .filter { it.companyId == companyId }.sortedByDescending { it.yaratildi }
    }

    suspend fun saqla(q: SkanQoralama) = withContext(Dispatchers.IO) {
        val d = File(tray, q.id).apply { mkdirs() }
        File(d, "meta.json").writeText(json.encodeToString(SkanQoralama.serializer(), q))
    }

    suspend fun ochir(q: SkanQoralama) = withContext(Dispatchers.IO) { File(tray, q.id).deleteRecursively(); Unit }

    /** Page images from the document scanner or the camera: orientation applied, downscaled, metadata dropped. */
    suspend fun qosh(companyId: Long, q: SkanQoralama?, nom: String, uris: List<Uri>): SkanQoralama? {
        val base = q ?: SkanQoralama(UUID.randomUUID().toString(), companyId, now(), nom, emptyList())
        val joy = SKAN_BET_MAX - base.betlar.size
        val budjet = PDF_BUDJET / (base.betlar.size + uris.size.coerceAtMost(joy)).coerceAtLeast(1)
        val yangi = uris.take(joy).mapNotNull { u ->
            val p = photos.process(u, budjet) ?: return@mapNotNull null
            val f = "bet-${UUID.randomUUID().toString().take(8)}.jpg"
            withContext(Dispatchers.IO) { File(tray, base.id).mkdirs(); File(File(tray, base.id), f).writeBytes(p.jpeg) }
            f
        }
        if (yangi.isEmpty()) return q
        return base.copy(betlar = base.betlar + yangi).also { saqla(it) }
    }

    /** Rewrites one page after a crop / contrast change; a new file name so that no stale thumbnail is shown. */
    suspend fun almashtir(q: SkanQoralama, i: Int, bitmap: Bitmap): SkanQoralama = withContext(Dispatchers.IO) {
        val f = "bet-${UUID.randomUUID().toString().take(8)}.jpg"
        val jpeg = ImageMath.encodeWithin(PDF_BUDJET / q.betlar.size.coerceAtLeast(1)) { s ->
            ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.JPEG, s, it) }.toByteArray()
        }
        bet(q, f).writeBytes(jpeg)
        bet(q, q.betlar[i]).delete()
        q.copy(betlar = q.betlar.toMutableList().also { it[i] = f })
    }.also { saqla(it) }

    suspend fun betOchir(q: SkanQoralama, i: Int): SkanQoralama? {
        bet(q, q.betlar[i]).delete()
        val qoldi = q.betlar.filterIndexed { k, _ -> k != i }
        if (qoldi.isEmpty()) { ochir(q); return null }
        return q.copy(betlar = qoldi).also { saqla(it) }
    }

    /** Page files of one scan in bytes (the PDF is these images plus a small frame). */
    suspend fun hajm(q: SkanQoralama): Long = withContext(Dispatchers.IO) { q.betlar.sumOf { bet(q, it).length() } }

    /** The PDF of the pages in their current order. */
    suspend fun pdf(q: SkanQoralama): ByteArray? = withContext(Dispatchers.IO) {
        val betlar = q.betlar.mapNotNull { n ->
            val b = runCatching { bet(q, n).readBytes() }.getOrNull() ?: return@mapNotNull null
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(b, 0, b.size, o)
            if (o.outWidth <= 0 || o.outHeight <= 0) null else SkanBet(b, o.outWidth, o.outHeight)
        }
        if (betlar.size != q.betlar.size) null else skanPdf(betlar)
    }

    /**
     * Moves a tray scan into the outbox. The files are copied next to the job first, so the tray entry is removed only after the
     * job holds everything it needs. Returns false when the pages cannot be read.
     */
    suspend fun navbatga(
        q: SkanQoralama, outbox: OutboxRepository, obyektId: Long?, obyektNom: String,
        manzil: SkanManzil, manzilId: Long? = null, suhbat: String? = null, izoh: String? = null,
    ): Boolean {
        val id = UUID.randomUUID().toString()
        val bytes = pdf(q) ?: return false
        val ish = withContext(Dispatchers.IO) {
            val d = File(navbat, id).apply { mkdirs() }
            val pdf = File(d, "skan.pdf").apply { writeBytes(bytes) }
            val betlar = if (manzil != SkanManzil.KIRIM) emptyList() else q.betlar.take(KIRIM_BET_MAX).mapIndexed { i, n ->
                val b = bet(q, n).readBytes()
                SkanFayl(File(d, "bet-$i.jpg").apply { writeBytes(b) }.absolutePath, sha256Hex(b))
            }
            SkanIsh(q.companyId, obyektId, manzil, manzilId, suhbat, q.nom, SkanFayl(pdf.absolutePath, sha256Hex(bytes)), betlar,
                q.sana ?: LocalDate.now().toString(), izoh)
        }
        outbox.enqueue(OutboxEntity(id, KIND_SKAN, ish.json(), obyektId ?: 0L, obyektNom, q.betlar.size, OutboxState.PENDING, 0, null, null, now()))
        ochir(q)
        return true
    }

    companion object {
        private fun ildiz(context: Context) = File(context.noBackupFilesDir, Demo.scoped(context, "skaner"))

        /** Sign-out: the tray belongs to the signed-in person. Queued (unsent) jobs keep their files, like queued photos. */
        fun tozala(context: Context) { runCatching { File(ildiz(context), "tray").deleteRecursively() } }

        fun cleanup(e: OutboxEntity) {
            if (e.kind != KIND_SKAN) return
            val ish = skanIshOqi(e.payloadJson) ?: return
            runCatching { File(ish.pdf.yol).parentFile?.deleteRecursively() }
        }
    }
}

/** Straightens the four chosen corners (top-left, top-right, bottom-right, bottom-left, in bitmap pixels) into a rectangle. */
fun perspektiva(src: Bitmap, b: FloatArray): Bitmap {
    fun uz(a: Int, c: Int) = kotlin.math.hypot(b[a] - b[c], b[a + 1] - b[c + 1])
    val w = maxOf(uz(0, 2), uz(6, 4)).toInt().coerceIn(1, 2400)
    val h = maxOf(uz(0, 6), uz(2, 4)).toInt().coerceIn(1, 2400)
    val m = Matrix().apply { setPolyToPoly(b, 0, floatArrayOf(0f, 0f, w.toFloat(), 0f, w.toFloat(), h.toFloat(), 0f, h.toFloat()), 0, 4) }
    return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also {
        Canvas(it).apply { drawColor(android.graphics.Color.WHITE); drawBitmap(src, m, Paint(Paint.FILTER_BITMAP_FLAG)) }
    }
}

/** «Tiniqlashtirish»: greyscale with stronger contrast. */
fun tiniq(src: Bitmap): Bitmap {
    val kulrang = ColorMatrix().apply { setSaturation(0f) }
    val k = 1.35f
    val s = (1 - k) * 128f
    kulrang.postConcat(ColorMatrix(floatArrayOf(k, 0f, 0f, 0f, s, 0f, k, 0f, 0f, s, 0f, 0f, k, 0f, s, 0f, 0f, 0f, 1f, 0f)))
    return Bitmap.createBitmap(src.width, src.height, Bitmap.Config.ARGB_8888).also {
        Canvas(it).drawBitmap(src, 0f, 0f, Paint().apply { colorFilter = ColorMatrixColorFilter(kulrang) })
    }
}
