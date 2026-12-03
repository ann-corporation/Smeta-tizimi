package uz.anncorp.smeta.core.demo

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import uz.anncorp.smeta.core.data.KIND_PHOTO
import uz.anncorp.smeta.core.data.PhotoJob
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.media.ImageMath
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * Demo data for the offline photo queue (screen "Foto navbati"), kept apart from [Demo] so the demo fixture file stays untouched:
 * two photos waiting, one rejected with a retryable reason (network), one rejected with a permanent one (local file missing: retry fails
 * again, the user discards it), one already delivered. Real small JPEGs are generated into the demo photo directory, so "Qayta yuborish"
 * (answered by the demo API) really uploads, deletes the local file and moves the entry to "Yuborildi".
 */
object DemoFoto {
    private fun id(n: Int) = "00000000-0000-4000-8000-0000000000f$n"

    suspend fun seed(context: Context, db: AppDb) {
        if (!Demo.enabled(context)) return
        val dao = db.outbox()
        if (dao.get(id(1)) != null) return
        val dir = File(context.noBackupFilesDir, Demo.scoped(context, "photos")).also { it.mkdirs() }
        val t = System.currentTimeMillis()
        fun jpeg(n: Int, color: Int): ByteArray {
            val bmp = Bitmap.createBitmap(640, 480, Bitmap.Config.ARGB_8888)
            val c = Canvas(bmp); c.drawColor(color)
            c.drawText("DEMO $n", 40f, 240f, Paint().apply { this.color = Color.WHITE; textSize = 96f })
            return ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.JPEG, 80, it) }.toByteArray().also { bmp.recycle() }
        }
        fun entry(n: Int, state: String, color: Int?, err: String?, ageMin: Int, qator: Long?, note: String): OutboxEntity {
            val bytes = if (color != null) jpeg(n, color) else ByteArray(0)
            val file = File(dir, id(n) + ".jpg")
            if (color != null && state != OutboxState.DONE) file.writeBytes(bytes)
            val sha = if (bytes.isNotEmpty()) ImageMath.sha256Hex(bytes) else "0".repeat(64)
            val job = PhotoJob(file.absolutePath, sha, if (bytes.isNotEmpty()) bytes.size else 250_000, 1, 101, qator, "2026-12-0$n", null, null, note)
            return OutboxEntity(id(n), KIND_PHOTO, job.toJson().toString(), 101, "Demo korpus A", 1, state, if (err != null) 2 else 0, err, null, t - ageMin * 60_000L)
        }
        dao.insertIgnore(entry(1, OutboxState.PENDING, Color.rgb(31, 111, 235), null, 30, 1002, "Poydevor armaturasi"))
        dao.insertIgnore(entry(2, OutboxState.PENDING, Color.rgb(46, 125, 50), null, 25, null, "Beton quyish"))
        dao.insertIgnore(entry(3, OutboxState.FAILED, Color.rgb(198, 40, 40), "network", 20, null, "Devor g'isht terish"))
        dao.insertIgnore(entry(4, OutboxState.FAILED, null, "FILE_MISSING", 15, null, "Fayl o'chib ketgan"))
        dao.insertIgnore(entry(5, OutboxState.DONE, null, null, 60, null, "Yuborilgan foto"))
    }
}
