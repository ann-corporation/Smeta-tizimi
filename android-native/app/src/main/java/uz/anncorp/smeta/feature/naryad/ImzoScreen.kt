package uz.anncorp.smeta.feature.naryad

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.SyncResult
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.SESSIYA_KIM
import uz.anncorp.smeta.core.data.egaBilan
import uz.anncorp.smeta.core.data.navbatSababi
import uz.anncorp.smeta.core.data.syncFailure
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.fakt.ABC_KAT_NOMI
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.ombor.formatQty
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/*
 * «Your signature is needed» (site: UstaImzo on «Bugun»): the master and the brigade leader sign the reported volumes of finished work orders.
 * The last list per object is kept on the phone, so the screen opens and signs without network; the signature waits in the outbox and carries the
 * version the person saw. If the volumes changed meanwhile the server refuses it, the reason stays on the card and the new volumes are signed.
 */

/** One read + cache of the signatures of an object: this screen and the foreman's work-order card use the same copy. */
@Singleton
class ImzoRepository @Inject constructor(private val api: BffApi, private val db: AppDb, private val outbox: OutboxRepository) {
    private fun key(cid: Long, oid: Long) = "imzo:$cid:$oid"

    private fun oqi(s: String?): ImzoRoyxat? = s?.let { runCatching { parseImzoRoyxat(Json.parseToJsonElement(it)) }.getOrNull() }

    fun observe(companyId: Long, obyektId: Long): Flow<ImzoRoyxat?> = db.meta().observe(key(companyId, obyektId)).map(::oqi)

    /** object id -> last list, for every object of the company read so far. */
    fun hammasi(companyId: Long): Flow<Map<Long, ImzoRoyxat>> = db.meta().observePrefix("imzo:$companyId:").map { l ->
        l.mapNotNull { m -> oqi(m.value)?.let { (m.key.substringAfterLast(':').toLongOrNull() ?: return@mapNotNull null) to it } }.toMap()
    }

    suspend fun refresh(companyId: Long, obyektId: Long): SyncResult {
        val r = api.bff("/api/sb", "POST", imzoOlBody(companyId, obyektId))
        if (!r.ok) return r.syncFailure()
        if (parseImzoRoyxat(r.body) == null) return SyncResult.Failed("BAD_SHAPE")
        db.meta().put(MetaEntity(key(companyId, obyektId), r.body.toString()))
        return SyncResult.Ok
    }

    val navbat: Flow<List<ImzoNavbat>> = combine(outbox.active, outbox.recentDone) { a, d -> (a + d).mapNotNull { imzoNavbatdan(it.id, it.kind, it.payloadJson, it.state, it.info, it.lastError) } }

    private val bosish = Mutex()

    /** Returns the queue id. A second tap finds the first one's entry (lock) and adds nothing. A refused earlier try of the same signature is replaced, one that still waits is left alone (null). */
    suspend fun imzola(companyId: Long, obyektId: Long, obyektNom: String, orin: String, k: ImzoKutilgan): String? = bosish.withLock {
        val hozir = navbat.first().filter { it.naryadId == k.naryad.id && it.orin == orin }
        if (hozir.any { it.kutmoqda || (it.yetdi && it.versiya == k.naryad.versiya && !k.qayta) }) return null
        hozir.filter { it.rad }.forEach { outbox.delete(it.id) }
        val op = UUID.randomUUID().toString()
        outbox.enqueue(OutboxEntity(op, AMAL_NARYAD_IMZO, egaBilan(imzoPayload(companyId, k.naryad.id, orin, k.naryad.versiya, op), db.meta().get(SESSIYA_KIM)?.toLongOrNull()).toString(), obyektId, "№ ${k.naryad.raqam} · $obyektNom", 1, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
        op
    }
}

data class ImzoGuruh(val obyektId: Long, val nom: String, val qatorlar: List<ImzoKutilgan>)

data class ImzoUi(
    val orin: String? = null, val guruhlar: List<ImzoGuruh> = emptyList(), val yuklanmoqda: Boolean = true, val oflayn: Boolean = false,
    /** Objects whose list has never been read on this phone: «nothing to sign» is not claimed for them. */ val oqilmagan: Int = 0, val obyektYoq: Boolean = false,
    val natija: String? = null,
) { val soni get() = guruhlar.sumOf { imzoSoni(it.qatorlar) } }

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class ImzoViewModel @Inject constructor(private val repo: ImzoRepository, private val objects: ObjectsRepository, private val processor: OutboxProcessor, private val outbox: OutboxRepository, private val ctx: WorkContext) : ViewModel() {
    private data class Yuk(val yuklanmoqda: Boolean = true, val oflayn: Boolean = false, val natija: String? = null)
    private val yuk = MutableStateFlow(Yuk())

    val state: StateFlow<ImzoUi> = ctx.current.flatMapLatest { w ->
        val orin = imzoOrni(w?.rol)
        if (w == null || orin == null) flowOf(ImzoUi(yuklanmoqda = false))
        else combine(objects.observe(w.companyId), repo.hammasi(w.companyId), repo.navbat, yuk) { obs, bor, nav, y ->
            ImzoUi(
                orin, obs.mapNotNull { o -> bor[o.id]?.let { imzoKutilgan(it, orin, nav) }?.takeIf { it.isNotEmpty() }?.let { ImzoGuruh(o.id, o.nom, it) } },
                y.yuklanmoqda, y.oflayn, obs.count { bor[it.id]?.naryadlar == null }, obs.isEmpty(), y.natija,
            )
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), ImzoUi())

    init {
        viewModelScope.launch { ctx.current.collect { if (it != null) load() } }
        // The background worker delivered or lost one: the list is read again.
        viewModelScope.launch { repo.navbat.map { l -> l.count { it.yetdi } }.distinctUntilChanged().drop(1).collect { load() } }
    }

    fun load() {
        val w = ctx.current.value ?: return
        if (imzoOrni(w.rol) == null) return
        viewModelScope.launch {
            yuk.value = yuk.value.copy(yuklanmoqda = true)
            // Pulling the list down also tries what is waiting, the person need not wait for the background worker.
            if (repo.navbat.first().any { it.kutmoqda }) runCatching { processor.drain() }
            objects.refresh(w.companyId)
            var oflayn = false
            for (qism in objects.observe(w.companyId).first().chunked(4)) {
                val r = coroutineScope { qism.map { o -> async { repo.refresh(w.companyId, o.id) } }.awaitAll() }
                if (r.any { it == SyncResult.Offline }) { oflayn = true; break }
            }
            yuk.value = yuk.value.copy(yuklanmoqda = false, oflayn = oflayn)
        }
    }

    fun imzola(g: ImzoGuruh, k: ImzoKutilgan) {
        val w = ctx.current.value ?: return
        val orin = imzoOrni(w.rol) ?: return
        viewModelScope.launch {
            val op = repo.imzola(w.companyId, g.obyektId, g.nom, orin, k) ?: return@launch
            runCatching { processor.drain() }
            yuk.value = yuk.value.copy(natija = when (outbox.get(op)?.state) {
                OutboxState.DONE, null -> "Imzolandi"
                OutboxState.FAILED -> null
                else -> outbox.get(op).let { navbatSababi(it?.state, it?.lastError) }
            })
            // Refused because the volumes changed: the new volumes are read at once, so the next tap signs what is on the screen.
            if (outbox.get(op)?.state == OutboxState.FAILED) repo.refresh(w.companyId, g.obyektId)
        }
    }

    fun bekor(id: String) { viewModelScope.launch { outbox.delete(id) } }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ImzoScreen(onBack: () -> Unit, vm: ImzoViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val til = LocalConfiguration.current.locales[0].language
    val t: (String) -> String = { SiteI18n.t(it, til) }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(t("Naryad imzolari"), onBack)
        when {
            ui.guruhlar.isEmpty() && ui.yuklanmoqda -> SkeletonList(3)
            ui.orin == null -> EmptyState(Icons.Filled.Warning, t("Bu amal uchun huquqingiz yo‘q."))
            ui.guruhlar.isEmpty() && (ui.oqilmagan > 0 || ui.obyektYoq) -> EmptyState(Icons.Filled.Warning, t("Imzo ro‘yxati ochilmadi."), t("Imzo kutayotgan naryad bo‘lishi mumkin. Internet borida yana urinib ko‘ring."), t("Qayta urinish")) { vm.load() }
            else -> PullToRefreshBox(isRefreshing = ui.yuklanmoqda, onRefresh = vm::load, modifier = Modifier.weight(1f)) {
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (ui.oflayn) item(key = "oflayn") { Text(t("Oflayn"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary) }
                    ui.natija?.let { n -> item(key = "natija") { Text(t(n), style = MaterialTheme.typography.bodyMedium, color = if (n == "Imzolandi") MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.tertiary) } }
                    if (ui.guruhlar.isEmpty()) item(key = "yoq") { EmptyState(Icons.Filled.CheckCircle, t("Imzongizni kutayotgan naryad yo‘q.")) }
                    // A partial read is said aloud: «three to sign» must not look like the whole list.
                    if (ui.guruhlar.isNotEmpty() && ui.oqilmagan > 0) item(key = "qisman") { Text(t("Ba’zi obyektlar ro‘yxati ochilmadi: u yerda ham imzo kutilayotgan bo‘lishi mumkin."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.tertiary) }
                    ui.guruhlar.forEach { g ->
                        item(key = "o${g.obyektId}") { Text(g.nom, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        items(g.qatorlar, key = { it.naryad.id }) { k -> ImzoKarta(k, t, onImzo = { vm.imzola(g, k) }, onBekor = vm::bekor) }
                    }
                }
            }
        }
    }
}

@Composable
private fun ImzoKarta(k: ImzoKutilgan, t: (String) -> String, onImzo: () -> Unit, onBekor: (String) -> Unit) {
    val n = k.naryad
    val nav = k.navbat
    WorkCard {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(n.ishlar ?: t("Naryad"), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
            n.satrlar.forEach { s ->
                Text(
                    (if (n.satrlar.size > 1) s.nom + ": " else "") + formatQty(s.hajm) + " " + s.birlik.orEmpty() + (s.kat?.takeIf { it != "ЧЕЛ" }?.let { " · " + t(ABC_KAT_NOMI[it] ?: it) }.orEmpty()),
                    style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface,
                )
            }
            Text("№ ${n.raqam} · " + (n.brigada ?: n.ustaNom), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (k.qayta && nav?.kutmoqda != true) Text(t("Siz imzolagandan keyin hajm yoki narx o‘zgargan: qayta imzolang."), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.tertiary)
            if (nav?.rad == true) Text(t("Rad etildi") + ": " + (imzoXatoKaliti(nav.kod)?.let(t) ?: nav.sabab.orEmpty()), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            if (nav?.kutmoqda == true) {
                Text(t("Imzoyingiz navbatda.") + " " + t(navbatSababi(nav.holat, nav.sabab)), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.tertiary)
                TextButton(onClick = { onBekor(nav.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(t("Bekor qilish")) }
            } else Button(onClick = onImzo, modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp)) { Text(t("Imzolayman"), style = MaterialTheme.typography.titleMedium) }
        }
    }
}
