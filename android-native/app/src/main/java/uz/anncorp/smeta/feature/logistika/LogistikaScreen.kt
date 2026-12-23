package uz.anncorp.smeta.feature.logistika

import android.app.Application
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.logistika.BuyurtmaEkran
import uz.anncorp.qurai.ui.logistika.BuyurtmaHolat
import uz.anncorp.qurai.ui.logistika.DoskaEkran
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.haydovchi.JOY_RUXSATLARI
import uz.anncorp.smeta.feature.haydovchi.joriyJoy
import uz.anncorp.smeta.feature.haydovchi.joyRuxsatiBor
import uz.anncorp.smeta.feature.hub.uiLang
import uz.anncorp.smeta.feature.logistika.Nuqta
import javax.inject.Inject

@HiltViewModel
class LogistikaViewModel @Inject constructor(val api: BffApi, work: WorkContext, @Suppress("unused") app: Application) : ViewModel() {
    val place: StateFlow<Workplace?> = work.current
    private val shakllar = mutableMapOf<Long, BuyurtmaHolat>()
    /** The typed order of each company survives a rotation. */
    fun shakl(companyId: Long): BuyurtmaHolat = shakllar.getOrPut(companyId) { BuyurtmaHolat() }
}

/** The «Logistika» section on the phone: the loads of the company (conclusion first), «Yuk buyurtma», and the driver's own trips. */
@Composable
fun LogistikaScreen(onBack: () -> Unit, onReyslarim: () -> Unit, vm: LogistikaViewModel = hiltViewModel()) {
    val place by vm.place.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val lang = remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    var buyurtma by rememberSaveable { mutableStateOf(false) }
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    val scope = rememberCoroutineScope()
    var kutayotgan by remember { mutableStateOf<((Nuqta?) -> Unit)?>(null) }
    val olib = { natija: (Nuqta?) -> Unit -> scope.launch { natija(joriyJoy(ctx.applicationContext, 10_000)?.nuqta) }; Unit }
    val ruxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        val n = kutayotgan ?: return@rememberLauncherForActivityResult
        kutayotgan = null
        if (r.values.any { it }) olib(n) else n(null)
    }
    val joyHozir: ((Nuqta?) -> Unit) -> Unit = { n -> if (joyRuxsatiBor(ctx)) olib(n) else { kutayotgan = n; ruxsat.launch(JOY_RUXSATLARI) } }
    BackHandler(enabled = buyurtma) { buyurtma = false }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(SiteI18n.t(if (buyurtma) "Yuk buyurtma" else "Logistika", lang), { if (buyurtma) buyurtma = false else onBack() })
        val cid = place?.companyId
        if (!buyurtma) Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(SiteI18n.t("Reyslarim", lang), onReyslarim, Modifier.weight(1f).heightIn(min = 48.dp), QButtonKind.Secondary, icon = QIcons.Truck, fill = true)
        }
        when {
            cid == null -> Unit
            buyurtma -> BuyurtmaEkran(vm.api, cid, lang, vm.shakl(cid), joyHozir)
            else -> DoskaEkran(
                vm.api, cid, lang, onBuyurtma = { buyurtma = true },
                onXarita = { vebOch(QobiqIlova.biletYol("yuk-birjasi"), SiteI18n.t("Logistika", lang)) },
            )
        }
    }
}
