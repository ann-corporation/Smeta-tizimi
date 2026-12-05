package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.formatIsoStamp
import uz.anncorp.smeta.core.data.parseSb
import uz.anncorp.smeta.feature.common.Obj
import uz.anncorp.smeta.feature.m29.M29Doc
import uz.anncorp.smeta.feature.m29.M29DocLine
import uz.anncorp.smeta.feature.m29.M29Verdict
import uz.anncorp.smeta.feature.m29.filterDocs
import uz.anncorp.smeta.feature.m29.m29Diff
import uz.anncorp.smeta.feature.m29.m29LinesBody
import uz.anncorp.smeta.feature.m29.m29ListBody
import uz.anncorp.smeta.feature.m29.m29Qty
import uz.anncorp.smeta.feature.m29.parseM29DocLines
import uz.anncorp.smeta.feature.m29.parseM29Docs
import uz.anncorp.smeta.feature.m29.verdictOf

/*
 * M-29 (material sarfi) on Windows: the contract and parsing are the SAME code as Android (:shared, feature/m29). Read only: the list of executed
 * M-29 documents of the chosen object and the lines of the opened one. Creating / cancelling a document stays on the site and in the Android app until
 * the Windows offline write queue is merged (a write must never be lost silently). Unknown quantities are «—», never 0.
 */

private fun docsRead(c: Ctx) = suspend { c.sv.read("m29:${c.place.companyId}", { c.sv.api.bff("/api/sb", "POST", m29ListBody(c.place.companyId)) }) { b -> parseSb(b)?.let { parseM29Docs(it.rows) } } }

private fun linesRead(c: Ctx, doc: M29Doc) = suspend {
    c.sv.read("m29q:${c.place.companyId}:${doc.id}", { c.sv.api.bff("/api/sb", "POST", m29LinesBody(c.place.companyId, doc.id)) }) { b -> parseSb(b)?.let { parseM29DocLines(it.rows) } }
}

@Composable
fun M29Screen(c: Ctx) {
    val o = c.obj
    if (o == null) { QHint(T("Yuqoridan obyektni tanlang")); return }
    M29Body(c, o)
}

@Composable
private fun M29Body(c: Ctx, o: Obj) {
    val docs = load(c.place.companyId, c.tick) { docsRead(c)() }
    var mode by remember { mutableStateOf("all") }
    var pickId by remember(o.id) { mutableStateOf<Long?>(null) }
    Page(T("M-29 (material sarfi)") + ": " + o.nom, T("Hujjatni bosing: materiallar qatorlari ochiladi")) {
        if (docs == null) { QLoading(); return@Page }
        docs.Banner()
        // A failed read is explained by the banner; never show «no documents» for an unknown list.
        val all = docs.valueOrNull() ?: return@Page
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("all" to T("Hammasi"), "active" to T("Bajarilgan"), "cancelled" to T("Bekor qilingan")).forEach { (k, t) ->
                QButton(t, { mode = k }, kind = if (mode == k) QButtonKind.Primary else QButtonKind.Secondary)
            }
        }
        val shown = filterDocs(all, mode, o.id)
        val picked = shown.firstOrNull { it.id == pickId }
        Box(Modifier.fillMaxWidth().height(if (picked == null) 360.dp else 200.dp)) {
            GridTable(
                shown, listOf(
                    QCol(T("Davr"), 100.dp, sort = { it.davr }) { it.davr.ifBlank { Tx.dash } },
                    QCol(T("Holat"), 130.dp, sort = { it.active }) { if (it.active) T("Bajarilgan") else T("Bekor qilingan") },
                    QCol(T("Materiallar"), 100.dp, true, { it.qatorSoni }) { it.qatorSoni?.toString() ?: Tx.dash },
                    QCol(T("Bajarilgan vaqt"), 160.dp, sort = { it.bajarildi }) { it.bajarildi?.let(::formatIsoStamp) ?: Tx.dash },
                    QCol(T("Eslatma"), 360.dp) { docNote(it) },
                ), key = { it.id }, onClick = { pickId = it.id }, selected = { it.id == pickId },
                empty = T("Bu obyekt bo'yicha M-29 hujjati yo'q"),
            )
        }
        if (picked != null) M29Lines(c, picked)
    }
}

private fun docNote(d: M29Doc): String = listOfNotNull(
    if (d.manfiyQoldiq) T("Qoldiq minusga yozilgan") else null,
    d.triggerBekor?.takeIf { it > 0 }?.let { T("Avtomatik chiqim almashtirilgan") + ": $it" },
).joinToString("; ")

@Composable
private fun M29Lines(c: Ctx, doc: M29Doc) {
    val lines = load(doc.id, c.tick) { linesRead(c, doc)() }
    Text(T("M-29 qatorlari") + ": " + doc.davr, fontWeight = FontWeight.SemiBold)
    if (lines == null) { QLoading(); return }
    lines.Banner()
    val l = lines.valueOrNull() ?: return
    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) { QKv(T("Materiallar soni"), l.size.toString()) }
    QHint(T("Fakt = hujjat bo'yicha ombordan haqiqatda chiqarilgan miqdor. Norma (F-2 bo'yicha) hozircha hisoblanmaydi: noma'lum «—» bo'lib qoladi, 0 emas."))
    Box(Modifier.fillMaxWidth().height(260.dp)) {
        GridTable(
            l, listOf(
                QCol(T("Material"), 420.dp, sort = { it.nomi.lowercase() }) { it.nomi },
                QCol(T("Birlik"), 70.dp) { it.birligi ?: Tx.dash },
                QCol(T("Norma"), 110.dp, true, { it.norma }) { m29Qty(it.norma, null) },
                QCol(T("Fakt (chiqim)"), 130.dp, true, { it.fakt }) { m29Qty(it.fakt, null) },
                QCol(T("Farq (ortiqcha sarf)"), 150.dp, true, { it.farq }) { m29Diff(it.farq, null) },
                QCol(T("Holat"), 120.dp) { lineStatus(it) },
            ), key = { it.id },
            empty = T("Bu hujjatda qator topilmadi"),
        )
    }
}

private fun lineStatus(l: M29DocLine): String = when {
    l.cancelled -> T("Bekor qilingan")
    verdictOf(l.farq) == M29Verdict.OVER -> T("Ortiqcha sarf")
    verdictOf(l.farq) == M29Verdict.SAVING -> T("Tejash")
    verdictOf(l.farq) == M29Verdict.EQUAL -> T("Norma bo'yicha")
    else -> Tx.dash
}
