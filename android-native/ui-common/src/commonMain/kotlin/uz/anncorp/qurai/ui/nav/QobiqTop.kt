package uz.anncorp.qurai.ui.nav

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.theme.Q

/*
 * Variant A top bar parts shared by Windows and Android: the two token balances, the command palette (Ctrl+K / search) and the «Sizdan kutilmoqda» block.
 * Pure UI: the values arrive as plain data (formatting and the SINOV filter live in :shared `QobiqBalans`).
 */

/** One balance button: small label («MEN», «KOMPANIYA · TO'LAYDI») over a bold number; [tolaydi] = the account that pays now (accent border). */
data class QBalansChip(val nom: String, val qiymat: String, val tolaydi: Boolean)

@Composable
fun QBalanslar(men: QBalansChip, kompaniya: QBalansChip?, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        BalansTugma(men, onClick)
        if (kompaniya != null) BalansTugma(kompaniya, onClick)
    }
}

@Composable
private fun BalansTugma(b: QBalansChip, onClick: () -> Unit) {
    val c = Q.colors
    Column(
        Modifier.background(if (b.tolaydi) c.accentSoft else c.surface2, Q.shape.medium)
            .border(BorderStroke(1.dp, if (b.tolaydi) c.accent else c.border), Q.shape.medium).clickable(onClick = onClick)
            .heightIn(min = 36.dp).padding(horizontal = 10.dp, vertical = 3.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(b.nom, style = Q.type.labelSmall, color = if (b.tolaydi) c.accentText else c.textMute, maxLines = 1)
        Text(b.qiymat, style = Q.type.bodyMedium, fontWeight = FontWeight.Bold, color = c.text, maxLines = 1)
    }
}

data class QPalitraQator(val kalit: String, val nom: String, val tavsif: String? = null)
data class QPalitraGuruh(val nom: String, val qatorlar: List<QPalitraQator>)

/** Command palette (Windows Ctrl+K) / search sheet (Android): query field + grouped results; Enter opens the first result. */
@Composable
fun QPalitra(
    sarlavha: String, soz: String, onSoz: (String) -> Unit, guruhlar: List<QPalitraGuruh>, onTanla: (QPalitraQator) -> Unit, onYop: () -> Unit,
    placeholder: String, bosh: String, yopText: String = "Yopish", boshHint: String? = null,
) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focus.requestFocus() } }
    QDialog(sarlavha, onYop, dismissText = yopText) {
        QInput(soz, onSoz, Modifier.fillMaxWidth().focusRequester(focus), placeholder = placeholder, leading = QIcons.Search)
        Column(Modifier.heightIn(max = 380.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            if (soz.isBlank()) boshHint?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.textMute) }
            else if (guruhlar.all { it.qatorlar.isEmpty() }) Text(bosh, style = Q.type.bodyMedium, color = Q.colors.textMute)
            guruhlar.filter { it.qatorlar.isNotEmpty() }.forEach { g ->
                Text(g.nom.uppercase(), Modifier.padding(top = 8.dp), style = Q.type.labelSmall, color = Q.colors.textMute)
                g.qatorlar.forEach { r ->
                    Column(Modifier.fillMaxWidth().clickable { onTanla(r) }.padding(vertical = 6.dp, horizontal = 4.dp)) {
                        Text(r.nom, style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        r.tavsif?.let { Text(it, style = Q.type.labelMedium, color = Q.colors.textMute, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                    }
                }
            }
        }
    }
}

/** One «Sizdan kutilmoqda» card. [tur] = already translated type label, [amal] = the primary button label. */
data class QKutilmoqdaKarta(
    val kalit: String, val sarlavha: String, val tur: String, val kimdan: String?, val muddat: String?, val kechikkan: Boolean, val oqilmagan: Boolean, val amal: String,
    /** Server type code (`imzo` | `tasdiq` | `javob` | `yuklash`): picks the icon and the type chip filter. */
    val turKod: String = "",
)

data class QKutilmoqdaMatn(
    val sarlavha: String = "Sizdan kutilmoqda", val bosh: String = "Hozir sizdan hech narsa kutilmayapti", val oflayn: String = "Oflayn: kutilayotganlar yuklanmadi",
    val xato: String = "Kutilayotganlarni o'qib bo'lmadi", val yangilash: String = "Yangilash", val kechikkan: String = "Kechikkan", val yangi: String = "Yangi",
)

/** The pinned block on top of Bosh: what waits for the user (signature, approval, answer, upload). Opening a card goes to the existing flow page. */
@Composable
fun QKutilmoqdaBlok(
    qatorlar: List<QKutilmoqdaKarta>, holat: QSuhbatHolat, onOch: (QKutilmoqdaKarta) -> Unit, onYangila: () -> Unit, modifier: Modifier = Modifier,
    matn: QKutilmoqdaMatn = QKutilmoqdaMatn(), chegara: Int = 3,
) {
    val c = Q.colors
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(matn.sarlavha, Modifier.weight(1f), style = Q.type.titleMedium, color = c.text)
            if (qatorlar.isNotEmpty()) QChip(qatorlar.size.toString(), tone = if (qatorlar.any { it.kechikkan }) QTone.Warn else QTone.Accent)
            QButton("", onYangila, kind = QButtonKind.Ghost, icon = QIcons.RefreshCw)
        }
        when {
            holat == QSuhbatHolat.Oflayn && qatorlar.isEmpty() -> Text(matn.oflayn, style = Q.type.bodySmall, color = c.textMute)
            holat == QSuhbatHolat.Xato && qatorlar.isEmpty() -> Text(matn.xato, style = Q.type.bodySmall, color = c.danger)
            holat == QSuhbatHolat.Tayyor && qatorlar.isEmpty() -> Text(matn.bosh, style = Q.type.bodySmall, color = c.textMute)
            else -> qatorlar.take(chegara).forEach { k ->
                QCard(Modifier.fillMaxWidth(), onClick = { onOch(k) }) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(k.sarlavha, style = Q.type.bodyMedium, fontWeight = if (k.oqilmagan) FontWeight.Bold else FontWeight.Normal, color = c.text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            val sub = listOfNotNull(k.kimdan, k.muddat).joinToString(" · ")
                            if (sub.isNotEmpty()) Text(sub, style = Q.type.labelMedium, color = c.textMute, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                QChip(k.tur, tone = QTone.Info)
                                if (k.kechikkan) QChip(matn.kechikkan, tone = QTone.Warn)
                                else if (k.oqilmagan) QChip(matn.yangi, tone = QTone.Accent)
                            }
                        }
                        QButton(k.amal, { onOch(k) }, kind = QButtonKind.Secondary)
                    }
                }
            }
        }
    }
}
