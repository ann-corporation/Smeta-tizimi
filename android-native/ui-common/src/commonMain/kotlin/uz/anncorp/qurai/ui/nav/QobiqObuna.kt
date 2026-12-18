package uz.anncorp.qurai.ui.nav

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q

/*
 * Obuna limiti (Claude uslubi), Windows + Android uchun bir xil: yuqori paneldagi kichik halqa (5 soatlik oyna foizi), bosilganda oyna (5 soatlik va haftalik foiz +
 * tiklanish vaqti, reja, ortiqcha kaliti, havolalar) va Obuna ekrani (reja kartalari). Sof UI: foiz, vaqt va narx matni tayyor keladi (hisob serverda, :shared `Obuna*`).
 */

enum class QLimitDaraja { Normal, Ogohlantirish, Xavf }

object QLimit {
    /** 80%+ ogohlantirish, 100% xavf (kontrakt). Qiymat 0..100 ga qisiladi. */
    fun daraja(foiz: Int): QLimitDaraja = when {
        foiz >= 100 -> QLimitDaraja.Xavf
        foiz >= 80 -> QLimitDaraja.Ogohlantirish
        else -> QLimitDaraja.Normal
    }

    /** Halqa yoyining burchagi (gradus): 0..360. */
    fun sweep(foiz: Int): Float = foiz.coerceIn(0, 100) * 3.6f
}

@Composable
private fun darajaRang(d: QLimitDaraja): Color = when (d) { QLimitDaraja.Normal -> Q.colors.accent; QLimitDaraja.Ogohlantirish -> Q.colors.warn; QLimitDaraja.Xavf -> Q.colors.danger }

/** Kichik halqa: ichi 5 soatlik oyna foizi bilan to'lib boradi (Canvas yoy). Bosilganda [onClick]. */
@Composable
fun QObunaHalqa(foiz: Int, onClick: () -> Unit, tavsif: String, modifier: Modifier = Modifier, olcham: Dp = 28.dp) {
    val f = foiz.coerceIn(0, 100)
    val rang = darajaRang(QLimit.daraja(f))
    val iz = Q.colors.border
    Box(modifier.size(Q.layout.control.coerceAtLeast(olcham)).clickable(onClick = onClick).semantics { contentDescription = "$tavsif $f%" }, contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(olcham)) {
            val w = size.minDimension * 0.16f
            val inset = w / 2
            val d = Size(size.width - w, size.height - w)
            drawArc(iz, 0f, 360f, false, topLeft = androidx.compose.ui.geometry.Offset(inset, inset), size = d, style = Stroke(w))
            if (f > 0) drawArc(rang, -90f, QLimit.sweep(f), false, topLeft = androidx.compose.ui.geometry.Offset(inset, inset), size = d, style = Stroke(w, cap = StrokeCap.Round))
        }
    }
}

/** Obunasiz foydalanuvchi: halqa o'rnida ixcham «Obuna» tugmasi (Obuna ekraniga yo'l). */
@Composable
fun QObunaTugma(matn: String, onClick: () -> Unit, modifier: Modifier = Modifier) =
    QButton(matn, onClick, modifier, kind = QButtonKind.Ghost, icon = QIcons.Sparkles)

data class QLimitQator(val nom: String, val foiz: Int, val tafsilot: String)

data class QObunaPopoverMatn(val ortiqcha: String, val tokenSotib: String, val rejaOzgartir: String, val yopish: String, val obunaYoq: String)

@Composable
private fun LimitChiziq(q: QLimitQator) {
    val f = q.foiz.coerceIn(0, 100)
    val c = Q.colors
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(q.nom, style = Q.type.bodyMedium, color = c.text)
            Text(q.tafsilot, style = Q.type.bodySmall, color = c.textMute)
        }
        Box(Modifier.fillMaxWidth().height(6.dp).background(c.border, Q.shape.small)) {
            if (f > 0) Box(Modifier.fillMaxWidth(f / 100f).height(6.dp).background(darajaRang(QLimit.daraja(f)), Q.shape.small))
        }
    }
}

/** Halqa bosilganda: ikki limit (foiz + tiklanish), reja nomi/muddati, «Ortiqcha uchun balansdan yechish» kaliti, «Token sotib olish», «Rejani o'zgartirish». */
@Composable
fun QObunaPopover(
    sarlavha: String, rejaNom: String?, muddat: String?, limitlar: List<QLimitQator>, ortiqcha: Boolean, ortiqchaBand: Boolean, onOrtiqcha: (Boolean) -> Unit,
    onTokenSotib: () -> Unit, onRejaOzgartir: () -> Unit, onYop: () -> Unit, matn: QObunaPopoverMatn, xato: String? = null,
) {
    val c = Q.colors
    QDialog(rejaNom ?: sarlavha, onYop, dismissText = matn.yopish) {
        if (muddat != null) Text(muddat, style = Q.type.bodySmall, color = c.textMute)
        if (limitlar.isEmpty()) Text(matn.obunaYoq, style = Q.type.bodyMedium, color = c.textMute)
        limitlar.forEach { LimitChiziq(it) }
        if (xato != null) QNote(xato, tone = QTone.Danger)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(matn.ortiqcha, Modifier.weight(1f), style = Q.type.bodyMedium, color = c.text)
            Switch(ortiqcha, { onOrtiqcha(it) }, enabled = !ortiqchaBand)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(matn.tokenSotib, onTokenSotib, kind = QButtonKind.Secondary)
            QButton(matn.rejaOzgartir, onRejaOzgartir, kind = QButtonKind.Primary)
        }
    }
}

data class QObunaKarta(
    val kod: String, val nom: String, val tavsif: String, val narx: String?, val imkoniyatlar: List<String>, val joriy: Boolean, val sotiladi: Boolean,
    /** Bepul reja: «Bepul» matni (narx va QQS yorlig'i o'rniga). Narx FAQAT so'mda (egasi 18.12). */
    val bepulMatn: String? = null,
)

data class QYukQator(val nom: String, val qiymat: String)

/** «Sizning yukingiz»: yuk (qiymat / kvota), baza, ortiq birliklar va oylik jami — hammasi so'mda; [somQqs] — «QQS bilan» izohi. Boss/admin ko'radi. */
data class QObunaYukKarta(val sarlavha: String, val yuk: List<QYukQator>, val baza: QYukQator, val qoshimcha: List<QYukQator>, val jami: QYukQator, val somQqs: String?)

@Composable
private fun YukQatori(q: QYukQator, bold: Boolean = false) {
    val c = Q.colors
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(q.nom, Modifier.weight(1f), style = Q.type.bodySmall, color = if (bold) c.text else c.textMute, fontWeight = if (bold) FontWeight.SemiBold else null)
        Text(q.qiymat, style = Q.type.bodySmall, color = if (bold) c.text else c.textMute, fontWeight = if (bold) FontWeight.Bold else null)
    }
}

data class QObunaEkranMatn(
    val sarlavha: String, val shaxsiy: String, val kompaniya: String, val oylik: String, val yillik: String, val tanlash: String, val narxTez: String, val joriy: String,
    val qqsBilan: String, val rejalarYoq: String, val kompaniyaYoq: String, val orinlar: String, val orqaga: String, val obunaYoq: String,
)

/** Obuna ekrani: Shaxsiy / Kompaniya, Oylik / Yillik, reja kartalari (narx QQS bilan, placeholder = «narx tez orada»), joriy reja va limitlar. */
@Composable
fun QObunaEkran(
    matn: QObunaEkranMatn, yuklanmoqda: Boolean, rejaNom: String?, muddat: String?, limitlar: List<QLimitQator>,
    kompaniyaDaraja: Boolean, onDaraja: (Boolean) -> Unit, kompaniyaMumkin: Boolean, yillik: Boolean, onYillik: (Boolean) -> Unit,
    kartalar: List<QObunaKarta>, band: String?, onTanla: (QObunaKarta) -> Unit, orinlar: Int, onOrinlar: (Int) -> Unit,
    xabar: String?, xabarTone: QTone, onOrqaga: () -> Unit, modifier: Modifier = Modifier, yuk: QObunaYukKarta? = null,
) {
    val c = Q.colors
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Q.layout.gutter), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton("", onOrqaga, kind = QButtonKind.Ghost, icon = QIcons.ArrowLeft)
            Text(matn.sarlavha, style = Q.type.titleMedium, color = c.text)
        }
        if (xabar != null) QNote(xabar, tone = xabarTone)
        QCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(rejaNom ?: matn.obunaYoq, style = Q.type.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.text)
                if (muddat != null) Text(muddat, style = Q.type.bodySmall, color = c.textMute)
                limitlar.forEach { LimitChiziq(it) }
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QButton(matn.shaxsiy, { onDaraja(false) }, kind = if (!kompaniyaDaraja) QButtonKind.Primary else QButtonKind.Secondary)
            QButton(matn.kompaniya, { onDaraja(true) }, kind = if (kompaniyaDaraja) QButtonKind.Primary else QButtonKind.Secondary, enabled = kompaniyaMumkin)
            Box(Modifier.weight(1f))
            QButton(matn.oylik, { onYillik(false) }, kind = if (!yillik) QButtonKind.Primary else QButtonKind.Secondary)
            QButton(matn.yillik, { onYillik(true) }, kind = if (yillik) QButtonKind.Primary else QButtonKind.Secondary)
        }
        if (!kompaniyaMumkin) Text(matn.kompaniyaYoq, style = Q.type.bodySmall, color = c.textMute)
        if (kompaniyaDaraja) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(matn.orinlar, style = Q.type.bodyMedium, color = c.text)
            QButton("−", { onOrinlar((orinlar - 1).coerceAtLeast(1)) }, kind = QButtonKind.Secondary, enabled = orinlar > 1)
            Text(orinlar.toString(), style = Q.type.bodyMedium, fontWeight = FontWeight.Bold, color = c.text)
            QButton("+", { onOrinlar(orinlar + 1) }, kind = QButtonKind.Secondary)
        }
        if (kompaniyaDaraja && yuk != null) QCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(yuk.sarlavha, style = Q.type.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.text)
                yuk.yuk.forEach { YukQatori(it) }
                YukQatori(yuk.baza)
                yuk.qoshimcha.forEach { YukQatori(it) }
                YukQatori(yuk.jami, bold = true)
                if (yuk.somQqs != null) Text(yuk.somQqs, style = Q.type.labelSmall, color = c.textMute)
            }
        }
        if (yuklanmoqda) QLoading()
        else if (kartalar.isEmpty()) Text(matn.rejalarYoq, style = Q.type.bodyMedium, color = c.textMute)
        kartalar.forEach { k ->
            Column(
                Modifier.fillMaxWidth().background(if (k.joriy) c.accentSoft else c.surface, Q.shape.medium)
                    .border(BorderStroke(1.dp, if (k.joriy) c.accent else c.border), Q.shape.medium).padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(k.nom, Modifier.weight(1f, fill = false), style = Q.type.titleMedium, color = c.text)
                    if (k.joriy) QChip(matn.joriy, tone = QTone.Accent)
                }
                if (k.tavsif.isNotBlank()) Text(k.tavsif, style = Q.type.bodySmall, color = c.textMute)
                if (k.bepulMatn != null) Text(k.bepulMatn, style = Q.type.titleMedium, fontWeight = FontWeight.Bold, color = c.text)
                else if (k.narx != null) Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(k.narx, style = Q.type.bodyMedium, fontWeight = FontWeight.Bold, color = c.text)
                    Text(matn.qqsBilan, style = Q.type.labelSmall, color = c.textMute)
                } else Text(matn.narxTez, style = Q.type.bodyMedium, color = c.textMute)
                k.imkoniyatlar.forEach { Text("•  $it", style = Q.type.bodySmall, color = c.text) }
                QButton(matn.tanlash, { onTanla(k) }, kind = QButtonKind.Primary, enabled = k.sotiladi && !k.joriy && band == null, loading = band == k.kod, modifier = Modifier.heightIn(min = 32.dp))
            }
        }
    }
}
