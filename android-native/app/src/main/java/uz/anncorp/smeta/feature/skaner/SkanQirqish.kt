package uz.anncorp.smeta.feature.skaner

import android.graphics.Bitmap
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.ui.TouchTarget

/** Manual crop: four draggable corners over the page; [onQollash] gets them in bitmap pixels (tl, tr, br, bl). */
@Composable
fun Qirqish(bm: Bitmap, modifier: Modifier, onQollash: (FloatArray) -> Unit) {
    // Corners as fractions of the image, so they survive any layout size.
    var b by remember(bm) { mutableStateOf(listOf(Offset(0.05f, 0.05f), Offset(0.95f, 0.05f), Offset(0.95f, 0.95f), Offset(0.05f, 0.95f))) }
    val rang = MaterialTheme.colorScheme.primary
    val img = remember(bm) { bm.asImageBitmap() }
    Column(modifier) {
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth()) {
            val pad = with(LocalDensity.current) { 16.dp.toPx() }
            val boxW = constraints.maxWidth.toFloat()
            val boxH = constraints.maxHeight.toFloat()
            val k = minOf((boxW - 2 * pad) / bm.width, (boxH - 2 * pad) / bm.height).coerceAtLeast(0.001f)
            val w = bm.width * k
            val h = bm.height * k
            val x0 = (boxW - w) / 2
            val y0 = (boxH - h) / 2
            Canvas(
                Modifier.fillMaxSize().pointerInput(bm, w, h) {
                    var tanlangan = -1
                    detectDragGestures(
                        onDragStart = { p -> tanlangan = b.indices.minBy { (Offset(x0 + b[it].x * w, y0 + b[it].y * h) - p).getDistance() } },
                        onDrag = { c, d ->
                            c.consume()
                            if (tanlangan >= 0) b = b.toMutableList().also {
                                it[tanlangan] = Offset((it[tanlangan].x + d.x / w).coerceIn(0f, 1f), (it[tanlangan].y + d.y / h).coerceIn(0f, 1f))
                            }
                        },
                    )
                },
            ) {
                drawImage(img, dstOffset = IntOffset(x0.toInt(), y0.toInt()), dstSize = IntSize(w.toInt(), h.toInt()))
                val p = b.map { Offset(x0 + it.x * w, y0 + it.y * h) }
                p.indices.forEach { drawLine(rang, p[it], p[(it + 1) % 4], strokeWidth = 4f) }
                p.forEach { drawCircle(rang, 14.dp.toPx(), it, alpha = 0.6f) }
            }
        }
        Button(
            { onQollash(b.flatMap { listOf(it.x * bm.width, it.y * bm.height) }.toFloatArray()) },
            Modifier.fillMaxWidth().heightIn(min = TouchTarget),
        ) { Text(stringResource(R.string.skan_qollash)) }
    }
}
