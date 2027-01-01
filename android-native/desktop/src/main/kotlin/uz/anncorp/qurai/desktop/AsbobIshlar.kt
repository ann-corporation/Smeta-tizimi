package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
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
import uz.anncorp.smeta.core.data.CAT_OTHER
import uz.anncorp.smeta.core.data.FeedCatalog
import uz.anncorp.smeta.core.data.FeedLoad
import uz.anncorp.smeta.core.data.FeedLoader
import uz.anncorp.smeta.core.data.FeedRow
import uz.anncorp.smeta.core.data.RESOURCE_KINDS
import uz.anncorp.smeta.core.data.ResursCategory
import uz.anncorp.smeta.core.data.buildResourceStatement
import uz.anncorp.smeta.core.data.filterResources
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.formatMoneyShort
import uz.anncorp.smeta.core.data.formatVolumeSigned
import uz.anncorp.smeta.core.data.openResources
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.parseSb
import uz.anncorp.smeta.core.data.resourceRequest
import uz.anncorp.smeta.feature.naryad.NaryadBrief
import uz.anncorp.smeta.feature.naryad.NaryadDetail
import uz.anncorp.smeta.feature.naryad.NaryadGroup
import uz.anncorp.smeta.feature.naryad.NaryadLine
import uz.anncorp.smeta.feature.naryad.canReportNaryad
import uz.anncorp.smeta.feature.naryad.filterNaryad
import uz.anncorp.smeta.feature.naryad.naryadCounts
import uz.anncorp.smeta.feature.naryad.naryadListBody
import uz.anncorp.smeta.feature.naryad.naryadOneBody
import uz.anncorp.smeta.feature.naryad.naryadSteps
import uz.anncorp.smeta.feature.naryad.othersUnreported
import uz.anncorp.smeta.feature.naryad.parseNaryadDetail
import uz.anncorp.smeta.feature.naryad.parseNaryadList
import uz.anncorp.smeta.feature.naryad.reportPayload
import uz.anncorp.smeta.feature.naryad.validateReport
import uz.anncorp.smeta.feature.ombor.parseQuantity
import uz.anncorp.smeta.feature.zayavka.PRIORITIES
import uz.anncorp.smeta.feature.zayavka.StatusGroup
import uz.anncorp.smeta.feature.zayavka.StepState
import uz.anncorp.smeta.feature.zayavka.ZayavkaRow
import uz.anncorp.smeta.feature.zayavka.canRequestMaterial
import uz.anncorp.smeta.feature.zayavka.composeNote
import uz.anncorp.smeta.feature.zayavka.deliveredFraction
import uz.anncorp.smeta.feature.zayavka.filterRequests
import uz.anncorp.smeta.feature.zayavka.groupCounts
import uz.anncorp.smeta.feature.zayavka.isOverdue
import uz.anncorp.smeta.feature.zayavka.parseRequests
import uz.anncorp.smeta.feature.zayavka.requestPayload
import uz.anncorp.smeta.feature.zayavka.requestsReadBody
import uz.anncorp.smeta.feature.zayavka.timeline
import uz.anncorp.smeta.feature.zayavka.validateRequest
import java.time.LocalDate
import java.util.UUID

/*
 * Work tools that had no Windows screen (they opened the website): Ta'minot (material requests), Zamena (resource statement), AOSR (register) and Naryad.
 * Every contract, parser and filter is the SAME code as Android (:shared); the server answer is shown as it is (unknown = dash, never 0; no money or
 * volume is recomputed here). Writes (a new request, a worker's "Bajardim") go online through the same endpoints as Android/web with the
 * operation id as the replay guard; offline the write is refused with a clear message (never lost silently).
 */

internal fun objNom(c: Ctx, id: Long): String = c.objects.firstOrNull { it.id == id }?.nom ?: if (id > 0) "#$id" else Tx.dash

// ====================================== Ta'minot (Material so'rovlari) ======================================

private fun statusLabel(code: String): String = when (code) {
    "draft" -> T("Qoralama"); "submitted" -> T("Yuborilgan"); "approved" -> T("Tasdiqlangan"); "procurement" -> T("Xaridda")
    "ordered" -> T("Buyurtma berilgan"); "partially_delivered" -> T("Qisman yetkazilgan"); "delivered" -> T("Yetkazilgan")
    "closed" -> T("Yopilgan"); "cancelled" -> T("Bekor qilingan"); else -> code
}

private fun groupLabel(g: StatusGroup): String = when (g) {
    StatusGroup.ALL -> T("Hammasi"); StatusGroup.OPEN -> T("Ochiq"); StatusGroup.DELIVERING -> T("Yetkazilmoqda")
    StatusGroup.DONE -> T("Yakunlangan"); StatusGroup.CANCELLED -> T("Bekor qilingan")
}

private fun priorityLabel(p: String?): String = when (p) { "past" -> T("Past"); "orta" -> T("O'rta"); "yuqori" -> T("Yuqori"); else -> Tx.dash }

@Composable
fun TaminotScreen(c: Ctx) {
    var bump by remember { mutableStateOf(0) }
    val read = load(c.place.companyId, c.tick to bump) {
        c.sv.read("zayavka:${c.place.companyId}", { c.sv.api.bff("/api/sb", "POST", requestsReadBody(c.place.companyId)) }) { b -> parseSb(b)?.let { parseRequests(it.rows) } }
    }
    var group by remember { mutableStateOf(StatusGroup.ALL) }
    var query by remember { mutableStateOf("") }
    var pickId by remember { mutableStateOf<Long?>(null) }
    var createOpen by remember { mutableStateOf(false) }
    Page(T("Ta'minot buyurtmalari"), T("Material so'rovlari: holati, yetkazilgani va muddati")) {
        if (read == null) { QLoading(); return@Page }
        read.Banner()
        val all = read.valueOrNull() ?: return@Page
        val counts = groupCounts(all)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatusGroup.values().forEach { g ->
                QButton("${groupLabel(g)} (${counts[g] ?: 0})", { group = g }, kind = if (group == g) QButtonKind.Primary else QButtonKind.Secondary)
            }
            Box(Modifier.weight(1f))
            if (canRequestMaterial(c.me.role)) QButton(T("Yangi so'rov"), { createOpen = true }, kind = QButtonKind.Primary)
        }
        QSearchField(query, { query = it }, Modifier.fillMaxWidth(), T("Material yoki izoh bo'yicha qidirish"))
        val shown = filterRequests(all, group, null, query)
        val picked = shown.firstOrNull { it.id == pickId }
        val today = LocalDate.now()
        Box(Modifier.fillMaxWidth().height(if (picked == null) 400.dp else 220.dp)) {
            GridTable(
                shown, listOf(
                    QCol(T("Material"), 260.dp, sort = { it.item.lowercase() }) { it.item.ifBlank { Tx.dash } },
                    QCol(T("Obyekt"), 200.dp, sort = { objNom(c, it.obyektId).lowercase() }) { objNom(c, it.obyektId) },
                    QCol(T("Miqdor"), 110.dp, true, { it.qty }) { r -> r.qty?.let { qty(it) + (r.unit?.let { u -> " $u" } ?: "") } ?: Tx.dash },
                    QCol(T("Yetkazilgan"), 110.dp, true, { it.delivered }) { qty(it.delivered) },
                    QCol(T("Holat"), 150.dp, sort = { it.status }) { statusLabel(it.status) },
                    QCol(T("Kerak sanasi"), 110.dp, sort = { it.required }) { r -> (r.required?.let(::formatDate) ?: Tx.dash) + if (isOverdue(r, today)) " !" else "" },
                    QCol(T("Muhimlik"), 90.dp) { priorityLabel(it.priority) },
                ), key = { it.id }, onClick = { pickId = it.id }, selected = { it.id == pickId },
                empty = T("So'rov topilmadi"),
            )
        }
        if (picked != null) ZayavkaDetail(c, picked)
    }
    if (createOpen) ZayavkaCreate(c, { createOpen = false }) { createOpen = false; bump++ }
}

@Composable
private fun ZayavkaDetail(c: Ctx, r: ZayavkaRow) {
    Text(r.item, fontWeight = FontWeight.SemiBold)
    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        QKv(T("Obyekt"), objNom(c, r.obyektId)); QKv(T("Holat"), statusLabel(r.status))
        QKv(T("Miqdor"), qty(r.qty) + (r.unit?.let { " $it" } ?: "")); QKv(T("Yetkazilgan"), qty(r.delivered))
        QKv(T("Qoldiq"), qty(r.remaining))
        deliveredFraction(r)?.let { QKv(T("Bajarilishi"), "${Math.round(it * 100)}%") }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        timeline(r.status).forEach { s ->
            QChip(statusLabel(s.code), tone = when (s.state) { StepState.DONE -> QTone.Ok; StepState.CURRENT -> QTone.Accent; StepState.CANCELLED -> QTone.Danger; StepState.TODO -> QTone.Neutral })
        }
    }
    r.note?.takeIf { it.isNotBlank() }?.let { QHint(it) }
}

@Composable
private fun ZayavkaCreate(c: Ctx, onClose: () -> Unit, onDone: () -> Unit) {
    var obj by remember { mutableStateOf(c.obj ?: c.objects.firstOrNull()) }
    var item by remember { mutableStateOf("") }
    var qtyText by remember { mutableStateOf("") }
    var unit by remember { mutableStateOf("") }
    var date by remember { mutableStateOf("") }
    var priority by remember { mutableStateOf(PRIORITIES[1]) }
    var bl by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    /** Taken by the offline queue: nothing more to send from this dialog. */
    var navbatda by remember { mutableStateOf(false) }
    val amal = remember { BirAmal() }
    val scope = rememberCoroutineScope()
    fun send() {
        val bad = validateRequest(obj?.id, item, qtyText, date)
        if (bad != null) { err = when (bad) { "obyekt" -> T("Obyektni tanlang"); "nom" -> T("Material nomini kiriting"); "miqdor" -> T("Miqdor noto'g'ri"); else -> T("Sana noto'g'ri (yyyy-mm-dd)") }; return }
        val q = parseQuantity(qtyText) ?: return
        val o = obj ?: return
        if (busy) return
        busy = true; err = null
        val body = requestPayload(c.place.companyId, o.id, item, q, unit, date, priority, composeNote(bl, note), amal.id("${o.id}|$item|$q|$unit|$date|$priority|$bl|$note"))
        scope.launch {
            val r = c.sv.sbYoz(body, o.id, o.nom, 1).javob
            busy = false
            when {
                r == null -> navbatda = true
                r.ok -> onDone()
                r.networkError -> err = Tx.offlineWrite
                r.status == 403 -> err = Tx.forbidden
                else -> err = ziddiyatMatni(r) ?: "Xato: ${r.code ?: r.status}"
            }
        }
    }
    QDialog(T("Yangi material so'rovi"), onClose, confirm = T("Yuborish"), onConfirm = { send() }, confirmEnabled = !busy && !navbatda, dismissText = if (navbatda) NavbatTx.close else T("Bekor qilish")) {
        QSelect(obj, c.objects, { it.nom }, { obj = it }, placeholder = T("Obyekt tanlang"), title = T("Obyekt"), fill = true)
        QInput(item, { item = it }, Modifier.fillMaxWidth(), label = T("Material"))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(qtyText, { qtyText = it }, Modifier.width(140.dp), label = T("Miqdor"))
            QInput(unit, { unit = it }, Modifier.width(100.dp), label = T("Birlik"))
            QInput(date, { date = it }, Modifier.width(150.dp), label = T("Kerak sanasi"), placeholder = "yyyy-mm-dd")
        }
        QSelect(priority, PRIORITIES, { priorityLabel(it) }, { priority = it }, title = T("Muhimlik"), fill = true)
        QInput(bl, { bl = it }, Modifier.fillMaxWidth(), label = T("Smeta qatori (ixtiyoriy)"))
        QInput(note, { note = it }, Modifier.fillMaxWidth(), label = T("Izoh"))
        err?.let { QNote(it, tone = QTone.Danger) }
        if (navbatda) QNote(NavbatTx.saved, tone = QTone.Warn)
    }
}

// ====================================== Zamena (resurs vedomosti) ======================================

private data class ResursRow(val cat: String, val code: String?, val name: String, val unit: String?, val estQty: Double, val estSum: Double, val f2Qty: Double, val leftQty: Double, val leftSum: Double, val unpriced: Int)

private fun catTitle(cat: String): String = if (cat == CAT_OTHER) T("Boshqa") else cat

@Composable
fun ZamenaScreen(c: Ctx) {
    val o = c.obj
    if (o == null) { QHint(T("Yuqoridan obyektni tanlang")); return }
    val read = load(o.id, c.tick) {
        c.sv.read("resurs:${o.id}", {
            // One request per resource kind; the first failure is the answer (a partial statement is never shown as complete).
            var last: uz.anncorp.smeta.core.data.ApiResult? = null
            val rows = ArrayList<kotlinx.serialization.json.JsonObject>()
            for (kind in RESOURCE_KINDS) {
                val r = c.sv.api.bff("/api/sb", "POST", resourceRequest(o.id, kind)); last = r
                if (!r.ok) return@read r
                val p = parseSb(r.body) ?: return@read r.copy(status = 502)
                if (!p.complete) return@read r.copy(status = 502, code = "INCOMPLETE")
                rows += p.rows
            }
            val merged = kotlinx.serialization.json.buildJsonObject {
                put("ok", kotlinx.serialization.json.JsonPrimitive(true)); put("qatorlar", kotlinx.serialization.json.JsonArray(rows)); put("toliq", kotlinx.serialization.json.JsonPrimitive(true))
            }
            last!!.copy(body = merged)
        }) { b -> parseSb(b)?.let { buildResourceStatement(it.rows) } }
    }
    var openOnly by remember(o.id) { mutableStateOf(true) }
    var query by remember(o.id) { mutableStateOf("") }
    Page(T("Zamena va resurslar") + ": " + o.nom, T("Smeta resurslari: smeta bo'yicha, F-2 bo'yicha va qolgan miqdor (server hisobi)")) {
        if (read == null) { QLoading(); return@Page }
        read.Banner()
        val cats: List<ResursCategory> = read.valueOrNull() ?: return@Page
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(T("Qolgani bor"), { openOnly = true }, kind = if (openOnly) QButtonKind.Primary else QButtonKind.Secondary)
            QButton(T("Hammasi"), { openOnly = false }, kind = if (!openOnly) QButtonKind.Primary else QButtonKind.Secondary)
        }
        QSearchField(query, { query = it }, Modifier.fillMaxWidth(), T("Resurs nomi yoki kodi"))
        val shown = filterResources(if (openOnly) openResources(cats) else cats, query)
        Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            QKv(T("Resurslar"), shown.sumOf { it.lines.size }.toString())
            QKv(T("Smeta summasi (QQS siz)"), formatMoneyShort(shown.sumOf { it.estSum }))
            QKv(T("F-2 summasi"), formatMoneyShort(shown.sumOf { it.f2Sum }))
            QKv(T("Qolgan summa"), formatMoneyShort(shown.sumOf { it.leftSum }))
        }
        QHint(T("Summalar ustamasiz va QQS siz, saytdagi resurs vedomosti bilan bir xil. Narxi yo'q resurslar ogohlantiriladi."))
        val flat = shown.flatMap { cat -> cat.lines.map { ResursRow(cat.cat, it.code, it.name, it.unit, it.estQty, it.estSum, it.f2Qty, it.leftQty, it.leftSum, it.unpricedRows) } }
        Box(Modifier.fillMaxWidth().height(420.dp)) {
            GridTable(
                flat, listOf(
                    QCol(T("Turkum"), 110.dp, sort = { it.cat }) { catTitle(it.cat) },
                    QCol(T("Kod"), 110.dp) { it.code ?: Tx.dash },
                    QCol(T("Resurs"), 320.dp, sort = { it.name.lowercase() }) { it.name },
                    QCol(T("Birlik"), 70.dp) { it.unit ?: Tx.dash },
                    QCol(T("Smeta miqdori"), 120.dp, true, { it.estQty }) { formatVolumeSigned(it.estQty) },
                    QCol(T("F-2 miqdori"), 120.dp, true, { it.f2Qty }) { formatVolumeSigned(it.f2Qty) },
                    QCol(T("Qoldiq"), 120.dp, true, { it.leftQty }) { formatVolumeSigned(it.leftQty) },
                    QCol(T("Smeta summasi"), 140.dp, true, { it.estSum }) { formatMoneyShort(it.estSum) },
                    QCol(T("Qolgan summa"), 140.dp, true, { it.leftSum }) { formatMoneyShort(it.leftSum) },
                    QCol(T("Narxsiz"), 80.dp, true, { it.unpriced }) { if (it.unpriced > 0) it.unpriced.toString() else "" },
                ), empty = T("Resurs topilmadi"),
            )
        }
    }
}

// ====================================== AOSR ======================================

/**
 * AOSR on Windows = the SAME screen as Android (ui-common `AosrBolimi`): register, create / edit, commission, signature status, files, send to the customer.
 * Files: the native Windows FileDialog; upload: the app's /api/mobil/yukla flow (EvidenceUploader). The act's PDF / Excel blank is built by the site.
 */
@Composable
fun AosrScreen(c: Ctx) {
    val lang = I18n.lang
    val webScope = rememberCoroutineScope()
    if (c.sv.demo) { QHint(T("Demo rejimida AOSR yozuvlari yo'q")); return }
    var eski by remember(c.place.companyId) { mutableStateOf<Long?>(null) }
    val ctx = remember(c.sv, c.place.companyId, c.objects, c.obj, c.me.role, lang) {
        val tr = keshliTransport(c.sv, c.place.companyId) { eski = it }
        val up = uz.anncorp.smeta.core.data.EvidenceUploader(c.sv.api)
        uz.anncorp.qurai.ui.aosr.AosrContext(
            api = uz.anncorp.qurai.ui.aosr.AosrApi(tr, c.place.companyId) { UUID.randomUUID().toString() },
            obyektlar = c.objects.map { uz.anncorp.qurai.ui.aosr.AosrObyekt(it.id, it.nom) }, obyektBoshlang = c.obj?.id, role = c.me.role,
            t = { uz.anncorp.smeta.core.i18n.SiteI18n.t(it, lang) }, nowMillis = { System.currentTimeMillis() },
            uploader = uz.anncorp.qurai.ui.aosr.AosrUploader { obyektId, turi, name, bytes ->
                when (val r = up.uploadTyped(c.place.companyId, obyektId, turi, name, bytes)) {
                    is uz.anncorp.smeta.core.data.UploadResult.Done -> uz.anncorp.qurai.ui.kompaniya.KOut.Ok(r.documentId)
                    is uz.anncorp.smeta.core.data.UploadResult.Error -> uz.anncorp.qurai.ui.kompaniya.KOut.Fail(uz.anncorp.qurai.ui.kompaniya.KFail.OTHER, null, r.message)
                }
            },
            openWeb = { path -> webScope.launch { openWebSigned(c.sv, path, path) } },
            pickFile = {
                kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    pickFile(T("Fayl tanlang"))?.let { f -> runCatching { uz.anncorp.qurai.ui.aosr.AosrFayl(f.name, f.readBytes()) }.getOrNull() }
                }
            },
            kompaniyaNom = c.place.nom, pdf = AosrPdfWindows,
            saveFile = { name, _, bytes -> kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { runCatching { saveAndOpen(name, bytes) }.isSuccess } },
        )
    }
    Page(T("AOSR"), T("Yashirin ishlar dalolatnomalari: yaratish, komissiya, imzo holati, fayl biriktirish")) {
        uz.anncorp.qurai.ui.kompaniya.KEskiQator(eski, { st(it) })
        androidx.compose.foundation.layout.Column(Modifier.fillMaxWidth().verticalScroll(androidx.compose.foundation.rememberScrollState())) { uz.anncorp.qurai.ui.aosr.AosrBolimi(ctx) }
    }
}
// ====================================== Naryad ======================================

private fun naryadHolat(h: String): String = when (h) {
    "berildi" -> T("Berildi"); "bajarildi" -> T("Bajarildi"); "qabul" -> T("Qabul qilindi"); "hisoblandi" -> T("Hisoblandi"); "bekor" -> T("Bekor qilingan"); else -> h
}

private fun naryadGroupLabel(g: NaryadGroup): String = when (g) {
    NaryadGroup.ALL -> T("Hammasi"); NaryadGroup.WAITING -> T("Qabul kutmoqda"); NaryadGroup.OPEN -> T("Ochiq");NaryadGroup.ACCEPTED -> T("Qabul qilingan")
    NaryadGroup.PAID -> T("Hisoblangan"); NaryadGroup.CANCELLED -> T("Bekor qilingan")
}

@Composable
fun NaryadScreen(c: Ctx) {
    var bump by remember { mutableStateOf(0) }
    val read = load(c.place.companyId, c.tick to bump) {
        c.sv.read("naryad:${c.place.companyId}", { c.sv.api.bff("/api/sb", "POST", naryadListBody(c.place.companyId)) }, ::parseNaryadList)
    }
    var group by remember { mutableStateOf(NaryadGroup.OPEN) }
    var query by remember { mutableStateOf("") }
    var pickId by remember { mutableStateOf<Long?>(null) }
    Page(T("Naryad"), T("Brigada naryadlari: holati, ustasi va reja summasi (server hisobi)")) {
        if (read == null) { QLoading(); return@Page }
        read.Banner()
        val all = read.valueOrNull() ?: return@Page
        val counts = naryadCounts(all)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            NaryadGroup.values().forEach { g ->
                QButton("${naryadGroupLabel(g)} (${counts[g] ?: 0})", { group = g }, kind = if (group == g) QButtonKind.Primary else QButtonKind.Secondary)
            }
        }
        QSearchField(query, { query = it }, Modifier.fillMaxWidth(), T("Raqam, usta yoki brigada"))
        val shown = filterNaryad(all, group, null, query)
        val picked = shown.firstOrNull { it.id == pickId }
        Box(Modifier.fillMaxWidth().height(if (picked == null) 420.dp else 220.dp)) {
            GridTable(
                shown, listOf(
                    QCol(T("Raqam"), 120.dp, sort = { it.raqam }) { it.raqam.ifBlank { "#${it.id}" } },
                    QCol(T("Obyekt"), 200.dp, sort = { objNom(c, it.obyektId).lowercase() }) { objNom(c, it.obyektId) },
                    QCol(T("Usta"), 180.dp, sort = { it.ustaNom.lowercase() }) { it.ustaNom.ifBlank { Tx.dash } },
                    QCol(T("Brigada"), 140.dp) { it.brigada ?: Tx.dash },
                    QCol(T("Holat"), 130.dp, sort = { it.holat }) { naryadHolat(it.holat) },
                    QCol(T("Qatorlar"), 80.dp, true, { it.qatorSoni }) { it.qatorSoni.toString() },
                    QCol(T("Reja summasi"), 140.dp, true, { it.rejaSumma }) { money(it.rejaSumma) },
                    QCol(T("Davr"), 190.dp) { r -> listOfNotNull(r.davrDan, r.davrGacha).joinToString(" – ") { formatDate(it) }.ifBlank { Tx.dash } },
                ), key = { it.id }, onClick = { pickId = it.id }, selected = { it.id == pickId },
                empty = T("Naryad topilmadi"),
            )
        }
        if (picked != null) NaryadDetailView(c, picked) { bump++ }
    }
}

@Composable
private fun NaryadDetailView(c: Ctx, b: NaryadBrief, onChanged: () -> Unit) {
    var bump by remember(b.id) { mutableStateOf(0) }
    val read = load(b.id, bump + c.tick * 1000) {
        c.sv.read("naryad:${c.place.companyId}:${b.id}", { c.sv.api.bff("/api/sb", "POST", naryadOneBody(c.place.companyId, b.id)) }, ::parseNaryadDetail)
    }
    var reporting by remember(b.id) { mutableStateOf<NaryadLine?>(null) }
    if (read == null) { QLoading(); return }
    read.Banner()
    val d: NaryadDetail = read.valueOrNull() ?: return
    Text("${T("Naryad")} ${d.raqam.ifBlank { "#" + d.id }} · ${d.ustaNom}", fontWeight = FontWeight.SemiBold)
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        naryadSteps(d.holat).forEach { (code, st) -> QChip(naryadHolat(code), tone = when { st > 0 -> QTone.Ok; st == 0 -> if (code == "bekor") QTone.Danger else QTone.Accent; else -> QTone.Neutral }) }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
        QKv(T("Obyekt"), d.obyektNom ?: objNom(c, d.obyektId)); QKv(T("Brigada"), d.brigada ?: Tx.dash); QKv(T("Xarajat summasi"), money(d.xarajatSumma))
    }
    d.izoh?.takeIf { it.isNotBlank() }?.let { QHint(it) }
    val canReport = d.canReport && canReportNaryad(c.me.role)
    Box(Modifier.fillMaxWidth().height(260.dp)) {
        GridTable(
            d.lines, listOf(
                QCol(T("Ish"), 380.dp, sort = { it.nom.lowercase() }) { it.nom },
                QCol(T("Birlik"), 80.dp) { it.birlik.ifBlank { Tx.dash } },
                QCol(T("Hajm"), 110.dp, true, { it.hajm }) { qty(it.hajm) },
                QCol(T("Bajarilgan"), 110.dp, true, { it.bajarilgan }) { qty(it.bajarilgan) },
                QCol(T("Qabul"), 110.dp, true, { it.qabul }) { qty(it.qabul) },
                QCol(T("Narx (QQS siz)"), 130.dp, true, { it.narxBirlik }) { money(it.narxBirlik) },
            ), key = { it.id }, onClick = { if (canReport) reporting = it },
            empty = T("Qator yo'q"),
        )
    }
    if (canReport) QHint(T("«Bajardim»: qatorni bosing va bajarilgan hajmni kiriting; prorab keyin qabul qiladi."))
    reporting?.let { line -> NaryadReport(c, d, line, { reporting = null }) { reporting = null; bump++; onChanged() } }
}

@Composable
private fun NaryadReport(c: Ctx, d: NaryadDetail, line: NaryadLine, onClose: () -> Unit, onDone: () -> Unit) {
    var hajm by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    /** Taken by the offline queue: nothing more to send from this dialog. */
    var navbatda by remember { mutableStateOf(false) }
    val amal = remember { BirAmal() }
    val scope = rememberCoroutineScope()
    val last = othersUnreported(d.lines, line.id) == 0
    fun send() {
        val q = parseQuantity(hajm)
        if (validateReport(q) != null) { err = T("Hajm noldan katta bo'lishi kerak"); return }
        if (busy) return
        busy = true; err = null
        val body = reportPayload(c.place.companyId, d.id, d.versiya, line, q!!, note, last, amal.id("${d.versiya}|$q|$note|$last"))
        scope.launch {
            val r = c.sv.sbYoz(body, d.obyektId, d.obyektNom ?: objNom(c, d.obyektId), 1).javob
            busy = false
            when {
                r == null -> navbatda = true
                r.ok -> onDone()
                r.networkError -> err = Tx.offlineWrite
                r.status == 409 -> err = T("Naryad boshqa joyda o'zgargan: yangilab qayta urinib ko'ring")
                r.status == 403 -> err = Tx.forbidden
                else -> err = ziddiyatMatni(r) ?: "Xato: ${r.code ?: r.status}"
            }
        }
    }
    QDialog(T("Bajardim") + ": " + line.nom, onClose, confirm = T("Yuborish"), onConfirm = { send() }, confirmEnabled = !busy && !navbatda, dismissText = if (navbatda) NavbatTx.close else T("Bekor qilish")) {
        QHint("${T("Reja")}: ${qty(line.hajm)} ${line.birlik} · ${T("Bajarilgan")}: ${qty(line.bajarilgan)} · ${T("Qolgan")}: ${qty(line.qolgan)}")
        QInput(hajm, { hajm = it }, Modifier.fillMaxWidth(), label = T("Bajarilgan hajm") + " (${line.birlik})")
        QInput(note, { note = it }, Modifier.fillMaxWidth(), label = T("Izoh"))
        if (last) QHint(T("Bu oxirgi qator: naryad prorabga qabulga yuboriladi."))
        err?.let { QNote(it, tone = QTone.Danger) }
        if (navbatda) QNote(NavbatTx.saved, tone = QTone.Warn)
    }
}
