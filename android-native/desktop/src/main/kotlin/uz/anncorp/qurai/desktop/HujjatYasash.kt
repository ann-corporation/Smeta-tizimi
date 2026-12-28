package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.smeta.core.data.DocGenRepository
import uz.anncorp.smeta.core.data.GenItem
import uz.anncorp.smeta.core.data.GenResult
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.genButtonLabel
import uz.anncorp.smeta.core.data.groupGenItems

/** User-facing text for every non-file outcome of the one document engine (never only a log line). Null = a file is ready. */
internal fun genOutcomeText(r: GenResult): String? = when (r) {
    is GenResult.Ready -> null
    GenResult.NoTokens -> "Token yetarli emas: «Tokenlar» bo'limida to'ldiring"
    GenResult.Offline -> "Internet yo'q: hujjatni server yasaydi, ulanish qaytgach qayta bosing"
    GenResult.Forbidden -> "Bu hujjatni yasashga ruxsatingiz yo'q"
    GenResult.DataIncomplete -> "Obyekt ma'lumoti to'liq emas (fakt / F-2 / narx tekshiring)"
    is GenResult.Failed -> "Server xatosi: ${r.code ?: "noma'lum"}"
}

/** The «Hujjatlar» module: generate any registered document, or the company Disk. */
@Composable
fun DocsHub(c: Ctx, disk: @Composable () -> Unit) {
    var tab by remember { mutableStateOf(0) }
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        // «Hujjatlar paketi» (catalogue tool `paket` lands in this hub on Windows): the native package screen ([PaketEkran]).
        QTabs(listOf(0, 1, 2, 3), tab, { when (it) { 0 -> "Hujjat yasash"; 1 -> "Disk"; 3 -> T("Skaner / QR"); else -> st("Hujjatlar paketi") } }, { tab = it })
        when (tab) { 0 -> HujjatYasashScreen(c); 1 -> disk(); 3 -> SkanerEkran(c); else -> PaketEkran(c) { tab = 0 } }
    }
}

/**
 * Universal document generator: EVERY type the server's document registry announces for this object (`POST /api/hujjat-yarat` royxat),
 * grouped by type, one click per format -> the server builds the file, it is saved and opened. A type added to the registry appears here
 * with no app change (no per-type screen). Price is on the button when the server announces it; «Ko'rish» is the free preview when offered.
 */
@Composable
fun HujjatYasashScreen(c: Ctx) {
    val o = c.obj
    if (o == null) { QHint("Yuqoridan obyektni tanlang: hujjatlar obyekt bo'yicha yasaladi"); return }
    val repo = remember(c.sv.api) { DocGenRepository(c.sv.api) }
    val list = load(o.id, c.tick) { repo.list(c.place.companyId, o.id)?.let { Loaded.Fresh(it) } ?: Loaded.Failed("ROYXAT") }
    val scope = rememberCoroutineScope()
    var busy by remember(o.id) { mutableStateOf<String?>(null) }
    var msg by remember(o.id) { mutableStateOf<String?>(null) }
    Page("Hujjat yasash: ${o.nom}", "Barcha hujjatlarni server yagona dvigatelda yasaydi; fayl Documents\\QURAI papkasiga saqlanadi va ochiladi") {
        if (list == null) { QLoading(); return@Page }
        val items = list.valueOrNull()
        if (items == null) { Text("Hujjatlar ro'yxatini yuklab bo'lmadi (internet yoki ruxsat)", color = MaterialTheme.colorScheme.error); return@Page }
        msg?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        QHint("Tokenlar faqat hujjat yasalganda yechiladi; qayta yuklash bepul. Narx noma'lum bo'lsa tugmada ko'rsatilmaydi.")
        if (items.isEmpty()) { QHint("Bu obyekt uchun hozircha tayyor hujjat yo'q (tasdiqlangan F-2 kerak)"); return@Page }
        fun run(key: String, call: suspend () -> GenResult) = scope.launch {
            busy = key; msg = null
            val r = call()
            if (r is GenResult.Ready) saveAndOpen(r.name, r.bytes) else msg = genOutcomeText(r)
            busy = null
        }
        LazyColumn(Modifier.weight(1f)) {
            groupGenItems(items).forEach { (label, group) ->
                item(key = "h:$label") { Text("$label (${group.size})", fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 10.dp, bottom = 4.dp)) }
                items(group, key = { it.key }) { g ->
                    DocRow(g, busy == g.key,
                        onPreview = { run(g.key) { repo.preview(c.place.companyId, o.id, g) } },
                        onGen = { fmt -> run(g.key) { repo.generate(c.place.companyId, o.id, g, fmt) } })
                }
            }
        }
    }
}

@Composable
internal fun DocRow(g: GenItem, busy: Boolean, onPreview: () -> Unit, onGen: (String) -> Unit) {
    val nusxa = uz.anncorp.qurai.ui.menyu.qNusxalovchi()
    QatorMenyu({ hujjatBandlari(g, busy, onPreview, onGen) { nusxa(g.title) } }, onEnter = { if (g.previewable && !busy) onPreview() }) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(g.title, Modifier.weight(1f), maxLines = 2)
        Text(g.state, Modifier.width(110.dp), style = MaterialTheme.typography.labelMedium)
        Text(g.amount?.let { money(it) } ?: "", Modifier.width(150.dp), textAlign = TextAlign.End)
        if (busy) QSpinner()
        if (g.previewable) QSecondaryButton(onClick = onPreview, enabled = !busy) { Text("Ko'rish (bepul)") }
        g.formats.forEach { f -> QSecondaryButton(onClick = { onGen(f) }, enabled = !busy) { Text(genButtonLabel(g, f)) } }
    }
    }
    HorizontalDivider(thickness = 0.5.dp)
}

internal fun hujjatBandlari(g: GenItem, busy: Boolean, onPreview: () -> Unit, onGen: (String) -> Unit, nusxa: () -> Unit): List<uz.anncorp.qurai.ui.menyu.QBand> = listOfNotNull(
    if (g.previewable) uz.anncorp.qurai.ui.menyu.QBand(wt("Ko‘rish (bepul)"), yoqilgan = !busy, ishlat = onPreview) else null,
) + g.formats.map { f -> uz.anncorp.qurai.ui.menyu.QBand(genButtonLabel(g, f), yoqilgan = !busy) { onGen(f) } } + uz.anncorp.qurai.ui.menyu.QBand(wt("Nusxalash"), ishlat = nusxa)
