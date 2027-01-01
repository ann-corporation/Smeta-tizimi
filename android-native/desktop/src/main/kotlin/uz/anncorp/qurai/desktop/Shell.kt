package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.type
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.suhbat.PUSH_ZAXIRA_MS
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.PushSignal
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QBalansChip
import uz.anncorp.qurai.ui.screens.QBubble
import uz.anncorp.qurai.ui.screens.QChatItem
import uz.anncorp.qurai.ui.screens.QJarvisChat
import uz.anncorp.qurai.ui.screens.qAvatarHarflar
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.ChatCursor
import uz.anncorp.smeta.core.data.ChatInfo
import uz.anncorp.smeta.core.data.ChatSnapshot
import uz.anncorp.smeta.core.data.JarvisRepository
import uz.anncorp.smeta.core.data.ChatMsg
import uz.anncorp.smeta.core.data.PendingJarvisWrite
import uz.anncorp.smeta.core.data.JarvisResult
import uz.anncorp.smeta.core.data.TodayRepository
import uz.anncorp.smeta.core.data.ObjectLeaf
import uz.anncorp.smeta.core.data.WorkScope
import uz.anncorp.smeta.core.data.scopedLeaves
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.qurai.ui.dala.DalaBolim
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqBolimKorinish
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import uz.anncorp.smeta.core.qobiq.QobiqKompaniya
import uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib
import uz.anncorp.smeta.core.qobiq.QobiqMen
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma
import uz.anncorp.smeta.core.qobiq.QobiqQidiruvHamma
import uz.anncorp.qurai.ui.icons.QobiqIkon
import uz.anncorp.qurai.ui.nav.ATugma
import uz.anncorp.qurai.ui.nav.BoshHolat
import uz.anncorp.smeta.core.qobiq.Tolovchi
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.feature.common.*
import java.util.UUID

/** Window-level shortcuts: the Window forwards key events here, the shell installs the handler while it is on screen. */
object Shortcuts {
    @Volatile var handler: ((KeyEvent) -> Boolean)? = null
    /** The mouse «back» button (installed by the shell, called by the window frame). */
    @Volatile var orqaga: (() -> Unit)? = null
    fun dispatch(e: KeyEvent): Boolean = handler?.invoke(e) ?: false
}

/** Lets a screen open another module by its id (the site reaches «Foto-dalil» through the module list, not the menu tree): set by the shell while it is on screen. */
object ModNav { @Volatile var go: ((String) -> Unit)? = null }

/** The pages this app implements itself: ids are those the registry maps site pages to (`QobiqIlova.ILOVA_ID`, `AsbobKatalog.NATIV`). */
enum class Mod(val id: String, val needsObject: Boolean) {
    Today("bugun", false), Objects("obyektlar", false), Smeta("smeta", true), F2("f2", true), Fakt("fakt", true), Foto("foto", true), Nakop("nakop", true),
    Narx("narx", false), Ombor("ombor", false), M29("m29", true), Taminot("zayavka", false), Zamena("zamena", true), Aosr("aosr", false), Naryad("naryad", false), Maydon("maydon", true), Money("moliya", false), Docs("hujjat", false), Flow("aylanish", true), Notif("bildirish", false), Settings("sozlama", false),
    // Tools of the Asboblar catalogue that open on their own screen (before: signed website page): Rahbar paneli, Qarzdorlik, Shartnoma svodi, Xodimlar.
    Rahbar("rahbar", false), Qarzdor("qarzdor", false), Tomonlar("tomonlar", false), Xodim("xodim", false), Tabel("tabel", false), IshHaqi("ishhaqi", false),
    // Bitim kabinetlari (QobiqIlova.BITIM_KABINET_IDLARI): Bitim tabidan (va Texnik nazorat nav bandidan) ochiladi, ekran — KabinetBolim (ui-common `kabinet`).
    Nazorat("nazorat", false), NazoratTekshiruv("nazorat-tekshiruv", false), NazoratJurnal("nazorat-jurnal", false), Zakazchik("zakazchik", false), Laboratoriya("laboratoriya", false),
    Subpudratchi("subpudratchi", false), Subpudrat("subpudrat", false), Yetkazuvchi("yetkazuvchi", false), Tender("tender", false), TenderOchiq("tender-ochiq", false),
    // Tools that used to open the website: screens shared with Android (ui-common `asbob`, `dala`, `bitim`: AsbobBolim.kt) and the Windows tables of SotuvBuxg.kt.
    Versiya("versiya", false), SubAjratish("sub-ajratish", false), Chizma("chizma", false), F3("f3", false), Kontragent("kontragent", false), TaminotNazorat("taminot-nazorat", false),
    Sverka("sverka", false), Taqdimlar("taqdimlar", false), Murojaatlar("murojaatlar", false), Loyihachi("loyihachi", false), Bitimlar("bitimlar", false), Transport("transport", false),
    Sotuv("sotuv", false), Buxg("buxg", false),
    // Not catalogue tools: opened from Ombor, «Keyingi qadam» and the «Boshqa» group.
    Kochirish("kochirish", false), F2Izoh("f2-izoh", false), Kassa("kassa", false), Chegara("chegara", false);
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

/** A page opened over the current section (the site's `/q/a/<page>`, `/q/bitim`): shown in the content area under the shell's header and rail. */
private sealed interface Oyna {
    data class Asbob(val mod: Mod, val nom: String) : Oyna
    data class Veb(val nishon: QobiqNishon.Veb, val nom: String) : Oyna
    data class Bitim(val kabinet: String?, val bitimId: Long? = null) : Oyna
    data object Obuna : Oyna
}

/**
 * THE shell of the Windows app: the site's desktop `/q` frame (header 56, rail 72, section content), driven by the registry copy the app ships.
 * There is no other navigation: every section, tool, page, tab and settings part is resolved by the SHARED [QobiqNav] with
 * [QobiqPlatforma.WINDOWS] — the same code the Android shell calls with [QobiqPlatforma.ANDROID]; this function only keeps what is open.
 */
private val WIN = QobiqPlatforma.WINDOWS

/** Keyboard shortcuts of the shell: the site's Ctrl+K (search) plus F5, which in the browser reloads the page. */
object QobiqTugma {
    enum class Tugma { QIDIRUV, YANGILASH }
    fun tugma(ctrl: Boolean, kalit: String): Tugma? = when {
        ctrl && kalit.equals("K", ignoreCase = true) -> Tugma.QIDIRUV
        !ctrl && kalit == "F5" -> Tugma.YANGILASH
        else -> null
    }
}

@Composable
fun MainScreen(
    sv: Services, kirgan: SessionUser,
    /** What to open at start (design QA, render test): a rail section, an own screen (`Mod.id`) or a registry page key. Nothing = the registry's home. */
    startBolim: String? = System.getenv("QURAI_BOLIM"), startMod: String? = System.getenv("QURAI_START"), startSahifa: String? = System.getenv("QURAI_SAHIFA"),
) {
    // Opened without a network, then the server answered: no longer «offline».
    val me = if (kirgan.offline && sv.aloqaBor) kirgan.copy(offline = false) else kirgan
    val repo = remember(sv) { Repo(sv) }
    var places by remember { mutableStateOf<List<Workplace>>(emptyList()) }
    var place by remember { mutableStateOf<Workplace?>(null) }
    var tick by remember { mutableStateOf(0) }
    var focusTick by remember { mutableStateOf(0) }
    var objId by remember { mutableStateOf<Long?>(null) }
    /** F-2 module: the company registry (all objects) or the chosen object's acts. */
    var f2Reestr by remember { mutableStateOf(false) }
    var scopeOpen by remember { mutableStateOf(false) }
    var scope by remember { mutableStateOf(WorkScope()) }
    var unread by remember { mutableStateOf(0) }
    var navbatOpen by remember { mutableStateOf(false) }
    val uiScope = rememberCoroutineScope()
    val lang = DesktopPrefs.lang
    val p = place

    // What is open: the rail section, a page over it, and inside Bosh / Suhbat / Men the chosen row.
    val kontekst = QobiqBolimKorinish.kontekst(p)
    val rels = remember(kontekst) { QobiqNav.rels(kontekst, WIN) }
    var bolim by remember { mutableStateOf(QobiqNav.bolim(startBolim, QobiqBolimKorinish.kontekst(null), WIN)) }
    var oyna by remember { mutableStateOf<Oyna?>(null) }
    var boshOyna by remember { mutableStateOf<BoshOyna>(BoshOyna.Bugun) }
    /** Narrow window (one column, like the phone): the shared «Bugun» top row opens the Bugun pane over the list. */
    var bugunOchiq by remember { mutableStateOf(false) }
    var suhbatChat by remember { mutableStateOf<BoshOyna.Chat?>(null) }
    var menBolim by remember { mutableStateOf<String?>(null) }
    var soz by remember { mutableStateOf("") }
    val qidiruvFokus = remember { FocusRequester() }
    var oxirgi by remember(p?.companyId) { mutableStateOf(QobiqXotira.oxirgi(p?.companyId)) }
    // A section this workplace does not show (Kompaniya for a non-manager) is never left open after switching the workplace.
    LaunchedEffect(rels) { if (rels.none { it.kod == bolim }) { bolim = QobiqNav.uy(kontekst, WIN); oyna = null } }
    LaunchedEffect(sv) { QobiqXotira.yoziladi = !sv.demo }

    // Offline write queue: resume after (re)login, replay on reconnect, show the count of undelivered writes.
    LaunchedEffect(sv) { sv.offline.resumeAfterLogin(); sv.offline.start(this) }
    // Queued file sends go by themselves once a minute (and right at start).
    LaunchedEffect(sv) {
        var ketma = 0
        while (true) {
            val qoldi = !sv.demo && kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                runCatching { sv.skanNavbat.hammasi(sv::skanYubor); sv.skanNavbat.royxat().any { it.rad == null } }.getOrDefault(true)
            }
            // Waiting jobs that did not go through: exponential backoff with jitter instead of every minute.
            ketma = if (qoldi) ketma + 1 else 0
            kotlinx.coroutines.delay(if (ketma == 0) 60_000L else uz.anncorp.smeta.core.data.RetryLimits.backoffMs(ketma, 60_000, kotlin.random.Random.nextDouble()))
        }
    }
    val navbatRows by sv.offline.rows.collectAsState()
    val navbatBlocked by sv.offline.unavailable.collectAsState()
    val navbatN = navbatRows.unsentCount()
    val jarvis = remember(me.id, place?.companyId) { JarvisState() }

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
    // The live connection is back: the queue goes now, not after its backoff (up to 15 minutes).
    LaunchedEffect(pushHolat.ochiq) { if (pushHolat.ochiq) sv.offline.kick() }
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

    val qTop = rememberQobiqTop(sv, places, p, tick, true)
    val suhbat = rememberSuhbatlar(sv, tick)
    val tablar = remember { WinNativ.obyektTablari(Mod.ids) }
    var yangiChatOchiq by remember { mutableStateOf(false) }
    var yangiObyektOchiq by remember { mutableStateOf(false) }
    val onlayn = !me.offline && sv.demoNet?.offline != true
    val qoshish = remember { QobiqNav.qoshish(Mod.ids, p = WIN) }
    val tezAmallar = remember { QobiqBoshTarkib.tezAmallar(Mod.ids, WIN) }
    // «Boshqa» of Asboblar: the same derived rule as Android (own screens − catalogue tools − the shell's own places), named from the registry.
    val boshqa = remember { QobiqNav.boshqa(Mod.entries.map { it.id }, WIN).map { id -> id to st(QobiqIlova.ekranNomi(id) ?: id) } }

    fun eslab(tur: String, kalit: String, nom: String) { oxirgi = QobiqXotira.oxirgiYoz(p?.companyId, QobiqBoshTarkib.Oxirgi(tur, kalit, nom)) }
    fun bolimga(kod: String) { oyna = null; bolim = QobiqNav.bolim(kod, kontekst, WIN); if (bolim == "ai") focusTick++ }
    fun openObyekt(id: Long, tab: String? = null) {
        applyScope(scope.copy(obyektId = id)); oyna = null; bolim = QobiqNav.bolim("bosh", kontekst, WIN); boshOyna = BoshOyna.Obyekt(id, tab)
        list.firstOrNull { it.id == id }?.let { eslab(QobiqBoshTarkib.OBYEKT, id.toString(), it.nom) }
    }
    /** Every own screen opens through here (tools, links between screens, Disk, the start request): where it lives in the shell is decided once. */
    fun openMod(id: String, nom: String? = null) {
        val m = Mod.of(id)
        when (m) {
            Mod.Today -> { bolimga("bosh"); boshOyna = BoshOyna.Bugun; bugunOchiq = true }
            Mod.Objects -> { bolimga("bosh"); boshOyna = BoshOyna.Barcha }
            Mod.Notif -> { bolimga("men"); menBolim = "bildirish" }
            Mod.Settings -> bolimga("men")
            // The deals live in the chat section, as from every other link to them.
            Mod.Bitimlar -> { bolim = QobiqNav.bolim("suhbat", kontekst, WIN); oyna = Oyna.Bitim(null) }
            else -> { bolim = QobiqNav.bolim("asboblar", kontekst, WIN); oyna = Oyna.Asbob(m, nom ?: st(QobiqIlova.ekranNomi(id) ?: id)) }
        }
    }
    fun openBitim(kabinet: String?, bitimId: Long? = null) { bolim = QobiqNav.bolim("suhbat", kontekst, WIN); oyna = Oyna.Bitim(kabinet, bitimId) }
    /** THE single open path (as Android's `och`): every target the shared resolver returns lands here. */
    fun openNishon(n: QobiqNishon, nom: String) {
        when (n) {
            is QobiqNishon.Bolim -> bolimga(n.kod)
            is QobiqNishon.Modul -> if (n.kod in Mod.ids) { n.obyektId?.let { objId = it }; openMod(n.kod, nom) }
            is QobiqNishon.Obyekt -> openObyekt(n.id)
            is QobiqNishon.Bitim -> openBitim(n.kabinetKod)
            is QobiqNishon.Sozlama -> { bolimga(n.qatlam); if (n.qatlam == "men") menBolim = n.kod }
            QobiqNishon.Ai -> bolimga("ai")
            // The site's `/q/a/<page>` lives under Asboblar: the rail shows where the page belongs.
            is QobiqNishon.Veb -> vebNativ(n.biletYol)?.let { openMod(it, nom) } ?: run { bolim = QobiqNav.bolim("asboblar", kontekst, WIN); oyna = Oyna.Veb(n, nom) }
            QobiqNishon.Yoq -> Unit
        }
    }
    /** A page key of the registry (a quick action, a balance, a link): own screen or the site page in the content area. */
    fun openSahifa(kalit: String) = openNishon(QobiqNav.hal(kalit, Mod.ids, p = WIN), st(QobiqIlova.reestr.sahifaNomi(kalit) ?: QobiqNav.asbob(kalit)?.nom ?: kalit))
    fun openAsbob(a: AsbobTavsif) {
        val n = QobiqNav.asbobNishoni(a, Mod.ids, WIN)
        if (n != QobiqNishon.Yoq) eslab(QobiqBoshTarkib.ASBOB, a.id, a.nom)
        openNishon(n, AsbobKatalog.nomi(a, lang))
    }
    /** «+»: new object / new chat are native dialogs on Windows ([WinNativ.QOSHISH]); anything else the registry adds opens its target. */
    fun openQosh(q: QobiqNav.Qoshish) {
        when (q.kod) {
            "obyekt" -> yangiObyektOchiq = true
            "chat" -> yangiChatOchiq = true
            else -> openNishon(q.nishon, st(q.nom))
        }
    }
    /** A waiting card decides nothing here: it opens the existing flow page (signature, approval) where the decision is made. */
    fun openKarta(k: KutilmoqdaKarta) { oyna = Oyna.Veb(QobiqNishon.Veb(k.sahifa, k.sarlavha), k.sarlavha) }
    fun yangiChat() { yangiChatOchiq = true }
    /** A document card in a chat: a pending action or a shared copy opens its site page; otherwise the app's own screen of that document. */
    fun ochSuhbatKarta(k: uz.anncorp.smeta.core.suhbat.SuhbatKarta) {
        val yol = uz.anncorp.smeta.core.suhbat.KartaKorinish.ochishYoli(k)
        val nom = uz.anncorp.smeta.core.suhbat.KartaKorinish.turi(k.jadval)
        if (yol != null) { openNishon(QobiqNishon.Veb(yol, nom), nom); return }
        val tab = when (k.jadval) { "t2_akt" -> "f2"; "t2_aosr" -> "aosr"; else -> "zayavka" }
        val obyekt = k.obyektId?.takeIf { id -> list.any { it.id == id } }
        if (obyekt != null) openObyekt(obyekt, tab) else openMod(tab)
    }

    // Tray badge = the rail badge; a NEW «Sizdan kutilmoqda» card raises one Windows notification; the tray item opens the list.
    val badge = unread + qTop.kutilmoqda.size + pushHolat.oqilmagan
    androidx.compose.runtime.SideEffect { WinBildirish.oqilmagan = badge }
    LaunchedEffect(qTop.kutilmoqda, qTop.kutHolat, p?.companyId) { if (qTop.kutHolat == uz.anncorp.qurai.ui.screens.QSuhbatHolat.Tayyor) WinBildirish.kartalarKeldi(sv.demo, p?.companyId, qTop.kutilmoqda) }
    LaunchedEffect(WinBildirish.ochKutilmoqda) { if (WinBildirish.ochKutilmoqda > 0) { bolimga("bosh"); boshOyna = BoshOyna.Kutilmoqda; bugunOchiq = true } }
    DisposableEffect(Unit) { ModNav.go = { id -> runCatching { openMod(id) } }; onDispose { ModNav.go = null } }
    // Every «open on the site» of the app (kabinet, Kompaniya, Xodim, token, Bitim buttons) opens the page INSIDE the shell (IchkiVeb), not the browser.
    DisposableEffect(Unit) {
        IchkiVebNav.och = { yol, nom -> val n = QobiqNav.hal(yol, emptySet(), aniq = true, p = WIN) as? QobiqNishon.Veb; openNishon(QobiqNishon.Veb(yol, nom ?: n?.nom ?: "QURAI"), st(nom ?: n?.nom ?: "QURAI")) }
        onDispose { IchkiVebNav.och = null }
    }
    androidx.compose.runtime.SideEffect { IchkiVebNav.kompaniyaId = p?.companyId }
    LaunchedEffect(Unit) { startMod?.let { id -> if (id in Mod.ids) openMod(id) }; startSahifa?.let { k -> if (k in QobiqIlova.barchaKalitlar()) openSahifa(k) } }
    // Design QA (demo screenshots without input): QURAI_SUHBAT=<chat id> opens that chat, QURAI_QOSH=<obyekt|chat> opens the «+» dialog,
    // QURAI_MEN=<part> opens a Men part, QURAI_OBYEKT_TAB=<tab> opens the first object on that tab.
    LaunchedEffect(Unit) {
        System.getenv("QURAI_SUHBAT")?.takeIf { uz.anncorp.smeta.core.suhbat.suhbatIdYaroqli(it) }?.let { id -> bolimga("suhbat"); suhbatChat = BoshOyna.Chat(id, System.getenv("QURAI_SUHBAT_NOM") ?: id) }
        System.getenv("QURAI_MEN")?.let { k -> bolimga("men"); menBolim = k }
        when (System.getenv("QURAI_QOSH")) { "obyekt" -> yangiObyektOchiq = true; "chat" -> yangiChatOchiq = true }
    }
    val startTab = remember { System.getenv("QURAI_OBYEKT_TAB") }
    LaunchedEffect(list.firstOrNull()?.id) { val o = list.firstOrNull(); if (startTab != null && o != null && boshOyna !is BoshOyna.Obyekt) { openObyekt(o.id, startTab) } }
    DisposableEffect(kontekst) {
        // Mouse «back» button and Alt+Left: close what is on top, the same steps as the on-screen back arrows (there is no «forward» history).
        fun orqagaQayt(): Boolean = when {
            oyna != null -> { oyna = null; true }
            bolim == "suhbat" && suhbatChat != null -> { suhbatChat = null; true }
            boshOyna != BoshOyna.Bugun -> { boshOyna = BoshOyna.Bugun; bugunOchiq = false; true }
            else -> false
        }
        Shortcuts.orqaga = { orqagaQayt() }
        Shortcuts.handler = h@{ e ->
            if (e.type != KeyEventType.KeyDown) return@h false
            if (e.isAltPressed && e.key == Key.DirectionLeft) return@h orqagaQayt()
            // Ctrl+F: the search field of the screen (false when there is none, so a table keeps the key).
            if (e.isCtrlPressed && e.key == Key.F) return@h uz.anncorp.qurai.ui.menyu.QQidiruvFokusi.fokusla()
            val nom = when (e.key) { Key.K -> "K"; Key.F5 -> "F5"; else -> "" }
            when (QobiqTugma.tugma(e.isCtrlPressed, nom)) {
                // The site's Ctrl+K: the header search (objects, tools, deals, settings).
                QobiqTugma.Tugma.QIDIRUV -> { runCatching { qidiruvFokus.requestFocus() }; true }
                QobiqTugma.Tugma.YANGILASH -> { tick++; true }
                // App extra kept from before: Ctrl+E = the AI section.
                null -> when {
                    e.isCtrlPressed && e.key == Key.E -> { bolimga("ai"); true }
                    // Ctrl+N: «Yangi suhbat» (the «+» chat dialog), as in Telegram Desktop.
                    e.isCtrlPressed && e.key == Key.N -> { yangiChatOchiq = true; true }
                    else -> false
                }
            }
        }
        onDispose { Shortcuts.handler = null; Shortcuts.orqaga = null }
    }

    // The same search as Android (shared QobiqQidiruvHamma): objects, tools, deal cabinets, sections and settings parts this user may open.
    val natija = remember(soz, list, p, lang) { QobiqQidiruvHamma.qobiqda(soz, list.map { it.id to it.nom }, AsbobKatalog.asboblar, p, WIN, tr, cheklov = 5) }
    val tolaydi = QobiqBalans.tolaydi(p)
    val korinadiJoylar = remember(places, p?.companyId) { QobiqBalans.korinadigan(places, p?.companyId, false) }

    val jarvisPanel: @Composable () -> Unit = { if (p != null) JarvisPanel(sv, p, obj, jarvis, focusTick) { bolimga(QobiqNav.uy(kontekst, WIN)) } else QLoading() }
    /** The own screen of a module, exactly as before (business screens are not touched by the shell). */
    // The freight map stays on the site; the key itself now opens the own screen, so the page is named exactly.
    val yukBirjasi: () -> Unit = { openNishon(QobiqNishon.Veb(QobiqIlova.biletYol("yuk-birjasi"), "Transport"), st("Transport")) }
    val modEkran: @Composable (Mod) -> Unit = { mod ->
        if (p == null || objects == null) QLoading() else {
            val ctx = Ctx(sv, repo, me, p, list, obj, tick, hier, hierLoad != null, scope, ::applyScope)
            when (mod) {
                Mod.Today -> TodayScreen(ctx) { openMod(it.id) }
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
                Mod.Maydon -> MaydonScreen(ctx)
                Mod.Money -> MoneyScreen(ctx)
                Mod.Docs -> DocsHub(ctx) { DiskScreen(ctx) { id, o -> if (id in Mod.ids) { if (o != null) objId = o; openMod(id) } } }
                Mod.Flow -> ImzolarimBilan(ctx) { DocsScreen(ctx) }
                Mod.Notif -> NotifScreen(ctx) { unread = 0 }
                Mod.Settings -> MenNativ("profil", ctx, places) { place = it; objId = null }
                Mod.Rahbar -> RahbarScreen(ctx)
                Mod.Qarzdor -> QarzdorScreen(ctx)
                Mod.Tomonlar -> SvodScreen(ctx)
                Mod.Xodim -> XodimScreen(ctx)
                Mod.Tabel -> XodimScreen(ctx, "tabel")
                Mod.IshHaqi -> XodimScreen(ctx, "oylik")
                Mod.Nazorat, Mod.NazoratTekshiruv, Mod.NazoratJurnal, Mod.Zakazchik, Mod.Laboratoriya,
                Mod.Subpudratchi, Mod.Subpudrat, Mod.Yetkazuvchi, Mod.Tender, Mod.TenderOchiq -> KabinetBolim(sv, p, tick, mod.id)
                Mod.Versiya, Mod.SubAjratish, Mod.Chizma, Mod.F3, Mod.Kontragent, Mod.TaminotNazorat, Mod.Kochirish -> AsbobBolim(ctx, mod.id)
                Mod.Taqdimlar, Mod.Murojaatlar, Mod.Loyihachi -> BitimKabinetBolim(ctx, mod.id)
                Mod.Sverka -> DalaBolimi(ctx, DalaBolim.SVERKA)
                Mod.F2Izoh -> DalaBolimi(ctx, DalaBolim.F2_IZOH)
                Mod.Kassa -> DalaBolimi(ctx, DalaBolim.KASSA)
                Mod.Chegara -> DalaBolimi(ctx, DalaBolim.CHEGARA)
                Mod.Bitimlar -> BitimBolim(sv, p.companyId, null, tick, onNativ = { openMod(it) }, onOrqaga = { oyna = null })
                Mod.Transport -> LogistikaBolim(sv.api, p.companyId, nazoratTil(), tick, yukBirjasi)
                Mod.Sotuv -> SotuvScreen(ctx)
                Mod.Buxg -> BuxgScreen(ctx)
            }
        }
    }
    val ajratgich: @Composable () -> Unit = { Box(Modifier.width(1.dp).fillMaxHeight().background(Q.colors.border)) }

    QobiqRamka(
        ustbar = {
            QBelgi()
            IshJoyiTanlagich(korinadiJoylar, p) { place = it; objId = null; oyna = null; boshOyna = BoshOyna.Bugun; bugunOchiq = false; suhbatChat = null }
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                QobiqQidiruvMaydon(
                    soz, { soz = it }, natija, qidiruvFokus, Modifier.fillMaxWidth(),
                    onObyekt = { id -> soz = ""; openObyekt(id) }, onAsbob = { a -> soz = ""; openAsbob(a) }, onBitim = { b -> soz = ""; openBitim(b.kod) },
                    onBolim = { b -> soz = ""; bolimga(b.kod) },
                    onSozlama = { s -> soz = ""; openNishon(QobiqNishon.Sozlama(s.qatlam, s.kod), st(s.nom)) },
                )
            }
            // App-only state the site does not have: the demo's offline switch and the queue of writes not delivered yet (shown only when there is one).
            sv.demoNet?.let { net -> QButton(if (!Q.layout.wide) "" else if (net.offline) DemoTx.offlineOn else DemoTx.offlineOff, { net.offline = !net.offline; if (!net.offline) sv.offline.kick() }, kind = if (net.offline) QButtonKind.Danger else QButtonKind.Ghost, icon = QIcons.RefreshCw) }
            if (navbatN > 0 || navbatBlocked != null) QButton(if (Q.layout.wide) NavbatTx.badge(navbatN) else "$navbatN", { navbatOpen = true }, kind = if (navbatRows.any { it.state == uz.anncorp.smeta.core.db.OutboxState.FAILED } || navbatBlocked != null) QButtonKind.Danger else QButtonKind.Secondary, icon = QIcons.RefreshCw)
            if (Q.layout.wide) QobiqBalanslarUi(
                QBalansChip(st("Men"), QobiqBalans.matn(qTop.men), tolaydi == Tolovchi.MEN),
                QobiqBalans.tashkilot(p)?.let { QBalansChip(st("Kompaniya"), QobiqBalans.matn(qTop.kompaniya), tolaydi == Tolovchi.KOMPANIYA) },
            ) { openSahifa("tokenlar") }
            ObunaHalqaWin(sv, qTop, p?.companyId ?: QobiqBalans.shaxsiy(places)?.companyId) { oyna = Oyna.Obuna }
            QoshTugma(qoshish, ::openQosh)
            ProfilTugma(qAvatarHarflar(me.email.substringBefore('@').replace('.', ' ')), QobiqMen.profilMenyu(kontekst, WIN), { bolimga(it) }) { uiScope.launch { sv.signOut() } }
        },
        rels = { QobiqRels(rels, bolim, unread + qTop.kutilmoqda.size + pushHolat.oqilmagan, false) { bolimga(it) } },
        pastki = if (Q.layout.wide) null else ({ QobiqRels(rels, bolim, unread + qTop.kutilmoqda.size + pushHolat.oqilmagan, true) { bolimga(it) } }),
    ) {
        if (navbatOpen) OfflineNavbatDialog(sv.offline) { navbatOpen = false }
        if (yangiChatOchiq) YangiSuhbatDialog(sv, onlayn, onOchildi = { id, nom ->
            yangiChatOchiq = false; suhbat.yangila(); oyna = null; bolim = QobiqNav.bolim("suhbat", kontekst, WIN); suhbatChat = BoshOyna.Chat(id, nom)
        }) { yangiChatOchiq = false }
        if (yangiObyektOchiq) YangiObyektDialog(sv, p?.companyId, hier?.loyihalar.orEmpty(), onlayn, onYaratildi = { id ->
            yangiObyektOchiq = false; tick++; openObyekt(id)
        }) { yangiObyektOchiq = false }
        if (scopeOpen) QDialog(I18n.s("ier_context", "Kontekst"), { scopeOpen = false }, dismissText = I18n.s("ier_d_close", "Yopish")) { ScopeBody(leaves, hier, scope, ::applyScope) }
        // Right click on any place that has no menu of its own: the page-level actions.
        val ortgaBor = oyna != null || (bolim == "suhbat" && suhbatChat != null) || boshOyna != BoshOyna.Bugun
        uz.anncorp.qurai.ui.menyu.QMenyuli({ sahifaBandlari({ tick++ }, if (ortgaBor) ({ Shortcuts.orqaga?.invoke(); Unit }) else null, { runCatching { qidiruvFokus.requestFocus() } }, { yangiChatOchiq = true }) }) {
        Column(Modifier.fillMaxSize()) {
            YangilanishQatori(sv.demo)
            objects?.Banner()
            Box(Modifier.weight(1f).fillMaxWidth()) {
                when (val o = oyna) {
                    Oyna.Obuna -> ObunaEkranWin(sv, qTop, places, p) { oyna = null }
                    is Oyna.Bitim -> BitimBolim(sv, p?.companyId, o.kabinet, tick, onNativ = { id -> openMod(id) }, onOrqaga = { oyna = null }, bitimId = o.bitimId)
                    is Oyna.Veb -> Column(Modifier.fillMaxSize()) { PaneSarlavha(o.nom, { oyna = null }); VebOyna(sv, o.nishon, o.nom) }
                    is Oyna.Asbob -> Column(Modifier.fillMaxSize()) {
                        PaneSarlavha(o.nom, { oyna = null }) {
                            if (o.mod.needsObject) QSelect(obj, shown, { it.nom }, { applyScope(scope.copy(obyektId = it.id)) }, placeholder = st("Obyekt tanlang"), minWidth = if (Q.layout.wide) 260 else 120)
                        }
                        Box(Modifier.weight(1f).fillMaxWidth().padding(Q.layout.gutter)) { modEkran(o.mod) }
                    }
                    null -> when (bolim) {
                        "suhbat" -> {
                            val royxat: @Composable (Modifier) -> Unit = { m -> SuhbatRoyxatUstun(sv, suhbat, onlayn, suhbatChat?.id, p?.companyId, shown, { openBitim(null) }, ::yangiChat, { openObyekt(it) }, { id, nom -> suhbatChat = BoshOyna.Chat(id, nom) }, m) }
                            val pane: @Composable () -> Unit = { ChatOyna(sv, suhbatChat, suhbat, onlayn, tick, if (Q.layout.wide) null else ({ suhbatChat = null }), ::yangiChat, ::ochSuhbatKarta) }
                            if (!Q.layout.wide) { if (suhbatChat == null) royxat(Modifier.fillMaxWidth()) else pane() }
                            else Row(Modifier.fillMaxSize()) { royxat(Modifier.width(QobiqMavzu.SUHBAT_ROYXAT.dp)); ajratgich(); Box(Modifier.weight(1f).fillMaxHeight()) { pane() } }
                        }
                        "asboblar" -> AsboblarBolim(oxirgi, boshqa, ::openAsbob) { id -> openMod(id) }
                        "ai" -> jarvisPanel()
                        "logistika" -> if (p == null) QLoading() else LogistikaBolim(sv.api, p.companyId, nazoratTil(), tick, yukBirjasi)
                        "kompaniya" -> Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) { KompaniyaBolim(sv, p, tick) }
                        "men" -> MenBolim(
                            st("Men"), QobiqNav.menBolimlari(), menBolim, { menBolim = it },
                            nativ = { kod -> if (kod == "maxfiylik") MaxfiylikNativ(sv, onlayn) else if (kod == "token") MenTokenNativ(
                                st("Men"), QobiqBalans.matn(qTop.men), QobiqBalans.tashkilot(p)?.let { st("Kompaniya") to QobiqBalans.matn(qTop.kompaniya) },
                                onObuna = { oyna = Oyna.Obuna }, onSayt = { openNishon(QobiqNishon.Veb(QobiqNav.menVebYol("token"), st("Tokenlar")), st("Tokenlar")) },
                            ) else if (p == null) QLoading() else MenNativ(kod, Ctx(sv, repo, me, p, list, obj, tick, hier, hierLoad != null, scope, ::applyScope), places, { unread = 0 }) { place = it; objId = null } },
                            veb = { b, n -> VebOyna(sv, n, SiteI18n.t(b.nom, lang)) },
                        )
                        else -> {
                            val royxat: @Composable (Modifier) -> Unit = { m ->
                                BoshRoyxat(
                                    suhbat, shown, qTop.kutilmoqda, soz, !me.offline, p?.companyId, boshOyna, !Q.layout.wide, !scope.isEmpty, { scopeOpen = true }, ::yangiChat,
                                    // The shared top rows: own pane (Kutilmoqda, Barcha, Bugun) or the shared target (AI, Tarmoq va hamkorlar).
                                    onTepa = { kod ->
                                        when (kod) {
                                            QobiqBoshTarkib.KUTILMOQDA -> boshOyna = BoshOyna.Kutilmoqda
                                            QobiqBoshTarkib.OBYEKTLAR -> boshOyna = BoshOyna.Barcha
                                            QobiqBoshTarkib.BUGUN -> { boshOyna = BoshOyna.Bugun; bugunOchiq = true }
                                            else -> QobiqBoshTarkib.tepaNishon(kod)?.let { openNishon(it, st(kod)) }
                                        }
                                    },
                                    onOyna = { x -> if (x is BoshOyna.Obyekt) openObyekt(x.id) else boshOyna = x }, modifier = m,
                                )
                            }
                            val orqaga: (() -> Unit)? = if (Q.layout.wide) null else ({ boshOyna = BoshOyna.Bugun; bugunOchiq = false })
                            val pane: @Composable () -> Unit = {
                                when (val b = boshOyna) {
                                    BoshOyna.Bugun -> Column(Modifier.fillMaxSize()) {
                                        if (orqaga != null) PaneSarlavha(st("Bugun"), orqaga)
                                        BugunOyna(
                                            shown.count { !SuhbatRoyxat.sinovNomiMi(it.nom) }, qTop, SuhbatRoyxat.jamiOqilmagan(suhbat.holat), oxirgi, tezAmallar, qoshish,
                                            onKutilmoqda = { boshOyna = BoshOyna.Kutilmoqda }, onKarta = ::openKarta,
                                            onOxirgi = { x -> if (x.tur == QobiqBoshTarkib.OBYEKT) x.kalit.toLongOrNull()?.let { openObyekt(it) } else AsbobKatalog.asboblar.firstOrNull { it.id == x.kalit }?.let(::openAsbob) },
                                            onNishon = ::openNishon,
                                            // The app's own «today» list (deadlines, approvals of the day) stays under the site's blocks.
                                            qoshimcha = {
                                                Column {
                                                    if (p != null) KeyingiQadamBosh(sv, p) { b -> openMod(b.kod) }
                                                    Box(Modifier.fillMaxWidth().height(560.dp)) { modEkran(Mod.Today) }
                                                }
                                            },
                                        )
                                    }
                                    BoshOyna.Kutilmoqda -> Column(Modifier.fillMaxSize()) { if (orqaga != null) PaneSarlavha(st("Sizdan kutilmoqda"), orqaga); KutilmoqdaOyna(qTop, ::openKarta) }
                                    BoshOyna.Barcha -> Column(Modifier.fillMaxSize()) {
                                        if (orqaga != null) PaneSarlavha(st("Barcha obyektlar"), orqaga)
                                        Box(Modifier.weight(1f).fillMaxWidth().padding(Q.layout.gutter)) { modEkran(Mod.Objects) }
                                    }
                                    is BoshOyna.Chat -> ChatOyna(sv, b, suhbat, onlayn, tick, orqaga, ::yangiChat, ::ochSuhbatKarta)
                                    is BoshOyna.Obyekt -> {
                                        val faol = tablar.firstOrNull { it.kod == b.tab } ?: tablar.firstOrNull()
                                        ObyektOyna(list.firstOrNull { it.id == b.id }?.nom ?: st("Obyekt"), tablar, faol, { t -> boshOyna = b.copy(tab = t.kod) }, orqaga) {
                                            Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) {
                                                when {
                                                    faol?.kod in WinNativ.OBYEKT_TAB && p != null -> ObyektBitimlar(sv, p.companyId, b.id, tick) { bid -> openBitim(null, bid) }
                                                    else -> faol?.sahifa?.ilovaId?.let { modEkran(Mod.of(it)) }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            if (!Q.layout.wide) { if (boshOyna == BoshOyna.Bugun && !bugunOchiq) royxat(Modifier.fillMaxWidth()) else pane() }
                            else Row(Modifier.fillMaxSize()) { royxat(Modifier.width(QobiqMavzu.BOSH_ROYXAT.dp)); ajratgich(); Box(Modifier.weight(1f).fillMaxHeight()) { pane() } }
                        }
                    }
                }
            }
        }
        }
    }
}

/** Chat pane of Bosh / Suhbat: the NATIVE conversation ([ChatOynaNativ]); nothing chosen (or an id outside the contract) = the site's empty state. */
@Composable
private fun ChatOyna(sv: Services, chat: BoshOyna.Chat?, royxat: SuhbatHolati, onlayn: Boolean, tick: Int, onOrqaga: (() -> Unit)?, onYangi: () -> Unit, onKarta: (uz.anncorp.smeta.core.suhbat.SuhbatKarta) -> Unit) {
    if (chat == null || !uz.anncorp.smeta.core.suhbat.suhbatIdYaroqli(chat.id)) Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        BoshHolat(QobiqIkon.MessageSquarePlus, st("Suhbatni tanlang"), st("Yoki yangi suhbat boshlang."), Modifier.widthIn(max = 420.dp), amal = { ATugma(st("Yangi suhbat"), onYangi) })
    } else ChatOynaNativ(sv, chat.id, chat.nom, royxat, onlayn, onOrqaga, tick, onKarta)
}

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
