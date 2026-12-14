package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.QSuhbatMatn
import uz.anncorp.qurai.ui.screens.QSuhbatQator
import uz.anncorp.qurai.ui.screens.QSuhbatRoyxati
import uz.anncorp.smeta.core.suhbat.BoshMatn
import uz.anncorp.smeta.core.suhbat.BoshObyekt
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.feature.common.Obj

private fun sonli(kalit: String, zaxira: String, n: Int) = I18n.s(kalit, zaxira).replace("%1\$d", n.toString())

/**
 * New shell's «Bosh» (opt-in): «Mening ishim» — chats and objects in one list, like the site's `/q/bosh` and the Android Bosh — above today's
 * items ([bugun]). Chats come from POST /api/suhbat (the same BFF as the site); a chat opens the site's chat page signed in ([openWebSigned]),
 * the desktop has no native chat window yet. Refreshed when shown, with the button and with F5 ([tick]); no background polling.
 */
@Composable
fun SuhbatBosh(sv: Services, obyektlar: List<Obj>, tick: Int, onObyekt: (Long) -> Unit, bugun: @Composable () -> Unit) {
    val scope = rememberCoroutineScope()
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
    // F3 push: yangi xabar yoki uzilib qayta ulanish — ro'yxat bir marta qayta o'qiladi (polling yo'q).
    LaunchedEffect(sv) { if (!sv.demo) sv.push.hodisa.collect { h -> if (h is PushHodisa.Xabar || h is PushHodisa.Qayta) qayta++ } }
    val til = I18n.lang
    val bm = remember(til) {
        BoshMatn(
            kecha = I18n.s("suhbat_r_kecha", "kecha"), siz = I18n.s("suhbat_r_siz", "Siz:"),
            narxsiz = { sonli("suhbat_r_narxsiz", "Narxsiz qatorlar: %1\$d", it) }, qator = { sonli("suhbat_r_qator", "Smeta qatorlari: %1\$d", it) },
            smetaYoq = I18n.s("suhbat_r_smeta_yoq", "Smeta hali yuklanmagan"),
        )
    }
    val matn = remember(til) {
        QSuhbatMatn(
            sarlavha = I18n.s("suhbat_r_sarlavha", "Mening ishim"), bosh = I18n.s("suhbat_r_bosh", QSuhbatMatn().bosh),
            oflayn = I18n.s("suhbat_r_oflayn", QSuhbatMatn().oflayn), yopiq = I18n.s("suhbat_r_yopiq", QSuhbatMatn().yopiq),
            xato = I18n.s("suhbat_r_xato", QSuhbatMatn().xato), yangilash = I18n.s("suhbat_r_yangilash", "Yangilash"), yangi = I18n.s("suhbat_r_yangi", "Yangi suhbat"),
            hammasi = { sonli("suhbat_r_hammasi", "Hammasi (%1\$d)", it) }, kamroq = I18n.s("suhbat_r_kamroq", "Kamroq"),
        )
    }
    val nomalum = I18n.s("suhbat_r_nomalum", "Suhbat")
    val qatorlar = remember(holat, obyektlar, bm, nomalum) {
        val obs = obyektlar.map { BoshObyekt(it.id, it.nom, SuhbatRoyxat.isoMs(it.yangilandi), it.unpriced, it.rows) }
        SuhbatRoyxat.aralash(SuhbatRoyxat.qatorlar(holat, "", nomalum, System.currentTimeMillis()), obs)
            .map { SuhbatRoyxat.korinish(it, bm) }
            .map { QSuhbatQator(it.kalit, it.nom, it.korinish, it.vaqt, it.oqilmagan, it.guruh, it.obyekt) }
    }
    Column(Modifier.fillMaxSize()) {
        QSuhbatRoyxati(
            qatorlar, natija,
            onOch = { q ->
                when {
                    q.kalit.startsWith("c:") -> {
                        val id = q.kalit.removePrefix("c:")
                        val b = SuhbatYol.bilet(id); val v = SuhbatYol.veb(id)
                        if (b != null && v != null) scope.launch { openWebSigned(sv, b, v) }
                    }
                    q.kalit.startsWith("o:") -> q.kalit.removePrefix("o:").toLongOrNull()?.let(onObyekt)
                }
            },
            modifier = Modifier.fillMaxWidth(), matn = matn,
            onYangila = { qayta++ }, onYangi = { scope.launch { openWebSigned(sv, SuhbatYol.YANGI_BILET, SuhbatYol.YANGI_VEB) } },
        )
        Spacer(Modifier.height(12.dp))
        Box(Modifier.weight(1f).fillMaxWidth()) { bugun() }
    }
}
