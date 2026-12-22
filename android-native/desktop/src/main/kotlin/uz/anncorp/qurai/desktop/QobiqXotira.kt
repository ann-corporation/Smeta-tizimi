package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat

/**
 * What the site keeps in the browser for `/q` (pinned rows of Bosh, «Oxirgi ochilganlar» / «Oxirgi ishlatilganlar»), kept per company in
 * %APPDATA%\QURAI\qobiq.properties. View state only: keys and names of things the user opened, no data and no credential. The demo never writes it.
 */
object QobiqXotira {
    data class Oxirgi(val tur: String, val kalit: String, val nom: String)
    const val OBYEKT = "obyekt"; const val ASBOB = "asbob"
    const val OXIRGI_MAX = 8

    /** Pin on / off: a pinned key moves out, a new one goes to the end (site `pinAlmashtir`). */
    fun pinAlmashtirish(pinlar: List<String>, kalit: String): List<String> = if (kalit in pinlar) pinlar - kalit else pinlar + kalit

    /** Newest first, one row per thing, at most [max] (site `oxirgiYoz`). */
    fun oxirgiQosh(royxat: List<Oxirgi>, o: Oxirgi, max: Int = OXIRGI_MAX): List<Oxirgi> = (listOf(o) + royxat.filterNot { it.tur == o.tur && it.kalit == o.kalit }).take(max)

    private const val AJR = "\u001F"; private const val MAYDON = "\u001E"
    internal fun kodla(r: List<Oxirgi>): String = r.joinToString(AJR) { listOf(it.tur, it.kalit, it.nom).joinToString(MAYDON) }
    internal fun och(s: String?): List<Oxirgi> = s.orEmpty().split(AJR).mapNotNull { x -> x.split(MAYDON).takeIf { it.size == 3 && it[0].isNotEmpty() }?.let { Oxirgi(it[0], it[1], it[2]) } }

    private val fayl = java.io.File(AppPaths.root, "qobiq.properties")
    private val p = java.util.Properties().apply { runCatching { fayl.inputStream().use { load(it) } } }
    @Volatile var yoziladi = true
    private fun saqla() { if (yoziladi) runCatching { fayl.outputStream().use { p.store(it, null) } } }

    fun pinlar(cid: Long?): List<String> = p.getProperty("pin.$cid").orEmpty().split(AJR).filter { it.isNotEmpty() }
    fun pinAlmashtir(cid: Long?, kalit: String): List<String> = pinAlmashtirish(pinlar(cid), kalit).also { p.setProperty("pin.$cid", it.joinToString(AJR)); saqla() }
    fun oxirgi(cid: Long?): List<Oxirgi> = och(p.getProperty("ox.$cid"))
    fun oxirgiYoz(cid: Long?, o: Oxirgi): List<Oxirgi> = oxirgiQosh(oxirgi(cid), o).also { p.setProperty("ox.$cid", kodla(it)); saqla() }
}

/** Chat list of the shell: the same POST /api/suhbat as the site, read when shown, on refresh ([tick]) and on a push event; no polling. */
class SuhbatHolati(val holat: SuhbatRoyxatHolat, val natija: QSuhbatHolat, val yangila: () -> Unit)

@Composable
fun rememberSuhbatlar(sv: Services, tick: Int): SuhbatHolati {
    var holat by remember(sv) { mutableStateOf(SuhbatRoyxatHolat()) }
    var natija by remember(sv) { mutableStateOf(if (sv.demo) QSuhbatHolat.Tayyor else QSuhbatHolat.Yuklanmoqda) }
    var qayta by remember { mutableStateOf(0) }
    LaunchedEffect(sv, tick, qayta) {
        if (sv.demo) return@LaunchedEffect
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
