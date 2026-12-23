package uz.anncorp.smeta.feature.haydovchi

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.logistika.HaydovchiRoyxatForma
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.SettingsRepository
import uz.anncorp.smeta.core.data.SettingsResult
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.feature.hub.uiLang
import java.util.UUID
import javax.inject.Inject

data class RoyxatUi(
    val k: MashinaKirim = MashinaKirim(), val qolda: Boolean = false, val kimMalum: Boolean = false, val band: Boolean = false,
    /** UI key of the server's refusal. */
    val xato: String? = null,
    val tayyor: Boolean = false,
)

@HiltViewModel
class HaydovchiRoyxatViewModel @Inject constructor(private val api: BffApi, private val hisob: SettingsRepository) : ViewModel() {
    private val st = MutableStateFlow(RoyxatUi())
    val state: StateFlow<RoyxatUi> = st
    private var yuborilgan: Pair<MashinaKirim, String>? = null

    /** Name and phone the account already has are not asked again. */
    fun boshla() {
        viewModelScope.launch {
            val p = (hisob.load() as? SettingsResult.Ok)?.value ?: return@launch
            val k = st.value.k
            val yangi = k.copy(ism = k.ism.ifBlank { p.name }, telefon = k.telefon.ifBlank { p.phone.orEmpty() })
            st.value = st.value.copy(k = yangi, kimMalum = yangi.ism.trim().length >= 2 && telefonE164(yangi.telefon) != null)
        }
    }

    fun ozgardi(k: MashinaKirim) { st.value = st.value.copy(k = k, xato = null) }
    fun qolda(v: Boolean) { st.value = st.value.copy(qolda = v) }
    fun kim() { st.value = st.value.copy(kimMalum = false) }

    fun yubor() {
        val k = st.value.k
        if (st.value.band) return
        val op = yuborilgan?.takeIf { it.first == k }?.second ?: UUID.randomUUID().toString()
        val body = tashuvchiSaqlaBody(k, op) ?: return
        yuborilgan = k to op
        st.value = st.value.copy(band = true, xato = null)
        viewModelScope.launch {
            val r = yukNatijasi(api.bff(YT_PATH, "POST", body))
            st.value = if (r.ok) st.value.copy(band = false, tayyor = true)
            else st.value.copy(band = false, xato = ytXatoKaliti(if (r.networkError) "NETWORK" else r.code))
        }
    }

    fun korildi() { st.value = st.value.copy(tayyor = false) }
}

/** «Haydovchi bo'lish» without a company. [onTayyor] after the server saved the vehicle. */
@Composable
fun HaydovchiRoyxatSahifa(onOrqaga: () -> Unit, onTayyor: () -> Unit, vm: HaydovchiRoyxatViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val lang = remember(uiLang()) { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    LaunchedEffect(Unit) { vm.boshla() }
    LaunchedEffect(ui.tayyor) { if (ui.tayyor) { vm.korildi(); onTayyor() } }
    BackHandler(onBack = onOrqaga)
    HaydovchiRoyxatForma(ui.k, ui.qolda, ui.kimMalum, ui.band, ui.xato, lang, vm::ozgardi, vm::qolda, vm::kim, vm::yubor, onOrqaga, Modifier.statusBarsPadding().navigationBarsPadding())
}
