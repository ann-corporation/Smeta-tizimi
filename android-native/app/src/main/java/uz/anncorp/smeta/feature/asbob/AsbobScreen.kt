package uz.anncorp.smeta.feature.asbob

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.ASBOB_EKRANLARI
import uz.anncorp.qurai.ui.asbob.AUstama
import uz.anncorp.qurai.ui.asbob.AUstamali
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.asbob.AsbobEkrani
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.KabinetEskiQator
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.keshliTransport
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.fakt.kesimUchligi
import uz.anncorp.smeta.core.fakt.ustamaOqi
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.feature.home.til
import uz.anncorp.smeta.feature.web.LocalVebOch
import java.time.LocalDate
import java.util.UUID
import javax.inject.Inject

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class AsbobViewModel @Inject constructor(val api: BffApi, db: AppDb, work: WorkContext) : ViewModel() {
    val place: StateFlow<Workplace?> = work.current

    /** The company's objects as the phone already keeps them; null = not read yet. */
    val obyektlar: StateFlow<List<AObyekt>?> = work.current
        .flatMapLatest { w -> if (w == null) flowOf<List<AObyekt>?>(null) else db.obyekt().observe(w.companyId).map { xs -> xs.map { AObyekt(it.id, it.nom) } } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)
}

/** A shared tool screen (`ui-common` `asbob`), opened as `asbob/{kod}`: the same composable as on Windows. */
@Composable
fun AsbobSahifa(kod: String, onOrqaga: () -> Unit, vm: AsbobViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val til = context.til
    val t: (String) -> String = remember(til) { { SiteI18n.t(it, til) } }
    val w by vm.place.collectAsStateWithLifecycle()
    val obyektlar by vm.obyektlar.collectAsStateWithLifecycle()
    val vebOch = LocalVebOch.current
    val nom = ASBOB_EKRANLARI[kod].orEmpty()
    val keng = Q.layout.wide
    BackHandler { onOrqaga() }
    Surface(color = Q.colors.bg, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.statusBarsPadding().navigationBarsPadding().imePadding()) {
            QButton(t("Orqaga"), onOrqaga, Modifier.padding(8.dp), kind = QButtonKind.Ghost)
            Text(t(nom), Modifier.padding(horizontal = 12.dp), style = Q.type.titleLarge, color = Q.colors.text)
            val id = w?.companyId
            val os = obyektlar
            if (id == null || os == null) QLoading() else key(id) {
                var eski by remember { mutableStateOf<Long?>(null) }
                val ctx = remember(os, til, keng) {
                    AsbobCtx(
                        tr = keshliTransport(context, vm.api, id) { eski = it }, kompaniyaId = id, t = t, bugun = { LocalDate.now().toString() },
                        newOp = { UUID.randomUUID().toString() }, obyektlar = os, obyektId = os.singleOrNull()?.id, keng = keng,
                        openWeb = { k -> vebOch(QobiqIlova.biletYol(k), t(nom)) },
                        ustama = AUstama { oid -> ustamaOqi(vm.api, id, oid)?.let { m -> { k -> m.kesimUchligi(k).let { AUstamali(it.ustamali, it.taxminiy) } } } },
                    )
                }
                KabinetEskiQator(vm.api, eski, t)
                Box(Modifier.weight(1f).fillMaxWidth()) { AsbobEkrani(kod, ctx) }
            }
        }
    }
}
