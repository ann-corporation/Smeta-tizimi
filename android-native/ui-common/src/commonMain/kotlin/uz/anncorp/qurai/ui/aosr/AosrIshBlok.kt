package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.theme.Q

/** The list must not stretch the form: this many rows at most, the rest by search (the site shows the same number). */
private const val KORINADI = 30

/** «Akt yoziladigan smeta ishlari» inside the form (site: test02/AktIshTanlash.tsx): the ticked works, and the list to tick one when «Saqlash» had to stop. */
@Composable
internal fun AosrIshBlok(
    c: AosrContext, ishlar: KOut<List<AosrIsh>>?, belgi: Set<Long>, onBelgi: (Set<Long>) -> Unit,
    /** «Saqlash» stopped because no work was ticked. */
    soralgan: Boolean, onQayta: () -> Unit, band: Boolean, onIshsiz: () -> Unit,
) = QPanel {
    val t = c.t
    var query by remember { mutableStateOf("") }
    val hamma = (ishlar as? KOut.Ok)?.v.orEmpty()
    val nomlar = remember(ishlar) { hamma.associateBy({ it.qatorId }, { it.nom }) }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("${t("Akt yoziladigan smeta ishlari")} (${belgi.size})", style = Q.type.titleSmall, color = Q.colors.text)
        belgi.forEach { id ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(nomlar[id] ?: "#$id", Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                QButton(t("Olib tashlash"), { onBelgi(belgi - id) }, kind = QButtonKind.Ghost, enabled = !band)
            }
        }
        if (belgi.isEmpty()) {
            if (soralgan) QNote(t("Akt saqlanmadi: qaysi smeta ishiga yozilayotganini tanlang. Bog‘lanmagan akt ishni yopmaydi."), tone = QTone.Warn)
            else QHint(t("Akt qaysi ishni yopishini tanlang."))
            val mos = remember(ishlar, query) { aosrFormaIshlari(hamma, emptySet(), query) }
            when {
                ishlar == null -> QLoading()
                ishlar is KOut.Fail -> { QNote(t("Bajarilgan ishlar o‘qilmadi"), tone = QTone.Warn); QButton(t("Qayta urinish"), onQayta, enabled = !band) }
                hamma.none { !aosrResursKatmi(it.kat) } -> QHint(t("Bajarilgan ish topilmadi"))
                else -> {
                    QSearchField(query, { query = it }, Modifier.fillMaxWidth(), t("Ish nomi yoki kodi"))
                    LazyColumn(Modifier.heightIn(max = 260.dp)) {
                        items(mos.take(KORINADI), key = { it.qatorId }) { w ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Checkbox(false, { onBelgi(belgi + w.qatorId) }, enabled = !band)
                                Column(Modifier.weight(1f)) {
                                    Text(w.nom, style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 3)
                                    Text(
                                        listOfNotNull(w.kod, w.faktHajm?.let { aosrHajmMatni(it) + (w.birlik?.let { b -> " $b" } ?: "") } ?: "—", if (w.aktBor) null else t("aktsiz")).joinToString(" · "),
                                        style = Q.type.bodySmall, color = Q.colors.textMute,
                                    )
                                }
                            }
                        }
                    }
                    if (mos.size > KORINADI) QHint(t("Yana {n} ta ish bor, nomi bo‘yicha qidiring").replace("{n}", (mos.size - KORINADI).toString()))
                }
            }
            if (soralgan) QButton(t("Ishga bog‘lamasdan saqlash"), onIshsiz, kind = QButtonKind.Ghost, enabled = !band)
        }
    }
}
