package uz.anncorp.smeta.feature.home

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import uz.anncorp.smeta.R
import androidx.compose.runtime.remember
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QBottomNav
import uz.anncorp.qurai.ui.nav.QNav
import uz.anncorp.qurai.ui.nav.QNavSection
import uz.anncorp.qurai.ui.nav.QQobiqShell
import uz.anncorp.qurai.ui.nav.QRailItem
import uz.anncorp.smeta.core.qobiq.QobiqBolimKorinish
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.i18n.SiteI18n
import androidx.compose.foundation.layout.navigationBarsPadding
import uz.anncorp.smeta.core.data.NativeTarget
import uz.anncorp.smeta.core.data.isBossRole
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.ui.OutboxBanner
import uz.anncorp.smeta.core.ui.QurLogo
import uz.anncorp.smeta.feature.company.CabinetSheet
import uz.anncorp.smeta.feature.company.WorkplaceSheet
import uz.anncorp.smeta.feature.hub.HubScreen
import uz.anncorp.smeta.feature.onboarding.OnboardingScreen
import uz.anncorp.smeta.feature.profile.ProfileScreen
import uz.anncorp.smeta.feature.today.TodayScreen
import uz.anncorp.smeta.feature.ombor.OmborScreen
import uz.anncorp.smeta.feature.work.BannerViewModel
import uz.anncorp.smeta.feature.work.ObjectsScreen

private const val OMBOR_TAB = 5
/** New shell only: the tool grid (Asboblar). Bosh = Bugun (tab 3), Profil = tab 4. */
private const val ASBOB_TAB = 6
/** New shell only: chats + objects («Suhbat») and the AI place. */
private const val SUHBAT_TAB = 7
private const val AI_TAB = 8

/** Bottom bar = sections of the ONE navigation model (QNav: Bugun, Obyekt, Hujjatlar ...) + "Yana" (hub of all modules) + Profile. */
private fun navSections(): List<QNavSection> {
    fun s(id: String) = QNav.sections.first { it.id == id }
    return listOf(s("bugun"), s("obyekt"), s("hujjatlar"), QNavSection("yana", "Yana", QIcons.Menu, emptyList()), QNavSection("profil", "Profil", QIcons.User, emptyList()))
}
private fun tabOfSection(id: String): Int = when (id) { "bugun" -> 3; "obyekt" -> 1; "hujjatlar" -> 2; "profil" -> 4; else -> 0 }
private fun sectionOfTab(tab: Int): String = when (tab) { 3 -> "bugun"; 1 -> "obyekt"; 2 -> "hujjatlar"; 4 -> "profil"; else -> "yana" }

/**
 * Rail / bottom tabs of variant A come from the shared registry v3 (`bolimlar("android")`, filtered by `kim`): no hard-coded list. The rail shows every section of this
 * platform (Pult is web-only), the phone bottom bar those with `tabbar` (Kompaniya stays off it). Titles from the site's i18n copy.
 */
internal fun qobiqRail(w: Workplace?, til: String?, tabbar: Boolean = false): List<QRailItem> {
    val k = QobiqBolimKorinish.kontekst(w)
    val list = if (tabbar) QobiqBolimKorinish.tabbar("android", k) else QobiqBolimKorinish.rail("android", k)
    return list.map { QRailItem(it.kod, SiteI18n.t(it.nom, til), QIcons.byName[it.belgi] ?: QIcons.House) }
}

/** Registry section code -> this app's tab (null: no screen of its own, the site page opens). */
internal fun qobiqTabOf(kod: String): Int? = when (kod) { "bosh" -> 3; "men" -> 4; "suhbat" -> SUHBAT_TAB; "ai" -> AI_TAB; "asboblar" -> ASBOB_TAB; else -> null }

internal fun qobiqKodOf(tab: Int): String = when (tab) { 3 -> "bosh"; 4 -> "men"; SUHBAT_TAB -> "suhbat"; AI_TAB -> "ai"; else -> "asboblar" }
private data class Tab(@StringRes val label: Int, val icon: ImageVector)

// 0 Apps (hub), 1 Objects, 2 Approvals, 3 Today, 4 Profile. Fact and Photo are hub modules (and live on the object card).
private val Tabs = listOf(
    Tab(R.string.nav_apps, QIcons.Menu),
    Tab(R.string.nav_objects, QIcons.FolderKanban),
    Tab(R.string.nav_approval, QIcons.CircleCheck),
    Tab(R.string.nav_today, QIcons.CalendarDays),
    Tab(R.string.nav_profile, QIcons.User),
)

@Composable
fun HomeScreen(
    onOpenObject: (Long) -> Unit, onOpenFakt: (Long) -> Unit, onOpenApproval: (Long) -> Unit, onOutbox: () -> Unit,
    onPickFakt: () -> Unit, onPickPhoto: () -> Unit,
    onJarvis: () -> Unit = {}, onRahbar: () -> Unit = {}, onZayavka: () -> Unit = {}, onM29: () -> Unit = {}, onInvite: () -> Unit = {}, onInvites: () -> Unit = {}, onNotifications: () -> Unit = {}, onSettings: () -> Unit = {}, onKompaniya: () -> Unit = {},
    onModule: (NativeTarget) -> Unit = {},
    onKabinet: (String) -> Unit = {},
    vm: HomeViewModel = hiltViewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val signOut by vm.signOutUi.collectAsStateWithLifecycle()
    var tab by rememberSaveable { mutableIntStateOf(if (state.qobiq) 3 else 0) }
    var sheet by rememberSaveable { mutableStateOf(false) }
    var cabinetSheet by rememberSaveable { mutableStateOf(false) }
    var searchSheet by rememberSaveable { mutableStateOf(false) }
    var asbobQuery by rememberSaveable { mutableStateOf("") }
    // Native Bitim screen (Asboblar «Bitimlar», Suhbat button, search): bitimKab = the cabinet filter of the registry (null = all deals).
    var bitimOpen by rememberSaveable { mutableStateOf(false) }
    var bitimKab by rememberSaveable { mutableStateOf<String?>(null) }
    var obunaOpen by rememberSaveable { mutableStateOf(false) }
    val openBitim: (uz.anncorp.smeta.core.qobiq.QobiqBitim.Kirish) -> Unit = { k ->
        bitimKab = (k as? uz.anncorp.smeta.core.qobiq.QobiqBitim.Kirish.Kabinet)?.kabinet?.kod
        bitimOpen = true
    }
    val workspace by vm.workspace.collectAsStateWithLifecycle()
    // F3 push: WS faqat ilova oldingi planda; Bosh nishoni — suhbatlardagi o'qilmaganlar (push'dan).
    val push by vm.pushHolat.collectAsStateWithLifecycle()
    androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_START) { vm.pushBoshla() }
    androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_STOP) { vm.pushToxtat() }
    val openObject: (Long) -> Unit = { vm.opened(it); onOpenObject(it) }

    // A fresh account (Google / Telegram / e-mail sign-up) has no workplace: create one, join with a code, or carry on without.
    if (!state.loading && !state.failed && ((state.selected == null && !state.skipped) || state.forceOnboard)) {
        OnboardingScreen(
            busy = state.onboardBusy, error = state.onboardError, onCreate = vm::createCompany, onJoin = vm::joinCompany,
            onSkip = vm::skipOnboarding, onClearError = vm::clearOnboardError, onInvites = onInvites,
            trial = state.sinov?.takeIf { it.canStart && state.selected == null }, trialBusy = state.sinovBusy, trialError = state.sinovError, onTrial = vm::startTrial,
            forced = state.selected != null,
        )
        return
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Column {
                if (state.qobiq) QobiqUstBar(state.selected, qobiqIshJoylari(state.workplaces, state.selected?.companyId), onPicker = { sheet = true }, onSearch = { searchSheet = true }, onBalans = { onSettings() }, onObuna = { obunaOpen = true })
                else WorkplaceBar(state.selected, state.workplaces.size > 1, workspace, onCabinets = { cabinetSheet = true }) { sheet = true }
                uz.anncorp.smeta.feature.company.ContextBar(); UpdateBanner()
            }
        },
        // With the keyboard open the bar would sit under it and push the content below the keyboard (Ombor command field was hidden): drop it, the Scaffold then pads for the IME.
        bottomBar = {
            if (!state.qobiq && androidx.compose.foundation.layout.WindowInsets.Companion.ime.getBottom(androidx.compose.ui.platform.LocalDensity.current) == 0) {
                // The website's work places (same names and order, shared QNav) + "Yana" (all modules) + Profile, in the shared bottom bar.
                val sections = remember { navSections() }
                QBottomNav(
                    sections, selectedSection = sectionOfTab(tab), onSection = { if (it.id == "hujjatlar") onModule(NativeTarget.HUJJAT) else tab = tabOfSection(it.id) },
                    modifier = Modifier.navigationBarsPadding(), onMore = { tab = 0 },
                )
            }        },
    ) { padding ->
        val content: @Composable () -> Unit = {
            when {
                state.loading && state.workplaces.isEmpty() -> Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    CircularProgressIndicator()
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.home_loading), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                state.qobiq && obunaOpen -> { BackHandler { obunaOpen = false }; ObunaScreen(hiltViewModel(), uz.anncorp.smeta.core.qobiq.QobiqBalans.shaxsiy(state.workplaces)?.companyId, uz.anncorp.smeta.core.qobiq.QobiqBalans.tashkilot(state.selected)?.companyId, state.selected?.companyId) { obunaOpen = false } }
                state.qobiq && bitimOpen -> { BackHandler { bitimOpen = false }; uz.anncorp.smeta.feature.bitim.BitimScreen(state.selected?.companyId, bitimKab, onOrqaga = { bitimOpen = false }, onKabinet = onKabinet) }
                state.qobiq && tab == ASBOB_TAB -> QobiqAsboblarA(onNative = { routeNative(it, { t -> tab = t }, onPickFakt, onPickPhoto, onJarvis, onRahbar, onZayavka, onModule) }, onJarvis = onJarvis, onBitim = openBitim, query = asbobQuery)
                state.qobiq && tab == SUHBAT_TAB -> Column(Modifier.fillMaxSize()) {
                    val tilS = androidx.compose.ui.platform.LocalContext.current.resources.configuration.locales[0].language
                    uz.anncorp.qurai.ui.components.QButton(
                        SiteI18n.t(uz.anncorp.smeta.core.qobiq.QobiqBitim.GURUH_NOMI, tilS), { openBitim(uz.anncorp.smeta.core.qobiq.QobiqBitim.Kirish.Royxat) },
                        Modifier.padding(horizontal = 12.dp, vertical = 4.dp), kind = uz.anncorp.qurai.ui.components.QButtonKind.Secondary, icon = QIcons.FileSignature,
                    )
                    Box(Modifier.weight(1f)) { uz.anncorp.smeta.feature.suhbat.SuhbatBosh(onOpenObject = openObject) {} }
                }
                state.qobiq && tab == AI_TAB -> QobiqAiTab(onJarvis)
                tab == OMBOR_TAB -> { BackHandler { tab = 0 }; uz.anncorp.smeta.feature.ombor.OmborSkladScreen(onZayavka, onM29) }
                tab == 4 -> ProfileScreen(state, onTheme = vm::setTheme, onSwitch = { sheet = true }, onSignOut = vm::requestSignOut, onInvite = onInvite, onInvites = onInvites, onSettings = onSettings, onQobiq = vm::setQobiq)
                // New shell's Bosh: chats + objects in one list (as the site's /q/bosh), today's items below. The classic UI is unchanged.
                state.qobiq && tab == 3 -> QobiqBosh {
                    TabBody(state, tab, vm::load, openObject, onOpenFakt, onOpenApproval, { tab = it }, onOutbox, onPickFakt, onPickPhoto, vm::resumeOnboarding, onJarvis, onRahbar, onNotifications, onZayavka, onModule)
                }
                else -> TabBody(state, tab, vm::load, openObject, onOpenFakt, onOpenApproval, { tab = it }, onOutbox, onPickFakt, onPickPhoto, vm::resumeOnboarding, onJarvis, onRahbar, onNotifications, onZayavka, onModule)
            }
        }
        Box(Modifier.padding(padding).imePadding().fillMaxSize()) {
            if (state.qobiq) {
                // New shell: places from the site registry (Bosh, Asboblar) + the app's own Profil; a tool opened from Asboblar keeps "Asboblar" lit, Back returns to the grid.
                val til = androidx.compose.ui.platform.LocalContext.current.resources.configuration.locales[0].language
                val places = remember(state.selected, til) { qobiqRail(state.selected, til) }
                val bottom = remember(state.selected, til) { qobiqRail(state.selected, til, tabbar = true) }
                val ust: QobiqUstViewModel = hiltViewModel()
                val ctxK = androidx.compose.ui.platform.LocalContext.current
                if (tab != 3 && tab != 4 && tab != ASBOB_TAB && tab != SUHBAT_TAB && tab != AI_TAB) BackHandler { tab = ASBOB_TAB }
                val keyboardOpen = androidx.compose.foundation.layout.WindowInsets.Companion.ime.getBottom(androidx.compose.ui.platform.LocalDensity.current) > 0
                QQobiqShell(
                    places, selected = qobiqKodOf(tab),
                    onSelect = { id -> bitimOpen = false; obunaOpen = false;qobiqTabOf(id)?.let { tab = it } ?: if (id == "kompaniya") onKompaniya() else ust.ochVeb(QobiqIlova.biletYol(id), "/q/$id") { ctxK.brauzerdaOch(it) } },
                    bottomItems = bottom,
                    modifier = Modifier.navigationBarsPadding(), showBar = !keyboardOpen, badges = mapOf("bosh" to push.oqilmagan),
                ) { content() }
            } else content()
        }
    }

    if (cabinetSheet) workspace?.let { w -> CabinetSheet(w.cabinets, onPick = { vm.chooseCabinet(it); cabinetSheet = false }, onDismiss = { cabinetSheet = false }) }
    if (searchSheet) QobiqQidiruvSheet(onObyekt = { searchSheet = false; openObject(it) }, onAsbob = { a -> searchSheet = false; asbobQuery = a.nom; tab = ASBOB_TAB }, onBitim = { k -> searchSheet = false; openBitim(k) }, onYop = { searchSheet = false })
    if (sheet) WorkplaceSheet(if (state.qobiq) qobiqIshJoylari(state.workplaces, state.selected?.companyId) else state.workplaces, state.selected, onPick = { vm.select(it); sheet = false }, onDismiss = { sheet = false })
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
private fun WorkplaceBar(selected: Workplace?, canSwitch: Boolean, workspace: uz.anncorp.smeta.core.data.Workspace?, onCabinets: () -> Unit, onClick: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.background) {
        Row(
            Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 20.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            QurLogo(26.dp)
            Spacer(Modifier.width(12.dp))
            Row(
                Modifier.weight(1f).then(if (canSwitch) Modifier.clickable(onClick = onClick) else Modifier),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    selected?.nom?.ifBlank { null } ?: "QURAI", style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false),
                )
                if (canSwitch) Icon(QIcons.ChevronDown, contentDescription = stringResource(R.string.workplace_switch), tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            // The chip is the active CABINET (party) from the server; with several cabinets it opens the switcher. Old server: plain role chip.
            if (workspace != null && workspace.partyName.isNotBlank()) {
                val several = workspace.cabinets.size > 1
                Row(Modifier.then(if (several) Modifier.clickable(onClick = onCabinets) else Modifier), verticalAlignment = Alignment.CenterVertically) {
                    RoleChip(workspace.partyName)
                    if (several) Icon(QIcons.ChevronDown, contentDescription = stringResource(R.string.ws_cabinet_switch), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else selected?.rol?.takeIf { it.isNotBlank() }?.let { RoleChip(it) }
        }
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

/** ONE routing of a native module target to a Home tab or a screen: the classic hub and the new shell's Asboblar grid both use it. */
private fun routeNative(
    target: NativeTarget, goTab: (Int) -> Unit, onPickFakt: () -> Unit, onPickPhoto: () -> Unit, onJarvis: () -> Unit, onRahbar: () -> Unit, onZayavka: () -> Unit, onModule: (NativeTarget) -> Unit,
) {
    when (target) {
        NativeTarget.OBJECTS -> goTab(1)
        NativeTarget.APPROVALS -> onModule(NativeTarget.APPROVALS)
        NativeTarget.TODAY -> goTab(3)
        NativeTarget.FAKT -> onPickFakt()
        NativeTarget.PHOTO -> onPickPhoto()
        NativeTarget.WAREHOUSE -> goTab(OMBOR_TAB)
        NativeTarget.JARVIS -> onJarvis()
        NativeTarget.RAHBAR -> onRahbar()
        NativeTarget.ZAYAVKA -> onZayavka()
        else -> onModule(target)
    }
}

@Composable
private fun TabBody(
    state: HomeState, tab: Int, onRetry: () -> Unit, onOpenObject: (Long) -> Unit, onOpenFakt: (Long) -> Unit, onOpenApproval: (Long) -> Unit,
    onGoTab: (Int) -> Unit, onOutbox: () -> Unit, onPickFakt: () -> Unit, onPickPhoto: () -> Unit, onOnboard: () -> Unit, onJarvis: () -> Unit, onRahbar: () -> Unit, onNotifications: () -> Unit, onZayavka: () -> Unit, onModule: (NativeTarget) -> Unit,
    banner: BannerViewModel = hiltViewModel(),
) {
    val bannerState by banner.state.collectAsStateWithLifecycle()
    val work = tab == 0 || tab == 1
    Column(Modifier.fillMaxSize()) {
        if (work) OutboxBanner(bannerState, onOutbox)
        if (state.offline && !work) {
            Surface(color = MaterialTheme.colorScheme.surfaceContainerHigh, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.offline_banner), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.tertiary, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
            }
        }
        if (state.failed) {
            Column(Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text(stringResource(R.string.err_server), color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                TextButton(onClick = onRetry) { Text(stringResource(R.string.retry)) }
            }
        } else if (tab == 0) {
            HubScreen(
                onNative = { target -> routeNative(target, onGoTab, onPickFakt, onPickPhoto, onJarvis, onRahbar, onZayavka, onModule) },
                onObject = onOpenObject, onFakt = onOpenFakt, onOnboard = onOnboard, onNotifications = onNotifications,
            )
        } else if (state.selected == null && !state.loading) {
            Column(Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Text(stringResource(R.string.workplace_none), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onBackground)
                Spacer(Modifier.height(8.dp))
                Text(stringResource(R.string.workplace_none_hint), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                TextButton(onClick = onOnboard) { Text(stringResource(R.string.hub_no_company_action)) }
            }
        } else if (tab == 1) {
            ObjectsScreen(onOpen = onOpenObject)
        } else {
            TodayScreen(onOpenApprovals = { onModule(NativeTarget.APPROVALS) }, onOutbox = onOutbox, showRahbar = isBossRole(state.selected?.rol), onRahbar = onRahbar)
        }
    }
}
