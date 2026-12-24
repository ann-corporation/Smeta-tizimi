package uz.anncorp.qurai.ui.menyu

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString

/**
 * One entry of the right-click menu (the desktop twin of the site's `Band` in `KontekstMenyu.tsx`). A menu only carries actions the screen
 * already offers, with the same permission checks. [xavfli] entries are drawn red, last, and ALWAYS ask [tasdiq] before running.
 */
class QBand(val nom: String, val xavfli: Boolean = false, savol: String? = null, val yoqilgan: Boolean = true, val ishlat: () -> Unit) {
    val tasdiq: String? = savol ?: if (xavfli) "$nom?" else null
}

/** Translation of the menu's own words; the host sets it (Uzbek is the source text). */
object QMenyuMatn {
    var tarjima: (String) -> String = { it }
    fun t(s: String): String = tarjima(s)
}

/** Nulls dropped, destructive entries last (their own order kept). */
fun qTartib(bandlar: List<QBand?>): List<QBand> = bandlar.filterNotNull().sortedBy { it.xavfli }

/** The standard menu of a row: open (only if the row opens), the screen's own actions, copy (only if there is text to copy). */
fun qQatorBandlari(och: (() -> Unit)?, matn: String?, nusxala: (String) -> Unit, qoshimcha: List<QBand> = emptyList()): List<QBand> = qTartib(
    listOf(och?.let { QBand(QMenyuMatn.t("Ochish"), ishlat = it) }) + qoshimcha +
        matn?.takeIf { it.isNotBlank() }?.let { m -> QBand(QMenyuMatn.t("Nusxalash")) { nusxala(m) } },
)

/** Chat list row: the same three switches the long-press sheet has; all of them are saved only online. */
fun qSuhbatBandlari(
    qadalgan: Boolean, ovozsiz: Boolean, arxiv: Boolean, onlayn: Boolean, t: (String) -> String,
    och: () -> Unit, qada: () -> Unit, ovoz: () -> Unit, arxivla: () -> Unit,
): List<QBand> = listOf(
    QBand(t("Ochish"), ishlat = och),
    QBand(t(if (qadalgan) "Qadashni olib tashlash" else "Qadab qo‘yish"), yoqilgan = onlayn, ishlat = qada),
    QBand(t(if (ovozsiz) "Ovozini yoqish" else "Ovozsiz qilish"), yoqilgan = onlayn, ishlat = ovoz),
    QBand(t(if (arxiv) "Arxivdan chiqarish" else "Arxivlash"), yoqilgan = onlayn, ishlat = arxivla),
)

/** A chat message: copy its text, its tap actions; an unsent one can be retried or removed (removing asks first). */
fun qXabarBandlari(
    matn: String?, yuborilmagan: Boolean, qayta: (() -> Unit)?, olibTashla: (() -> Unit)?, amallar: () -> Unit, nusxala: (String) -> Unit,
): List<QBand> = qTartib(
    listOf(
        matn?.takeIf { it.isNotBlank() }?.let { m -> QBand(QMenyuMatn.t("Nusxalash")) { nusxala(m) } },
        QBand(QMenyuMatn.t("Xabar amallari"), ishlat = amallar),
        qayta?.takeIf { yuborilmagan }?.let { QBand(QMenyuMatn.t("Qayta yuborish"), ishlat = it) },
        olibTashla?.takeIf { yuborilmagan }?.let { QBand(QMenyuMatn.t("Olib tashlash"), xavfli = true, ishlat = it) },
    ),
)

/** Lets a parent that owns keyboard focus (the data grid) open the menu of the area it wraps. */
@Stable
class QMenyuHolati {
    var sorov by mutableStateOf(0)
        private set
    fun och() { sorov++ }
}

/** Right click / Menu key / Shift+F10 opens [bandlar] over [content]. Desktop only; on the phone this is exactly [content]. */
@Composable
expect fun QMenyuli(bandlar: () -> List<QBand>, modifier: Modifier = Modifier, holat: QMenyuHolati? = null, content: @Composable () -> Unit)

/** Hand pointer over a clickable thing (desktop); nothing on the phone. */
expect fun Modifier.qQol(yoqilgan: Boolean = true): Modifier

/** Enter confirms a dialog (desktop). A focused button or a multi-line field takes Enter first. */
expect fun Modifier.qEnter(onTasdiq: (() -> Unit)?): Modifier

/** Tooltip over an icon-only control (desktop); on the phone the content alone. */
@Composable
expect fun QIzohli(matn: String, modifier: Modifier = Modifier, content: @Composable () -> Unit)

/** Visible horizontal scrollbar under a wide table (desktop); nothing on the phone. */
@Composable
expect fun QYonSurgich(holat: androidx.compose.foundation.ScrollState, modifier: Modifier = Modifier)

/** Copy to the system clipboard. */
@Composable
fun qNusxalovchi(): (String) -> Unit {
    val bufer = LocalClipboardManager.current
    return { bufer.setText(AnnotatedString(it)) }
}

/** The search fields on screen, newest last: Ctrl+F focuses the newest. */
object QQidiruvFokusi {
    private val royxat = mutableListOf<FocusRequester>()
    fun qosh(f: FocusRequester) { royxat.add(f) }
    fun ol(f: FocusRequester) { royxat.remove(f) }
    /** False when no search field is on screen (the key is then left to the screen). */
    fun fokusla(): Boolean = royxat.lastOrNull()?.let { runCatching { it.requestFocus() }.isSuccess } == true
}

/** Marks a search field as a Ctrl+F target. */
fun Modifier.qQidiruv(): Modifier = composed {
    val f = remember { FocusRequester() }
    DisposableEffect(f) {
        QQidiruvFokusi.qosh(f)
        onDispose { QQidiruvFokusi.ol(f) }
    }
    focusRequester(f)
}
