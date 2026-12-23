package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.AttentionKind
import uz.anncorp.smeta.core.data.DebtLine
import uz.anncorp.smeta.core.data.DebtParty
import uz.anncorp.smeta.core.data.RahbarAging
import uz.anncorp.smeta.core.data.RahbarObject
import uz.anncorp.smeta.core.data.RahbarPanelData
import uz.anncorp.smeta.core.data.debtTotal
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.formatIsoStamp
import uz.anncorp.smeta.core.data.formatPercent
import uz.anncorp.smeta.core.data.groupDebtsByCounterparty

/*
 * Windows boss (rahbar) panel and debtors drill-down. Same server reads as Android and the website (`rahbar_panel_v1`, `qarz_svod_v1` through /api/sb);
 * the contract and parsing are in :shared. Money rules: QQS bilan / ustamali (primary) / ustamasiz are the server's packages shown side by side,
 * NDS is never mixed in, an unknown value is a dash (never 0), nothing is added up here beyond the existing debt total of known lines.
 */

/** «Rahbar paneli» as its own tool of the Asboblar catalogue (site `dashboard`): the same panel the Moliya tab shows. */
@Composable
fun RahbarScreen(c: Ctx) = Page(T("Rahbar paneli"), T("Obyektlar bo'yicha pul va bajarilish (serverdan)")) { RahbarPanelTab(c) }

/** «Qarzdorlik» as its own tool (site `qarzdorlik`): the debtors drill-down of the Moliya tab. */
@Composable
fun QarzdorScreen(c: Ctx) = Page(T("Qarzdorlik"), T("Buyurtmachi qarzi: shartnoma va obyekt bo'yicha (serverdan)")) { DebtorsTab(c) }

private fun attentionText(code: String): String = when (AttentionKind.of(code)) {
    AttentionKind.UNHANDED -> T("Bajarilgan, lekin F-2 topshirilmagan")
    AttentionKind.F2_OVER_FACT -> T("F-2 fakt dan oshgan")
    AttentionKind.OVER_ESTIMATE -> T("Smetadan oshgan hajm")
    AttentionKind.NO_F3 -> T("F-2 tasdiqlangan, F-3 chiqarilmagan")
    AttentionKind.CONTRACT_LIMIT -> T("Shartnoma limitiga yaqin")
    AttentionKind.PAY_LATE -> T("To'lov 60 kundan ortiq kechikkan")
    AttentionKind.REGISTRY_DIFF -> T("Tizim va reestr summasi farq qiladi")
    AttentionKind.UNPRICED -> T("Narxsiz qatorlar")
    AttentionKind.STOCK_NEGATIVE -> T("Omborda manfiy qoldiq")
    AttentionKind.OTHER -> T("Tekshirish kerak")
}

private fun cnt(v: Int?): String = v?.toString() ?: Tx.dash

/** The whole boss panel: company totals, cash flow + aging, 30-day forecast, months, attention list, approvals waiting, per-object summary with a detail card. */
@Composable
fun RahbarPanelTab(c: Ctx) {
    val res = load(c.place.companyId, c.tick) { c.repo.rahbarPanel(c.place.companyId) }
    var selObj by remember { mutableStateOf<Long?>(null) }
    var nazorat by remember(c.place.companyId) { mutableStateOf<uz.anncorp.smeta.core.nazorat.NazoratTuri?>(null) }
    nazorat?.let { v -> NazoratOchilgan(c, v) { nazorat = null }; return }
    if (res == null) { QLoading(); return }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        uz.anncorp.qurai.ui.nazorat.NazoratRoyxati(nazoratTil(), c.place.rol, { nazorat = it }, nazoratVeb(c))
        res.Banner()
        val d = res.valueOrNull() ?: return@Column
        QHint(T("Hamma raqam serverdan keladi, qurilmada hisoblanmaydi. Noma'lum qiymat \u2014 chiziqcha (0 emas).") + (d.generatedAt?.let { " " + T("Yangilangan") + ": " + formatIsoStamp(it) } ?: "") + " \u00B7 " + T("Obyektlar") + ": " + d.objectCount)
        val k = d.cards
        QSectionLabel(T("Kompaniya bo'yicha jami"))
        PackStrip(T("Smeta (shartnomadagi)"), k.smeta)
        if (k.smetaCurrent != null) PackStrip(T("Smeta (joriy)"), k.smetaCurrent)
        PackStrip(T("Fakt"), k.fact)
        PackStrip(T("F-2 (qabul qilingan)"), k.f2)
        Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            QKv(T("Shartnomalar (QQS bilan)"), money(k.contractsQqs)); QKv(T("Shartnoma soni"), k.contractCount.toString())
            QKv(T("F-2 aktlar"), k.f2Count.toString()); QKv(T("F-2 / smeta"), formatPercent(k.f2PercentOfSmeta))
        }

        QSectionLabel(T("Pul oqimi va qarzdorlik"))
        Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            QKv(T("To'langan (jami)"), money(k.paid)); QKv(T("Debitor (bizdan qarz)"), money(k.receivable))
            QKv(T("Kreditor (biz qarzdormiz)"), money(k.payable)); QKv(T("Rentabellik"), formatPercent(k.profitPercent))
        }
        AgingRow(k.aging)
        d.forecast?.let { f ->
            QHint(T("Keyingi kunlar prognozi") + ": ${f.days}")
            Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) { QKv(T("Qoralama F-2"), money(f.draftF2)); QKv(T("To'lanmagan F-2"), money(f.unpaidF2)); QKv(T("Kutilayotgan tushum"), money(f.expected)) }
        }
        if (d.months.isNotEmpty()) {
            QSectionLabel(T("Oylar bo'yicha"))
            GridTable(
                d.months, listOf(
                    QCol(T("Oy"), 100.dp, sort = { it.month }) { it.month },
                    QCol(T("Bajarildi"), 160.dp, true, { it.done }) { money(it.done) },
                    QCol(T("To'lov"), 160.dp, true, { it.paid }) { money(it.paid) },
                    QCol(T("Xarajat"), 160.dp, true, { it.cost }) { money(it.cost) },
                ), modifier = Modifier.fillMaxWidth().height(40.dp + 28.dp * minOf(d.months.size, 7)), key = { it.month },
            )
        }

        QSectionLabel(T("Diqqat talab qiladi"))
        if (d.attention.isEmpty()) QHint(T("Hozircha muammo topilmadi."))
        else GridTable(
            d.attention, listOf(
                QCol(T("Muammo"), 300.dp, sort = { attentionText(it.code) }) { attentionText(it.code) },
                QCol(T("Obyekt"), 240.dp, sort = { it.nom?.lowercase() }) { it.nom ?: Tx.dash },
                QCol(T("Summa ta'siri"), 160.dp, true, { it.impact }) { money(it.impact) },
                QCol(T("Soni"), 80.dp, true, { it.count }) { cnt(it.count) },
            ), modifier = Modifier.fillMaxWidth().height(40.dp + 28.dp * minOf(d.attention.size, 6)),
            onClick = { a -> a.objectId?.let { selObj = it } },
        )

        QSectionLabel(T("Tasdiq kutmoqda"))
        if (d.approvals.isEmpty()) QHint(T("Tasdiq kutayotgan hujjat yo'q."))
        else {
            QHint(T("Rahbar qarorini kutayotgan hujjatlar. Tasdiqlash \u2014 «Tasdiq navbati» bo'limida."))
            GridTable(
                d.approvals, listOf(
                    QCol(T("Turi"), 100.dp, sort = { it.kind }) { it.kind.uppercase() },
                    QCol(T("Obyekt"), 240.dp, sort = { it.nom?.lowercase() }) { it.nom ?: Tx.dash },
                    QCol(T("Bosqich"), 120.dp, sort = { it.stage }) { it.stage ?: Tx.dash },
                    QCol(T("Summa"), 160.dp, true, { it.sum }) { money(it.sum) },
                    QCol(T("Qachondan"), 110.dp, sort = { it.since }) { formatDate(it.since) },
                ), modifier = Modifier.fillMaxWidth().height(40.dp + 28.dp * minOf(d.approvals.size, 6)),
            )
        }

        QSectionLabel(T("Obyektlar"))
        ObjectsMatrix(d, selObj) { selObj = it }
        d.objects.firstOrNull { it.id == selObj }?.let { ObjectCard(it) }
    }
}

@Composable
private fun AgingRow(a: RahbarAging?) {
    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        QKv(T("Debitor yoshi: 0\u201330 kun"), money(a?.d0to30)); QKv(T("30\u201360 kun"), money(a?.d30to60)); QKv(T("60 kundan ortiq"), money(a?.d60plus))
    }
}

@Composable
private fun ObjectsMatrix(d: RahbarPanelData, selected: Long?, onSelect: (Long) -> Unit) {
    GridTable(
        d.objects, listOf(
            QCol(T("Obyekt"), 260.dp, sort = { it.nom.lowercase() }) { it.nom },
            QCol(T("Holat"), 80.dp, sort = { it.status }) { it.status ?: Tx.dash },
            QCol(T("Signal"), 70.dp, true, { it.critical * 1000 + it.signals }) { if (it.signals == 0 && it.critical == 0) Tx.dash else "${it.signals}" + if (it.critical > 0) " (${it.critical}!)" else "" },
            QCol(T("Smeta QQS bilan"), 150.dp, true, { it.smeta?.qqsBilan }) { money(it.smeta?.qqsBilan) },
            QCol(T("Smeta ustamali"), 150.dp, true, { it.smeta?.ustamali }) { money(it.smeta?.ustamali) },
            QCol(T("Smeta ustamasiz"), 150.dp, true, { it.smeta?.ustamasiz }) { money(it.smeta?.ustamasiz) },
            QCol(T("Fakt QQS bilan"), 150.dp, true, { it.fact?.qqsBilan }) { money(it.fact?.qqsBilan) },
            QCol(T("F-2 QQS bilan"), 150.dp, true, { it.f2?.qqsBilan }) { money(it.f2?.qqsBilan) },
            QCol(T("Shartnoma (QQS bilan)"), 170.dp, true, { it.contractQqs }) { money(it.contractQqs) },
            QCol(T("To'langan"), 150.dp, true, { it.paid }) { money(it.paid) },
            QCol(T("Qarz"), 150.dp, true, { it.debt }) { money(it.debt) },
            QCol(T("Fakt %"), 80.dp, true, { it.factPercent }) { formatPercent(it.factPercent) },
            QCol(T("F-2 %"), 80.dp, true, { it.f2Percent }) { formatPercent(it.f2Percent) },
            QCol(T("To'lov %"), 80.dp, true, { it.paidPercent }) { formatPercent(it.paidPercent) },
        ), modifier = Modifier.fillMaxWidth().height(40.dp + 28.dp * minOf(maxOf(d.objects.size, 1), 10)), key = { it.id },
        onClick = { onSelect(it.id) }, selected = { it.id == selected },
    )
}

/** One object of the boss package: the server's sum packages (QQS bilan, ustamali, ustamasiz), percentages, payments. */
@Composable
internal fun ObjectCard(o: RahbarObject, modifier: Modifier = Modifier) {
    QPanel(modifier) {
        Text(o.nom, style = Q.type.titleSmall, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
        PackStrip(T("Smeta"), o.smeta); PackStrip(T("Fakt"), o.fact); PackStrip(T("F-2"), o.f2)
        Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            QKv(T("Shartnoma (QQS bilan)"), money(o.contractQqs)); QKv(T("To'langan"), money(o.paid)); QKv(T("Qarz"), money(o.debt))
            QKv(T("Fakt %"), formatPercent(o.factPercent)); QKv(T("F-2 %"), formatPercent(o.f2Percent)); QKv(T("F-3 %"), formatPercent(o.f3Percent)); QKv(T("To'lov %"), formatPercent(o.paidPercent))
        }
        if (o.f2Drafts > 0) QHint(T("F-2 qoralamalar") + ": ${o.f2Drafts}")
    }
}

// ============================ Qarzdorlar (drill-down) ============================

/** Debtors: customers -> contracts -> payments and the object panel. [mode] 0 = by customer, 1 = by contract (the plain list). Click a row to open the customer on the right. */
@Composable
fun DebtorsTab(c: Ctx) {
    val debts = load(c.place.companyId, c.tick) { c.repo.debts(c.place.companyId) }
    val panel = load(c.place.companyId, c.tick) { c.repo.rahbarPanel(c.place.companyId) }
    var mode by remember { mutableStateOf(0) }
    var sel by remember { mutableStateOf<String?>(null) }
    if (debts == null) { QLoading(); return }
    debts.Banner()
    val rows = debts.valueOrNull().orEmpty()
    val parties = remember(rows) { groupDebtsByCounterparty(rows) }
    val data = panel.valueOrNull()
    val t = debtTotal(rows)
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            QKv(T("Qarz jami (ma'lum qatorlar)"), money(t.value)); QKv(T("Shartnoma"), rows.size.toString()); QKv(T("Kontragent"), parties.size.toString())
            if (t.unknown > 0) QKv(T("Qarzi noma'lum"), t.unknown.toString())
        }
        data?.cards?.aging?.let { AgingRow(it) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QSecondaryButton(onClick = { mode = 0 }) { Text(if (mode == 0) "\u25CF " + T("Kontragentlar") else T("Kontragentlar")) }
            QSecondaryButton(onClick = { mode = 1 }) { Text(if (mode == 1) "\u25CF " + T("Shartnomalar") else T("Shartnomalar")) }
        }
        val party = parties.firstOrNull { it.name.orEmpty() == sel }
        SplitView(
            master = {
                if (mode == 0) GridTable(
                    parties, listOf(
                        QCol(T("Kontragent"), 280.dp, sort = { it.name?.lowercase() }) { it.name ?: Tx.dash },
                        QCol(T("Shartnoma"), 90.dp, true, { it.lines.size }) { it.lines.size.toString() },
                        QCol(T("Qarzi noma'lum"), 120.dp, true, { it.unknownDebts }) { it.unknownDebts.toString() },
                        QCol(T("Oxirgi to'lov"), 110.dp, sort = { it.lastPayment }) { formatDate(it.lastPayment) },
                    ), modifier = Modifier.fillMaxSize(), key = { it.name.orEmpty() }, onClick = { sel = it.name.orEmpty() }, selected = { it.name.orEmpty() == sel },
                ) else GridTable(
                    rows, contractCols(), modifier = Modifier.fillMaxSize(), key = { it.contractId },
                    onClick = { l -> sel = parties.firstOrNull { p -> p.lines.any { x -> x.contractId == l.contractId } }?.name.orEmpty() },
                    selected = { l -> party?.lines?.any { it.contractId == l.contractId } == true },
                )
            },
            detail = {
                if (party == null) QHint(T("Kontragentni tanlang: uning shartnomalari, to'lovlari va obyektlari shu yerda."))
                else PartyDetail(party, data?.objects.orEmpty().associateBy { it.id })
            },
            showDetail = true, detailWidth = 460,
        )
    }
}

private fun contractCols(): List<QCol<DebtLine>> = listOf(
    QCol(T("Kontragent"), 240.dp, sort = { it.counterparty?.lowercase() }) { it.counterparty ?: Tx.dash },
    QCol(T("Shartnoma"), 200.dp, sort = { it.number }) { listOfNotNull(it.number, it.name).joinToString(" ").ifEmpty { Tx.dash } },
    QCol(T("Summa"), 150.dp, true, { it.contractSum }) { money(it.contractSum) },
    QCol(T("F-3 sotuv"), 150.dp, true, { it.f3Sale }) { money(it.f3Sale) },
    QCol(T("To'langan"), 150.dp, true, { it.paid }) { money(it.paid) },
    QCol(T("Qarz"), 150.dp, true, { it.debt }) { money(it.debt) },
    QCol(T("Oxirgi to'lov"), 110.dp, sort = { it.lastPayment }) { formatDate(it.lastPayment) },
)

/** A customer's contracts (each with the server's contract / F-3 / paid / debt / last payment) and the boss-package panel of every object of those contracts. */
@Composable
private fun PartyDetail(p: DebtParty, objects: Map<Long, RahbarObject>) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 4.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(p.name ?: T("Kontragent ko'rsatilmagan"), style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
        QHint(T("Shartnoma") + ": ${p.lines.size} \u00B7 " + T("Oxirgi to'lov") + ": " + formatDate(p.lastPayment))
        p.lines.forEach { l ->
            QPanel(Modifier.fillMaxWidth()) {
                Text(listOfNotNull(l.number?.let { T("Shartnoma") + " " + it }, l.name).joinToString(" \u00B7 ").ifEmpty { "#" + l.contractId }, style = Q.type.bodyMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
                Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("Summa"), money(l.contractSum)); QKv(T("F-3 sotuv"), money(l.f3Sale)); QKv(T("To'langan"), money(l.paid)) }
                Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("Qarz"), money(l.debt)); QKv(T("Oxirgi to'lov"), formatDate(l.lastPayment)) }
            }
        }
        val objs = p.lines.flatMap { it.objects }.distinctBy { it.id }
        QSectionLabel(T("Obyektlar"))
        if (objs.isEmpty()) QHint(T("Bu shartnomalarga obyekt biriktirilmagan."))
        objs.forEach { o ->
            val panelObj = objects[o.id]
            if (panelObj == null) QHint(o.name + ": " + T("rahbar paketida bu obyekt yo'q"))
            else ObjectCard(panelObj, Modifier.fillMaxWidth())
        }
    }
}
