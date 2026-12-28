package uz.anncorp.qurai.desktop

import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import uz.anncorp.qurai.ui.menyu.QBand

/** Ctrl+S saves the form that holds the focus; while saving is not possible the key does nothing. */
fun Modifier.ctrlS(mumkin: Boolean, saqla: () -> Unit): Modifier = onPreviewKeyEvent { e ->
    if (e.type == KeyEventType.KeyDown && e.isCtrlPressed && e.key == Key.S) { if (mumkin) saqla(); true } else false
}

/** Esc empties a filled search field; an empty one leaves the key to the screen. */
fun Modifier.escTozala(soz: String, tozala: () -> Unit): Modifier = onPreviewKeyEvent { e ->
    if (e.type == KeyEventType.KeyDown && e.key == Key.Escape && soz.isNotEmpty()) { tozala(); true } else false
}

/** Right click on an empty place of a page: what the shell itself can do there ([orqaga] = null when there is nothing to go back to). */
fun sahifaBandlari(yangila: () -> Unit, orqaga: (() -> Unit)?, qidir: () -> Unit, yangiSuhbat: () -> Unit): List<QBand> = listOfNotNull(
    orqaga?.let { QBand(st("Orqaga") + " (Alt+←)", ishlat = it) },
    QBand(st("Yangilash") + " (F5)", ishlat = yangila),
    QBand(st("Qidirish") + " (Ctrl+K)", ishlat = qidir),
    QBand(st("Yangi suhbat") + " (Ctrl+N)", ishlat = yangiSuhbat),
)
