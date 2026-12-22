package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat

/**
 * What the site keeps in the browser for `/q` (pinned rows of Bosh, «Oxirgi ochilganlar» / «Oxirgi ishlatilganlar»), kept per company in
 * %APPDATA%\QURAI\qobiq.properties. View state only: keys and names of things the user opened, no data and no credential. The demo never writes it.
 */
object QobiqXotira {
    // The rules (pin toggle, newest-first recents, encoding) are shared with Android: uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib. Only the file is Windows'.
    private val fayl = java.io.File(AppPaths.root, "qobiq.properties")
    private val p = java.util.Properties().apply { runCatching { fayl.inputStream().use { load(it) } } }
    @Volatile var yoziladi = true
    private fun saqla() { if (yoziladi) runCatching { fayl.outputStream().use { p.store(it, null) } } }

    fun pinlar(cid: Long?): List<String> = QobiqBoshTarkib.pinOch(p.getProperty("pin.$cid"))
    fun pinAlmashtir(cid: Long?, kalit: String): List<String> = QobiqBoshTarkib.pinAlmashtirish(pinlar(cid), kalit).also { p.setProperty("pin.$cid", QobiqBoshTarkib.pinKodla(it)); saqla() }
    fun oxirgi(cid: Long?): List<QobiqBoshTarkib.Oxirgi> = QobiqBoshTarkib.och(p.getProperty("ox.$cid"))
    fun oxirgiYoz(cid: Long?, o: QobiqBoshTarkib.Oxirgi): List<QobiqBoshTarkib.Oxirgi> = QobiqBoshTarkib.oxirgiQosh(oxirgi(cid), o).also { p.setProperty("ox.$cid", QobiqBoshTarkib.kodla(it)); saqla() }
}

/** Chat list of the shell: the same POST /api/suhbat as the site, read when shown, on refresh ([tick]) and on a push event; no polling. */
class SuhbatHolati(val holat: SuhbatRoyxatHolat, val natija: QSuhbatHolat, val yangila: () -> Unit)

@Composable
fun rememberSuhbatlar(sv: Services, tick: Int): SuhbatHolati {
    var holat by remember(sv) { mutableStateOf(SuhbatRoyxatHolat()) }
    var natija by remember(sv) { mutableStateOf(if (sv.demo) QSuhbatHolat.Tayyor else QSuhbatHolat.Yuklanmoqda) }
    var qayta by remember { mutableStateOf(0) }
    LaunchedEffect(sv, tick, qayta) {
        // Demo: synthetic chats (never a real account), so the native chat window can be seen and tried.
        if (sv.demo) { holat = SuhbatRoyxat.keldi(holat, DemoSuhbat.royxat()); return@LaunchedEffect }
        if (holat.royxat.isEmpty()) natija = QSuhbatHolat.Yuklanmoqda
        natija = when (val r = sv.suhbat.royxat()) {
            is SuhbatNatija.Tayyor -> { holat = SuhbatRoyxat.keldi(holat, r.qiymat); QSuhbatHolat.Tayyor }
            SuhbatNatija.Yopiq -> QSuhbatHolat.Yopiq
            SuhbatNatija.Tarmoq -> QSuhbatHolat.Oflayn
            is SuhbatNatija.Xato -> { Log.i("suhbat royxat ${r.status} ${r.kod}"); QSuhbatHolat.Xato }
        }
    }
    LaunchedEffect(sv) { if (!sv.demo) sv.push.hodisa.collect { h -> if (h is PushHodisa.Xabar || h is PushHodisa.Qayta) qayta++ } }
    return SuhbatHolati(holat, natija) { qayta++ }
}
