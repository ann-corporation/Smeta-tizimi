package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSectionLabel
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NAmal
import uz.anncorp.smeta.core.nazorat.NBolim
import uz.anncorp.smeta.core.nazorat.NJavob
import uz.anncorp.smeta.core.nazorat.NKorinish
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.nazorat.NQator
import uz.anncorp.smeta.core.nazorat.NTon
import uz.anncorp.smeta.core.nazorat.NazoratManba
import uz.anncorp.smeta.core.nazorat.NazoratTuri

/*
 * «Nazorat» for both apps: a plain list of questions -> one tap -> the answer (conclusion, one action, then the numbers).
 * No scrolling container here: the host page scrolls. [openWeb] opens a site path with the signed one-time link.
 */

/** The list of views. Selecting one is the host's state, so the system Back button returns here. */
@Composable
@Suppress("UNUSED_PARAMETER") // [openWeb]: every view is native now; hosts still pass it.
fun NazoratRoyxati(lang: Lang, role: String?, onTanla: (NazoratTuri) -> Unit, openWeb: ((String) -> Unit)? = null) {
    val t = remember(lang) { NMatn(lang) }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        NazoratTuri.korinadigan(role).forEach { v -> QListRow(t(v.nom), onClick = { onTanla(v) }) }
    }
}

@Composable
fun NazoratKorinishEkrani(turi: NazoratTuri, kompaniyaId: Long, manba: NazoratManba, lang: Lang, openWeb: ((String) -> Unit)? = null, tick: Int = 0) {
    val t = remember(lang) { NMatn(lang) }
    var nonce by remember(turi, kompaniyaId) { mutableStateOf(0) }
    var javob by remember(turi, kompaniyaId) { mutableStateOf<NJavob?>(null) }
    LaunchedEffect(turi, kompaniyaId, lang, nonce, tick) { javob = null; javob = manba.ol(turi, kompaniyaId) }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(t(turi.nom), style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
        when (val j = javob) {
            null -> QLoading()
            is NJavob.Xato -> {
                QNote(j.matn, tone = if (j.yoqilmagan) QTone.Info else QTone.Warn)
                if (!j.yoqilmagan) QButton(t("Qayta urinish"), { nonce++ }, kind = QButtonKind.Secondary)
            }
            is NJavob.Ok -> Korinish(t, j.v, openWeb)
        }
    }
}

/** «Kunlik hisobot» of one object: the newest report, then the earlier ones. View only. */
@Composable
fun KunlikHisobotEkrani(api: uz.anncorp.smeta.core.data.BffApi, kompaniyaId: Long, obyektId: Long, lang: Lang, openWeb: ((String) -> Unit)? = null, tick: Int = 0) {
    val t = remember(lang) { NMatn(lang) }
    var nonce by remember(obyektId) { mutableStateOf(0) }
    var javob by remember(obyektId) { mutableStateOf<NJavob?>(null) }
    LaunchedEffect(kompaniyaId, obyektId, lang, nonce, tick) {
        javob = null
        javob = uz.anncorp.smeta.core.nazorat.kunlikHisobot(api, t, kompaniyaId, obyektId, java.time.LocalDate.now(java.time.ZoneId.of("Asia/Tashkent")).toString())
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        when (val j = javob) {
            null -> QLoading()
            is NJavob.Xato -> {
                QNote(j.matn, tone = if (j.yoqilmagan) QTone.Info else QTone.Warn)
                if (!j.yoqilmagan) QButton(t("Qayta urinish"), { nonce++ }, kind = QButtonKind.Secondary)
            }
            is NJavob.Ok -> Korinish(t, j.v, openWeb)
        }
    }
}

/**
 * F-2 price warning of one act (site: F2NarxSignali). Hidden until the server has something to say; it never blocks the act.
 * [kalit]: pass the loaded act data, so the signal is read again after every save. Unsaved edits are not in it.
 */
@Composable
fun F2NarxSignaliPanel(api: uz.anncorp.smeta.core.data.BffApi, kompaniyaId: Long, aktId: Long, lang: Lang, kalit: Any?) {
    val t = remember(lang) { NMatn(lang) }
    var s by remember(kompaniyaId, aktId) { mutableStateOf<uz.anncorp.smeta.core.nazorat.F2NarxSignal?>(null) }
    var ochiq by remember(aktId) { mutableStateOf(false) }
    LaunchedEffect(kompaniyaId, aktId, lang, kalit) { s = uz.anncorp.smeta.core.nazorat.f2NarxSignali(api, t, kompaniyaId, aktId) }
    val v = s ?: return
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        QNote(v.matn, tone = if (v.zararBor) QTone.Warn else QTone.Info)
        if (v.qatorlar.isNotEmpty()) QButton(t(if (ochiq) "Yopish" else "Batafsil"), { ochiq = !ochiq }, kind = QButtonKind.Ghost)
        if (ochiq) { v.qatorlar.take(KOP).forEach { Qator(it, null) }; if (v.qatorlar.size > KOP) QHint(t("Yana {n} ta", "n" to (v.qatorlar.size - KOP))); QHint(v.izoh) }
    }
}

@Composable
private fun Amal(a: NAmal, openWeb: ((String) -> Unit)?, asosiy: Boolean) {
    if (openWeb != null) QButton(a.matn, { openWeb(a.yol) }, kind = if (asosiy) QButtonKind.Primary else QButtonKind.Secondary)
}

@Composable
internal fun Korinish(t: NMatn, k: NKorinish, openWeb: ((String) -> Unit)?, xulosadanKeyin: @Composable () -> Unit = {}) {
    QPanel(Modifier.fillMaxWidth()) {
        Text(k.bosh, style = Q.type.titleLarge, color = Q.colors.text, fontWeight = FontWeight.Bold)
        k.ikkinchi?.let { Text(it, style = Q.type.bodyMedium, color = Q.colors.text) }
        k.birinchiMatn?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.textDim) }
        k.birinchi?.let { Amal(it, openWeb, asosiy = true) }
        k.izohlar.forEach { QHint(it) }
    }
    xulosadanKeyin()
    k.bolimlar.forEach { b -> Bolim(t, b, openWeb) }
}

private const val KOP = 8

@Composable
private fun Bolim(t: NMatn, b: NBolim, openWeb: ((String) -> Unit)?) {
    var hammasi by remember(b.nom) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        QSectionLabel(b.nom)
        b.savol?.let { QHint(it) }
        b.qiymat?.let { Text(it, style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold) }
        b.qiymatSub?.let { QHint(it) }
        b.izohlar.forEach { QNote(it, tone = QTone.Warn) }
        (if (hammasi) b.qatorlar.take(200) else b.qatorlar.take(KOP)).forEach { q -> Qator(q, openWeb) }
        if (!hammasi && b.qatorlar.size > KOP) QButton(t("Yana {n} ta", "n" to (b.qatorlar.size - KOP)), { hammasi = true }, kind = QButtonKind.Ghost)
        b.amal?.let { Amal(it, openWeb, asosiy = false) }
    }
}

@Composable
private fun Qator(q: NQator, openWeb: ((String) -> Unit)?) {
    val rang = when (q.ton) { NTon.XAVF -> Q.colors.danger; NTon.OGOH -> Q.colors.warn; NTon.OK -> Q.colors.ok; NTon.ODDIY -> Q.colors.text }
    QListRow(
        q.nom, sub = q.sub,
        trailing = q.qiymat?.let { v -> { Text(v, style = Q.type.bodySmall, color = rang, fontWeight = FontWeight.SemiBold) } },
        onClick = q.yol?.let { y -> openWeb?.let { o -> { o(y) } } },
    )
}
