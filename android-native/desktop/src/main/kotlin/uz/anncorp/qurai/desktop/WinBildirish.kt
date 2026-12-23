package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.graphics.toComposeImageBitmap
import androidx.compose.ui.window.ApplicationScope
import androidx.compose.ui.window.Notification
import androidx.compose.ui.window.Tray
import androidx.compose.ui.window.TrayState
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.suhbat.PushHodisa
import uz.anncorp.smeta.core.suhbat.PushSignal
import java.awt.Color
import java.awt.Font
import java.awt.RenderingHints
import java.awt.image.BufferedImage

/*
 * Windows tray icon + desktop notifications (no new dependency: Compose Desktop's own Tray / TrayState over java.awt.SystemTray).
 * The tray shows the shell's unread count (the same number as the rail badge: notifications + «Sizdan kutilmoqda» + unread chats) drawn on the
 * app icon; a NEW «Sizdan kutilmoqda» card (one that was not in the previous read of the same workplace) raises one Windows notification.
 * Nothing is polled for this: the cards are read by the shell on open / F5 / the WS push signal `kutilmoqda` ([rememberQobiqTop]).
 * Demo mode never notifies (no real data).
 */
object WinBildirish {
    /** Rail badge number, set by the shell; the tray icon redraws from it. */
    var oqilmagan by mutableIntStateOf(0)
    /** Set by the tray «Ochish» / a notification click: the shell brings the window up and opens «Sizdan kutilmoqda». */
    var ochKutilmoqda by mutableIntStateOf(0)
    /** Bumped by the tray: the window comes to the front. */
    var korsat by mutableIntStateOf(0)
    val tray = TrayState()
    private var korilgan: Pair<Long?, Set<String>>? = null

    /** Which push events make the shell read the header data again (cards + balances): this workplace's (or an account-wide) signal, or a reconnect. */
    fun qaytaOqish(h: PushHodisa, kompaniyaId: Long?): Boolean = when (h) {
        is PushHodisa.Signal -> (h.k == PushSignal.KUTILMOQDA || h.k == PushSignal.BALANS) && (h.kompaniyaId == null || h.kompaniyaId == kompaniyaId)
        PushHodisa.Qayta -> true
    is PushHodisa.Kursor -> false
        else -> false
    }

    fun kalit(k: KutilmoqdaKarta): String = k.manbaJadval + ":" + k.manbaId + ":" + k.tur

    /** Cards that are new since the previous read of the SAME workplace; the first read (or a workplace switch) only remembers, never notifies. */
    fun yangilari(oldin: Pair<Long?, Set<String>>?, kompaniyaId: Long?, hozir: List<KutilmoqdaKarta>): List<KutilmoqdaKarta> =
        if (oldin == null || oldin.first != kompaniyaId) emptyList() else hozir.filter { kalit(it) !in oldin.second }

    /** Notification text: one card -> its title (and who from); several -> the count. */
    fun matn(yangi: List<KutilmoqdaKarta>): Pair<String, String>? = when (yangi.size) {
        0 -> null
        1 -> st("Sizdan kutilmoqda") to (yangi[0].sarlavha + (yangi[0].kimdan?.takeIf { it.isNotBlank() }?.let { " — $it" } ?: ""))
        else -> st("Sizdan kutilmoqda") to st("{n} ta yangi ish sizni kutmoqda", "n" to yangi.size)
    }

    /** Badge text on the tray icon: nothing for 0, «99+» above 99. */
    fun nishon(n: Int): String? = when { n <= 0 -> null; n > 99 -> "99+"; else -> n.toString() }

    /** Called by the shell after every read of the cards. */
    fun kartalarKeldi(demo: Boolean, kompaniyaId: Long?, hozir: List<KutilmoqdaKarta>) {
        val yangi = yangilari(korilgan, kompaniyaId, hozir)
        korilgan = kompaniyaId to hozir.map(::kalit).toSet()
        if (demo) return
        matn(yangi)?.let { (s, m) -> runCatching { tray.sendNotification(Notification(s, m, Notification.Type.Info)) }.onFailure { Log.i("tray notify failed") } }
    }

    /** App icon with the red count badge (drawn with java.awt, no extra library). */
    fun ikon(asos: BufferedImage?, n: Int): BufferedImage {
        val o = 64
        val img = BufferedImage(o, o, BufferedImage.TYPE_INT_ARGB)
        val g = img.createGraphics()
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON)
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON)
        if (asos != null) g.drawImage(asos, 0, 0, o, o, null) else { g.color = Color(0x1F, 0x6F, 0x5C); g.fillRoundRect(0, 0, o, o, 16, 16) }
        nishon(n)?.let { t ->
            val w = if (t.length > 2) 44 else if (t.length > 1) 36 else 30
            g.color = Color(0xD9, 0x2D, 0x20); g.fillRoundRect(o - w, 0, w, 30, 30, 30)
            g.color = Color.WHITE; g.font = Font("Segoe UI", Font.BOLD, 22)
            val fm = g.fontMetrics
            g.drawString(t, o - w + (w - fm.stringWidth(t)) / 2, (30 - fm.height) / 2 + fm.ascent)
        }
        g.dispose()
        return img
    }
}

/** The tray icon (Main.kt, application scope). Hidden when the system has no tray. */
@Composable
fun ApplicationScope.QuraiTray(onOch: () -> Unit, onChiq: () -> Unit) {
    if (!runCatching { java.awt.SystemTray.isSupported() }.getOrDefault(false)) return
    val asos = remember { runCatching { javax.imageio.ImageIO.read(WinBildirish::class.java.getResourceAsStream("/qurai-icon.png")) }.getOrNull() }
    val n = WinBildirish.oqilmagan
    val ikon = remember(n) { BitmapPainter(WinBildirish.ikon(asos, n).toComposeImageBitmap()) }
    Tray(
        icon = ikon, state = WinBildirish.tray,
        tooltip = "QURAI" + (WinBildirish.nishon(n)?.let { " · $it" } ?: ""),
        onAction = onOch,
        menu = {
            Item(st("Ochish"), onClick = onOch)
            Item(st("Sizdan kutilmoqda"), onClick = { WinBildirish.ochKutilmoqda++; onOch() })
            Separator()
            Item(st("Chiqish"), onClick = onChiq)
        },
    )
}
