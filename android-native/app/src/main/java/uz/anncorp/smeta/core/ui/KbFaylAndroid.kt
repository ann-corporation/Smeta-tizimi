package uz.anncorp.smeta.core.ui

import android.Manifest
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.FileProvider
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import uz.anncorp.qurai.ui.kabinet.KbFayl
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.EvidenceUploader
import uz.anncorp.smeta.core.data.UPLOAD_MAX_BYTES
import uz.anncorp.smeta.core.data.UploadResult
import uz.anncorp.smeta.core.media.PhotoProcessor
import uz.anncorp.smeta.core.media.yuklanadiganFayl
import java.io.File

/**
 * Android: ui-common `KbFayl` uchun fayl tanlagich (SAF `GetContent`) va kamera (`TakePicture`, kesh `webup` + FileProvider), yuklash esa sayt bilan bir xil yo'l
 * (`EvidenceUploader.uploadTyped` -> `/api/mobil/yukla`) saytdagi `turi` bilan. Natija: hujjat id.
 */
@Composable
fun rememberKbFayl(companyId: Long?, api: BffApi): KbFayl? {
    val ctx = LocalContext.current
    val kutish = remember { arrayOfNulls<CompletableDeferred<Uri?>>(1) }
    val kamYol = remember { arrayOfNulls<File>(1) }
    val kamIzn = remember { arrayOfNulls<CompletableDeferred<Boolean>>(1) }
    val tanlash = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri -> kutish[0]?.complete(uri); kutish[0] = null }
    val suratga = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val f = kamYol[0]
        kutish[0]?.complete(if (ok && f != null) FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f) else null); kutish[0] = null
    }
    val ruxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> kamIzn[0]?.complete(ok); kamIzn[0] = null }
    if (companyId == null) return null
    return remember(companyId, api) {
        val up = EvidenceUploader(api)
        object : KbFayl {
            override val kameraBor: Boolean = true
            override suspend fun tanlaVaYukla(obyektId: Long, turi: String, kamera: Boolean): KOut<Long>? {
                val d = CompletableDeferred<Uri?>()
                if (kamera) {
                    val iz = CompletableDeferred<Boolean>()
                    kamIzn[0] = iz
                    ruxsat.launch(Manifest.permission.CAMERA)
                    if (!iz.await()) return KOut.Fail(KFail.OTHER, null, "Kameraga ruxsat berilmagan.")
                    val dir = File(ctx.cacheDir, "webup").also { it.mkdirs() }
                    val f = File(dir, "kb-" + System.currentTimeMillis() + ".jpg")
                    kamYol[0] = f
                    kutish[0] = d
                    suratga.launch(FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f))
                } else {
                    kutish[0] = d
                    tanlash.launch("*/*")
                }
                val uri = d.await() ?: return null
                val (nomi, mime) = withContext(Dispatchers.IO) {
                    runCatching {
                        val n = ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
                        (n ?: "fayl") to ctx.contentResolver.getType(uri)
                    }.getOrDefault("fayl" to null)
                }
                // Camera photos are far bigger than the upload limit: images go re-encoded (downscaled, no EXIF), documents as they are.
                val oqildi = yuklanadiganFayl(
                    nomi, mime, UPLOAD_MAX_BYTES,
                    kichraytir = { runCatching { PhotoProcessor(ctx).process(uri)?.jpeg }.getOrNull() },
                    xom = { withContext(Dispatchers.IO) { runCatching { ctx.contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull() } },
                ) ?: return KOut.Fail(KFail.OTHER, null, "Faylni o'qib bo'lmadi yoki 12 MB dan katta.")
                return when (val r = up.uploadTyped(companyId, obyektId, turi, oqildi.first, oqildi.second)) {
                    is UploadResult.Done -> KOut.Ok(r.documentId)
                    is UploadResult.Error -> KOut.Fail(KFail.OTHER, null, r.message)
                }
            }
        }
    }
}
