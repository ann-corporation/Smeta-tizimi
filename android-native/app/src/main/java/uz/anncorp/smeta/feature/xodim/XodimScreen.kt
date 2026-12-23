package uz.anncorp.smeta.feature.xodim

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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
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
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.kadr.KADR_BOLIMLAR
import uz.anncorp.qurai.ui.kadr.KadrApi
import uz.anncorp.qurai.ui.kadr.KadrBolimi
import uz.anncorp.qurai.ui.kadr.KadrContext
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.hub.uiLang
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.XODIM_BAZA_TURLARI
import uz.anncorp.smeta.core.data.XODIM_ROLLAR
import uz.anncorp.smeta.core.data.Xodim
import uz.anncorp.smeta.core.data.XodimForma
import uz.anncorp.smeta.core.data.XodimJavob
import uz.anncorp.smeta.core.data.XodimRepository
import uz.anncorp.smeta.core.data.XodimYozNatija
import uz.anncorp.smeta.core.data.filterXodim
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.xodimBazaNomi
import uz.anncorp.smeta.core.data.xodimBazaSukut
import uz.anncorp.smeta.core.data.xodimRolNomi
import uz.anncorp.smeta.core.data.xodimXatoMatni
import uz.anncorp.smeta.core.ui.CenterMessage
import uz.anncorp.smeta.core.ui.ChipRow
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.TouchTarget
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import java.util.UUID
import javax.inject.Inject

/*
 * «Xodimlar» (site: HR sahifasi, Xodimlar bo'limi). Same server reads / write as the site and Windows (XodimRepository in :shared): `hr_xodimlar_v1` and `hr_xodim_saqla_v1`
 * through /api/sb-yoz, online only. The wage base is the server's value; a hidden one (`maosh_yopiq`) is neither shown nor sent, the same for PII (`pii_yopiq`).
 */

data class XodimUi(
    val javob: XodimJavob? = null, val syncing: Boolean = true, val failed: XodimRepository.Yuk? = null, val noCompany: Boolean = false,
    val saving: Boolean = false, val message: String? = null, val saved: Boolean = false,
)

@HiltViewModel
class XodimViewModel @Inject constructor(private val api: BffApi, private val ctx: WorkContext) : ViewModel() {
    private val repo = XodimRepository(api)

    /** Fayl yuklash (jarima/bonus dalili) uchun: BFF va tanlangan kompaniya. */
    val bff: BffApi get() = api
    val kompaniyaId: Long? get() = ctx.current.value?.companyId

    /** Tabel / KPI / Jarima va bonus / Ish haqi (ui-common `KadrBolimi`) over the app's BFF transport (step-up included); null while no company is chosen. */
    fun kadrContext(t: (String) -> String, fayl: uz.anncorp.qurai.ui.kabinet.KbFayl?, openWeb: (String) -> Unit, hujjatPl: uz.anncorp.qurai.ui.hujjat.HujjatPlatforma? = null): KadrContext? {
        val w = ctx.current.value ?: return null
        val tr = KTransport { path, method, body -> api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        // Excel vedomost is native when the screen gives a file platform (token confirm -> charge -> SAF save); otherwise the signed web link.
        val veb = { openWeb(QobiqIlova.biletYol("hr")) }
        val hujjat = hujjatPl?.let { uz.anncorp.qurai.ui.kadr.KadrHujjat.yarat(tr, w.companyId, { UUID.randomUUID().toString() }, it) }
        return KadrContext(KadrApi(tr, w.companyId) { UUID.randomUUID().toString() }, w.nom, t, { java.time.YearMonth.now().toString() }, veb, hujjat, fayl)
    }
    private val st = MutableStateFlow(XodimUi())

    val state: StateFlow<XodimUi> = combine(st, ctx.current) { s, w -> s.copy(noCompany = w == null) }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), XodimUi())

    init { viewModelScope.launch { ctx.current.collect { if (it != null) refresh() } } }

    fun refresh() {
        val w = ctx.current.value ?: return
        viewModelScope.launch {
            st.value = st.value.copy(syncing = true)
            when (val r = repo.yukla(w.companyId)) {
                is XodimRepository.Yuk.Ok -> st.value = st.value.copy(javob = r.javob, syncing = false, failed = null)
                else -> st.value = st.value.copy(syncing = false, failed = r)
            }
        }
    }

    /** One online write; the idempotency key is made per press. On success the list is re-read. */
    fun save(f: XodimForma, savedText: String) {
        val w = ctx.current.value ?: return
        val j = st.value.javob ?: return
        if (st.value.saving) return
        viewModelScope.launch {
            st.value = st.value.copy(saving = true, message = null, saved = false)
            when (val r = repo.saqla(w.companyId, f, j.maoshYopiq, j.piiYopiq, UUID.randomUUID().toString())) {
                is XodimYozNatija.Saqlandi -> { st.value = st.value.copy(saving = false, message = savedText, saved = true); refresh() }
                is XodimYozNatija.Xato -> st.value = st.value.copy(saving = false, message = xodimXatoMatni(r.kod, r.offline), saved = false)
            }
        }
    }

    fun clearMessage() { st.value = st.value.copy(message = null, saved = false) }
}

@Composable
private fun baza(x: Xodim): String = when {
    x.bazaTuri == "donabay" -> xodimBazaNomi("donabay")
    x.bazaSumma == null -> "—"
    else -> formatMoney(x.bazaSumma) + if (x.bazaTuri == "kunlik") " / " + "kun" else " / " + "oy"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun XodimScreen(onBack: () -> Unit, boshla: String = "xodim", vm: XodimViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    var openId by rememberSaveable { mutableStateOf<Long?>(null) }
    var form by androidx.compose.runtime.remember { mutableStateOf<XodimForma?>(null) }
    var kadrTab by rememberSaveable { mutableStateOf(boshla.takeIf { b -> KADR_BOLIMLAR.any { it.first == b } } ?: "xodim") }
    val lang = androidx.compose.runtime.remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    val appCtx = androidx.compose.ui.platform.LocalContext.current
    val hujjatPl = androidx.compose.runtime.remember(appCtx) { AndroidHujjatPlatforma(appCtx) }
    val saqlash = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.CreateDocument(XLSX_MIME)) { hujjatPl.natija(it) }
    androidx.compose.runtime.SideEffect { hujjatPl.launcher = { saqlash.launch(it) } }
    val kbFayl = uz.anncorp.smeta.core.ui.rememberKbFayl(if (ui.noCompany) null else vm.kompaniyaId, vm.bff)
    // Sayt sahifasi (HR) qobiq ichida ochiladi: [openWeb] ga bilet yo'li (`/admin/hr`) keladi.
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    val xodimNom = stringResource(R.string.na1_mod_xodim)
    val kctx = androidx.compose.runtime.remember(ui.noCompany, lang, kbFayl) { vm.kadrContext({ SiteI18n.t(it, lang) }, kbFayl, { vebOch(it, xodimNom) }, hujjatPl) }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(stringResource(R.string.na1_mod_xodim), onBack)
        if (!ui.noCompany) QTabs(listOf("xodim") + KADR_BOLIMLAR.map { it.first }, kadrTab, { k -> SiteI18n.t(if (k == "xodim") "Xodimlar" else KADR_BOLIMLAR.first { it.first == k }.second, lang) }, { kadrTab = it }, Modifier.padding(horizontal = 8.dp))
        val d = ui.javob
        when {
            kadrTab != "xodim" && kctx != null -> Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                androidx.compose.runtime.key(kadrTab, kctx.api.kompaniyaId) { KadrBolimi(kadrTab, kctx) }
            }
            ui.noCompany -> CenterMessage(null, stringResource(R.string.workplace_none), stringResource(R.string.workplace_none_hint))
            d == null && ui.syncing -> SkeletonList(4)
            d == null -> when (ui.failed) {
                is XodimRepository.Yuk.Taqiq -> EmptyState(Icons.Filled.Lock, stringResource(R.string.rb_forbidden), stringResource(R.string.f2_forbidden_body))
                else -> EmptyState(Icons.Filled.Warning, stringResource(R.string.err_server), stringResource(R.string.err_network), stringResource(R.string.retry)) { vm.refresh() }
            }
            else -> {
                val shown = filterXodim(d.xodimlar, query)
                PullToRefreshBox(isRefreshing = ui.syncing, onRefresh = vm::refresh, modifier = Modifier.fillMaxSize()) {
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(query, { query = it }, label = { Text(stringResource(R.string.na1_xodim_search)) }, singleLine = true, modifier = Modifier.weight(1f))
                                Button(onClick = { vm.clearMessage(); form = XodimForma.yangi() }, modifier = Modifier.heightIn(min = TouchTarget)) { Icon(Icons.Filled.Add, null); Text(stringResource(R.string.na1_xodim_add)) }
                            }
                        }
                        item { Text(stringResource(R.string.na1_xodim_web_hint) + if (d.maoshYopiq) "  " + stringResource(R.string.na1_xodim_wage_closed) else "", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        ui.message?.let { m -> item { Text(m, style = MaterialTheme.typography.bodyMedium, color = if (ui.saved) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error) } }
                        if (shown.isEmpty()) item { Text(stringResource(R.string.na1_xodim_empty), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        items(shown, key = { it.kadrId }) { x -> XodimCard(x, d.maoshYopiq) { vm.clearMessage(); openId = x.kadrId } }
                    }
                }
            }
        }
    }
    val d = ui.javob
    val f = form
    if (d != null && f != null) {
        ModalBottomSheet(onDismissRequest = { if (!ui.saving) form = null }) {
            FormSheet(f, d, ui, { form = it }, { form = null }, { vm.save(f, "ok") })
        }
        // A successful write closes the form (the list is re-read by the view model).
        androidx.compose.runtime.LaunchedEffect(ui.saved) { if (ui.saved) { form = null; openId = null } }
    } else {
        val x = d?.xodimlar?.firstOrNull { it.kadrId == openId }
        if (d != null && x != null) ModalBottomSheet(onDismissRequest = { openId = null }) { CardSheet(x, d) { form = XodimForma.of(x); openId = null } }
    }
}

@Composable
private fun XodimCard(x: Xodim, wageClosed: Boolean, onClick: () -> Unit) {
    WorkCard(onClick = onClick, modifier = Modifier.heightIn(min = TouchTarget)) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(x.ism, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
                Text(listOfNotNull(x.lavozim, if (x.hrBor) xodimRolNomi(x.rol) else stringResource(R.string.na1_xodim_no_hr)).joinToString("  ·  "), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                if (!wageClosed && x.hrBor) Text(baza(x), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
            }
            Icon(Icons.Filled.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun Line(label: String, value: String) {
    Row(Modifier.fillMaxWidth().heightIn(min = 32.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
private fun CardSheet(x: Xodim, d: XodimJavob, onEdit: () -> Unit) {
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 24.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(x.ism, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
        Text(listOfNotNull(x.lavozim, if (x.hrBor) xodimRolNomi(x.rol) else stringResource(R.string.na1_xodim_no_hr)).joinToString("  ·  "), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Line(stringResource(R.string.na1_xodim_schedule), x.grafik?.let { stringResource(R.string.na1_xodim_days, it) } ?: "—")
        Line(stringResource(R.string.na1_xodim_scheme), d.sxemalar.firstOrNull { it.id == x.sxemaId }?.nom ?: "—")
        if (!d.maoshYopiq) { Line(stringResource(R.string.na1_xodim_wage_kind), xodimBazaNomi(x.bazaTuri)); Line(stringResource(R.string.na1_xodim_wage_base), baza(x)) }
        Line(stringResource(R.string.na1_xodim_hired), formatDate(x.qabulSana)); Line(stringResource(R.string.na1_xodim_left), formatDate(x.boshSana))
        Text(stringResource(R.string.na1_xodim_objects), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(top = 8.dp))
        if (x.obyektlar.isEmpty()) Text(stringResource(R.string.na1_xodim_no_objects), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        x.obyektlar.forEach { o -> Text(o.obyekt + (o.ulushFoiz?.let { "  ·  ${it.toInt()}%" } ?: ""), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface) }
        if (d.piiYopiq) Text(stringResource(R.string.na1_xodim_pii_closed), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        else x.pii?.let { p ->
            Line(stringResource(R.string.na1_xodim_pinfl), p.pinfl ?: "—"); Line(stringResource(R.string.na1_xodim_passport), p.pasport ?: "—")
            Line(stringResource(R.string.na1_xodim_phone), p.telefon ?: "—"); Line(stringResource(R.string.na1_xodim_address), p.manzil ?: "—")
        }
        Button(onClick = onEdit, modifier = Modifier.fillMaxWidth().heightIn(min = TouchTarget)) { Text(stringResource(R.string.na1_xodim_edit)) }
    }
}

@Composable
private fun Field(value: String, onValue: (String) -> Unit, label: String, hint: String? = null, number: Boolean = false) {
    OutlinedTextField(
        value, onValue, label = { Text(label) }, placeholder = hint?.let { { Text(it) } }, singleLine = true, modifier = Modifier.fillMaxWidth(),
        keyboardOptions = if (number) KeyboardOptions(keyboardType = KeyboardType.Number) else KeyboardOptions.Default,
    )
}

@Composable
private fun FormSheet(f: XodimForma, d: XodimJavob, ui: XodimUi, onChange: (XodimForma) -> Unit, onCancel: () -> Unit, onSave: () -> Unit) {
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 20.dp).padding(bottom = 24.dp).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(if (f.yangi) R.string.na1_xodim_new else R.string.na1_xodim_card), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
        Field(f.ism, { onChange(f.copy(ism = it)) }, stringResource(R.string.na1_xodim_name) + " *")
        Field(f.lavozim, { onChange(f.copy(lavozim = it)) }, stringResource(R.string.na1_xodim_position))
        Text(stringResource(R.string.na1_xodim_role), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        ChipRow { XODIM_ROLLAR.forEach { (k, n) -> FilterChip(selected = f.rol == k, onClick = { onChange(f.copy(rol = k, bazaTuri = if (f.yangi) xodimBazaSukut(k) else f.bazaTuri)) }, label = { Text(n) }) } }
        if (!d.maoshYopiq) {
            Text(stringResource(R.string.na1_xodim_wage_kind), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            ChipRow { XODIM_BAZA_TURLARI.forEach { (k, n) -> FilterChip(selected = f.bazaTuri == k, onClick = { onChange(f.copy(bazaTuri = k)) }, label = { Text(n) }) } }
            if (f.bazaTuri != "donabay") Field(f.bazaSumma, { onChange(f.copy(bazaSumma = it)) }, stringResource(if (f.bazaTuri == "kunlik") R.string.na1_xodim_wage_day else R.string.na1_xodim_wage_month), number = true)
            else Text(stringResource(R.string.na1_xodim_piece), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(stringResource(R.string.na1_xodim_schedule), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        ChipRow { listOf(5, 6).forEach { g -> FilterChip(selected = f.grafik == g, onClick = { onChange(f.copy(grafik = g)) }, label = { Text(stringResource(R.string.na1_xodim_days, g)) }) } }
        Text(stringResource(R.string.na1_xodim_scheme), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        ChipRow {
            FilterChip(selected = f.sxemaId == null, onClick = { onChange(f.copy(sxemaId = null)) }, label = { Text(stringResource(R.string.na1_xodim_none)) })
            d.sxemalar.filter { it.faol || it.id == f.sxemaId }.forEach { s -> FilterChip(selected = f.sxemaId == s.id, onClick = { onChange(f.copy(sxemaId = s.id)) }, label = { Text(s.nom) }) }
        }
        Field(f.qabulSana, { onChange(f.copy(qabulSana = it)) }, stringResource(R.string.na1_xodim_hired), stringResource(R.string.na1_xodim_date_hint))
        Field(f.boshSana, { onChange(f.copy(boshSana = it)) }, stringResource(R.string.na1_xodim_left), stringResource(R.string.na1_xodim_date_hint))
        if (d.piiYopiq) Text(stringResource(R.string.na1_xodim_pii_closed), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        else {
            Field(f.pinfl, { onChange(f.copy(pinfl = it)) }, stringResource(R.string.na1_xodim_pinfl), number = true)
            Field(f.pasport, { onChange(f.copy(pasport = it)) }, stringResource(R.string.na1_xodim_passport))
            Field(f.telefon, { onChange(f.copy(telefon = it)) }, stringResource(R.string.na1_xodim_phone))
            Field(f.manzil, { onChange(f.copy(manzil = it)) }, stringResource(R.string.na1_xodim_address))
        }
        if (!f.yangi && f.obyektlar.isNotEmpty()) Text(stringResource(R.string.na1_xodim_objects_kept), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        ui.message?.takeIf { !ui.saved }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = onSave, enabled = f.toldirilgan && !ui.saving, modifier = Modifier.weight(1f).heightIn(min = TouchTarget)) { Text(stringResource(if (ui.saving) R.string.na1_xodim_saving else R.string.na1_xodim_save)) }
            OutlinedButton(onClick = onCancel, enabled = !ui.saving, modifier = Modifier.weight(1f).heightIn(min = TouchTarget)) { Text(stringResource(R.string.na1_xodim_cancel)) }
        }
    }
}
