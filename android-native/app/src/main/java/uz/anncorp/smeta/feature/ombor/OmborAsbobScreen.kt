package uz.anncorp.smeta.feature.ombor

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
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
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.SESSIYA_KIM
import uz.anncorp.smeta.core.data.egaBilan
import uz.anncorp.smeta.core.data.navbatSababi
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.ui.ChipRow
import uz.anncorp.smeta.core.ui.ObjectDropdown
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.omborasbob.*
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/*
 * Tools of a warehouse in the storekeeper's hands (site: Ombor -> «Asboblar», PR #1361): hand out and take back. The last lists are kept on the phone and every
 * write goes through the outbox, so it works in a basement store without network; what waits in the queue is taken off the count, so one drill is not given twice.
 * The device gateway does not pass these actions yet. Until it does, the server's own refusal hides the entry ([OmborAsbobKirish]) and nobody meets a dead button.
 */

@Singleton
class OmborAsbobRepository @Inject constructor(private val api: BffApi, private val db: AppDb) {
    private fun k(tur: String, cid: Long, sid: Long? = null) = "asb_$tur:$cid" + (sid?.let { ":$it" } ?: "")
    private fun oqi(s: String?): JsonElement? = s?.let { runCatching { Json.parseToJsonElement(it) }.getOrNull() }

    fun omborlar(cid: Long) = db.meta().observe(k("omb", cid)).map { parseOmborlar(oqi(it), cid) }
    fun asboblar(cid: Long, sid: Long) = db.meta().observe(k("r", cid, sid)).map { parseAsboblar(oqi(it)) }
    fun kimda(cid: Long, sid: Long) = db.meta().observe(k("k", cid, sid)).map { parseKimda(oqi(it)) }

    private suspend fun ol(kalit: String, body: JsonObject, togri: (JsonElement?) -> Boolean): ApiResult {
        val r = api.bff(OMBOR_BUYRUQ, "POST", body)
        if (!r.ok) return r
        if (!togri(r.body)) return ApiResult(502, null, "BAD_SHAPE")
        db.meta().put(MetaEntity(kalit, r.body.toString()))
        return r
    }

    suspend fun omborlarOl(cid: Long) = ol(k("omb", cid), kontekstBody()) { parseOmborlar(it, cid) != null }
    /** First answer that is not a success, else the last one. */
    suspend fun ol(cid: Long, sid: Long): ApiResult {
        val r = ol(k("r", cid, sid), royxatBody(cid, sid)) { parseAsboblar(it) != null }
        return if (!r.ok) r else ol(k("k", cid, sid), kimdaBody(cid, sid)) { parseKimda(it) != null }
    }

    /** cid -> open? Asked once per app start; false only on the server's refusal, an unknown answer is not remembered. */
    private val ochiq = mutableMapOf<Long, Boolean>()
    suspend fun ochiqmi(cid: Long): Boolean {
        ochiq[cid]?.let { return it }
        val keshda = db.meta().get(k("omb", cid)).let { parseOmborlar(oqi(it), cid) }
        val l = omborlarOl(cid).let { r -> if (r.ok) parseOmborlar(r.body, cid) else keshda } ?: return false
        val sid = l.firstOrNull()?.id ?: return false
        val r = ol(k("r", cid, sid), royxatBody(cid, sid)) { parseAsboblar(it) != null }
        return when { r.ok -> true.also { ochiq[cid] = it }; asbobYopiq(r) -> false.also { ochiq[cid] = it }; else -> db.meta().get(k("r", cid, sid)) != null }
    }
}

@HiltViewModel
class OmborAsbobKirishViewModel @Inject constructor(repo: OmborAsbobRepository, ctx: WorkContext) : ViewModel() {
    val ochiq = MutableStateFlow(false)
    init { viewModelScope.launch { ctx.current.collect { w -> ochiq.value = false; ochiq.value = w != null && asbobYozadi(w.rol) && repo.ochiqmi(w.companyId) } } }
}

/** The way in, above the warehouse: absent until the server lets a phone use this section. */
@Composable
fun OmborAsbobKirish(onOch: () -> Unit, vm: OmborAsbobKirishViewModel = hiltViewModel()) {
    val ochiq by vm.ochiq.collectAsStateWithLifecycle()
    val til = LocalConfiguration.current.locales[0].language
    if (ochiq) uz.anncorp.qurai.ui.components.QListRow(SiteI18n.t("Asboblar", til), sub = SiteI18n.t("Asbob berish va qaytarib olish", til), onClick = onOch)
}

data class OmborAsbobUi(
    val cid: Long? = null, val omborlar: List<AsbobOmbori> = emptyList(), val skladId: Long? = null, /** queued issues already taken off */ val asboblar: List<OmborAsbob>? = null, val jami: Int = 0,
    /** queued returns already taken off */ val qolda: List<AsbobQolda>? = null, val kimda: AsbobKimdaRoyxati? = null, val navbat: List<AsbobNavbat> = emptyList(), val obyektlar: List<ObyektEntity> = emptyList(),
    val yuklanmoqda: Boolean = true, val oflayn: Boolean = false, val xato: String? = null, val natija: String? = null,
)

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class OmborAsbobViewModel @Inject constructor(private val repo: OmborAsbobRepository, private val db: AppDb, private val outbox: OutboxRepository, private val processor: OutboxProcessor, private val ctx: WorkContext) : ViewModel() {
    private data class Hol(val yuklanmoqda: Boolean = true, val oflayn: Boolean = false, val xato: String? = null, val natija: String? = null)
    private val hol = MutableStateFlow(Hol())
    private val tanlangan = MutableStateFlow<Long?>(null)
    private val navbat = outbox.active.map { l -> l.mapNotNull { asbobNavbatdan(it.id, it.kind, it.payloadJson, it.state, it.info, it.lastError) } }

    val state: StateFlow<OmborAsbobUi> = ctx.current.flatMapLatest { w ->
        if (w == null) return@flatMapLatest flowOf(OmborAsbobUi(yuklanmoqda = false, xato = "Avval obyektni tanlang."))
        combine(repo.omborlar(w.companyId), tanlangan) { l, s -> l.orEmpty() to (s?.takeIf { x -> l.orEmpty().any { it.id == x } } ?: l?.firstOrNull()?.id) }.flatMapLatest { (l, sid) ->
            val royxat = if (sid == null) flowOf(null to null) else combine(repo.asboblar(w.companyId, sid), repo.kimda(w.companyId, sid)) { a, k -> a to k }
            combine(royxat, navbat, db.obyekt().observe(w.companyId), hol) { (a, k), n, o, h ->
                val nav = n.filter { it.skladId == sid }
                OmborAsbobUi(w.companyId, l, sid, a?.qatorlar?.let { navbatBilan(it, nav) }, a?.jami ?: 0, k?.qatorlar?.let { qoldaNavbatsiz(it, nav) }, k, nav, o, h.yuklanmoqda, h.oflayn, h.xato, h.natija)
            }
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), OmborAsbobUi())

    init {
        viewModelScope.launch { ctx.current.collect { if (it != null) load() } }
        // The background worker delivered something: the counts are read again, or a handed out tool would look free.
        viewModelScope.launch { var oldin = 0; navbat.map { l -> l.count { it.kutmoqda } }.collect { n -> if (n < oldin) load(); oldin = n } }
    }

    fun ombor(id: Long) { tanlangan.value = id; load() }

    fun load() {
        val w = ctx.current.value ?: return
        viewModelScope.launch {
            hol.value = hol.value.copy(yuklanmoqda = true)
            if (navbat.first().any { it.kutmoqda }) runCatching { processor.drain() }
            var r = repo.omborlarOl(w.companyId)
            val sid = tanlangan.value ?: r.takeIf { it.ok }?.let { parseOmborlar(it.body, w.companyId) }?.firstOrNull()?.id
            if (r.ok && sid != null) r = repo.ol(w.companyId, sid)
            hol.value = hol.value.copy(yuklanmoqda = false, oflayn = r.networkError, xato = if (r.ok || r.networkError) null else asbobXatoKaliti(r.code) ?: "Ro‘yxat ochilmadi. Qayta urinib ko‘ring.")
        }
    }

    /** [op] is fixed when the form opens, so a double tap writes once. */
    fun yoz(op: String, harakat: String, yuk: JsonObject, kim: String, obyektId: Long?) {
        val s = state.value
        val cid = s.cid ?: return
        val sid = s.skladId ?: return
        viewModelScope.launch {
            outbox.enqueue(OutboxEntity(op, KIND_OMBOR_ASBOB, egaBilan(asbobYozBody(cid, sid, harakat, yuk, op), db.meta().get(SESSIYA_KIM)?.toLongOrNull()).toString(), obyektId ?: 0, kim, 1, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
            runCatching { processor.drain() }
            val h = outbox.get(op)?.state
            hol.value = hol.value.copy(natija = when (h) { OutboxState.DONE, null -> "Yozildi"; OutboxState.FAILED -> null; else -> outbox.get(op).let { navbatSababi(it?.state, it?.lastError) } })
            if (h == OutboxState.DONE || h == null || h == OutboxState.FAILED) load()
        }
    }

    fun qayta(id: String) { viewModelScope.launch { outbox.retry(id); runCatching { processor.drain() }; load() } }
    fun ochir(id: String) { viewModelScope.launch { outbox.delete(id) } }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OmborAsbobScreen(onBack: () -> Unit, vm: OmborAsbobViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val til = LocalConfiguration.current.locales[0].language
    val t: (String) -> String = { SiteI18n.t(it, til) }
    val bugun = remember { LocalDate.now(ZoneId.of("Asia/Tashkent")).toString() }
    var kimda by rememberSaveable { mutableStateOf(false) }
    var qidir by rememberSaveable { mutableStateOf("") }
    // Form state: the operation id of the open form (null = closed) and the person whose tools come back.
    var berishOp by rememberSaveable { mutableStateOf<String?>(null) }
    var qaytishOp by rememberSaveable { mutableStateOf<String?>(null) }
    var qaytaruvchi by rememberSaveable { mutableStateOf<Long?>(null) }

    val bop = berishOp
    if (bop != null) {
        BerishFormasi(ui, t, bugun, { berishOp = null }) { b ->
            vm.yoz(bop, "berish", berishYuki(b), ui.kimda?.xodimlar?.firstOrNull { it.kadrId == b.kadrId }?.ism.orEmpty(), b.obyektId)
            berishOp = null
        }
        return
    }
    val lotlar = ui.qolda.orEmpty().filter { it.kadrId == qaytaruvchi }
    val qop = qaytishOp
    if (qop != null && lotlar.isNotEmpty()) {
        QaytarishFormasi(lotlar, t, { qaytishOp = null }) { m -> vm.yoz(qop, "qaytarish", qaytarishYuki(lotlar, m, bugun), lotlar.first().ism, lotlar.first().obyektId); qaytishOp = null }
        return
    }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        WorkTopBar(t("Asboblar"), onBack)
        PullToRefreshBox(isRefreshing = ui.yuklanmoqda, onRefresh = vm::load, modifier = Modifier.weight(1f)) {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (ui.oflayn) item(key = "oflayn") { Text(t("Oflayn"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary) }
                ui.xato?.let { x -> item(key = "xato") { Text(t(x), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) } }
                ui.natija?.let { n -> item(key = "natija") { Text(t(n), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary) } }
                if (ui.omborlar.size > 1) item(key = "ombor") { ChipRow { ui.omborlar.forEach { o -> FilterChip(selected = o.id == ui.skladId, onClick = { vm.ombor(o.id) }, label = { Text(o.nomi, maxLines = 1) }, modifier = Modifier.heightIn(min = 48.dp)) } } }
                items(ui.navbat, key = { "n" + it.id }) { n -> AsbobNavbatKarta(n, ui, t, vm) }
                item(key = "bolim") { ChipRow {
                    FilterChip(selected = !kimda, onClick = { kimda = false }, label = { Text(t("Omborda")) }, modifier = Modifier.heightIn(min = 48.dp))
                    FilterChip(selected = kimda, onClick = { kimda = true }, label = { Text(t("Kimda")) }, modifier = Modifier.heightIn(min = 48.dp))
                } }
                if (!kimda) {
                    item(key = "qidir") { OutlinedTextField(qidir, { qidir = it }, placeholder = { Text(t("Asbob nomi yoki raqami…")) }, singleLine = true, modifier = Modifier.fillMaxWidth()) }
                    val l = ui.asboblar?.let { asbobQidir(it, qidir) }
                    when {
                        l == null -> if (!ui.yuklanmoqda) item(key = "yoq") { Text(t("Ro‘yxat bu telefonda hali yo‘q. Internet borida bir marta oching."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        l.isEmpty() -> item(key = "bosh") { Text(t("Mos asbob topilmadi."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        else -> items(l, key = { it.id }) { a -> AsbobKarta(a, t) }
                    }
                    if ((ui.asboblar?.size ?: 0) < ui.jami) item(key = "jami") { Text(SiteI18n.t("{j} tadan {s} tasi ko‘rsatildi. Qolganini nomi yoki raqami bilan qidiring.", til, mapOf("j" to ui.jami, "s" to (ui.asboblar?.size ?: 0))), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                } else {
                    if (ui.kimda?.shaxs == false) item(key = "shaxs") { Text(t("Asbob kimda ekanini ombor yoki kadrlar ruxsati bor xodim ko‘radi. Bu yerda faqat o‘zingiz olgan asboblar."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    val odamlar = odamBoyicha(ui.qolda.orEmpty())
                    when {
                        ui.qolda == null -> if (!ui.yuklanmoqda) item(key = "kyoq") { Text(t("Ro‘yxat bu telefonda hali yo‘q. Internet borida bir marta oching."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        odamlar.isEmpty() && ui.kimda?.shaxs != false -> item(key = "kbosh") { Text(t("Hozir hech kimda asbob yo‘q."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                    items(odamlar, key = { "o" + it.first.kadrId }) { (x, l) -> OdamKarta(x, l, t) { qaytaruvchi = x.kadrId; qaytishOp = UUID.randomUUID().toString() } }
                }
            }
        }
        if (!kimda && ui.asboblar != null) Surface(color = MaterialTheme.colorScheme.surfaceContainer) {
            Button(onClick = { berishOp = UUID.randomUUID().toString() }, modifier = Modifier.fillMaxWidth().padding(16.dp, 8.dp).heightIn(min = 56.dp)) { Text(t("Asbob berish"), style = MaterialTheme.typography.titleMedium) }
        }
    }
}

@Composable
private fun AsbobKarta(a: OmborAsbob, t: (String) -> String) {
    WorkCard {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(a.toliqNom, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
            Text(t("omborda") + ": ${a.omborda} · " + t("odamlarda") + ": ${a.qolda}" + (if (a.yaroqsiz > 0) " · " + t("shikastlangan") + ": ${a.yaroqsiz}" else "") + " " + a.birlik, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
            if (a.qiyoslashOtgan == true) Text(t("Qiyoslash muddati o‘tgan asbob berilmaydi."), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun OdamKarta(x: AsbobXodimi, l: List<AsbobQolda>, t: (String) -> String, onQaytar: () -> Unit) {
    WorkCard {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(x.ism, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
            x.lavozim?.let { Text(it, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            l.forEach { q ->
                Text(q.toliqNom + ": ${q.soni} ${q.birlik}" + (q.obyekt?.let { " · $it" } ?: ""), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                if (q.kechikkan > 0) Text(t("Qaytarish muddati o‘tgan") + (q.muddat?.let { ": " + it.split('-').reversed().joinToString(".") } ?: ""), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.error)
            }
            OutlinedButton(onClick = onQaytar, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(t("Qaytarishni qabul qilish")) }
        }
    }
}

@Composable
private fun AsbobNavbatKarta(n: AsbobNavbat, ui: OmborAsbobUi, t: (String) -> String, vm: OmborAsbobViewModel) {
    val nomlar = ui.asboblar.orEmpty().associate { it.id to it.toliqNom } + ui.kimda?.qatorlar.orEmpty().associate { it.asbobId to it.toliqNom }
    val kim = ui.kimda?.xodimlar?.firstOrNull { it.kadrId == n.kadrId }?.ism ?: ui.kimda?.qatorlar?.firstOrNull { it.kadrId == n.kadrId }?.ism.orEmpty()
    WorkCard {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(t(if (n.harakat == "qaytarish") "Asbob qaytarish" else "Asbob berish") + (if (kim.isNotEmpty()) " · $kim" else ""), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
            Text(n.qatorlar.joinToString(", ") { (nomlar[it.first] ?: "#${it.first}") + " × ${it.third}" }, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
            if (n.rad) Text(t("Rad etildi") + ": " + (asbobXatoKaliti(n.kod)?.let(t) ?: n.sabab.orEmpty()), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            else Text(t(navbatSababi(n.holat, n.sabab)), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.tertiary)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (n.rad) OutlinedButton(onClick = { vm.qayta(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Qayta yuborish")) }
                TextButton(onClick = { vm.ochir(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Bekor qilish"), color = MaterialTheme.colorScheme.error) }
            }
        }
    }
}

@Composable
private fun BerishFormasi(ui: OmborAsbobUi, t: (String) -> String, bugun: String, onYop: () -> Unit, onYoz: (Berish) -> Unit) {
    var b by remember { mutableStateOf(Berish(sana = bugun)) }
    var qidir by rememberSaveable { mutableStateOf("") }
    val hammasi = ui.asboblar.orEmpty()
    // What is already ticked stays on top while searching for the next one.
    val beriladi = hammasi.filter { it.id in b.soni } + asbobQidir(hammasi, qidir).filter { it.id !in b.soni && it.omborda > 0 }
    val xodimlar = ui.kimda?.xodimlar.orEmpty()
    val sabab = berishSababi(b, hammasi, bugun)
    BackHandler(onBack = onYop)
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        WorkTopBar(t("Asbob berish"), onYop)
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item(key = "kimga") {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    uz.anncorp.qurai.ui.components.QSelect(xodimlar.firstOrNull { it.kadrId == b.kadrId }, xodimlar, { x -> x.ism + (x.lavozim?.let { " — $it" } ?: "") }, { b = b.copy(kadrId = it.kadrId) }, Modifier.fillMaxWidth(), placeholder = t("Tanlang"), title = t("Kimga"), fill = true)
                    if (ui.kimda != null && xodimlar.isEmpty()) Text(t("Ishlayotgan xodim yo‘q. Xodimni avval «Kadrlar» bo‘limida qo‘shing."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.tertiary)
                    ObjectDropdown(ui.obyektlar, b.obyektId, t("Obyekt"), { b = b.copy(obyektId = it) }, allLabel = t("Obyekt ko‘rsatilmasin"))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(b.sana, { b = b.copy(sana = it.trim()) }, label = { Text(t("Berilgan kun")) }, singleLine = true, modifier = Modifier.weight(1f))
                        OutlinedTextField(b.muddat, { b = b.copy(muddat = it.trim()) }, label = { Text(t("Qaytarish kuni (ixtiyoriy)")) }, placeholder = { Text("2027-01-31") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                    OutlinedTextField(qidir, { qidir = it }, placeholder = { Text(t("Asbob nomi yoki raqami…")) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            }
            if (beriladi.isEmpty()) item(key = "yoq") { Text(t("Omborda beriladigan asbob topilmadi."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            items(beriladi, key = { it.id }) { a ->
                val soni = b.soni[a.id]
                val mumkin = a.qiyoslashOtgan != true || soni != null
                fun almash() { if (mumkin) b = b.copy(soni = if (soni != null) b.soni - a.id else b.soni + (a.id to if (a.donalab) "1" else "")) }
                WorkCard {
                    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(enabled = mumkin) { almash() }.padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(soni != null, { almash() }, enabled = mumkin)
                        Column(Modifier.weight(1f)) {
                            Text(a.toliqNom, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                            if (!a.donalab) Text(t("omborda") + ": ${a.omborda} ${a.birlik}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            if (a.qiyoslashOtgan == true) Text(t("Qiyoslash muddati o‘tgan asbob berilmaydi."), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.error)
                        }
                        if (soni != null && !a.donalab) OutlinedTextField(soni, { b = b.copy(soni = b.soni + (a.id to it)) }, label = { Text(t("Nechta")) }, singleLine = true, isError = soni.isNotEmpty() && (butunSon(soni) ?: Int.MAX_VALUE) > a.omborda,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.width(110.dp))
                    }
                }
            }
        }
        YozishPaneli(sabab, t, t("Berish")) { onYoz(b) }
    }
}

@Composable
private fun QaytarishFormasi(lotlar: List<AsbobQolda>, t: (String) -> String, onYop: () -> Unit, onYoz: (Map<String, QaytarishSatri>) -> Unit) {
    var m by remember { mutableStateOf(lotlar.associate { it.kalit to QaytarishSatri(lotlar.size == 1, it.soni.toString()) }) }
    val sabab = qaytarishSababi(lotlar, m)
    BackHandler(onBack = onYop)
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        WorkTopBar(t("Qaytarishni qabul qilish"), onYop)
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item(key = "kim") { Text(lotlar.first().ism, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface) }
            items(lotlar, key = { it.kalit }) { q ->
                val x = m[q.kalit] ?: QaytarishSatri(false, q.soni.toString())
                fun oz(n: QaytarishSatri) { m = m + (q.kalit to n) }
                WorkCard {
                    Column(Modifier.padding(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { oz(x.copy(olindi = !x.olindi)) }, verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(x.olindi, { oz(x.copy(olindi = it)) })
                            Column(Modifier.weight(1f)) {
                                Text(q.toliqNom, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                                Text("${q.soni} ${q.birlik}" + (q.obyekt?.let { " · $it" } ?: ""), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (x.olindi && q.soni > 1) OutlinedTextField(x.soni, { oz(x.copy(soni = it)) }, label = { Text(t("Nechta")) }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.width(110.dp))
                        }
                        if (x.olindi) {
                            ChipRow { QAYTARISH_HOLATLARI.forEach { (k, v) -> FilterChip(selected = x.holat == k, onClick = { oz(x.copy(holat = k)) }, label = { Text(t(v)) }, modifier = Modifier.heightIn(min = 48.dp)) } }
                            if (x.holat != "yaroqli") OutlinedTextField(x.sabab, { oz(x.copy(sabab = it.take(500))) }, label = { Text(t("Nima bo‘ldi? (majburiy)")) }, modifier = Modifier.fillMaxWidth())
                        }
                    }
                }
            }
        }
        YozishPaneli(sabab, t, t("Qabul qilish")) { onYoz(m) }
    }
}

@Composable
private fun YozishPaneli(sabab: String?, t: (String) -> String, nom: String, onYoz: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surfaceContainer) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            sabab?.let { Text(t(it), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            Button(onClick = onYoz, enabled = sabab == null, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp)) { Text(nom, style = MaterialTheme.typography.titleMedium) }
        }
    }
}
