package uz.anncorp.qurai.ui.icons

import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/*
 * Lucide icons the site's `/q` shell uses (BoshOynalar.tsx, bolimlar.tsx, SuhbatlarSahifa.tsx) that the generated `QIcons` does not carry yet:
 * clock, pin, circle-check, chart-column, message-square-plus, handshake. Same 24x24 / 2 px round stroke as `QIcons`. Shared by the Android and
 * Windows shells (was desktop-only). They belong in the generator list (android-native/tools/gen-lucide.cjs).
 */
object QobiqIkon {
    private fun lucide(nom: String, vararg yollar: String): ImageVector =
        ImageVector.Builder(name = nom, defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f).apply {
            // The stroke colour is only a mask: `Icon` always paints with its tint (a theme token), exactly as the generated QIcons do.
            for (d in yollar) addPath(pathData = addPathNodes(d), fill = null, stroke = SolidColor(androidx.compose.ui.graphics.Color.Black), strokeLineWidth = 2f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        }.build()

    val Clock: ImageVector by lazy { lucide("Clock", "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0", "M12 6v6l4 2") }
    val Pin: ImageVector by lazy { lucide("Pin", "M12 17v5", "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z") }
    val CircleCheck: ImageVector by lazy { lucide("CircleCheck", "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0", "m9 12 2 2 4-4") }
    val ChartColumn: ImageVector by lazy { lucide("ChartColumn", "M3 3v16a2 2 0 0 0 2 2h16", "M18 17V9", "M13 17V5", "M8 17v-3") }
    val MessageSquarePlus: ImageVector by lazy { lucide("MessageSquarePlus", "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", "M12 7v6", "M9 10h6") }
    val Handshake: ImageVector by lazy { lucide("Handshake", "m11 17 2 2a1 1 0 1 0 3-3", "m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4", "m21 3 1 11h-2", "M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3", "M3 4h8") }

    private val QOSHIMCHA: Map<String, () -> ImageVector> = mapOf(
        "Clock" to { Clock }, "Pin" to { Pin }, "CircleCheck" to { CircleCheck }, "ChartColumn" to { ChartColumn },
        "MessageSquarePlus" to { MessageSquarePlus }, "Handshake" to { Handshake },
    )

    /** A lucide name of the registry / shared model (`belgi`, `ikon`) -> icon; an unknown name never leaves a hole. */
    fun nom(n: String?, zaxira: ImageVector = QIcons.FileText): ImageVector = n?.let { QIcons.byName[it] ?: QOSHIMCHA[it]?.invoke() } ?: zaxira
}
