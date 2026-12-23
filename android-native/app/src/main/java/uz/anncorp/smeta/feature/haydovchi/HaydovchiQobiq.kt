package uz.anncorp.smeta.feature.haydovchi

import androidx.activity.compose.BackHandler
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.core.os.LocaleListCompat
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.logistika.HaydovchiMen
import uz.anncorp.qurai.ui.logistika.TorQobiqKorinish
import uz.anncorp.qurai.ui.logistika.UchQadam
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.TorHolat
import uz.anncorp.smeta.core.qobiq.TorQobiq
import uz.anncorp.smeta.core.qobiq.TorTab
import uz.anncorp.smeta.feature.hub.uiLang
import javax.inject.Inject

/** What the navigation host needs to know: nothing decided yet, the normal shell, or the narrow one (then other routes are closed). */
object TorRejim {
    sealed interface Holat {
        data object Nomalum : Holat
        data object Oddiy : Holat
        data class Tor(val qobiq: TorQobiq) : Holat
    }

    val joriy = MutableStateFlow<Holat>(Holat.Nomalum)
}

data class TorUi(
    /** True once the profile question was answered (or failed). */
    val soraldi: Boolean = false,
    /** Null = the server was not reached: its absence is not a «no». */
    val profilBor: Boolean? = null,
    val tanlov: Boolean = false, val kesh: TorHolat? = null, val qadamlarKorildi: Boolean = false,
)

/** Keeps the server's last answer (for an offline start) and the two device choices. */
@HiltViewModel
class TorViewModel @Inject constructor(private val api: BffApi, @ApplicationContext private val ctx: android.content.Context) : ViewModel() {
    private val sp = ctx.getSharedPreferences("tor", 0)
    private val st = MutableStateFlow(
        TorUi(
            tanlov = sp.getBoolean("tanlov", false), qadamlarKorildi = sp.getBoolean("qadamlar", false),
            kesh = sp.getString("holat", null)?.let { s -> TorHolat.entries.firstOrNull { it.name == s } },
        ),
    )
    val state: StateFlow<TorUi> = st

    fun sora() {
        viewModelScope.launch {
            val r = api.bff(YT_PATH, "POST", profilBody())
            val p = if (r.ok) parseProfil(r.body) else null
            st.value = st.value.copy(soraldi = true, profilBor = p?.let { it.profil != null })
        }
    }

    fun saqla(h: TorHolat) { if (h != st.value.kesh) { sp.edit().putString("holat", h.name).apply(); st.value = st.value.copy(kesh = h) } }
    fun tanla(v: Boolean) { sp.edit().putBoolean("tanlov", v).apply(); st.value = st.value.copy(tanlov = v) }
    fun qadamlarKorildi() { sp.edit().putBoolean("qadamlar", true).apply(); st.value = st.value.copy(qadamlarKorildi = true) }
}

/** Signed out: the next person starts from nothing. */
fun torTozala(c: android.content.Context) {
    c.getSharedPreferences("tor", 0).edit().clear().apply()
    TorRejim.joriy.value = TorRejim.Holat.Nomalum
}

/** The driver-only shell. [onToliq] is given only to a person who also has other work. */
@Composable
fun HaydovchiQobiq(
    q: TorQobiq, qadamlarKorildi: Boolean, onQadamlar: () -> Unit, onToliq: (() -> Unit)?, onChiqish: () -> Unit,
    settings: uz.anncorp.smeta.feature.settings.SettingsViewModel = hiltViewModel(), vm: HaydovchiViewModel = hiltViewModel(),
) {
    val ctx = LocalContext.current
    val lang = remember(uiLang()) { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    var tabKod by rememberSaveable { mutableStateOf(TorTab.YUKLAR.name) }
    var yordam by rememberSaveable { mutableStateOf(false) }
    val tab = TorTab.valueOf(tabKod)
    if (!qadamlarKorildi || yordam) {
        if (yordam) BackHandler { yordam = false }
        Box(Modifier.statusBarsPadding().navigationBarsPadding()) { UchQadam(lang, { yordam = false; onQadamlar() }) }
        return
    }
    if (tab != TorTab.YUKLAR) BackHandler { tabKod = TorTab.YUKLAR.name }
    TorQobiqKorinish(q, tab, lang, { tabKod = it.name }, Modifier.statusBarsPadding().navigationBarsPadding()) {
        if (tab == TorTab.MEN) {
            val ui by vm.state.collectAsStateWithLifecycle()
            val s by settings.ui.collectAsStateWithLifecycle()
            val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
            HaydovchiMen(
                ui.profil, lang, uiLang(), s.theme.name,
                onTil = { tag -> AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(tag)); settings.languageChanged(tag) },
                onMavzu = { settings.setTheme(uz.anncorp.smeta.core.data.ThemeMode.valueOf(it)) },
                onSayt = { vebOch(QobiqIlova.biletYol("haydovchi"), uz.anncorp.smeta.core.i18n.SiteI18n.t("Mashina va hujjatlar (saytda)", lang)) },
                onYordam = { yordam = true }, onToliq = onToliq, onChiqish = onChiqish,
            )
        } else HaydovchiScreen(onBack = {}, bolim = tab, onBolim = { tabKod = it.name }, vm = vm)
    }
}
