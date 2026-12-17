package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.FeedLoad
import uz.anncorp.smeta.core.data.FeedLoader
import uz.anncorp.smeta.core.data.FeedRow
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.fetchPermissions
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqKompaniya
import uz.anncorp.smeta.core.qobiq.QobiqSozlamaBolim

/**
 * Variant A «Kompaniya» (rail, `kim = ruxsatli`): the sections of the site's `/q/kompaniya` from the registry (`sozlama`, qatlam kompaniya), no list of our own.
 * Rekvizit and A'zolar are native, read from the existing company endpoints (nothing computed here, no new endpoint); the other sections open the site's section
 * page signed in (the app's one web path, [openWebSigned]), so none of them is silently missing. Writes stay on the site until the Windows offline queue covers them.
 */
@Composable
fun KompaniyaBolim(sv: Services, place: Workplace?, tick: Int) {
    val lang = I18n.lang
    val scope = rememberCoroutineScope()
    var perms by remember(place?.companyId) { mutableStateOf<Set<String>?>(null) }
    LaunchedEffect(place?.companyId, sv.demo) {
        val id = place?.companyId ?: return@LaunchedEffect
        perms = if (sv.demo) null else runCatching { fetchPermissions(sv.api, id) }.getOrNull()
    }
    val bolimlar = remember(place, perms) { QobiqKompaniya.bolimlar(place, perms) }
    var tanlangan by remember(place?.companyId) { mutableStateOf<String?>(null) }
    val faol = bolimlar.firstOrNull { it.kod == tanlangan } ?: bolimlar.firstOrNull()
    if (place == null) { QLoading(); return }
    if (faol == null) { QHint(SiteI18n.t("Kompaniya sozlamalariga ruxsat yo'q", lang)); return }
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        Column(Modifier.width(260.dp).fillMaxHeight().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(place.nom.ifBlank { SiteI18n.t("Kompaniya", lang) }, style = Q.type.titleMedium, color = Q.colors.text, maxLines = 2)
            bolimlar.forEach { b ->
                QButton(SiteI18n.t(b.nom, lang), { tanlangan = b.kod }, Modifier.fillMaxWidth(), kind = if (b.kod == faol.kod) QButtonKind.Primary else QButtonKind.Ghost)
            }
        }
        Box(Modifier.weight(1f).fillMaxHeight()) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(SiteI18n.t(faol.nom, lang), style = Q.type.titleLarge, color = Q.colors.text)
                faol.izoh?.let { QHint(SiteI18n.t(it, lang)) }
                when (QobiqKompaniya.yol(faol.kod)) {
                    QobiqKompaniya.Yol.NATIV -> KompaniyaNativ(sv, place, faol, tick)
                    QobiqKompaniya.Yol.VEB -> KompaniyaVeb(faol) { scope.launch { openWebSigned(sv, QobiqKompaniya.BILET_YOL, QobiqKompaniya.vebYol(faol.kod)) } }
                }
            }
        }
    }
}

@Composable
private fun KompaniyaVeb(b: QobiqSozlamaBolim, onOch: () -> Unit) {
    val lang = I18n.lang
    QPanel {
        QHint(SiteI18n.t("Bu bo'lim saytda ochiladi (kirishingiz saqlanadi)", lang))
        QButton(SiteI18n.t("Saytda ochish", lang), onOch, kind = QButtonKind.Primary)
    }
}

@Composable
private fun KompaniyaNativ(sv: Services, place: Workplace, b: QobiqSozlamaBolim, tick: Int) {
    val manba = if (b.kod == "azolar") QobiqKompaniya.AZOLAR else QobiqKompaniya.PROFIL
    var qayta by remember { mutableStateOf(0) }
    var natija by remember(place.companyId, b.kod) { mutableStateOf<FeedLoad?>(null) }
    LaunchedEffect(place.companyId, b.kod, tick, qayta) {
        natija = null
        natija = if (sv.demo) FeedLoad.Rows(emptyList()) else FeedLoader(sv.api).load(place.companyId, manba)
    }
    when (val r = natija) {
        null -> QLoading()
        FeedLoad.Offline -> QNote(Tx.off, tone = QTone.Warn)
        FeedLoad.Forbidden -> QNote(Tx.forbidden, tone = QTone.Danger)
        FeedLoad.Failed -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QNote(I18n.s("qu_kut_xato", "O'qib bo'lmadi"), tone = QTone.Danger)
            QButton(I18n.s("qu_kut_yangila", "Yangilash"), { qayta++ })
        }
        is FeedLoad.Rows -> if (r.rows.isEmpty()) QHint(Tx.nodata) else if (b.kod == "azolar") Azolar(r.rows) else Rekvizit(r.rows)
    }
}

@Composable
private fun Rekvizit(rows: List<FeedRow>) {
    rows.forEach { row ->
        QPanel {
            row.all.forEach { f -> QKv(f.label, f.value) }
        }
    }
}

@Composable
private fun Azolar(rows: List<FeedRow>) {
    Box(Modifier.fillMaxWidth().height(480.dp)) {
        GridTable(
            rows, listOf(
                QCol(T("A'zo"), 220.dp, sort = { it.title.lowercase() }) { it.title },
                QCol(T("Holat"), 140.dp) { it.subtitle ?: Tx.dash },
                QCol(T("Ma'lumot"), 520.dp) { r -> r.facts.joinToString("; ") { "${it.label}: ${it.value}" } },
            ), key = { it.id }, empty = T("A'zolar topilmadi"),
        )
    }
}
