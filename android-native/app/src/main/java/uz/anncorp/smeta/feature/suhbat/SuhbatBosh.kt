package uz.anncorp.smeta.feature.suhbat

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import uz.anncorp.qurai.ui.screens.QSuhbatMatn
import uz.anncorp.qurai.ui.screens.QSuhbatQator
import uz.anncorp.qurai.ui.screens.QSuhbatRoyxati
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.suhbat.BoshMatn
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat

/**
 * Yangi qobiq «Bosh»: tepada «Mening ishim» — suhbatlar va obyektlar bitta ro'yxatda (saytdagi `/q/bosh` kabi), pastda bugungi ishlar ([bugun]).
 * Klassik interfeys o'zgarmaydi (faqat qobiq yoqilganda chaqiriladi).
 */
@Composable
fun SuhbatBosh(onOpenObject: (Long) -> Unit, vm: SuhbatRoyxatViewModel = hiltViewModel(), bugun: @Composable () -> Unit) {
    val ctx = LocalContext.current
    val holat by vm.holat.collectAsStateWithLifecycle()
    val natija by vm.natija.collectAsStateWithLifecycle()
    val obyektlar by vm.obyektlar.collectAsStateWithLifecycle()
    val nomalum = stringResource(R.string.suhbat_r_nomalum)
    val bm = BoshMatn(
        kecha = stringResource(R.string.suhbat_r_kecha), siz = stringResource(R.string.suhbat_r_siz),
        narxsiz = { ctx.getString(R.string.suhbat_r_narxsiz, it) }, qator = { ctx.getString(R.string.suhbat_r_qator, it) },
        smetaYoq = stringResource(R.string.suhbat_r_smeta_yoq),
    )
    val matn = QSuhbatMatn(
        sarlavha = stringResource(R.string.suhbat_r_sarlavha), bosh = stringResource(R.string.suhbat_r_bosh), oflayn = stringResource(R.string.suhbat_r_oflayn),
        yopiq = stringResource(R.string.suhbat_r_yopiq), xato = stringResource(R.string.suhbat_r_xato), yangilash = stringResource(R.string.suhbat_r_yangilash),
        yangi = stringResource(R.string.suhbat_r_yangi), hammasi = { ctx.getString(R.string.suhbat_r_hammasi, it) }, kamroq = stringResource(R.string.suhbat_r_kamroq),
    )
    val qatorlar = remember(holat, obyektlar, nomalum, bm.kecha, bm.siz, bm.smetaYoq) {
        SuhbatRoyxat.aralash(SuhbatRoyxat.qatorlar(holat, "", nomalum, System.currentTimeMillis()), obyektlar)
            .map { SuhbatRoyxat.korinish(it, bm) }
            .map { QSuhbatQator(it.kalit, it.nom, it.korinish, it.vaqt, it.oqilmagan, it.guruh, it.obyekt) }
    }
    val brauzer: (String) -> Unit = { url -> runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
    Column(Modifier.fillMaxSize()) {
        QSuhbatRoyxati(
            qatorlar, natija,
            onOch = { q ->
                when {
                    q.kalit.startsWith("c:") -> vm.ochSuhbat(q.kalit.removePrefix("c:"), brauzer)
                    q.kalit.startsWith("o:") -> q.kalit.removePrefix("o:").toLongOrNull()?.let(onOpenObject)
                }
            },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
            matn = matn, onYangila = vm::yangila, onYangi = { vm.ochYangi(brauzer) }, maxBalandlik = 360,
        )
        Box(Modifier.weight(1f).fillMaxWidth()) { bugun() }
    }
}
