package uz.anncorp.smeta.feature.home

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QSahifaSarlavha
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ConnectivityMonitor
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.suhbat.SozlamaJavob
import uz.anncorp.smeta.core.suhbat.SuhbatMaxfiylik
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatProfil
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import uz.anncorp.smeta.feature.web.LocalVebOch
import javax.inject.Inject

/*
 * «Men → Maxfiylik» and «Men → Tokenlar» on the phone: the same content and the same device calls as the Windows panes (desktop SuhbatNativ.kt `MaxfiylikNativ`,
 * `MenTokenNativ`): POST /api/suhbat `sozlama` / `sozlama_yoz`, and the balances the top bar already reads. Buying tokens and the ledger stay on the site.
 */

/** «Men» sections drawn by [MenNativSahifa]; the other ones go by the shared rule (`QobiqNav.menAmal`). */
internal val MEN_NATIV_ANDROID: Set<String> = setOf("maxfiylik", "token")

data class MaxfiylikUi(val javob: SozlamaJavob? = null, val holat: QSuhbatHolat = QSuhbatHolat.Yuklanmoqda, val saqlanmoqda: Boolean = false, val xato: Boolean = false)

@HiltViewModel
class MaxfiylikViewModel @Inject constructor(private val klient: SuhbatXabarKlient, aloqa: ConnectivityMonitor) : ViewModel() {
    val onlayn: StateFlow<Boolean> = aloqa.online.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), true)
    private val _ui = MutableStateFlow(MaxfiylikUi())
    val ui: StateFlow<MaxfiylikUi> = _ui.asStateFlow()

    /** What was read before stays on screen while a repeated read runs or fails. */
    fun yukla() {
        viewModelScope.launch {
            _ui.value = _ui.value.copy(holat = QSuhbatHolat.Yuklanmoqda, xato = false)
            _ui.value = when (val r = klient.sozlama()) {
                is SuhbatNatija.Tayyor -> _ui.value.copy(javob = r.qiymat, holat = QSuhbatHolat.Tayyor)
                SuhbatNatija.Yopiq -> _ui.value.copy(holat = QSuhbatHolat.Yopiq)
                SuhbatNatija.Tarmoq -> _ui.value.copy(holat = QSuhbatHolat.Oflayn)
                is SuhbatNatija.Xato -> _ui.value.copy(holat = QSuhbatHolat.Xato)
            }
        }
    }

    /** One change at a time; the new rule shows only after the server has taken it. */
    fun yoz(kalit: String, rejim: String) {
        val eski = _ui.value.javob?.sozlama?.get(kalit) ?: return
        if (_ui.value.saqlanmoqda || eski.m == rejim) return
        val yangi = eski.copy(m = rejim)
        _ui.value = _ui.value.copy(saqlanmoqda = true, xato = false)
        viewModelScope.launch {
            val ok = klient.sozlamaYoz(kalit, yangi) is SuhbatNatija.Tayyor
            val h = _ui.value
            _ui.value = h.copy(saqlanmoqda = false, xato = !ok, javob = if (ok) h.javob?.let { it.copy(sozlama = it.sozlama + (kalit to yangi)) } else h.javob)
        }
    }
}

/** A «Men» section page inside the shell. [kod] is one of [MEN_NATIV_ANDROID]; [joriy] = the current workplace; [onObuna] opens the shell's subscription page. */
@Composable
internal fun MenNativSahifa(kod: String, joriy: Workplace?, onObuna: () -> Unit, onOrqaga: () -> Unit) {
    val til = LocalContext.current.til
    val t: (String) -> String = { SiteI18n.t(it, til) }
    BackHandler { onOrqaga() }
    Column(Modifier.fillMaxSize()) {
        QSahifaSarlavha(t(QobiqNav.menBolimlari().firstOrNull { it.kod == kod }?.nom ?: "Men"), onOrqaga, orqagaMatn = stringResource(R.string.p1_back))
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            when (kod) {
                "maxfiylik" -> MaxfiylikBolimi(t)
                "token" -> TokenBolimi(t, joriy, onObuna)
            }
        }
    }
}

@Composable
private fun TokenBolimi(t: (String) -> String, joriy: Workplace?, onObuna: () -> Unit, vm: QobiqUstViewModel = hiltViewModel()) {
    val men by vm.men.collectAsStateWithLifecycle()
    val komp by vm.komp.collectAsStateWithLifecycle()
    val vebOch = LocalVebOch.current
    // Server values, formatted only; not read yet = «—», never 0.
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        QCard(Modifier.weight(1f), title = t("Men")) { Text(QobiqBalans.matn(men), style = Q.type.titleLarge, color = Q.colors.text) }
        if (QobiqBalans.tashkilot(joriy) != null) QCard(Modifier.weight(1f), title = t("Kompaniya")) { Text(QobiqBalans.matn(komp), style = Q.type.titleLarge, color = Q.colors.text) }
    }
    Text(t("Amal tanlangan ish joyi hisobidan yechiladi: shaxsiy joyda — sizdan, tashkilotda — kompaniyadan."), style = Q.type.bodySmall, color = Q.colors.textDim)
    QButton(t("Obuna"), onObuna, Modifier.fillMaxWidth(), kind = QButtonKind.Secondary, icon = QIcons.Crown)
    QButton(t("To‘ldirish va tarix"), { vebOch(QobiqNav.menVebYol("token"), t("Tokenlar")) }, Modifier.fillMaxWidth(), kind = QButtonKind.Primary, icon = QIcons.Coins)
}

@Composable
private fun MaxfiylikBolimi(t: (String) -> String, vm: MaxfiylikViewModel = hiltViewModel()) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val onlayn by vm.onlayn.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.yukla() }
    if (!onlayn) QNote(t("Aloqa yo‘q: o‘zgartirish faqat onlayn saqlanadi."), tone = QTone.Warn)
    val j = ui.javob
    if (j == null) {
        when (ui.holat) {
            QSuhbatHolat.Yuklanmoqda -> QLoading()
            QSuhbatHolat.Oflayn -> QError(t("Aloqa yo‘q. Ulanish tiklangach qayta urinib ko‘ring."), onRetry = { vm.yukla() })
            QSuhbatHolat.Yopiq -> QNote(t("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi."))
            else -> QError(t("Amal bajarilmadi."), onRetry = { vm.yukla() })
        }
        return
    }
    SuhbatMaxfiylik.QATORLAR.forEach { q ->
        val qoida = j.sozlama[q.kalit]
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(t(q.sarlavha), style = Q.type.labelLarge, color = Q.colors.text)
            // A rule the server did not send stays unknown: a dash, no guessed default.
            if (qoida == null) Text("—", color = Q.colors.textDim)
            else QSelect(qoida.m, q.rejimlar, { t(SuhbatMaxfiylik.REJIM_NOM[it] ?: it) }, { vm.yoz(q.kalit, it) }, Modifier.fillMaxWidth(), enabled = onlayn && !ui.saqlanmoqda, fill = true)
        }
    }
    if (ui.xato) QNote(t("Amal bajarilmadi."), tone = QTone.Danger)
    OdamlarRoyxati(t("Kontaktlarim"), j.kontaktlar, t("Kontaktlar yo‘q."))
    OdamlarRoyxati(t("Bloklangan foydalanuvchilar"), j.bloklangan, t("Hech kim bloklanmagan."))
    Text(t("Kontakt va blokni boshqarish — shaxsiy suhbat oynasining yuqorisidan."), style = Q.type.bodySmall, color = Q.colors.textDim)
}

@Composable
private fun OdamlarRoyxati(sarlavha: String, odamlar: List<SuhbatProfil>, bosh: String) = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    Text(sarlavha, style = Q.type.labelLarge, color = Q.colors.text)
    if (odamlar.isEmpty()) Text(bosh, style = Q.type.bodySmall, color = Q.colors.textDim)
    odamlar.forEach { p -> Text(p.ism + (p.username?.let { " @$it" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text) }
}
