package uz.anncorp.smeta.feature.hub

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QAsbob
import uz.anncorp.qurai.ui.nav.QAsboblar
import uz.anncorp.qurai.ui.nav.QAsbobGuruhi
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ModuleCatalog
import uz.anncorp.smeta.core.data.ModuleDef
import uz.anncorp.smeta.core.data.NativeTarget
import uz.anncorp.smeta.core.data.grantedModules
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqReestr
import uz.anncorp.smeta.core.ui.CenterMessage

/**
 * Asboblar grid of the new shell, in the site's groups and order (registry), but ONLY what this user's role may open: [visible] is the same
 * `ModuleCatalog.visible` list the hub uses (permissions, company module switches, workspace grants). A tool with no screen in this app, or that the role
 * lacks, is not drawn at all (no greyed-out tiles). The server re-checks every action anyway.
 */
internal fun qobiqGuruhlar(visible: List<ModuleDef>, title: (ModuleDef) -> String, r: QobiqReestr = QobiqIlova.reestr): List<QAsbobGuruhi> =
    r.asboblar.mapNotNull { g ->
        val tools = g.sahifalar.mapNotNull { kalit ->
            val m = qobiqModul(kalit, visible) ?: return@mapNotNull null
            QAsbob(kalit, title(m), QobiqIlova.ilovaId(kalit), native = true)
        }
        if (tools.isEmpty()) null else QAsbobGuruhi(g.guruh, tools)
    }

/** The visible Android module behind a site page key (null: no module here, or the role cannot see it, or it has no native screen). */
internal fun qobiqModul(kalit: String, visible: List<ModuleDef>): ModuleDef? {
    val code = QobiqIlova.ANDROID_MODUL[kalit] ?: return null
    return visible.firstOrNull { it.code == code && it.target != null }
}

@Composable
fun QobiqAsboblarTab(onNative: (NativeTarget) -> Unit, vm: HubViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val granted = remember(ui.workspace) { ui.workspace?.grantedModules().orEmpty() }
    val visible = remember(ui.permissions, ui.offModules, granted) { ModuleCatalog.visible(ui.permissions, ui.offModules, granted) }
    val groups = remember(visible) {
        qobiqGuruhlar(visible, { ctx.getString(it.title) }).map { g -> g.copy(nom = guruhSatri(g.nom)?.let { ctx.getString(it) } ?: g.nom) }
    }
    Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) {
        if (groups.isEmpty()) CenterMessage(QIcons.Box, stringResource(R.string.qobiq_asbob_yoq))
        else QAsboblar(groups, { a -> qobiqModul(a.kalit, visible)?.target?.let(onNative) })
    }
}
