package uz.anncorp.smeta.feature.svod

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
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
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import androidx.compose.foundation.layout.imePadding
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.svod.SvodDsForma
import uz.anncorp.qurai.ui.svod.SvodForma
import uz.anncorp.qurai.ui.svod.SvodLoyiha
import uz.anncorp.qurai.ui.svod.SvodObyekt
import uz.anncorp.qurai.ui.svod.SvodShartnomaForma
import uz.anncorp.qurai.ui.svod.SvodTomon
import uz.anncorp.qurai.ui.svod.SvodYozCtx
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.DsShakl
import uz.anncorp.smeta.core.data.LiniyaObyekt
import uz.anncorp.smeta.core.data.LiniyaShartnoma
import uz.anncorp.smeta.core.data.ShartnomaShakl
import uz.anncorp.smeta.core.data.SvodYozNatija
import uz.anncorp.smeta.core.data.SvodYozRepository
import uz.anncorp.smeta.core.data.TomonShakl
import uz.anncorp.smeta.core.data.dsShaklXato
import uz.anncorp.smeta.core.data.obyektTanlashMumkin
import uz.anncorp.smeta.core.data.shartnomaShaklQur
import uz.anncorp.smeta.core.data.shartnomaShaklXatolari
import uz.anncorp.smeta.core.data.svodXatoMatni
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.hub.uiLang
import java.util.UUID
import uz.anncorp.smeta.core.data.Liniya
import uz.anncorp.smeta.core.data.SummaManba
import uz.anncorp.smeta.core.data.SvodQator
import uz.anncorp.smeta.core.data.SvodRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.filterSvod
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.liniyaDaraxt
import uz.anncorp.smeta.core.data.shartnomasizObyektlar
import uz.anncorp.smeta.core.data.sotuvF3lar
import uz.anncorp.smeta.core.data.svodQatorlar
import uz.anncorp.smeta.core.ui.CenterMessage
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.TouchTarget
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import javax.inject.Inject

/*
 * «Shartnoma svodi» (site: Shartnomalar va tomonlar). Read-only, same /api/sb reads as the site and Windows (SvodRepository in :shared): the contract / F-3 / paid / debt
 * figures are the server's, an unknown one is a dash (never 0). Adding / editing a contract stays on the website.
 */

data class SvodUi(val loaded: SvodRepository.Yuk.Ok? = null, val syncing: Boolean = true, val failed: SvodRepository.Yuk? = null, val noCompany: Boolean = false)

@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class SvodViewModel @Inject constructor(api: BffApi, private val ctx: WorkContext) : ViewModel() {
    private val repo = SvodRepository(api)
    private val yoz = SvodYozRepository(api)
    suspend fun shartnomaSaqla(s: ShartnomaShakl): SvodYozNatija =
        ctx.current.value?.let { yoz.shartnomaSaqla(it.companyId, s, UUID.randomUUID().toString()) } ?: SvodYozNatija.Xato("NO_COMPANY", null)
    suspend fun dsQosh(shartnomaId: Long, d: DsShakl): SvodYozNatija =
        ctx.current.value?.let { yoz.dsQosh(it.companyId, shartnomaId, d, UUID.randomUUID().toString()) } ?: SvodYozNatija.Xato("NO_COMPANY", null)
    private data class Sync(val syncing: Boolean = true, val ok: SvodRepository.Yuk.Ok? = null, val failed: SvodRepository.Yuk? = null)
    private val sync = MutableStateFlow(Sync())

    val state: StateFlow<SvodUi> = combine(sync, ctx.current) { s, w -> SvodUi(s.ok, s.syncing, s.failed, w == null) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), SvodUi())

    init { viewModelScope.launch { ctx.current.collect { if (it != null) refresh() } } }

    fun refresh() {
        val w = ctx.current.value ?: return
        viewModelScope.launch {
            sync.value = sync.value.copy(syncing = true)
            when (val r = repo.yukla(w.companyId)) {
                is SvodRepository.Yuk.Ok -> sync.value = Sync(false, r, null)
                else -> sync.value = Sync(false, sync.value.ok, r)
            }
        }
    }
}

@Composable
private fun summaText(q: SvodQator): String = formatMoney(q.joriy.summa) + if (q.joriy.manba == SummaManba.DS) "  (" + stringResource(R.string.na1_svod_ds_tag) + ")" else ""

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SvodScreen(onBack: () -> Unit, vm: SvodViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    var openId by rememberSaveable { mutableStateOf<Long?>(null) }
    var forma by remember { mutableStateOf<SvodForma?>(null) }
    var dsUchun by remember { mutableStateOf<LiniyaShartnoma?>(null) }
    val lang = remember { uiLang() }
    val yctx = ui.loaded?.liniya?.let { l -> remember(l, dsUchun) { yozCtx(vm, l, dsUchun?.id, lang) } }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(stringResource(R.string.na1_mod_svod), { if (forma != null || dsUchun != null) { forma = null; dsUchun = null } else onBack() })
        val ok = ui.loaded
        val dsSh = dsUchun
        when {
            yctx != null && (forma != null || dsSh != null) -> Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
                if (dsSh != null) SvodDsForma("№ ${dsSh.raqam}", yctx, { dsUchun = null; vm.refresh() }, { dsUchun = null })
                else SvodShartnomaForma(forma!!, yctx, { forma = null; vm.refresh() }, { forma = null })
            }
            ui.noCompany -> CenterMessage(null, stringResource(R.string.workplace_none), stringResource(R.string.workplace_none_hint))
            ok == null && ui.syncing -> SkeletonList(4)
            ok == null -> when (ui.failed) {
                is SvodRepository.Yuk.Taqiq -> EmptyState(Icons.Filled.Lock, stringResource(R.string.rb_forbidden), stringResource(R.string.f2_forbidden_body))
                else -> EmptyState(Icons.Filled.Warning, stringResource(R.string.err_server), stringResource(R.string.err_network), stringResource(R.string.retry)) { vm.refresh() }
            }
            else -> {
                val l: Liniya = ok.liniya
                val rows = remember(ok, query) { svodQatorlar(l, ok.svod, ok.qarzlar) }
                val tree = remember(ok, query) { filterSvod(liniyaDaraxt(l), l, query) }
                val noMain = remember(l) { shartnomasizObyektlar(l) }
                PullToRefreshBox(isRefreshing = ui.syncing, onRefresh = vm::refresh, modifier = Modifier.fillMaxSize()) {
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item { OutlinedTextField(query, { query = it }, label = { Text(stringResource(R.string.na1_svod_search)) }, singleLine = true, modifier = Modifier.fillMaxWidth()) }
                        item { Button(onClick = { forma = shartnomaShaklQur(null).uiga() }, modifier = Modifier.fillMaxWidth().heightIn(min = TouchTarget)) { Text(SiteI18n.t("Shartnoma qo'shish", lang)) } }
                        if (ok.svod == null) item { Text(stringResource(R.string.na1_svod_chain_missing), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary) }
                        if (noMain.isNotEmpty()) item { Text(stringResource(R.string.na1_svod_no_object_contract, noMain.joinToString(", ") { it.nom }), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary) }
                        if (tree.all { it.shartnomalar.isEmpty() }) item { Text(stringResource(R.string.na1_svod_empty), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        tree.forEach { t ->
                            if (t.shartnomalar.isNotEmpty()) item(key = "p${t.id}") { Text(t.nom, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(top = 6.dp)) }
                            items(t.shartnomalar, key = { it.id }) { s -> rows[s.id]?.let { q -> ContractCard(q) { openId = s.id } } }
                        }
                    }
                }
            }
        }
    }
    val sel = ui.loaded?.let { svodQatorlar(it.liniya, it.svod, it.qarzlar)[openId] }
    if (sel != null) ModalBottomSheet(onDismissRequest = { openId = null }) {
        Row(Modifier.padding(horizontal = 20.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { forma = shartnomaShaklQur(sel.shartnoma).uiga(); openId = null }) { Text(SiteI18n.t("Tahrirlash", lang)) }
            OutlinedButton(onClick = { dsUchun = sel.shartnoma; openId = null }) { Text(SiteI18n.t("DS qo'shish", lang)) }
        }
        ContractSheet(sel, ui.loaded!!.liniya.obyektlar.associate { it.id to it.nom })
    }
}

private fun SvodForma.shaklga() = ShartnomaShakl(
    id, versiya, loyihaId, raqam, nom, turi, asosiy, summaBezNds, nds, jamiNdsBilan, izoh, tomonlar.map { TomonShakl(it.rol, it.nom, it.inn, it.ref as? JsonObject) }, obyektlar,
)
private fun ShartnomaShakl.uiga() = SvodForma(
    id, versiya, loyihaId, raqam, nom, turi, asosiy, summaBezNds, nds, jamiNdsBilan, izoh, tomonlar.map { SvodTomon(it.rol, it.nom, it.inn, it.extra) }, obyektlar,
)

/** Same write layer as Windows: :shared [SvodYozRepository] (site bodies of `shartnoma_saqla_v2` / `sverka_yozuv_v1`); returns null on success, else the translated error. */
private fun yozCtx(vm: SvodViewModel, l: Liniya, dsId: Long?, lang: String): SvodYozCtx {
    val t: (String) -> String = { SiteI18n.t(it, lang) }
    fun SvodYozNatija.xato(): String? = when (this) { is SvodYozNatija.Saqlandi -> null; is SvodYozNatija.Xato -> svodXatoMatni(this, t) }
    return SvodYozCtx(
        t = t,
        loyihalar = l.loyihalar.map { SvodLoyiha(it.id, it.nom) },
        obyektlar = l.obyektlar.map { SvodObyekt(it.id, it.nom, it.loyihaId, it.asosiyShartnomaId) },
        xatolar = { shartnomaShaklXatolari(it.shaklga()) },
        mumkin = { f, o -> obyektTanlashMumkin(LiniyaObyekt(o.id, o.nom, o.loyihaId, o.asosiyShartnomaId), f.shaklga()) },
        saqla = { f -> vm.shartnomaSaqla(f.shaklga()).xato() },
        dsXato = { d -> dsShaklXato(DsShakl(d.sana, d.raqam, d.jamiNdsBilan, d.izoh)) },
        dsSaqla = { d -> if (dsId == null) null else vm.dsQosh(dsId, DsShakl(d.sana, d.raqam, d.jamiNdsBilan, d.izoh)).xato() },
    )
}

@Composable
private fun ContractCard(q: SvodQator, onClick: () -> Unit) {
    val s = q.shartnoma
    WorkCard(onClick = onClick, modifier = Modifier.heightIn(min = TouchTarget)) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(stringResource(R.string.na1_svod_contract_no, s.raqam) + (s.nom?.let { "  ·  $it" } ?: ""), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
                Text(
                    (if (s.asosiy) stringResource(R.string.na1_svod_main) else s.turi ?: stringResource(R.string.na1_svod_extra)) + s.tomonlar.firstOrNull { it.nom.isNotBlank() }?.let { "  ·  " + it.nom }.orEmpty(),
                    style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1,
                )
                Text(summaText(q), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                q.qarz?.let { d -> Text(stringResource(R.string.p8_dq_debt) + ": " + formatMoney(d.debt), style = MaterialTheme.typography.labelMedium, color = if ((d.debt ?: 0.0) > 0) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            androidx.compose.material3.Icon(Icons.Filled.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun Line(label: String, value: String, strong: Boolean = false) {
    Row(Modifier.fillMaxWidth().heightIn(min = 32.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
        Text(value, style = if (strong) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
private fun Head(text: String) = Text(text, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(top = 8.dp))

@Composable
private fun Row1(text: String) = Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)

@Composable
private fun ContractSheet(q: SvodQator, objNames: Map<Long, String>) {
    val s = q.shartnoma
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(stringResource(R.string.na1_svod_contract_no, s.raqam) + (s.nom?.let { "  ·  $it" } ?: ""), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
        Text(if (s.asosiy) stringResource(R.string.na1_svod_main) else s.turi ?: stringResource(R.string.na1_svod_extra), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Line(stringResource(R.string.na1_svod_sum_excl), formatMoney(s.summaBezNds))
        Line(stringResource(R.string.na1_svod_vat), formatMoney(s.nds))
        Line(stringResource(R.string.na1_svod_sum_incl), formatMoney(s.jamiNdsBilan))
        Line(stringResource(R.string.na1_svod_current), summaText(q), strong = true)
        q.qarz?.let { d ->
            Line(stringResource(R.string.p8_dq_f3), formatMoney(d.f3Sale)); Line(stringResource(R.string.rb_paid), formatMoney(d.paid)); Line(stringResource(R.string.p8_dq_debt), formatMoney(d.debt), strong = true)
        }
        Head(stringResource(R.string.na1_svod_parties))
        if (s.tomonlar.isEmpty()) Row1(stringResource(R.string.na1_svod_no_parties))
        s.tomonlar.forEach { Row1(it.rol + ": " + it.nom + (it.inn?.let { i -> " ($i)" } ?: "")) }
        Head(stringResource(R.string.na1_svod_objects))
        if (s.obyektlar.isEmpty()) Row1(stringResource(R.string.na1_svod_none))
        s.obyektlar.forEach { Row1(objNames[it] ?: "#$it") }
        val sv = q.svod
        if (sv == null) Text(stringResource(R.string.na1_svod_chain_missing), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
        else {
            Head(stringResource(R.string.na1_svod_ds))
            if (sv.ds.isEmpty()) Row1(stringResource(R.string.na1_svod_none))
            sv.ds.forEach { Row1("№ ${it.raqam ?: "—"}  ·  ${formatDate(it.sana)}  ·  ${formatMoney(it.jamiNdsBilan)}") }
            Head(stringResource(R.string.na1_svod_f2))
            if (sv.f2.isEmpty()) Row1(stringResource(R.string.na1_svod_none))
            sv.f2.forEach { Row1("№ ${it.raqam ?: "—"}  ·  ${formatDate(it.oy)}  ·  ${formatMoney(it.hujjatJami)}") }
            Head(stringResource(R.string.na1_svod_f3))
            val f3 = sotuvF3lar(sv)
            if (f3.isEmpty()) Row1(stringResource(R.string.na1_svod_none))
            f3.forEach { Row1("№ ${it.raqam ?: "—"}  ·  ${formatDate(it.sotuvSana)}  ·  ${formatMoney(it.sotuvSumma)}") }
            if (!sv.tolovYopiq) Head(stringResource(R.string.na1_svod_pay))
            if (!sv.tolovYopiq && sv.tolovlar.isEmpty()) Row1(stringResource(R.string.na1_svod_none))
            sv.tolovlar.forEach { Row1("${formatDate(it.sana)}  ·  ${it.tur ?: "—"}  ·  ${formatMoney(it.summa)}") }
        }
    }
}
