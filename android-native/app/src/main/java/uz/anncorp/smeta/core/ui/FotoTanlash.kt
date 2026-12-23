package uz.anncorp.smeta.core.ui

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import uz.anncorp.qurai.ui.screens.QDiskChoiceDialog
import uz.anncorp.smeta.R
import java.io.File

/**
 * «Add photo»: always asks Camera or Gallery (never the document scanner). Returns the function to call on tap. [onUri] gets the picture and is
 * not called when the person cancels; a missing camera permission or camera app is said out loud. The gallery needs no permission.
 * The camera file name survives an activity restart (low memory while the camera app is open).
 */
@Composable
fun rememberFotoTanlash(prefiks: String, onUri: (Uri) -> Unit): () -> Unit {
    val ctx = LocalContext.current
    var ochiq by rememberSaveable { mutableStateOf(false) }
    var fayl by rememberSaveable { mutableStateOf<String?>(null) }
    val galereya = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let(onUri) }
    val kamera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val f = fayl?.let(::File)
        fayl = null
        if (ok && f != null) onUri(FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f))
    }
    fun kameraOch() {
        val f = File(File(ctx.cacheDir, "webup").apply { mkdirs() }, prefiks + "-" + System.currentTimeMillis() + ".jpg")
        fayl = f.absolutePath
        runCatching { kamera.launch(FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)) }
            .onFailure { Toast.makeText(ctx, R.string.foto_kamera_yoq, Toast.LENGTH_LONG).show() }
    }
    val ruxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ha ->
        if (ha) kameraOch() else Toast.makeText(ctx, R.string.foto_kamera_ruxsat, Toast.LENGTH_LONG).show()
    }
    if (ochiq) QDiskChoiceDialog(
        stringResource(R.string.qa2_add_photo), listOf(1L to stringResource(R.string.qa4_disk_camera), 2L to stringResource(R.string.qa4_disk_gallery)), stringResource(R.string.qa4_disk_cancel),
        { id ->
            ochiq = false
            when {
                id == 2L -> galereya.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED -> kameraOch()
                else -> ruxsat.launch(Manifest.permission.CAMERA)
            }
        },
        { ochiq = false },
    )
    return { ochiq = true }
}
