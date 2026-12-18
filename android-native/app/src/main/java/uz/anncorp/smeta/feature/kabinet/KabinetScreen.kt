package uz.anncorp.smeta.feature.kabinet

import android.app.Application
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KabinetEkran
import uz.anncorp.qurai.ui.kabinet.KbContext
import uz.anncorp.qurai.ui.kabinet.KbFayl
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.EvidenceUploader
import uz.anncorp.smeta.core.data.UPLOAD_MAX_BYTES
import uz.anncorp.smeta.core.data.UploadResult
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.home.brauzerdaOch
import uz.anncorp.smeta.feature.hub.uiLang
import java.time.LocalDate
import java.util.UUID
import javax.inject.Inject

@HiltViewModel
class KabinetViewModel @Inject constructor(val api: BffApi, work: WorkContext, @Suppress("unused") app: Application) : ViewModel() {
    val place: StateFlow<Workplace?> = work.current

    /** Saytda qoladigan amallar (Excel jurnal, nazoratchi tayinlash, yangi sinov so'rovi): imzolangan bir martalik sahifa. */
    fun ochVeb(kod: String, och: (String) -> Unit) {
        viewModelScope.launch { och(SuhbatYol.imzoliUrl(api, QobiqIlova.biletYol(kod), QobiqIlova.vebYol(kod), BuildConfig.API_BASE_URL)) }
    }
}

/** Ilova id (`nazorat-tekshiruv`) -> sayt sahifa kaliti (`nazorat/tekshiruv`); noma'lum id bo'lsa null. */
fun kabinetSahifa(ilovaId: String): String? = QobiqIlova.ILOVA_ID.entries.firstOrNull { it.value == ilovaId && it.value in QobiqIlova.BITIM_KABINET_IDLARI }?.key

/**
 * Android bitim kabinetlari (texnik nazorat, tekshiruv, jurnal, buyurtmachi, laboratoriya): Windows bilan BIR XIL ekranlar (ui-common `KabinetEkran`).
 * [ilovaId] — `QobiqIlova.ILOVA_ID` qiymati. [onQabulOch] — hujjat qabuli uchun mavjud `NazoratScreen` (qayta ishlatiladi).
 */
@Composable
fun KabinetScreen(ilovaId: String, onBack: () -> Unit, onQabulOch: () -> Unit, vm: KabinetViewModel = hiltViewModel()) {
    val place by vm.place.collectAsStateWithLifecycle()
    val appCtx: Context = LocalContext.current
    val lang = remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    val w = place
    val kod = remember(ilovaId) { kabinetSahifa(ilovaId) }
    val nom = remember(kod, lang) { QobiqBitim.kabinetlar().firstOrNull { it.sahifa == kod }?.nom?.let { SiteI18n.t(it, lang) } ?: SiteI18n.t("Bitim", lang) }

    // Fayl tanlash (SAF) -> suspend: launcher natijasi kutilayotgan CompletableDeferred ga yetkaziladi.
    val kutish = remember { arrayOfNulls<CompletableDeferred<Uri?>>(1) }
    val tanlash = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri -> kutish[0]?.complete(uri); kutish[0] = null }

    // Excel jurnal / oylik hisobot: native (token tasdig'i -> yechish -> SAF saqlash -> Disk).
    val hujjatPl = remember(appCtx) { uz.anncorp.smeta.feature.xodim.AndroidHujjatPlatforma(appCtx, vm.api) }
    val saqlash = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(uz.anncorp.smeta.feature.xodim.XLSX_MIME)) { hujjatPl.natija(it) }
    androidx.compose.runtime.SideEffect { hujjatPl.launcher = { saqlash.launch(it) } }
    val ctx = remember(w?.companyId, lang, kod) {
        w?.let { p ->
            val tr = KTransport { path, method, body -> vm.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
            val up = EvidenceUploader(vm.api)
            val fayl = KbFayl { obyektId ->
                val d = CompletableDeferred<Uri?>()
                kutish[0] = d
                tanlash.launch("*/*")
                val uri = d.await() ?: return@KbFayl null
                val oqildi = withContext(Dispatchers.IO) {
                    runCatching {
                        val nomi = appCtx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null } ?: "fayl"
                        val baytlar = appCtx.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                        if (baytlar == null || baytlar.size > UPLOAD_MAX_BYTES) null else nomi to baytlar
                    }.getOrNull()
                } ?: return@KbFayl KOut.Fail(KFail.OTHER, null, "Faylni o'qib bo'lmadi yoki 12 MB dan katta.")
                when (val r = up.uploadDocument(p.companyId, obyektId, oqildi.first, oqildi.second)) {
                    is UploadResult.Done -> KOut.Ok(r.documentId)
                    is UploadResult.Error -> KOut.Fail(KFail.OTHER, null, r.message)
                }
            }
            KbContext(
                api = KabinetApi(tr, p.companyId) { UUID.randomUUID().toString() },
                t = { SiteI18n.t(it, lang) }, bugun = { LocalDate.now().toString() }, fayl = fayl,
                openWeb = { k -> vm.ochVeb(k) { appCtx.brauzerdaOch(it) } }, qabulOch = onQabulOch,
                hujjat = uz.anncorp.qurai.ui.kadr.KadrHujjat.yarat(tr, p.companyId, { UUID.randomUUID().toString() }, hujjatPl), kompaniyaNom = p.nom,
            )
        }
    }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        WorkTopBar(nom, onBack = onBack)
        Column(Modifier.fillMaxSize().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (ctx == null || kod == null) QLoading() else key(kod, w?.companyId) { KabinetEkran(kod, ctx) }
        }
    }
}
