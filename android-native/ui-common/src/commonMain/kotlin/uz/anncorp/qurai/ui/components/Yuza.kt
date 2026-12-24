package uz.anncorp.qurai.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import uz.anncorp.qurai.ui.menyu.qQol
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.ui.DesignTextSpec
import uz.anncorp.smeta.core.ui.DesignTokens

/*
 * YUZA: the shared pieces of the driver / customer / dispatcher screens (docs/DIZAYN.md), the Compose side of the site's
 * frontend/src/umumiy/ui/Yuza.tsx + dizayn/yuza.css. Rules: a surface (shadow + fill), not an outline; one main button per screen, at the
 * bottom; the main number is the largest text. Every size comes from design/tokens.json. Texts arrive ready from the caller.
 */

object QYuza {
    val karta = RoundedCornerShape(DesignTokens.RADIUS_KARTA.dp)
    val varaq = RoundedCornerShape(topStart = DesignTokens.RADIUS_VARAQ.dp, topEnd = DesignTokens.RADIUS_VARAQ.dp)
    val plitka = RoundedCornerShape(DesignTokens.RADIUS_LG.dp)
    val balandlik: Dp = DesignTokens.CONTROL_KATTA.dp

    val narx: TextStyle @Composable get() = uslub(DesignTokens.NARX)
    val narxKichik: TextStyle @Composable get() = uslub(DesignTokens.NARX_KICHIK)
    val sarlavha: TextStyle @Composable get() = uslub(DesignTokens.SARLAVHA)
    val matn: TextStyle @Composable get() = uslub(DesignTokens.MATN)

    /** The size from the tokens, the font family of the running app (Segoe UI / system sans); money uses tabular figures. */
    @Composable
    private fun uslub(s: DesignTextSpec) = Q.type.bodyMedium.copy(fontSize = s.size.sp, lineHeight = s.line.sp, fontWeight = FontWeight(s.weight), fontFeatureSettings = "tnum")
}

/** A raised surface: white card with a soft shadow in light, a lighter fill in dark. No outline. */
@Composable
fun Modifier.qSath(shape: Shape = QYuza.karta, tepada: Boolean = false): Modifier {
    val c = Q.colors
    val soya = Color.Black.copy(alpha = if (c.dark) 0.5f else 0.22f)
    return shadow(if (tepada) 12.dp else if (c.dark) 0.dp else 3.dp, shape, clip = false, ambientColor = soya, spotColor = soya).clip(shape).background(c.surface)
}

@Composable
fun QYuzaKarta(modifier: Modifier = Modifier, ora: Dp = DesignTokens.SPACE_3.dp, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth().qSath().padding(DesignTokens.SPACE_4.dp), verticalArrangement = Arrangement.spacedBy(ora), content = content)

enum class QAmalTur { Asosiy, Yumshoq, Sokin, Xavf }

/** The big action: 56dp, whole width, gives a little under the finger. [QAmalTur.Asosiy] once per screen. Disabled = neutral fill, not a pale accent. */
@Composable
fun QAmal(matn: String, onClick: () -> Unit, modifier: Modifier = Modifier, tur: QAmalTur = QAmalTur.Asosiy, ikon: ImageVector? = null, yoqilgan: Boolean = true, band: Boolean = false) {
    val c = Q.colors
    val src = remember { MutableInteractionSource() }
    val bosilgan by src.collectIsPressedAsState()
    val olcham by animateFloatAsState(if (bosilgan) 0.975f else 1f, tween(DesignTokens.MOTION_TEZ))
    val (fon, yozuv) = when {
        !yoqilgan -> c.surface3 to c.textMute
        tur == QAmalTur.Asosiy -> c.accent to c.onAccent
        tur == QAmalTur.Yumshoq -> c.accentSoft to c.accentText
        tur == QAmalTur.Xavf -> c.dangerSoft to c.danger
        else -> c.surface3 to c.text
    }
    Row(
        modifier.fillMaxWidth().heightIn(min = QYuza.balandlik).scale(olcham).clip(QYuza.plitka).background(fon)
            .qQol(yoqilgan && !band).clickable(src, androidx.compose.foundation.LocalIndication.current, enabled = yoqilgan && !band, role = Role.Button, onClick = onClick)
            .padding(horizontal = DesignTokens.SPACE_4.dp, vertical = DesignTokens.SPACE_3.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
    ) {
        if (band) QSpinner(20, yozuv) else if (ikon != null) Icon(ikon, null, Modifier.size(20.dp), tint = yozuv)
        Text(matn, style = QYuza.sarlavha, color = yozuv, textAlign = TextAlign.Center)
    }
}

/** The number the screen is about: sum large, unit small under it. The caller formats the sum and says in words when it is unknown. */
@Composable
fun QNarx(summa: String, birlik: String, modifier: Modifier = Modifier, kichik: Boolean = false) = Column(modifier) {
    Text(summa, style = if (kichik) QYuza.narxKichik else QYuza.narx, color = Q.colors.text, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
    Text(birlik, style = Q.type.bodySmall, color = Q.colors.textMute)
}

/** From -> to: ring, dashed line, square. */
@Composable
fun QYolChizigi(a: String, b: String, modifier: Modifier = Modifier, aIzoh: String? = null, bIzoh: String? = null) {
    val c = Q.colors
    Column(modifier) {
        listOf(Triple(a, aIzoh, true), Triple(b, bIzoh, false)).forEach { (nom, izoh, dan) ->
            Row(Modifier.height(IntrinsicSize.Min)) {
                Column(Modifier.width(16.dp).fillMaxHeight().padding(top = 5.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    if (dan) Box(Modifier.size(14.dp).border(4.dp, c.accent, CircleShape)) else Box(Modifier.size(14.dp).clip(RoundedCornerShape(4.dp)).background(c.text))
                    if (dan) Canvas(Modifier.weight(1f).width(2.dp)) {
                        drawLine(c.borderStrong, Offset(size.width / 2, 4.dp.toPx()), Offset(size.width / 2, size.height), 2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 4.dp.toPx())))
                    }
                }
                Column(Modifier.padding(start = 12.dp, bottom = if (dan) 16.dp else 0.dp)) {
                    Text(nom, style = QYuza.sarlavha, color = c.text)
                    if (izoh != null) Text(izoh, style = Q.type.bodySmall, color = c.textMute)
                }
            }
        }
    }
}

/** The trip as one line of bars. [joriy] = index of the step going on now (steps before it are done; past the end = everything done). */
@Composable
fun QQadamlar(nomlar: List<String>, joriy: Int, modifier: Modifier = Modifier) {
    val c = Q.colors
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        nomlar.forEachIndexed { i, nom ->
            val ulush by animateFloatAsState(if (i < joriy) 1f else if (i == joriy) 0.55f else 0f, tween(DesignTokens.MOTION_SOKIN))
            Column(Modifier.weight(1f).semantics(mergeDescendants = true) { selected = i == joriy }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Box(Modifier.fillMaxWidth().height(5.dp).clip(CircleShape).background(c.surface3)) {
                    if (ulush > 0f) Box(Modifier.fillMaxWidth(ulush).fillMaxHeight().clip(CircleShape).background(c.accent))
                }
                Text(nom, style = Q.type.labelSmall, color = if (i == joriy) c.text else if (i < joriy) c.textDim else c.textMute,
                    fontWeight = if (i == joriy) FontWeight.SemiBold else FontWeight.Normal, maxLines = 2)
            }
        }
    }
}

/** One choice (vehicle type, capacity): picture on top, name, hint. Selected = accent ring and tint. */
@Composable
fun QPlitka(nom: String, tanlangan: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, izoh: String? = null, rasm: (@Composable (Color) -> Unit)? = null) {
    val c = Q.colors
    val fon by animateColorAsState(if (tanlangan) c.accentSoft else Color.Transparent, tween(DesignTokens.MOTION_TEZ))
    Column(
        modifier.heightIn(min = QYuza.balandlik).qSath(QYuza.plitka).background(fon).let { if (tanlangan) it.border(2.dp, c.accent, QYuza.plitka) else it }
            .clickable(role = Role.RadioButton, onClick = onClick).semantics { selected = tanlangan }.padding(DesignTokens.SPACE_3.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically), horizontalAlignment = if (rasm == null) Alignment.CenterHorizontally else Alignment.Start,
    ) {
        rasm?.invoke(if (tanlangan) c.accentText else c.textDim)
        Text(nom, style = QYuza.matn.copy(fontWeight = FontWeight.SemiBold), color = c.text)
        if (izoh != null) Text(izoh, style = Q.type.bodySmall, color = c.textMute)
    }
}

/** The one switch of the driver's home. On = the whole card is filled with the accent. */
@Composable
fun QLiniya(nom: String, izoh: String?, yoniq: Boolean, onAlmash: () -> Unit, modifier: Modifier = Modifier, yoqilgan: Boolean = true) {
    val c = Q.colors
    val fon by animateColorAsState(if (yoniq) c.accent else c.surface, tween(DesignTokens.MOTION_SOKIN))
    val siljish by animateFloatAsState(if (yoniq) 24f else 0f, tween(DesignTokens.MOTION_SOKIN))
    val yozuv = if (yoniq) c.onAccent else c.text
    Row(
        modifier.fillMaxWidth().qSath().background(fon).toggleable(yoniq, enabled = yoqilgan, role = Role.Switch) { onAlmash() }.heightIn(min = 72.dp).padding(horizontal = DesignTokens.SPACE_4.dp, vertical = DesignTokens.SPACE_3.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(DesignTokens.SPACE_3.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(nom, style = QYuza.sarlavha, color = yozuv)
            if (izoh != null) Text(izoh, style = Q.type.bodySmall, color = if (yoniq) c.onAccent.copy(alpha = 0.85f) else c.textMute)
        }
        Box(Modifier.width(56.dp).height(32.dp).clip(CircleShape).background(yozuv.copy(alpha = 0.22f)).padding(3.dp)) {
            Box(Modifier.offset(x = siljish.dp).size(26.dp).clip(CircleShape).background(Color.White))
        }
    }
}

/** Initials of a person or a company. */
@Composable
fun QBoshHarf(nom: String?, modifier: Modifier = Modifier, olcham: Dp = 44.dp) {
    val h = nom.orEmpty().split(' ').filter { it.firstOrNull()?.isLetterOrDigit() == true }.take(2).joinToString("") { it.first().uppercase() }
    Box(modifier.size(olcham).clip(CircleShape).background(Q.colors.accentSoft), contentAlignment = Alignment.Center) {
        Text(h.ifEmpty { "·" }, style = QYuza.matn.copy(fontWeight = FontWeight.Bold), color = Q.colors.accentText)
    }
}

/** Seconds left as a closing ring (an offer that runs out). */
@Composable
fun QTaymer(qoldi: Int, jami: Int, tavsif: String, modifier: Modifier = Modifier) {
    val c = Q.colors
    val ulush by animateFloatAsState((qoldi.toFloat() / jami.coerceAtLeast(1)).coerceIn(0f, 1f), tween(900))
    Box(modifier.size(56.dp).semantics { contentDescription = tavsif }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize().padding(2.dp)) {
            val chiziq = androidx.compose.ui.graphics.drawscope.Stroke(4.dp.toPx(), cap = androidx.compose.ui.graphics.StrokeCap.Round)
            drawCircle(c.surface3, style = chiziq)
            drawArc(c.accent, -90f, 360f * ulush, useCenter = false, style = chiziq)
        }
        Text(qoldi.toString(), style = QYuza.sarlavha, color = c.text)
    }
}

/** A sheet lying over the map (or any picture above it): rounded top, grabber, its own scroll; [pastki] stays under the thumb. */
@Composable
fun QVaraq(modifier: Modifier = Modifier, pastki: (@Composable ColumnScope.() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Q.colors
    val soya = Color.Black.copy(alpha = if (c.dark) 0.6f else 0.3f)
    Column(modifier.fillMaxWidth().shadow(16.dp, QYuza.varaq, clip = false, ambientColor = soya, spotColor = soya).clip(QYuza.varaq).background(c.bg)) {
        Box(Modifier.align(Alignment.CenterHorizontally).padding(top = 10.dp, bottom = 12.dp).width(40.dp).height(4.dp).clip(CircleShape).background(c.text.copy(alpha = 0.18f)))
        Column(
            Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = DesignTokens.SPACE_4.dp).padding(bottom = DesignTokens.SPACE_4.dp),
            verticalArrangement = Arrangement.spacedBy(DesignTokens.SPACE_4.dp), content = content,
        )
        if (pastki != null) Column(
            Modifier.fillMaxWidth().qSath(RoundedCornerShape(topStart = DesignTokens.RADIUS_KARTA.dp, topEnd = DesignTokens.RADIUS_KARTA.dp), tepada = true).padding(DesignTokens.SPACE_3.dp),
            verticalArrangement = Arrangement.spacedBy(DesignTokens.SPACE_2.dp), content = pastki,
        )
    }
}
