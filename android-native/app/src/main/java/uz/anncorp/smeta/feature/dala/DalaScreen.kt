package uz.anncorp.smeta.feature.dala

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.dala.ChegaraEkran
import uz.anncorp.qurai.ui.dala.DalaApi
import uz.anncorp.qurai.ui.dala.DalaBolim
import uz.anncorp.qurai.ui.dala.F2IzohEkran
import uz.anncorp.qurai.ui.dala.KassaEkran
import uz.anncorp.qurai.ui.dala.KeyingiQadamKarta
import uz.anncorp.qurai.ui.dala.SverkaEkran
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.KabinetEskiQator
import uz.anncorp.smeta.core.data.keshliTransport
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.home.til
import uz.anncorp.smeta.feature.kabinet.KabinetViewModel
import java.time.LocalDate
import java.util.UUID

private fun op() = UUID.randomUUID().toString()

@Composable
private fun dalaApi(kompaniyaId: Long, vm: KabinetViewModel, onEski: (Long?) -> Unit = {}): DalaApi {
    val context = LocalContext.current
    return remember(kompaniyaId) { DalaApi(keshliTransport(context, vm.api, kompaniyaId, onEski), kompaniyaId, ::op) }
}

/** «Keyingi qadam» on a role home: free questions and the role's shortcuts. */
@Composable
fun DalaBosh(kompaniyaId: Long, rol: String?, onOch: (String) -> Unit, vm: KabinetViewModel = hiltViewModel()) {
    val til = LocalContext.current.til
    KeyingiQadamKarta(
        dalaApi(kompaniyaId, vm), rol, til, { SiteI18n.t(it, til) },
        Modifier.padding(8.dp).heightIn(max = 300.dp).verticalScroll(rememberScrollState()), onBolim = { onOch("dala/${it.kod}") },
    )
}

/** The `ui-common` `dala` screens, opened as `dala/{kod}`. */
@Composable
fun DalaSahifa(kod: String, onOrqaga: () -> Unit, onSayt: (String, String) -> Unit, vm: KabinetViewModel = hiltViewModel()) {
    val til = LocalContext.current.til
    val t: (String) -> String = { SiteI18n.t(it, til) }
    val w by vm.place.collectAsStateWithLifecycle()
    BackHandler { onOrqaga() }
    val bolim = DalaBolim.entries.firstOrNull { it.kod == kod }
    Surface(color = Q.colors.bg, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.statusBarsPadding().navigationBarsPadding().imePadding()) {
            QButton(t("Orqaga"), onOrqaga, Modifier.padding(8.dp), kind = QButtonKind.Ghost)
            Text(t(bolim?.nom.orEmpty()), Modifier.padding(horizontal = 12.dp), style = Q.type.titleLarge, color = Q.colors.text)
            val id = w?.companyId
            if (id == null) QLoading() else {
                var eski by remember(id) { mutableStateOf<Long?>(null) }
                val api = dalaApi(id, vm) { eski = it }
                KabinetEskiQator(vm.api, eski, t)
                val keng = Q.layout.wide
                val bugun = remember { LocalDate.now().toString() }
                when (bolim) {
                    DalaBolim.F2_IZOH -> F2IzohEkran(api, t, keng = keng)
                    DalaBolim.KASSA -> KassaEkran(api, bugun, t, keng, ::op)
                    DalaBolim.CHEGARA -> ChegaraEkran(api, t, keng)
                    DalaBolim.SVERKA -> SverkaEkran(api, bugun, t, onSayt = { onSayt("/admin/buxgalteriya?bolim=sverka", t("Akt-sverka")) }, keng = keng)
                    null -> Unit
                }
            }
        }
    }
}
