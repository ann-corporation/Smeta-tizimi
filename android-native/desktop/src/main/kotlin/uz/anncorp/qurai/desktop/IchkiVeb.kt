package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.awt.SwingPanel
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import javafx.application.Platform
import javafx.concurrent.Worker
import javafx.embed.swing.JFXPanel
import javafx.scene.Scene
import javafx.scene.control.Alert
import javafx.scene.control.ButtonType
import javafx.scene.web.WebEngine
import javafx.scene.web.WebView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.ATugma
import uz.anncorp.qurai.ui.nav.BoshHolat
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.qobiq.QobiqVeb
import java.io.File
import java.util.Base64

/*
 * Site pages INSIDE the Windows window (owner: «Windows looks and works like the site, nothing hidden, nothing dead»). Before, a section without an
 * own screen showed a «Saytda ochish» card that handed the page to the system browser; now the same page opens here, in a JavaFX WebView under the
 * shell's header and rail, signed in by the existing one-time ticket (`/api/mobil/web-bilet`, the endpoint the app already used) — the user signs in
 * once, in the app. Rules are the shared Android ones ([VebMantiq] over `QobiqVeb`). No new server call.
 */

/** Shell hooks for web pages: the shell sets [och] while it is on screen, so every «open on the site» in the app lands inside the window. */
object IchkiVebNav {
    @Volatile var och: ((biletYol: String, nom: String?) -> Unit)? = null
    /** Chosen workplace (Compose state): a page opened before the workplace is known reloads with it, and switching the workplace reloads the page. */
    var kompaniyaId by mutableStateOf<Long?>(null)
}

/**
 * Web session store of the embedded pages. Cookies live in memory only (a fresh cookie jar after sign-out); page storage (localStorage) goes to a
 * per-session folder under %APPDATA%\QURAI\web that is never reused: a new folder after every sign-out, old ones are deleted at the next start.
 */
object VebSessiya {
    private val root = File(AppPaths.root, "web")
    @Volatile private var dir: File? = null
    private var tayyor = false

    /** Old storage folders are removed and the JavaFX toolkit is started off the UI thread at app start ([main]), so the first page opens fast. */
    fun oldindan() {
        Thread {
            runCatching { root.listFiles()?.forEach { it.deleteRecursively() } }
            runCatching { Platform.startup { } }.onFailure { Log.i("javafx start ${it::class.simpleName}") }
            runCatching { Platform.setImplicitExit(false) }
        }.apply { isDaemon = true; name = "qurai-fx-start" }.start()
    }

    /** Before the first page: a fresh in-memory cookie jar (once); the app keeps running when the last page closes. */
    fun boshla() {
        if (tayyor) return
        tayyor = true
        runCatching { Platform.setImplicitExit(false) }
        yangiCookie()
    }

    fun papka(): File = dir ?: File(root, "s" + System.nanoTime()).also { it.mkdirs(); dir = it }

    /** Sign-out: next page gets an empty cookie jar and an empty storage folder. */
    fun tozala() { dir = null; yangiCookie(); Log.i("web session cleared") }

    private fun yangiCookie() { runCatching { java.net.CookieHandler.setDefault(com.sun.webkit.network.CookieManager()) } }
}

/** The page's only way to hand a file to the app (blob / `<a download>`): base64 in, Documents\QURAI out, opened with the Windows program. */
class VebKoprik(private val ozSahifa: () -> Boolean, private val xabar: (String) -> Unit, private val sessiya: (String) -> Unit = {}, private val chopSorov: () -> Unit = {}) {
    /** `window.print()` of our own page ([VebMantiq.CHOP_JS]). */
    fun chop() { if (ozSahifa()) chopSorov() }

    fun fail() { if (ozSahifa()) xabar(st("Faylni yuklab bo‘lmadi")) }

    /** The page's own API answered 401 ([VebMantiq.SESSIYA_JS]); the shell decides ([VebMantiq.qaytaKirish]) whether to sign in again. */
    fun s401(url: String?) { if (ozSahifa() && !url.isNullOrBlank()) sessiya(url) }

    fun save(name: String?, mime: String?, b64: String?) {
        if (!ozSahifa() || b64.isNullOrEmpty()) { xabar(st("Faylni yuklab bo‘lmadi")); return }
        val bytes = runCatching { Base64.getMimeDecoder().decode(b64) }.getOrNull()
        if (bytes == null || bytes.size > VebMantiq.MAX_FAYL) { xabar(st("Faylni yuklab bo‘lmadi")); return }
        val nom = QobiqVeb.faylNomi(name, mime.orEmpty())
        Thread { runCatching { saveAndOpen(nom, bytes) }.onSuccess { xabar(st("Saqlandi") + ": " + it.absolutePath) }.onFailure { xabar(st("Faylni yuklab bo‘lmadi")) } }.start()
    }
}

/** Prints the page of [e] (TTN, month pack, AOSR, F-2 as the site shows them) through the Windows print dialog. FX thread only. */
private fun sahifaniChopEt(e: WebEngine, xabar: (String) -> Unit) {
    val ish = javafx.print.PrinterJob.createPrinterJob() ?: run { xabar(st("Printer topilmadi")); return }
    if (ish.showPrintDialog(null)) { e.print(ish); ish.endJob() }
}

private sealed interface Holat {
    data object Yuklanmoqda : Holat
    data class Tayyor(val url: String) : Holat
    data object Oflayn : Holat
}

private fun rangHex(argb: Int): String = String.format("#%06X", argb and 0xFFFFFF)

/**
 * One site page in the content area. [biletYol] = `/admin/...` (ticket path, the same one Android's WebView uses). Loading shows a bar, no network
 * shows the offline message with «Qayta urinish» (never a blank pane), page files are saved by [VebKoprik]. A thin bar above the page gives back,
 * reload and «open in the browser» (kept for the user who wants the full site).
 */
@Composable
fun IchkiVeb(sv: Services, biletYol: String, nom: String) {
    val scope = rememberCoroutineScope()
    val c = Q.colors
    val tun = c.dark
    val fon = rangHex(c.bg.toArgb())
    val cid = IchkiVebNav.kompaniyaId
    var holat by remember(biletYol) { mutableStateOf<Holat>(Holat.Yuklanmoqda) }
    var urinish by remember(biletYol) { mutableIntStateOf(0) }
    var yuklanish by remember(biletYol) { mutableStateOf(0.0) }
    var xabar by remember(biletYol) { mutableStateOf<String?>(null) }
    val engine = remember(biletYol) { arrayOfNulls<WebEngine>(1) }
    /** Silent re-sign-in after the page's web session expired: the ticket path of the page the user was on ([VebMantiq.qaytaKirish]). */
    var qaytaYol by remember(biletYol) { mutableStateOf<String?>(null) }
    var oxirgiQayta by remember(biletYol) { mutableStateOf(0L) }

    LaunchedEffect(biletYol, urinish, cid) {
        holat = Holat.Yuklanmoqda
        // Real session: wait until the shell knows the workplace (the page is per company, `k=`); the demo has no site session anyway.
        // (an account without any workplace still opens the page after a short wait).
        if (cid == null && !sv.demo) kotlinx.coroutines.delay(2500)
        val yol = qaytaYol?.also { qaytaYol = null } ?: VebMantiq.biletYoli(biletYol, cid, tun)
        val b = if (sv.demo) VebMantiq.Bilet.Rad else withContext(Dispatchers.IO) {
            val r = runCatching { sv.api.webTicket(yol) }.getOrNull()
            if (r == null) VebMantiq.Bilet.Oflayn
            else VebMantiq.bilet(r.status, ((r.body as? JsonObject)?.get("url") as? JsonPrimitive)?.takeIf { it.isString }?.content)
        }
        holat = when (b) {
            is VebMantiq.Bilet.Url -> Holat.Tayyor(b.url)
            VebMantiq.Bilet.Oflayn -> Holat.Oflayn
            VebMantiq.Bilet.Rad -> Holat.Tayyor(VebMantiq.oddiyUrl(biletYol, cid, tun))
        }
        Log.i("web page ${if (b is VebMantiq.Bilet.Url) "signed" else b::class.simpleName}")
    }

    Column(Modifier.fillMaxSize().background(c.bg)) {
        Row(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 8.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QButton("", { Platform.runLater { runCatching { engine[0]?.history?.go(-1) } } }, kind = QButtonKind.Ghost, icon = QIcons.ArrowLeft, enabled = holat is Holat.Tayyor)
            QButton("", { if (holat is Holat.Tayyor) Platform.runLater { engine[0]?.reload() } else urinish++ }, kind = QButtonKind.Ghost, icon = QIcons.RefreshCw)
            Text(xabar ?: "", Modifier.weight(1f), style = aMatn(QobiqMavzu.F12), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
            QButton(st("Chop etish"), { Platform.runLater { engine[0]?.let { e -> sahifaniChopEt(e) { m -> javax.swing.SwingUtilities.invokeLater { xabar = m } } } } }, kind = QButtonKind.Ghost, enabled = holat is Holat.Tayyor)
            QButton(st(QobiqVeb.TASHQI_TUGMA), { scope.launch { openWebSigned(sv, biletYol, QobiqVeb.saytYol(biletYol), tashqi = true) } }, kind = QButtonKind.Ghost)
        }
        if (holat is Holat.Tayyor && yuklanish > 0.01 && yuklanish < 0.99) LinearProgressIndicator(progress = { yuklanish.toFloat() }, modifier = Modifier.fillMaxWidth().height(2.dp))
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (val h = holat) {
                Holat.Yuklanmoqda -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Text(st("Yuklanmoqda…"), style = aMatn(QobiqMavzu.F13), color = c.textDim) }
                Holat.Oflayn -> Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                    BoshHolat(
                        QIcons.TriangleAlert, st("Internet yo‘q"), st("Bu sahifa faqat onlayn ochiladi. Ulanish tiklangach qayta urinib ko‘ring."), Modifier.widthIn(max = 520.dp),
                        amal = { ATugma(st("Qayta urinish"), { urinish++ }) },
                    )
                }
                is Holat.Tayyor -> key(h.url) {
                    WebPanel(h.url, fon, engine, onYuklanish = { yuklanish = it }, onXabar = { xabar = it }, onXato = { holat = Holat.Oflayn },
                        onSessiya = { joriy, sorov ->
                            if (!sv.demo) VebMantiq.qaytaKirish(401, sorov, joriy, biletYol, cid, tun, oxirgiQayta, System.currentTimeMillis())?.let { y ->
                                Log.i("web session expired: re-ticket"); oxirgiQayta = System.currentTimeMillis(); qaytaYol = y; urinish++
                            }
                        })
                }
            }
        }
    }
}

/** The JavaFX WebView in a SwingPanel. Everything JavaFX happens on the FX thread; results come back to Compose through the callbacks. */
@Composable
private fun WebPanel(url: String, fon: String, engine: Array<WebEngine?>, onYuklanish: (Double) -> Unit, onXabar: (String?) -> Unit, onXato: () -> Unit, onSessiya: (joriy: String?, sorov: String) -> Unit) {
    val ui: (() -> Unit) -> Unit = { f -> javax.swing.SwingUtilities.invokeLater(f) }
    DisposableEffect(url) {
        onDispose { val e = engine[0]; engine[0] = null; Platform.runLater { runCatching { e?.load(null) } } }
    }
    // JFXPanel() waits for the FX toolkit in a nested event loop: never inside composition/render (Compose forbids the re-entry), so it is made here.
    var tayyorPanel by remember(url) { mutableStateOf<JFXPanel?>(null) }
    LaunchedEffect(url) { VebSessiya.boshla(); tayyorPanel = JFXPanel() }
    val p0 = tayyorPanel ?: return
    SwingPanel(
        modifier = Modifier.fillMaxSize(),
        factory = {
            val panel = p0
            Platform.runLater {
                val wv = WebView()
                val e = wv.engine
                engine[0] = e
                e.userAgent = e.userAgent + " " + QobiqVeb.UA_BELGI + BuildInfo.VERSION
                runCatching { e.userDataDirectory = VebSessiya.papka() }
                e.isJavaScriptEnabled = true
                runCatching { wv.pageFill = javafx.scene.paint.Color.web(fon) }
                val koprik = VebKoprik(
                    { VebMantiq.nav(e.location) == QobiqVeb.Amal.QOL && e.location?.startsWith("http") == true }, { m -> ui { onXabar(m) } },
                    sessiya = { u -> val joy = e.location; ui { onSessiya(joy, u) } },
                    chopSorov = { Platform.runLater { sahifaniChopEt(e) { m -> ui { onXabar(m) } } } },
                )
                // The site uses alert()/confirm() (e.g. delete confirmations): without handlers WebView silently answers «cancel».
                e.onAlert = javafx.event.EventHandler { ev -> if (VebMantiq.nav(e.location) == QobiqVeb.Amal.QOL) Alert(Alert.AlertType.INFORMATION, ev.data, ButtonType.OK).apply { headerText = null; title = "QURAI" }.showAndWait() }
                e.confirmHandler = javafx.util.Callback { msg ->
                    VebMantiq.nav(e.location) == QobiqVeb.Amal.QOL &&
                        Alert(Alert.AlertType.CONFIRMATION, msg, ButtonType.OK, ButtonType.CANCEL).apply { headerText = null; title = "QURAI" }.showAndWait().orElse(ButtonType.CANCEL) == ButtonType.OK
                }
                // window.open: own pages load here, a blob is saved through the bridge, anything else goes to the Windows browser.
                e.createPopupHandler = javafx.util.Callback { _ ->
                    val tmp = WebEngine()
                    tmp.locationProperty().addListener { _, _, u ->
                        if (u.isNullOrBlank() || u == "about:blank") return@addListener
                        Platform.runLater { tmp.load(null) }
                        when {
                            u.startsWith("blob:") -> runCatching { e.executeScript("window.__qGrab && window.__qGrab(" + VebMantiq.jsMatn(u) + ", '')") }
                            VebMantiq.nav(u) == QobiqVeb.Amal.QOL -> e.load(u)
                            VebMantiq.nav(u) == QobiqVeb.Amal.TASHQI -> tashqiOch(u)
                            else -> Unit
                        }
                    }
                    tmp
                }
                e.locationProperty().addListener { _, _, u ->
                    when (VebMantiq.nav(u)) {
                        QobiqVeb.Amal.QOL -> Unit
                        QobiqVeb.Amal.TASHQI -> { Platform.runLater { e.loadWorker.cancel() }; tashqiOch(u) }
                        QobiqVeb.Amal.RAD -> Platform.runLater { e.loadWorker.cancel() }
                    }
                }
                e.loadWorker.progressProperty().addListener { _, _, p -> val v = p.toDouble(); ui { onYuklanish(v) } }
                e.loadWorker.stateProperty().addListener { _, _, s ->
                    when (s) {
                        Worker.State.SUCCEEDED -> {
                            ui { onYuklanish(1.0) }
                            if (VebMantiq.nav(e.location) == QobiqVeb.Amal.QOL) runCatching {
                                (e.executeScript("window") as netscape.javascript.JSObject).setMember("QuraiBridge", koprik)
                                e.executeScript(VebMantiq.HOOK_JS)
                                e.executeScript(VebMantiq.SESSIYA_JS)
                                e.executeScript(VebMantiq.MENYU_JS)
                                e.executeScript(VebMantiq.CHOP_JS)
                            }.onFailure { Log.i("web bridge ${it::class.simpleName}") }
                        }
                        // A failed main page (no network, DNS) is the offline message, not a blank pane.
                        Worker.State.FAILED -> { Log.i("web page failed"); ui { onXato() } }
                        else -> Unit
                    }
                }
                // Keep the bridge alive as long as the engine (the page only holds a weak reference).
                wv.properties["qurai.koprik"] = koprik
                panel.scene = Scene(wv)
                e.load(url)
            }
            panel
        },
    )
}

/** A link to another site / mail: the Windows default program (never inside the app window). */
private fun tashqiOch(u: String) {
    Thread {
        runCatching { val d = java.awt.Desktop.getDesktop(); val uri = java.net.URI(u); if (uri.scheme.equals("mailto", true)) d.mail(uri) else d.browse(uri) }
            .onFailure { Log.i("external open failed") }
    }.start()
}
