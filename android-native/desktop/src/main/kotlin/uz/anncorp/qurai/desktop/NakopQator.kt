package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.NakopLoad
import uz.anncorp.smeta.core.data.NakopPage
import uz.anncorp.smeta.core.data.NakopRow
import uz.anncorp.smeta.core.data.NakopTotals
import uz.anncorp.smeta.core.data.filterNakopRows
import uz.anncorp.smeta.core.data.loadAllNakopPages
import uz.anncorp.smeta.core.data.nakopPath
import uz.anncorp.smeta.core.data.parseNakopPage
import uz.anncorp.smeta.feature.common.Obj

/** The whole statement of one object and period: every page read (no silently cut list), plus the first page (totals, months). */
data class NakopSheet(val rows: List<NakopRow>, val first: NakopPage)

/**
 * Reads every page of `GET /api/hujjat-nazorat?amal=nakopitelniy` (t2_nakopitelniy_v2, same read as the site's NakopitelniyVedomost and the
 * Android rows pane) through [read] (desktop: encrypted offline cache per page). One unreadable page = the whole sheet is unreadable:
 * the first page's own failure (Forbidden / NoData / Failed) is kept, a later one becomes Failed(code). Any page from the cache = Offline.
 */
suspend fun loadNakopSheet(objectId: Long, period: String?, read: suspend (path: String) -> Loaded<NakopPage>): Loaded<NakopSheet> {
    var firstFail: Loaded<NakopSheet>? = null
    var savedAt: Long? = null
    val res = loadAllNakopPages { off ->
        when (val l = read(nakopPath(objectId, period, offset = off))) {
            is Loaded.Fresh -> l.data
            is Loaded.Offline -> { savedAt = minOf(savedAt ?: l.savedAt, l.savedAt); l.data }
            is Loaded.Forbidden -> { if (off == 0) firstFail = Loaded.Forbidden; null }
            is Loaded.NoData -> { if (off == 0) firstFail = Loaded.NoData; null }
            is Loaded.Failed -> { if (off == 0) firstFail = l; null }
        }
    }
    return when (res) {
        is NakopLoad.Ok -> NakopSheet(res.rows, res.first).let { s -> savedAt?.let { Loaded.Offline(s, it) } ?: Loaded.Fresh(s) }
        is NakopLoad.Computing -> Loaded.Failed(NAKOP_COMPUTING)
        is NakopLoad.Failed -> firstFail ?: Loaded.Failed(res.code)
    }
}

/** Failure code of [loadNakopSheet] when the server is still computing the statement in the background. */
const val NAKOP_COMPUTING = "HISOBLANMOQDA"

/** Month label for the period chips: the server gives `YYYY-MM`. */
internal fun nakopMonthLabel(month: String): String = f2MonthLabelSafe(month)

private fun f2MonthLabelSafe(m: String): String = uz.anncorp.smeta.core.data.f2MonthLabel(if (m.length == 7) "$m-01" else m) ?: m

/** Row-level cumulative statement (site `/admin/nakopitelniy`): smeta / previous / this period / total / left, per estimate row. */
@Composable
fun ColumnScope.NakopRowsPane(c: Ctx, o: Obj) {
    var period by remember(o.id) { mutableStateOf<String?>(null) }
    var query by remember(o.id) { mutableStateOf("") }
    var tries by remember(o.id, period) { mutableStateOf(0) }
    val sheet = load(o.id to period, "${c.tick}|$tries") {
        // A "computing" page must not overwrite a good offline copy: it is parsed as "not ready" (null -> not cached) and reported as NAKOP_COMPUTING.
        var computing = false
        val r = loadNakopSheet(o.id, period) { path ->
            c.sv.read("nakop:${o.id}:$path", { c.sv.api.bff(path) }, { b -> parseNakopPage(b)?.also { p -> if (p.computing) computing = true }?.takeUnless { it.computing } })
        }
        if (computing && r is Loaded.Failed) Loaded.Failed(NAKOP_COMPUTING) else r
    }
    if (sheet == null) { QLoading(); return }
    if (sheet is Loaded.Failed && sheet.code == NAKOP_COMPUTING) {
        // Background compute on the server (first open of a heavy object): look again in ~30 s, at most 10 times.
        androidx.compose.runtime.LaunchedEffect(tries) { if (tries < 10) { kotlinx.coroutines.delay(30_000); tries++ } }
        QHint(if (tries < 10) "hisoblanmoqda…" else "hisoblanmoqda… birozdan so'ng yangilang")
        return
    }
    sheet.Banner()
    val s: NakopSheet = sheet.valueOrNull() ?: return // unreadable: the banner says why; never an empty statement for an unknown one
    val periods = s.first.periods
    if (periods.isNotEmpty()) {
        val cur = period ?: s.first.period?.take(7) ?: periods.firstOrNull { it.current }?.month
        QFilterBar(periods.map { it.month }, cur, ::nakopMonthLabel, { period = it })
    }
    if (s.first.stale) QHint(uz.anncorp.smeta.core.data.nakopStaleLabel(s.first.computedAt))
    s.first.totals?.let { tot -> NakopTotalsRow(tot) }
    QSearchField(query, { query = it }, Modifier.width(360.dp), placeholder = "Kod yoki nom (lotin / kirill)")
    val all: List<NakopRow> = s.rows
    val shown = remember(all, query) { filterNakopRows(all, query) }
    Box(Modifier.fillMaxWidth().weight(1f)) {
        GridTable(
            shown, listOf(
                QCol("Kod", 110.dp, sort = { it.code }) { it.code ?: "" },
                QCol("Nomi", 360.dp, sort = { it.name?.lowercase() }) { nakopRowName(it) },
                QCol("Birlik", 60.dp) { uz.anncorp.smeta.core.data.displayUnit(it.unit) },
                QCol("Smeta hajm", 100.dp, true, { it.estQty }) { if (it.isHeading) "" else qty(it.estQty) },
                QCol("Smeta summa", 130.dp, true, { it.estSum }) { money(it.estSum) },
                QCol("Oldingi hajm", 100.dp, true, { it.prevQty }) { if (it.isHeading) "" else qty(it.prevQty) },
                QCol("Oldingi summa", 130.dp, true, { it.prevSum }) { if (it.isHeading) "" else money(it.prevSum) },
                QCol("Joriy hajm", 100.dp, true, { it.curQty }) { if (it.isHeading) "" else qty(it.curQty) },
                QCol("Joriy summa", 130.dp, true, { it.curSum }) { if (it.isHeading) "" else money(it.curSum) },
                QCol("Jami hajm", 100.dp, true, { it.totalQty }) { if (it.isHeading) "" else qty(it.totalQty) },
                QCol("Jami summa", 130.dp, true, { it.totalSum }) { if (it.isHeading) "" else money(it.totalSum) },
                QCol("Qoldiq hajm", 100.dp, true, { it.leftQty }) { if (it.isHeading) "" else qty(it.leftQty) },
                QCol("Qoldiq summa", 130.dp, true, { it.leftSum }) { if (it.isHeading) "" else money(it.leftSum) },
                QCol("%", 70.dp, true, { it.percent }) { it.percent?.let { p -> "%.1f".format(p) } ?: if (it.isHeading) "" else T_DASH },
            ), key = { it.id },
            empty = if (all.isEmpty()) "Bu davr uchun qator yo'q" else "Qidiruvga mos qator yo'q",
        )
    }
    QHint("Summalar ustamasiz va QQS siz (server t2_nakopitelniy_v2). «—» nomaʼlum degani, nol emas; minus akt hajmi ishorasi bilan. Faqat faol smeta qatorlari.")
}

/** Object totals of the period: plain (ustamasiz) sums; the estimate's ustamali ИТОГО-4 only when the server sends it. */
@Composable
private fun NakopTotalsRow(tot: NakopTotals) {
    val pct: String = tot.percent?.let { p -> "%.2f %%".format(p) } ?: T_DASH
    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        QKv("Smeta (ustamasiz)", money(tot.estSum))
        QKv("Oldingi davrlar", money(tot.prevSum))
        QKv("Joriy davr", money(tot.curSum))
        QKv("Jami bajarilgan", money(tot.totalSum))
        QKv("Qoldiq", money(tot.leftSum))
        QKv("Bajarilish", pct)
        val mk: Double? = tot.estMarkup
        if (mk != null) QKv("Smeta ustamali (ИТОГО-4)", money(mk))
    }
}

/** Name with the site's markers: extra work and replacement rows are flagged, headings stay plain. */
internal fun nakopRowName(r: NakopRow): String = buildString {
    append(r.name ?: T_DASH)
    if (r.extra) append("  [qo'shimcha]")
    if (r.replacement) append("  [zamena]")
}
