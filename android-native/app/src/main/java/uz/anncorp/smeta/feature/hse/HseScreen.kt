package uz.anncorp.smeta.feature.hse

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

/*
 * On-site HSE briefing sign-off (site: HR -> «Mehnat muhofazasi»). The foreman picks the object, ticks the people who were briefed (one tap
 * «select those due»), and presses one big button. The write goes through the app's durable outbox first: without network it stays on the phone
 * as «Navbatda», is sent when the network is back (same operation id, so a replay is harmless) and a rejection stays visible with its reason.
 * The object list and the last answer per object are cached, so the screen opens offline. Excel documents (journals, permits) stay on the site.
 */

private val BIG_BUTTON = 56.dp

data class HseUi(
    val cid: Long? = null,
    val obyektlar: List<HseObyekt>? = null,
    val obyektId: Long? = null,
    val royxat: HseRoyxat? = null,
    val yuklanmoqda: Boolean = true,
    val oflayn: Boolean = false,
    val xato: String? = null,
    val qollanmagan: Boolean = false,
    val davr: Int? = null,
    val oxirgiInstruktor: String = "",
    val navbat: List<HseNavbat> = emptyList(),
    /** Site key of the last send outcome (written / saved offline / rejected). */
    val natija: String? = null,
)

@HiltViewModel
class HseViewModel @Inject constructor(
    val api: BffApi, private val db: AppDb, private val outbox: OutboxRepository, private val processor: OutboxProcessor,
    private val ctx: WorkContext, private val json: Json,
) : ViewModel() {
    private val st = MutableStateFlow(HseUi())
    private val navbatFlow = outbox.active.map { l -> l.mapNotNull { hseNavbatdan(it.id, it.kind, it.payloadJson, it.state, it.lastError) } }
    val state: StateFlow<HseUi> = combine(st, navbatFlow) { s, n -> s.copy(navbat = n) }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), HseUi())

    init { start() }

    private fun key(k: String, cid: Long) = "hse_${k}_$cid"

    private fun start() {
        val cid = ctx.current.value?.companyId ?: run { st.value = st.value.copy(yuklanmoqda = false, xato = "Avval obyektni tanlang."); return }
        viewModelScope.launch {
            val davr = davrOyOqi(db.meta().get(key("davr", cid)))
            val instr = db.meta().get(key("instruktor", cid)).orEmpty()
            val oxirgiObyekt = db.meta().get(key("obyekt", cid))?.toLongOrNull()
            st.value = st.value.copy(cid = cid, davr = davr, oxirgiInstruktor = instr, obyektId = oxirgiObyekt)
            load()
        }
    }

    fun load() {
        val cid = st.value.cid ?: return
        val oid = st.value.obyektId
        viewModelScope.launch {
            st.value = st.value.copy(yuklanmoqda = true, xato = null)
            val r = api.bff("/api/sb", "POST", royxatBody(cid, oid))
            val cacheKey = key(if (oid == null) "obyektlar" else "o$oid", cid)
            if (r.networkError) {
                // Offline: the last answer the phone saw (marked offline); queued writes are overlaid from the outbox.
                val c = db.meta().get(cacheKey)?.let { runCatching { parseHse(json.parseToJsonElement(it), oid != null) }.getOrNull() }
                st.value = st.value.copy(yuklanmoqda = false, oflayn = true, royxat = c ?: st.value.royxat?.takeIf { oid == null },
                    obyektlar = c?.obyektlar ?: st.value.obyektlar, xato = if (c == null) "Internet yo‘q va ro‘yxat saqlanmagan. Avval internetda bir marta oching." else null)
                return@launch
            }
            val p = if (r.ok) parseHse(r.body, oid != null) else null
            if (p == null) {
                val err = hseXatoMatni(r.body) ?: r.code
                st.value = st.value.copy(yuklanmoqda = false, oflayn = false, qollanmagan = hseQollanmagan(err), xato = hseXatoKaliti(err))
                return@launch
            }
            db.meta().put(MetaEntity(cacheKey, r.body.toString()))
            st.value = st.value.copy(yuklanmoqda = false, oflayn = false, qollanmagan = false, royxat = p, obyektlar = p.obyektlar, xato = null)
        }
    }

    fun obyektTanla(id: Long?) {
        val cid = st.value.cid ?: return
        st.value = st.value.copy(obyektId = id, royxat = null, natija = null)
        viewModelScope.launch { if (id != null) db.meta().put(MetaEntity(key("obyekt", cid), id.toString())) }
        load()
    }

    fun davrOzgar(v: String) {
        val cid = st.value.cid ?: return
        val d = davrOyOqi(v)
        st.value = st.value.copy(davr = d)
        viewModelScope.launch { db.meta().put(MetaEntity(key("davr", cid), d?.toString().orEmpty())) }
    }

    /** One press: validated by the same rules as the site, then queued; the outcome is read back from the outbox row. */
    fun yoz(tur: String, sana: String, instruktor: String, mavzu: String, kadrIds: Set<Long>, bugun: String, onYozildi: () -> Unit) {
        val s = st.value
        val cid = s.cid ?: return
        val oid = s.obyektId ?: return
        if (yozishSababi(s.qollanmagan, oid, kadrIds, instruktor, sana, bugun) != null) return
        val op = yangiOperationId()
        val body = yozBody(cid, oid, tur, sana, instruktor, mavzu, kadrIds.toList(), op)
        viewModelScope.launch {
            db.meta().put(MetaEntity(key("instruktor", cid), instruktor.trim()))
            val nom = s.obyektlar?.firstOrNull { it.id == oid }?.nom.orEmpty()
            outbox.enqueue(OutboxEntity(op, KIND_HSE, body.toString(), oid, nom, kadrIds.size, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
            runCatching { processor.drain() }
            val row = outbox.get(op)
            val natija = when (row?.state) {
                OutboxState.DONE, null -> "Instruktaj yozildi"
                OutboxState.FAILED -> hseXatoKaliti(row.lastError)
                else -> "Internet yo‘q. Saqlab qo‘yildi — ulanganda o‘zi yuboriladi."
            }
            st.value = st.value.copy(natija = natija, oxirgiInstruktor = instruktor.trim())
            // The input is kept on a rejection (nothing typed is lost); cleared once the phone holds or the server has the record.
            if (row?.state != OutboxState.FAILED) onYozildi()
            if (row?.state == OutboxState.DONE || row == null) load()
        }
    }

    fun qayta(id: String) { viewModelScope.launch { outbox.retry(id); runCatching { processor.drain() }; load() } }
    fun ochir(id: String) { viewModelScope.launch { outbox.delete(id) } }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun HseScreen(onBack: () -> Unit, onHodisa: () -> Unit = {}, vm: HseViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val til = LocalConfiguration.current.locales[0].language
    val t: (String) -> String = { SiteI18n.t(it, til) }
    val bugun = remember { LocalDate.now(ZoneId.of("Asia/Tashkent")).toString() }
    var tanlangan by rememberSaveable(ui.obyektId) { mutableStateOf(setOf<Long>()) }
    var tur by rememberSaveable { mutableStateOf("takroriy") }
    var sana by rememberSaveable { mutableStateOf(bugun) }
    var instruktor by rememberSaveable { mutableStateOf("") }
    var mavzu by rememberSaveable { mutableStateOf("") }
    var davrMatn by rememberSaveable { mutableStateOf("") }
    // «Enter once»: the briefer typed last time and the company's repeat period are prefilled; only a change is typed.
    LaunchedEffect(ui.oxirgiInstruktor) { if (instruktor.isBlank()) instruktor = ui.oxirgiInstruktor }
    LaunchedEffect(ui.cid) { if (davrMatn.isBlank()) davrMatn = ui.davr?.toString().orEmpty() }

    // «HSE today» (permits, expiring certificates, PPE) is one tap above the briefing list.
    var bugunOchiq by rememberSaveable { mutableStateOf(false) }
    val bugunCid = ui.cid
    if (bugunOchiq && bugunCid != null) {
        val hseTil = uz.anncorp.smeta.core.i18n.Lang.entries.firstOrNull { it.code == til } ?: uz.anncorp.smeta.core.i18n.Lang.Uz
        val veb = uz.anncorp.smeta.feature.web.LocalVebOch.current
        androidx.activity.compose.BackHandler { bugunOchiq = false }
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
            WorkTopBar(t("HSE bugun"), { bugunOchiq = false })
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp, 4.dp, 16.dp, 28.dp)) {
                uz.anncorp.qurai.ui.nazorat.HseBugunEkrani(vm.api, bugunCid, hseTil, { y -> veb(y, t("Mehnat muhofazasi")) })
            }
        }
        return
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        WorkTopBar(t("Mehnat muhofazasi"), onBack)
        if (bugunCid != null) uz.anncorp.qurai.ui.components.QListRow(t("HSE bugun"), sub = t("Naryad-dopusk, guvohnoma, SIZ"), onClick = { bugunOchiq = true })
        if (bugunCid != null) uz.anncorp.qurai.ui.components.QListRow(t("Xavf va hodisalar"), sub = t("Xavf xabarlari, hodisani surati bilan qayd etish"), onClick = onHodisa)
        val obyektlar = ui.obyektlar
        when {
            obyektlar == null && ui.yuklanmoqda -> SkeletonList(4)
            obyektlar == null -> EmptyState(Icons.Filled.Warning, t(ui.xato ?: "Rad etildi"), null, t("Yangilash")) { vm.load() }
            else -> {
                val r = ui.royxat?.takeIf { ui.obyektId != null }
                val odamlar = r?.odamlar.orEmpty()
                val yozuvlar = r?.yozuvlar.orEmpty()
                val oid = ui.obyektId
                val navbatda = ui.navbat.filter { it.obyektId == oid }
                val sabab = yozishSababi(ui.qollanmagan, oid, tanlangan, instruktor, sana, bugun)
                PullToRefreshBox(isRefreshing = ui.yuklanmoqda, onRefresh = vm::load, modifier = Modifier.weight(1f)) {
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (ui.oflayn) item { Text(t("Oflayn"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary) }
                        ui.xato?.takeIf { obyektlar.isNotEmpty() }?.let { x -> item { Text(t(x), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) } }
                        item {
                            Text(t("Obyekt"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            uz.anncorp.smeta.core.ui.ChipRow {
                                obyektlar.forEach { o -> FilterChip(selected = o.id == oid, onClick = { vm.obyektTanla(o.id) }, label = { Text(o.nom, maxLines = 1) }, modifier = Modifier.heightIn(min = 48.dp)) }
                            }
                        }
                        if (oid == null) {
                            item { Text(t("Obyektni tanlang"), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        } else if (r == null && ui.yuklanmoqda) {
                            item { androidx.compose.material3.LinearProgressIndicator(Modifier.fillMaxWidth()) }
                        } else {
                            val kerak = kerakIdlar(odamlar, yozuvlar, bugun, ui.davr)
                            item {
                                Text(t("Xodimlar") + ": " + odamlar.size + if (ui.davr != null) " · " + t("Instruktaj kerak") + ": " + kerak.size else "",
                                    style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                            }
                            item {
                                uz.anncorp.smeta.core.ui.ChipRow {
                                    OutlinedButton(onClick = { tanlangan = kerak }, enabled = kerak.isNotEmpty(), modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Muddati kelganlarni belgilash")) }
                                    OutlinedButton(onClick = { tanlangan = odamlar.map { it.kadrId }.toSet() }, enabled = odamlar.isNotEmpty(), modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Hammasini belgilash")) }
                                    TextButton(onClick = { tanlangan = emptySet() }, enabled = tanlangan.isNotEmpty(), modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Belgini olib tashlash")) }
                                }
                            }
                            if (odamlar.isEmpty()) item {
                                Text(t("Bu obyektga biriktirilgan xodim topilmadi. Xodimni «Xodimlar» bo‘limida obyektga biriktiring."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            items(odamlar, key = { it.kadrId }) { o ->
                                val h = odamHolati(o.kadrId, yozuvlar, bugun, ui.davr)
                                val kutadi = navbatda.any { it.yuborilmagan && o.kadrId in it.kadrIds }
                                OdamQator(o, h, o.kadrId in tanlangan, kutadi, t) { bor -> tanlangan = if (bor) tanlangan + o.kadrId else tanlangan - o.kadrId }
                            }
                            navbatda.filter { it.radEtilgan }.forEach { n ->
                                item(key = "rad-" + n.id) {
                                    WorkCard {
                                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            Text(t("Rad etildi") + ": " + t(hseXatoKaliti(n.xato)), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                                            Text(n.sana + " · " + t(INSTRUKTAJ_NOMI[n.tur] ?: n.tur) + " · " + n.kadrIds.size, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                OutlinedButton(onClick = { vm.qayta(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Qayta yuborish")) }
                                                TextButton(onClick = { vm.ochir(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Bekor qilish"), color = MaterialTheme.colorScheme.error) }
                                            }
                                        }
                                    }
                                }
                            }
                            item {
                                WorkCard {
                                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Text(t("Turi"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        uz.anncorp.smeta.core.ui.ChipRow {
                                            INSTRUKTAJ_TURLARI.forEach { k -> FilterChip(selected = tur == k, onClick = { tur = k }, label = { Text(t(INSTRUKTAJ_NOMI.getValue(k))) }, modifier = Modifier.heightIn(min = 48.dp)) }
                                        }
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            OutlinedTextField(sana, { sana = it.trim() }, label = { Text(t("Sana")) }, singleLine = true, modifier = Modifier.weight(1f))
                                            FilterChip(selected = sana == bugun, onClick = { sana = bugun }, label = { Text(t("Bugun")) }, modifier = Modifier.heightIn(min = 48.dp))
                                        }
                                        OutlinedTextField(instruktor, { instruktor = it }, label = { Text(t("Instruktaj o‘tkazgan (F.I.Sh.)")) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                        OutlinedTextField(mavzu, { mavzu = it }, label = { Text(t("Mavzu / instruksiya (ixtiyoriy)")) }, modifier = Modifier.fillMaxWidth())
                                        OutlinedTextField(davrMatn, { davrMatn = it; vm.davrOzgar(it) }, label = { Text(t("Takroriy instruktaj davri (oy)")) },
                                            placeholder = { Text(t("kiritilmagan")) }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                            supportingText = { Text(t("Korxona qoidangiz bo‘yicha kiriting; tizim o‘zi taxmin qilmaydi.")) }, modifier = Modifier.fillMaxWidth())
                                    }
                                }
                            }
                        }
                    }
                }
                // One-handed: the only action sits at the bottom, full width, with the reason it is disabled right above it.
                if (oid != null) Surface(color = MaterialTheme.colorScheme.surfaceContainer) {
                    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        ui.natija?.let { Text(t(it), style = MaterialTheme.typography.bodyMedium, color = if (it == "Instruktaj yozildi") MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.tertiary) }
                        if (navbatda.any { it.yuborilmagan }) Text(t("Navbatda") + ": " + navbatda.count { it.yuborilmagan } + " · " + t("Yuborilmoqda…"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
                        sabab?.let { Text(t(it), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        Button(
                            onClick = { vm.yoz(tur, sana, instruktor, mavzu, tanlangan, bugun) { tanlangan = emptySet(); mavzu = "" } },
                            enabled = sabab == null, modifier = Modifier.fillMaxWidth().heightIn(min = BIG_BUTTON),
                        ) { Text(t("Instruktaj o‘tkazildi") + " (" + tanlangan.size + ")", style = MaterialTheme.typography.titleMedium) }
                    }
                }
            }
        }
    }
}

@Composable
private fun OdamQator(o: HseOdam, h: OdamHolati, belgi: Boolean, kutadi: Boolean, t: (String) -> String, onBelgi: (Boolean) -> Unit) {
    val sanaKor: (String) -> String = { it.split('-').reversed().joinToString(".") }
    WorkCard(modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { onBelgi(!belgi) }.padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(belgi, onBelgi)
            Column(Modifier.weight(1f)) {
                Text(o.ism, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                Text(o.lavozim ?: t("lavozim kiritilmagan"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(h.oxirgi?.let { t(INSTRUKTAJ_NOMI[it.tur] ?: it.tur) + ": " + sanaKor(it.sana) } ?: t("Instruktaj yozuvi yo‘q"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurface)
                // Status in words, never only by colour.
                val holatRang = when (h.holat) { HseHolat.OTGAN -> MaterialTheme.colorScheme.error; HseHolat.YAQIN -> MaterialTheme.colorScheme.tertiary; else -> MaterialTheme.colorScheme.onSurfaceVariant }
                Text(t(h.holat.kalit) + (h.keyingi?.let { " · " + sanaKor(it) } ?: ""), style = MaterialTheme.typography.labelMedium, color = holatRang)
                if (kutadi) Text(t("Navbatda"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
            }
        }
    }
}
