package uz.anncorp.qurai.desktop

import uz.anncorp.qurai.ui.theme.QuraiTheme
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.res.loadImageBitmap
import androidx.compose.ui.res.useResource
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import kotlinx.coroutines.delay
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.debounce
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.window.WindowPlacement
import androidx.compose.ui.window.WindowPosition
import uz.anncorp.smeta.core.data.SessionCheck


private enum class Stage { Boot, Choose, Login, Main }

/**
 * The in-app site page is a HEAVYWEIGHT panel (JavaFX in a SwingPanel): Compose popups drawn on the window canvas (header menus: workplace,
 * «+», profile, search results) would be hidden under it. Compose Desktop's own switch `compose.layers.type=WINDOW` draws every popup and
 * dialog in its own window, above the web panel. Set before the first window; an explicit value (-D on the command line) is kept.
 */
object OynaQatlam {
    const val KALIT = "compose.layers.type"
    const val QIYMAT = "WINDOW"
    fun qoy(oqi: (String) -> String? = System::getProperty, yoz: (String, String) -> Unit = { k, v -> System.setProperty(k, v) }): String {
        val bor = oqi(KALIT)
        if (bor.isNullOrBlank()) yoz(KALIT, QIYMAT)
        return bor?.takeIf { it.isNotBlank() } ?: QIYMAT
    }
}

@OptIn(FlowPreview::class)
fun main(args: Array<String>) {
    val smoke = "--smoke" in args
    // Design QA: `--gallery=<login|objects|ombor|f2|jarvis>` shows the shared screens with SAMPLE data (no login, no network) for side-by-side comparison with the site.
    val bench = args.firstOrNull { it.startsWith("--gridbench") }?.substringAfter("=", "10000")?.toIntOrNull()
    val gallery = args.firstOrNull { it.startsWith("--gallery=") }?.substringAfter("=")
    Log.i("start v${BuildInfo.VERSION} smoke=$smoke java=${System.getProperty("java.version")} os=${System.getProperty("os.name")}")
    Log.i("layers ${OynaQatlam.qoy()}")
    uz.anncorp.qurai.ui.menyu.QMenyuMatn.tarjima = { st(it) }
    val services = Services()
    if (bench == null && gallery == null) VebSessiya.oldindan()
    val joy = OynaXotira.yukla()
    application {
        // Size, place and «maximised» of the last run (OynaXotira); a place that is no longer on a screen opens centred.
        val oyna = rememberWindowState(
            placement = if (joy.max) WindowPlacement.Maximized else WindowPlacement.Floating,
            position = if (joy.x != null && joy.y != null) WindowPosition(joy.x.dp, joy.y.dp) else WindowPosition(Alignment.Center),
            size = DpSize(joy.w.dp, joy.h.dp),
        )
        LaunchedEffect(oyna) {
            snapshotFlow { Triple(oyna.placement, oyna.position, oyna.size) }.debounce(800).collect { (pl, pos, s) ->
                val max = pl == WindowPlacement.Maximized
                // While maximised the restored size/place is kept from the last floating state.
                val old = OynaXotira.oqi(runCatching { java.io.File(AppPaths.root, "window.txt").readText() }.getOrNull())
                if (max) OynaXotira.saqla(old.copy(max = true))
                else if (pl == WindowPlacement.Floating && s.width.value >= OynaXotira.MIN_W && s.height.value >= OynaXotira.MIN_H)
                    OynaXotira.saqla(OynaXotira.Joy(pos.x.value.takeIf { pos.isSpecified }?.toInt(), pos.y.value.takeIf { pos.isSpecified }?.toInt(), s.width.value.toInt(), s.height.value.toInt(), false))
            }
        }
        // Tray icon with the unread count + «Sizdan kutilmoqda» notifications (WinBildirish); not for the design-QA / bench runs.
        if (bench == null && gallery == null && !smoke) QuraiTray(onOch = { oyna.isMinimized = false; WinBildirish.korsat++ }, onChiq = { Log.i("exit (tray)"); exitApplication() })
        Window(icon = BitmapPainter(useResource("qurai-icon.png", ::loadImageBitmap)), onCloseRequest = { Log.i("exit"); exitApplication() }, title = "QURAI", state = oyna, onPreviewKeyEvent = { Shortcuts.dispatch(it) }) {
            window.minimumSize = java.awt.Dimension(OynaXotira.MIN_W, OynaXotira.MIN_H)
            LaunchedEffect(WinBildirish.korsat) { if (WinBildirish.korsat > 0) runCatching { window.toFront(); window.requestFocus() } }
            // One look on every surface: the Variant A tokens of the site's `/q` (light = ganch, dark = tun), over the shared page theme.
            QobiqATheme(DesktopPrefs.dark) { if (bench != null) GridBench(bench) { exitApplication() } else if (gallery != null) uz.anncorp.qurai.ui.screens.QGallery(gallery) else Root(services) }
            if (smoke) LaunchedEffect(Unit) {
                delay(6_000)
                Log.i("smoke: window alive after 6s, exiting")
                exitApplication()
            }
        }
    }
}

@Composable
private fun Root(sv: Services) {
    var stage by remember { mutableStateOf(Stage.Boot) }
    var me by remember { mutableStateOf<SessionUser?>(null) }

    LaunchedEffect(Unit) {
        sv.events.logout.collect {
            VebSessiya.tozala()
            // Leaving the demo with a saved account: the account (and its offline copies) must be there again for «Davom etish».
            val u = if (sv.tokens.token() != null) loadMe(sv) else null
            me = u; if (u != null) sv.kirdi(u.id) else sv.chiqdi()
            stage = if (u != null) Stage.Choose else Stage.Login
        }
    }
    LaunchedEffect(Unit) {
        if (System.getenv("QURAI_DEMO") == "1") { sv.enterDemo(); me = SessionUser(1L, "demo@example.test", "admin", offline = false); stage = Stage.Main; return@LaunchedEffect }
        if (sv.tokens.token() == null) { Log.i("boot: no credential -> login"); stage = Stage.Login; return@LaunchedEffect }
        when (val c = sv.session.check()) {
            is SessionCheck.Valid -> { me = SessionUser(c.info.userId, c.info.email, c.info.rol, offline = false); sv.kirdi(c.info.userId); saveMe(sv, me!!); stage = Stage.Choose }
            SessionCheck.Unauthorized -> { Log.i("boot: credential rejected"); sv.cache.wipe(); stage = Stage.Login }
            // A server that answers with an error is no reason to sign in again: the saved account opens with its offline copies.
            SessionCheck.Offline, SessionCheck.ServerError -> {
                val u = loadMe(sv)
                if (u != null) { me = u.copy(offline = true); sv.kirdi(u.id); Log.i("boot: offline with cached user"); stage = Stage.Choose } else stage = Stage.Login
            }
        }
    }
    fun startDemo() { sv.enterDemo(); me = SessionUser(1L, "demo@example.test", "admin", offline = false); stage = Stage.Main }
    when (stage) {
        Stage.Boot -> BootScreen()
        // Design QA / screenshots (like QURAI_DEMO, QURAI_START): QURAI_DAVOM=1 continues with the saved account without the choice screen.
        Stage.Choose -> if (System.getenv("QURAI_DAVOM") == "1" && me != null) LaunchedEffect(Unit) { stage = Stage.Main } else ChooseScreen(me?.email.orEmpty(), { stage = Stage.Main }, { sv.signOut() }, { startDemo() })
        Stage.Login -> LoginScreen(sv, { startDemo() }) { u -> me = u; sv.kirdi(u.id); saveMe(sv, u); stage = Stage.Main }
        Stage.Main -> {
            MainScreen(sv, me!!)
            if (!sv.demo) NimaYangi()
        }
    }
}
