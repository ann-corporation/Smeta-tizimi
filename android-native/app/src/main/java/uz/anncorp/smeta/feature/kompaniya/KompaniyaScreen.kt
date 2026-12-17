package uz.anncorp.smeta.feature.kompaniya

import android.app.Application
import android.content.Context
import androidx.activity.compose.BackHandler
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.kompaniya.KContext
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.KompaniyaApi
import uz.anncorp.qurai.ui.kompaniya.KompaniyaBolimi
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.fetchPermissions
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqKompaniya
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.home.brauzerdaOch
import uz.anncorp.smeta.feature.hub.uiLang
import java.util.UUID
import javax.inject.Inject

@HiltViewModel
class KompaniyaViewModel @Inject constructor(val api: BffApi, work: WorkContext, @Suppress("unused") app: Application) : ViewModel() {
    val place: StateFlow<Workplace?> = work.current
    private val _perms = MutableStateFlow<Set<String>?>(null)
    /** Capabilities of the role (`/api/company?me=1`); null = unknown (offline): sections stay visible, the server decides every call. */
    val perms: StateFlow<Set<String>?> = _perms.asStateFlow()
    private var permsFor: Long? = null

    fun loadPerms(w: Workplace) {
        if (permsFor == w.companyId) return
        permsFor = w.companyId; _perms.value = null
        viewModelScope.launch { _perms.value = runCatching { fetchPermissions(api, w.companyId) }.getOrNull() }
    }

    /** One-time ticket page of the site for the few things that stay there (invite links, passwords, logo, design editor). */
    fun ochVeb(kod: String, och: (String) -> Unit) {
        viewModelScope.launch { och(SuhbatYol.imzoliUrl(api, QobiqKompaniya.BILET_YOL, QobiqKompaniya.vebYol(kod), BuildConfig.API_BASE_URL)) }
    }
}

/**
 * Android «Kompaniya» (rail / module card): the same seven sections as the site's `/q/kompaniya` and the Windows app, drawn by ui-common's `KompaniyaBolimi`.
 * The list shows only what the role may see (QobiqKompaniya: boss / personal workplace all, others by capability); the server re-checks every call.
 */
@Composable
fun KompaniyaScreen(onBack: () -> Unit, vm: KompaniyaViewModel = hiltViewModel()) {
    val place by vm.place.collectAsStateWithLifecycle()
    val perms by vm.perms.collectAsStateWithLifecycle()
    val appCtx: Context = LocalContext.current
    val lang = remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    val w = place
    LaunchedEffect(w?.companyId) { w?.let(vm::loadPerms) }
    val bolimlar = remember(w, perms) { QobiqKompaniya.bolimlar(w, perms) }
    var tanlangan by rememberSaveable { mutableStateOf<String?>(null) }
    val faol = bolimlar.firstOrNull { it.kod == tanlangan }
    BackHandler(enabled = faol != null) { tanlangan = null }
    val ctx = remember(w?.companyId, lang) {
        w?.let { p ->
            val tr = KTransport { path, method, body -> vm.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
            KContext(
                api = KompaniyaApi(tr, p.companyId) { UUID.randomUUID().toString() }, kompaniyaNom = p.nom,
                direktor = QobiqKompaniya.direktor(p), admin = QobiqKompaniya.admin(p),
                t = { SiteI18n.t(it, lang) }, nowEpochDay = { System.currentTimeMillis() / 86_400_000L },
                openWeb = { kod -> vm.ochVeb(kod) { appCtx.brauzerdaOch(it) } },
            )
        }
    }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        WorkTopBar(faol?.let { SiteI18n.t(it.nom, lang) } ?: w?.nom?.ifBlank { null } ?: SiteI18n.t("Kompaniya", lang), onBack = { if (faol != null) tanlangan = null else onBack() })
        Column(Modifier.fillMaxSize().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            when {
                w == null || ctx == null -> QLoading()
                bolimlar.isEmpty() -> QHint(SiteI18n.t("Kompaniya sozlamalariga ruxsat yo'q", lang))
                faol == null -> bolimlar.forEach { b -> QListRow(SiteI18n.t(b.nom, lang), sub = b.izoh?.let { SiteI18n.t(it, lang) }, onClick = { tanlangan = b.kod }) }
                else -> {
                    faol.izoh?.let { QHint(SiteI18n.t(it, lang)) }
                    when (QobiqKompaniya.yol(faol.kod)) {
                        QobiqKompaniya.Yol.NATIV -> KompaniyaBolimi(faol.kod, ctx)
                        QobiqKompaniya.Yol.VEB -> { QHint(SiteI18n.t("Bu bo'lim saytda ochiladi (kirishingiz saqlanadi)", lang)); uz.anncorp.qurai.ui.components.QButton(SiteI18n.t("Saytda ochish", lang), { vm.ochVeb(faol.kod) { appCtx.brauzerdaOch(it) } }) }
                    }
                }
            }
        }
    }
}
