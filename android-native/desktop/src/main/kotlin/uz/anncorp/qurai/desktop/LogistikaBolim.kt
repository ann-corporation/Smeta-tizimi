package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import uz.anncorp.qurai.ui.logistika.BuyurtmaEkran
import uz.anncorp.qurai.ui.logistika.BuyurtmaHolat
import uz.anncorp.qurai.ui.logistika.DoskaEkran
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

/** The «Logistika» section on Windows: the logist's board (conclusion first) and «Yuk buyurtma». The map opens the site page ([onXarita]). */
@Composable
internal fun LogistikaBolim(api: BffApi, companyId: Long, lang: Lang, tick: Int, onXarita: () -> Unit) {
    var buyurtma by remember(companyId) { mutableStateOf(false) }
    val shakl = remember(companyId) { BuyurtmaHolat() }
    Column(Modifier.fillMaxSize()) {
        if (buyurtma) {
            PaneSarlavha(SiteI18n.t("Yuk buyurtma", lang), { buyurtma = false })
            Box(Modifier.weight(1f).fillMaxWidth()) { BuyurtmaEkran(api, companyId, lang, shakl) }
        } else DoskaEkran(api, companyId, lang, yangilash = tick, onBuyurtma = { buyurtma = true }, onXarita = onXarita)
    }
}
