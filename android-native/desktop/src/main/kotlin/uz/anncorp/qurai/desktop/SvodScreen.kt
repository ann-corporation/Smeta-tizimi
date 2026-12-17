package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.Liniya
import uz.anncorp.smeta.core.data.SummaManba
import uz.anncorp.smeta.core.data.SvodQator
import uz.anncorp.smeta.core.data.filterSvod
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.liniyaDaraxt
import uz.anncorp.smeta.core.data.shartnomasizObyektlar
import uz.anncorp.smeta.core.data.sotuvF3lar
import uz.anncorp.smeta.core.data.svodQatorlar

/*
 * «Shartnomalar va tomonlar» (svod): the read side of the site page `shartnoma-liniya` (frontend/src/admin/sahifalar/ShartnomaLiniya.tsx), same /api/sb reads
 * (`shartnoma_liniya_v1`, `shartnoma_svod_v1`, `qarz_svod_v1`); the contract / F-3 / paid / debt figures are the server's, an unknown one is a dash (never 0).
 * Creating / editing a contract (parties, objects) stays on the site: the button opens that page signed in.
 */

private class SvodRow(val loyiha: String, val asosiy: Boolean, val q: SvodQator, val obyekt: String)

private fun summaMatn(q: SvodQator): String = money(q.joriy.summa) + when (q.joriy.manba) { SummaManba.DS -> " (DS)"; else -> "" }

@Composable
fun SvodScreen(c: Ctx) {
    val cid = c.place.companyId
    val lin = load(cid, c.tick) { c.repo.liniya(cid) }
    val svod = load(cid, c.tick) { c.repo.svod(cid) }
    val debts = load(cid, c.tick) { c.repo.debts(cid) }
    var q by remember { mutableStateOf("") }
    var sel by remember { mutableStateOf<Long?>(null) }
    val scope = rememberCoroutineScope()
    Page(T("Shartnomalar va tomonlar"), T("Loyiha → shartnoma (tomonlar) → obyektlar. Hamma summa serverdan, noma'lum — chiziqcha.")) {
        if (lin == null) { QLoading(); return@Page }
        lin.Banner()
        val l: Liniya = lin.valueOrNull() ?: return@Page
        val rows = remember(l, svod.valueOrNull(), debts.valueOrNull(), q) {
            val tree = filterSvod(liniyaDaraxt(l), l, q)
            val byId = svodQatorlar(l, svod.valueOrNull(), debts.valueOrNull())
            val objName = l.obyektlar.associate { it.id to it.nom }
            tree.flatMap { t -> t.shartnomalar.mapNotNull { s -> byId[s.id]?.let { SvodRow(t.nom, s.asosiy, it, s.obyektlar.joinToString(", ") { o -> objName[o] ?: "#$o" }) } } }
        }
        val sans = shartnomasizObyektlar(l)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(q, { q = it }, label = T("Raqam, nom, tomon yoki obyekt bo'yicha qidirish"), singleLine = true, modifier = Modifier.width(420.dp))
            QSecondaryButton(onClick = { scope.launch { openWebSigned(c.sv, "shartnoma-liniya") } }) { Text(T("Saytda tahrirlash / qo'shish")) }
        }
        QHint(T("Shartnoma") + ": ${rows.size}" + if (svod.valueOrNull() == null) " · " + T("DS / F-2 / F-3 zanjiri o'qilmadi") else "")
        if (sans.isNotEmpty()) QNote(T("Asosiy shartnomasiz obyektlar") + ": " + sans.joinToString(", ") { it.nom } + " — " + T("saytda biriktiring."), tone = QTone.Warn)
        SplitView(
            master = {
                GridTable(
                    rows, listOf(
                        QCol(T("Loyiha"), 170.dp, sort = { it.loyiha.lowercase() }) { it.loyiha },
                        QCol(T("Raqam"), 110.dp, sort = { it.q.shartnoma.raqam }) { it.q.shartnoma.raqam },
                        QCol(T("Nomi / turi"), 200.dp, sort = { it.q.shartnoma.nom?.lowercase() }) { listOfNotNull(it.q.shartnoma.nom, it.q.shartnoma.turi?.let { t -> "[$t]" }).joinToString(" ").ifEmpty { Tx.dash } },
                        QCol(T("Asosiy"), 70.dp, sort = { it.asosiy }) { if (it.asosiy) "✓" else Tx.dash },
                        QCol(T("Joriy summa (QQS bilan)"), 190.dp, true, { it.q.joriy.summa }) { summaMatn(it.q) },
                        QCol(T("F-3 sotuv"), 150.dp, true, { it.q.qarz?.f3Sale }) { money(it.q.qarz?.f3Sale) },
                        QCol(T("To'langan"), 150.dp, true, { it.q.qarz?.paid }) { money(it.q.qarz?.paid) },
                        QCol(T("Qarz"), 150.dp, true, { it.q.qarz?.debt }) { money(it.q.qarz?.debt) },
                        QCol(T("Obyektlar"), 220.dp, sort = { it.obyekt.lowercase() }) { it.obyekt.ifEmpty { Tx.dash } },
                    ), modifier = Modifier.fillMaxSize(), key = { it.q.shartnoma.id }, onClick = { sel = it.q.shartnoma.id }, selected = { it.q.shartnoma.id == sel },
                )
            },
            detail = {
                val r = rows.firstOrNull { it.q.shartnoma.id == sel }
                if (r == null) QHint(T("Shartnomani tanlang: tomonlari, DS, F-2, F-3 va to'lovlari shu yerda."))
                else SvodDetail(r.q)
            },
            showDetail = true, detailWidth = 460,
        )
    }
}

@Composable
private fun SvodDetail(q: SvodQator) {
    val s = q.shartnoma
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("№ ${s.raqam}" + (s.nom?.let { " · $it" } ?: ""), style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
        QHint((if (s.asosiy) T("Asosiy shartnoma") else s.turi ?: T("Qo'shimcha shartnoma")) + (s.holat?.let { " · $it" } ?: ""))
        QPanel {
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("Summa (QQSsiz)"), money(s.summaBezNds)); QKv(T("QQS"), money(s.nds)); QKv(T("Jami (QQS bilan)"), money(s.jamiNdsBilan)) }
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                QKv(T("Joriy summa"), summaMatn(q) + (q.joriy.dsRaqam?.let { " №$it" } ?: ""))
                q.qarz?.let { d -> QKv(T("F-3 sotuv"), money(d.f3Sale)); QKv(T("To'langan"), money(d.paid)); QKv(T("Qarz"), money(d.debt)) }
            }
        }
        QSectionLabel(T("Tomonlar"))
        if (s.tomonlar.isEmpty()) QHint(T("Tomon kiritilmagan."))
        s.tomonlar.forEach { t -> Text(t.rol + ": " + t.nom + (t.inn?.let { " (STIR $it)" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text) }
        val sv = q.svod
        if (sv == null) QHint(T("DS / F-2 / F-3 / to'lov zanjiri o'qilmadi."))
        else {
            QSectionLabel(T("Qo'shimcha kelishuvlar (DS)"))
            if (sv.ds.isEmpty()) QHint(T("DS yo'q."))
            sv.ds.forEach { d -> Text("№ ${d.raqam ?: Tx.dash} · ${formatDate(d.sana)} · ${money(d.jamiNdsBilan)}", style = Q.type.bodyMedium, color = Q.colors.text) }
            QSectionLabel(T("Tasdiqlangan F-2"))
            if (sv.f2.isEmpty()) QHint(T("F-2 yo'q."))
            sv.f2.forEach { a -> Text("№ ${a.raqam ?: Tx.dash} · ${formatDate(a.oy)} · ${money(a.hujjatJami)}", style = Q.type.bodyMedium, color = Q.colors.text) }
            QSectionLabel(T("F-3 (sotuv)"))
            val f3 = sotuvF3lar(sv)
            if (f3.isEmpty()) QHint(T("F-3 sotuv yo'q."))
            f3.forEach { f -> Text("№ ${f.raqam ?: Tx.dash} · ${formatDate(f.sotuvSana)} · ${money(f.sotuvSumma)}" + (f.holat?.let { " · $it" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text) }
            QSectionLabel(T("To'lovlar"))
            if (sv.tolovlar.isEmpty()) QHint(T("To'lov yo'q."))
            sv.tolovlar.forEach { t -> Text("${formatDate(t.sana)} · ${t.tur ?: Tx.dash} · ${money(t.summa)}", style = Q.type.bodyMedium, color = Q.colors.text) }
        }
    }
}
