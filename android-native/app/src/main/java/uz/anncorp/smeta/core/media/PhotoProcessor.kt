package uz.anncorp.smeta.core.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/**
 * A photo ready for the outbox: re-encoded JPEG (no EXIF), its hash, the optional position taken from the source EXIF and
 * [sana] — the day the shot was taken by the source EXIF `DateTimeOriginal` (null when absent or in the future; then «today» is used).
 */
class ProcessedPhoto(val jpeg: ByteArray, val width: Int, val height: Int, val sha256: String, val lat: Double?, val lng: Double?, val sana: java.time.LocalDate? = null)

/**
 * Width and height of an image without loading it; null = no file or not an image. With `inJustDecodeBounds` the decoder ALWAYS returns null
 * and only fills the options, so its return value says nothing: reading that null as a failure refused every photo of the app (until 0.4.0).
 */
internal fun rasmOlchami(och: () -> java.io.InputStream?, dekod: (java.io.InputStream, BitmapFactory.Options) -> Any?): Pair<Int, Int>? {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    val oqim = och() ?: return null
    oqim.use { dekod(it, o) }
    return if (o.outWidth > 0 && o.outHeight > 0) o.outWidth to o.outHeight else null
}

/**
 * Camera or gallery image -> upload-ready JPEG: orientation applied to the pixels, downscaled to <= 2 MP, quality 85,
 * all metadata dropped (re-encoding writes none, [JpegExif.strip] re-checks). The position stored in the SOURCE (if any) is only
 * reported in [ProcessedPhoto.lat]/[ProcessedPhoto.lng]; the caller attaches it ONLY after an explicit user toggle, and then as
 * separate fields, never inside the file. A live position (location permission, asked only when the toggle is switched on) is added
 * by the photo screen the same way; the photo is sent without any position when the person declines.
 */
class PhotoProcessor(private val context: Context) {
    /** [maxBytes]: upload ceiling of the target endpoint (default: the outbox photo cap; freight proof photos pass the 2 MiB cap of /api/yuk-dalil). */
    suspend fun process(uri: Uri, maxBytes: Int = uz.anncorp.smeta.core.data.PHOTO_MAX_UPLOAD_BYTES): ProcessedPhoto? = withContext(Dispatchers.IO) {
        val cr = context.contentResolver
        val (eni, boyi) = rasmOlchami({ cr.openInputStream(uri) }) { s, o -> BitmapFactory.decodeStream(s, null, o) } ?: return@withContext null
        val opts = BitmapFactory.Options().apply { inSampleSize = ImageMath.sampleSize(eni, boyi) }
        val decoded = cr.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) } ?: return@withContext null

        var orientation = ExifInterface.ORIENTATION_NORMAL
        var lat: Double? = null; var lng: Double? = null; var vaqt: String? = null
        runCatching {
            cr.openInputStream(uri)?.use { s ->
                val exif = ExifInterface(s)
                orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
                val ll = FloatArray(2); if (exif.getLatLong(ll)) { lat = ll[0].toDouble(); lng = ll[1].toDouble() }
                vaqt = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL) ?: exif.getAttribute(ExifInterface.TAG_DATETIME)
            }
        }
        val sana = uz.anncorp.smeta.feature.maydon.exifSana(vaqt, java.time.LocalDate.now(java.time.ZoneId.of("Asia/Tashkent")))

        val rot = ImageMath.rotationFor(orientation)
        val (tw, th) = ImageMath.scaledSize(if (rot % 180 == 0) decoded.width else decoded.height, if (rot % 180 == 0) decoded.height else decoded.width)
        val m = Matrix().apply {
            if (rot != 0) postRotate(rot.toFloat())
            val rw = if (rot % 180 == 0) decoded.width else decoded.height
            if (rw > 0 && tw != rw) { val s = tw.toFloat() / rw; postScale(s, s) }
        }
        val out = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, m, true)
        if (out !== decoded) decoded.recycle()
        // Quality 85 normally fits far below the ceiling; a detailed scene steps the quality down until it does.
        val encoded = ImageMath.encodeWithin(maxBytes) { q -> ByteArrayOutputStream().also { out.compress(Bitmap.CompressFormat.JPEG, q, it) }.toByteArray() }
        val w = out.width; val h = out.height
        out.recycle()
        val clean = JpegExif.strip(encoded)
        ProcessedPhoto(clean, w, h, ImageMath.sha256Hex(clean), lat, lng, sana)
    }
}
