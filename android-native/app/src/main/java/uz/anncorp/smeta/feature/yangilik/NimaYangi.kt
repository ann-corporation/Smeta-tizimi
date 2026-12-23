package uz.anncorp.smeta.feature.yangilik

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import uz.anncorp.qurai.ui.nazorat.NimaYangiOyna
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.YangilikXotira
import uz.anncorp.smeta.core.nazorat.yangiliklarMatni

private class PrefsXotira(c: Context) : YangilikXotira {
    private val p = c.getSharedPreferences("yangiliklar", Context.MODE_PRIVATE)
    override var versiya: String?
        get() = p.getString("versiya", null)
        set(v) { p.edit().putString("versiya", v).apply() }
    override var korilgan: Long?
        get() = p.getLong("korilgan", -1).takeIf { it >= 0 }
        set(v) { p.edit().putLong("korilgan", v ?: -1).apply() }
}

/** Android mount of the shared sheet; never in the demo (the demo does not touch the network). */
@Composable
fun NimaYangi() {
    val c = LocalContext.current
    if (uz.anncorp.smeta.core.demo.Demo.enabled(c)) return
    val til = LocalConfiguration.current.locales[0].language
    val xotira = remember { PrefsXotira(c.applicationContext) }
    NimaYangiOyna(Lang.entries.firstOrNull { it.code == til } ?: Lang.Uz, BuildConfig.VERSION_NAME, xotira) { yangiliklarMatni(BuildConfig.API_BASE_URL.toHttpUrl()) }
}
