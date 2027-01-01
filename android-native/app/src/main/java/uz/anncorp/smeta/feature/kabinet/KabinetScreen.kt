package uz.anncorp.smeta.feature.kabinet

import android.app.Application
import android.content.Context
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
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KabinetEkran
import uz.anncorp.qurai.ui.kabinet.KbContext
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.KabinetEskiQator
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.keshliTransport
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.core.ui.rememberKbFayl
import uz.anncorp.smeta.feature.hub.uiLang
import java.time.LocalDate
import java.util.UUID
import javax.inject.Inject

@HiltViewModel
class KabinetViewModel @Inject constructor(val api: BffApi, work: WorkContext, @Suppress("unused") app: Application) : ViewModel() {
    val place: StateFlow<Workplace?> = work.current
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

    // Fayl tanlash (SAF) va kamera -> `rememberKbFayl` (hujjat turi sayt bilan bir xil, chaqiruvchi beradi).
    val fayl = rememberKbFayl(w?.companyId, vm.api)

    // Excel jurnal / oylik hisobot: native (token tasdig'i -> yechish -> SAF saqlash -> Disk).
    val hujjatPl = remember(appCtx) { uz.anncorp.smeta.feature.xodim.AndroidHujjatPlatforma(appCtx, vm.api) }
    val saqlash = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.CreateDocument(uz.anncorp.smeta.feature.xodim.XLSX_MIME)) { hujjatPl.natija(it) }
    androidx.compose.runtime.SideEffect { hujjatPl.launcher = { saqlash.launch(it) } }
    // Saytda qoladigan amallar (nazoratchi tayinlash, yangi sinov so'rovi): sayt sahifasi qobiq ichida.
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    var eski by remember(w?.companyId) { mutableStateOf<Long?>(null) }
    val ctx = remember(w?.companyId, lang, kod, fayl) {
        w?.let { p ->
            val tr = KTransport { path, method, body -> vm.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
            val oqish = keshliTransport(appCtx, vm.api, p.companyId) { eski = it }
            KbContext(
                api = KabinetApi(oqish, p.companyId) { UUID.randomUUID().toString() },
                t = { SiteI18n.t(it, lang) }, bugun = { LocalDate.now().toString() }, fayl = fayl,
                openWeb = { k -> vebOch(QobiqIlova.biletYol(k), nom) }, qabulOch = onQabulOch,
                hujjat = uz.anncorp.qurai.ui.kadr.KadrHujjat.yarat(tr, p.companyId, { UUID.randomUUID().toString() }, hujjatPl), kompaniyaNom = p.nom, tr = oqish,
            )
        }
    }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        WorkTopBar(nom, onBack = onBack)
        KabinetEskiQator(vm.api, eski) { SiteI18n.t(it, lang) }
        Column(Modifier.fillMaxSize().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (ctx == null || kod == null) QLoading() else key(kod, w?.companyId) { KabinetEkran(kod, ctx) }
        }
    }
}
