package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.HseBugunMalumot
import uz.anncorp.smeta.core.nazorat.HseJavob
import uz.anncorp.smeta.core.nazorat.HseOdam
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.nazorat.SIZ_KATALOG
import uz.anncorp.smeta.core.nazorat.hseBugun
import uz.anncorp.smeta.core.nazorat.sizYoz
import uz.anncorp.smeta.core.nazorat.sizYozBody
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

/** «HSE today»: permits, certificates, PPE; one button hands out PPE (online only, the form keeps its input on failure). */
@Composable
fun HseBugunEkrani(api: BffApi, kompaniyaId: Long, lang: Lang, openWeb: ((String) -> Unit)? = null) {
    val t = remember(lang) { NMatn(lang) }
    var nonce by remember(kompaniyaId) { mutableStateOf(0) }
    var javob by remember(kompaniyaId) { mutableStateOf<HseJavob?>(null) }
    var berish by remember(kompaniyaId) { mutableStateOf(false) }
    var yozildi by remember(kompaniyaId) { mutableStateOf(false) }
    LaunchedEffect(kompaniyaId, lang, nonce) { javob = null; javob = hseBugun(api, t, kompaniyaId) }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        when (val j = javob) {
            null -> QLoading()
            is HseJavob.Xato -> {
                QNote(j.matn, tone = if (j.yoqilmagan) QTone.Info else QTone.Warn)
                if (!j.yoqilmagan) QButton(t("Qayta urinish"), { nonce++ }, kind = QButtonKind.Secondary)
            }
            is HseJavob.Ok -> {
                if (yozildi) QNote(t("SIZ berildi deb yozildi"), tone = QTone.Ok)
                Korinish(t, j.v.korinish, openWeb) {
                    QButton(t("SIZ berish"), { berish = true; yozildi = false }, kind = QButtonKind.Primary, enabled = j.v.odamlar.isNotEmpty(), fill = true)
                }
                if (berish) SizBerish(api, t, kompaniyaId, j.v, onYop = { berish = false }, onYozildi = { berish = false; yozildi = true; nonce++ })
            }
        }
    }
}

@Composable
internal fun SizBerish(api: BffApi, t: NMatn, kompaniyaId: Long, m: HseBugunMalumot, onYop: () -> Unit, onYozildi: () -> Unit) {
    val scope = rememberCoroutineScope()
    var odam by remember { mutableStateOf<HseOdam?>(null) }
    var kod by remember { mutableStateOf<String?>(null) }
    var qidir by remember { mutableStateOf("") }
    var boshqaNom by remember { mutableStateOf("") }
    var olcham by remember { mutableStateOf("") }
    var soni by remember { mutableStateOf("1") }
    var imzo by remember { mutableStateOf(false) }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    // One operation id per filled form: a repeated press after a lost answer cannot create a second card.
    val op = remember(odam?.kadrId, kod, boshqaNom, olcham, soni, imzo) { UUID.randomUUID().toString() }
    val n = soni.toIntOrNull()?.takeIf { it in 1..100 }
    val tayyor = odam != null && kod != null && n != null && (kod != "boshqa" || boshqaNom.trim().length >= 2) && !band
    QDialog(
        t("SIZ berish"), onYop, confirm = t("Saqlash"), dismissText = t("Bekor qilish"), confirmEnabled = tayyor,
        onConfirm = {
            band = true; xato = null
            scope.launch {
                val sana = LocalDate.now(ZoneId.of("Asia/Tashkent")).toString()
                val x = sizYoz(api, t, sizYozBody(kompaniyaId, op, odam!!.kadrId, sana, kod!!, boshqaNom, olcham, n!!, imzo))
                band = false
                if (x == null) onYozildi() else xato = x
            }
        },
    ) {
        Column(Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val o = odam
            val k = kod
            when {
                o == null -> {
                    QInput(qidir, { qidir = it }, Modifier.fillMaxWidth(), label = t("Xodim"))
                    m.odamlar.filter { it.ism.contains(qidir.trim(), ignoreCase = true) }.take(30).forEach { x -> QListRow(x.ism, sub = x.lavozim, onClick = { odam = x; qidir = "" }) }
                }
                k == null -> {
                    QListRow(o.ism, sub = o.lavozim, onClick = { odam = null })
                    QInput(qidir, { qidir = it }, Modifier.fillMaxWidth(), label = t("SIZ turi"))
                    SIZ_KATALOG.filter { it.nom(t.lang).contains(qidir.trim(), ignoreCase = true) }.forEach { x -> QListRow(x.nom(t.lang), onClick = { kod = x.kod; qidir = "" }) }
                }
                else -> {
                    QListRow(o.ism, sub = o.lavozim, onClick = { odam = null })
                    QListRow(SIZ_KATALOG.first { it.kod == k }.nom(t.lang), onClick = { kod = null })
                    if (k == "boshqa") QInput(boshqaNom, { boshqaNom = it.take(200) }, Modifier.fillMaxWidth(), label = t("Nomi"))
                    QInput(soni, { soni = it.filter(Char::isDigit).take(3) }, Modifier.fillMaxWidth(), label = t("Soni"), isError = n == null)
                    QInput(olcham, { olcham = it.take(40) }, Modifier.fillMaxWidth(), label = t("O‘lcham (ixtiyoriy)"))
                    QListRow(t("Xodim kartochkaga imzo qo‘ydi"), sub = if (imzo) t("Ha") else t("Yo‘q"), selected = imzo, onClick = { imzo = !imzo })
                }
            }
            xato?.let { QNote(it, tone = QTone.Danger) }
        }
    }
}
