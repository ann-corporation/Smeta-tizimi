package uz.anncorp.qurai.ui.menyu

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

// The phone keeps its own gestures: no right click, no hover, no tooltips here.

@Composable
actual fun QMenyuli(bandlar: () -> List<QBand>, modifier: Modifier, holat: QMenyuHolati?, content: @Composable () -> Unit) {
    if (modifier == Modifier) content() else Box(modifier, propagateMinConstraints = true) { content() }
}

actual fun Modifier.qQol(yoqilgan: Boolean): Modifier = this

actual fun Modifier.qEnter(onTasdiq: (() -> Unit)?): Modifier = this

@Composable
actual fun QIzohli(matn: String, modifier: Modifier, content: @Composable () -> Unit) {
    if (modifier == Modifier) content() else Box(modifier, propagateMinConstraints = true) { content() }
}

@Composable
actual fun QYonSurgich(holat: ScrollState, modifier: Modifier) = Unit
