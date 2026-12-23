package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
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
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.theme.Q

/*
 * Life cycle of acts on the register and on one act: automatic drafts (open -> mark all -> approve), completeness chips,
 * move to another object, copy to other objects. Writes are online only; the server decides every permission.
 */

@Composable
private fun Belgi(matn: String, bor: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Checkbox(bor, onChange)
        Text(matn, style = Q.type.bodySmall, color = Q.colors.text)
    }
}

/** «Avtomatik qoralamalar»: not part of the real act count until a person approves them. [onDone] gets the message. */
@Composable
internal fun AosrQoralamaPanel(c: AosrContext, akts: List<AosrAkt>, yoza: Boolean, onDone: (Boolean, String) -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    val q = akts.filter { it.holat != "bekor" && aosrAvtoQoralama(it) }
    if (q.isEmpty()) return
    var ochiq by remember { mutableStateOf(false) }
    var sel by remember { mutableStateOf(setOf<Long>()) }
    var busy by remember { mutableStateOf(false) }
    val tayyor = aosrHayotTayyor(akts)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QChip(t("Avtomatik qoralamalar") + ": ${q.size}", tone = QTone.Warn)
        if (yoza) QButton(t("Ko‘rib tasdiqlash"), { sel = emptySet(); ochiq = true }, kind = QButtonKind.Secondary, loading = busy)
    }
    if (!ochiq) return
    QDialog(
        t("Avtomatik qoralamalar"), { ochiq = false }, confirm = t("Haqiqiy akt deb tasdiqlash ({n})").replace("{n}", sel.size.toString()),
        confirmEnabled = tayyor && sel.isNotEmpty() && !busy,
        onConfirm = {
            ochiq = false; busy = true
            scope.launch {
                val r = c.api.tasdiqla(sel.toList())
                busy = false
                when (r) {
                    is KOut.Fail -> onDone(false, r.matn(t))
                    is KOut.Ok -> onDone(r.v.soni > 0, t("Tasdiqlandi: {n} ta akt").replace("{n}", r.v.soni.toString()) +
                        if (r.v.otkazildi.isEmpty()) "" else " · " + t("{n} tasi o‘tkazib yuborildi").replace("{n}", r.v.otkazildi.size.toString()))
                }
            }
        },
    ) {
        if (!tayyor) QNote(t("Bu amal server yangilangach ishlaydi."), tone = QTone.Warn)
        Belgi(t("Hammasini belgilash ({n})").replace("{n}", q.size.toString()), sel.size == q.size) { on -> sel = if (on) q.map { it.id }.toSet() else emptySet() }
        q.take(200).forEach { a ->
            val sabab = aosrQoralamaSababi(a)?.let { aosrQoralamaSababNomi(t, it) }.orEmpty()
            Belgi("№ ${a.raqam.ifBlank { "—" }} · ${a.ishNomi.ifBlank { "—" }} · $sabab", a.id in sel) { on -> sel = if (on) sel + a.id else sel - a.id }
        }
        if (q.size > 200) QHint(t("Ro‘yxat qisqartirildi — qidiruvdan foydalaning"))
    }
}

/** «AOSR to‘liqligi»: counts of what is missing; a chip narrows the register to those acts. */
@Composable
internal fun AosrToliqlikQatori(c: AosrContext, akts: List<AosrAkt>, tanlangan: AosrKamchilik?, onTanla: (AosrKamchilik?) -> Unit) {
    val t = c.t
    val s = aosrToliqlik(akts)
    if (s.haqiqiy == 0) return
    Text(t("To‘liq: {a} / {j}").replace("{a}", s.toliq.toString()).replace("{j}", s.haqiqiy.toString()), style = Q.type.bodySmall, color = Q.colors.textMute)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        AosrKamchilik.entries.forEach { k ->
            val n = s.soni[k] ?: 0
            if (n > 0) QButton("${aosrKamchilikNomi(t, k)}: $n", { onTanla(if (tanlangan == k) null else k) }, kind = if (tanlangan == k) QButtonKind.Primary else QButtonKind.Secondary)
        }
    }
}

/** On one saved act: honest state chain, «move to another object» and «copy to other objects». */
@Composable
internal fun AosrHayotAmallari(c: AosrContext, akt: AosrAkt, hamma: List<AosrAkt>, yoza: Boolean, onDone: (String) -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    val boshqa = c.obyektlar.filter { it.id != akt.obyektId }
    var kochir by remember { mutableStateOf(false) }
    var nusxa by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    val imzo = aosrImzoNomi(t, aosrImzoHolati(akt))
    val zanjir = listOf(
        t("matn") to akt.ishTavsifi.isNotBlank(), t("sana") to (akt.sana != null),
        t("imzo belgisi") to (akt.holat == "qogoz" || akt.holat == "tasdiqlangan"), t("skan") to (akt.skanBor == true),
    )
    Text(zanjir.joinToString(" → ") { (n, ha) -> (if (ha) "✓ " else "– ") + n }, style = Q.type.bodySmall, color = Q.colors.textMute)
    imzo?.let { QChip(it, tone = if (aosrImzoHolati(akt) == AosrImzo.IMZOLANGAN) QTone.Ok else QTone.Warn) }
    xato?.let { QNote(it, tone = QTone.Danger) }
    if (!yoza || akt.holat == "bekor" || boshqa.isEmpty()) return
    if (!aosrHayotTayyor(hamma)) { QHint(t("Bu amal server yangilangach ishlaydi.")); return }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        QButton(t("Boshqa obyektga o‘tkazish"), { kochir = true }, kind = QButtonKind.Secondary, loading = busy)
        QButton(t("Nusxa olish"), { nusxa = true }, kind = QButtonKind.Secondary, enabled = !busy)
    }

    if (kochir) {
        var maqsad by remember { mutableStateOf<AosrObyekt?>(null) }
        var sabab by remember { mutableStateOf("") }
        var raqam by remember { mutableStateOf("") }
        // One operation id per filled form: a retry after a lost answer cannot move the act twice.
        val opId = remember(maqsad, sabab, raqam) { c.api.newId() }
        // The dialog stays open until the server accepts, so the typed reason is not lost offline.
        QDialog(
            t("Boshqa obyektga o‘tkazish"), { kochir = false }, confirm = t("O‘tkazish"), confirmEnabled = maqsad != null && sabab.isNotBlank() && !busy,
            onConfirm = {
                val m = maqsad ?: return@QDialog
                busy = true; xato = null
                scope.launch {
                    val r = c.api.kochir(akt, m.id, sabab, raqam, opId)
                    busy = false
                    when (r) {
                        is KOut.Fail -> xato = r.matn(t)
                        is KOut.Ok -> { kochir = false; onDone(t("✓ Akt o‘tkazildi") + ": " + m.nom + (r.v?.let { " · № $it" } ?: "")) }
                    }
                }
            },
        ) {
            xato?.let { QNote(it, tone = QTone.Danger) }
            QSelect(maqsad, boshqa, { it.nom }, { maqsad = it }, title = t("Obyekt"), fill = true)
            QInput(sabab, { sabab = it }, Modifier.fillMaxWidth(), label = t("Sabab (majburiy)"))
            QInput(raqam, { raqam = it }, Modifier.fillMaxWidth(), label = t("Yangi raqam (ixtiyoriy)"))
            QHint(t("Smeta qatorlariga bog‘lanish yangi obyektda qayta tekshiriladi."))
        }
    }
    if (nusxa) {
        var sel by remember { mutableStateOf(setOf<Long>()) }
        val opId = remember(sel) { c.api.newId() }
        QDialog(
            t("Nusxa olish"), { nusxa = false }, confirm = t("Yaratish ({n})").replace("{n}", sel.size.toString()), confirmEnabled = sel.isNotEmpty() && sel.size <= 100 && !busy,
            onConfirm = {
                busy = true; xato = null
                scope.launch {
                    val r = c.api.nusxa(akt.id, sel.toList(), opId)
                    busy = false
                    when (r) {
                        is KOut.Fail -> xato = r.matn(t)
                        is KOut.Ok -> if (r.v.soni == 0) xato = r.v.otkazildi.joinToString(", ") else {
                            nusxa = false
                            onDone(
                                t("Yaratildi: {n} ta qoralama akt").replace("{n}", r.v.soni.toString()) +
                                    if (r.v.otkazildi.isEmpty()) "" else " · " + t("{n} tasi o‘tkazib yuborildi").replace("{n}", r.v.otkazildi.size.toString()),
                            )
                        }
                    }
                }
            },
        ) {
            xato?.let { QNote(it, tone = QTone.Danger) }
            QHint(t("Matn, materiallar va chetlanishlar ko‘chiriladi; raqam, sana va imzolar ko‘chirilmaydi."))
            Column { boshqa.forEach { o -> Belgi(o.nom, o.id in sel) { on -> sel = if (on) sel + o.id else sel - o.id } } }
        }
    }
}
