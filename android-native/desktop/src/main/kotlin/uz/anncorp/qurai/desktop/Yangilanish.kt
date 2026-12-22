package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q

/**
 * Update check: the site's public `/desktop-release.json` (the same file the download page reads; no new server call) is read once per start.
 * A newer version shows one line with «Yuklab olish», which opens the release file in the browser (`/windows/<v>/<sha>/<file>`, the site's own link
 * rule in `desktop-release.ts`). Nothing is downloaded or installed silently. Offline or a malformed file = no line.
 */
object Yangilanish {
    data class Reliz(val versiya: String, val yol: String)

    private val VERSIYA = Regex("^\\d{1,4}\\.\\d{1,4}\\.\\d{1,6}$")
    private val SHA = Regex("^[a-fA-F0-9]{64}$")
    private val FAYL = Regex("^[\\w -]+[\\w .-]*\\.(?:exe|msi)$", RegexOption.IGNORE_CASE)

    /** Same checks as the site's `parseDesktopRelease` for what the app uses (version, x64, sha256, file name). */
    fun oqi(matn: String?): Reliz? = runCatching {
        val o = Json.parseToJsonElement(matn ?: return null) as? JsonObject ?: return null
        fun s(k: String) = (o[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
        val v = s("versiya") ?: s("version") ?: return null
        val sha = s("sha256") ?: return null
        val fayl = s("file") ?: return null
        if (!VERSIYA.matches(v) || s("arch") != "x64" || !SHA.matches(sha) || !FAYL.matches(fayl) || fayl != fayl.trim()) return null
        Reliz(v, "/windows/$v/${sha.lowercase()}/" + java.net.URLEncoder.encode(fayl, Charsets.UTF_8).replace("+", "%20"))
    }.getOrNull()

    /** true when [server] is a higher x.y.z than [joriy]. */
    fun yangiroq(server: String, joriy: String): Boolean {
        val a = server.split('.').map { it.toIntOrNull() ?: return false }
        val b = joriy.split('.').map { it.toIntOrNull() ?: return false }
        for (i in 0 until maxOf(a.size, b.size)) {
            val x = a.getOrElse(i) { 0 }; val y = b.getOrElse(i) { 0 }
            if (x != y) return x > y
        }
        return false
    }

    suspend fun tekshir(): Reliz? = withContext(Dispatchers.IO) {
        runCatching {
            val c = java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofSeconds(10)).build()
            val req = java.net.http.HttpRequest.newBuilder(java.net.URI(BuildInfo.API_BASE.trimEnd('/') + "/desktop-release.json")).timeout(java.time.Duration.ofSeconds(15)).GET().build()
            val r = c.send(req, java.net.http.HttpResponse.BodyHandlers.ofString())
            if (r.statusCode() != 200) null else oqi(r.body())?.takeIf { yangiroq(it.versiya, BuildInfo.VERSION) }
        }.getOrNull()
    }
}

/** One line above the content when a newer Windows version is published; «Yopish» hides it until the next start. Not shown in the demo. */
@Composable
fun YangilanishQatori(demo: Boolean) {
    var reliz by remember { mutableStateOf<Yangilanish.Reliz?>(null) }
    var yopiq by remember { mutableStateOf(false) }
    LaunchedEffect(demo) { if (!demo) reliz = Yangilanish.tekshir()?.also { Log.i("update available ${it.versiya}") } }
    val r = reliz ?: return
    if (yopiq) return
    val c = Q.colors
    Row(Modifier.fillMaxWidth().background(c.accentSoft).padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(st("Yangi versiya: {v}", "v" to r.versiya) + " (" + BuildInfo.VERSION + ")", Modifier.weight(1f), style = aMatn(QobiqMavzu.F13), color = c.accentText, maxLines = 1)
        QButton(st("Yuklab olish"), { openWeb(r.yol) }, kind = QButtonKind.Secondary, icon = QIcons.Download)
        QButton(st("Yopish"), { yopiq = true }, kind = QButtonKind.Ghost)
    }
}
