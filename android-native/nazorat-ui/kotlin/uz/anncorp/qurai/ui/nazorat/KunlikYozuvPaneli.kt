package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn

/**
 * «Save today's report»: one button, an optional note. The server composes the report. [natija] is a ready (translated) outcome line,
 * [xato] marks it as a rejection. The typed note is kept until the write is accepted or queued.
 */
@Composable
fun KunlikYozuvPaneli(lang: Lang, band: Boolean, natija: String?, xato: Boolean, izohniTozala: Int, onSaqla: (String) -> Unit) {
    val t = remember(lang) { NMatn(lang) }
    var izoh by rememberSaveable(izohniTozala) { mutableStateOf("") }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QInput(izoh, { izoh = it.take(2000) }, Modifier.fillMaxWidth(), label = t("Izoh (ixtiyoriy)"), singleLine = false)
        QButton(t("Bugungi hisobotni yig‘ish va saqlash"), { onSaqla(izoh) }, kind = QButtonKind.Primary, loading = band, enabled = !band, fill = true)
        natija?.let { QNote(it, tone = if (xato) QTone.Danger else QTone.Ok) }
        QHint(t("Server o‘zi yig‘adi: fakt, tabel, to‘xtalish, talabnomalar. Texnika reyslari va foto soni bu yerda yig‘ilmaydi — bugungi oldingi hisobotdagisi saqlanadi."))
    }
}
