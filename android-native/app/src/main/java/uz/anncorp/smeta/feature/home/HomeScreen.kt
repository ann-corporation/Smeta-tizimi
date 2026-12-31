package uz.anncorp.smeta.feature.home

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QQobiqShell
import uz.anncorp.qurai.ui.nav.QQobiqTelefon
import uz.anncorp.qurai.ui.nav.QRailItem
import uz.anncorp.qurai.ui.nav.QSahifaSarlavha
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ModuleDef
import uz.anncorp.smeta.core.data.NativeTarget
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.isBossRole
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import uz.anncorp.smeta.core.qobiq.QobiqBolimKorinish
import uz.anncorp.smeta.core.qobiq.QobiqMen
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma
import uz.anncorp.smeta.core.ui.OutboxBanner
import uz.anncorp.smeta.feature.company.CabinetSheet
import uz.anncorp.smeta.feature.company.WorkplaceSheet
import uz.anncorp.smeta.feature.onboarding.OnboardingScreen
import uz.anncorp.smeta.feature.profile.ProfileScreen
import uz.anncorp.smeta.feature.today.TodayScreen
import uz.anncorp.smeta.feature.web.LocalVebOch
import uz.anncorp.smeta.feature.work.BannerViewModel
import uz.anncorp.smeta.feature.work.ObjectsScreen

/*
 * ILOVANING YAGONA QOBIG'I — saytning `/q` qobig'i bilan bir muhit (Variant A, Telegramday). Ikkinchi (klassik) qobiq yo'q.
 * Bo'limlar, tartib va nomlar `qobiq-reestr.json` dan (shared `QobiqNav` / `QobiqBolimKorinish`); bu faylda menyu ro'yxati YOZILMAGAN.
 * Hamma rol uchun birinchi ekran — Bosh; rolga qarab faqat ko'rinadigan bo'lim va asboblar farq qiladi.
 */

/**
 * Rail / bottom tabs of variant A come from the shared registry v3 (`bolimlar("android")`, filtered by `kim`): no hard-coded list. The rail shows every section of this
 * platform (Pult is web-only), the phone bottom bar those with `tabbar` (Kompaniya stays off it). Titles from the site's i18n copy.
 */
internal fun qobiqRail(w: Workplace?, til: String?, tabbar: Boolean = false): List<QRailItem> {
    val k = QobiqBolimKorinish.kontekst(w)
    val list = if (tabbar) QobiqBolimKorinish.tabbar("android", k) else QobiqBolimKorinish.rail("android", k)
    return list.map { QRailItem(it.kod, SiteI18n.t(it.nom, til), QIcons.byName[it.belgi] ?: QIcons.House) }
}

/** Registry section code -> this app's tab (null: not a tab — Kompaniya opens its own screen from Men / the rail). */
internal fun qobiqTabOf(kod: String): Int? = when (kod) { "bosh" -> TAB_BOSH; "men" -> TAB_MEN; "suhbat" -> TAB_SUHBAT; "ai" -> TAB_AI; "asboblar" -> TAB_ASBOB; else -> null }

internal fun qobiqKodOf(tab: Int): String = qobiqFaolBolim(QobiqHolat(tab))

@Composable
fun HomeScreen(
    onOpenObject: (Long) -> Unit, onOpenFakt: (Long) -> Unit, onOpenApproval: (Long) -> Unit, onOutbox: () -> Unit,
    onPickFakt: () -> Unit, onPickPhoto: () -> Unit,
    onJarvis: () -> Unit = {}, onRahbar: () -> Unit = {}, onZayavka: () -> Unit = {}, onM29: () -> Unit = {}, onInvite: () -> Unit = {}, onInvites: () -> Unit = {}, onNotifications: () -> Unit = {}, onSettings: () -> Unit = {}, onKompaniya: () -> Unit = {},
    onModule: (NativeTarget) -> Unit = {},
    onKabinet: (String) -> Unit = {},
    /** NavHost marshruti (obyekti ma'lum modul: `smeta/12`, `f2/12` ...). */
    onRoute: (String) -> Unit = {},
    vm: HomeViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val signOut by vm.signOutUi.collectAsStateWithLifecycle()
    // Birinchi ekran — reestrning uy bo'limi (Bosh), hamma rol uchun.
    var tab by rememberSaveable { mutableIntStateOf(qobiqTabOf(QobiqNav.birinchiEkran()) ?: TAB_BOSH) }
    var bitimOpen by rememberSaveable { mutableStateOf(false) }
    var bitimKab by rememberSaveable { mutableStateOf<String?>(null) }
    var obunaOpen by rememberSaveable { mutableStateOf(false) }
    var kutOpen by rememberSaveable { mutableStateOf(false) }
    var menNativ by rememberSaveable { mutableStateOf<String?>(null) }
    var sheet by rememberSaveable { mutableStateOf(false) }
    var cabinetSheet by rememberSaveable { mutableStateOf(false) }
    var searchSheet by rememberSaveable { mutableStateOf(false) }
    var plusSheet by rememberSaveable { mutableStateOf(false) }
    val workspace by vm.workspace.collectAsStateWithLifecycle()
    // F3 push: WS faqat ilova oldingi planda; Bosh nishoni — suhbatlardagi o'qilmaganlar (push'dan).
    val push by vm.pushHolat.collectAsStateWithLifecycle()
    androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_START) { vm.pushBoshla() }
    androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_STOP) { vm.pushToxtat() }
    val openObject: (Long) -> Unit = { vm.opened(it); onOpenObject(it) }

    // Haydovchi yo'li (docs/HAYDOVCHI_YOLI.md): kompaniyasiz — mashina shu yerda kiritiladi, keyin haydovchi qobig'i ochiladi.
    var haydovchiRoyxat by rememberSaveable { mutableStateOf(false) }
    val haydovchi = { haydovchiRoyxat = true }
    // «Tor rol qobig'i»: a person whose only job is driving gets the driver shell (no construction sections, no invite-code screen).
    val torVm: uz.anncorp.smeta.feature.haydovchi.TorViewModel = hiltViewModel()
    val tor by torVm.state.collectAsStateWithLifecycle()
    LaunchedEffect(state.session?.userId) { torVm.sora() }
    val torQ = uz.anncorp.smeta.core.qobiq.TorRollar.HAYDOVCHI
    // Decided from live server answers when there are any; otherwise the last answer the server gave on this phone.
    val jonli = if (!state.loading && !state.failed && !state.offline && state.session != null && tor.soraldi) {
        uz.anncorp.smeta.core.qobiq.torHolat(torQ, state.session?.rol, state.workplaces, tor.profilBor == true)
    } else null
    // An unanswered profile question is not a «no»: keep the remembered answer then.
    val torHol = if (jonli == uz.anncorp.smeta.core.qobiq.TorHolat.YOQ && tor.profilBor == null) tor.kesh ?: jonli else jonli ?: tor.kesh
    LaunchedEffect(jonli, tor.profilBor) { if (jonli != null && (tor.profilBor != null || jonli != uz.anncorp.smeta.core.qobiq.TorHolat.YOQ)) torVm.saqla(jonli) }
    val torFokus = torHol?.let { uz.anncorp.smeta.core.qobiq.torQobiqTanla(torQ, it, tor.tanlov) }
    LaunchedEffect(torHol, torFokus) {
        if (torHol != null) uz.anncorp.smeta.feature.haydovchi.TorRejim.joriy.value =
            torFokus?.let { uz.anncorp.smeta.feature.haydovchi.TorRejim.Holat.Tor(it) } ?: uz.anncorp.smeta.feature.haydovchi.TorRejim.Holat.Oddiy
    }
    if (torFokus != null) {
        uz.anncorp.smeta.feature.haydovchi.HaydovchiQobiq(
            torFokus, tor.qadamlarKorildi, torVm::qadamlarKorildi,
            onToliq = if (torHol == uz.anncorp.smeta.core.qobiq.TorHolat.ARALASH) ({ torVm.tanla(false) }) else null, onChiqish = vm::requestSignOut,
        )
        SignOutDialog(signOut, onSend = vm::sendThenSignOut, onKeep = vm::keepAndSignOut, onDelete = vm::deleteAndSignOut, onCancel = vm::cancelSignOut)
        return
    }
    // Nothing remembered yet and the server has not answered: wait, rather than flash the construction screens at a driver.
    if (torHol == null && !state.failed && !state.offline && (state.loading || !tor.soraldi)) {
        Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) { CircularProgressIndicator() }
        return
    }

    val vebOch = LocalVebOch.current
    // The vehicle form stays up until the server confirms the profile: the workplace screen must not flash in between.
    LaunchedEffect(tor.profilBor) { if (tor.profilBor == true) haydovchiRoyxat = false }
    if (haydovchiRoyxat) {
        uz.anncorp.smeta.feature.haydovchi.HaydovchiRoyxatSahifa(onOrqaga = { haydovchiRoyxat = false }, onTayyor = {
            torVm.sora()
            // Someone with other work stays in the normal shell: open the driver screen for him. A driver-only account gets the driver shell by itself.
            val h = uz.anncorp.smeta.core.qobiq.torHolat(torQ, state.session?.rol, state.workplaces, profilBor = true)
            if (h == uz.anncorp.smeta.core.qobiq.TorHolat.ARALASH && !tor.tanlov) { haydovchiRoyxat = false; onRoute("haydovchi") }
        })
        return
    }

    // A fresh account (Google / Telegram / e-mail sign-up) has no workplace: create one, join with a code, drive, or carry on without.
    if (!state.loading && !state.failed && ((state.selected == null && !state.skipped) || state.forceOnboard)) {
        OnboardingScreen(
            busy = state.onboardBusy, error = state.onboardError, onCreate = vm::createCompany, onJoin = vm::joinCompany,
            onSkip = vm::skipOnboarding, onClearError = vm::clearOnboardError, onInvites = onInvites,
            trial = state.sinov?.takeIf { it.canStart && state.selected == null }, trialBusy = state.sinovBusy, trialError = state.sinovError, onTrial = vm::startTrial,
            forced = state.selected != null, onDriver = haydovchi,
        )
        return
    }

    val ctx = LocalContext.current
    val til = ctx.til
    val korinish = rememberQobiqKorinish()
    val tor5 = if (state.session?.rol == "superadmin") null else uz.anncorp.smeta.core.qobiq.rolUyi(state.selected?.rol)
    val holat = QobiqHolat(tab, bitimOpen, obunaOpen, kutOpen)
    fun qoy(h: QobiqHolat) { tab = h.tab; bitimOpen = h.bitim; obunaOpen = h.obuna; kutOpen = h.kut; menNativ = null }

    fun ochModul(m: ModuleDef) {
        when (val t = m.target ?: return) {
            NativeTarget.OBJECTS -> qoy(qobiqBolimga(TAB_OBYEKTLAR))
            NativeTarget.TODAY -> qoy(qobiqBolimga(TAB_BUGUN))
            NativeTarget.WAREHOUSE -> qoy(qobiqBolimga(TAB_OMBOR))
            NativeTarget.FAKT -> onPickFakt()
            NativeTarget.PHOTO -> onRoute("pick/fotolar")
            NativeTarget.JARVIS -> onJarvis()
            NativeTarget.RAHBAR -> onRahbar()
            NativeTarget.ZAYAVKA -> onZayavka()
            else -> onModule(t)
        }
    }

    /** BITTA ochish yo'li: Asboblar, qidiruv, «+», Kutilmoqda kartasi, Men va ro'yxat qatorlari — hammasi shu orqali (shared `QobiqNishon`). */
    fun och(n: QobiqNishon) {
        when (n) {
            is QobiqNishon.Bolim -> qobiqTabOf(n.kod)?.let { qoy(qobiqBolimga(it)) } ?: when (n.kod) {
                "kompaniya" -> onKompaniya()
                "logistika" -> onRoute("logistika")
                else -> Unit
            }
            is QobiqNishon.Modul -> {
                val yol = n.obyektId?.let { modulObyektYoli(n.kod, it) }
                if (yol != null) onRoute(yol) else korinish.visible.firstOrNull { it.code == n.kod }?.let(::ochModul)
            }
            is QobiqNishon.Obyekt -> openObject(n.id)
            is QobiqNishon.Bitim -> {
                val sahifa = uz.anncorp.smeta.core.qobiq.QobiqBitim.kabinetlar().firstOrNull { it.kod == n.kabinetKod }?.sahifa
                val yol = sahifa?.let { uz.anncorp.smeta.core.qobiq.nativMarshrut(QobiqIlova.biletYol(it)) }
                if (yol != null) onRoute(yol) else { bitimKab = n.kabinetKod; bitimOpen = true }
            }
            is QobiqNishon.Sozlama -> when {
                n.qatlam == "kompaniya" -> onKompaniya()
                n.kod == null -> qoy(qobiqBolimga(TAB_MEN))
                n.kod!! in MEN_NATIV_ANDROID -> { qoy(qobiqBolimga(TAB_MEN)); menNativ = n.kod }
                else -> when (val a = QobiqNav.menAmal(n.kod!!)) {
                    QobiqNav.MenAmal.Sozlamalar -> onSettings()
                    QobiqNav.MenAmal.Bildirishnoma -> onNotifications()
                    QobiqNav.MenAmal.IshJoyi -> sheet = true
                    is QobiqNav.MenAmal.Veb -> vebOch(a.biletYol, SiteI18n.t(QobiqNav.menBolimlari().firstOrNull { it.kod == n.kod }?.nom ?: "Men", til))
                }
            }
            QobiqNishon.Ai -> onJarvis()
            is QobiqNishon.Veb -> if (!n.biletYol.startsWith("/")) onRoute(n.biletYol) else uz.anncorp.smeta.core.qobiq.nativMarshrut(n.biletYol)?.let(onRoute) ?: vebOch(n.biletYol, SiteI18n.t(n.nom, til))
            QobiqNishon.Yoq -> Unit
        }
    }

    // «Orqaga» — bitta qoida (qobiqOrqaga): ustki sahifa -> bo'lim -> Bosh; Bosh'da tizim «Orqaga»si. Ichki ekranning o'z BackHandler'i (keyin e'lon qilingan) ustun.
    val orqaga = qobiqOrqaga(holat)
    BackHandler(enabled = orqaga != null) { orqaga?.let(::qoy) }
    val orqagaMatn = stringResource(R.string.p1_back)

    Scaffold(
        containerColor = Q.colors.bg,
        topBar = {
            Column(Modifier.fillMaxWidth()) {
                Surface(color = Q.colors.surface) {
                    QobiqUstBar(
                        state.selected, qobiqIshJoylari(state.workplaces, state.selected?.companyId), onPicker = { sheet = true }, onSearch = { searchSheet = true },
                        onBalans = { och(QobiqNishon.Sozlama("men", "token")) }, onObuna = { obunaOpen = true }, onPlus = { plusSheet = true }, onBell = onNotifications,
                        // A field role has only its own buttons: search and «+» would open everything else.
                        qidiruv = uz.anncorp.smeta.core.qobiq.rolUyi(state.selected?.rol) == null || state.session?.rol == "superadmin",
                    )
                }
                uz.anncorp.smeta.feature.company.ContextBar(); UpdateBanner()
            }
        },
    ) { padding ->
        val content: @Composable () -> Unit = {
            when {
                state.loading && state.workplaces.isEmpty() -> Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    CircularProgressIndicator()
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.home_loading), color = Q.colors.textDim)
                }
                obunaOpen -> ObunaScreen(hiltViewModel(), QobiqBalans.shaxsiy(state.workplaces)?.companyId, QobiqBalans.tashkilot(state.selected)?.companyId, state.selected?.companyId) { obunaOpen = false }
                bitimOpen -> uz.anncorp.smeta.feature.bitim.BitimScreen(state.selected?.companyId, bitimKab, onOrqaga = { bitimOpen = false }, onKabinet = onKabinet)
                kutOpen -> QobiqKutilmoqdaOyna(onOrqaga = { kutOpen = false }, yol = { QobiqNav.hal(it, korinish.korinadi) }, onOch = ::och)
                menNativ != null -> MenNativSahifa(menNativ!!, state.selected, onObuna = { obunaOpen = true }, onOrqaga = { menNativ = null })
                tab == TAB_ASBOB -> QobiqAsboblarA(korinish, onOch = ::och, onModul = ::ochModul) { a ->
                    QobiqXotira.oxirgiYoz(ctx, state.selected?.companyId, uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib.Oxirgi(uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib.ASBOB, a.id, ctx.asbobNomi(a)))
                }
                tab == TAB_SUHBAT -> QobiqSuhbatTab(onOch = ::och)
                tab == TAB_AI -> QobiqAiTab(onJarvis)
                tab == TAB_MEN -> ProfileScreen(
                    state, bandlar = remember(state.selected) { QobiqMen.menTab(QobiqBolimKorinish.kontekst(state.selected), QobiqPlatforma.ANDROID) }, kabinet = workspace?.takeIf { it.cabinets.size > 1 }?.partyName,
                    onOch = ::och, onKabinet = { cabinetSheet = true }, onSwitch = { sheet = true }, onSignOut = vm::requestSignOut,
                haydovchiRejimi = if (torHol == uz.anncorp.smeta.core.qobiq.TorHolat.ARALASH) ({ torVm.tanla(true) }) else null,
                    onInvite = onInvite, onInvites = onInvites, onSettings = onSettings,
                )
                tab == TAB_OMBOR -> Column(Modifier.fillMaxSize()) {
                    QSahifaSarlavha(stringResource(R.string.mod_warehouse), { qoy(qobiqBolimga(TAB_ASBOB)) }, orqagaMatn = orqagaMatn)
                    uz.anncorp.smeta.feature.ombor.OmborAsbobKirish(onOch = { onRoute("ombor-asbob") })
                    Box(Modifier.weight(1f)) { uz.anncorp.smeta.feature.ombor.OmborSkladScreen(onZayavka, onM29, onKochirish = { onRoute("asbob/kochirish") }) }
                }
                tab == TAB_OBYEKTLAR -> Column(Modifier.fillMaxSize()) {
                    QSahifaSarlavha(SiteI18n.t("Barcha obyektlar", til), { qoy(qobiqBolimga(TAB_BOSH)) }, orqagaMatn = orqagaMatn)
                    Box(Modifier.weight(1f)) { IchkiSahifa(state, tab, vm::load, openObject, onOutbox, vm::resumeOnboarding, onRahbar, onHaydovchi = haydovchi) { onModule(NativeTarget.APPROVALS) } }
                }
                // Bugun = the same parts as the right pane of the Windows Bosh (shared model + ui-common QBugunOyna); the app's today list stays under them.
                tab == TAB_BUGUN -> Column(Modifier.fillMaxSize()) {
                    QSahifaSarlavha(SiteI18n.t("Bugun", til), { qoy(qobiqBolimga(TAB_BOSH)) }, orqagaMatn = orqagaMatn)
                    Box(Modifier.weight(1f)) {
                        QobiqBugunSahifa(state.selected?.companyId, korinish, onOch = ::och, onKutilmoqda = { kutOpen = true }, qoshimcha = {
                            IchkiSahifa(state, tab, vm::load, openObject, onOutbox, vm::resumeOnboarding, onRahbar, onHaydovchi = haydovchi) { onModule(NativeTarget.APPROVALS) }
                        }, ustBlok = {
                            // «Obyektda»: the on-site actions of the user's role, each one tap from here (Bosh -> Bugun -> action).
                            val amallar = remember(state.selected?.rol, korinish.korinadi) { uz.anncorp.smeta.feature.maydon.maydonAmallari(state.selected?.rol, korinish.korinadi) }
                            uz.anncorp.smeta.feature.maydon.MaydonPanel(amallar) { a ->
                                when (a) {
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.KUTILMOQDA -> kutOpen = true
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.FAKT -> onPickFakt()
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.FOTO -> onPickPhoto()
                                    // Work journal + «Qurilish maydoni» tabs (today, week plan, brigades, remarks): native over the site's own readers.
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.JURNAL -> onRoute("maydon?tab=jurnal")
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.KIRIM -> qoy(qobiqBolimga(TAB_OMBOR))
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.ZAYAVKA -> onRoute("zayavka/new")
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.AOSR -> onModule(NativeTarget.AOSR)
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.HSE -> onRoute("hse")
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.HOLAT -> onRoute("maydon?tab=bugun")
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.NARYAD -> onRoute("naryad")
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.REYS -> onRoute("haydovchi")
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.AI -> onJarvis()
                                    uz.anncorp.smeta.feature.maydon.MaydonAmal.BILDIRISH -> onNotifications()
                                }
                            }
                        })
                    }
                }
                // Field roles (usta, qorovul, ishchi): only their own few actions.
                tor5 != null -> RolUyiSahifa(tor5, ust = { state.selected?.let { uz.anncorp.smeta.feature.dala.DalaBosh(it.companyId, it.rol, onRoute) } }) { t ->
                    when (t) {
                        uz.anncorp.smeta.core.qobiq.RolTugma.FAKT -> onPickFakt()
                        uz.anncorp.smeta.core.qobiq.RolTugma.FOTO -> onPickPhoto()
                        uz.anncorp.smeta.core.qobiq.RolTugma.M29 -> onM29()
                        uz.anncorp.smeta.core.qobiq.RolTugma.IMZO -> onRoute("imzo")
                        uz.anncorp.smeta.core.qobiq.RolTugma.DARVOZA -> och(QobiqNav.hal("/admin/darvoza", korinish.korinadi))
                        uz.anncorp.smeta.core.qobiq.RolTugma.BUGUN -> qoy(qobiqBolimga(TAB_BUGUN))
                        uz.anncorp.smeta.core.qobiq.RolTugma.SUHBAT -> qoy(qobiqBolimga(TAB_SUHBAT))
                        uz.anncorp.smeta.core.qobiq.RolTugma.BILDIRISHNOMA -> onNotifications()
                    }
                }
                else -> Column(Modifier.fillMaxSize()) {
                    state.selected?.let { uz.anncorp.smeta.feature.dala.DalaBosh(it.companyId, it.rol, onRoute) }
                    Box(Modifier.weight(1f)) {
                        QobiqBoshTab(
                            cid = state.selected?.companyId, onOch = ::och, onKutilmoqda = { kutOpen = true }, onObyektlar = { qoy(qobiqBolimga(TAB_OBYEKTLAR)) }, onBugun = { qoy(qobiqBolimga(TAB_BUGUN)) }, onTaklif = onInvites,
                        )
                    }
                }
            }
        }
        Box(Modifier.padding(padding).imePadding().fillMaxSize()) {
            val klaviatura = WindowInsets.ime.getBottom(LocalDensity.current) > 0
            val nishonlar = mapOf("bosh" to push.oqilmagan)
            val tanla: (String) -> Unit = { id -> och(QobiqNishon.Bolim(id)) }
            fun faqatOzi(l: List<QRailItem>) = if (tor5 == null) l else l.filter { it.id in uz.anncorp.smeta.core.qobiq.ROL_UYI_BOLIMLAR }
            // Skaner belgisi, kamera emas: kamera belgisi «foto qo'shish» deb o'qilib, odam hujjat skaneriga tushib qolardi.
            val skaner = uz.anncorp.qurai.ui.nav.QMarkaz(uz.anncorp.qurai.ui.icons.QIcons.ScanLine, androidx.compose.ui.res.stringResource(uz.anncorp.smeta.R.string.skan_tugma)) { onRoute("skaner") }
            if (Q.layout.wide) {
                // Keng ekran (planshet): chap rels — reestrning hamma bo'limi (Kompaniya bilan), sayt va Windows'dagidek.
                val rels = remember(state.selected, til) { faqatOzi(qobiqRail(state.selected, til)) }
                val past = remember(state.selected, til) { faqatOzi(qobiqRail(state.selected, til, tabbar = true)) }
                QQobiqShell(rels, selected = qobiqFaolBolim(holat), onSelect = tanla, bottomItems = past, modifier = Modifier.navigationBarsPadding(), showBar = !klaviatura, badges = nishonlar) { content() }
                // Planshetda pastki tabbar yo'q: skaner tugmasi pastki o'rtada turadi.
                if (!klaviatura) androidx.compose.material3.FloatingActionButton(onClick = skaner.onClick, modifier = Modifier.align(androidx.compose.ui.Alignment.BottomCenter).navigationBarsPadding().padding(12.dp), shape = androidx.compose.foundation.shape.CircleShape) {
                    androidx.compose.material3.Icon(skaner.belgi, skaner.nom)
                }
            } else {
                val tablar = remember(state.selected, til) { faqatOzi(qobiqRail(state.selected, til, tabbar = true)) }
                QQobiqTelefon(tablar, tanlangan = qobiqFaolBolim(holat), onTanla = tanla, modifier = Modifier.navigationBarsPadding(), nishonlar = nishonlar, tabbar = !klaviatura, markaz = skaner) { content() }
            }
        }
    }

    if (cabinetSheet) workspace?.let { w -> CabinetSheet(w.cabinets, onPick = { vm.chooseCabinet(it); cabinetSheet = false }, onDismiss = { cabinetSheet = false }) }
    if (searchSheet) QobiqQidiruvSheet(state.selected, korinish, onOch = { searchSheet = false; och(it) }, onYop = { searchSheet = false })
    if (plusSheet) QobiqQoshishSheet(korinish, onOch = ::och, onYop = { plusSheet = false })
    if (sheet) WorkplaceSheet(qobiqIshJoylari(state.workplaces, state.selected?.companyId), state.selected, onPick = { vm.select(it); sheet = false }, onDismiss = { sheet = false })
    SignOutDialog(signOut, onSend = vm::sendThenSignOut, onKeep = vm::keepAndSignOut, onDelete = vm::deleteAndSignOut, onCancel = vm::cancelSignOut)
}

/** Unsent records at sign-out: send now / keep them on the device / delete them / stay signed in. */
@Composable
private fun SignOutDialog(ui: SignOutUi, onSend: () -> Unit, onKeep: () -> Unit, onDelete: () -> Unit, onCancel: () -> Unit) {
    when (ui) {
        SignOutUi.Idle -> Unit
        SignOutUi.Sending -> AlertDialog(
            onDismissRequest = {}, confirmButton = {},
            title = { Text(stringResource(R.string.p2_signout_title)) },
            text = { Row(verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp); Spacer(Modifier.width(12.dp)); Text(stringResource(R.string.p2_signout_sending)) } },
        )
        is SignOutUi.Confirm -> AlertDialog(
            onDismissRequest = onCancel,
            title = { Text(stringResource(R.string.p2_signout_title)) },
            text = {
                Column {
                    Text(if (ui.afterSend) pluralStringResource(R.plurals.p2_signout_left, ui.count, ui.count) else pluralStringResource(R.plurals.p2_signout_body, ui.count, ui.count))
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(R.string.p2_signout_keep_hint), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(Modifier.height(4.dp))
                    Text(stringResource(R.string.p2_signout_delete_hint), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            },
            confirmButton = {
                Column(horizontalAlignment = Alignment.End) {
                    if (ui.canSend) TextButton(onClick = onSend) { Text(stringResource(R.string.p2_signout_send)) }
                    TextButton(onClick = onKeep) { Text(stringResource(R.string.p2_signout_keep)) }
                    TextButton(onClick = onDelete) { Text(stringResource(R.string.p2_signout_delete), color = MaterialTheme.colorScheme.error) }
                    TextButton(onClick = onCancel) { Text(stringResource(R.string.p1_cancel)) }
                }
            },
        )
    }
}

@Composable
fun RoleChip(role: String) {
    Surface(color = MaterialTheme.colorScheme.primaryContainer, shape = RoundedCornerShape(50)) {
        Text(
            role.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

/** Bosh ichidagi ilova sahifalari: «Barcha obyektlar» (obyektlar ro'yxati, yuborilmaganlar belgisi bilan) va «Bugun» (bugungi ishlar). */
@Composable
private fun IchkiSahifa(
    state: HomeState, tab: Int, onRetry: () -> Unit, onOpenObject: (Long) -> Unit, onOutbox: () -> Unit, onOnboard: () -> Unit, onRahbar: () -> Unit,
    banner: BannerViewModel = hiltViewModel(), onHaydovchi: () -> Unit, onApprovals: () -> Unit,
) {
    val bannerState by banner.state.collectAsStateWithLifecycle()
    val obyektlar = tab == TAB_OBYEKTLAR
    Column(Modifier.fillMaxSize()) {
        if (obyektlar) OutboxBanner(bannerState, onOutbox)
        if (state.offline && !obyektlar) {
            Surface(color = Q.colors.surface2, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.offline_banner), style = MaterialTheme.typography.bodySmall, color = Q.colors.warn, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
            }
        }
        if (state.failed) {
            Column(Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text(stringResource(R.string.err_server), color = Q.colors.textDim, textAlign = TextAlign.Center)
                TextButton(onClick = onRetry) { Text(stringResource(R.string.retry)) }
            }
        } else if (state.selected == null && !state.loading) {
            Column(Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text(stringResource(R.string.workplace_none), style = MaterialTheme.typography.titleMedium, color = Q.colors.text)
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.workplace_none_hint), style = MaterialTheme.typography.bodyMedium, color = Q.colors.textDim, textAlign = TextAlign.Center)
                Spacer(Modifier.height(16.dp))
                Button(onClick = onHaydovchi) { Text(stringResource(R.string.ob_driver)) }
                TextButton(onClick = onOnboard) { Text(stringResource(R.string.hub_no_company_action)) }
            }
        } else if (obyektlar) {
            ObjectsScreen(onOpen = onOpenObject)
        } else {
            TodayScreen(onOpenApprovals = onApprovals, onOutbox = onOutbox, showRahbar = isBossRole(state.selected?.rol), onRahbar = onRahbar)
        }
    }
}
