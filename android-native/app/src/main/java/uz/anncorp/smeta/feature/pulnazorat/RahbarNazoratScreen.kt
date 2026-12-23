package uz.anncorp.smeta.feature.pulnazorat

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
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
import dagger.hilt.android.lifecycle.HiltViewModel
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.nazorat.NazoratKorinishEkrani
import uz.anncorp.qurai.ui.nazorat.NazoratRoyxati
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.nazorat.NazoratManba
import uz.anncorp.smeta.core.nazorat.NazoratTuri
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.hub.uiLang
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

@HiltViewModel
class RahbarNazoratViewModel @Inject constructor(val api: BffApi, work: WorkContext) : ViewModel() {
    val place = work.current
}

/** «Nazorat»: the director's five questions and «Imzolarim» / «Imzo nazorati». [boshla] opens one view directly. */
@Composable
fun RahbarNazoratScreen(onBack: () -> Unit, boshla: String? = null, vm: RahbarNazoratViewModel = hiltViewModel()) {
    val place by vm.place.collectAsStateWithLifecycle()
    val lang = remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    val t = remember(lang) { NMatn(lang) }
    val manba = remember(lang) { NazoratManba(vm.api, t) { LocalDate.now(ZoneId.of("Asia/Tashkent")).toString() } }
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    val context = LocalContext.current
    // Signed pages are `/admin/...`; the public verification page `/t/<token>` needs no session and opens in the browser.
    val openWeb: (String) -> Unit = { yol ->
        if (yol.startsWith("/t/")) runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.API_BASE_URL.trimEnd('/') + yol))) }
        else vebOch(yol, t("Nazorat"))
    }
    var nom by rememberSaveable { mutableStateOf(boshla) }
    val turi = NazoratTuri.entries.firstOrNull { it.name == nom }
    val orqaga = { if (turi != null && boshla == null) nom = null else onBack() }
    BackHandler(onBack = orqaga)
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(t("Nazorat"), orqaga)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp, 4.dp, 16.dp, 28.dp)) {
            val p = place
            when {
                p == null -> QHint(t("Avval kompaniyani tanlang."))
                turi == null -> NazoratRoyxati(lang, p.rol, { nom = it.name }, openWeb)
                else -> NazoratKorinishEkrani(turi, p.companyId, manba, lang, openWeb)
            }
        }
    }
}
