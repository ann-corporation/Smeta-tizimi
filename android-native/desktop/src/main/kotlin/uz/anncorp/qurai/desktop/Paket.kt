package uz.anncorp.qurai.desktop

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.feature.hujjat.PAKET_HOLATLAR
import uz.anncorp.smeta.feature.hujjat.PAKET_TURLAR
import uz.anncorp.smeta.feature.hujjat.PaketBuild
import uz.anncorp.smeta.feature.hujjat.PaketEstimate
import uz.anncorp.smeta.feature.hujjat.PaketFilter
import uz.anncorp.smeta.feature.hujjat.PaketFormat
import uz.anncorp.smeta.feature.hujjat.PaketPage
import uz.anncorp.smeta.feature.hujjat.PaketRepository
import uz.anncorp.smeta.feature.hujjat.PaketRow
import uz.anncorp.smeta.feature.hujjat.paketTurLabel

/*
 * «Hujjatlar paketi» on Windows (before: only on the site / Android): the site's HujjatPaket.tsx flow over the SHARED [PaketRepository] —
 * server filter + paging (GET /api/hujjat-maydoni?amal=paket_royxat), pick, server estimate (POST /api/hujjat-paket baho, nothing charged),
 * «Yuklab olish»: the SERVER builds the ZIP / Excel (tokens charged there once), the app saves it to Documents\QURAI and opens it.
 * No document is built and no sum or price is computed here; the token figure is the server's.
 */

object PaketMatn {
    fun holat(h: String?): String = when (h) { "tasdiqlangan" -> st("Tasdiqlangan"); "qoralama" -> st("Qoralama"); null -> T_DASH; else -> h }
    fun qator(r: PaketRow): String = listOf(r.objectName ?: T_DASH, r.title, r.month ?: T_DASH).joinToString(" · ")
    /** Server estimate line: unknown price = «hisoblanmoqda» (never a guessed 0); 0 = free (all on the Disk). */
    fun baho(e: PaketEstimate?): String {
        val t = e?.token
        return when {
            e == null || t == null -> st("Narx hisoblanmoqda…")
            t == 0.0 -> st("Bepul: hammasi Diskda bor")
            else -> st("Taxminan {n} token ({k} ta hujjat yasaladi)", "n" to (if (t % 1.0 == 0.0) t.toLong().toString() else t.toString()), "k" to e.payable)
        }
    }
}

internal fun paketBandlari(tanlangan: Boolean, mumkin: Boolean, onAlmash: () -> Unit, faqat: () -> Unit, hammasi: () -> Unit, hech: () -> Unit, nusxa: () -> Unit): List<uz.anncorp.qurai.ui.menyu.QBand> = listOf(
    uz.anncorp.qurai.ui.menyu.QBand(wt(if (tanlangan) "Tanlovdan olib tashlash" else "Tanlash"), yoqilgan = mumkin, ishlat = onAlmash),
    uz.anncorp.qurai.ui.menyu.QBand(wt("Faqat shuni tanlash"), yoqilgan = mumkin, ishlat = faqat),
    uz.anncorp.qurai.ui.menyu.QBand(wt("Hammasini tanlash"), ishlat = hammasi),
    uz.anncorp.qurai.ui.menyu.QBand(wt("Tanlovni bekor qilish"), ishlat = hech),
    uz.anncorp.qurai.ui.menyu.QBand(wt("Nusxalash"), ishlat = nusxa),
)

@Composable
fun PaketEkran(c: Ctx, onOrqaga: () -> Unit) {
    val repo = remember(c.sv) { PaketRepository(c.sv.api) }
    val scope = rememberCoroutineScope()
    val cid = c.place.companyId
    var f by remember(cid) { mutableStateOf(PaketFilter()) }
    var page by remember(cid) { mutableStateOf<PaketPage?>(null) }
    var rows by remember(cid) { mutableStateOf<List<PaketRow>>(emptyList()) }
    var xato by remember(cid) { mutableStateOf(false) }
    var yuk by remember(cid) { mutableStateOf(true) }
    var tanlangan by remember(cid) { mutableStateOf<Set<String>>(emptySet()) }
    var format by remember { mutableStateOf(PaketFormat.ZIP) }
    var baho by remember { mutableStateOf<PaketEstimate?>(null) }
    var band by remember { mutableStateOf(false) }
    var xabar by remember { mutableStateOf<Pair<String, QTone>?>(null) }
    var oyDan by remember { mutableStateOf("") }
    var oyGacha by remember { mutableStateOf("") }
    var qayta by remember { mutableIntStateOf(0) }

    LaunchedEffect(cid, f, c.tick, qayta) {
        yuk = true; xato = false
        val p = repo.page(cid, f, 0, variants = page == null)
        yuk = false
        if (p == null) { xato = true; return@LaunchedEffect }
        page = p; rows = p.rows; tanlangan = tanlangan.filter { it in p.allKeys }.toSet()
    }
    LaunchedEffect(tanlangan, f) { baho = null; if (tanlangan.isNotEmpty()) baho = repo.estimate(cid, f, tanlangan.toList()) }

    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(st("Orqaga"), onOrqaga, kind = QButtonKind.Ghost, icon = QIcons.ArrowLeft)
            Text(st("Hujjatlar paketi"), style = Q.type.titleMedium, color = Q.colors.text, modifier = Modifier.weight(1f))
            QButton("", { qayta++ }, kind = QButtonKind.Ghost, icon = QIcons.RefreshCw)
        }
        Text(st("Kerakli hujjatlarni tanlang: bitta ZIP yoki bitta Excel bo‘lib yuklanadi. Diskda bori bepul olinadi."), style = Q.type.bodySmall, color = Q.colors.textDim)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(st("Tur") + ":", style = Q.type.labelLarge, color = Q.colors.text)
            PAKET_TURLAR.forEach { t -> QButton(paketTurLabel(t), { f = f.copy(turlar = if (t in f.turlar) f.turlar - t else f.turlar + t) }, kind = if (t in f.turlar) QButtonKind.Primary else QButtonKind.Secondary) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(st("Holat") + ":", style = Q.type.labelLarge, color = Q.colors.text)
            PAKET_HOLATLAR.forEach { h -> QButton(PaketMatn.holat(h), { f = f.copy(holatlar = if (h in f.holatlar) f.holatlar - h else f.holatlar + h) }, kind = if (h in f.holatlar) QButtonKind.Primary else QButtonKind.Secondary) }
            QInput(oyDan, { oyDan = it.take(7); f = f.withMonths(oyDan, oyGacha) }, Modifier.width(120.dp), placeholder = st("Oydan") + " YYYY-MM", isError = oyDan.isNotBlank() && f.oyDan.isBlank())
            QInput(oyGacha, { oyGacha = it.take(7); f = f.withMonths(oyDan, oyGacha) }, Modifier.width(120.dp), placeholder = st("Oygacha") + " YYYY-MM", isError = oyGacha.isNotBlank() && f.oyGacha.isBlank())
            if (!f.isEmpty) QButton(st("Tozalash"), { f = PaketFilter(); oyDan = ""; oyGacha = "" }, kind = QButtonKind.Ghost)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (yuk) st("Yuklanmoqda…") else st("Topildi: {n}", "n" to (page?.total ?: 0)), style = Q.type.bodySmall, color = Q.colors.textDim)
            QButton(st("Hammasini tanlash"), { tanlangan = page?.allKeys.orEmpty().toSet() }, kind = QButtonKind.Ghost, enabled = page?.allKeys?.isNotEmpty() == true)
            QButton(st("Tanlovni bekor qilish"), { tanlangan = emptySet() }, kind = QButtonKind.Ghost, enabled = tanlangan.isNotEmpty())
        }
        QDivider()
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                yuk && rows.isEmpty() -> QLoading()
                xato -> QError(st("Ro‘yxatni yuklab bo‘lmadi. Aloqani tekshiring."), onRetry = { qayta++ })
                rows.isEmpty() -> QNote(st("Filtrga mos hujjat yo‘q."))
                else -> LazyColumn(Modifier.fillMaxSize()) {
                    items(rows, key = { it.key }) { r ->
                        val almash = { if (r.selectable) tanlangan = if (r.key in tanlangan) tanlangan - r.key else tanlangan + r.key }
                        val nusxa = uz.anncorp.qurai.ui.menyu.qNusxalovchi()
                        QatorMenyu({
                            paketBandlari(r.key in tanlangan, r.selectable, almash, { tanlangan = setOf(r.key) }, { tanlangan = page?.allKeys.orEmpty().toSet() }, { tanlangan = emptySet() }) { nusxa(PaketMatn.qator(r)) }
                        }, onEnter = almash) {
                        Row(
                            Modifier.fillMaxWidth().clickable(enabled = r.selectable) { almash() }.padding(vertical = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Checkbox(r.key in tanlangan, { tanlangan = if (r.key in tanlangan) tanlangan - r.key else tanlangan + r.key }, enabled = r.selectable)
                            Column(Modifier.weight(1f)) {
                                Text(PaketMatn.qator(r), style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    PaketMatn.holat(r.status) + (if (r.duplicate) " · " + st("takror") else "") + (if (r.approximate) " · " + st("taxminiy") else "") +
                                        " · " + (if (r.onDisk) st("Diskda bor") else st("Diskda yo‘q")),
                                    style = Q.type.labelMedium, color = Q.colors.textDim,
                                )
                            }
                        }
                        }
                    }
                    val p = page
                    if (p != null && rows.size < p.total) item {
                        QButton(st("Yana yuklash"), { scope.launch { repo.page(cid, f, rows.size)?.let { n -> rows = rows + n.rows.filter { x -> rows.none { it.key == x.key } } } } }, kind = QButtonKind.Secondary)
                    }
                }
            }
        }
        QDivider()
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            QButton("ZIP", { format = PaketFormat.ZIP }, kind = if (format == PaketFormat.ZIP) QButtonKind.Primary else QButtonKind.Secondary)
            QButton("Excel", { format = PaketFormat.EXCEL }, kind = if (format == PaketFormat.EXCEL) QButtonKind.Primary else QButtonKind.Secondary)
            if (tanlangan.isNotEmpty()) Text(PaketMatn.baho(baho), style = Q.type.bodySmall, color = Q.colors.textDim, modifier = Modifier.weight(1f)) else Box(Modifier.weight(1f))
            QButton(
                st("Yuklab olish") + " (${tanlangan.size})",
                {
                    band = true; xabar = null
                    scope.launch {
                        val r = repo.build(cid, f, tanlangan.toList(), format, "HUJJATLAR PAKETI")
                        band = false
                        xabar = when (r) {
                            is PaketBuild.Ready -> withContext(Dispatchers.IO) { runCatching { saveAndOpen(r.name, r.bytes) } }.fold(
                                { (st("Saqlandi") + ": " + it.absolutePath + if (r.errors.isEmpty()) "" else " · " + st("{n} ta hujjat yasalmadi", "n" to r.errors.size)) to QTone.Ok },
                                { st("Faylni saqlab bo‘lmadi") to QTone.Danger },
                            )
                            is PaketBuild.Failed -> (genOutcomeText(r.result) ?: st("Paketni yig‘ib bo‘lmadi")) to QTone.Danger
                        }
                        qayta++
                    }
                },
                kind = QButtonKind.Primary, icon = QIcons.Download, enabled = !band && tanlangan.isNotEmpty(), loading = band,
            )
        }
        xabar?.let { (m, t) -> QNote(m, tone = t) }
    }
}
