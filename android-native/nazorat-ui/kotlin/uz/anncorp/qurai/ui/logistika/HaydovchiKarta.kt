package uz.anncorp.qurai.ui.logistika

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.ui.semantics.Role
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QButtonSlot
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.logistika.Bekat
import uz.anncorp.smeta.feature.logistika.Daromad
import uz.anncorp.smeta.feature.logistika.Manzil
import uz.anncorp.smeta.feature.logistika.Taklif

/*
 * The driver's trip, drawn for a phone held in one hand: where to go now (big), the trip as a picture (steps and stops as dots), «open in
 * navigator», and one big button. Stateless: the Android screen owns the queue, photos and location; no coordinates and no money math here.
 */

private fun t(uz: String, l: Lang) = SiteI18n.t(uz, l)

private val QADAM_YORLIQ = listOf("keldi" to "Keldim", "yuklandi" to "Yukladim", "yolda" to "Yo‘lda", "yetkazdi" to "Yetkazdim")

/** The four steps as one line of dots: filled = done, ring = next. No numbers. */
@Composable
fun QadamYoli(joriy: String, lang: Lang, modifier: Modifier = Modifier) {
    val c = Q.colors
    val tugagan = QADAM_YORLIQ.indexOfFirst { it.first == joriy }
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
        QADAM_YORLIQ.forEachIndexed { i, (_, nom) ->
            val ok = i <= tugagan; val navbatdagi = i == tugagan + 1
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f).height(3.dp).background(if (i == 0) c.surface else if (ok) c.ok else c.border))
                    Box(
                        Modifier.size(28.dp).clip(CircleShape).background(if (ok) c.ok else c.surface)
                            .border(2.dp, if (ok) c.ok else if (navbatdagi) c.accent else c.border, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) { if (ok) Icon(QIcons.Check, null, Modifier.size(16.dp), tint = c.surface) else if (navbatdagi) Box(Modifier.size(10.dp).clip(CircleShape).background(c.accent)) }
                    Box(Modifier.weight(1f).height(3.dp).background(if (i == QADAM_YORLIQ.lastIndex) c.surface else if (i < tugagan) c.ok else c.border))
                }
                Text(t(nom, lang), style = Q.type.labelSmall, color = if (navbatdagi) c.text else c.textDim, textAlign = TextAlign.Center, maxLines = 2,
                    fontWeight = if (navbatdagi) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
    }
}

/** «Where now»: the site's wording + the place name, large. */
@Composable
fun ManzilBlok(m: Manzil, lang: Lang, modifier: Modifier = Modifier) {
    val c = Q.colors
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.accentSoft).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(QIcons.MapPin, null, Modifier.size(28.dp), tint = c.accentText)
        Column(Modifier.weight(1f).padding(start = 10.dp)) {
            Text(t(m.sarlavha, lang), style = Q.type.labelLarge, color = c.accentText)
            Text(m.nom?.takeIf { it.isNotBlank() } ?: t("joy noma’lum", lang), style = Q.type.titleLarge, color = c.text, maxLines = 3)
        }
    }
}

/** Unloading stops in order: done = check, current = accent. */
@Composable
fun BekatRoyxati(bekatlar: List<Bekat>, lang: Lang, modifier: Modifier = Modifier) {
    if (bekatlar.isEmpty()) return
    val c = Q.colors
    val joriy = bekatlar.firstOrNull { !it.tushirilgan }?.id
    Column(modifier.fillMaxWidth()) {
        bekatlar.forEachIndexed { i, b ->
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.width(2.dp).height(6.dp).background(if (i == 0) c.surface else c.border))
                    Box(
                        Modifier.size(18.dp).clip(CircleShape).background(if (b.tushirilgan) c.ok else if (b.id == joriy) c.accent else c.surface)
                            .border(2.dp, if (b.tushirilgan) c.ok else if (b.id == joriy) c.accent else c.border, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) { if (b.tushirilgan) Icon(QIcons.Check, null, Modifier.size(12.dp), tint = c.surface) }
                    Box(Modifier.width(2.dp).height(6.dp).background(if (i == bekatlar.lastIndex) c.surface else c.border))
                }
                Text(b.nom + (b.tonna?.let { " · " + tonnaMatni(it) + " " + t("t", lang) } ?: ""), Modifier.padding(start = 10.dp),
                    style = Q.type.bodyMedium, color = if (b.tushirilgan) c.textDim else c.text, maxLines = 2)
            }
        }
    }
}

internal fun tonnaMatni(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString().replace('.', ',')

@Composable
fun NavigatorTugma(lang: Lang, onClick: () -> Unit, modifier: Modifier = Modifier) =
    QButton(t("Navigatorda ochish", lang), onClick, modifier.fillMaxWidth().heightIn(min = 56.dp), QButtonKind.Secondary, icon = QIcons.MapPin, fill = true)

/** The one big step button. */
@Composable
fun KattaTugma(matn: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    QButtonSlot(onClick, modifier.fillMaxWidth().heightIn(min = 72.dp), QButtonKind.Primary, enabled = enabled, fill = true) {
        Text(matn, style = Q.type.titleLarge, textAlign = TextAlign.Center)
    }
}

/** Unsent step: says so and offers one «again» press. */
@Composable
fun YuborilmadiBlok(lang: Lang, onQayta: () -> Unit, modifier: Modifier = Modifier) {
    val c = Q.colors
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, c.warn, RoundedCornerShape(12.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(QIcons.RefreshCw, null, Modifier.size(20.dp), tint = c.warn)
            Text(t("Yuborilmadi — telefonda saqlandi", lang), Modifier.padding(start = 8.dp), style = Q.type.titleSmall, color = c.text)
        }
        QButton(t("Qayta yuborish", lang), onQayta, Modifier.fillMaxWidth().heightIn(min = 48.dp), QButtonKind.Secondary, fill = true)
    }
}

/** The one switch of the home: on the line = offers may come. */
@Composable
fun LiniyaKarta(onlayn: Boolean, band: Boolean, lang: Lang, onAlmashtir: () -> Unit, modifier: Modifier = Modifier) {
    val c = Q.colors
    Column(
        modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (onlayn) c.okSoft else c.surface).border(2.dp, if (onlayn) c.ok else c.border, RoundedCornerShape(14.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // The whole row is the switch; the words state the current state in the first person (same words as the site).
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).toggleable(onlayn, enabled = !band, role = Role.Switch) { onAlmashtir() },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(14.dp).clip(CircleShape).background(if (onlayn) c.ok else c.textDim))
            Text(t(if (onlayn) "Liniyadaman" else "Liniyada emasman", lang), Modifier.weight(1f).padding(horizontal = 10.dp), style = Q.type.titleLarge, color = c.text)
            Switch(checked = onlayn, onCheckedChange = null, enabled = !band, colors = SwitchDefaults.colors(checkedTrackColor = c.ok))
        }
        if (onlayn) Text(t("Joy 10 daqiqadan eskirsa yangi taklif kelmaydi. Yangilash uchun o‘chirib qayta yoqing.", lang), style = Q.type.bodySmall, color = c.textDim)
    }
}

/** A new order, big: from → to by place names, distance, cargo, price; Accept / Skip. */
@Composable
fun TaklifKarta(x: Taklif, lang: Lang, band: Boolean, onQabul: () -> Unit, onOtkaz: () -> Unit, modifier: Modifier = Modifier) {
    val c = Q.colors
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).border(2.dp, c.accent, RoundedCornerShape(14.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(t("Yangi buyurtma", lang), style = Q.type.labelLarge, color = c.accentText)
        listOf(true to x.aNom, false to x.bNom).forEach { (dan, nom) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(14.dp).clip(CircleShape).background(if (dan) c.accent else c.ok))
                Text(nom?.takeIf { it.isNotBlank() } ?: t("joy noma’lum", lang), Modifier.padding(start = 12.dp), style = Q.type.titleLarge, color = c.text, maxLines = 3)
            }
        }
        Text(listOfNotNull(x.nom, x.tonna?.let { tonnaMatni(it) + " " + t("t", lang) } ?: x.hajm?.let { tonnaMatni(it) + " m³" }).joinToString(" · "), style = Q.type.titleSmall, color = c.text, maxLines = 2)
        Text(
            listOfNotNull(
                x.yolKm?.let { t("Sizdan {n} km", lang).replace("{n}", tonnaMatni(kotlin.math.round(it * 10) / 10)) } ?: t("masofa hisoblanmadi", lang),
                x.masofaKm?.let { t("Yo‘l {n} km", lang).replace("{n}", kotlin.math.round(it).toLong().toString()) },
                x.sana?.take(10),
            ).joinToString(" · "), style = Q.type.bodyMedium, color = c.textDim,
        )
        Text(x.narx?.let { pulMatni(it, lang) + " · " + t("QQS siz", lang) } ?: t("Narx ko‘rsatilmagan", lang), style = Q.type.headlineSmall, color = c.text)
        KattaTugma(t("Qabul qilish", lang), onQabul, enabled = !band)
        QButton(t("O‘tkazib yuborish", lang), onOtkaz, Modifier.fillMaxWidth().heightIn(min = 52.dp), QButtonKind.Ghost, enabled = !band, fill = true)
    }
}

private fun pulMatni(v: Double, lang: Lang): String = formatMoney(v) + " " + t("so‘m", lang)

/** What was delivered today and in the last 7 days, from the trips the server listed. Nothing delivered = no block. */
@Composable
fun DaromadBlok(bugun: Daromad?, hafta: Daromad?, lang: Lang, modifier: Modifier = Modifier) {
    if (hafta == null) return
    val c = Q.colors
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("Bugun" to bugun, "7 kun" to hafta).forEach { (nom, d) ->
            Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(12.dp)).padding(12.dp)) {
                Text(t(nom, lang), style = Q.type.labelMedium, color = c.textDim)
                Text(d?.summa?.let { pulMatni(it, lang) } ?: "—", style = Q.type.titleMedium, color = c.text, maxLines = 1)
                Text(t("{n} ta reys", lang).replace("{n}", (d?.reys ?: 0).toString()), style = Q.type.bodySmall, color = c.textDim)
                if (d != null && d.narxsiz > 0) Text(t("{n} tasining narxi noma’lum", lang).replace("{n}", d.narxsiz.toString()), style = Q.type.bodySmall, color = c.warn)
            }
        }
    }
}

/** Asked once, with the reason; the app sends the position only when a step is pressed. */
@Composable
fun RuxsatKarta(lang: Lang, onHa: () -> Unit, onYoq: () -> Unit, modifier: Modifier = Modifier) {
    val c = Q.colors
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.accentSoft).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(t("Joylashuvga ruxsat berasizmi?", lang), style = Q.type.titleMedium, color = c.text)
        Text(t("Joy faqat tugma bosganingizda yuboriladi: qadamda va liniyaga chiqishda. Yaqin yuk topiladi, yuk egasi kelganingizni ko‘radi. Fonda kuzatilmaydi.", lang), style = Q.type.bodyMedium, color = c.text)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Hozir emas", lang), onYoq, Modifier.weight(1f).heightIn(min = 48.dp), QButtonKind.Ghost, fill = true)
            QButton(t("Ruxsat beraman", lang), onHa, Modifier.weight(1f).heightIn(min = 48.dp), QButtonKind.Primary, fill = true)
        }
    }
}
