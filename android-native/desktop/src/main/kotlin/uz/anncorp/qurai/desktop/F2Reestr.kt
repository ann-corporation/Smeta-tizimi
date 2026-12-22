package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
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
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.RegistryAct
import uz.anncorp.smeta.core.data.RegistryFilter
import uz.anncorp.smeta.core.data.RegistryRow
import uz.anncorp.smeta.core.data.buildRegistry
import uz.anncorp.smeta.core.data.f2MonthLabel
import uz.anncorp.smeta.core.data.filterRegistry
import uz.anncorp.smeta.core.data.parseRegistry
import uz.anncorp.smeta.core.data.registryRequest
import uz.anncorp.smeta.core.data.registryTotals

/**
 * Company F-2 registry (site `/admin/f2-reestr`): every object's acts by stage, from the same server read as the site and Android
 * (`akt_reestr_kompaniya_v1`) and the same pure grouping / filters (`:shared` F2Registry.kt). Counts only: the read carries no
 * QQS / markup split, so no sums here (the per-object F-2 screen shows server sums). A row opens that object's F-2 screen, where acts are
 * approved and exported to Excel / PDF.
 */
internal suspend fun loadRegistry(c: Ctx): Loaded<List<RegistryAct>> =
    c.sv.read("f2reestr:${c.place.companyId}", { c.sv.api.bff("/api/sb", "POST", registryRequest(c.place.companyId)) }, ::parseRegistry)

internal fun registryFilterLabel(f: RegistryFilter): String = when (f) {
    RegistryFilter.ALL -> "Hammasi"
    RegistryFilter.WITH_DRAFT -> "Qoralama bor"
    RegistryFilter.IN_FLOW -> "Tasdiqda"
    RegistryFilter.NO_APPROVED -> "Tasdiqlangan yo'q"
    RegistryFilter.PROBLEMS -> "Muammoli"
}

/**
 * The F-2 module entry: with no object chosen (or when asked) the company registry, otherwise the object's acts with a way back.
 * Same page pair as the site (`/admin/f2-reestr` -> `/admin/f2-tarix`); no new navigation id (design/tokens.json stays the one nav model).
 */
@Composable
fun F2Entry(c: Ctx, registry: Boolean, setRegistry: (Boolean) -> Unit, openObject: (Long) -> Unit) {
    // «Hujjatlar paketi» at the registry (the site's F2Reestr.tsx button): the native package screen over the same page.
    var paket by remember(c.place.companyId) { mutableStateOf(false) }
    if (paket) { PaketEkran(c) { paket = false }; return }
    if (c.obj == null || registry) { F2ReestrScreen(c, onPaket = { paket = true }) { oid -> setRegistry(false); openObject(oid) }; return }
    Column(Modifier.fillMaxSize()) {
        QButton("← F-2 reestri (barcha obyektlar)", { setRegistry(true) }, kind = QButtonKind.Ghost)
        F2Screen(c)
    }
}

@Composable
fun F2ReestrScreen(c: Ctx, onPaket: (() -> Unit)? = null, onOpenObject: (Long) -> Unit) {
    val acts = load(c.place.companyId, c.tick) { loadRegistry(c) }
    var filter by remember { mutableStateOf(RegistryFilter.ALL) }
    var query by remember { mutableStateOf("") }
    var pick by remember { mutableStateOf<Long?>(null) }
    Page("F-2 reestri", "Kompaniyaning barcha obyektlari bo'yicha F-2 aktlari bosqichlar kesimida. Obyektni bosing: aktlari ochiladi") {
        if (acts == null) { QLoading(); return@Page }
        acts.Banner()
        val all = acts.valueOrNull() ?: return@Page // unreadable: the banner says why; never show an empty registry for an unknown list
        val names = remember(c.objects) { c.objects.associate { it.id to it.nom } }
        val rows = remember(all, names) { buildRegistry(all, names) }
        val shown = remember(rows, filter, query) { filterRegistry(rows, filter, query) }
        val t = registryTotals(shown)
        Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            QKv("Obyektlar", t.objects.toString()); QKv("Tasdiqlangan", t.approved.toString()); QKv("Qoralama", t.draft.toString())
            QKv("Tasdiqda", t.inFlow.toString()); QKv("Rad etilgan", t.rejected.toString())
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            QSearchField(query, { query = it }, Modifier.width(320.dp), placeholder = "Obyekt nomi")
            QFilterBar(RegistryFilter.entries, filter, ::registryFilterLabel, { filter = it })
            if (onPaket != null) QButton(st("Hujjatlar paketi"), onPaket, kind = QButtonKind.Secondary, icon = QIcons.Package)
        }
        Box(Modifier.fillMaxWidth().height(340.dp)) {
            GridTable(
                shown, listOf(
                    QCol("Obyekt", 360.dp, sort = { it.name.lowercase() }) { it.name },
                    QCol("Tasdiqlangan", 110.dp, true, { it.approved }) { it.approved.toString() },
                    QCol("Qoralama", 100.dp, true, { it.draft }) { it.draft.toString() },
                    QCol("Tasdiqda", 100.dp, true, { it.inFlow }) { it.inFlow.toString() },
                    QCol("Rad etilgan", 100.dp, true, { it.rejected }) { it.rejected.toString() },
                    QCol("Narxsiz qator", 110.dp, true, { it.unpriced }) { it.unpriced.toString() },
                    QCol("Oxirgi tasdiq", 110.dp, sort = { it.lastApprovedMonth }) { f2MonthLabel(it.lastApprovedMonth) ?: T_DASH },
                    QCol("Farq", 60.dp) { if (it.hasDiff) "ha" else "" },
                ), key = { it.objectId }, onClick = { pick = it.objectId }, selected = { it.objectId == pick },
                empty = if (rows.isEmpty()) "Kompaniyada hali F-2 akti yo'q" else "Filtrga mos obyekt yo'q",
            )
        }
        QHint("Faqat sonlar: bu o'qishda QQS / ustama bo'linmasi yo'q. Summalar obyektning F-2 ekranida (serverdan).")
        val sel = pick?.let { id -> rows.firstOrNull { it.objectId == id } } ?: return@Page
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(sel.name, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            QButton("F-2 ekranida ochish (tasdiq, Excel / PDF)", { onOpenObject(sel.objectId) }, kind = QButtonKind.Primary, icon = QIcons.FileOutput)
        }
        val objActs = remember(all, sel.objectId) { objectActs(all, sel.objectId) }
        Box(Modifier.fillMaxWidth().height(200.dp)) {
            GridTable(
                objActs, listOf(
                    QCol("Oy", 90.dp, sort = { it.month }) { f2MonthLabel(it.month) ?: T_DASH },
                    QCol("Raqam", 140.dp, sort = { it.number }) { it.number ?: T_DASH },
                    QCol("Holat", 150.dp, sort = { it.state.ordinal }) { statusUz(it.state, it.status) },
                    QCol("Qator", 80.dp, true, { it.rows }) { it.rows?.toString() ?: T_DASH },
                    QCol("Narxsiz", 80.dp, true, { it.unpriced }) { it.unpriced?.toString() ?: T_DASH },
                    QCol("Minus", 80.dp, true, { it.negativeRows }) { it.negativeRows?.toString() ?: T_DASH },
                    QCol("Farq", 60.dp) { if (it.hasDiff) "ha" else "" },
                ), key = { it.id }, onClick = { onOpenObject(sel.objectId) },
            )
        }
    }
}

/** One object's acts, newest month first; superseded / cancelled stay visible (history), they are just not counted above. */
internal fun objectActs(all: List<RegistryAct>, objectId: Long): List<RegistryAct> =
    all.filter { it.objectId == objectId }.sortedWith(compareByDescending<RegistryAct> { it.month ?: "" }.thenByDescending { it.id })

