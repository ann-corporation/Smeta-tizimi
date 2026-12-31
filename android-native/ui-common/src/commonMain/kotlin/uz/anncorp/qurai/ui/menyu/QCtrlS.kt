@file:OptIn(androidx.compose.ui.ExperimentalComposeUiApi::class)

package uz.anncorp.qurai.ui.menyu

import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type

/**
 * Ctrl+S saves the form that holds the focus ([saqla] = the action of its save button). While saving is not possible the key does nothing, but it is still
 * taken, so no other handler gets it.
 */
fun Modifier.qCtrlS(mumkin: Boolean, saqla: () -> Unit): Modifier = onPreviewKeyEvent { e ->
    if (e.type == KeyEventType.KeyDown && e.isCtrlPressed && e.key == Key.S) { if (mumkin) saqla(); true } else false
}
