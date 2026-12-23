package uz.anncorp.qurai.ui.nav

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QIconButton
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.QSuhbatQator
import uz.anncorp.qurai.ui.screens.QSuhbatQatorUi
import uz.anncorp.qurai.ui.theme.Q

/*
 * Telefon qobig'i — saytning `/q` qobig'i 390 px kenglikdagi ko'rinishi (`frontend/src/qobiq/QobiqShell.tsx`, `bolimlar.tsx`):
 * tepa panel, mazmun, pastki tabbar (22dp belgi, 12sp yozuv, faol = accent matn, nishon = sonli accent dumaloq), Bosh/Suhbat ro'yxati
 * (tepa qatorlar + chiplar + bitta ro'yxat) va ichki sahifa sarlavhasi. Faqat chizadi: ma'lumot va matnlar chaqiruvchidan tayyor keladi.
 */

/** Pastki tabbar katagi: saytdagi `tab-<kod>` tugmasi. */
@Composable
private fun TabKatak(b: QRailItem, faol: Boolean, nishon: Int, modifier: Modifier, onClick: () -> Unit) {
    val c = Q.colors
    val rang = if (faol) c.accentText else c.textDim
    Column(
        modifier.heightIn(min = 56.dp).clickable(role = Role.Tab, onClick = onClick).semantics { selected = faol; contentDescription = b.title }.padding(vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
    ) {
        Box {
            Icon(b.icon, null, Modifier.size(22.dp), tint = rang)
            if (nishon > 0) Box(
                Modifier.align(Alignment.TopEnd).offset(x = 14.dp, y = (-6).dp).widthIn(min = 18.dp).heightIn(min = 18.dp)
                    .border(BorderStroke(2.dp, c.surface), CircleShape).background(c.accent, CircleShape).padding(horizontal = 5.dp),
                contentAlignment = Alignment.Center,
            ) { Text(if (nishon > 99) "99+" else nishon.toString(), fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Bold, color = c.onAccent, maxLines = 1) }
        }
        Text(b.title, fontSize = 12.sp, lineHeight = 14.sp, fontWeight = if (faol) FontWeight.SemiBold else FontWeight.Normal, color = rang, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/**
 * Telefon qobig'i: [topBar] + mazmun + pastki tabbar ([tablar] — reestrdagi `tabbar` bo'limlari). [tabbar] = false — klaviatura ochiq (tabbar yashirin).
 * Ichki sahifa ochilganda ham shu qobiq qoladi: tabbar va tepa panel joyida, mazmun o'rniga sahifa chiziladi.
 */
@Composable
fun QQobiqTelefon(
    tablar: List<QRailItem>, tanlangan: String, onTanla: (String) -> Unit, modifier: Modifier = Modifier,
    nishonlar: Map<String, Int> = emptyMap(), tabbar: Boolean = true, topBar: (@Composable () -> Unit)? = null,
    /** O'rtadagi ko'tarilgan dumaloq tugma (Android: skaner); null — tabbar o'zgarmaydi. */
    markaz: QMarkaz? = null, content: @Composable () -> Unit,
) {
    val c = Q.colors
    val chiziq = c.border
    Column(modifier.fillMaxSize().background(c.bg)) {
        topBar?.let { Box(Modifier.fillMaxWidth().background(c.surface)) { it() }; QDivider() }
        Box(Modifier.weight(1f).fillMaxWidth()) { content() }
        if (tabbar) Row(
            Modifier.fillMaxWidth().background(c.surface).drawBehind { drawLine(chiziq, Offset(0f, 0f), Offset(size.width, 0f), 1f) },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // With a centre button the tabs split around it (3 + button + 2 for five tabs).
            val oldin = if (markaz == null) tablar.size else (tablar.size + 1) / 2
            tablar.forEachIndexed { i, b ->
                if (markaz != null && i == oldin) MarkazTugma(markaz)
                TabKatak(b, b.id == tanlangan, nishonlar[b.id] ?: 0, Modifier.weight(1f)) { onTanla(b.id) }
            }
        }
    }
}

/** O'rta tugma: belgi, o'qiladigan nom va amal. */
data class QMarkaz(val belgi: ImageVector, val nom: String, val onClick: () -> Unit)

@Composable
private fun MarkazTugma(m: QMarkaz) {
    val c = Q.colors
    Box(Modifier.padding(horizontal = 4.dp).offset(y = (-12).dp).size(60.dp), contentAlignment = Alignment.Center) {
        Box(
            Modifier.size(60.dp).border(BorderStroke(4.dp, c.surface), CircleShape).background(c.accent, CircleShape)
                .clickable(role = Role.Button, onClick = m.onClick).semantics { contentDescription = m.nom },
            contentAlignment = Alignment.Center,
        ) { Icon(m.belgi, null, Modifier.size(28.dp), tint = c.onAccent) }
    }
}

/** Tepa qator (saytdagi `QatorTugma`): 44dp belgi katagi, 15sp nom, o'ngda sonli nishon. */
data class QTepaQator(val kalit: String, val nom: String, val belgi: ImageVector, val son: Int = 0)

@Composable
fun QTepaQatorUi(q: QTepaQator, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Q.colors
    Row(
        modifier.fillMaxWidth().heightIn(min = 64.dp).clickable(role = Role.Button, onClick = onClick).padding(horizontal = Q.layout.gutter, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).background(c.accentSoft, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) { Icon(q.belgi, null, Modifier.size(20.dp), tint = c.accentText) }
        Text(q.nom, Modifier.weight(1f), style = Q.type.bodyLarge, fontWeight = FontWeight.Medium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (q.son > 0) Box(Modifier.widthIn(min = 22.dp).heightIn(min = 22.dp).background(c.accent, CircleShape).padding(horizontal = 7.dp), contentAlignment = Alignment.Center) {
            Text(if (q.son > 99) "99+" else q.son.toString(), fontSize = 12.sp, lineHeight = 14.sp, fontWeight = FontWeight.Bold, color = c.onAccent, textAlign = TextAlign.Center, maxLines = 1)
        }
    }
}

/** Chip (reestr `boshChiplari` / `suhbatChiplari`): nom + son; tanlangani accent. */
data class QQobiqChip(val kod: String, val nom: String, val soni: Int)

@Composable
fun QChipQatori(chiplar: List<QQobiqChip>, tanlangan: String, onTanla: (String) -> Unit, modifier: Modifier = Modifier) {
    if (chiplar.size < 2) return
    val c = Q.colors
    Row(modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = Q.layout.gutter, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        chiplar.forEach { ch ->
            val faol = ch.kod == tanlangan
            Row(
                Modifier.heightIn(min = 36.dp).background(if (faol) c.accent else c.surface2, CircleShape)
                    .clickable(role = Role.Tab) { onTanla(ch.kod) }.semantics { selected = faol }.padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(ch.nom, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, color = if (faol) c.onAccent else c.textDim, maxLines = 1)
                Text(ch.soni.toString(), fontSize = 12.sp, lineHeight = 16.sp, color = if (faol) c.onAccent else c.textDim, maxLines = 1)
            }
        }
    }
}

/** Bo'sh Bosh (saytdagi `BoshEkran`): izoh va boshlash amallari. */
data class QBoshAmal(val kalit: String, val nom: String)

/** Ro'yxat matnlari (chaqiruvchi tarjima qiladi). */
data class QRoyxatMatn(
    val bosh: String = "Hali obyekt ham, suhbat ham yo‘q. Boshlash uchun tanlang.",
    val oflayn: String = "Aloqa yo‘q: oxirgi yuklangan ro‘yxat.",
    val yopiq: String = "Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.",
    val xato: String = "Suhbatlarni yuklab bo‘lmadi.",
    val yangilash: String = "Qayta urinish",
)

/**
 * Bosh / Suhbat ro'yxati: [tepa] qatorlar (Kutilmoqda, QURAI AI, Bitimlar ...), [chiplar], so'ng [qatorlar] (obyekt va suhbatlar) — bitta aylanadigan ro'yxat.
 * [holat]: yuklanmoqda / oflayn / yopiq / xato — ro'yxat ustida bitta yo'l; qatorlar bo'sh va hammasi tayyor bo'lsa [boshAmallar] bilan bo'sh ekran.
 */
@Composable
fun QBoshRoyxat(
    tepa: List<QTepaQator>, onTepa: (QTepaQator) -> Unit,
    chiplar: List<QQobiqChip>, chip: String, onChip: (String) -> Unit,
    qatorlar: List<QSuhbatQator>, holat: QSuhbatHolat, onOch: (QSuhbatQator) -> Unit, modifier: Modifier = Modifier,
    matn: QRoyxatMatn = QRoyxatMatn(), boshAmallar: List<QBoshAmal> = emptyList(), onAmal: (QBoshAmal) -> Unit = {}, onYangila: (() -> Unit)? = null,
    /** Qadash (saytdagi pin tugmasi, Windows ro'yxatidagi bilan bir xil): [pinlar] — qadalgan kalitlar, [onPin] berilsa har qator o'ngida tugma. Tartibni chaqiruvchi beradi. */
    pinlar: Set<String> = emptySet(), onPin: ((QSuhbatQator) -> Unit)? = null, pinMatn: String = "Qadab qo‘yish",
) {
    LazyColumn(modifier.fillMaxSize()) {
        items(tepa, key = { "t:" + it.kalit }) { q -> QTepaQatorUi(q) { onTepa(q) } }
        if (tepa.isNotEmpty()) item(key = "chiziq") { QDivider() }
        if (chiplar.size >= 2) item(key = "chiplar") { QChipQatori(chiplar, chip, onChip) }
        when (holat) {
            QSuhbatHolat.Yuklanmoqda -> if (qatorlar.isEmpty()) item(key = "yuk") { QLoading() }
            QSuhbatHolat.Oflayn -> item(key = "oflayn") { QNote(matn.oflayn, Modifier.padding(horizontal = Q.layout.gutter, vertical = 6.dp), tone = QTone.Warn) }
            QSuhbatHolat.Xato -> item(key = "xato") { QError(matn.xato, Modifier.padding(horizontal = Q.layout.gutter, vertical = 6.dp), onRetry = onYangila) }
            QSuhbatHolat.Yopiq -> if (qatorlar.none { !it.obyekt }) item(key = "yopiq") { QNote(matn.yopiq, Modifier.padding(horizontal = Q.layout.gutter, vertical = 6.dp)) }
            QSuhbatHolat.Tayyor -> Unit
        }
        items(qatorlar, key = { it.kalit }) { q ->
            if (onPin == null) QSuhbatQatorUi(q) { onOch(q) }
            else Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                QSuhbatQatorUi(q, Modifier.weight(1f)) { onOch(q) }
                val pinli = q.kalit in pinlar
                Box(Modifier.padding(end = 4.dp).size(44.dp).clickable(role = Role.Button) { onPin(q) }.semantics { contentDescription = pinMatn; selected = pinli }, contentAlignment = Alignment.Center) {
                    Icon(uz.anncorp.qurai.ui.icons.QobiqIkon.Pin, null, Modifier.size(16.dp), tint = if (pinli) Q.colors.accent else Q.colors.borderStrong)
                }
            }
        }
        if (qatorlar.isEmpty() && (holat == QSuhbatHolat.Tayyor || holat == QSuhbatHolat.Yopiq)) item(key = "bosh") {
            Column(Modifier.fillMaxWidth().padding(Q.layout.gutter), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(matn.bosh, style = Q.type.bodyLarge, color = Q.colors.textDim)
                boshAmallar.forEach { a -> QButton(a.nom, { onAmal(a) }, Modifier.fillMaxWidth(), kind = QButtonKind.Primary, fill = true) }
            }
        }
    }
}

/** Ichki sahifa sarlavhasi (saytdagi asbob oynasi sarlavhasi): orqaga + nom (+ o'ng tomonda amal). Native ekran ham, sayt sahifasi ham shu bilan ochiladi. */
@Composable
fun QSahifaSarlavha(nom: String, onOrqaga: () -> Unit, modifier: Modifier = Modifier, orqagaMatn: String = "Orqaga", amal: (@Composable () -> Unit)? = null) {
    val c = Q.colors
    Column(modifier.fillMaxWidth().background(c.surface)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            QIconButton(QIcons.ArrowLeft, orqagaMatn, onOrqaga, tint = c.text)
            Text(nom, Modifier.weight(1f), style = Q.type.titleMedium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            amal?.invoke()
        }
        QDivider()
    }
}

/** «+» menyusi bandi va Men ro'yxati qatori: belgi + nom (+ izoh), o'ngda chevron yoki «Sayt» belgisi yo'q — sahifa qobiq ichida ochiladi. */
data class QMenQator(val kalit: String, val nom: String, val izoh: String? = null, val belgi: ImageVector = QIcons.ChevronRight)

@Composable
fun QMenQatorUi(q: QMenQator, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Q.colors
    Row(
        modifier.fillMaxWidth().heightIn(min = 56.dp).clickable(role = Role.Button, onClick = onClick).padding(horizontal = Q.layout.gutter, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(36.dp).background(c.surface2, RoundedCornerShape(10.dp)), contentAlignment = Alignment.Center) { Icon(q.belgi, null, Modifier.size(18.dp), tint = c.textDim) }
        Column(Modifier.weight(1f)) {
            Text(q.nom, style = Q.type.bodyLarge, fontWeight = FontWeight.Medium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            q.izoh?.let { Text(it, style = Q.type.bodySmall, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
        Icon(QIcons.ChevronRight, null, Modifier.size(18.dp), tint = c.textDim)
    }
}
