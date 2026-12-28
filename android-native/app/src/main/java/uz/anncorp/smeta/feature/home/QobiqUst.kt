package uz.anncorp.smeta.feature.home

import android.content.Context
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import uz.anncorp.qurai.ui.components.QIconButton
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QAsbob
import uz.anncorp.qurai.ui.nav.QAsbobGuruhi
import uz.anncorp.qurai.ui.nav.QAsboblar
import uz.anncorp.qurai.ui.nav.QBalansChip
import uz.anncorp.qurai.ui.nav.QBalanslar
import uz.anncorp.qurai.ui.nav.QMenQator
import uz.anncorp.qurai.ui.nav.QMenQatorUi
import uz.anncorp.qurai.ui.nav.QPalitra
import uz.anncorp.qurai.ui.nav.QPalitraGuruh
import uz.anncorp.qurai.ui.nav.QPalitraQator
import uz.anncorp.qurai.ui.nav.QTepaQator
import uz.anncorp.qurai.ui.nav.QTepaQatorUi
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.ModuleCatalog
import uz.anncorp.smeta.core.data.ModuleDef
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
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.qobiq.KutilmoqdaNatija
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqKompaniya
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqQidiruvHamma
import uz.anncorp.smeta.core.qobiq.QobiqTopKlient
import uz.anncorp.smeta.core.qobiq.Tolovchi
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
    api: ApiClient,
    work: WorkContext,
    objects: ObjectsRepository,
) : ViewModel() {
    private val demo = Demo.enabled(app)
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
}

/** Language of the app (the site's i18n copy is keyed by the Uzbek text; unknown language = Uzbek). */
internal val Context.til: String get() = resources.configuration.locales[0].language

internal fun Context.asbobNomi(a: AsbobTavsif) = AsbobKatalog.nomi(a, til)
internal fun Context.asbobTavsifi(a: AsbobTavsif) = AsbobKatalog.tavsifi(a, til)

/**
 * Shu foydalanuvchiga nima ko'rinadi (rol ruxsatlari, o'chirilgan modullar, kabinet): Asboblar, qidiruv, «+» va chuqur havola BIR XIL ro'yxatdan ishlaydi.
 * [korinadi] — o'z ekrani bor va rolga ochiq modul kodlari; [asboblar] — reestr katalogidan shu rolga chiqadigan asboblar.
 */
internal data class QobiqKorinish(val visible: List<ModuleDef>, val korinadi: Set<String>, val asboblar: List<AsbobTavsif>)

@Composable
internal fun rememberQobiqKorinish(hub: HubViewModel = hiltViewModel()): QobiqKorinish {
    val ui by hub.state.collectAsStateWithLifecycle()
    val granted = remember(ui.workspace) { ui.workspace?.grantedModules().orEmpty() }
    return remember(ui.permissions, ui.offModules, granted) {
        val visible = ModuleCatalog.visible(ui.permissions, ui.offModules, granted)
        val korinadi = visible.filter { it.target != null }.map { it.code }.toSet()
        val katalog = ModuleCatalog.all.map { it.code }.toSet()
        QobiqKorinish(visible, korinadi, AsbobKatalog.asboblar.filter { AsbobKatalog.androidKorinadimi(it, katalog, korinadi) })
    }
}

/**
 * Qobiqning tepa paneli (saytdagi `/q` tepa paneli): logo + ish joyi tanlagich, o'ngda qidiruv, «+» (reestr `qoshish`) va bildirishnomalar;
 * ostida ikki balans va obuna halqasi.
 */
@Composable
fun QobiqUstBar(
    selected: Workplace?, workplaces: List<Workplace>, onPicker: () -> Unit, onSearch: () -> Unit, onBalans: () -> Unit, vm: QobiqUstViewModel = hiltViewModel(),
    onObuna: () -> Unit = {}, onPlus: () -> Unit = {}, onBell: () -> Unit = {}, qidiruv: Boolean = true,
) {
    val ctx = LocalContext.current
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
    Column(Modifier.fillMaxWidth().statusBarsPadding().padding(start = 12.dp, end = 4.dp, top = 4.dp, bottom = 6.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QurLogo(26.dp)
            Row(Modifier.weight(1f).clickable(enabled = workplaces.size > 1, onClick = onPicker), verticalAlignment = Alignment.CenterVertically) {
                Text(selected?.nom?.ifBlank { null } ?: "QURAI", style = MaterialTheme.typography.titleMedium, color = Q.colors.text, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (workplaces.size > 1) androidx.compose.material3.Icon(QIcons.ChevronDown, stringResource(R.string.workplace_switch), tint = Q.colors.textDim)
            }
            if (qidiruv) QIconButton(QIcons.Search, stringResource(R.string.qu_pal_title), onSearch, tint = Q.colors.text)
            if (qidiruv) QIconButton(QIcons.Plus, stringResource(R.string.qn_qoshish), onPlus, tint = Q.colors.text)
            QIconButton(QIcons.Bell, SiteI18n.t("Bildirishnomalar", ctx.til), onBell, tint = Q.colors.text)
        }
        Row(Modifier.padding(end = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QBalanslar(menChip, kompChip, onBalans)
            ObunaHalqa(vm, selected?.companyId ?: shaxsiy, onObuna)
        }
    }
}

/**
 * Qidiruv (saytdagi palitra kabi) BUTUN reestr bo'yicha: bo'limlar, obyektlar (SINOV yashirin), asboblar, bitim kabinetlari va sozlama bo'limlari.
 * Natija bosilganda joyning O'ZI ochiladi ([onOch]) — native ekran, bo'lim yoki qobiq ichidagi sayt sahifasi.
 */
@Composable
internal fun QobiqQidiruvSheet(joy: Workplace?, k: QobiqKorinish, onOch: (QobiqNishon) -> Unit, onYop: () -> Unit, vm: QobiqUstViewModel = hiltViewModel()) {
    val ctx = LocalContext.current
    val til = ctx.til
    val obyektlar by vm.obyektlar.collectAsStateWithLifecycle()
    var soz by remember { mutableStateOf("") }
    val bolimlar = remember(joy) { QobiqNav.rels(joy) }
    val sozlamalar = remember(joy, bolimlar) { QobiqNav.menBolimlari() + if (bolimlar.any { it.kod == "kompaniya" }) QobiqKompaniya.bolimlar(joy, null) else emptyList() }
    val natija = remember(soz, obyektlar, k, bolimlar, sozlamalar, til) {
        QobiqQidiruvHamma.qidir(soz, obyektlar, k.asboblar, QobiqBitim.kabinetlar(), bolimlar, sozlamalar, tr = { SiteI18n.t(it, til) })
    }
    val guruhlar = listOf(
        QPalitraGuruh(stringResource(R.string.qn_pal_bolimlar), natija.bolimlar.map { QPalitraQator("b:${it.kod}", SiteI18n.t(it.nom, til)) }),
        QPalitraGuruh(stringResource(R.string.qu_pal_obyektlar), natija.obyektlar.map { (id, nom) -> QPalitraQator("o:$id", nom) }),
        QPalitraGuruh(stringResource(R.string.qu_pal_asboblar), natija.asboblar.map { QPalitraQator("a:${it.id}", ctx.asbobNomi(it), ctx.asbobTavsifi(it)) }),
        QPalitraGuruh(SiteI18n.t(QobiqBitim.GURUH_NOMI, til), QobiqBitim.palitraQatorlari(natija.bitimlar) { SiteI18n.t(it, til) }.map { QPalitraQator(it.first, it.second) }),
        QPalitraGuruh(stringResource(R.string.qn_pal_sozlamalar), natija.sozlamalar.map { QPalitraQator("s:${it.qatlam}:${it.kod}", SiteI18n.t(it.nom, til), it.izoh?.let { i -> SiteI18n.t(i, til) }) }),
    )
    QPalitra(
        stringResource(R.string.qu_pal_title), soz, { soz = it }, guruhlar,
        onTanla = { r ->
            val n: QobiqNishon? = when {
                r.kalit.startsWith("b:") -> QobiqNishon.Bolim(r.kalit.removePrefix("b:"))
                r.kalit.startsWith("o:") -> r.kalit.removePrefix("o:").toLongOrNull()?.let { QobiqNishon.Obyekt(it) }
                r.kalit.startsWith("a:") -> k.asboblar.firstOrNull { it.id == r.kalit.removePrefix("a:") }?.let { QobiqNav.asbobNishoni(it, k.korinadi) }
                r.kalit.startsWith("s:") -> r.kalit.removePrefix("s:").split(':').takeIf { it.size == 2 }?.let { QobiqNishon.Sozlama(it[0], it[1]) }
                r.kalit.startsWith(QobiqBitim.PALITRA_PREFIKS) -> QobiqBitim.kirish(r.kalit)?.let { QobiqNishon.Bitim((it as? QobiqBitim.Kirish.Kabinet)?.kabinet?.kod) }
                else -> null
            }
            if (n != null && n != QobiqNishon.Yoq) onOch(n)
        },
        onYop = onYop, placeholder = stringResource(R.string.qu_search_hint), bosh = stringResource(R.string.qu_pal_bosh),
        yopText = stringResource(R.string.qu_pal_yop), boshHint = stringResource(R.string.qu_pal_hint),
    )
}

/** «Bitimlar» guruhi: birinchi band = native bitim ekrani (ro'yxat), 13 kabinet = shu ekran kabinet filtri bilan. */
internal fun bitimGuruhi(til: String?): List<QAsbobGuruhi> = QobiqBitim.kabinetlar().takeIf { it.isNotEmpty() }?.let { royxat ->
    listOf(QAsbobGuruhi(
        SiteI18n.t(QobiqBitim.GURUH_NOMI, til),
        listOf(QAsbob(QobiqBitim.HAMMASI, SiteI18n.t(QobiqBitim.GURUH_NOMI, til), null, true, null, false, QobiqBitim.GURUH_IKON)) +
            royxat.map { QAsbob(QobiqBitim.asbobKaliti(it.kod), SiteI18n.t(it.nom, til), null, true, null, false, QobiqBitim.GURUH_IKON) },
        QobiqBitim.GURUH_IKON, QobiqBitim.GURUH_RANG,
    ))
}.orEmpty()

private const val MODUL_PREFIKS = "m:"

/**
 * Asboblar: reestr katalogining olti guruhi (sayt bilan bir xil nom va tartib) + «Bitimlar». O'z ekrani bor va rolga ochiq asbob native ochiladi,
 * qolgani — sayt sahifasi QOBIQ ICHIDA («Veb» belgisi bilan); hali qurilmagani «Keyin»; AI asboblari Jarvisni ochadi. Rol ocha olmaydigan modul chizilmaydi.
 * Oxirida «Boshqa»: katalogda asbobi yo'q, lekin ilovada ekrani bor modullar ([boshqaModullar]) — hech bir ekran yo'qolmaydi.
 */
@Composable
internal fun QobiqAsboblarA(k: QobiqKorinish, onOch: (QobiqNishon) -> Unit, onModul: (ModuleDef) -> Unit, onAsbob: (AsbobTavsif) -> Unit = {}) {
    val ctx = LocalContext.current
    val til = ctx.til
    val boshqa = remember(k) { boshqaModullar(k.visible, k.asboblar.mapNotNull { it.androidModul }.toSet()) }
    val boshqaNom = stringResource(R.string.qobiq_g_boshqa)
    val groups = remember(k, til, boshqa) {
        AsbobKatalog.guruhlab(k.asboblar).map { (g, list) ->
            QAsbobGuruhi(
                AsbobKatalog.guruhNomi(g, til),
                list.map { a -> QAsbob(a.id, ctx.asbobNomi(a), a.ilovaId, AsbobKatalog.yol(a, mavjudModul = k.korinadi) == AsbobKatalog.Yol.NATIV || a.ai || a.id == "sverka", ctx.asbobTavsifi(a), a.keyin, a.ikon) },
                g.ikon, g.rang,
            )
        } + bitimGuruhi(til) +
            (if (boshqa.isEmpty()) emptyList() else listOf(QAsbobGuruhi(boshqaNom, boshqa.map { QAsbob(MODUL_PREFIKS + it.code, ctx.getString(it.title), null, true) }, "Box", "dim")))
    }
    Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) {
        QAsboblar(
            groups, { q ->
                when {
                    q.kalit.startsWith(MODUL_PREFIKS) -> boshqa.firstOrNull { it.code == q.kalit.removePrefix(MODUL_PREFIKS) }?.let(onModul)
                    q.kalit.startsWith(QobiqBitim.PREFIKS) -> QobiqBitim.kirish(q.kalit)?.let { onOch(QobiqNishon.Bitim((it as? QobiqBitim.Kirish.Kabinet)?.kabinet?.kod)) }
                    else -> k.asboblar.firstOrNull { it.id == q.kalit }?.let { a -> (if (a.id == "sverka") QobiqNishon.Veb("dala/sverka", a.nom) else QobiqNav.asbobNishoni(a, k.korinadi)).let { n -> if (n != QobiqNishon.Yoq) onAsbob(a); onOch(n) } }
                }
            },
            webLabel = stringResource(R.string.qu_asb_veb), keyinLabel = stringResource(R.string.qu_asb_keyin), searchHint = stringResource(R.string.qu_asb_qidir), emptyText = stringResource(R.string.qu_asb_yoq),
        )
    }
}

/** «AI» bo'limi (saytdagidek): tepada «QURAI AI» qatori, ostida katalogdagi AI ishchilar; har biri Jarvisni ochadi (AI ishchilar u orqali ishlaydi). */
@Composable
fun QobiqAiTab(onJarvis: () -> Unit) {
    val ctx = LocalContext.current
    val ai = remember { AsbobKatalog.asboblar.filter { it.ai } }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        QTepaQatorUi(QTepaQator("ai", SiteI18n.t("QURAI AI", ctx.til), QIcons.Sparkles), onClick = onJarvis)
        if (ai.isNotEmpty()) Text(
            SiteI18n.t("AI ishchilar", ctx.til), style = Q.type.labelLarge, color = Q.colors.textDim,
            modifier = Modifier.padding(start = Q.layout.gutter, end = Q.layout.gutter, top = 12.dp, bottom = 4.dp),
        )
        ai.forEach { a -> QMenQatorUi(QMenQator(a.id, ctx.asbobNomi(a), ctx.asbobTavsifi(a), QIcons.Bot), onClick = onJarvis) }
    }
}

/** The workplaces the sheet offers in the A shell: SINOV / duplicate personal ones hidden, the current one always shown. */
fun qobiqIshJoylari(all: List<Workplace>, joriyId: Long?): List<Workplace> = QobiqBalans.korinadigan(all, joriyId)
