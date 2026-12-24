package uz.anncorp.qurai.ui.logistika

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.haydovchi.MASHINA_TURLARI
import uz.anncorp.smeta.feature.haydovchi.MashinaKirim
import uz.anncorp.smeta.feature.haydovchi.SIGIMLAR
import uz.anncorp.smeta.feature.haydovchi.royxatYetmaydi

private fun t(uz: String, l: Lang) = SiteI18n.t(uz, l)

/** One choice square: selected = accent border and fill. */
@Composable
private fun Katak(nom: String, tanlangan: Boolean, onClick: () -> Unit, modifier: Modifier, izoh: String? = null) {
    val c = Q.colors
    Column(
        modifier.heightIn(min = 56.dp).clip(RoundedCornerShape(12.dp)).background(if (tanlangan) c.accentSoft else c.surface)
            .border(if (tanlangan) 2.dp else 1.dp, if (tanlangan) c.accent else c.border, RoundedCornerShape(12.dp))
            .clickable(role = Role.RadioButton, onClick = onClick).semantics { selected = tanlangan }.padding(10.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(nom, style = Q.type.titleSmall, color = c.text, textAlign = TextAlign.Center)
        if (izoh != null) Text(izoh, style = Q.type.bodySmall, color = c.textDim, textAlign = TextAlign.Center)
    }
}

@Composable
private fun <T> Panjara(royxat: List<T>, ustun: Int, katak: @Composable (T, Modifier) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        royxat.chunked(ustun).forEach { qator ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                qator.forEach { katak(it, Modifier.weight(1f)) }
                repeat(ustun - qator.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/**
 * Vehicle entry, the only thing a driver is asked: type and tonnes by tapping, the plate by typing. Name and phone come from the account and
 * are shown as fields only when the account has none ([kimMalum] = false). [qolda] = a capacity that is not on the list is being typed.
 */
@Composable
fun HaydovchiRoyxatForma(
    k: MashinaKirim, qolda: Boolean, kimMalum: Boolean, band: Boolean, xato: String?, lang: Lang,
    onOzgardi: (MashinaKirim) -> Unit, onQolda: (Boolean) -> Unit, onKim: () -> Unit, onYubor: () -> Unit, onOrqaga: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Q.colors
    val yetmaydi = royxatYetmaydi(k)
    Box(modifier.fillMaxSize().background(c.bg), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            QButton(t("Orqaga", lang), onOrqaga, kind = QButtonKind.Ghost)
            Text(t("Haydovchi bo‘lish", lang), style = Q.type.headlineSmall, color = c.text)
            Text(t("Kompaniya, taklif kodi yoki hujjat kerak emas. Bir daqiqa — va yuklar ro‘yxati ochiladi.", lang), style = Q.type.bodyMedium, color = c.textDim)
            if (kimMalum) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("${k.ism} · ${k.telefon}", Modifier.weight(1f), style = Q.type.bodyMedium, color = c.text)
                    QButton(t("O‘zgartirish", lang), onKim, kind = QButtonKind.Ghost)
                }
            } else {
                QInput(k.ism, { onOzgardi(k.copy(ism = it.take(80))) }, Modifier.fillMaxWidth(), label = t("Ismingiz", lang))
                QInput(k.telefon, { onOzgardi(k.copy(telefon = it.take(24))) }, Modifier.fillMaxWidth(), label = t("Telefon", lang), placeholder = "+998 90 123 45 67",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone))
            }
            Text(t("Mashinangiz qanday?", lang), style = Q.type.titleMedium, color = c.text)
            Panjara(MASHINA_TURLARI, 2) { m, md -> Katak(t(m.second, lang), k.turi == m.first, { onOzgardi(k.copy(turi = m.first)) }, md, t(m.third, lang)) }
            Text(t("Necha tonna ko‘taradi?", lang), style = Q.type.titleMedium, color = c.text)
            Panjara(SIGIMLAR + "", 4) { s, md ->
                if (s.isEmpty()) Katak(t("Boshqa", lang), qolda, { onQolda(true); onOzgardi(k.copy(tonna = "")) }, md)
                else Katak("$s ${t("t", lang)}", !qolda && k.tonna == s, { onQolda(false); onOzgardi(k.copy(tonna = s)) }, md)
            }
            if (qolda) QInput(k.tonna, { onOzgardi(k.copy(tonna = it.take(6))) }, Modifier.fillMaxWidth(), label = t("Sig‘im, tonna", lang),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            QInput(k.raqam, { onOzgardi(k.copy(raqam = it.uppercase().take(14))) }, Modifier.fillMaxWidth(), label = t("Davlat raqami", lang), placeholder = "01 A 123 BC",
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters))
            if (xato != null) Text(t(xato, lang), style = Q.type.bodyMedium, color = c.danger)
            QButton(t("Yuklarni ko‘rish", lang), onYubor, Modifier.fillMaxWidth().heightIn(min = 56.dp), QButtonKind.Primary, enabled = !band && yetmaydi == null, fill = true)
            if (yetmaydi != null) Text(t(yetmaydi, lang), Modifier.fillMaxWidth(), style = Q.type.bodySmall, color = c.textDim, textAlign = TextAlign.Center)
        }
    }
}
