package uz.anncorp.smeta.feature.aosr

import android.app.Application
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.launch
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.feature.home.brauzerdaOch
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import uz.anncorp.qurai.ui.aosr.AosrApi
import uz.anncorp.qurai.ui.aosr.AosrBolimi
import uz.anncorp.qurai.ui.aosr.AosrContext
import uz.anncorp.qurai.ui.aosr.AosrFayl
import uz.anncorp.qurai.ui.aosr.AosrObyekt
import uz.anncorp.qurai.ui.aosr.AosrUploader
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.EvidenceUploader
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.UPLOAD_MAX_BYTES
import uz.anncorp.smeta.core.data.UploadResult
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.docs.DocFiles
import uz.anncorp.smeta.feature.hub.uiLang
import java.util.UUID
import javax.inject.Inject

@HiltViewModel
class AosrViewModel @Inject constructor(val api: BffApi, val objects: ObjectsRepository, work: WorkContext, @Suppress("unused") app: Application) : ViewModel() {
    val place = work.current

    /** One-time signed link of a site page (/admin/...), same as the Kompaniya screen's «saytda» buttons. */
    fun ochVeb(path: String, och: (String) -> Unit) {
        viewModelScope.launch { och(SuhbatYol.imzoliUrl(api, path, path, BuildConfig.API_BASE_URL)) }
    }
}

/**
 * Android «AOSR»: the same screen as Windows and the site's `/admin/aosr` (ui-common `AosrBolimi`): register, create / edit from the done works, commission,
 * signature status, PDF / signed scan attachment (Android file picker, SAF), send to the customer. Online writes only; step-up = the app's existing confirm.
 */
@Composable
fun AosrScreen(onBack: () -> Unit, vm: AosrViewModel = hiltViewModel()) {
    val place by vm.place.collectAsStateWithLifecycle()
    val appCtx = LocalContext.current
    val lang = remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    var obyektlar by remember { mutableStateOf<List<AosrObyekt>?>(null) }
    val w: Workplace? = place
    LaunchedEffect(w?.companyId) {
        val p = w ?: return@LaunchedEffect
        obyektlar = vm.objects.observe(p.companyId).first().map { AosrObyekt(it.id, it.nom) }
        runCatching { vm.objects.refresh(p.companyId) }
        obyektlar = vm.objects.observe(p.companyId).first().map { AosrObyekt(it.id, it.nom) }
    }
    // SAF: a launcher result is handed back to the suspended `pickFile` of the shared screen.
    var pending by remember { mutableStateOf<CompletableDeferred<Uri?>?>(null) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> pending?.complete(uri); pending = null }
    val ctx = remember(w?.companyId, lang, obyektlar) {
        val p = w ?: return@remember null
        val list = obyektlar ?: return@remember null
        val tr = KTransport { path, method, body -> vm.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        val up = EvidenceUploader(vm.api)
        AosrContext(
            api = AosrApi(tr, p.companyId) { UUID.randomUUID().toString() }, obyektlar = list, obyektBoshlang = null, role = p.rol,
            t = { SiteI18n.t(it, lang) }, nowMillis = { System.currentTimeMillis() },
            uploader = AosrUploader { obyektId, turi, name, bytes ->
                when (val r = up.uploadTyped(p.companyId, obyektId, turi, name, bytes)) {
                    is UploadResult.Done -> KOut.Ok(r.documentId)
                    is UploadResult.Error -> KOut.Fail(KFail.OTHER, null, r.message)
                }
            },
            openWeb = { path -> vm.ochVeb(path) { appCtx.brauzerdaOch(it) } },
            pickFile = {
                val d = CompletableDeferred<Uri?>()
                pending = d
                launcher.launch(arrayOf("application/pdf", "image/*"))
                val uri = d.await() ?: return@AosrContext null
                withContext(Dispatchers.IO) {
                    runCatching {
                        val cr = appCtx.contentResolver
                        val name = cr.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null } ?: "fayl"
                        val bytes = cr.openInputStream(uri)?.use { it.readBytes() } ?: return@runCatching null
                        if (bytes.size > UPLOAD_MAX_BYTES) null else AosrFayl(name, bytes)
                    }.getOrNull()
                }
            },
            kompaniyaNom = p.nom, pdf = AosrPdfAndroid(appCtx),
            // The share sheet is the Android way to save / open / send the file (same as the app's other documents).
            saveFile = { name, mime, bytes -> runCatching { DocFiles.share(appCtx, name, mime, bytes) }.isSuccess },
        )
    }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).statusBarsPadding()) {
        WorkTopBar(SiteI18n.t("AOSR", lang), onBack)
        Column(Modifier.fillMaxSize().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            if (ctx == null) QLoading() else AosrBolimi(ctx)
        }
    }
}
