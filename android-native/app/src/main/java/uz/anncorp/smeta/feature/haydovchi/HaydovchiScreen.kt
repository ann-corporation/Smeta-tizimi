package uz.anncorp.smeta.feature.haydovchi

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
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
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.core.ui.CenterMessage
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.home.brauzerdaOch
import uz.anncorp.smeta.feature.hub.uiLang
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

/*
 * Driver workplace (site: /admin/haydovchi). Reads `profil` + `reys` and writes `qadam` / `bekor` through /api/yuk-tashish with the same
 * operation ids discipline as the site. Every write goes through the app's durable outbox first (Room + WorkManager), so a step pressed without
 * network stays on the phone, is marked «yuborilmagan» and is sent when the network is back, once (deterministic operation id).
 * Delivery (photo + signature) and odometer / fuel do not exist on the site's driver page and are not invented here.
 */

private val DRIVER_BUTTON = 64.dp

data class HaydovchiUi(
    val profil: YtProfilJavob? = null, val reyslar: List<YtReys>? = null, val navbat: List<YtNavbat> = emptyList(),
    val syncing: Boolean = true, val failed: Boolean = false, val offline: Boolean = false,
)

@HiltViewModel
class HaydovchiViewModel @Inject constructor(
    private val api: BffApi, private val db: AppDb, private val outbox: OutboxRepository, private val processor: OutboxProcessor, private val json: Json,
) : ViewModel() {
    private val st = MutableStateFlow(HaydovchiUi())
    private val navbatFlow = outbox.active.map { l -> l.mapNotNull { navbatdan(it.id, it.kind, it.payloadJson, it.state, it.lastError) } }
    val state: StateFlow<HaydovchiUi> = combine(st, navbatFlow) { s, n -> s.copy(navbat = n) }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), HaydovchiUi())
    val bff: BffApi get() = api

    init { refresh() }

    fun refresh() {
        viewModelScope.launch {
            st.value = st.value.copy(syncing = true)
            val p = api.bff(YT_PATH, "POST", profilBody())
            val r = api.bff(YT_PATH, "POST", reysBody())
            if (p.networkError || r.networkError) {
                // No network: show what the phone saw last (marked offline); queued steps are overlaid from the outbox.
                val cp = db.meta().get(KEY_PROFIL)?.let { parseProfil(json.parseToJsonElement(it)) }
                val cr = db.meta().get(KEY_REYS)?.let { parseReys(json.parseToJsonElement(it)) }
                st.value = st.value.copy(profil = cp, reyslar = cr, syncing = false, failed = cp == null || cr == null, offline = true)
                return@launch
            }
            val pp = if (p.ok) parseProfil(p.body) else null
            val rr = if (r.ok) parseReys(r.body) else null
            if (pp == null || (pp.profil != null && rr == null)) { st.value = st.value.copy(syncing = false, failed = true, offline = false); return@launch }
            db.meta().put(MetaEntity(KEY_PROFIL, p.body.toString()))
            if (r.ok && rr != null) db.meta().put(MetaEntity(KEY_REYS, r.body.toString()))
            st.value = st.value.copy(profil = pp, reyslar = rr ?: emptyList(), syncing = false, failed = false, offline = false)
        }
    }

    private fun enqueue(id: String, body: kotlinx.serialization.json.JsonObject) {
        viewModelScope.launch {
            // Same id = same write: a second press / restart is ignored by the outbox (insertIgnore) and recognised by the server.
            outbox.enqueue(OutboxEntity(id, KIND_YT, body.toString(), 0L, "", 1, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
            runCatching { processor.drain() }
            refresh()
        }
    }

    /** One press on the big button: validated by the pure rules first (order, duplicates, web-only delivery). */
    fun qadam(reys: YtReys) {
        val (keyingi, rad) = qadamTekshir(reys, state.value.navbat)
        if (keyingi == null || rad != null) return
        enqueue(qadamOperationId(reys.id, keyingi), qadamBody(reys.id, keyingi))
    }

    fun bekor(reys: YtReys, sabab: String) {
        if (!bekorMumkin(reys, state.value.navbat) || !bekorTekshir(sabab)) return
        enqueue(bekorOperationId(reys.id), bekorBody(reys.id, sabab))
    }

    fun qayta(id: String) { viewModelScope.launch { outbox.retry(id); runCatching { processor.drain() }; refresh() } }
    fun ochir(id: String) { viewModelScope.launch { outbox.delete(id); refresh() } }

    suspend fun saytUrl(): String = SuhbatYol.imzoliUrl(api, QobiqIlova.biletYol("haydovchi"), QobiqIlova.vebYol("haydovchi"), BuildConfig.API_BASE_URL)

    private companion object { const val KEY_PROFIL = "yt_profil"; const val KEY_REYS = "yt_reys" }
}

@Composable
private fun qadamNomi(q: String): String = stringResource(when (q) {
    "keldi" -> R.string.hd_s_keldi; "yuklandi" -> R.string.hd_s_yuklandi; "yolda" -> R.string.hd_s_yolda; "yetkazdi" -> R.string.hd_s_yetkazdi; else -> R.string.hd_s_bron
})

@Composable
private fun tugmaMatni(q: String): String = stringResource(when (q) { "keldi" -> R.string.hd_step_keldi; "yuklandi" -> R.string.hd_step_yuklandi; else -> R.string.hd_step_yolda })

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun HaydovchiScreen(onBack: () -> Unit, vm: HaydovchiViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val lang = remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    val bugun = remember { LocalDate.now(ZoneId.of("Asia/Tashkent")).toString() }
    val openWeb: () -> Unit = { scope.launch { runCatching { vm.saytUrl() }.getOrNull()?.let { ctx.brauzerdaOch(it) } } }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(stringResource(R.string.mod_haydovchi), onBack)
        val reyslar = ui.reyslar
        when {
            reyslar == null && ui.syncing -> SkeletonList(3)
            ui.failed || (reyslar == null && ui.profil == null) -> EmptyState(Icons.Filled.Warning, stringResource(R.string.err_server), stringResource(R.string.err_network), stringResource(R.string.retry)) { vm.refresh() }
            ui.profil?.profil == null -> CenterMessage(null, stringResource(R.string.hd_no_profile), null, stringResource(R.string.hd_open_web)) { openWeb() }
            else -> {
                val today = bugungiReyslar(reyslar.orEmpty(), bugun)
                PullToRefreshBox(isRefreshing = ui.syncing, onRefresh = vm::refresh, modifier = Modifier.fillMaxSize()) {
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        item { Text(stringResource(R.string.hd_today) + " (${today.size})", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface) }
                        if (ui.offline) item { Text(stringResource(R.string.err_network), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        if (today.isEmpty()) item { Text(stringResource(R.string.hd_empty), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        items(today, key = { it.id }) { r -> ReysCard(r, ui.navbat, lang, vm, openWeb) }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReysCard(r: YtReys, navbat: List<YtNavbat>, lang: Lang, vm: HaydovchiViewModel, openWeb: () -> Unit) {
    val own = navbat.filter { it.bronId == r.id }
    val joriy = korinadiganQadam(r, navbat)
    val (keyingi, rad) = qadamTekshir(r, navbat)
    var sabab by rememberSaveable(r.id) { mutableStateOf<String?>(null) }
    WorkCard {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(r.yuk, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
            Text((r.aNom ?: "—") + " → " + (r.bNom ?: "—"), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
            // Price as the server gave it (excl. VAT); unknown stays unknown, never 0.
            Text(r.narx?.let { stringResource(R.string.hd_price, uz.anncorp.smeta.core.data.formatMoney(it)) } ?: stringResource(R.string.hd_price_unknown), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(stringResource(R.string.hd_step_now, qadamNomi(joriy)), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
            if (!r.faol) Text(stringResource(R.string.hd_delivered), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
            if (own.any { it.yuborilmagan() }) {
                Text(stringResource(R.string.hd_unsent), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.error)
                Text(stringResource(R.string.hd_unsent_hint), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (bekorKutilmoqda(r, navbat)) Text(stringResource(R.string.hd_cancelling), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.error)
            own.filter { it.radEtilgan() }.forEach { n ->
                Text(stringResource(R.string.hd_rejected, SiteI18n.t(ytXatoKaliti(n.xato), lang)), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { vm.qayta(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_retry)) }
                    TextButton(onClick = { vm.ochir(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_discard), color = MaterialTheme.colorScheme.error) }
                }
            }
            when {
                keyingi != null && rad == null -> Button(onClick = { vm.qadam(r) }, modifier = Modifier.fillMaxWidth().heightIn(min = DRIVER_BUTTON)) { Text(tugmaMatni(keyingi), style = MaterialTheme.typography.titleMedium) }
                rad == QadamRad.SaytdaYakunlash -> {
                    Text(stringResource(R.string.hd_finish_web), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                    Button(onClick = openWeb, modifier = Modifier.fillMaxWidth().heightIn(min = DRIVER_BUTTON)) { Text(stringResource(R.string.hd_open_web), style = MaterialTheme.typography.titleMedium) }
                }
                else -> Unit
            }
            if (bekorMumkin(r, navbat)) {
                Text(stringResource(R.string.hd_cancel_reason), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                uz.anncorp.smeta.core.ui.ChipRow { YT_BEKOR_SABAB.forEach { s -> FilterChip(selected = sabab == s, onClick = { sabab = s }, label = { Text(SiteI18n.t(s, lang)) }) } }
                OutlinedButton(onClick = { sabab?.let { vm.bekor(r, it) } }, enabled = sabab != null, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_cancel)) }
            }
        }
    }
}
