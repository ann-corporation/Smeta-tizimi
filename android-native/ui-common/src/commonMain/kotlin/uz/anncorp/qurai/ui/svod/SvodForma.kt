package uz.anncorp.qurai.ui.svod

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSectionLabel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.menyu.qCtrlS
import uz.anncorp.qurai.ui.theme.Q

/*
 * Shartnoma svodining YOZISH shakllari (qo'shish/tahrirlash, DS qo'shish). Platforma (Windows / Android) ma'lumotni :shared turlaridan shu oddiy turlarga
 * o'giradi va [SvodYozCtx] orqali saqlaydi (mavjud /api/sb-yoz, saytdagi bilan bir xil tana). Bu yerda HECH NARSA hisoblanmaydi: uch summa maydoni
 * (summa, QQS, jami) qo'lda kiritiladi va yozilgancha yuboriladi; saqlashni server qiladi. Saqlash xato bo'lsa kiritilgan ma'lumot saqlanib qoladi.
 */

/** [ref] = opaque platform data of an existing party (its server row), returned unchanged. */
data class SvodTomon(val rol: String, val nom: String, val inn: String, val ref: Any? = null)

data class SvodForma(
    val id: Long?, val versiya: Long?, val loyihaId: Long?, val raqam: String, val nom: String, val turi: String, val asosiy: Boolean,
    val summaBezNds: String, val nds: String, val jamiNdsBilan: String, val izoh: String, val tomonlar: List<SvodTomon>, val obyektlar: List<Long>,
)

data class SvodLoyiha(val id: Long, val nom: String)
data class SvodObyekt(val id: Long, val nom: String, val loyihaId: Long?, val asosiyShartnomaId: Long?)
data class SvodDsKirish(val sana: String, val raqam: String, val jamiNdsBilan: String, val izoh: String)

/** The platform side: validation text keys and saving. [saqla] / [dsSaqla] return null on success, else the (already translated) error text. */
class SvodYozCtx(
    val t: (String) -> String,
    val loyihalar: List<SvodLoyiha>,
    val obyektlar: List<SvodObyekt>,
    val xatolar: (SvodForma) -> List<Pair<String, String>>,
    val mumkin: (SvodForma, SvodObyekt) -> Boolean,
    val saqla: suspend (SvodForma) -> String?,
    val dsXato: (SvodDsKirish) -> String?,
    val dsSaqla: suspend (SvodDsKirish) -> String?,
)

@Composable
fun SvodShartnomaForma(initial: SvodForma, ctx: SvodYozCtx, onSaved: () -> Unit, onBekor: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    var f by remember(initial) { mutableStateOf(initial) }
    var busy by remember { mutableStateOf(false) }
    var xabar by remember { mutableStateOf<String?>(null) }
    val mavjud = f.id != null
    val xatolar = ctx.xatolar(f)
    val mumkin = !busy && xatolar.isEmpty()
    fun saqla() {
        if (busy) return
        busy = true; xabar = null
        scope.launch { val e = ctx.saqla(f); busy = false; if (e == null) onSaved() else xabar = e }
    }
    Column(Modifier.fillMaxWidth().qCtrlS(mumkin) { saqla() }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(t(if (mavjud) "Shartnomani tahrirlash" else "Yangi shartnoma"), style = Q.type.titleMedium, color = Q.colors.text)
        QSelect(ctx.loyihalar.firstOrNull { it.id == f.loyihaId }, ctx.loyihalar, { it.nom }, { f = f.copy(loyihaId = it.id) }, title = t("Loyiha"), enabled = !mavjud, fill = true)
        QInput(f.raqam, { f = f.copy(raqam = it) }, Modifier.fillMaxWidth(), label = t("Raqam"))
        QInput(f.nom, { f = f.copy(nom = it) }, Modifier.fillMaxWidth(), label = t("Nomi"))
        QInput(f.turi, { f = f.copy(turi = it) }, Modifier.fillMaxWidth(), label = t("Turi"))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Checkbox(f.asosiy, { f = f.copy(asosiy = it) }, enabled = !mavjud)
            Text(t("Asosiy shartnoma (buyurtmachi ↔ pudratchi)"), style = Q.type.bodyMedium, color = Q.colors.text)
        }
        QSectionLabel(t("Summa (qo‘lda kiritiladi, hisoblanmaydi)"))
        QInput(f.summaBezNds, { f = f.copy(summaBezNds = it) }, Modifier.fillMaxWidth(), label = t("Summa (QQSsiz)"))
        QInput(f.nds, { f = f.copy(nds = it) }, Modifier.fillMaxWidth(), label = t("QQS"))
        QInput(f.jamiNdsBilan, { f = f.copy(jamiNdsBilan = it) }, Modifier.fillMaxWidth(), label = t("Jami (QQS bilan)"))
        QInput(f.izoh, { f = f.copy(izoh = it) }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)

        QSectionLabel(t("Tomonlar"))
        f.tomonlar.forEachIndexed { i, x ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    QInput(x.rol, { v -> f = f.copy(tomonlar = f.tomonlar.toMutableList().also { it[i] = x.copy(rol = v) }) }, Modifier.fillMaxWidth(), label = t("Rol"))
                    QInput(x.nom, { v -> f = f.copy(tomonlar = f.tomonlar.toMutableList().also { it[i] = x.copy(nom = v) }) }, Modifier.fillMaxWidth(), label = t("Nomi"))
                    QInput(x.inn, { v -> f = f.copy(tomonlar = f.tomonlar.toMutableList().also { it[i] = x.copy(inn = v) }) }, Modifier.fillMaxWidth(), label = t("STIR"))
                }
                QButton(t("O‘chirish"), { f = f.copy(tomonlar = f.tomonlar.filterIndexed { j, _ -> j != i }) }, kind = QButtonKind.Ghost)
            }
        }
        if (f.tomonlar.size < 30) QButton(t("Tomon qo‘shish"), { f = f.copy(tomonlar = f.tomonlar + SvodTomon("", "", "")) }, kind = QButtonKind.Ghost)

        QSectionLabel(t("Obyektlar"))
        if (ctx.obyektlar.isEmpty()) QHint(t("Obyektlar yo‘q"))
        ctx.obyektlar.forEach { o ->
            val ruxsat = ctx.mumkin(f, o)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Checkbox(o.id in f.obyektlar, { on -> f = f.copy(obyektlar = if (on) (f.obyektlar + o.id).distinct() else f.obyektlar - o.id) }, enabled = ruxsat || o.id in f.obyektlar)
                Text(o.nom, style = Q.type.bodyMedium, color = if (ruxsat) Q.colors.text else Q.colors.textMute)
            }
        }
        if (xatolar.isNotEmpty()) QNote(xatolar.joinToString("; ") { t(it.second) }, tone = QTone.Warn)
        xabar?.let { QNote(it, tone = QTone.Danger) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Saqlash"), { saqla() }, kind = QButtonKind.Primary, enabled = mumkin, loading = busy)
            QButton(t("Bekor"), onBekor, kind = QButtonKind.Ghost, enabled = !busy)
        }
    }
}

@Composable
fun SvodDsForma(shartnomaNom: String, ctx: SvodYozCtx, onSaved: () -> Unit, onBekor: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    var d by remember { mutableStateOf(SvodDsKirish("", "", "", "")) }
    var busy by remember { mutableStateOf(false) }
    var xabar by remember { mutableStateOf<String?>(null) }
    val xato = ctx.dsXato(d)
    val mumkin = !busy && xato == null
    fun saqla() {
        if (busy) return
        busy = true; xabar = null
        scope.launch { val e = ctx.dsSaqla(d); busy = false; if (e == null) onSaved() else xabar = e }
    }
    Column(Modifier.fillMaxWidth().qCtrlS(mumkin) { saqla() }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(t("Qo‘shimcha kelishuv (DS)") + " · " + shartnomaNom, style = Q.type.titleMedium, color = Q.colors.text)
        QDateField(d.sana.ifBlank { null }, { d = d.copy(sana = it) }, label = t("Sana"))
        QInput(d.raqam, { d = d.copy(raqam = it) }, Modifier.fillMaxWidth(), label = t("Raqam"))
        QInput(d.jamiNdsBilan, { d = d.copy(jamiNdsBilan = it) }, Modifier.fillMaxWidth(), label = t("Jami (QQS bilan)"), hint = t("Qo‘lda kiritiladi, hisoblanmaydi"))
        QInput(d.izoh, { d = d.copy(izoh = it) }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
        xato?.let { QHint(t(it)) }
        xabar?.let { QNote(it, tone = QTone.Danger) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Saqlash"), { saqla() }, kind = QButtonKind.Primary, enabled = mumkin, loading = busy)
            QButton(t("Bekor"), onBekor, kind = QButtonKind.Ghost, enabled = !busy)
        }
    }
}
