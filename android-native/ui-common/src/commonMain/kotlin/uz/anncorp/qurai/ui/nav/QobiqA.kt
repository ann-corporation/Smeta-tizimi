package uz.anncorp.qurai.ui.nav

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.icons.QobiqIkon
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QVariantA
import uz.anncorp.qurai.ui.theme.aMatn

/*
 * Qobiqning Variant A bo'laklari — Windows VA Android chizadigan AYNI composable'lar (ilgari faqat `desktop/QobiqBolimlar.kt` / `QobiqOyna.kt` da edi):
 * tugma, chip, bo'sh holat, tepa qator, «Bugun» oynasi (Holat, Sizdan kutilmoqda, Oxirgi ochilganlar, Tez amallar) va «Sizdan kutilmoqda» sahifasi.
 * ui-common :shared ga bog'liq emas: tarkib (qaysi qator, qaysi tartib — shared `QobiqBoshTarkib`) chaqiruvchidan tayyor qiymat bo'lib keladi,
 * matnlar [t] (saytning i18n nusxasi) orqali tarjima qilinadi. Bu yerda raqam hisoblanmaydi.
 */

/** Accent button of the shell (`rounded-[10px] bg-accent ... text-on-accent`). */
@Composable
fun ATugma(matn: String, onClick: () -> Unit, modifier: Modifier = Modifier, asosiy: Boolean = true) {
    val c = Q.colors
    Box(
        modifier.clip(RoundedCornerShape(QVariantA.R10.dp)).background(if (asosiy) c.accent else Color.Transparent)
            .border(BorderStroke(1.dp, if (asosiy) c.accent else c.border), RoundedCornerShape(QVariantA.R10.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) { Text(matn, style = aMatn(QVariantA.F15, if (asosiy) FontWeight.SemiBold else FontWeight.Medium), color = if (asosiy) c.onAccent else c.text, maxLines = 1) }
}

/** Chip of the shell (`h-9 rounded-full`): chosen = accent, otherwise bordered surface. */
@Composable
fun AChip(matn: String, tanlangan: Boolean, onClick: () -> Unit) {
    val c = Q.colors
    Box(
        Modifier.height(36.dp).clip(CircleShape).background(if (tanlangan) c.accent else c.surface).border(BorderStroke(1.dp, if (tanlangan) c.accent else c.border), CircleShape).clickable(role = Role.Tab, onClick = onClick).padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center,
    ) { Text(matn, style = aMatn(QVariantA.F13, FontWeight.Medium), color = if (tanlangan) c.onAccent else c.text, maxLines = 1) }
}

/** Empty-state card of the site (`BoshHolat`): soft round icon, title, one line of text, optional action. */
@Composable
fun BoshHolat(ikon: ImageVector, sarlavha: String, matn: String? = null, modifier: Modifier = Modifier, amal: (@Composable () -> Unit)? = null) {
    val c = Q.colors
    Column(
        modifier.fillMaxWidth().background(c.surface, RoundedCornerShape(16.dp)).border(BorderStroke(1.dp, c.border), RoundedCornerShape(16.dp)).padding(horizontal = 16.dp, vertical = 28.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(56.dp).background(c.accentSoft, CircleShape), contentAlignment = Alignment.Center) { Icon(ikon, null, Modifier.size(26.dp), tint = c.accentText) }
        Text(sarlavha, style = aMatn(QVariantA.F15, FontWeight.SemiBold), color = c.text, textAlign = TextAlign.Center)
        if (matn != null) Text(matn, Modifier.widthIn(max = 320.dp), style = aMatn(QVariantA.F13), color = c.textDim, textAlign = TextAlign.Center)
        amal?.invoke()
    }
}

@Composable
fun SonPill(son: Int) {
    val c = Q.colors
    Box(Modifier.heightIn(min = 22.dp).widthIn(min = 22.dp).background(c.accent, CircleShape).padding(horizontal = 7.dp), contentAlignment = Alignment.Center) {
        Text(if (son > 99) "99+" else son.toString(), style = aMatn(QVariantA.F12, FontWeight.Bold), color = c.onAccent, maxLines = 1)
    }
}

/** Pinned row on top of a list column (site `QatorTugma`): 44 dp accent-soft icon tile, 15 sp medium name, optional count. */
@Composable
fun QatorTugma(ikon: ImageVector, nom: String, son: Int? = null, faol: Boolean = false, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Q.colors
    Row(
        modifier.fillMaxWidth().heightIn(min = 64.dp).clip(RoundedCornerShape(QVariantA.R12.dp)).background(if (faol) c.accentSoft else Color.Transparent).clickable(role = Role.Button, onClick = onClick).padding(8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).background(c.accentSoft, RoundedCornerShape(QVariantA.R12.dp)), contentAlignment = Alignment.Center) { Icon(ikon, null, Modifier.size(20.dp), tint = c.accentText) }
        Text(nom, Modifier.weight(1f), style = aMatn(QVariantA.F15, FontWeight.Medium), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (son != null && son > 0) SonPill(son)
    }
}

@Composable
private fun Bolak(nom: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(nom.uppercase(), style = aMatn(QVariantA.F13, FontWeight.SemiBold), color = Q.colors.textDim)
        content()
    }
}

/** Holat card (from shared `QobiqBoshTarkib.holat`): [qiymat] null = not known yet — a dash, never 0. [izoh] already translated. */
data class QHolatKarta(val kod: String, val nom: String, val belgi: String, val rang: String, val qiymat: Int?, val izoh: String? = null, val bosiladi: Boolean = false)

/** A recently opened object or tool (shared `QobiqBoshTarkib.Oxirgi`). */
data class QOxirgi(val tur: String, val kalit: String, val nom: String, val obyekt: Boolean)

/** A «Tez amallar» button: [asosiy] = accent (the two quick pages), otherwise outlined («+» items). */
data class QTezAmal(val kalit: String, val nom: String, val asosiy: Boolean)

@Composable
private fun HolatKartaUi(h: QHolatKarta, modifier: Modifier, onClick: (() -> Unit)?) {
    val c = Q.colors
    val (fon, old) = asbobRang(h.rang)
    Row(
        modifier.clip(RoundedCornerShape(QVariantA.R12.dp)).background(c.surface).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QVariantA.R12.dp)).let { if (onClick != null) it.clickable(onClick = onClick) else it }.padding(12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(40.dp).background(fon, RoundedCornerShape(QVariantA.R12.dp)), contentAlignment = Alignment.Center) { Icon(QobiqIkon.nom(h.belgi), null, Modifier.size(20.dp), tint = old) }
        Column(Modifier.weight(1f)) {
            Text(h.qiymat?.toString() ?: "—", style = aMatn(QVariantA.F24, FontWeight.Bold), color = c.text, maxLines = 1)
            Text(h.nom, style = aMatn(QVariantA.F13, FontWeight.Medium), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (h.izoh != null) Text(h.izoh, style = aMatn(QVariantA.F12), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

private fun turIkoni(tur: String): ImageVector = when (tur) { "imzo" -> QIcons.PenLine; "tasdiq" -> QobiqIkon.CircleCheck; "javob" -> QobiqIkon.nom("MessageSquare"); "yuklash" -> QIcons.Upload; else -> QIcons.Inbox }

/** One «Sizdan kutilmoqda» card as on the site: tinted type icon, title, type · from · due, «Kechikkan» pill, the action. It decides nothing: opening goes to the existing flow page. */
@Composable
fun QKutilmoqdaKartaA(k: QKutilmoqdaKarta, kechikkanMatn: String, onOch: () -> Unit) {
    val c = Q.colors
    val (fon, old) = asbobRang(if (k.kechikkan) "warn" else "accent")
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(QVariantA.R12.dp)).background(c.surface).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QVariantA.R12.dp)).clickable(role = Role.Button, onClick = onOch).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).background(fon, RoundedCornerShape(QVariantA.R12.dp)), contentAlignment = Alignment.Center) { Icon(turIkoni(k.turKod), null, Modifier.size(20.dp), tint = old) }
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (k.oqilmagan) Box(Modifier.size(8.dp).background(c.accent, CircleShape))
                Text(k.sarlavha, style = aMatn(QVariantA.F15, FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text(listOfNotNull(k.tur, k.kimdan, k.muddat).joinToString(" · "), style = aMatn(QVariantA.F13), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (k.kechikkan) Box(Modifier.background(c.warnSoft, CircleShape).padding(horizontal = 8.dp, vertical = 2.dp)) { Text(kechikkanMatn, style = aMatn(QVariantA.F12, FontWeight.SemiBold), color = c.warn) }
        Box(Modifier.background(c.accent, RoundedCornerShape(QVariantA.R10.dp)).padding(horizontal = 12.dp, vertical = 6.dp)) { Text(k.amal, style = aMatn(QVariantA.F13, FontWeight.SemiBold), color = c.onAccent) }
    }
}

@Composable
private fun KutilmoqdaHolat(holat: QSuhbatHolat, bosh: Boolean, t: (String) -> String, onYangila: () -> Unit, kartalar: @Composable () -> Unit) {
    when {
        (holat == QSuhbatHolat.Xato || holat == QSuhbatHolat.Oflayn) && bosh -> BoshHolat(QIcons.Inbox, t("Ro‘yxatni yuklab bo‘lmadi"), amal = { ATugma(t("Qayta urinish"), onYangila, asosiy = false) })
        holat == QSuhbatHolat.Tayyor && bosh -> BoshHolat(QobiqIkon.CircleCheck, t("Hammasi tayyor"), t("Hozircha sizdan hech narsa kutilmayapti"))
        else -> kartalar()
    }
}

/**
 * «Bugun» — Bosh'ning o'ng oynasi (Windows) va telefonda Bosh → «Bugun» sahifasi (Android): Holat, Sizdan kutilmoqda, Oxirgi ochilganlar, Tez amallar
 * (shared `QobiqBoshTarkib.BUGUN_BOLAKLARI` tartibida — chaqiruvchi [holat] va qolganlarini o'sha modeldan beradi). [qoshimcha] — ilovaning o'z bloki.
 */
@Composable
fun QBugunOyna(
    t: (String) -> String, holat: List<QHolatKarta>, kutilmoqda: List<QKutilmoqdaKarta>, kutHolat: QSuhbatHolat, oxirgi: List<QOxirgi>, tezAmallar: List<QTezAmal>,
    onHolat: (QHolatKarta) -> Unit, onKarta: (QKutilmoqdaKarta) -> Unit, onKutYangila: () -> Unit, onOxirgi: (QOxirgi) -> Unit, onTezAmal: (QTezAmal) -> Unit,
    modifier: Modifier = Modifier, sarlavha: Boolean = true, maxEn: Int = 760, kutilmoqdaKorinadi: Int = 4, oxirgiKorinadi: Int = 5, qoshimcha: (@Composable () -> Unit)? = null,
    /** Ilovaning o'z bloki sarlavha ostida, «Holat»dan oldin (Android «Obyektda» tez amallari). null — hech narsa (Windows o'zgarmaydi). */
    ustBlok: (@Composable () -> Unit)? = null,
) {
    val c = Q.colors
    val tayyor = kutHolat == QSuhbatHolat.Tayyor
    Box(modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = maxEn.dp).fillMaxWidth().padding(if (Q.layout.wide) 24.dp else 16.dp)) {
            if (sarlavha) Text(t("Bugun"), Modifier.padding(bottom = 16.dp), style = aMatn(QVariantA.F24, FontWeight.Bold), color = c.text)
            ustBlok?.invoke()
            Bolak(t("Holat")) {
                val karta: @Composable (QHolatKarta, Modifier) -> Unit = { h, m -> HolatKartaUi(h, m, if (h.bosiladi) ({ onHolat(h) }) else null) }
                // Three in a row on a wide pane, one under another on a phone (single column).
                if (Q.layout.wide) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) { holat.forEach { karta(it, Modifier.weight(1f)) } }
                else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { holat.forEach { karta(it, Modifier.fillMaxWidth()) } }
            }
            Bolak(t("Sizdan kutilmoqda") + if (tayyor) " · ${kutilmoqda.size}" else "") {
                KutilmoqdaHolat(kutHolat, kutilmoqda.isEmpty(), t, onKutYangila) {
                    kutilmoqda.take(kutilmoqdaKorinadi).forEach { k -> QKutilmoqdaKartaA(k, t("Kechikkan")) { onKarta(k) } }
                }
            }
            Bolak(t("Oxirgi ochilganlar")) {
                if (oxirgi.isEmpty()) BoshHolat(QIcons.Inbox, t("Bu yerda oxirgi ochganlaringiz turadi"), t("Obyekt yoki asbobni oching — u shu yerda paydo bo‘ladi."))
                else FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    oxirgi.take(oxirgiKorinadi).forEach { x ->
                        Row(Modifier.clip(CircleShape).background(c.surface).border(BorderStroke(1.dp, c.border), CircleShape).clickable { onOxirgi(x) }.padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(if (x.obyekt) QIcons.HardHat else QobiqIkon.Clock, null, Modifier.size(16.dp), tint = c.text)
                            Text(x.nom, style = aMatn(QVariantA.F13, FontWeight.Medium), color = c.text, maxLines = 1)
                        }
                    }
                }
            }
            Bolak(t("Tez amallar")) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    tezAmallar.forEach { a -> ATugma(a.nom, { onTezAmal(a) }, asosiy = a.asosiy) }
                }
            }
            qoshimcha?.invoke()
        }
    }
}

/** «Sizdan kutilmoqda» (site `KutilmoqdaOyna`): type chips with counts and the cards. Windows right pane and the phone page draw the same. */
@Composable
fun QKutilmoqdaOyna(t: (String) -> String, kutilmoqda: List<QKutilmoqdaKarta>, kutHolat: QSuhbatHolat, onKarta: (QKutilmoqdaKarta) -> Unit, onYangila: () -> Unit, modifier: Modifier = Modifier, sarlavha: Boolean = true) {
    val c = Q.colors
    var tur by remember { mutableStateOf("") }
    val sanoq = remember(kutilmoqda) { kutilmoqda.groupBy { it.turKod }.map { (k, v) -> Triple(k, v.first().tur, v.size) } }
    Box(modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 760.dp).fillMaxWidth().padding(if (Q.layout.wide) 24.dp else 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (sarlavha) Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(t("Sizdan kutilmoqda"), style = aMatn(QVariantA.F20, FontWeight.Bold), color = c.text)
                if (kutHolat == QSuhbatHolat.Tayyor) Text(kutilmoqda.size.toString(), style = aMatn(QVariantA.F15), color = c.textDim)
            }
            KutilmoqdaHolat(kutHolat, kutilmoqda.isEmpty(), t, onYangila) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        AChip(t("Hammasi") + " · " + kutilmoqda.size, tur == "") { tur = "" }
                        sanoq.forEach { (k, nom, n) -> AChip("$nom · $n", tur == k) { tur = k } }
                    }
                    kutilmoqda.filter { tur == "" || it.turKod == tur }.forEach { k -> QKutilmoqdaKartaA(k, t("Kechikkan")) { onKarta(k) } }
                }
            }
        }
    }
}
