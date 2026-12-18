package uz.anncorp.smeta.feature.home

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.clickable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QAsbob
import uz.anncorp.qurai.ui.nav.QAsbobGuruhi
import uz.anncorp.qurai.ui.nav.QAsboblar
import uz.anncorp.qurai.ui.nav.QBalansChip
import uz.anncorp.qurai.ui.nav.QBalanslar
import uz.anncorp.qurai.ui.nav.QKutilmoqdaBlok
import uz.anncorp.qurai.ui.nav.QKutilmoqdaKarta
import uz.anncorp.qurai.ui.nav.QKutilmoqdaMatn
import uz.anncorp.qurai.ui.nav.QPalitra
import uz.anncorp.qurai.ui.nav.QPalitraGuruh
import uz.anncorp.qurai.ui.nav.QPalitraQator
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.ModuleCatalog
import uz.anncorp.smeta.core.data.NativeTarget
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.grantedModules
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.obuna.ObunaHolat
import uz.anncorp.smeta.core.obuna.ObunaKlient
import uz.anncorp.smeta.core.obuna.ObunaRejalar
import uz.anncorp.smeta.core.obuna.ObunaYozNatija
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.qobiq.KutilmoqdaNatija
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import uz.anncorp.smeta.core.qobiq.QobiqQidiruv
import uz.anncorp.smeta.core.qobiq.QobiqTopKlient
import uz.anncorp.smeta.core.qobiq.Tolovchi
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.core.ui.QurLogo
import uz.anncorp.smeta.feature.hub.HubViewModel
import javax.inject.Inject

/**
 * Variant A (Telegram) top bar data for the phone: MEN / KOMPANIYA · TO'LAYDI balances (`token_holat_v1`), «Sizdan kutilmoqda» (`/api/kutilmoqda`)
 * and the objects for the search sheet. One read per company / refresh, no polling (AGENTS §7); a failed read keeps the last number.
 */
@HiltViewModel
@OptIn(ExperimentalCoroutinesApi::class)
class QobiqUstViewModel @Inject constructor(
    @ApplicationContext app: Context,
    private val api: ApiClient,
    work: WorkContext,
    objects: ObjectsRepository,
) : ViewModel() {
    private val demo = Demo.enabled(app)
    private val base = BuildConfig.API_BASE_URL
    private val klient = QobiqTopKlient(api)

    private val _men = MutableStateFlow<Long?>(null)
    val men: StateFlow<Long?> = _men.asStateFlow()
    private val _komp = MutableStateFlow<Long?>(null)
    val komp: StateFlow<Long?> = _komp.asStateFlow()
    private val _kut = MutableStateFlow<List<KutilmoqdaKarta>>(emptyList())
    val kut: StateFlow<List<KutilmoqdaKarta>> = _kut.asStateFlow()
    private val _kutHolat = MutableStateFlow(if (demo) QSuhbatHolat.Tayyor else QSuhbatHolat.Yuklanmoqda)
    val kutHolat: StateFlow<QSuhbatHolat> = _kutHolat.asStateFlow()

    // Obuna limiti (halqa): null = server hali qo'llamagan / obunasiz ekran -> halqa jim yashirin.
    private val obunaKlient = ObunaKlient(api)
    private val _obuna = MutableStateFlow<ObunaHolat?>(null)
    val obuna: StateFlow<ObunaHolat?> = _obuna.asStateFlow()
    suspend fun obunaRejalar(id: Long): ObunaRejalar? = if (demo) null else obunaKlient.rejalar(id)
    suspend fun obunaYuk(id: Long): uz.anncorp.smeta.core.obuna.ObunaYuk? = if (demo) null else obunaKlient.yuk(id)
    suspend fun obunaSorov(id: Long, kod: String, davr: String, orinlar: Int, op: String) = obunaKlient.sorov(id, kod, davr, orinlar, op)
    suspend fun obunaOrtiqcha(id: Long, ruxsat: Boolean, op: String): ObunaYozNatija = obunaKlient.ortiqcha(id, ruxsat, op).also { if (it == ObunaYozNatija.Tayyor) obunaYangila() }
    private var obunaId: Long? = null
    private fun obunaYangila() { val id = obunaId ?: return; viewModelScope.launch { _obuna.value = obunaKlient.holat(id) } }

    val obyektlar: StateFlow<List<Pair<Long, String>>> = work.current
        .flatMapLatest { w -> if (w == null) flowOf(emptyList()) else objects.observe(w.companyId) }
        .map { l -> l.map { it.id to it.nom } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private var key: Triple<Long?, Long?, Long?>? = null

    /** [shaxsiy] = own personal workplace, [tashkilot] = chosen organisation (null on a personal workplace), [joriy] = current company for the waiting cards. */
    fun yukla(shaxsiy: Long?, tashkilot: Long?, joriy: Long?, majbur: Boolean = false) {
        val k = Triple(shaxsiy, tashkilot, joriy)
        if (demo || (!majbur && k == key)) return
        key = k
        _komp.value = null
        obunaId = joriy ?: shaxsiy
        obunaYangila()
        viewModelScope.launch { if (shaxsiy != null) _men.value = klient.balans(shaxsiy) ?: _men.value }
        viewModelScope.launch { _komp.value = if (tashkilot != null) klient.balans(tashkilot) else null }
        viewModelScope.launch {
            if (joriy == null) return@launch
            when (val r = klient.kutilmoqda(joriy)) {
                is KutilmoqdaNatija.Tayyor -> { _kut.value = r.javob.qatorlar; _kutHolat.value = QSuhbatHolat.Tayyor }
                KutilmoqdaNatija.Oflayn -> _kutHolat.value = QSuhbatHolat.Oflayn
                is KutilmoqdaNatija.Xato -> _kutHolat.value = QSuhbatHolat.Xato
            }
        }
    }

    fun yangila() { key?.let { yukla(it.first, it.second, it.third, majbur = true) } }

    /** Signed website page ([biletYol] with a one-time ticket, [vebYol] plain fallback): the same rule as the chat rows. */
    fun ochVeb(biletYol: String, vebYol: String, och: (String) -> Unit) {
        if (demo) { och(base.trimEnd('/') + vebYol); return }
        viewModelScope.launch { och(SuhbatYol.imzoliUrl(api, biletYol, vebYol, base)) }
    }
}

internal fun Context.brauzerdaOch(url: String) {
    runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

/** Phone top bar of the A shell: logo + workplace picker (SINOV hidden by the sheet's list) + search; under it the two balances. */
@Composable
fun QobiqUstBar(
    selected: Workplace?, workplaces: List<Workplace>, onPicker: () -> Unit, onSearch: () -> Unit, onBalans: () -> Unit, vm: QobiqUstViewModel = hiltViewModel(),
    onObuna: () -> Unit = {},
) {
    val men by vm.men.collectAsStateWithLifecycle()
    val komp by vm.komp.collectAsStateWithLifecycle()
    val shaxsiy = QobiqBalans.shaxsiy(workplaces)?.companyId
    val tashkilot = QobiqBalans.tashkilot(selected)?.companyId
    LaunchedEffect(shaxsiy, tashkilot, selected?.companyId) { vm.yukla(shaxsiy, tashkilot, selected?.companyId) }
    val tolaydi = QobiqBalans.tolaydi(selected)
    val menChip = QBalansChip(stringResource(R.string.qu_bal_men), QobiqBalans.matn(men), tolaydi == Tolovchi.MEN)
    val kompChip = QobiqBalans.tashkilot(selected)?.let {
        QBalansChip(stringResource(if (tolaydi == Tolovchi.KOMPANIYA) R.string.qu_bal_kompaniya_tolaydi else R.string.qu_bal_kompaniya), QobiqBalans.matn(komp), tolaydi == Tolovchi.KOMPANIYA)
    }
    Column(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            QurLogo(26.dp)
            Row(Modifier.weight(1f).clickable(enabled = workplaces.size > 1, onClick = onPicker), verticalAlignment = Alignment.CenterVertically) {
                Text(selected?.nom?.ifBlank { null } ?: "QURAI", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (workplaces.size > 1) androidx.compose.material3.Icon(QIcons.ChevronDown, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            QButton("", onSearch, kind = QButtonKind.Ghost, icon = QIcons.Search)
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QBalanslar(menChip, kompChip, onBalans)
            ObunaHalqa(vm, selected?.companyId ?: shaxsiy, onObuna)
        }
    }
}

/** Search sheet (phone version of Ctrl+K): objects (SINOV hidden) and tools of the A catalogue by name. */
@Composable
fun QobiqQidiruvSheet(onObyekt: (Long) -> Unit, onAsbob: (AsbobTavsif) -> Unit, onBitim: (QobiqBitim.Kirish) -> Unit, onYop: () -> Unit, vm: QobiqUstViewModel = hiltViewModel()) {
    val ctx = LocalContext.current
    val obyektlar by vm.obyektlar.collectAsStateWithLifecycle()
    var soz by remember { mutableStateOf("") }
    val natija = remember(soz, obyektlar) { QobiqQidiruv.qidir(soz, obyektlar, AsbobKatalog.asboblar, bitimKabinetlar = QobiqBitim.kabinetlar()) }
    val guruhlar = listOf(
        QPalitraGuruh(stringResource(R.string.qu_pal_obyektlar), natija.obyektlar.map { (id, nom) -> QPalitraQator("o:$id", nom) }),
        QPalitraGuruh(stringResource(R.string.qu_pal_asboblar), natija.asboblar.map { QPalitraQator("a:${it.id}", ctx.asbobNomi(it), ctx.asbobTavsifi(it)) }),
        QPalitraGuruh(SiteI18n.t(QobiqBitim.GURUH_NOMI, ctx.til), QobiqBitim.palitraQatorlari(natija.bitimlar) { SiteI18n.t(it, ctx.til) }.map { QPalitraQator(it.first, it.second) }),
    )
    QPalitra(
        stringResource(R.string.qu_pal_title), soz, { soz = it }, guruhlar,
        onTanla = { r ->
            when {
                r.kalit.startsWith("o:") -> r.kalit.removePrefix("o:").toLongOrNull()?.let(onObyekt)
                r.kalit.startsWith("a:") -> AsbobKatalog.asboblar.firstOrNull { it.id == r.kalit.removePrefix("a:") }?.let(onAsbob)
                r.kalit.startsWith(QobiqBitim.PALITRA_PREFIKS) -> QobiqBitim.kirish(r.kalit)?.let(onBitim)
            }
        },
        onYop = onYop, placeholder = stringResource(R.string.qu_search_hint), bosh = stringResource(R.string.qu_pal_bosh),
        yopText = stringResource(R.string.qu_pal_yop), boshHint = stringResource(R.string.qu_pal_hint),
    )
}

/** Language of the app (the site's i18n copy is keyed by the Uzbek text; unknown language = Uzbek). */
private val Context.til: String get() = resources.configuration.locales[0].language

/** Tool texts of the registry catalogue in the app language, from the site's own i18n copy (no second string table). */
/** «Bitimlar» guruhi: birinchi band = native bitim ekrani (ro'yxat), 13 kabinet = shu ekran kabinet filtri bilan (sahifaning o'zi bitim ichidagi tab / tugma orqali imzolangan veb'da). */
internal fun bitimGuruhi(til: String?): List<QAsbobGuruhi> = QobiqBitim.kabinetlar().takeIf { it.isNotEmpty() }?.let { royxat ->
    listOf(QAsbobGuruhi(
        SiteI18n.t(QobiqBitim.GURUH_NOMI, til),
        listOf(QAsbob(QobiqBitim.HAMMASI, SiteI18n.t(QobiqBitim.GURUH_NOMI, til), null, true, null, false, QobiqBitim.GURUH_IKON)) +
            royxat.map { QAsbob(QobiqBitim.asbobKaliti(it.kod), SiteI18n.t(it.nom, til), null, true, null, false, QobiqBitim.GURUH_IKON) },
        QobiqBitim.GURUH_IKON, QobiqBitim.GURUH_RANG,
    ))
}.orEmpty()

internal fun Context.asbobNomi(a: AsbobTavsif) = AsbobKatalog.nomi(a, til)
internal fun Context.asbobTavsifi(a: AsbobTavsif) = AsbobKatalog.tavsifi(a, til)

/** Bosh of the A shell: «Sizdan kutilmoqda» pinned on top, today's items below (chats are the «Suhbat» tab). */
@Composable
fun QobiqBosh(vm: QobiqUstViewModel = hiltViewModel(), bugun: @Composable () -> Unit) {
    val ctx = LocalContext.current
    val kut by vm.kut.collectAsStateWithLifecycle()
    val holat by vm.kutHolat.collectAsStateWithLifecycle()
    val kartalar = remember(kut) {
        kut.map { k ->
            QKutilmoqdaKarta(
                "${k.manbaJadval}:${k.manbaId}", k.sarlavha, ctx.kutString("qu_kut_tur_${k.tur}", uz.anncorp.smeta.core.qobiq.Kutilmoqda.turNomi(k.tur)),
                k.kimdan, k.muddat, k.kechikkan, k.oqilmagan, ctx.kutString("qu_kut_amal_${k.asosiyAmal}", k.asosiyAmal),
            )
        }
    }
    val matn = QKutilmoqdaMatn(
        stringResource(R.string.qu_kut_sarlavha), stringResource(R.string.qu_kut_bosh), stringResource(R.string.qu_kut_oflayn), stringResource(R.string.qu_kut_xato),
        stringResource(R.string.qu_kut_yangila), stringResource(R.string.qu_kut_kechikkan), stringResource(R.string.qu_kut_yangi),
    )
    Column(Modifier.fillMaxSize()) {
        Box(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
            QKutilmoqdaBlok(
                kartalar, holat,
                onOch = { q -> kut.firstOrNull { "${it.manbaJadval}:${it.manbaId}" == q.kalit }?.let { k -> vm.ochVeb(k.sahifa, SuhbatYol.ROYXAT_VEB) { ctx.brauzerdaOch(it) } } },
                onYangila = vm::yangila, matn = matn,
            )
        }
        Box(Modifier.weight(1f).fillMaxWidth()) { bugun() }
    }
}

private fun Context.kutString(key: String, fallback: String): String {
    val n = resources.getIdentifier(key, "string", packageName)
    return if (n != 0) getString(n) else fallback
}

/**
 * Asboblar of the A shell: six groups of the A catalogue. A tool with an own screen AND an allowed module opens natively; a module the role cannot open is
 * not drawn (no greyed tiles); a tool without a module opens the site page signed in («Veb»); not built yet = «Keyin»; AI tools open Jarvis.
 */
@Composable
fun QobiqAsboblarA(onNative: (NativeTarget) -> Unit, onJarvis: () -> Unit, onBitim: (QobiqBitim.Kirish) -> Unit, query: String = "", hub: HubViewModel = hiltViewModel(), vm: QobiqUstViewModel = hiltViewModel()) {
    val ctx = LocalContext.current
    val ui by hub.state.collectAsStateWithLifecycle()
    val granted = remember(ui.workspace) { ui.workspace?.grantedModules().orEmpty() }
    val visible = remember(ui.permissions, ui.offModules, granted) { ModuleCatalog.visible(ui.permissions, ui.offModules, granted) }
    val korinadi = remember(visible) { visible.filter { it.target != null }.map { it.code }.toSet() }
    val katalog = remember { ModuleCatalog.all.map { it.code }.toSet() }
    val tools = remember(korinadi) { AsbobKatalog.asboblar.filter { AsbobKatalog.androidKorinadimi(it, katalog, korinadi) } }
    val groups = remember(tools) {
        AsbobKatalog.guruhlab(tools).map { (g, list) ->
            QAsbobGuruhi(
                AsbobKatalog.guruhNomi(g, ctx.til),
                list.map { a -> QAsbob(a.id, ctx.asbobNomi(a), a.ilovaId, AsbobKatalog.yol(a, mavjudModul = korinadi) == AsbobKatalog.Yol.NATIV || a.ai, ctx.asbobTavsifi(a), a.keyin, a.ikon) },
                g.ikon, g.rang,
            )
        } + bitimGuruhi(ctx.til)
    }
    fun open(a: AsbobTavsif) {
        when (AsbobKatalog.yol(a, mavjudModul = korinadi)) {
            AsbobKatalog.Yol.NATIV -> visible.firstOrNull { it.code == a.androidModul }?.target?.let(onNative)
            AsbobKatalog.Yol.VEB -> a.veb?.let { k -> vm.ochVeb("/admin/$k", "/q/a/$k") { ctx.brauzerdaOch(it) } }
            AsbobKatalog.Yol.AI -> onJarvis()
            AsbobKatalog.Yol.KEYIN -> Unit
        }
    }
    Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) {
        QAsboblar(
            groups, { q ->
                val bitim = if (q.kalit.startsWith(QobiqBitim.PREFIKS)) QobiqBitim.kirish(q.kalit) else null
                if (bitim != null) onBitim(bitim)
                else AsbobKatalog.asboblar.firstOrNull { it.id == q.kalit }?.let(::open)
            },
            webLabel = stringResource(R.string.qu_asb_veb), keyinLabel = stringResource(R.string.qu_asb_keyin), searchHint = stringResource(R.string.qu_asb_qidir), emptyText = stringResource(R.string.qu_asb_yoq),
            initialQuery = query,
        )
    }
}

/** «AI» tab: the Jarvis assistant and the AI workers of the catalogue; every card opens Jarvis (the AI workers run through it). */
@Composable
fun QobiqAiTab(onJarvis: () -> Unit) {
    val ctx = LocalContext.current
    val ai = remember { AsbobKatalog.asboblar.filter { it.ai } }
    Column(Modifier.fillMaxSize().padding(Q.layout.gutter), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.qu_rail_ai), style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onBackground)
        QCard(Modifier.fillMaxWidth(), onClick = onJarvis) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                androidx.compose.material3.Icon(QIcons.Sparkles, null, Modifier.size(22.dp), tint = Q.colors.accentText)
                Text("Jarvis", style = MaterialTheme.typography.titleMedium, color = Q.colors.text)
            }
        }
        Spacer(Modifier.height(4.dp))
        ai.forEach { a ->
            QCard(Modifier.fillMaxWidth(), onClick = onJarvis) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    androidx.compose.material3.Icon(QIcons.Bot, null, Modifier.size(22.dp), tint = Q.colors.accentText)
                    Column(Modifier.weight(1f)) {
                        Text(ctx.asbobNomi(a), style = MaterialTheme.typography.bodyMedium, color = Q.colors.text)
                        Text(ctx.asbobTavsifi(a), style = MaterialTheme.typography.bodySmall, color = Q.colors.textMute)
                    }
                }
            }
        }
    }
}

/** The workplaces the sheet offers in the A shell: SINOV / duplicate personal ones hidden, the current one always shown. */
fun qobiqIshJoylari(all: List<Workplace>, joriyId: Long?): List<Workplace> = QobiqBalans.korinadigan(all, joriyId)
