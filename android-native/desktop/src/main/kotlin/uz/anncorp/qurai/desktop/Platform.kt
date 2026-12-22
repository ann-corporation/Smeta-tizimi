package uz.anncorp.qurai.desktop

import com.sun.jna.platform.win32.Crypt32Util
import uz.anncorp.smeta.core.data.SecretCipher
import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/** Per-user data folder (%APPDATA%\QURAI). Holds the device credential, the encrypted offline cache and the log. */
object AppPaths {
    val root: File = File(System.getenv("APPDATA") ?: System.getProperty("user.home"), "QURAI").also { it.mkdirs() }
    val token = File(root, "device.bin")
    val cache = File(root, "cache")
    val logs = File(root, "logs").also { it.mkdirs() }
}

/**
 * Windows DPAPI (current user): the secret is readable only by this Windows account on this machine, so the stored device credential
 * and the offline cache are useless if the files are copied elsewhere. Same role as the Android Keystore cipher.
 */
class DpapiCipher : SecretCipher {
    override fun encrypt(plain: ByteArray): ByteArray = Crypt32Util.cryptProtectData(plain)
    override fun decrypt(data: ByteArray): ByteArray = Crypt32Util.cryptUnprotectData(data)
}

/** Plain-text log with no secrets: only events, HTTP status codes and sizes. Rotates at ~1 MB. */
object Log {
    private val file = File(AppPaths.logs, "qurai.log")
    private val fmt = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")

    @Synchronized
    fun i(msg: String) {
        runCatching {
            if (file.length() > 1_000_000) file.renameTo(File(AppPaths.logs, "qurai.old.log"))
            file.appendText("${LocalDateTime.now().format(fmt)} $msg\n")
        }
    }
}

/** Opens a page of the website in the default browser (`API_BASE` + [path], e.g. `/q/a/smeta-studio`). The ONE place for it: Disk and the new shell's «Veb'da ochish» use it. */
fun openWeb(path: String) { runCatching { java.awt.Desktop.getDesktop().browse(java.net.URI(BuildInfo.API_BASE.trimEnd('/') + path)) } }


/**
 * «Veb'da ochish» with sign-in (ADR W1): asks the server for a one-time 30 s ticket for the page (`/api/mobil/web-bilet`, device-bound, the same endpoint
 * Android uses) and opens it in the default browser, so the user lands signed in. No secret is stored: the ticket URL is used once and never logged.
 * Demo / offline / refused -> the plain page ([openWeb]); the site then asks for its own sign-in. The ticket link must point at our own server.
 */
suspend fun openWebSigned(sv: Services, kalit: String) {
    // Inside the shell the page opens IN the window ([IchkiVeb]); the browser is only the fallback outside it.
    val ichki = IchkiVebNav.och
    val yol = VebMantiq.kalitYoli(kalit)
    if (ichki != null && yol != null) { ichki(yol, null); return }
    val url = if (sv.demo) null else runCatching {
        val r = sv.api.webTicket(uz.anncorp.smeta.core.qobiq.QobiqIlova.biletYol(kalit))
        (r.body as? kotlinx.serialization.json.JsonObject)?.get("url")?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.takeIf { p -> p.isString }?.content }
    }.getOrNull()?.takeIf { sameServer(it) }
    if (url == null) { Log.i("web ticket unavailable -> plain page"); openWeb(uz.anncorp.smeta.core.qobiq.QobiqIlova.vebYol(kalit)); return }
    runCatching { java.awt.Desktop.getDesktop().browse(java.net.URI(url)) }
}

/**
 * Same as [openWebSigned] for a page given by its path pair (not a registry key), e.g. a chat: ticket path `/admin/suhbatlar?s=<id>`, plain page
 * `/q/bosh?s=<id>`. The ticket / same-server / fallback rule is the shared `SuhbatYol.imzoliUrl` (Android uses the same function).
 */
suspend fun openWebSigned(sv: Services, biletYol: String, vebYol: String, tashqi: Boolean = false) {
    // [tashqi] = the user asked for the browser («Saytda ochish» on an in-app page); otherwise the page opens inside the shell.
    val ichki = IchkiVebNav.och
    if (!tashqi && ichki != null && uz.anncorp.smeta.core.qobiq.QobiqNav.biletYolYaroqli(biletYol)) { ichki(biletYol, null); return }
    if (sv.demo) { openWeb(vebYol); return }
    val url = runCatching { uz.anncorp.smeta.core.suhbat.SuhbatYol.imzoliUrl(sv.api, biletYol, vebYol, BuildInfo.API_BASE) }.getOrNull()
    if (url == null) { openWeb(vebYol); return }
    runCatching { java.awt.Desktop.getDesktop().browse(java.net.URI(url)) }
}

private fun sameServer(url: String): Boolean = uz.anncorp.smeta.core.suhbat.SuhbatYol.bizningServer(url, BuildInfo.API_BASE)
