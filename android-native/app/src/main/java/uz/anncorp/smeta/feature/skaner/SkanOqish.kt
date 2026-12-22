package uz.anncorp.smeta.feature.skaner

import android.graphics.BitmapFactory
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import uz.anncorp.smeta.core.skaner.quraiQrHavola
import uz.anncorp.smeta.core.skaner.skanMaydonlari
import java.io.File
import kotlin.coroutines.resume

private suspend fun <T> com.google.android.gms.tasks.Task<T>.natija(): T? = suspendCancellableCoroutine { c ->
    addOnSuccessListener { c.resume(it) }
    addOnFailureListener { c.resume(null) }
    addOnCanceledListener { c.resume(null) }
}

/**
 * On-device reading of a scan: text of the first page (Latin script only: ML Kit has no Cyrillic model) and a QURAI verification
 * QR on any of the first pages. Failure (model not downloaded yet, no Play services) simply leaves the fields empty.
 */
suspend fun skanOqi(q: SkanQoralama, bet: (String) -> File, base: String): SkanQoralama = withContext(Dispatchers.Default) {
    var matn = q.matn
    var qr = q.qr
    runCatching {
        q.betlar.take(3).forEachIndexed { i, nom ->
            val bm = BitmapFactory.decodeFile(bet(nom).absolutePath) ?: return@forEachIndexed
            val img = InputImage.fromBitmap(bm, 0)
            if (i == 0) {
                val r = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
                matn = r.process(img).natija()?.text.orEmpty().take(4000)
                r.close()
            }
            if (qr == null) {
                val s = BarcodeScanning.getClient()
                qr = s.process(img).natija()?.firstNotNullOfOrNull { quraiQrHavola(it.rawValue, base) }
                s.close()
            }
            bm.recycle()
        }
    }
    val m = skanMaydonlari(matn)
    q.copy(matn = matn, qr = qr, raqam = q.raqam ?: m.raqam, sana = q.sana ?: m.sana, yetkazuvchi = q.yetkazuvchi ?: m.yetkazuvchi)
}
