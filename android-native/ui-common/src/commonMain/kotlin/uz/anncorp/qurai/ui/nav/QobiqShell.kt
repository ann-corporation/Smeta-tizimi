package uz.anncorp.qurai.ui.nav

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q

/*
 * Telegram-like shell of the new website (`frontend/src/qobiq/QobiqShell.tsx`): a narrow 72dp rail (wide screens) or 2-4 bottom cells (phone),
 * top bar and content. It is built from the SAME parts as the classic shell ([QAppShell]): the phone bottom cell is [BottomCell] of Nav.kt,
 * object tabs are the common [QTabs]. The registry (`qobiq-reestr.json`) lives in :shared, which this module does not know: callers map it into
 * the plain values below (see desktop Shell.kt / Android Home), so this file only draws.
 */

/** One rail / bottom-bar place ("Bosh", "Asboblar"). */
data class QRailItem(val id: String, val title: String, val icon: ImageVector)

/** One tool tile: [kalit] = site page key, [ilovaId] = the shared [QNav] item id (null = no screen of its own), [native] = opens inside this app (false = «Veb'da ochish»). */
data class QAsbob(val kalit: String, val nom: String, val ilovaId: String?, val native: Boolean)

data class QAsbobGuruhi(val nom: String, val asboblar: List<QAsbob>)

/** Icon of a tool: the shared [QNav] item icon when the app has the page, otherwise a lucide icon picked by the site page key. */
fun QNav.asbobIcon(kalit: String, ilovaId: String?): ImageVector {
    ilovaId?.let { id -> sections.firstNotNullOfOrNull { s -> s.items.firstOrNull { it.id == id } }?.let { return it.icon } }
    return when (kalit) {
        "smeta-studio" -> QIcons.Calculator
        "holat" -> QIcons.Calculator
        "narxlar" -> QIcons.Tags
        "fakt" -> QIcons.HardHat
        "m29" -> QIcons.Box
        "aosr" -> QIcons.ClipboardCheck
        "f2-tayyorlash" -> QIcons.FileOutput
        "moliya" -> QIcons.Wallet
        "solishtiruv" -> QIcons.Copy
        "shartnoma-liniya" -> QIcons.Users
        "documents" -> QIcons.FileStack
        "logistika" -> QIcons.Truck
        "obyektlar" -> QIcons.FolderKanban
        "dashboard" -> QIcons.Gauge
        else -> QIcons.FileText
    }
}

/** Left rail (`QobiqShell.tsx` rail): 72dp, icon over a short label, accent pill behind the selected place. */
@Composable
fun QNavRail(
    items: List<QRailItem>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier,
    badges: Map<String, Int> = emptyMap(), header: (@Composable () -> Unit)? = null, footer: (@Composable () -> Unit)? = null,
) {
    val c = Q.colors
    val line = c.border
    Column(
        modifier.width(RAIL_WIDTH.dp).fillMaxHeight().background(c.surface).drawBehind { drawLine(line, Offset(size.width, 0f), Offset(size.width, size.height), 1f) }
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        header?.invoke()
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            items.forEach { it -> BottomCell(it.title, it.icon, it.id == selected, badges[it.id] ?: 0, Modifier.fillMaxWidth()) { onSelect(it.id) } }
        }
        footer?.invoke()
    }
}

const val RAIL_WIDTH = 72

/**
 * The shell: wide = rail + (top bar, content) (+ optional side panel such as Jarvis); narrow = top bar + content + bottom cells.
 * [items] are the 2-4 places of the registry (`bolimlar`), [selected] the current one; [showBar] = false hides the phone bottom cells (keyboard open).
 */
@Composable
fun QQobiqShell(
    items: List<QRailItem>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier,
    badges: Map<String, Int> = emptyMap(), railHeader: (@Composable () -> Unit)? = null, railFooter: (@Composable () -> Unit)? = null,
    topBar: (@Composable () -> Unit)? = null, sidePanel: (@Composable () -> Unit)? = null, showBar: Boolean = true, content: @Composable () -> Unit,
) {
    if (Q.layout.wide) {
        Row(modifier.fillMaxSize()) {
            QNavRail(items, selected, onSelect, badges = badges, header = railHeader, footer = railFooter)
            Column(Modifier.weight(1f).fillMaxHeight()) {
                topBar?.let { it(); QDivider() }
                Box(Modifier.weight(1f).fillMaxWidth()) { content() }
            }
            sidePanel?.invoke()
        }
    } else {
        val line = Q.colors.border
        Column(modifier.fillMaxSize()) {
            topBar?.let { it(); QDivider() }
            Box(Modifier.weight(1f).fillMaxWidth()) { content() }
            sidePanel?.invoke()
            if (showBar) Row(Modifier.fillMaxWidth().background(Q.colors.surface).drawBehind { drawLine(line, Offset(0f, 0f), Offset(size.width, 0f), 1f) }.heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
                items.forEach { it -> BottomCell(it.title, it.icon, it.id == selected, badges[it.id] ?: 0, Modifier.weight(1f)) { onSelect(it.id) } }
            }
        }
    }
}

/** «Asboblar» page: tool groups from the registry as a tile grid (2 columns on a phone, 4 wide); tools without an own screen carry the [webLabel] chip. */
@Composable
fun QAsboblar(
    groups: List<QAsbobGuruhi>, onOpen: (QAsbob) -> Unit, modifier: Modifier = Modifier, webLabel: String = "Veb",
    icon: (QAsbob) -> ImageVector = { QNav.asbobIcon(it.kalit, it.ilovaId) },
) {
    val columns = if (Q.layout.wide) 4 else 2
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        groups.forEach { g ->
            Text(g.nom.uppercase(), style = Q.type.labelSmall, color = Q.colors.textMute)
            g.asboblar.chunked(columns).forEach { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { a -> AsbobTile(a, icon(a), webLabel, Modifier.weight(1f)) { onOpen(a) } }
                    repeat(columns - row.size) { Box(Modifier.weight(1f)) }
                }
            }
        }
    }
}

@Composable
private fun AsbobTile(a: QAsbob, icon: ImageVector, webLabel: String, modifier: Modifier, onClick: () -> Unit) {
    val c = Q.colors
    QCard(modifier, onClick = onClick) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Box(Modifier.background(c.accentSoft, Q.shape.large).padding(10.dp)) { Icon(icon, null, Modifier.size(22.dp), tint = c.accentText) }
            Text(a.nom, style = Q.type.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.text, textAlign = TextAlign.Center, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!a.native) QChip(webLabel, tone = QTone.Info)
        }
    }
}

/** Object tabs of the registry (`obyektTablari`) under the top bar: the common [QTabs], the caller keeps which one is selected. */
@Composable
fun <T> QObyektTablari(tablar: List<T>, selected: T, label: (T) -> String, onSelect: (T) -> Unit, modifier: Modifier = Modifier) {
    if (tablar.size < 2) return
    QTabs(tablar, selected, label, onSelect, modifier.padding(horizontal = Q.layout.gutter))
}
