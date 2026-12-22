package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.obuna.ObunaHolat
import uz.anncorp.smeta.core.obuna.ObunaKlient
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.qobiq.KutilmoqdaNatija
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import uz.anncorp.smeta.core.qobiq.QobiqTopKlient

/** Header data of the shell: the two balances, «Sizdan kutilmoqda» and the subscription ring. Numbers come from the server; nothing is computed here. */
class QobiqTop(val men: Long?, val kompaniya: Long?, val kutilmoqda: List<KutilmoqdaKarta>, val kutHolat: QSuhbatHolat, val yangila: () -> Unit, val obuna: ObunaHolat? = null)

/** Loads the balances (`token_holat_v1`) and the waiting cards once per company / refresh ([tick]); a failed read keeps the last known number. No polling. */
@Composable
fun rememberQobiqTop(sv: Services, places: List<Workplace>, place: Workplace?, tick: Int, enabled: Boolean): QobiqTop {
    var men by remember { mutableStateOf<Long?>(null) }
    var komp by remember { mutableStateOf<Long?>(null) }
    var kut by remember { mutableStateOf<List<KutilmoqdaKarta>>(emptyList()) }
    var holat by remember { mutableStateOf(QSuhbatHolat.Yuklanmoqda) }
    var qayta by remember { mutableStateOf(0) }
    val shaxsiy = QobiqBalans.shaxsiy(places)?.companyId
    val tashkilot = QobiqBalans.tashkilot(place)?.companyId
    LaunchedEffect(enabled, sv.demo, shaxsiy, tick, qayta) {
        if (!enabled || sv.demo || shaxsiy == null) return@LaunchedEffect
        men = QobiqTopKlient(sv.api).balans(shaxsiy) ?: men
    }
    LaunchedEffect(enabled, sv.demo, tashkilot, tick, qayta) {
        komp = null
        if (!enabled || sv.demo || tashkilot == null) return@LaunchedEffect
        komp = QobiqTopKlient(sv.api).balans(tashkilot)
    }
    LaunchedEffect(enabled, sv.demo, place?.companyId, tick, qayta) {
        val id = place?.companyId
        if (!enabled || id == null) return@LaunchedEffect
        if (sv.demo) { kut = emptyList(); holat = QSuhbatHolat.Tayyor; return@LaunchedEffect }
        when (val r = QobiqTopKlient(sv.api).kutilmoqda(id)) {
            is KutilmoqdaNatija.Tayyor -> { kut = r.javob.qatorlar; holat = QSuhbatHolat.Tayyor }
            KutilmoqdaNatija.Oflayn -> holat = QSuhbatHolat.Oflayn
            is KutilmoqdaNatija.Xato -> { Log.i("kutilmoqda ${r.kod}"); holat = QSuhbatHolat.Xato }
        }
    }
    // Obuna limiti (halqa): server hali qo'llamagan bo'lsa null -> halqa jim yashirin. Kompaniya ish joyida o'sha kompaniya, aks holda shaxsiy.
    var obuna by remember { mutableStateOf<ObunaHolat?>(null) }
    // F3 push (one WS, no polling): «kutilmoqda» / «balans» signal of this workplace (or an account-wide one) or a reconnect -> read once more.
    LaunchedEffect(sv, enabled, place?.companyId) {
        if (!enabled || sv.demo) return@LaunchedEffect
        sv.push.hodisa.collect { h -> if (WinBildirish.qaytaOqish(h, place?.companyId)) qayta++ }
    }
    val obunaId = place?.companyId ?: shaxsiy
    LaunchedEffect(enabled, sv.demo, obunaId, tick, qayta) {
        if (!enabled || sv.demo || obunaId == null) { obuna = null; return@LaunchedEffect }
        obuna = ObunaKlient(sv.api).holat(obunaId)
    }
    return QobiqTop(men, komp, kut, holat, { qayta++ }, obuna)
}
