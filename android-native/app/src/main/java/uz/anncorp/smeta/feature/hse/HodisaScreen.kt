package uz.anncorp.smeta.feature.hse

import android.content.Context
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.SESSIYA_KIM
import uz.anncorp.smeta.core.data.egaBilan
import uz.anncorp.smeta.core.data.navbatSababi
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.media.PhotoProcessor
import uz.anncorp.smeta.core.ui.ChipRow
import uz.anncorp.smeta.core.ui.ObjectDropdown
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.naryad.toshkentVaqti
import java.io.File
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import javax.inject.Inject

/*
 * Hazard reports and incidents on site (site: HR -> «Mehnat muhofazasi» -> «Hodisalar»). The foreman records an incident with photos; the report of a guard
 * or a worker opens the same form already filled. Everything goes through the outbox: without network the incident and its photos stay on the phone as ONE
 * entry and are sent when the network is back. The half-filled form is kept too, because the camera may close the app on a weak phone.
 * Who may close a report is the server's answer (yopa_oladi), not a guess here.
 */

const val HODISA_PAPKA = "hodisa"

data class HodisaUi(
    val cid: Long? = null, val yozadi: Boolean = false, val royxat: XavfRoyxat? = null, val yuklanmoqda: Boolean = true, val oflayn: Boolean = false, val xato: String? = null,
    val navbat: List<HodisaNavbat> = emptyList(), val natija: String? = null, /** non-null = the form is open */ val qoralama: HodisaQoralama? = null,
    val rasmOlinmoqda: Boolean = false, val rasmXato: Boolean = false, val obyektlar: List<uz.anncorp.smeta.core.db.ObyektEntity> = emptyList(),
)

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class HodisaViewModel @Inject constructor(
    @ApplicationContext private val app: Context, private val api: BffApi, private val db: AppDb, private val outbox: OutboxRepository, private val processor: OutboxProcessor,
    private val ctx: WorkContext, private val photos: PhotoProcessor,
) : ViewModel() {
    private val st = MutableStateFlow(HodisaUi())
    private val navbat = outbox.active.map { l -> l.mapNotNull { hodisaNavbatdan(it.id, it.kind, it.payloadJson, it.state, it.info, it.lastError) } }
    private val obyektlar = ctx.current.flatMapLatest { w -> if (w == null) flowOf(emptyList()) else db.obyekt().observe(w.companyId) }
    val state: StateFlow<HodisaUi> = combine(st, navbat, obyektlar) { s, n, o -> s.copy(navbat = n, obyektlar = o) }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), HodisaUi())

    private fun papka() = File(app.noBackupFilesDir, uz.anncorp.smeta.core.demo.Demo.scoped(app, HODISA_PAPKA)).apply { mkdirs() }
    private val javobda = mutableSetOf<Long>()
    private fun kesh(cid: Long) = "hse_xavf_$cid"
    private fun qoralamaKalit(cid: Long) = "hse_hodisa_q_$cid"

    init {
        viewModelScope.launch {
            val w = ctx.current.value ?: run { st.value = st.value.copy(yuklanmoqda = false, xato = "Avval obyektni tanlang."); return@launch }
            // Already in the queue (the app was closed right after «Save»): not offered as an unfinished form again.
            val q = parseQoralama(db.meta().get(qoralamaKalit(w.companyId)))?.takeIf { outbox.get(it.op) == null }
            st.value = st.value.copy(cid = w.companyId, yozadi = hodisaYozadi(w.rol), qoralama = q)
            tozala(q)
            load()
            var oldin = 0
            navbat.map { l -> l.count { it.holat != OutboxState.FAILED } }.collect { n -> if (n < oldin) load(); oldin = n }
        }
    }

    /** Photos of a form that was dropped while the app was being closed: nothing refers to them any more. */
    private suspend fun tozala(q: HodisaQoralama?) {
        val kerak = (q?.suratlar.orEmpty().map { it.fayl } + outbox.unsent().flatMap { hodisaFayllari(it.kind, it.payloadJson) }).toSet()
        withContext(Dispatchers.IO) { runCatching { papka().listFiles()?.filter { it.absolutePath !in kerak }?.forEach { it.delete() } } }
    }

    fun load() {
        val cid = st.value.cid ?: return
        viewModelScope.launch {
            st.value = st.value.copy(yuklanmoqda = true)
            if (navbat.first().any { it.holat != OutboxState.FAILED }) runCatching { processor.drain() }
            val r = api.bff("/api/sb", "POST", xavfBody(cid, null))
            val p = if (r.ok) parseXavf(r.body) else null
            if (p != null) { db.meta().put(MetaEntity(kesh(cid), r.body.toString())); st.value = st.value.copy(yuklanmoqda = false, oflayn = false, royxat = p, xato = null); return@launch }
            val eski = db.meta().get(kesh(cid))?.let { runCatching { parseXavf(Json.parseToJsonElement(it)) }.getOrNull() }
            st.value = st.value.copy(yuklanmoqda = false, oflayn = r.networkError, royxat = eski ?: st.value.royxat,
                // An unread list is said aloud: an unanswered report may be waiting.
                xato = if (r.networkError && eski != null) null else hodisaXatoKaliti(xavfKodi(r)).takeIf { !r.networkError } ?: "Xavf xabarlari ochilmadi: javobsiz xabar bo‘lishi mumkin.")
        }
    }

    private suspend fun navbatga(op: String, kind: String, payload: kotlinx.serialization.json.JsonObject, oid: Long, nom: String, saqlandi: suspend () -> Unit = {}): String? {
        outbox.enqueue(OutboxEntity(op, kind, egaBilan(payload, db.meta().get(SESSIYA_KIM)?.toLongOrNull()).toString(), oid, nom, 1, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
        saqlandi()
        runCatching { processor.drain() }
        return outbox.get(op)?.state
    }

    fun javob(x: XavfXabari, amal: String, izoh: String) {
        val cid = st.value.cid ?: return
        if (javobSababi(amal, izoh) != null) return
        // A second tap on the same report while the first is being written adds nothing.
        if (!javobda.add(x.yozuvId)) return
        val op = UUID.randomUUID().toString()
        viewModelScope.launch {
            state.value.navbat.filter { it.kind == KIND_XAVF_JAVOB && it.yozuvId == x.yozuvId && it.holat == OutboxState.FAILED }.forEach { outbox.delete(it.id) }
            val h = try { navbatga(op, KIND_XAVF_JAVOB, javobPayload(cid, x.yozuvId, amal, izoh, op), x.obyektId, x.obyekt) } finally { javobda.remove(x.yozuvId) }
            st.value = st.value.copy(natija = when (h) { OutboxState.DONE, null -> if (amal == "korildi") "Belgilandi: xabar bergan odam ko‘rilganini biladi" else "Xabar yopildi"; OutboxState.FAILED -> null; else -> qoldi(op) })
            if (h == OutboxState.DONE || h == null) load()
        }
    }

    /** Opens the form: empty, or filled from a report. An unfinished form is never thrown away silently: it is what opens. */
    fun ochish(x: XavfXabari?, bugun: String) {
        if (st.value.qoralama != null) return
        val q = x?.let { xabardanQoralama(it, UUID.randomUUID().toString()) } ?: HodisaQoralama(UUID.randomUUID().toString(), forma = HodisaForma(sana = bugun), obyektId = state.value.obyektlar.singleOrNull()?.id)
        ozgar(q); st.value = st.value.copy(natija = null, rasmXato = false)
    }

    fun ozgar(q: HodisaQoralama) {
        st.value = st.value.copy(qoralama = q)
        val cid = st.value.cid ?: return
        viewModelScope.launch { db.meta().put(MetaEntity(qoralamaKalit(cid), st.value.qoralama?.toJson()?.toString().orEmpty())) }
    }

    private suspend fun yop() {
        st.value = st.value.copy(qoralama = null, rasmXato = false)
        st.value.cid?.let { db.meta().put(MetaEntity(qoralamaKalit(it), "")) }
    }

    fun tashla() { viewModelScope.launch { st.value.qoralama?.suratlar?.forEach { s -> runCatching { File(s.fayl).delete() } }; yop() } }

    fun surat(uri: Uri) {
        viewModelScope.launch {
            st.value = st.value.copy(rasmOlinmoqda = true, rasmXato = false)
            val p = runCatching { photos.process(uri) }.getOrNull()
            val f = p?.let { withContext(Dispatchers.IO) { runCatching { File(papka(), UUID.randomUUID().toString() + ".jpg").apply { writeBytes(it.jpeg) } }.getOrNull() } }
            st.value = st.value.copy(rasmOlinmoqda = false, rasmXato = p == null || f == null)
            val q = st.value.qoralama
            if (p != null && f != null) { if (q != null && q.suratlar.size < HODISA_SURAT_MAX) ozgar(q.copy(suratlar = q.suratlar + yangiSurat(f.absolutePath, p.sha256))) else f.delete() }
        }
    }

    fun suratOchir(s: HodisaSurati) { val q = st.value.qoralama ?: return; ozgar(q.copy(suratlar = q.suratlar - s)); runCatching { File(s.fayl).delete() } }

    fun yubor(bugun: String) {
        val cid = st.value.cid ?: return
        val q = st.value.qoralama ?: return
        val oid = q.obyektId ?: return
        if (hodisaSababi(q.forma, oid, bugun) != null || st.value.rasmOlinmoqda) return
        val ish = HodisaIshi(cid, oid, q.yozuvId, hodisaYuki(q.forma, oid), q.suratlar)
        // The form closes at once; its saved copy is erased only when the entry is in the queue, so nothing is lost if the app is closed in between.
        st.value = st.value.copy(qoralama = null, rasmXato = false)
        viewModelScope.launch {
            val h = navbatga(q.op, KIND_HODISA, ish.toJson(), oid, state.value.obyektlar.firstOrNull { it.id == oid }?.nom.orEmpty()) { db.meta().put(MetaEntity(qoralamaKalit(cid), "")) }
            st.value = st.value.copy(natija = when (h) { OutboxState.DONE, null -> "Hodisa yozildi"; OutboxState.FAILED -> null; else -> qoldi(q.op) })
            if (h == OutboxState.DONE || h == null) load()
        }
    }

    fun qayta(id: String) { viewModelScope.launch { outbox.retry(id); runCatching { processor.drain() }; load() } }
    fun ochir(id: String) { viewModelScope.launch { outbox.delete(id) } }

    private suspend fun qoldi(op: String) = outbox.get(op).let { navbatSababi(it?.state, it?.lastError) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HodisaScreen(onBack: () -> Unit, vm: HodisaViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val til = LocalConfiguration.current.locales[0].language
    val t: (String) -> String = { SiteI18n.t(it, til) }
    val bugun = remember { LocalDate.now(ZoneId.of("Asia/Tashkent")).toString() }
    val q = ui.qoralama
    if (q != null) { HodisaFormasi(q, ui, t, bugun, vm); return }

    var yopiladigan by rememberSaveable { mutableStateOf<Long?>(null) }
    val xabarlar = ui.royxat?.xabarlar.orEmpty().filter { it.ochiq }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(t("Xavf va hodisalar"), onBack)
        PullToRefreshBox(isRefreshing = ui.yuklanmoqda, onRefresh = vm::load, modifier = Modifier.weight(1f)) {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (ui.oflayn) item(key = "oflayn") { Text(t("Oflayn"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary) }
                ui.natija?.let { n -> item(key = "natija") { Text(t(n), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary) } }
                ui.xato?.let { x -> item(key = "xato") { Text(t(x), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) } }
                items(ui.navbat.filter { it.kind == KIND_HODISA || it.holat == OutboxState.FAILED }, key = { "n" + it.id }) { n -> NavbatKarta(n, t, vm) }
                item(key = "sarlavha") { Text(t("Xavf haqida xabarlar"), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface) }
                if (ui.royxat != null && xabarlar.isEmpty()) item(key = "yoq") { Text(t("Javobsiz xabar yo‘q."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                items(xabarlar, key = { it.yozuvId }) { x ->
                    val kutadi = ui.navbat.any { it.yozuvId == x.yozuvId && it.holat != OutboxState.FAILED }
                    WorkCard {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(x.matn.ifEmpty { t("matn yozilmagan") }, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
                            Text(listOfNotNull(x.obyekt.takeIf { it.isNotEmpty() }, toshkentVaqti(x.vaqt), x.kim).joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(t(if (x.holat == "yangi") "Yangi: hali ko‘rilmagan" else "Ko‘rilgan, hali tuzatilmagan"), style = MaterialTheme.typography.labelMedium, color = if (x.holat == "yangi") MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.tertiary)
                            if (x.foto) Text(t("Surati bor: u hozircha saytda ko‘rinadi."), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            if (kutadi) Text(t("Navbatda"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
                            else ChipRow {
                                if (ui.royxat?.yopaOladi == true && x.holat == "yangi") OutlinedButton(onClick = { vm.javob(x, "korildi", "") }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Ko‘rdim")) }
                                if (ui.royxat?.yopaOladi == true) OutlinedButton(onClick = { yopiladigan = x.yozuvId }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Bartaraf etildi")) }
                                // Opening an incident from a report closes the report in the same server step, so it needs the same right.
                                if (ui.yozadi && ui.royxat?.yopaOladi == true) OutlinedButton(onClick = { vm.ochish(x, bugun) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Hodisa ochish")) }
                            }
                        }
                    }
                }
            }
        }
        if (ui.yozadi) Surface(color = MaterialTheme.colorScheme.surfaceContainer) {
            Button(onClick = { vm.ochish(null, bugun) }, modifier = Modifier.fillMaxWidth().padding(16.dp, 8.dp).heightIn(min = 56.dp)) { Text(t("Hodisani qayd etish"), style = MaterialTheme.typography.titleMedium) }
        }
    }
    val yop = ui.royxat?.xabarlar?.firstOrNull { it.yozuvId == yopiladigan }
    if (yop != null) {
        var izoh by rememberSaveable(yop.yozuvId) { mutableStateOf("") }
        val sabab = javobSababi("bartaraf", izoh)
        AlertDialog(
            onDismissRequest = { yopiladigan = null }, title = { Text(t("Bartaraf etildi")) },
            text = { OutlinedTextField(izoh, { izoh = it.take(500) }, label = { Text(t("Nima qilindi? Xabar bergan odam ham ko‘radi.")) }, supportingText = { sabab?.let { Text(t(it)) } }, modifier = Modifier.fillMaxWidth()) },
            confirmButton = { TextButton(onClick = { vm.javob(yop, "bartaraf", izoh); yopiladigan = null }, enabled = sabab == null) { Text(t("Bartaraf etildi")) } },
            dismissButton = { TextButton(onClick = { yopiladigan = null }) { Text(t("Bekor qilish")) } },
        )
    }
}

/** An incident that waits on the phone, or anything of this section the server refused: the reason and what can be done. */
@Composable
private fun NavbatKarta(n: HodisaNavbat, t: (String) -> String, vm: HodisaViewModel) {
    val rad = n.holat == OutboxState.FAILED
    WorkCard {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(t(if (n.kind == KIND_HODISA) "Hodisa" else "Xavf xabariga javob") + if (n.suratSoni > 0) " · " + t("surat") + ": " + n.suratSoni else "", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
            if (rad) Text(t("Rad etildi") + ": " + (hodisaXatoKaliti(n.kod)?.let(t) ?: n.kod.orEmpty()), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            else Text(t(navbatSababi(n.holat, n.xato)), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.tertiary)
            if (rad) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { vm.qayta(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Qayta yuborish")) }
                TextButton(onClick = { vm.ochir(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Bekor qilish"), color = MaterialTheme.colorScheme.error) }
            }
        }
    }
}

@Composable
private fun HodisaFormasi(q: HodisaQoralama, ui: HodisaUi, t: (String) -> String, bugun: String, vm: HodisaViewModel) {
    val f = q.forma
    fun yangi(n: HodisaForma) = vm.ozgar(q.copy(forma = n))
    val sabab = hodisaSababi(f, q.obyektId, bugun)
    val foto = uz.anncorp.smeta.core.ui.rememberFotoTanlash("hodisa") { uri -> vm.surat(uri) }
    var tashlash by rememberSaveable { mutableStateOf(false) }
    val bosh = f == HodisaForma(sana = f.sana) && q.suratlar.isEmpty()
    val orqaga: () -> Unit = { if (bosh) { vm.tashla() } else { tashlash = true } }
    BackHandler { orqaga() }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        WorkTopBar(t("Hodisani qayd etish"), orqaga)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp, 4.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (q.yozuvId != null) Text(t("Xavf xabaridan ochilmoqda"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
            // A report belongs to its object: the object is not changed then.
            if (q.yozuvId == null) ObjectDropdown(ui.obyektlar, q.obyektId, t("Obyektni tanlang"), { vm.ozgar(q.copy(obyektId = it)) })
            else Text(ui.obyektlar.firstOrNull { it.id == q.obyektId }?.nom.orEmpty(), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
            ChipRow { HODISA_TURLARI.forEach { (k, v) -> FilterChip(selected = f.turi == k, onClick = { yangi(f.copy(turi = k)) }, label = { Text(t(v)) }, modifier = Modifier.heightIn(min = 48.dp)) } }
            uz.anncorp.qurai.ui.components.QSelect(f.vid.takeIf { it in HODISA_VIDLARI }, HODISA_VIDLARI.keys.toList(), { t(HODISA_VIDLARI.getValue(it)) }, { yangi(f.copy(vid = it)) }, Modifier.fillMaxWidth(), placeholder = t("Hodisa turi"), title = t("Hodisa turi"), fill = true)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(f.sana, { yangi(f.copy(sana = it.trim())) }, label = { Text(t("Sana")) }, singleLine = true, modifier = Modifier.weight(1f))
                OutlinedTextField(f.soat, { yangi(f.copy(soat = it.trim())) }, label = { Text(t("Vaqt")) }, placeholder = { Text("14:05") }, singleLine = true, modifier = Modifier.weight(1f))
            }
            OutlinedTextField(f.joy, { yangi(f.copy(joy = it.take(300))) }, label = { Text(t("Joy")) }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(f.tavsif, { yangi(f.copy(tavsif = it.take(4000))) }, label = { Text(t("Hodisa holatlari (nima, qanday bo‘ldi)")) }, minLines = 3, modifier = Modifier.fillMaxWidth())
            if (f.turi != "yaqin_xavf") {
                OutlinedTextField(f.jabrlanuvchilar, { yangi(f.copy(jabrlanuvchilar = it.take(4000))) }, label = { Text(t("Jabrlanuvchilar (har qatorda: F.I.Sh., lavozim, tashxis)")) }, minLines = 2, modifier = Modifier.fillMaxWidth())
                Text(t("Jabrlanuvchi va tafsilotlarni faqat mehnat muhofazasi muhandisi, rahbariyat, kadrlar va obyekt prorabi ko‘radi."), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            q.suratlar.forEachIndexed { i, s ->
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("✓ " + t("Hodisa rasmi") + " ${i + 1}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.weight(1f))
                    TextButton(onClick = { vm.suratOchir(s) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Olib tashlash")) }
                }
            }
            if (ui.rasmXato) Text(t("Rasm saqlanmadi"), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            OutlinedButton(onClick = foto, enabled = !ui.rasmOlinmoqda && q.suratlar.size < HODISA_SURAT_MAX, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp)) { Text(t(if (ui.rasmOlinmoqda) "Saqlanmoqda…" else "Rasm qo‘shish")) }
        }
        Surface(color = MaterialTheme.colorScheme.surfaceContainer) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                sabab?.let { Text(t(it), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                Button(onClick = { vm.yubor(bugun) }, enabled = sabab == null && !ui.rasmOlinmoqda, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp)) { Text(t("Saqlash"), style = MaterialTheme.typography.titleMedium) }
            }
        }
    }
    if (tashlash) AlertDialog(
        onDismissRequest = { tashlash = false }, title = { Text(t("Yozilgani o‘chirilsinmi?")) }, text = { Text(t("Hodisa hali saqlanmagan: matn va rasmlar o‘chadi.")) },
        confirmButton = { TextButton(onClick = { tashlash = false; vm.tashla() }) { Text(t("O‘chirish"), color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = { tashlash = false }) { Text(t("Davom etish")) } },
    )
}
