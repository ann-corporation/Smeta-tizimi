package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.F2Ogoh
import uz.anncorp.smeta.core.data.F2OgohHolat
import uz.anncorp.smeta.core.data.F2OgohRepository
import uz.anncorp.smeta.core.data.F2_OGOH_KUTILMOQDA
import uz.anncorp.smeta.core.data.F2_OGOH_MANBA
import uz.anncorp.smeta.core.data.F2_OGOH_OQILMADI
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

/**
 * Contract, expert review and markup warnings of one F-2, shown above the approve button (site: F2Ogohlar, bot: telegram-f2-ogoh).
 * Texts come ready from the server. It never disables or delays a button. [kalit]: anything that changes when the act changes.
 * [balandlik]: the panel scrolls inside this height (windows and dialogs where the page itself does not scroll).
 */
@Composable
fun F2OgohPaneli(api: BffApi, kompaniyaId: Long, obyektId: Long, aktId: Long, lang: Lang, kalit: Any? = null, balandlik: Dp? = null) {
    var holat by remember(kompaniyaId, obyektId, aktId) { mutableStateOf<F2OgohHolat>(F2OgohHolat.Loading) }
    LaunchedEffect(kompaniyaId, obyektId, aktId, lang, kalit) { holat = F2OgohRepository(api).load(kompaniyaId, obyektId, aktId, lang) }
    when (val h = holat) {
        F2OgohHolat.None -> Unit
        F2OgohHolat.Loading -> QHint(SiteI18n.t(F2_OGOH_KUTILMOQDA, lang))
        F2OgohHolat.Failed -> QNote(SiteI18n.t(F2_OGOH_OQILMADI, lang), tone = QTone.Warn)
        is F2OgohHolat.Ready -> {
            val m = if (balandlik != null) Modifier.fillMaxWidth().heightIn(max = balandlik).verticalScroll(rememberScrollState()) else Modifier.fillMaxWidth()
            Column(m, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                h.ogohlar.forEach { Ogoh(it, lang) }
                h.tekshirilmadi.forEach { QHint(it) }
            }
        }
    }
}

@Composable
private fun Ogoh(o: F2Ogoh, lang: Lang) {
    Column(Modifier.fillMaxWidth().background(Q.colors.warnSoft, Q.shape.medium).padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(o.sarlavha, style = Q.type.bodyMedium, color = Q.colors.warn, fontWeight = FontWeight.SemiBold)
        Text(o.matn, style = Q.type.bodyMedium, color = Q.colors.text)
        o.qismlar.forEach { Text("• $it", style = Q.type.bodySmall, color = Q.colors.text) }
        o.manba?.let { Text(SiteI18n.t(F2_OGOH_MANBA, lang) + ": " + it, style = Q.type.bodySmall, color = Q.colors.textDim) }
        if (o.qadam.isNotBlank()) Text(o.qadam, style = Q.type.bodySmall, color = Q.colors.textDim)
    }
}
