package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.type
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.suhbat.PUSH_ZAXIRA_MS
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.PushSignal
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QAppShell
import uz.anncorp.qurai.ui.nav.QAsbob
import uz.anncorp.qurai.ui.nav.QAsboblar
import uz.anncorp.qurai.ui.nav.QAsbobGuruhi
import uz.anncorp.qurai.ui.nav.QNav
import uz.anncorp.qurai.ui.nav.QObyektTablari
import uz.anncorp.qurai.ui.nav.QQobiqShell
import uz.anncorp.qurai.ui.nav.QRailItem
import uz.anncorp.qurai.ui.screens.QBubble
import uz.anncorp.qurai.ui.screens.QChatItem
import uz.anncorp.qurai.ui.screens.QJarvisChat
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.ChatCursor
import uz.anncorp.smeta.core.data.ChatInfo
import uz.anncorp.smeta.core.data.ChatSnapshot
import uz.anncorp.smeta.core.data.ChatWrite
import uz.anncorp.smeta.core.data.JarvisRepository
import uz.anncorp.smeta.core.data.ChatMsg
import uz.anncorp.smeta.core.data.PendingJarvisWrite
import uz.anncorp.smeta.core.data.JarvisResult
import uz.anncorp.smeta.core.data.TodayRepository
import uz.anncorp.smeta.core.data.ObjectLeaf
import uz.anncorp.smeta.core.data.WorkScope
import uz.anncorp.smeta.core.data.scopeSummary
import uz.anncorp.smeta.core.data.scopedLeaves
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqBolimKorinish
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.feature.common.*
import java.util.UUID

/** Window-level shortcuts: the Window forwards key events here, the shell installs the handler while it is on screen. */
object Shortcuts {
    @Volatile var handler: ((KeyEvent) -> Boolean)? = null
    fun dispatch(e: KeyEvent): Boolean = handler?.invoke(e) ?: false
}

/** Lets a screen open another module by its id (the site reaches «Foto-dalil» through the module list, not the menu tree): set by the shell while it is on screen. */
object ModNav { @Volatile var go: ((String) -> Unit)? = null }

/** The pages this app implements: ids are those of the ONE navigation model ([QNav]) shared with Android and the website. */
enum class Mod(val id: String, val needsObject: Boolean) {
    Today("bugun", false), Objects("obyektlar", false), Smeta("smeta", true), F2("f2", true), Fakt("fakt", true), Foto("foto", true), Nakop("nakop", true),
    Narx("narx", false), Ombor("ombor", false), M29("m29", true), Taminot("zayavka", false), Zamena("zamena", true), Aosr("aosr", false), Naryad("naryad", false), Money("moliya", false), Docs("hujjat", false), Flow("aylanish", true), Notif("bildirish", false), Settings("sozlama", false),
    // Tools of the Asboblar catalogue that open on their own screen (before: signed website page): Rahbar paneli, Qarzdorlik, Shartnoma svodi, Xodimlar.
    Rahbar("rahbar", false), Qarzdor("qarzdor", false), Tomonlar("tomonlar", false), Xodim("xodim", false),
    // Bitim kabinetlari (QobiqIlova.BITIM_KABINET_IDLARI): Bitim tabidan (va Texnik nazorat nav bandidan) ochiladi, ekran — KabinetBolim (ui-common `kabinet`).
    Nazorat("nazorat", false), NazoratTekshiruv("nazorat-tekshiruv", false), NazoratJurnal("nazorat-jurnal", false), Zakazchik("zakazchik", false), Laboratoriya("laboratoriya", false),
    Subpudratchi("subpudratchi", false), Subpudrat("subpudrat", false), Yetkazuvchi("yetkazuvchi", false), Tender("tender", false), TenderOchiq("tender-ochiq", false);
    companion object { val ids: Set<String> = entries.map { it.id }.toSet(); fun of(id: String): Mod = entries.first { it.id == id } }
}

/** Jarvis chat state lives in the shell so the conversation survives switching modules and hiding the panel. */
class JarvisState {
    val msgs = mutableStateListOf<ChatMsg>()
    var chatId by mutableStateOf(UUID.randomUUID().toString())
    var busy by mutableStateOf(true)
    var saveIssue by mutableStateOf<JournalIssue?>(null)
    var needsHistory by mutableStateOf(false)
    var chats by mutableStateOf<List<ChatInfo>>(emptyList())
    var etag by mutableStateOf<String?>(null)
    var showChats by mutableStateOf(false)
    var input by mutableStateOf("")
    /** Write previews waiting for confirmation: message index -> server token (kept in memory only; a reloaded chat has no buttons). */
    val previews = androidx.compose.runtime.mutableStateMapOf<Int, String>()
    var recording by mutableStateOf(false)
    var transcribing by mutableStateOf(false)
    fun reset() { previews.clear(); msgs.clear(); chatId = UUID.randomUUID().toString(); etag = null; showChats = false; needsHistory = false }
}

@Composable
fun MainScreen(sv: Services, me: SessionUser) {
    val repo = remember(sv) { Repo(sv) }
    var places by remember { mutableStateOf<List<Workplace>>(emptyList()) }
    var place by remember { mutableStateOf<Workplace?>(null) }
    var mod by remember { mutableStateOf(Mod.entries.firstOrNull { it.id == System.getenv("QURAI_START") } ?: Mod.Today) }
    var tick by remember { mutableStateOf(0) }
    var jarvisOpen by remember { mutableStateOf(false) }
    var focusTick by remember { mutableStateOf(0) }
    var objId by remember { mutableStateOf<Long?>(null) }
    /** F-2 module: the company registry (all objects) or the chosen object's acts. */
    var f2Reestr by remember { mutableStateOf(false) }
    var scopeOpen by remember { mutableStateOf(false) }
    var scope by remember { mutableStateOf(WorkScope()) }
    var unread by remember { mutableStateOf(0) }
    var navbatOpen by remember { mutableStateOf(false) }
    // New Telegram-like shell (opt-in in Settings): rail "bosh" (Today) / "asboblar" (tool grid from the site registry); qTool = a tool is open inside Asboblar.
    val qobiq = DesktopPrefs.qobiq
    val uiScope = rememberCoroutineScope()
    // Places of variant A: bosh | suhbat | asboblar | ai | men (rail on Windows). Bosh and Men show a module through screenUi (Today / Notif, Settings); Asboblar a tool.
    fun placeOf(m: Mod) = when (m) { Mod.Today, Mod.Notif -> "bosh"; Mod.Settings -> "men"; else -> "asboblar" }
    var qSection by remember { mutableStateOf(placeOf(mod)) }
    var qTool by remember { mutableStateOf(placeOf(mod) == "asboblar") }
    var palitraOpen by remember { mutableStateOf(false) }
    var qoshOpen by remember { mutableStateOf(false) }
    // Native Bitim screen (Asboblar «Bitimlar», Suhbat button, Ctrl+K): [bitimKab] = the cabinet filter of the registry (null = all deals).
    var bitimOpen by remember { mutableStateOf(false) }
    var bitimKab by remember { mutableStateOf<String?>(null) }
    // Obuna ekrani (yuqori paneldagi halqa / «Obuna» tugmasi).
    var obunaOpen by remember { mutableStateOf(false) }
    /** Every module switch goes through here, so the classic menu, shortcuts, Disk links and the new shell stay in step. */
    fun openMod(id: String) {
        mod = Mod.of(id); jarvisOpen = false; bitimOpen = false; obunaOpen = false
        qSection = placeOf(mod); qTool = qSection == "asboblar"
    }
    // Offline write queue: resume after (re)login, replay on reconnect, show the count of undelivered writes.
    LaunchedEffect(sv) { sv.offline.resumeAfterLogin(); sv.offline.start(this) }
    val navbatRows by sv.offline.rows.collectAsState()
    val navbatBlocked by sv.offline.unavailable.collectAsState()
    val navbatN = navbatRows.unsentCount()
    val jarvis = remember(me.id, place?.companyId) { JarvisState() }
    // The language setting retranslates the shared menu titles (Android strings; unknown titles stay Uzbek).
    val lang = DesktopPrefs.lang
    val sections = remember(lang) { QNav.visible(Mod.ids).map { s -> s.copy(title = I18n.t(s.title, lang), items = s.items.map { it.copy(title = I18n.t(it.title, lang)) }) } }
    val order = remember(sections) { sections.flatMap { s -> s.items.map { it.id } } }

    LaunchedEffect(Unit) {
        val r = sv.read("joylarim", { sv.api.bff("/api/ish-joyi?bolim=joylarim") }) { b ->
            b.let { (it as? kotlinx.serialization.json.JsonObject)?.get("ish_joylari")?.arr()?.mapNotNull { e ->
                val o = e as? kotlinx.serialization.json.JsonObject ?: return@mapNotNull null
                Workplace(o["kompaniya_id"].num()?.toLong() ?: return@mapNotNull null, o["nom"].str().orEmpty(), o["turi"].str().orEmpty(), o["rol"].str().orEmpty(), o["obyektlar"].num()?.toInt() ?: 0, o["azolar"].num()?.toInt() ?: 0)
            } }
        }
        places = r.valueOrNull().orEmpty()
        place = place ?: places.firstOrNull()
    }
    DisposableEffect(Unit) { ModNav.go = { id -> runCatching { openMod(id) } }; onDispose { ModNav.go = null } }
    DisposableEffect(order, qobiq) {
        Shortcuts.handler = h@{ e ->
            if (e.type != KeyEventType.KeyDown) return@h false
            when {
                // Variant A: Ctrl+K = command palette (objects, tools); Jarvis stays on Ctrl+E and the rail's AI place. Classic shell keeps Ctrl+K = Jarvis.
                e.isCtrlPressed && e.key == Key.K -> { if (qobiq) palitraOpen = true else { jarvisOpen = !jarvisOpen; if (jarvisOpen) focusTick++ }; true }
                e.isCtrlPressed && e.key == Key.E -> { if (qobiq) { qSection = "ai"; qTool = false; focusTick++ } else { jarvisOpen = true; focusTick++ }; true }
                e.key == Key.F5 -> { tick++; true }
                e.isCtrlPressed && e.key.keyCode in digitKeys.keys -> { digitKeys[e.key.keyCode]?.let { i -> order.getOrNull(i)?.let { openMod(it) } }; true }
                else -> false
            }
        }
        onDispose { Shortcuts.handler = null }
    }
    val p = place
    LaunchedEffect(p?.companyId) {
        if (p == null) return@LaunchedEffect
        val tr = TodayRepository(sv.api)
        tr.unread()?.let { unread = it }
        if (sv.demo) return@LaunchedEffect
        // F3 push: bildirish signali (yoki WS qayta ulanishi) kelganda bir marta o'qiladi; 120 s polling o'rniga WS tushgandagina sekin zaxira.
        coroutineScope {
            launch { sv.push.hodisa.collect { h -> if ((h is PushHodisa.Signal && h.k == PushSignal.BILDIRISH) || h is PushHodisa.Qayta) tr.unread()?.let { unread = it } } }
            launch { while (true) { delay(PUSH_ZAXIRA_MS); if (!sv.push.holat.value.ochiq) tr.unread()?.let { unread = it } } }
        }
    }
    DisposableEffect(sv) { if (!sv.demo) sv.push.boshla(uiScope); onDispose { sv.push.toxtat() } }
    val pushHolat by sv.push.holat.collectAsState()
    val objects = if (p == null) null else load(p.companyId, tick) { repo.objects(p.companyId) }
    val list = objects.valueOrNull().orEmpty()
    // Loyiha > Shartnoma > Obyekt source; unreadable (no right / offline without copy) -> null and the screens show the plain list.
    val hierLoad = if (p == null) null else load(p.companyId, tick) { repo.hierarchy(p.companyId) }
    val hier = hierLoad.valueOrNull()
    // The chosen context is remembered per company (not in the demo).
    LaunchedEffect(p?.companyId) {
        if (p == null) return@LaunchedEffect
        scope = if (sv.demo) WorkScope() else TreePrefs.scope(p.companyId)
        objId = scope.obyektId
    }
    fun applyScope(s: WorkScope) { scope = s; s.obyektId?.let { objId = it }; if (p != null && !sv.demo) TreePrefs.setScope(p.companyId, s) }
    val leaves = remember(list) { list.map { ObjectLeaf(it.id, it.nom) } }
    val scoped = remember(leaves, hier, scope) { scopedLeaves(leaves, hier, scope).map { it.id }.toSet() }
    val shown = if (scope.loyihaId == null && scope.shartnomaId == null) list else list.filter { it.id in scoped }
    val obj = shown.firstOrNull { it.id == objId } ?: shown.firstOrNull()

    val qTop = rememberQobiqTop(sv, places, p, tick, qobiq)
    /** Bitim entry (Asboblar band / Ctrl+K result): the native Bitim screen, filtered by the cabinet when one is given. */
    fun openBitim(k: QobiqBitim.Kirish) {
        bitimKab = (k as? QobiqBitim.Kirish.Kabinet)?.kabinet?.kod
        bitimOpen = true; jarvisOpen = false; obunaOpen = false
    }
    /** One way to open a tool of the A catalogue: own screen, signed website page, or the AI place; «Keyin» does nothing. */
    fun openAsbob(a: AsbobTavsif) {
        when (AsbobKatalog.yol(a, Mod.ids)) {
            AsbobKatalog.Yol.NATIV -> a.ilovaId?.let { openMod(it) }
            AsbobKatalog.Yol.VEB -> a.veb?.let { k -> uiScope.launch { openWebSigned(sv, k) } }
            AsbobKatalog.Yol.AI -> { qSection = "ai"; qTool = false; jarvisOpen = false; focusTick++ }
            AsbobKatalog.Yol.KEYIN -> Unit
        }
    }
    val jarvisPanel: @Composable () -> Unit = {
        if (p != null) JarvisPanel(sv, p, obj, jarvis, focusTick) { jarvisOpen = false }
    }
    val topBarUi: @Composable () -> Unit = {
            Row(Modifier.fillMaxWidth().padding(horizontal = Q.layout.gutter, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                QSelect(place, places, { it.nom.ifBlank { "Kompaniya" } + " (${it.rol})" }, { place = it; objId = null }, placeholder = "Kompaniya tanlang", minWidth = if (Q.layout.wide) 220 else 120, modifier = Modifier.weight(1f, fill = false))
                QButton(
                    if (Q.layout.wide) (scopeSummary(scope, hier, leaves, I18n.s("ier_no_loyiha", "Loyihasiz"), I18n.s("ier_no_shartnoma", "Shartnomasiz")) ?: I18n.s("ier_context_all", "Kontekst: hammasi")) else "",
                    { scopeOpen = true }, kind = if (scope.isEmpty) QButtonKind.Secondary else QButtonKind.Primary, icon = QIcons.FolderKanban,
                )
                if (mod.needsObject) QSelect(obj, shown, { it.nom }, { applyScope(scope.copy(obyektId = it.id)) }, placeholder = "Obyekt tanlang", minWidth = if (Q.layout.wide) 240 else 120, modifier = Modifier.weight(1f, fill = false))
                Box(Modifier.weight(1f))
                sv.demoNet?.let { net -> QButton(if (net.offline) DemoTx.offlineOn else DemoTx.offlineOff, { net.offline = !net.offline; if (!net.offline) sv.offline.kick() }, kind = if (net.offline) QButtonKind.Danger else QButtonKind.Ghost, icon = QIcons.RefreshCw) }
                if (navbatN > 0 || navbatBlocked != null) QButton(if (Q.layout.wide) NavbatTx.badge(navbatN) else "$navbatN", { navbatOpen = true }, kind = if (navbatRows.any { it.state == uz.anncorp.smeta.core.db.OutboxState.FAILED } || navbatBlocked != null) QButtonKind.Danger else QButtonKind.Secondary, icon = QIcons.RefreshCw)
                QButton(if (Q.layout.wide) "Yangilash (F5)" else "", { tick++ }, icon = QIcons.RefreshCw)
                // The new shell has no full menu: Notifications and Settings (where the shell is switched back) stay one click away.
                if (qobiq) {
                    QButton("", { openMod(Mod.Notif.id) }, kind = if (mod == Mod.Notif) QButtonKind.Primary else QButtonKind.Ghost, icon = QIcons.Bell)
                    QButton("", { openMod(Mod.Settings.id) }, kind = if (mod == Mod.Settings) QButtonKind.Primary else QButtonKind.Ghost, icon = QIcons.Settings)
                }
                QButton(if (Q.layout.wide) "Jarvis (Ctrl+K)" else "", { jarvisOpen = !jarvisOpen; if (jarvisOpen) focusTick++ }, kind = if (jarvisOpen) QButtonKind.Primary else QButtonKind.Secondary, icon = QIcons.Sparkles)
            }
    }
    // Variant A top bar: workplace picker (SINOV hidden), search (Ctrl K), MEN / KOMPANIYA · TO'LAYDI balances, «+», then the app actions (offline queue, refresh, bell).
    val topBarQobiq: @Composable () -> Unit = {
        QobiqTopBar(
            places, p, { place = it; objId = null }, qTop, onPalitra = { palitraOpen = true }, onBalans = { uiScope.launch { openWebSigned(sv, "tokenlar") } }, onQosh = { qoshOpen = true },
            trailing = {
                sv.demoNet?.let { net -> QButton(if (net.offline) DemoTx.offlineOn else DemoTx.offlineOff, { net.offline = !net.offline; if (!net.offline) sv.offline.kick() }, kind = if (net.offline) QButtonKind.Danger else QButtonKind.Ghost, icon = QIcons.RefreshCw) }
                if (navbatN > 0 || navbatBlocked != null) QButton(if (Q.layout.wide) NavbatTx.badge(navbatN) else "$navbatN", { navbatOpen = true }, kind = if (navbatRows.any { it.state == uz.anncorp.smeta.core.db.OutboxState.FAILED } || navbatBlocked != null) QButtonKind.Danger else QButtonKind.Secondary, icon = QIcons.RefreshCw)
                QButton("", { tick++ }, icon = QIcons.RefreshCw, kind = QButtonKind.Ghost)
                QButton("", { openMod(Mod.Notif.id) }, kind = if (mod == Mod.Notif) QButtonKind.Primary else QButtonKind.Ghost, icon = QIcons.Bell)
            },
            obuna = { ObunaHalqaWin(sv, qTop, p?.companyId ?: uz.anncorp.smeta.core.qobiq.QobiqBalans.shaxsiy(places)?.companyId) { obunaOpen = true; jarvisOpen = false; bitimOpen = false } },
        )
    }
    val dialogsUi: @Composable () -> Unit = {
        if (palitraOpen) QobiqPalitra(
            list, { o -> palitraOpen = false; applyScope(scope.copy(obyektId = o.id)); openMod(Mod.Objects.id) },
            { a -> palitraOpen = false; openAsbob(a) }, { k -> palitraOpen = false; openBitim(k) }, { palitraOpen = false },
        )
        if (qoshOpen) QobiqQoshDialog(sv) { qoshOpen = false }
        if (navbatOpen) OfflineNavbatDialog(sv.offline) { navbatOpen = false }
        if (scopeOpen) QDialog(I18n.s("ier_context", "Kontekst"), { scopeOpen = false }, dismissText = I18n.s("ier_d_close", "Yopish")) { ScopeBody(leaves, hier, scope, ::applyScope) }
    }
    val screenUi: @Composable () -> Unit = {
        Column(Modifier.fillMaxSize()) {
            objects?.Banner()
            if (jarvisOpen && p != null && !Q.layout.wide) jarvisPanel()
            else if (p == null) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { QLoading(text = "Kompaniya yuklanmoqda...") }
            else Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) {
                if (objects == null && mod != Mod.Settings) QLoading() else {
                    val ctx = Ctx(sv, repo, me, p, list, obj, tick, hier, hierLoad != null, scope, ::applyScope)
                    when (mod) {
                        // New shell's Bosh: chats + objects in one list above today's items (classic shell unchanged).
                        Mod.Today -> if (qobiq) BoshQobiq(sv, qTop) { TodayScreen(ctx) { openMod(it.id) } }
                            else TodayScreen(ctx) { openMod(it.id) }
                        Mod.Objects -> ObjectsScreen(ctx, onGo = { openMod(it.id) }) { applyScope(scope.copy(obyektId = it.id)) }
                        Mod.Smeta -> SmetaScreen(ctx)
                        Mod.F2 -> F2Entry(ctx, f2Reestr, { f2Reestr = it }) { oid -> applyScope(scope.copy(obyektId = oid)) }
                        Mod.Fakt -> FaktScreen(ctx)
                        Mod.Foto -> FotoScreen(ctx)
                        Mod.Nakop -> NakopScreen(ctx)
                        Mod.Narx -> NarxScreen(ctx)
                        Mod.Ombor -> OmborScreen(ctx)
                        Mod.M29 -> M29Screen(ctx)
                        Mod.Taminot -> TaminotScreen(ctx)
                        Mod.Zamena -> ZamenaScreen(ctx)
                        Mod.Aosr -> AosrScreen(ctx)
                        Mod.Naryad -> NaryadScreen(ctx)
                        Mod.Money -> MoneyScreen(ctx)
                        Mod.Docs -> DocsHub(ctx) { DiskScreen(ctx) { id, o -> if (id in Mod.ids) { if (o != null) objId = o; openMod(id) } } }
                        Mod.Flow -> DocsScreen(ctx)
                        Mod.Notif -> NotifScreen(ctx) { unread = 0 }
                        Mod.Settings -> SettingsScreen(ctx)
                        Mod.Rahbar -> RahbarScreen(ctx)
                        Mod.Qarzdor -> QarzdorScreen(ctx)
                        Mod.Tomonlar -> SvodScreen(ctx)
                        Mod.Xodim -> XodimScreen(ctx)
                        Mod.Nazorat, Mod.NazoratTekshiruv, Mod.NazoratJurnal, Mod.Zakazchik, Mod.Laboratoriya,
                        Mod.Subpudratchi, Mod.Subpudrat, Mod.Yetkazuvchi, Mod.Tender, Mod.TenderOchiq -> KabinetBolim(sv, p, tick, mod.id)
                    }
                }
            }
        }
    }
    val sidePanelUi: (@Composable () -> Unit)? = if (jarvisOpen && p != null && Q.layout.wide) ({
            Column(Modifier.width(420.dp).fillMaxHeight().background(Q.colors.surface)) { jarvisPanel() }
    }) else null
    if (qobiq) {
        // Variant A (Telegram): the rail is built from the shared registry v3 (`bolimlar("windows")`, filtered by `kim`), not a hard-coded list: Pult is web-only, Kompaniya
        // is [KompaniyaBolim] (Rekvizit / A'zolar native, the rest the signed site page). Titles come from the site's i18n copy. Asboblar = the groups of the registry catalogue (AsbobKatalog).
        val kontekst = QobiqBolimKorinish.kontekst(p)
        val bolimlar = remember(kontekst) { QobiqBolimKorinish.rail("windows", kontekst) }
        val railItems = remember(lang, bolimlar) { bolimlar.map { QRailItem(it.kod, SiteI18n.t(it.nom, lang), QIcons.byName[it.belgi] ?: QIcons.House) } }        // F2: same tab structure as the site's Obyekt page (Smeta va fakt, Fakt, Hujjatlar, Bitimlar). Windows has own screens for all but Bitimlar (Boshqa's F-2/Pul/Ombor are separate tabs here);
        // Bitimlar (read-only deals) has none yet, so it is not shown here (opens on the web), nothing is invented.
        val tabs = remember(lang) { QobiqIlova.obyektTablariIlovada(Mod.ids) }
        val groups = remember(lang) { asbobGuruhlari(lang) }
        QQobiqShell(
            railItems, qSection,
            { id ->
                jarvisOpen = false; bitimOpen = false; obunaOpen = false
                when (id) {
                    "bosh" -> openMod(Mod.Today.id)
                    "men" -> openMod(Mod.Settings.id)
                    "kompaniya" -> { qSection = "kompaniya"; qTool = false }
                    "asboblar" -> { qSection = "asboblar"; qTool = false }
                    "ai" -> { qSection = "ai"; focusTick++ }
                    else -> qSection = id
                }
            },
            badges = mapOf("bosh" to (unread + qTop.kutilmoqda.size + pushHolat.oqilmagan)),
            railHeader = { Box(Modifier.padding(bottom = 8.dp)) { BrandMark(32) } },
            railFooter = { Text("v${BuildInfo.VERSION}", style = Q.type.labelSmall, color = Q.colors.textMute) },
            topBar = topBarQobiq, sidePanel = null,
        ) {
            dialogsUi()
            when {
                obunaOpen -> Box(Modifier.fillMaxSize()) { ObunaEkranWin(sv, qTop, places, p) { obunaOpen = false } }
                bitimOpen -> Box(Modifier.fillMaxSize()) {
                    BitimBolim(sv, p?.companyId, bitimKab, tick, onNativ = { id -> openMod(id) }, onOrqaga = { bitimOpen = false })
                }
                qSection == "suhbat" -> Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) {
                    Column(Modifier.fillMaxSize()) {
                        QButton(SiteI18n.t(QobiqBitim.GURUH_NOMI, lang), { openBitim(QobiqBitim.Kirish.Royxat) }, kind = QButtonKind.Secondary, icon = QIcons.FileSignature)
                        SuhbatBosh(sv, list, tick, { id -> applyScope(scope.copy(obyektId = id)); openMod(Mod.Objects.id) }) {}
                    }
                }
                qSection == "kompaniya" -> Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) { KompaniyaBolim(sv, p, tick) }
                qSection == "ai" -> if (p != null) Box(Modifier.fillMaxSize()) { jarvisPanel() } else QLoading()
                qSection == "asboblar" && !qTool -> Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) {
                    QAsboblar(
                        groups, { a -> if (a.kalit.startsWith(QobiqBitim.PREFIKS)) QobiqBitim.kirish(a.kalit)?.let(::openBitim) else AsbobKatalog.asboblar.firstOrNull { it.id == a.kalit }?.let(::openAsbob) },
                        webLabel = I18n.s("qu_asb_veb", "Veb", lang), keyinLabel = I18n.s("qu_asb_keyin", "Keyin", lang),
                        searchHint = I18n.s("qu_asb_qidir", "Asbob qidirish: F-2, ombor, narx…", lang), emptyText = I18n.s("qu_asb_yoq", "Asbob topilmadi", lang),
                    )
                }
                else -> Column(Modifier.fillMaxSize()) {
                    if (qSection == "asboblar") Row(Modifier.fillMaxWidth().padding(horizontal = Q.layout.gutter, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        QButton("", { qTool = false; jarvisOpen = false }, kind = QButtonKind.Ghost, icon = QIcons.ArrowLeft)
                        tabs.firstOrNull { it.sahifa.ilovaId == mod.id }?.let { cur ->
                            QObyektTablari(tabs, cur, { I18n.t(it.nom, lang) }, { t -> t.sahifa.ilovaId?.let { openMod(it) } }, Modifier.weight(1f))
                        }
                    }
                    Box(Modifier.weight(1f).fillMaxWidth()) { screenUi() }
                }
            }
        }    } else
    QAppShell(
        sections, mod.id, ::openMod,
        badges = mapOf("bildirish" to unread), hints = order.take(9).withIndex().associate { (i, id) -> id to "Ctrl+${i + 1}" },
        sidebarHeader = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 4.dp)) {
                BrandMark(28)
                Text("QURAI", style = Q.type.titleMedium, color = Q.colors.text)
            }
        },
        sidebarFooter = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(me.email, style = Q.type.labelSmall, color = Q.colors.textMute, maxLines = 1)
                if (me.offline) Text(Tx.off, style = Q.type.labelSmall, color = Q.colors.danger)
                Text("v${BuildInfo.VERSION}", style = Q.type.labelSmall, color = Q.colors.textMute)
            }
        },
        topBar = topBarUi, sidePanel = sidePanelUi,
    ) { dialogsUi(); screenUi() }
}

private val digitKeys: Map<Long, Int> = listOf(Key.One, Key.Two, Key.Three, Key.Four, Key.Five, Key.Six, Key.Seven, Key.Eight, Key.Nine).mapIndexed { i, k -> k.keyCode to i }.toMap()

/** Jarvis panel: the same server brain as the web and Android (shared [uz.anncorp.smeta.core.data.JarvisRepository]) and the SAME chat UI as Android ([QJarvisChat]). */
@Composable
fun JarvisPanel(sv: Services, p: Workplace, obj: Obj?, st: JarvisState, focusTick: Int, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    val focus = remember { FocusRequester() }
    val device = remember(st) { sv.jarvisOutbox.deviceId() }
    val journal = remember(st, device) { if (sv.demo) null else device?.let { id -> JarvisJournal(sv.jarvisOutbox, id, p.companyId) { write, boundDevice ->
        sv.jarvis.writeMessages(p.companyId, write.cursor, write.title, write.turns, write.operationId, boundDevice)
    } } }
    fun saved() {
        if (journal?.pending == null) journal?.savedCursor?.let { st.chatId = it.id; st.etag = it.etag }
        st.saveIssue = journal?.issue ?: if (journal == null) JournalIssue.DEVICE else null
    }
    suspend fun retry(fork: Boolean = false) {
        if (st.busy || journal == null) return
        st.busy = true
        try {
            val forkTurns = journal.pending?.turns
            val ack = if (fork) journal.fork() else journal.retry()
            if (fork && ack != null && forkTurns != null) { st.msgs.clear(); st.msgs.addAll(forkTurns); st.previews.clear() }
            journal.pending?.let { st.chatId = it.cursor.id; st.etag = it.cursor.etag; st.msgs.clear(); st.msgs.addAll(it.preview); st.previews.clear() }
            saved()
        } finally { st.busy = false }
    }
    LaunchedEffect(st, journal) {
        if (sv.demo) { st.busy = false; return@LaunchedEffect }
        st.busy = true
        try {
            journal?.restore()?.let { st.chatId = it.cursor.id; st.etag = it.cursor.etag; st.msgs.clear(); st.msgs.addAll(it.preview); st.previews.clear(); st.needsHistory = true }
            saved()
        } finally { st.busy = false }
        while (true) {
            delay(5000)
            if (st.busy || st.input.isNotBlank()) continue
            if (st.saveIssue == JournalIssue.RETRY) { retry(); continue }
            if (st.saveIssue != null || device != sv.jarvisOutbox.deviceId()) continue
            val id = st.chatId; val tag = st.etag
            val sync = sv.jarvis.syncChats(p.companyId, ChatCursor(id, if (st.needsHistory) null else tag)) ?: continue
            if (st.busy || st.input.isNotBlank() || id != st.chatId || tag != st.etag) continue
            st.chats = sync.chats
            if (sync.active is ChatSnapshot.Missing) { st.reset(); continue }
            val active = sync.active as? ChatSnapshot.Changed ?: continue
            val messages = active.messages ?: continue
            if (st.msgs.toList() != messages) { st.msgs.clear(); st.msgs.addAll(messages); st.previews.clear() }
            st.etag = active.etag
            st.needsHistory = false
        }
    }
    LaunchedEffect(focusTick) { runCatching { focus.requestFocus() } }
    fun send(text: String) {
        val q = text.trim()
        if (q.isEmpty() || st.busy || st.saveIssue != null || st.needsHistory || (!sv.demo && journal == null) || device != sv.jarvisOutbox.deviceId() || st.recording || st.transcribing) return
        val history = st.msgs.toList()
        st.msgs.add(ChatMsg(true, q)); st.input = ""; st.busy = true; st.showChats = false
        scope.launch {
          try {
            val res = sv.jarvis.ask(q, p.companyId, history, obj?.id)
            Log.i("jarvis ${res::class.simpleName}")
            val idx = st.msgs.size
            (res as? JarvisResult.Answer)?.previewToken?.let { st.previews[idx] = it }
            st.msgs.add(ChatMsg(false, when (res) {
                is JarvisResult.Answer -> res.text
                is JarvisResult.Budget -> res.message ?: "Token yetarli emas"
                is JarvisResult.Context -> res.message ?: "Kompaniya tanlang yoki ruxsat yo'q"
                JarvisResult.Network -> "Tarmoq yo'q: Jarvis faqat onlayn ishlaydi"
                is JarvisResult.Server -> res.message ?: "Server xatosi"
            }))
            val all = st.msgs.toList(); val tag = st.etag
            val turns = all.takeLast(2)
            if (journal != null) {
                journal.submit(PendingJarvisWrite(ChatCursor(st.chatId, tag), if (tag == null) JarvisRepository.chatTitle(turns) else null,
                    turns, if (tag != null) UUID.randomUUID().toString() else null, all.takeLast(JarvisRepository.MAX_SAVED)))
                saved()
            }
          } finally { st.busy = false }
        }
    }
    val bubbles = st.msgs.mapIndexed { i, it -> if (it.mine) QBubble.Mine(it.text) else QBubble.Jarvis(it.text, st.previews[i]) }
    val recorder = remember { DesktopRecorder() }
    DisposableEffect(Unit) { onDispose { recorder.cancel() } }
    val voice = uz.anncorp.qurai.ui.screens.QJarvisVoice(
        recording = st.recording, busy = st.transcribing,
        onStart = { if (recorder.start()) st.recording = true else Log.i("jarvis mic unavailable") },
        onStop = {
            st.recording = false
            val a = recorder.stop()
            if (a != null) { st.transcribing = true; scope.launch {
                val (t, err) = sv.jarvis.transcribe(p.companyId, a.bytes, "audio/wav")
                st.transcribing = false
                if (t != null) st.input = (st.input.trim() + " " + t).trim() else Log.i("jarvis stt " + err)
            } }
        },
    )
    Column(Modifier.fillMaxSize()) {
        QJarvisChat(
            bubbles, st.busy, st.input, { st.input = it }, { send(st.input) },
            scope = obj?.nom?.let { "Obyekt: $it" },
            quick = uz.anncorp.qurai.ui.screens.JARVIS_QUICK_UZ,
            onQuick = { send(it) },
            canSend = !st.busy && st.saveIssue == null && !st.needsHistory && !st.recording && !st.transcribing,
            chats = st.chats.map { QChatItem(it.id, it.title) }, activeChat = st.chatId, showChats = st.showChats,
            onToggleChats = { st.showChats = !st.showChats; if (st.showChats) scope.launch { st.chats = sv.jarvis.syncChats(p.companyId)?.chats.orEmpty() } },
            onNewChat = { if (!st.busy && st.saveIssue == null) st.reset() },
            onOpenChat = { ch -> if (!st.busy && st.saveIssue == null) scope.launch {
                st.busy = true
                try { (sv.jarvis.syncChats(p.companyId, ChatCursor(ch.id))?.active as? ChatSnapshot.Changed)?.let { s ->
                    if (s.messages != null) { st.msgs.clear(); st.msgs.addAll(s.messages!!); st.previews.clear(); st.chatId = ch.id; st.etag = s.etag; st.showChats = false; st.needsHistory = false }
                } } finally { st.busy = false }
            } },
            headerExtra = { QButton("", onClose, kind = QButtonKind.Ghost, icon = QIcons.X) },
            focus = focus,
            onConfirm = { token -> if (st.busy || st.saveIssue != null || device != sv.jarvisOutbox.deviceId()) I18n.s("jarvis_sync_wait", "Avval saqlashni yakunlang") else sv.jarvis.confirm(p.companyId, token) },
            voice = voice,
            belowHeader = {
                if (st.needsHistory && st.saveIssue == null) Text(I18n.s("jarvis_sync_loading", "Suhbat tarixi yuklanmoqda…"), modifier = Modifier.padding(12.dp))
                if (st.saveIssue != null) Column(Modifier.padding(12.dp)) {
                    Text(when (st.saveIssue) {
                        JournalIssue.STALE -> I18n.s("jarvis_sync_stale", "Suhbat boshqa qurilmada o‘zgargan.")
                        JournalIssue.UNREADABLE -> I18n.s("jarvis_sync_unreadable", "Shifrlangan xabarlar o‘qilmadi.")
                        JournalIssue.DEVICE -> I18n.s("jarvis_sync_device", "Qurilma sessiyasi o‘zgargan. Qayta kiring.")
                        else -> I18n.s("jarvis_sync_failed", "Xabarlar saqlanmadi. Ilovani yopmang.")
                    }, color = Q.colors.danger)
                    if (st.saveIssue == JournalIssue.RETRY) QButton(I18n.s("jarvis_sync_retry", "Qayta saqlash"), { scope.launch { retry() } }, enabled = !st.busy)
                    if (st.saveIssue == JournalIssue.STALE) QButton(I18n.s("jarvis_sync_fork", "Saqlanmagan xabarlarni yangi suhbatga saqlash"), { scope.launch { retry(true) } }, enabled = !st.busy)
                }
            },
        )
    }
}
