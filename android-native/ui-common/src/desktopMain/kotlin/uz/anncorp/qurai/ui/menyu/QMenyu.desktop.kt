package uz.anncorp.qurai.ui.menyu

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.HorizontalScrollbar
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.TooltipArea
import androidx.compose.foundation.TooltipPlacement
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.hoverable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsHoveredAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.rememberScrollbarAdapter
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.isSecondaryPressed
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntRect
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupPositionProvider
import androidx.compose.ui.window.PopupProperties
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.theme.Q

/** At the pointer; flipped to the left / up when it would leave the window. */
private class Nuqtada(private val joy: IntOffset) : PopupPositionProvider {
    override fun calculatePosition(anchorBounds: IntRect, windowSize: IntSize, layoutDirection: LayoutDirection, popupContentSize: IntSize): IntOffset {
        var x = anchorBounds.left + joy.x
        var y = anchorBounds.top + joy.y
        if (x + popupContentSize.width > windowSize.width) x -= popupContentSize.width
        if (y + popupContentSize.height > windowSize.height) y -= popupContentSize.height
        return IntOffset(x.coerceAtLeast(0), y.coerceAtLeast(0))
    }
}

@Composable
actual fun QMenyuli(bandlar: () -> List<QBand>, modifier: Modifier, holat: QMenyuHolati?, content: @Composable () -> Unit) {
    var joy by remember { mutableStateOf<IntOffset?>(null) }
    var savol by remember { mutableStateOf<QBand?>(null) }
    val oxirgi = holat?.sorov ?: 0
    var korilgan by remember { mutableStateOf(oxirgi) }
    LaunchedEffect(oxirgi) { if (oxirgi != korilgan) { korilgan = oxirgi; joy = IntOffset(48, 48) } }
    Box(
        modifier
            // Main pass runs child first, so the innermost menu wins: it consumes the press and the outer ones skip it.
            .pointerInput(Unit) {
                awaitPointerEventScope {
                    while (true) {
                        val e = awaitPointerEvent()
                        if (e.type == PointerEventType.Press && e.buttons.isSecondaryPressed) {
                            val ch = e.changes.firstOrNull() ?: continue
                            if (ch.isConsumed) continue
                            ch.consume()
                            joy = IntOffset(ch.position.x.toInt(), ch.position.y.toInt())
                        }
                    }
                }
            }
            .onKeyEvent { e ->
                if (e.type == KeyEventType.KeyDown && (e.key == Key.Menu || (e.key == Key.F10 && e.isShiftPressed))) { joy = IntOffset(48, 24); true } else false
            },
        propagateMinConstraints = true,
    ) { content() }
    val ochiq = joy
    if (ochiq != null) {
        val royxat = remember(ochiq) { bandlar() }
        if (royxat.isEmpty()) joy = null
        else MenyuOynasi(royxat, ochiq, { joy = null }) { b ->
            joy = null
            if (b.tasdiq != null) savol = b else b.ishlat()
        }
    }
    savol?.let { b ->
        val yop = rememberUpdatedState { savol = null }
        QDialog(
            QMenyuMatn.t("Tasdiqlang"), { yop.value() }, confirm = b.nom, onConfirm = { savol = null; b.ishlat() },
            dismissText = QMenyuMatn.t("Bekor qilish"), danger = b.xavfli,
        ) { Text(b.tasdiq.orEmpty(), style = Q.type.bodyMedium, color = Q.colors.text) }
    }
}

@Composable
private fun MenyuOynasi(bandlar: List<QBand>, joy: IntOffset, onYop: () -> Unit, onTanla: (QBand) -> Unit) {
    val c = Q.colors
    var faol by remember(bandlar) { mutableStateOf(-1) }
    val fokus = remember { FocusRequester() }
    fun surish(qadam: Int) {
        var i = faol
        repeat(bandlar.size) {
            i = if (i < 0) (if (qadam > 0) 0 else bandlar.lastIndex) else (i + qadam + bandlar.size) % bandlar.size
            if (bandlar[i].yoqilgan) { faol = i; return }
        }
    }
    Popup(popupPositionProvider = remember(joy) { Nuqtada(joy) }, onDismissRequest = onYop, properties = PopupProperties(focusable = true)) {
        LaunchedEffect(Unit) { runCatching { fokus.requestFocus() } }
        Column(
            Modifier.width(IntrinsicSize.Max).widthIn(min = 200.dp, max = 360.dp).heightIn(max = 480.dp)
                .background(c.surface2, Q.shape.small).border(BorderStroke(1.dp, c.border), Q.shape.small)
                .onKeyEvent { e ->
                    if (e.type != KeyEventType.KeyDown) return@onKeyEvent false
                    when (e.key) {
                        Key.Escape -> onYop()
                        Key.DirectionDown -> surish(1)
                        Key.DirectionUp -> surish(-1)
                        Key.Enter -> bandlar.getOrNull(faol)?.let { if (it.yoqilgan) onTanla(it) }
                        else -> return@onKeyEvent false
                    }
                    true
                }
                .focusRequester(fokus).focusable().verticalScroll(rememberScrollState()).padding(vertical = 4.dp),
        ) {
            bandlar.forEachIndexed { i, b ->
                val src = remember { MutableInteractionSource() }
                val ustida by src.collectIsHoveredAsState()
                LaunchedEffect(ustida) { if (ustida && b.yoqilgan) faol = i }
                if (b.xavfli && i > 0 && !bandlar[i - 1].xavfli) Box(Modifier.fillMaxWidth().padding(vertical = 4.dp).heightIn(min = 1.dp).background(c.border))
                Text(
                    b.nom,
                    Modifier.fillMaxWidth().background(if (faol == i) c.surface3 else c.surface2).alpha(if (b.yoqilgan) 1f else 0.45f)
                        .hoverable(src).qQol(b.yoqilgan).clickable(enabled = b.yoqilgan) { onTanla(b) }.padding(horizontal = 14.dp, vertical = 7.dp),
                    style = Q.type.bodyMedium, color = if (b.xavfli) c.danger else c.text, maxLines = 1,
                )
            }
        }
    }
}

actual fun Modifier.qQol(yoqilgan: Boolean): Modifier = if (yoqilgan) pointerHoverIcon(PointerIcon.Hand) else this

actual fun Modifier.qEnter(onTasdiq: (() -> Unit)?): Modifier = if (onTasdiq == null) this else composed {
    val f = remember { FocusRequester() }
    val amal = rememberUpdatedState(onTasdiq)
    // Runs before the content's own effects, so a field that asks for focus itself still gets it.
    LaunchedEffect(Unit) { runCatching { f.requestFocus() } }
    onKeyEvent { e ->
        if (e.type == KeyEventType.KeyDown && (e.key == Key.Enter || e.key == Key.NumPadEnter)) { amal.value?.invoke(); true } else false
    }.focusRequester(f).focusable()
}

@Composable
actual fun QIzohli(matn: String, modifier: Modifier, content: @Composable () -> Unit) {
    TooltipArea(
        tooltip = {
            val c = Q.colors
            if (matn.isNotBlank()) Text(
                matn,
                Modifier.widthIn(max = 320.dp).background(c.surface3, Q.shape.small).border(BorderStroke(1.dp, c.border), Q.shape.small).padding(horizontal = 8.dp, vertical = 4.dp),
                style = Q.type.bodySmall, color = c.text,
            )
        },
        modifier = modifier,
        delayMillis = 500,
        tooltipPlacement = TooltipPlacement.CursorPoint(offset = DpOffset(0.dp, 16.dp)),
        content = content,
    )
}

@Composable
actual fun QYonSurgich(holat: ScrollState, modifier: Modifier) {
    if (holat.maxValue > 0 && holat.maxValue < Int.MAX_VALUE) HorizontalScrollbar(rememberScrollbarAdapter(holat), modifier)
}
