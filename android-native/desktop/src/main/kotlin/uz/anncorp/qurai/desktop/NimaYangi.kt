package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import okhttp3.HttpUrl.Companion.toHttpUrl
import uz.anncorp.qurai.ui.nazorat.NimaYangiOyna
import uz.anncorp.smeta.core.nazorat.YangilikXotira
import uz.anncorp.smeta.core.nazorat.yangiliklarMatni
import java.io.File

/** Two lines in the app folder: the version checked for and the newest entry shown. */
internal class FaylXotira(private val f: File) : YangilikXotira {
    private fun qatorlar(): List<String> = runCatching { f.readLines() }.getOrDefault(emptyList())
    private fun yoz(v: String?, k: Long?) { runCatching { f.parentFile?.mkdirs(); f.writeText("${v.orEmpty()}\n${k ?: ""}") } }
    override var versiya: String?
        get() = qatorlar().getOrNull(0)?.takeIf { it.isNotBlank() }
        set(v) = yoz(v, korilgan)
    override var korilgan: Long?
        get() = qatorlar().getOrNull(1)?.toLongOrNull()
        set(v) = yoz(versiya, v)
}

@Composable
internal fun NimaYangi() {
    val xotira = remember { FaylXotira(File(AppPaths.root, "yangiliklar.txt")) }
    NimaYangiOyna(nazoratTil(), BuildInfo.VERSION, xotira) { yangiliklarMatni((System.getenv("QURAI_API_BASE") ?: BuildInfo.API_BASE).toHttpUrl()) }
}
