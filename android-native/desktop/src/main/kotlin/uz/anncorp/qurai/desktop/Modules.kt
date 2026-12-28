package uz.anncorp.qurai.desktop

import uz.anncorp.smeta.core.data.formatDate

import uz.anncorp.qurai.ui.components.*
import uz.anncorp.qurai.ui.icons.QIcons

import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.feature.common.*

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import uz.anncorp.smeta.feature.disk.detailText
import uz.anncorp.smeta.feature.disk.label as diskLabel
import androidx.compose.runtime.collectAsState
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.menyu.QBand
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.data.AMAL_FAKT
import uz.anncorp.smeta.core.data.DOC_MAX_BYTES
import uz.anncorp.smeta.core.data.FaktLine
import uz.anncorp.smeta.core.data.faktPayload
import uz.anncorp.smeta.core.data.parseFaktResult
import uz.anncorp.smeta.core.data.DocGenRepository
import uz.anncorp.smeta.core.data.F2Act
import uz.anncorp.smeta.core.data.F2Status
import uz.anncorp.smeta.core.data.GenItem
import uz.anncorp.smeta.core.data.GenResult
import uz.anncorp.smeta.core.data.ObjectMoney
import uz.anncorp.smeta.core.data.SumPack
import uz.anncorp.smeta.core.data.TodayRepository
import uz.anncorp.smeta.core.data.ApprovalsRepository
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.f2MonthLabel
import uz.anncorp.smeta.core.data.formatPercent
import uz.anncorp.smeta.core.data.parseNodeSums
import uz.anncorp.smeta.core.data.notifKind
import uz.anncorp.smeta.core.data.formatIsoStamp
import java.time.LocalDate
import java.util.UUID

/** What every module receives: services, the chosen company, the chosen object (modules that need one), and a refresh counter (F5). */
class Ctx(
    val sv: Services, val repo: Repo, val me: SessionUser, val place: Workplace, val objects: List<Obj>, val obj: Obj?, val tick: Int,
    /** Loyiha > Shartnoma > Obyekt source (null = unreadable: plain list), whether its read finished, the chosen context and its setter. */
    val hier: uz.anncorp.smeta.core.data.HierarchySource? = null, val hierLoaded: Boolean = false,
    val scope: uz.anncorp.smeta.core.data.WorkScope = uz.anncorp.smeta.core.data.WorkScope(), val setScope: (uz.anncorp.smeta.core.data.WorkScope) -> Unit = {},
)

@Composable
fun <T> load(k1: Any?, k2: Any?, f: suspend () -> Loaded<T>): Loaded<T>? {
    var s by remember(k1, k2) { mutableStateOf<Loaded<T>?>(null) }
    LaunchedEffect(k1, k2) { s = null; s = f() }
    return s
}

@Composable
private fun NeedObject(c: Ctx, content: @Composable (Obj) -> Unit) {
    val o = c.obj
    if (o == null) QHint("Yuqoridan obyektni tanlang") else content(o)
}

@Composable
internal fun Page(title: String, sub: String? = null, content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) { QPageHead(title, desc = sub); content() }
}

/** Labels come from design/tokens.json (same as the site and Android): one wording for every platform. */
internal fun statusUz(s: F2Status, raw: String?): String = uz.anncorp.smeta.core.ui.DesignTokens.status["f2"]?.get(s.code)?.label ?: raw ?: T_DASH

internal const val T_DASH = "\u2014"

/** The server sum package in the owner's order: QQS bilan first, then ustamali (ITOGO-4), then ustamasiz (direct). */
@Composable
fun PackStrip(label: String, p: SumPack?) {
    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(Modifier.width(150.dp)) { Text(label, fontWeight = FontWeight.SemiBold) }
        QKv("QQS bilan", money(p?.qqsBilan)); QKv("Ustamali (QQS siz)", money(p?.ustamali)); QKv("Ustamasiz (QQS siz)", money(p?.ustamasiz))
    }
}

// ============================ Smeta (tree) ============================

@Composable
fun SmetaScreen(c: Ctx) = NeedObject(c) { o ->
    val pk = load(o.id, c.tick) { c.repo.packet(o.id) }
    val mny = load(c.place.companyId, c.tick) { c.repo.money(c.place.companyId) }
    // Per-node sums (ustamali / ustamasiz / QQS bilan) are the SERVER's (single smeta core); a missing one stays an unknown dash, never 0.
    val ns = load(o.id, c.tick) { c.sv.read("tugun:${o.id}", { c.sv.api.bff(uz.anncorp.smeta.core.data.nodeSumsPath(o.id)) }, ::parseNodeSums) }
    val sums = ns?.valueOrNull()?.nodes.orEmpty()
    var q by remember(o.id) { mutableStateOf("") }
    var expanded by remember(o.id) { mutableStateOf(setOf<Long>()) }
    var sel by remember(o.id) { mutableStateOf<Long?>(null) }
    Page("Smeta: ${o.nom}") {
        if (pk == null) { QLoading(); return@Page }
        pk.Banner()
        val p = pk.valueOrNull() ?: return@Page
        PackStrip("Smeta (server)", mny.valueOrNull()?.get(o.id)?.smeta)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            QInput(q, { q = it }, label = "Kod yoki nom bo'yicha qidirish", singleLine = true, modifier = Modifier.width(380.dp).escTozala(q) { q = "" })
            QSecondaryButton(onClick = { expanded = p.nodes.filter { it.hasChildren }.map { it.id }.toSet() }) { Text("Hammasini yoyish") }
            QSecondaryButton(onClick = { expanded = emptySet() }) { Text("Yig'ish") }
            QHint("${p.nodes.size} ta tugun, ${p.blCount} ta ish")
        }
        if (ns != null && sums.isEmpty()) QHint(T("Ustamali summalar serverdan olinmadi: «—» nomaʼlum degani, nol emas."))
        val vis = remember(p, expanded, q) { visibleNodes(p.nodes, if (q.isBlank()) expanded else p.nodes.filter { it.hasChildren }.map { it.id }.toSet(), q) }
        val selNode = sel?.let { p.byId[it] }
        Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f)) {
        GridTable(
            vis, listOf(
                QCol("Kod / nom", 290.dp) { x -> "\u2003".repeat(x.depth) + (if (x.hasChildren) (if (x.id in expanded || q.isNotBlank()) "\u25BE " else "\u25B8 ") else "\u2003") + (x.kod?.let { "$it  " } ?: "") + x.nom },
                QCol("Birlik", 70.dp) { x -> uz.anncorp.smeta.core.data.displayUnit(x.birlik) },
                QCol(T("Smeta hajm"), 90.dp, true) { x -> if (x.isRz) "" else qty(x.hajm) },
                QCol(T("Fakt hajm"), 90.dp, true) { x -> if (x.isBl) qty(x.faktHajm) else "" },
                QCol(T("F-2 hajm"), 90.dp, true) { x -> if (x.isBl) qty(x.f2Hajm) else "" },
                QCol("Narx", 110.dp, true) { x -> if (x.isRz) "" else money(x.narx) },
                QCol(T("Smeta ustamali"), 130.dp, true) { x -> if (x.isBl || x.isRz) money(sums[x.id]?.smeta?.ustamali) else "" },
                QCol(T("Smeta ustamasiz"), 130.dp, true) { x -> money(sums[x.id]?.smeta?.ustamasiz ?: if (x.isRz) x.roll else x.summa) },
                QCol(T("Fakt ustamali"), 120.dp, true) { x -> if (x.isBl || x.isRz) money(sums[x.id]?.fakt?.ustamali) else "" },
                QCol(T("F-2 ustamali"), 120.dp, true) { x -> if (x.isBl || x.isRz) money(sums[x.id]?.f2?.ustamali) else "" },
                QCol(T("Fakt ustamasiz"), 120.dp, true) { x -> if (x.isBl) money(sums[x.id]?.fakt?.ustamasiz ?: x.faktSumma) else "" },
                QCol(T("F-2 ustamasiz"), 120.dp, true) { x -> if (x.isBl) money(sums[x.id]?.f2?.ustamasiz ?: x.f2Summa) else "" },
            ), modifier = Modifier.fillMaxSize(), key = { it.id },
            onClick = { x -> sel = x.id; if (x.hasChildren) expanded = if (x.id in expanded) expanded - x.id else expanded + x.id },
            qoshimcha = { r ->
                listOfNotNull(r.singleOrNull()?.let { x -> QBand(st("Qator tafsiloti")) { sel = x.id } }) +
                    QBand(st("Hammasini yoyish")) { expanded = p.nodes.filter { it.hasChildren }.map { it.id }.toSet() } + QBand(st("Yig‘ish")) { expanded = emptySet() }
            },
        )
        }
        if (Q.layout.wide) SmetaRowDetail(selNode, Modifier.width(340.dp).fillMaxHeight()) { sel = null }
        }
        if (!Q.layout.wide && selNode != null) QDialog(I18n.s("ier_d_title", "Qator tafsiloti"), { sel = null }, dismissText = I18n.s("ier_d_close", "Yopish")) { SmetaRowDetail(selNode, Modifier.fillMaxWidth(), null) }
    }
}

/** Detail of one estimate row: plan (hajm, narx, summa), fakt and F-2 side by side, and what is left. Unknown = a dash; a negative remainder is shown as it is (norm correction). */
@Composable
private fun SmetaRowDetail(x: SNode?, modifier: Modifier, onClose: (() -> Unit)?) {
    if (x == null) { Box(modifier) { QHint(I18n.s("ier_d_pick", "Tafsilot uchun qatorni bosing")) }; return }
    val sum = if (x.isRz) x.roll else x.summa
    val leftQty = if (x.isBl) x.hajm?.let { it - x.faktHajm } else null
    val leftSum = if (x.isBl) x.summa?.let { it - x.faktSumma } else null
    QCard(modifier, title = (x.kod?.let { "$it  " } ?: "") + x.nom, actions = onClose?.let { cl -> { QButton("", cl, kind = QButtonKind.Ghost, icon = uz.anncorp.qurai.ui.icons.QIcons.X) } }) {
        Column(Modifier.verticalScroll(androidx.compose.foundation.rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            QKv(I18n.s("ier_d_unit", "Birlik"), uz.anncorp.smeta.core.data.displayUnit(x.birlik).ifBlank { Tx.dash })
            if (!x.isRz) { QKv(I18n.s("ier_d_volume", "Hajm"), qty(x.hajm)); QKv(I18n.s("ier_d_price", "Narx (QQS siz)"), money(x.narx)) }
            QKv(I18n.s("ier_d_sum", "Summa") + " (" + I18n.s("ier_card_smeta", "Smeta") + ")", money(sum))
            if (x.isBl) {
                HorizontalDivider(thickness = 0.5.dp)
                QKv(I18n.s("ier_card_fakt", "Fakt") + ": " + I18n.s("ier_d_volume", "Hajm"), qty(x.faktHajm)); QKv(I18n.s("ier_card_fakt", "Fakt") + ": " + I18n.s("ier_d_sum", "Summa"), money(x.faktSumma))
                QKv(I18n.s("ier_card_f2", "F-2") + ": " + I18n.s("ier_d_volume", "Hajm"), qty(x.f2Hajm)); QKv(I18n.s("ier_card_f2", "F-2") + ": " + I18n.s("ier_d_sum", "Summa"), money(x.f2Summa))
                HorizontalDivider(thickness = 0.5.dp)
                QKv(I18n.s("ier_d_left", "Qoldiq") + ": " + I18n.s("ier_d_volume", "Hajm"), qty(leftQty)); QKv(I18n.s("ier_d_left", "Qoldiq") + ": " + I18n.s("ier_d_sum", "Summa"), money(leftSum))
            }
        }
    }
}

@Composable
private fun HeadCell(t: String, w: androidx.compose.ui.unit.Dp, right: Boolean = false) =
    Text(t, Modifier.width(w).padding(horizontal = 6.dp), fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.labelLarge, textAlign = if (right) androidx.compose.ui.text.style.TextAlign.End else androidx.compose.ui.text.style.TextAlign.Start)

@Composable
private fun DataCell(t: String, w: androidx.compose.ui.unit.Dp, right: Boolean = false) =
    Text(t, Modifier.width(w).padding(horizontal = 6.dp), style = MaterialTheme.typography.bodyMedium, maxLines = 1, textAlign = if (right) androidx.compose.ui.text.style.TextAlign.End else androidx.compose.ui.text.style.TextAlign.Start)

// ============================ F-2 ============================

@Composable
fun F2Screen(c: Ctx) = NeedObject(c) { o ->
    var refreshF2 by remember { mutableStateOf(0) }
    val acts = load(o.id, c.tick + refreshF2) { c.repo.f2Acts(o.id) }
    val mny = load(c.place.companyId, c.tick) { c.repo.money(c.place.companyId) }
    val gen = load(o.id, c.tick) { Loaded.Fresh(DocGenRepository(c.sv.api).list(c.place.companyId, o.id).orEmpty()) }
    val actIds = acts?.valueOrNull().orEmpty().map { it.id }
    val actSums = load(actIds, c.tick + refreshF2) { Loaded.Fresh(fetchActSums(c, actIds)) }?.valueOrNull().orEmpty()
    var pick by remember(o.id) { mutableStateOf<F2Act?>(null) }
    var editing by remember(o.id) { mutableStateOf<F2Act?>(null) }
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf<String?>(null) }
    var genMsg by remember(o.id) { mutableStateOf<String?>(null) }
    editing?.let { e -> F2DraftScreen(c, o, e) { editing = null; refreshF2++ }; return@NeedObject }
    Page("F-2 aktlar: ${o.nom}", "Qatorni bosing: akt qatorlari ochiladi") {
        if (acts == null) { QLoading(); return@Page }
        acts.Banner()
        val mo: ObjectMoney? = mny.valueOrNull()?.get(o.id)
        PackStrip("Qabul qilingan F-2 (server)", mo?.f2)
        val list = acts.valueOrNull().orEmpty()
        Box(Modifier.fillMaxWidth().height(220.dp)) {
            GridTable(
                list, listOf(
                    QCol("Oy", 90.dp, sort = { it.oy }) { f2MonthLabel(it.oy) ?: T_DASH },
                    QCol("Raqam", 140.dp, sort = { it.raqam }) { it.raqam ?: T_DASH },
                    QCol("Holat", 140.dp, sort = { it.state.ordinal }) { statusUz(it.state, it.status) },
                    QCol(T("Ustamali"), 130.dp, true) { money(actFigure(actSums, it.id) { p -> p.ustamali }) },
                    QCol(T("Ustamasiz"), 130.dp, true) { money(actFigure(actSums, it.id) { p -> p.ustamasiz }) },
                    QCol(T("QQS bilan"), 130.dp, true) { money(actFigure(actSums, it.id) { p -> p.qqsBilan }) },
                    QCol("Qator", 80.dp, true, { it.rows }) { it.rows?.toString() ?: T_DASH },
                    QCol("Narxsiz", 80.dp, true, { it.unpriced }) { it.unpriced?.toString() ?: T_DASH },
                    QCol("Minus", 80.dp, true, { it.negativeRows }) { it.negativeRows?.toString() ?: T_DASH },
                    QCol("Farq", 60.dp) { if (it.hasDiff) "ha" else "" },
                ), key = { it.id }, onClick = { pick = it }, selected = { it.id == pick?.id },
                qoshimcha = { r -> r.singleOrNull()?.let { x -> listOf(QBand(st("F-2 tayyorlash")) { pick = x; editing = x }) }.orEmpty() },
            )
        }
        val a = pick
        QHint(T("Akt summalari serverdan: ustamali asosiy, ustamasiz va QQS bilan alohida. «—» nomaʼlum degani, nol emas."))
        if (a != null) AktSummaStrip(c, a.id)
        if (a != null && a.state == F2Status.DRAFT) QHint(T("Qoralama: qatorlar quyida faqat oʼqish uchun; tahrirlash alohida ekranda."))
        if (a != null) F2StepBar(c, a) { pick = null; refreshF2++ }
        if (a != null) QButton("F-2 tayyorlash: qatorlarni tahrirlash", { editing = a }, kind = QButtonKind.Primary, icon = QIcons.Pencil)
        if (a != null) ActRows(c, o, a)
        val f2docs = gen.valueOrNull().orEmpty().filter { it.isF2 }
        if (f2docs.isNotEmpty()) {
            Text("Eksport (Excel / PDF)", fontWeight = FontWeight.SemiBold)
            QHint("Yuklab olinganda tokenlar yechilishi mumkin; qayta yuklash bepul.")
            genMsg?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            LazyColumn(Modifier.height(150.dp)) {
                items(f2docs, key = { it.key }) { g -> GenRow(g, busy == g.key, { fmt -> scope.launch { busy = g.key; genMsg = generate(c, o, g, fmt, chop = true); busy = null } }) { fmt -> scope.launch { busy = g.key; genMsg = generate(c, o, g, fmt); busy = null } } }
            }
        }
    }
}

@Composable
private fun ActRows(c: Ctx, o: Obj, a: F2Act) {
    val pk = load(o.id, c.tick) { c.repo.packet(o.id) }
    val names = pk.valueOrNull()?.byId.orEmpty()
    val rows = load(a.id, names.size) { c.repo.actRows(a.id, names) }
    Text("Akt ${a.raqam ?: a.id} qatorlari", fontWeight = FontWeight.SemiBold)
    if (rows == null) { QLoading(); return }
    rows.Banner()
    val r = rows.valueOrNull() ?: return // load failed: the banner explains why; never show "0 rows" for an unknown list
    val direct = uz.anncorp.smeta.feature.common.actDirect(r)
    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) { QKv("Qatorlar soni", r.size.toString()); QKv("Qatorlar summasi (ustamasiz, QQS siz)", money(direct.total)); if (direct.unpriced > 0) QKv("Narxsiz qatorlar", direct.unpriced.toString()) }
    QHint("Ustamali va QQS bilan summalar faqat serverdan (yuqorida, obyekt bo'yicha qabul qilingan F-2). Akt qatorlari summasi: faqat ustamasiz.")
    Box(Modifier.fillMaxWidth().height(260.dp)) {
        GridTable(
            r, listOf(
                QCol("Kod", 120.dp, sort = { it.kod }) { it.kod ?: "" },
                QCol("Nomi", 420.dp, sort = { it.nom.lowercase() }) { it.nom },
                QCol("Birlik", 70.dp) { uz.anncorp.smeta.core.data.displayUnit(it.birlik) },
                QCol("Hajm", 100.dp, true, { it.hajm }) { qty(it.hajm) },
                QCol("Narx", 110.dp, true, { it.narx }) { money(it.narx) },
                QCol("Summa", 140.dp, true, { it.summa }) { money(it.summa) },
            ),
        )
    }
}

/** Builds and opens the file; a refusal (tokens, permission, offline, data) comes back as the text to show, never only a log line. */
private suspend fun generate(c: Ctx, o: Obj, g: GenItem, fmt: String, chop: Boolean = false): String? {
    val res = DocGenRepository(c.sv.api).generate(c.place.companyId, o.id, g, fmt)
    if (res is GenResult.Ready) { if (chop) saveAndPrint(res.name, res.bytes) else saveAndOpen(res.name, res.bytes) } else Log.i("generate ${res::class.simpleName}")
    return genOutcomeText(res)
}

@Composable
private fun GenRow(g: GenItem, busy: Boolean, onPrint: (String) -> Unit, onGen: (String) -> Unit) {
    val nusxa = uz.anncorp.qurai.ui.menyu.qNusxalovchi()
    uz.anncorp.qurai.ui.menyu.QMenyuli({
        g.formats.map { f -> QBand(uz.anncorp.smeta.core.data.genButtonLabel(g, f), yoqilgan = !busy) { onGen(f) } } +
            g.formats.map { f -> QBand(st("Chop etish") + ": " + f.uppercase(), yoqilgan = !busy) { onPrint(f) } } +
            QBand(st("Nusxalash")) { nusxa(g.title) }
    }) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(g.title, Modifier.weight(1f), maxLines = 2)
        Text(g.state, Modifier.width(110.dp), style = MaterialTheme.typography.labelMedium)
        Text(money(g.amount), Modifier.width(150.dp), textAlign = androidx.compose.ui.text.style.TextAlign.End)
        g.formats.forEach { f -> QSecondaryButton(onClick = { onGen(f) }, enabled = !busy) { Text(uz.anncorp.smeta.core.data.genButtonLabel(g, f)) } }
    }
    }
    HorizontalDivider(thickness = 0.5.dp)
}

// ============================ Fakt ============================

// ============================ Nakopitelniy / Slichitelniy ============================

@Composable
fun NakopScreen(c: Ctx) = NeedObject(c) { o ->
    val gen = load(o.id, c.tick) { Loaded.Fresh(DocGenRepository(c.sv.api).list(c.place.companyId, o.id)) }
    val acts = load(o.id, c.tick) { c.repo.f2Acts(o.id) }
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf<String?>(null) }
    var msg by remember { mutableStateOf<String?>(null) }
    var tab by remember(o.id) { mutableStateOf(0) }
    Page("Nakopitelniy / Slichitelniy: ${o.nom}", "Qatorlar jadvali yoki server tayyorlaydigan hujjat (Documents\\QURAI papkasiga saqlanadi)") {
        QTabs(listOf(0, 1), tab, { if (it == 0) "Qatorlar jadvali" else "Hujjatlar (Excel / PDF)" }, { tab = it })
        if (tab == 0) { NakopRowsPane(c, o); return@Page }
        if (gen == null) { QLoading(); return@Page }
        val items = (gen as? Loaded.Fresh)?.data
        if (items == null) { Text("Hujjatlar ro'yxatini yuklab bo'lmadi (oflayn yoki ruxsat yo'q)", color = MaterialTheme.colorScheme.error); return@Page }
        val own = items.filter { it.type == "nakopitelniy" || it.type == "slichitelniy" || it.type == "ostatka" || it.isF3 }
        QHint("Yuklab olinganda tokenlar yechilishi mumkin; qayta yuklash bepul. Tasdiqlangan F-2 oylari: ${acts.valueOrNull().orEmpty().count { it.state == F2Status.APPROVED }} ta")
        msg?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        if (own.isEmpty()) QHint("Bu obyekt uchun nakopitelniy / slichitelniy hozircha yo'q (tasdiqlangan F-2 kerak)")
        LazyColumn(Modifier.weight(1f)) {
            items(own, key = { it.key }) { g ->
                fun yasa(fmt: String, chop: Boolean) {
                    scope.launch {
                        busy = g.key; msg = null
                        when (val res = DocGenRepository(c.sv.api).generate(c.place.companyId, o.id, g, fmt)) {
                            is GenResult.Ready -> if (chop) saveAndPrint(res.name, res.bytes) else saveAndOpen(res.name, res.bytes)
                            GenResult.NoTokens -> msg = "Token yetarli emas"
                            GenResult.Offline -> msg = Tx.offlineWrite
                            GenResult.Forbidden -> msg = Tx.forbidden
                            GenResult.DataIncomplete -> msg = "Obyekt ma'lumoti to'liq emas"
                            is GenResult.Failed -> msg = "Xato: ${res.code}"
                        }
                        busy = null
                    }
                }
                GenRow(g, busy == g.key, { yasa(it, true) }) { yasa(it, false) }
            }
        }
    }
}

// ============================ Narx / katalog ============================

@Composable
fun NarxScreen(c: Ctx) {
    val narx = load(c.place.companyId, c.tick) { c.repo.narx(c.place.companyId) }
    var q by remember { mutableStateOf("") }
    var onlyRisk by remember { mutableStateOf(false) }
    Page("Narx / katalog", "Narxlar markazi: resurs bo'yicha eng yuqori narx (QQS siz)") {
        if (narx == null) { QLoading(); return@Page }
        narx.Banner()
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            QInput(q, { q = it }, label = "Resurs qidirish", singleLine = true, modifier = Modifier.width(360.dp).escTozala(q) { q = "" })
            QSecondaryButton(onClick = { onlyRisk = !onlyRisk }) { Text(if (onlyRisk) "Hammasi" else "Faqat xavfli farq") }
        }
        val rows = narx.valueOrNull().orEmpty().filter { (q.isBlank() || it.nom.contains(q, true)) && (!onlyRisk || it.xavf) }
        QHint("${rows.size} ta resurs")
        GridTable(
            rows, listOf(
                QCol("Resurs", 400.dp, sort = { it.nom.lowercase() }) { it.nom },
                QCol("Birlik", 70.dp, sort = { it.birlik }) { uz.anncorp.smeta.core.data.displayUnit(it.birlik) },
                QCol("Turi", 90.dp, sort = { it.kat }) { it.kat ?: "" },
                QCol("Obyekt", 70.dp, true, { it.obyektSoni }) { it.obyektSoni.toString() },
                QCol("Smeta min", 120.dp, true, { it.smetaMin }) { money(it.smetaMin) },
                QCol("Smeta max", 120.dp, true, { it.smetaMax }) { money(it.smetaMax) },
                QCol("Belgilangan", 120.dp, true, { it.belgilangan }) { money(it.belgilangan) },
                QCol("Natija (max)", 130.dp, true, { it.natija }) { money(it.natija) },
                QCol("Manba", 100.dp, sort = { it.manba }) { it.manba ?: "" },
                QCol("Xavf", 60.dp, sort = { it.xavf }) { if (it.xavf) "farq>5%" else "" },
            ), modifier = Modifier.weight(1f),
        )
    }
}

// ============================ Moliya ============================

@Composable
fun MoneyScreen(c: Ctx) {
    val mny = load(c.place.companyId, c.tick) { c.repo.money(c.place.companyId) }
    var tab by remember { mutableStateOf(0) }
    Page(T("Moliya"), T("Hamma summa: QQS bilan, ustamali, ustamasiz (serverdan, qurilmada hisoblanmaydi)")) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(T("Rahbar paneli"), T("Obyektlar bo'yicha"), T("Qarzdorlar")).forEachIndexed { i, label -> QSecondaryButton(onClick = { tab = i }) { Text(if (tab == i) "● " + label else label) } }
        }
        if (tab == 0) { RahbarPanelTab(c); return@Page }
        if (tab == 2) { DebtorsTab(c); return@Page }
        run {
            if (mny == null) { QLoading(); return@Page }
            mny.Banner()
            val m = mny.valueOrNull().orEmpty()
            val rows = c.objects.filter { m[it.id]?.any == true }
            QHint("${rows.size} ta obyekt (moliyaviy ma'lumoti borlari)")
            GridTable(
                rows, listOf(
                    QCol("Obyekt", 300.dp, sort = { it.nom.lowercase() }) { it.nom },
                    QCol("Smeta QQS bilan", 150.dp, true, { m[it.id]?.smeta?.qqsBilan }) { money(m[it.id]?.smeta?.qqsBilan) },
                    QCol("Smeta ustamali", 150.dp, true, { m[it.id]?.smeta?.ustamali }) { money(m[it.id]?.smeta?.ustamali) },
                    QCol("Smeta ustamasiz", 150.dp, true, { m[it.id]?.smeta?.ustamasiz }) { money(m[it.id]?.smeta?.ustamasiz) },
                    QCol("Fakt QQS bilan", 150.dp, true, { m[it.id]?.fakt?.qqsBilan }) { money(m[it.id]?.fakt?.qqsBilan) },
                    QCol("Fakt ustamali", 150.dp, true, { m[it.id]?.fakt?.ustamali }) { money(m[it.id]?.fakt?.ustamali) },
                    QCol("Fakt ustamasiz", 150.dp, true, { m[it.id]?.fakt?.ustamasiz }) { money(m[it.id]?.fakt?.ustamasiz) },
                    QCol("F-2 QQS bilan", 150.dp, true, { m[it.id]?.f2?.qqsBilan }) { money(m[it.id]?.f2?.qqsBilan) },
                    QCol("F-2 ustamali", 150.dp, true, { m[it.id]?.f2?.ustamali }) { money(m[it.id]?.f2?.ustamali) },
                    QCol("F-2 ustamasiz", 150.dp, true, { m[it.id]?.f2?.ustamasiz }) { money(m[it.id]?.f2?.ustamasiz) },
                    QCol("Shartnoma (QQS bilan)", 170.dp, true, { m[it.id]?.contractQqs }) { money(m[it.id]?.contractQqs) },
                    QCol("To'langan", 150.dp, true, { m[it.id]?.paid }) { money(m[it.id]?.paid) },
                    QCol("Qarz", 150.dp, true, { m[it.id]?.debt }) { money(m[it.id]?.debt) },
                    QCol("Fakt %", 80.dp, true, { m[it.id]?.factPct }) { formatPercent(m[it.id]?.factPct) },
                    QCol("F-2 %", 80.dp, true, { m[it.id]?.f2Pct }) { formatPercent(m[it.id]?.f2Pct) },
                ), modifier = Modifier.weight(1f), key = { it.id },
                qoshimcha = { r -> r.singleOrNull()?.let { x -> obyektBandlari(c, x.id) }.orEmpty() },
            )
        }
    }
}

/** Right click on an object row: the object's own screens of this app, with that object already chosen. */
internal fun obyektBandlari(c: Ctx, id: Long): List<QBand> = listOf(Mod.Smeta to "Smeta", Mod.F2 to "F-2 aktlar", Mod.Fakt to "Fakt", Mod.Docs to "Hujjatlar").map { (m, nom) ->
    QBand(st(nom)) { c.setScope(c.scope.copy(obyektId = id)); ModNav.go?.invoke(m.id) }
}

// ============================ Disk ============================

/** "Disk" (website: Mening diskim | Kompaniya diski | Ulashilgan | Savat) (4 tabs only; the approval queue is its own page "Hujjat aylanishi"). Same state machine as Android (shared DiskController). */
@Composable
fun DiskScreen(c: Ctx, onOpenModule: (String, Long?) -> Unit = { _, _ -> }) {
    val scope = rememberCoroutineScope()
    val ctl = remember(c.place.companyId) { uz.anncorp.smeta.feature.disk.DiskController(uz.anncorp.smeta.feature.disk.DiskRepository(c.sv.api), scope) { c.place.companyId } }
    var section by remember { mutableStateOf("mine") }
    val st by ctl.state.collectAsState()
    // Files go to the Downloads folder (open = also launch it); "Tizimda ochish" jumps to the module of this app or opens the website page.
    val host = remember(ctl, onOpenModule) {
        object : uz.anncorp.smeta.feature.disk.DiskHost {
            override fun deliver(name: String, mime: String, bytes: ByteArray, open: Boolean) { saveAndOpen(name, bytes, open) }
            override val modules = setOf("smeta", "f2", "nakop")
            override fun openModule(module: String, objectId: Long?) = onOpenModule(module, objectId)
            override fun openWeb(path: String) = uz.anncorp.qurai.desktop.openWeb(path)
        }
    }
    LaunchedEffect(ctl, host) { ctl.host = host }
    LaunchedEffect(c.place.companyId, c.tick) { ctl.reload() }
    // ----- Disk writes: Windows file picker -> DiskController.upload -> /api/mobil/hujjat-yukla (same server code as the site) -----
    var dlg by remember { mutableStateOf("") }
    val wl = uz.anncorp.qurai.ui.screens.QDiskWriteLabels(
        upload = I18n.s("qa4_disk_upload", "Yuklash"), newFolder = I18n.s("qa4_disk_new_folder", "Yangi papka"), renameFolder = I18n.s("qa4_disk_rename_folder", "Papka nomi"),
        moveFolder = I18n.s("qa4_disk_move_folder", "Papkani ko'chirish"), deleteFolder = I18n.s("qa4_disk_delete_folder", "Papkani o'chirish"), ok = I18n.s("qa4_disk_ok", "Saqlash"),
        cancel = I18n.s("qa4_disk_cancel", "Bekor qilish"), name = I18n.s("qa4_disk_name", "Nomi"), root = I18n.s("qa4_disk_root", "Asosiy papka"),
        moveTitle = I18n.s("qa4_disk_move_title", "Qayerga ko'chiriladi?"), sourceTitle = I18n.s("qa4_disk_source_title", "Nimani yuklaymiz?"), camera = I18n.s("qa4_disk_camera", "Kamera"),
        gallery = I18n.s("qa4_disk_gallery", "Galereya"), file = I18n.s("qa4_disk_file", "Fayl"),
    )
    val opText = st.op?.let { op -> when (op) {
        uz.anncorp.smeta.feature.disk.DiskOp.DONE -> I18n.s("qa4_disk_op_done", "Bajarildi"); uz.anncorp.smeta.feature.disk.DiskOp.OFFLINE -> Tx.offlineWrite
        uz.anncorp.smeta.feature.disk.DiskOp.FORBIDDEN -> I18n.s("qa4_disk_op_forbidden", "Bu amal uchun ruxsat yo'q"); uz.anncorp.smeta.feature.disk.DiskOp.TOO_LARGE -> I18n.s("qa4_disk_op_too_large", "Fayl 25 MB dan katta. Katta faylni saytdan yuklang")
        uz.anncorp.smeta.feature.disk.DiskOp.QUOTA -> I18n.s("qa4_disk_op_quota", "Disk to'ldi"); uz.anncorp.smeta.feature.disk.DiskOp.BAD_TYPE -> I18n.s("qa4_disk_op_bad_type", "Bu turdagi faylni yuklab bo'lmaydi")
        uz.anncorp.smeta.feature.disk.DiskOp.EXISTS -> I18n.s("qa4_disk_op_exists", "Bu joyda shu nomli fayl yoki papka bor"); uz.anncorp.smeta.feature.disk.DiskOp.NOT_EMPTY -> I18n.s("qa4_disk_op_not_empty", "Papka bo'sh emas")
        uz.anncorp.smeta.feature.disk.DiskOp.FAILED -> I18n.s("qa4_disk_op_failed", "Bajarib bo'lmadi, qayta urinib ko'ring")
    } }
    fun pickAndUpload() {
        val f = pickFile(I18n.s("qa4_disk_file", "Fayl")) ?: return
        scope.launch {
            if (f.length() > uz.anncorp.smeta.feature.disk.DISK_UPLOAD_MAX_BYTES) { ctl.report(uz.anncorp.smeta.feature.disk.DiskOp.TOO_LARGE); return@launch }
            val bytes = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { runCatching { f.readBytes() }.getOrNull() }
            val mime = runCatching { java.nio.file.Files.probeContentType(f.toPath()) }.getOrNull() ?: "application/octet-stream"
            if (bytes == null) ctl.report(uz.anncorp.smeta.feature.disk.DiskOp.FAILED) else ctl.upload(f.name, mime, bytes)
        }
    }
    val tabs = listOf(
        uz.anncorp.qurai.ui.screens.QDiskTab("mine", I18n.s("qa2_disk_mine", "Mening diskim")), uz.anncorp.qurai.ui.screens.QDiskTab("company", I18n.s("qa2_disk_company", "Kompaniya diski")),
        uz.anncorp.qurai.ui.screens.QDiskTab("shared", I18n.s("qa2_disk_shared", "Ulashilgan")), uz.anncorp.qurai.ui.screens.QDiskTab("trash", I18n.s("qa2_disk_trash", "Savat")),
    )
    Column(Modifier.fillMaxSize()) {
        Text(I18n.s("qa2_disk_title", "Disk"), style = Q.type.titleLarge, color = Q.colors.text, modifier = Modifier.padding(bottom = 6.dp))
        uz.anncorp.qurai.ui.screens.QDiskTabs(tabs, section, { id ->
            section = id
            when (id) {
                "mine" -> ctl.select(uz.anncorp.smeta.feature.disk.DiskTab.MINE); "company" -> ctl.select(uz.anncorp.smeta.feature.disk.DiskTab.COMPANY)
                "shared" -> ctl.select(uz.anncorp.smeta.feature.disk.DiskTab.SHARED); "trash" -> ctl.select(uz.anncorp.smeta.feature.disk.DiskTab.TRASH)
            }
        })
        uz.anncorp.qurai.ui.screens.QDiskWriteBar(
            visible = st.canWrite, inFolder = st.canGoUp, working = st.working, labels = wl, onUpload = { pickAndUpload() }, onNewFolder = { dlg = "newfolder" },
            onRenameFolder = { dlg = "rename_folder" }, onMoveFolder = { dlg = "move_folder" }, onDeleteFolder = { dlg = "del_folder" },
        )
        opText?.let { uz.anncorp.qurai.ui.components.QNote(it, tone = if (st.op == uz.anncorp.smeta.feature.disk.DiskOp.DONE) uz.anncorp.qurai.ui.components.QTone.Ok else uz.anncorp.qurai.ui.components.QTone.Danger, modifier = Modifier.padding(bottom = 6.dp)) }
        LaunchedEffect(st.op) { if (st.op != null) { kotlinx.coroutines.delay(4000); ctl.clearOp() } }
        uz.anncorp.qurai.ui.screens.QDiskList(
            rows = st.rows.map { uz.anncorp.qurai.ui.screens.QDiskRow(it.key, it.folder, it.name, it.sub, it.meta) },
            state = when (st.status) {
                uz.anncorp.smeta.feature.disk.DiskController.Status.LOADING -> uz.anncorp.qurai.ui.screens.QDiskState.Loading
                uz.anncorp.smeta.feature.disk.DiskController.Status.READY -> uz.anncorp.qurai.ui.screens.QDiskState.Ready
                uz.anncorp.smeta.feature.disk.DiskController.Status.FAILED -> uz.anncorp.qurai.ui.screens.QDiskState.Failed
            },
            onRow = { r -> st.rows.firstOrNull { it.key == r.key }?.let { m -> if (!m.folder) ctl.showFile(m.key) else if (section == "mine" || section == "company") ctl.openFolder(m.id, m.name) } },
            crumbs = st.stack.takeIf { it.isNotEmpty() }?.joinToString(" / ") { it.name },
            onUp = if (st.canGoUp) ({ ctl.up() }) else null, upLabel = I18n.s("p1_back", "Orqaga"),
            emptyText = I18n.s("qa2_disk_empty", "Bu yerda hali hech narsa yo'q"),
            errorText = if (st.offline) Tx.offlineWrite else if (st.forbidden) I18n.s("qa2_disk_forbidden", "Bu diskni ko'rishga ruxsat yo'q") else "Yuklab bo'lmadi",
            onRetry = { ctl.reload() },
        )
    }
    st.detail?.let { d ->
        val labels = uz.anncorp.qurai.ui.screens.QDiskFileLabels(
            open = I18n.s("qa3_disk_open", "Ochish"), download = I18n.s("qa3_disk_download", "Yuklab olish"), system = I18n.s("qa3_disk_system", "Tizimda ochish"), versions = I18n.s("qa3_disk_versions", "Versiyalar"),
            current = I18n.s("qa3_disk_current", "joriy"), close = I18n.s("qa3_disk_close", "Yopish"), loading = I18n.s("qa3_disk_loading", "Yuklanmoqda..."),
            versionsFailed = I18n.s("qa3_disk_versions_failed", "Versiyalarni yuklab bo'lmadi"), busy = I18n.s("qa3_disk_busy", "Tayyorlanmoqda..."),
        )
        val notice = d.notice?.let { n -> when (n) {
            uz.anncorp.smeta.feature.disk.DiskNotice.SAVED -> I18n.s("qa3_disk_n_saved", "Tayyor"); uz.anncorp.smeta.feature.disk.DiskNotice.OFFLINE -> Tx.offlineWrite
            uz.anncorp.smeta.feature.disk.DiskNotice.FORBIDDEN -> I18n.s("qa3_disk_n_forbidden", "Bu faylni ochishga ruxsat yo'q"); uz.anncorp.smeta.feature.disk.DiskNotice.TOO_LARGE -> I18n.s("qa3_disk_n_too_large", "Fayl juda katta")
            uz.anncorp.smeta.feature.disk.DiskNotice.MISSING -> I18n.s("qa3_disk_n_missing", "Fayl topilmadi"); uz.anncorp.smeta.feature.disk.DiskNotice.PAYMENT -> I18n.s("qa3_disk_n_payment", "Bu hujjat saytda to'lanadi")
            uz.anncorp.smeta.feature.disk.DiskNotice.FAILED -> I18n.s("qa3_disk_n_failed", "Faylni olib bo'lmadi")
        } }
        uz.anncorp.qurai.ui.screens.QDiskFileDialog(
            name = d.file.name, meta = d.file.detailText(), versions = d.versions?.map { uz.anncorp.qurai.ui.screens.QDiskVersionRow(it.number, it.diskLabel(), it.current) }, versionsFailed = d.versionsFailed,
            busy = d.busy, notice = notice, noticeOk = d.notice == uz.anncorp.smeta.feature.disk.DiskNotice.SAVED, labels = labels,
            onOpen = { ctl.deliver(null, true) }, onDownload = { ctl.deliver(null, false) }, onVersion = { ctl.deliver(it, false) },
            onSystem = if (ctl.systemTarget() != null) ({ ctl.openInSystem() }) else null, onClose = { ctl.closeFile() },
            actions = when {
                d.file.inTrash -> uz.anncorp.qurai.ui.screens.QDiskFileActions(onRestore = { ctl.restoreFile() })
                st.canWrite && !d.file.system -> uz.anncorp.qurai.ui.screens.QDiskFileActions(onRename = { dlg = "rename_file" }, onMove = { dlg = "move_file" }, onTrash = { ctl.trashFile() })
                else -> uz.anncorp.qurai.ui.screens.QDiskFileActions()
            },
        )
    }
    when (dlg) {
        "newfolder" -> uz.anncorp.qurai.ui.screens.QDiskNameDialog(wl.newFolder, "", wl, { dlg = ""; ctl.createFolder(it) }, { dlg = "" })
        "rename_folder" -> uz.anncorp.qurai.ui.screens.QDiskNameDialog(wl.renameFolder, st.stack.lastOrNull()?.name.orEmpty(), wl, { dlg = ""; ctl.renameFolder(it) }, { dlg = "" })
        "rename_file" -> uz.anncorp.qurai.ui.screens.QDiskNameDialog(I18n.s("qa4_disk_rename", "Nomini o'zgartirish"), st.detail?.file?.name.orEmpty(), wl, { dlg = ""; ctl.renameFile(it) }, { dlg = "" })
        "move_folder", "move_file" -> {
            val forFolder = dlg == "move_folder"
            uz.anncorp.qurai.ui.screens.QDiskChoiceDialog(wl.moveTitle, ctl.moveTargets(forFolder).map { it.id to it.name.ifBlank { wl.root } }, wl.cancel, { id ->
                dlg = ""; val target = id.takeIf { it != 0L }
                if (forFolder) ctl.moveFolder(target) else ctl.moveFile(target)
            }, { dlg = "" })
        }
        "del_folder" -> uz.anncorp.qurai.ui.screens.QDiskChoiceDialog(wl.deleteFolder + ": " + st.stack.lastOrNull()?.name.orEmpty(), listOf(1L to wl.deleteFolder), wl.cancel, { dlg = ""; ctl.deleteFolder() }, { dlg = "" })
    }
}

// ============================ Hujjat aylanishi ============================

@Composable
fun DocsScreen(c: Ctx) = NeedObject(c) { o ->
    var bump by remember { mutableStateOf(0) }
    val docs = load(o.id, c.tick + bump) { c.repo.docs(c.place.companyId, o.id) }
    var openItem by remember { mutableStateOf<uz.anncorp.smeta.core.data.ApprovalItem?>(null) }
    val inbox = load(c.place.companyId, c.tick + bump) { Loaded.Fresh(ApprovalsRepository(c.sv.api).inbox(c.place.companyId).second) }
    val scope = rememberCoroutineScope()
    var msg by remember { mutableStateOf<String?>(null) }
    Page("Hujjatlar: ${o.nom}", "Enter yoki ikki marta bosish: hujjat yuklanadi va ochiladi") {
        msg?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        UploadBar(c, o.id) { bump++ }
        if (docs == null) { QLoading(); return@Page }
        docs.Banner()
        DocsGridPanel(c, docs.valueOrNull().orEmpty(), Modifier.fillMaxWidth().height(380.dp))
        Text("Tasdiqlash kutayotganlar", fontWeight = FontWeight.SemiBold)
        val items = inbox.valueOrNull().orEmpty()
        if (inbox == null) QLoading() else if (items.isEmpty()) QHint("Hozircha tasdiqlash kutayotgan hujjat yo'q") else {
            GridTable(
                items, listOf(
                    QCol("Sarlavha", 360.dp, sort = { it.sarlavha }) { it.sarlavha },
                    QCol("Turi", 110.dp, sort = { it.tur }) { it.tur },
                    QCol("Rol", 110.dp) { it.rol ?: "" },
                    QCol("Muddat", 120.dp, sort = { it.muddat }) { formatDate(it.muddat) },
                    QCol("Kechikkan", 90.dp) { if (it.kechikkan) "ha" else "" },
                ), modifier = Modifier.weight(1f), key = { it.id }, onClick = { openItem = it },
            )
            QHint("Qatorni bosing: hujjat ochiladi, u yerda tasdiqlash, qaytarish yoki rad etish (sabab bilan).")
            openItem?.let { it0 -> ApprovalDialog(c, it0) { changed -> openItem = null; if (changed) bump++ } }
        }
    }
}

// ============================ Bildirishnomalar ============================

@Composable
fun NotifScreen(c: Ctx, onRead: () -> Unit) {
    val repo = remember { TodayRepository(c.sv.api) }
    var tick by remember { mutableStateOf(0) }
    val list = load(c.tick, tick) { repo.notifications(100, false)?.let { Loaded.Fresh(it) } ?: Loaded.NoData }
    val scope = rememberCoroutineScope()
    Page("Bildirishnomalar") {
        if (list == null) { QLoading(); return@Page }
        val v = list.valueOrNull()
        if (v == null) { list.Banner(); return@Page }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("O'qilmagan: ${v.unread}")
            QPrimaryButton(onClick = { scope.launch { repo.markRead(v.items.filter { !it.oqildi }.map { it.id }); tick++; onRead() } }, enabled = v.unread > 0) { Text("Hammasini o'qilgan deb belgilash") }
        }
        GridTable(
            v.items, listOf(
                QCol("", 30.dp) { if (it.oqildi) "" else "\u25CF" },
                QCol("Mavzu", 420.dp, sort = { it.mavzu }) { notifKind(it.mavzu).label() },
                QCol("Vaqt", 170.dp, sort = { it.yaratildi }) { it.yaratildi?.let { s -> formatIsoStamp(s) } ?: "" },
            ), modifier = Modifier.weight(1f), key = { it.id },
        )
    }
}

internal fun uz.anncorp.smeta.core.data.NotifKind.label(): String = when (this) {
    uz.anncorp.smeta.core.data.NotifKind.APPROVAL_WAITING -> "Tasdiqlash kutilmoqda"
    uz.anncorp.smeta.core.data.NotifKind.APPROVED -> "Tasdiqlandi"
    uz.anncorp.smeta.core.data.NotifKind.REJECTED -> "Rad etildi"
    uz.anncorp.smeta.core.data.NotifKind.RETURNED -> "Qaytarildi"
    uz.anncorp.smeta.core.data.NotifKind.LETTER -> "Yangi xat"
    uz.anncorp.smeta.core.data.NotifKind.DEADLINE_NEAR -> "Muddat yaqin"
    uz.anncorp.smeta.core.data.NotifKind.DEADLINE_PASSED -> "Muddat o'tdi"
    uz.anncorp.smeta.core.data.NotifKind.DRAWING -> "Chizma"
    uz.anncorp.smeta.core.data.NotifKind.DRAWING_DECISION -> "Chizma qarori"
    uz.anncorp.smeta.core.data.NotifKind.OTHER -> "Xabar"
}

// ============================ Sozlamalar / profil ============================

/**
 * The parts of «Men» (registry `sozlama.bolimlar`, layer `men`) this app draws itself (shared `QobiqPlatforma.WINDOWS.menNativ`): the former single «Sozlamalar» page,
 * split along the site's parts. Nothing new is stored: profile, theme / language files and the device sessions are the same as before.
 */
@Composable
fun MenNativ(kod: String, c: Ctx, joylar: List<Workplace>, onOqildi: () -> Unit = {}, onJoy: (Workplace) -> Unit) {
    when (kod) {
        "seans" -> Page(st("Seanslar va qurilmalar")) { DeviceSessionsPanel(c.sv.api, c.me.offline); IlovaPanel(c) }
        "bildirish" -> NotifScreen(c, onOqildi)
        "korinish" -> Page(st("Ko‘rinish va modullarim")) { KorinishPanel() }
        "kompaniyalarim" -> KompaniyalarimPanel(joylar, c.place, onJoy)
        else -> ProfilPanel(c)
    }
}

/** Til + Mavzu: the same two files as before (theme.txt, lang.txt); light = the site's `ganch`, dark = `tun`. */
@Composable
private fun KorinishPanel() {
    QPanel {
        Text(I18n.s("qa2_theme", "Mavzu"), fontWeight = FontWeight.SemiBold)
        QFilterBar(listOf(false, true), DesktopPrefs.dark, { if (it) I18n.s("qa2_theme_dark", "Qorong'i") else I18n.s("qa2_theme_light", "Yorug'") }, { DesktopPrefs.chooseDark(it) })
        Text(T("Til"), fontWeight = FontWeight.SemiBold)
        QFilterBar(I18n.languages, DesktopPrefs.lang, { I18n.names[it] ?: it }, { DesktopPrefs.chooseLang(it) })
    }
    QPanel {
        Text("Tezkor tugmalar", fontWeight = FontWeight.SemiBold)
        Text("Ctrl+K: qidiruv   |   F5: yangilash   |   Ctrl+E: QURAI AI   |   Esc: yopish")
    }
}

@Composable
private fun IlovaPanel(c: Ctx) {
    var msg by remember { mutableStateOf<String?>(null) }
    QPanel {
        Text("Ilova", fontWeight = FontWeight.SemiBold)
        Text("QURAI Windows v${BuildInfo.VERSION}")
        Text("Server: ${BuildInfo.API_BASE}")
        Text("Ma'lumotlar: ${AppPaths.root.absolutePath}")
        QHint("Oflayn nusxa shifrlangan (Windows DPAPI), 72 soat saqlanadi.")
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QSecondaryButton(onClick = { c.sv.cache.wipe(); c.sv.cache.scope(c.me.id); msg = "Oflayn nusxa tozalandi" }) { Text("Oflayn nusxani tozalash") }
            QSecondaryButton(onClick = { openFile(AppPaths.logs) }) { Text("Jurnal papkasi") }
            QSecondaryButton(onClick = { openFile(downloadsDir()) }) { Text("Yuklangan hujjatlar") }
        }
        msg?.let { Text(it) }
    }
}

@Composable
private fun ProfilPanel(c: Ctx) {
    val prof = load(c.me.id, c.tick) { c.repo.profile() }
    var name by remember { mutableStateOf<String?>(null) }
    var phone by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    var msg by remember { mutableStateOf<String?>(null) }
    Page(st("Profil")) {
        if (prof == null) { QLoading(); return@Page }
        prof.Banner()
        val p = prof.valueOrNull()
        val mumkin = (name != null || phone != null) && !c.me.offline
        fun saqla() {
            scope.launch {
                val r = c.sv.api.bff("/api/profil", "POST", profileUpdateBody(name?.takeIf { it.isNotBlank() }, phone?.takeIf { it.isNotBlank() }, null))
                msg = if (r.ok) "Saqlandi" else if (r.networkError) Tx.offlineWrite else ziddiyatMatni(r) ?: "Xato: ${r.code ?: r.status}"
            }
        }
        Column(Modifier.ctrlS(mumkin) { saqla() }) { QPanel {
            Text("Profil", fontWeight = FontWeight.SemiBold)
            Text("Email / login: ${p?.email ?: c.me.email}")
            Text("Rol: ${c.me.role}   |   Kompaniya: ${c.place.nom} (${c.place.rol})")
            QInput(name ?: p?.ism.orEmpty(), { name = it }, label = "Ism", singleLine = true, modifier = Modifier.width(360.dp))
            QInput(phone ?: p?.telefon.orEmpty(), { phone = it }, label = "Telefon", singleLine = true, modifier = Modifier.width(360.dp))
            QPrimaryButton(onClick = { saqla() }, enabled = mumkin) { Text("Saqlash") }
            msg?.let { Text(it) }
        } }
    }
}
