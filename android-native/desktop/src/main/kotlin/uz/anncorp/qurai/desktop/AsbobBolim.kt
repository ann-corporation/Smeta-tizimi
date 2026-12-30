package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.AUstama
import uz.anncorp.qurai.ui.asbob.AUstamali
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.asbob.AsbobEkrani
import uz.anncorp.qurai.ui.bitim.BContext
import uz.anncorp.qurai.ui.bitim.BitimKabinetEkran
import uz.anncorp.qurai.ui.dala.ChegaraEkran
import uz.anncorp.qurai.ui.dala.DalaApi
import uz.anncorp.qurai.ui.dala.DalaBolim
import uz.anncorp.qurai.ui.dala.F2IzohEkran
import uz.anncorp.qurai.ui.dala.KassaEkran
import uz.anncorp.qurai.ui.dala.KeyingiQadamKarta
import uz.anncorp.qurai.ui.dala.SverkaEkran
import uz.anncorp.qurai.ui.kompaniya.KEskiQator
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.fakt.kesimUchligi
import uz.anncorp.smeta.core.fakt.ustamaOqi
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import java.time.LocalDate
import java.util.UUID

/*
 * Windows host of the screens it shares with Android (ui-common `asbob`, `dala`, `bitim`): same requests, same rules, the wide layout.
 * Reads keep an encrypted offline copy ([keshliTransport]); every write is online.
 */

private fun yangiOp(): String = UUID.randomUUID().toString()

/** Transport with offline reading + the «saved copy» line above the screen. The screen gets the whole bounded height. */
@Composable
private fun KeshliJoy(c: Ctx, chiz: @Composable (KTransport) -> Unit) {
    val lang = I18n.lang
    val kid = c.place.companyId
    var eski by remember(kid) { mutableStateOf<Long?>(null) }
    val tr = remember(kid, c.sv) { keshliTransport(c.sv, kid) { eski = it } }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        KEskiQator(eski, { SiteI18n.t(it, lang) })
        Box(Modifier.weight(1f).fillMaxWidth()) { chiz(tr) }
    }
}

/** A shared tool screen by its catalogue code (`Mod.id` = the code). */
@Composable
internal fun AsbobBolim(c: Ctx, kod: String) = KeshliJoy(c) { tr ->
    val lang = I18n.lang
    val keng = Q.layout.wide
    val scope = rememberCoroutineScope()
    key(c.place.companyId, c.tick) {
        val ctx = remember(c.objects, c.obj?.id, lang, keng, tr) {
            AsbobCtx(
                tr = tr, kompaniyaId = c.place.companyId, t = { SiteI18n.t(it, lang) }, bugun = { LocalDate.now().toString() }, newOp = ::yangiOp,
                obyektlar = c.objects.map { AObyekt(it.id, it.nom) }, obyektId = c.obj?.id, keng = keng,
                openWeb = { k -> scope.launch { openWebSigned(c.sv, QobiqIlova.biletYol(k), QobiqIlova.vebYol(k)) } },
                ustama = AUstama { oid -> ustamaOqi(KeshliBff(tr), c.place.companyId, oid)?.let { m -> { k -> m.kesimUchligi(k).let { AUstamali(it.ustamali, it.taxminiy) } } } },
            )
        }
        AsbobEkrani(kod, ctx)
    }
}

/** The shared field screens (F-2 remarks, cash, purchase thresholds, akt-sverka). */
@Composable
internal fun DalaBolimi(c: Ctx, bolim: DalaBolim) = KeshliJoy(c) { tr ->
    val lang = I18n.lang
    val t: (String) -> String = { SiteI18n.t(it, lang) }
    val keng = Q.layout.wide
    val scope = rememberCoroutineScope()
    val bugun = remember(c.tick) { LocalDate.now().toString() }
    key(c.place.companyId, c.tick) {
        val api = remember(tr) { DalaApi(tr, c.place.companyId, ::yangiOp) }
        when (bolim) {
            DalaBolim.F2_IZOH -> F2IzohEkran(api, t, keng = keng)
            DalaBolim.KASSA -> KassaEkran(api, bugun, t, keng, ::yangiOp)
            DalaBolim.CHEGARA -> ChegaraEkran(api, t, keng)
            DalaBolim.SVERKA -> SverkaEkran(
                api, bugun, t, keng = keng,
                onSayt = { scope.launch { openWebSigned(c.sv, QobiqIlova.biletYol("buxgalteriya?bolim=sverka"), QobiqIlova.vebYol("buxgalteriya?bolim=sverka")) } },
            )
        }
    }
}

/** «Keyingi qadam» on Bosh -> Bugun: the role's free questions and shortcuts to the field screens. */
@Composable
internal fun KeyingiQadamBosh(sv: Services, place: Workplace, onBolim: (DalaBolim) -> Unit) {
    val lang = I18n.lang
    val api = remember(place.companyId, sv) { DalaApi(keshliTransport(sv, place.companyId) {}, place.companyId, ::yangiOp) }
    KeyingiQadamKarta(api, place.rol, lang, { SiteI18n.t(it, lang) }, onBolim = onBolim, keng = Q.layout.wide)
}

/** Deal cabinets that ui-common keeps in `bitim` (submitted documents, letters and remarks, designer), opened straight from their tool. */
@Composable
internal fun BitimKabinetBolim(c: Ctx, kod: String) = KeshliJoy(c) { tr ->
    val lang = I18n.lang
    val kid = c.place.companyId
    val scope = rememberCoroutineScope()
    key(kod, kid, c.tick) {
        val ctx = remember(tr, lang) {
            BContext(
                tr, kid, ::yangiOp, { SiteI18n.t(it, lang) }, fayl = windowsKbFayl(c.sv, kid, lang),
                openWeb = { sahifa -> QobiqBitim.kabinetlar().firstOrNull { it.sahifa == sahifa }?.let { k -> scope.launch { openWebSigned(c.sv, QobiqBitim.biletYol(k), QobiqBitim.vebYol(k)) } } },
            )
        }
        BitimKabinetEkran(kod, ctx)
    }
}
