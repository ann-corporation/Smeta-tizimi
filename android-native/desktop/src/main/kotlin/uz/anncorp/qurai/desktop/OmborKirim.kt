package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.displayUnit
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.feature.common.*
import uz.anncorp.smeta.feature.ombor.KirimHujjatForma
import uz.anncorp.smeta.feature.ombor.QqsHolat
import uz.anncorp.smeta.feature.ombor.Warehouse
import uz.anncorp.smeta.feature.ombor.birlikNarxi
import uz.anncorp.smeta.feature.ombor.checkKirim
import uz.anncorp.smeta.feature.ombor.jamiNarx
import uz.anncorp.smeta.feature.ombor.kirimHujjatBody
import uz.anncorp.smeta.feature.ombor.omborCode
import java.time.LocalDate
import java.util.UUID

private fun qqsNomi(q: QqsHolat) = when (q) {
    QqsHolat.SIZ -> T("QQS siz"); QqsHolat.BILAN -> T("QQS bilan"); QqsHolat.NOMALUM -> T("QQS noma'lum")
}

/** Receipts of this month with prices, and one short form to add a receipt from the supplier's document. */
@Composable
internal fun OmborKirimlar(c: Ctx, w: Warehouse) {
    var yozish by remember(w.id) { mutableStateOf(false) }
    var bump by remember(w.id) { mutableStateOf(0) }
    var dan by remember { mutableStateOf(LocalDate.now().withDayOfMonth(1).toString()) }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            QDateField(dan, { dan = it }, label = T("Sanadan"), modifier = Modifier.width(150.dp))
            QPrimaryButton(onClick = { yozish = !yozish }) { Text(if (yozish) T("Yopish") else T("Kirim yozish")) }
        }
        if (yozish) KirimForma(c, w) { bump++ }
        val read: Loaded<Pair<List<MoveRow>, List<String>>>? = load("${w.id}:$dan", c.tick to bump) {
            c.sv.read("kirimlar:${c.place.companyId}:${w.id}:$dan", { c.repo.report(c.place.companyId, w.id, dan, null, null, "prixod", 0) }, ::parseMoves)
        }
        if (read == null) { QLoading(); return@Column }
        read.Banner()
        val rows = read.valueOrNull()?.first ?: return@Column
        if (rows.size >= 500) QHint(T("Faqat birinchi 500 qator. Davrni qisqartiring."))
        Box(Modifier.weight(1f).fillMaxWidth()) {
            GridTable(
                rows.sortedByDescending { it.sana }, listOf(
                    QCol(T("Sana"), 100.dp, sort = { it.sana }) { formatDate(it.sana) },
                    QCol(T("Material"), 300.dp, sort = { it.nomi.lowercase() }) { it.nomi },
                    QCol(T("Birlik"), 70.dp) { displayUnit(it.birligi) },
                    QCol(T("Miqdor"), 100.dp, true, { it.miqdor }) { omborFmt(it.miqdor) },
                    QCol(T("Narx (QQS siz)"), 130.dp, true, { it.narx }) { money(it.narx) },
                    QCol(T("Summa QQS siz"), 140.dp, true, { it.summa }) { money(it.summa) },
                    QCol(T("Yetkazib beruvchi"), 220.dp, sort = { it.kontragent }) { it.kontragent ?: Tx.dash },
                ), empty = T("Bu davrda kirim yo'q"),
            )
        }
    }
}

@Composable
private fun KirimForma(c: Ctx, w: Warehouse, onSaved: () -> Unit) {
    var nomi by remember(w.id) { mutableStateOf("") }
    var birlik by remember(w.id) { mutableStateOf("") }
    var miqdor by remember(w.id) { mutableStateOf("") }
    var narx by remember(w.id) { mutableStateOf("") }
    var jamiRejim by remember { mutableStateOf(false) }
    var qqs by remember(w.id) { mutableStateOf(QqsHolat.NOMALUM) }
    var sana by remember { mutableStateOf(LocalDate.now().toString()) }
    var yetkazuvchi by remember(w.id) { mutableStateOf("") }
    var raqam by remember(w.id) { mutableStateOf("") }
    var hujjatSana by remember(w.id) { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var natija by remember(w.id) { mutableStateOf<Pair<Boolean, String>?>(null) }
    // Same data -> same operation id (a retry after a lost answer never writes twice).
    val op = remember(w.id) { mutableStateOf<Pair<KirimHujjatForma, String>?>(null) }
    val scope = rememberCoroutineScope()
    val birlikNarx = if (narx.isBlank()) "" else if (jamiRejim) birlikNarxi(narx, miqdor) else narx
    val xato = checkKirim(nomi, birlik, miqdor, narx) != null || (narx.isNotBlank() && birlikNarx == null)

    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(nomi, { nomi = it }, label = T("Material"), singleLine = true, modifier = Modifier.width(320.dp))
            QInput(birlik, { birlik = it }, label = T("Birlik"), singleLine = true, modifier = Modifier.width(90.dp))
            QInput(miqdor, { miqdor = it }, label = T("Miqdor"), singleLine = true, modifier = Modifier.width(120.dp))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            QSelect(jamiRejim, listOf(false, true), { if (it) T("Jami summa") else T("Birlik narxi") }, { jamiRejim = it }, minWidth = 140)
            QInput(narx, { narx = it }, label = if (jamiRejim) T("Jami summa") else T("Birlik narxi"), singleLine = true, modifier = Modifier.width(160.dp))
            QSelect(qqs, QqsHolat.entries, ::qqsNomi, { qqs = it }, minWidth = 140)
            val ikkinchi = if (jamiRejim) birlikNarxi(narx, miqdor) else jamiNarx(narx, miqdor)
            QHint("${if (jamiRejim) T("Birlik narxi") else T("Jami summa")}: ${ikkinchi ?: Tx.dash}")
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
            QDateField(sana, { sana = it }, label = T("Kirim sanasi"), modifier = Modifier.width(150.dp))
            QInput(yetkazuvchi, { yetkazuvchi = it }, label = T("Yetkazib beruvchi"), singleLine = true, modifier = Modifier.width(240.dp))
            QInput(raqam, { raqam = it }, label = T("Hujjat raqami"), singleLine = true, modifier = Modifier.width(140.dp))
            QDateField(hujjatSana.ifBlank { null }, { hujjatSana = it }, label = T("Hujjat sanasi"), modifier = Modifier.width(150.dp))
            QPrimaryButton(enabled = !busy && !xato, onClick = {
                val f = KirimHujjatForma(nomi, birlik, miqdor, birlikNarx.orEmpty(), qqs, sana, yetkazuvchi, raqam, hujjatSana)
                val id = op.value?.takeIf { it.first == f }?.second ?: UUID.randomUUID().toString()
                op.value = f to id
                busy = true; natija = null
                scope.launch {
                    val r = c.repo.omborCall(kirimHujjatBody(c.place.companyId, w.id, f, id))
                    val code = omborCode(r)
                    Log.i("ombor kirim status=${r.status} ok=${code == null}")
                    natija = when {
                        r.networkError -> false to Tx.offlineWrite
                        r.status == 403 -> false to Tx.forbidden
                        code != null -> false to "${T("Saqlanmadi")}: $code"
                        r.body.toString().contains("\"narx_saqlanmadi\":true") -> true to T("Saqlandi, lekin narx saqlanmadi")
                        else -> true to "${T("Saqlandi")}: ${f.nomi} ${f.miqdor} ${f.birligi}"
                    }
                    if (code == null) { op.value = null; nomi = ""; miqdor = ""; narx = ""; onSaved() }
                    busy = false
                }
            }) { Text(T("Saqlash")) }
        }
        natija?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
    }
}
