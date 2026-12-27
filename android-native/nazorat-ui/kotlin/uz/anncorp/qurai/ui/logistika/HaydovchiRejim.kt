package uz.anncorp.qurai.ui.logistika

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QQobiqTelefon
import uz.anncorp.qurai.ui.nav.QRailItem
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.TorQobiq
import uz.anncorp.smeta.core.qobiq.TorTab
import uz.anncorp.smeta.feature.haydovchi.YtProfilJavob
import uz.anncorp.smeta.feature.logistika.YaqinYuk

/*
 * The driver-only shell («Haydovchi rejimi»): four tabs, nothing else. Drawing only; the phone app feeds it.
 */

private fun t(k: String, lang: Lang) = SiteI18n.t(k, lang)

/** Bottom bar + title: the same bar as the normal phone shell, with the narrow role's tabs. */
@Composable
fun TorQobiqKorinish(q: TorQobiq, tanlangan: TorTab, lang: Lang, onTanla: (TorTab) -> Unit, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val rels = q.tablar.map { QRailItem(it.kod, t(it.nom, lang), QIcons.byName[it.belgi] ?: QIcons.Truck) }
    QQobiqTelefon(
        rels, tanlangan.kod, { kod -> q.tablar.firstOrNull { it.kod == kod }?.let(onTanla) }, modifier,
        topBar = { Text(t(tanlangan.nom, lang), Modifier.padding(horizontal = 16.dp, vertical = 14.dp), style = Q.type.titleLarge, color = Q.colors.text) },
    ) { content() }
}

/** First run: the whole job in three steps. */
@Composable
fun UchQadam(lang: Lang, onBoshladik: () -> Unit, modifier: Modifier = Modifier) {
    val c = Q.colors
    Column(modifier.fillMaxSize().background(c.bg).verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(t("Uch qadam", lang), style = Q.type.headlineSmall, color = c.text)
        listOf(
            Triple("Mashina", "Mashinangiz ma’lumotini bir marta kiritasiz.", QIcons.Truck),
            Triple("Yuk", "Liniyaga chiqasiz va yukni qabul qilasiz.", QIcons.Package),
            Triple("Yetkazish", "Katta tugmani bosib borasiz, oxirida foto.", QIcons.MapPin),
        ).forEachIndexed { i, (nom, izoh, belgi) ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(14.dp)).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).clip(CircleShape).background(c.accentSoft), contentAlignment = Alignment.Center) {
                    androidx.compose.material3.Icon(belgi, null, Modifier.size(26.dp), tint = c.accentText)
                }
                Column(Modifier.padding(start = 14.dp)) {
                    Text("${i + 1}. " + t(nom, lang), style = Q.type.titleMedium, color = c.text)
                    Text(t(izoh, lang), style = Q.type.bodyMedium, color = c.textDim)
                }
            }
        }
        KattaTugma(t("Boshladik", lang), onBoshladik)
    }
}

/** A free load nearby: from → to, distance, cargo; take it, or name a price. */
@Composable
fun YaqinKarta(x: YaqinYuk, lang: Lang, band: Boolean, onQabul: (Double?) -> Unit, modifier: Modifier = Modifier) {
    val c = Q.colors
    var narx by remember(x.id) { mutableStateOf("") }
    val taklif = narx.replace(" ", "").replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(14.dp)).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text((x.aNom ?: t("joy noma’lum", lang)) + " → " + (x.bNom ?: t("joy noma’lum", lang)), style = Q.type.titleMedium, color = c.text, maxLines = 3)
        Text(listOfNotNull(x.nom, x.tonna?.let { tonnaMatni(it) + " " + t("t", lang) } ?: x.hajm?.let { tonnaMatni(it) + " m³" }).joinToString(" · "), style = Q.type.bodyMedium, color = c.text, maxLines = 2)
        Text(
            listOfNotNull(
                x.yolKm?.let { t("Sizdan {n} km", lang).replace("{n}", tonnaMatni(kotlin.math.round(it * 10) / 10)) } ?: t("masofa hisoblanmadi", lang),
                x.masofaKm?.let { t("Yo‘l {n} km", lang).replace("{n}", kotlin.math.round(it).toLong().toString()) },
                x.sana?.take(10),
            ).joinToString(" · "), style = Q.type.bodySmall, color = c.textDim,
        )
        x.narx?.let { Text(formatMoney(it) + " " + t("so‘m", lang) + " · " + t("QQS siz", lang), style = Q.type.titleLarge, color = c.text) }
        if (x.qatiy) KattaTugma(t("Qabul qilish", lang), { onQabul(null) }, enabled = !band)
        else {
            QInput(narx, { narx = it.take(16) }, Modifier.fillMaxWidth(), placeholder = t("Narx (QQS siz)", lang), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            QButton(t("Taklif berish", lang), { onQabul(taklif) }, Modifier.fillMaxWidth().heightIn(min = 52.dp), QButtonKind.Primary, enabled = !band && taklif != null, fill = true)
        }
    }
}

/** A tab with nothing to list says why, and where to go: never a blank page. */
@Composable
fun BoshXabar(matn: String, lang: Lang, modifier: Modifier = Modifier, tugma: String? = null, onTugma: () -> Unit = {}) {
    Column(modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(t(matn, lang), style = Q.type.bodyLarge, color = Q.colors.textDim)
        if (tugma != null) QButton(t(tugma, lang), onTugma, Modifier.heightIn(min = 52.dp), QButtonKind.Primary)
    }
}

@Composable
private fun Tanlov(nom: String, tanlangan: Boolean, modifier: Modifier, onClick: () -> Unit) {
    QButton(nom, onClick, modifier.heightIn(min = 48.dp), if (tanlangan) QButtonKind.Primary else QButtonKind.Secondary, fill = true)
}

/** «Men»: who he is, rating, vehicles, language, theme, help, exit. [onToliq] only for a person who also has other work. */
@Composable
fun HaydovchiMen(
    profil: YtProfilJavob?, lang: Lang, til: String, mavzu: String, onTil: (String) -> Unit, onMavzu: (String) -> Unit,
    onSayt: () -> Unit, onYordam: () -> Unit, onToliq: (() -> Unit)?, onChiqish: () -> Unit, modifier: Modifier = Modifier,
) {
    val c = Q.colors
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val p = profil?.profil
        if (p != null) {
            Column {
                Text(p.ism, style = Q.type.headlineSmall, color = c.text)
                p.telefon?.takeIf { it.isNotBlank() }?.let { Text(it, style = Q.type.bodyMedium, color = c.textDim) }
                val r = p.reytingOrtacha
                Text(
                    if (r != null && p.reytingSoni > 0) "★ " + tonnaMatni(kotlin.math.round(r * 10) / 10) + " · " + t("{n} ta baho", lang).replace("{n}", p.reytingSoni.toString()) else t("Hali baho yo‘q", lang),
                    style = Q.type.titleMedium, color = c.text,
                )
            }
            profil.mashinalar.forEach { m ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(12.dp)).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    androidx.compose.material3.Icon(QIcons.Truck, null, Modifier.size(24.dp), tint = c.accentText)
                    Text(listOfNotNull(m.raqam.takeIf { it.isNotBlank() }, m.turi.takeIf { it.isNotBlank() }, m.tonna?.let { tonnaMatni(it) + " " + t("t", lang) }).joinToString(" · "),
                        Modifier.padding(start = 12.dp), style = Q.type.titleSmall, color = c.text)
                }
            }
        }
        QButton(t("Mashina va hujjatlar (saytda)", lang), onSayt, Modifier.fillMaxWidth().heightIn(min = 52.dp), QButtonKind.Secondary, fill = true)
        Text(t("Til", lang), style = Q.type.labelLarge, color = c.textDim)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("uz" to "O‘zbekcha", "ru" to "Русский", "en" to "English").forEach { (k, nom) -> Tanlov(nom, til == k, Modifier.weight(1f)) { onTil(k) } }
        }
        Text(t("Mavzu", lang), style = Q.type.labelLarge, color = c.textDim)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("DARK" to "Qorong‘i", "LIGHT" to "Yorug‘", "SYSTEM" to "Tizim").forEach { (k, nom) -> Tanlov(t(nom, lang), mavzu == k, Modifier.weight(1f)) { onMavzu(k) } }
        }
        QButton(t("Qanday ishlaydi", lang), onYordam, Modifier.fillMaxWidth().heightIn(min = 52.dp), QButtonKind.Ghost, fill = true)
        if (onToliq != null) QButton(t("To‘liq ko‘rinish", lang), onToliq, Modifier.fillMaxWidth().heightIn(min = 52.dp), QButtonKind.Secondary, fill = true)
        QButton(t("Tizimdan chiqish", lang), onChiqish, Modifier.fillMaxWidth().heightIn(min = 52.dp), QButtonKind.Ghost, fill = true)
    }
}
