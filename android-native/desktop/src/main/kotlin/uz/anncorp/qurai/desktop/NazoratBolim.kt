package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import uz.anncorp.qurai.ui.components.QListRow
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.nazorat.NazoratKorinishEkrani
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.nazorat.NazoratManba
import uz.anncorp.smeta.core.nazorat.NazoratTuri
import java.time.LocalDate
import java.time.ZoneId

/** Signed pages are `/admin/...`; the public verification page `/t/<token>` needs no session. */
@Composable
internal fun nazoratVeb(c: Ctx): (String) -> Unit {
    val scope = rememberCoroutineScope()
    return { yol -> if (yol.startsWith("/t/")) openWeb(yol) else scope.launch { openWebSigned(c.sv, yol, yol) } }
}

internal fun nazoratTil(): Lang = Lang.entries.firstOrNull { it.code == I18n.lang } ?: Lang.Uz

/** «Hujjat aylanishi» with «Imzolarim» one tap away (available to every role, no object needed). */
@Composable
internal fun ImzolarimBilan(c: Ctx, content: @Composable () -> Unit) {
    var ochiq by remember { mutableStateOf(false) }
    if (ochiq) { NazoratOchilgan(c, NazoratTuri.IMZOLARIM) { ochiq = false }; return }
    Column(Modifier.fillMaxSize()) {
        QListRow(NMatn(nazoratTil())("Imzolarim"), onClick = { ochiq = true })
        content()
    }
}

/** One opened view of «Nazorat» / «Imzolarim» with its own way back. */
@Composable
internal fun NazoratOchilgan(c: Ctx, turi: NazoratTuri, orqaga: () -> Unit) {
    val lang = nazoratTil()
    val t = remember(lang) { NMatn(lang) }
    val manba = remember(lang) { NazoratManba(c.sv.api, t) { LocalDate.now(ZoneId.of("Asia/Tashkent")).toString() } }
    val veb = nazoratVeb(c)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).widthIn(max = 900.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QButton(t("Orqaga"), orqaga, kind = QButtonKind.Ghost)
        NazoratKorinishEkrani(turi, c.place.companyId, manba, lang, veb, tick = c.tick)
    }
}
