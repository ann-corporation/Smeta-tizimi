package uz.anncorp.qurai.desktop

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.asbobRang
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.qAvatarHarflar
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.qobiq.IlovaObyektTab
import uz.anncorp.smeta.core.qobiq.Kutilmoqda
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqChip
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqQoshish
import uz.anncorp.smeta.core.qobiq.QobiqSozlamaBolim
import uz.anncorp.smeta.core.suhbat.BoshKorinish
import uz.anncorp.smeta.core.suhbat.BoshMatn
import uz.anncorp.smeta.core.suhbat.BoshObyekt
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.feature.common.Obj

/*
 * The sections of the site's `/q` as the Windows shell draws them: Bosh (list column + right pane: Bugun / Kutilmoqda / object), Suhbat (list
 * column), Asboblar (chips + cards) and Men (settings parts). Layout and wording follow bolimlar.tsx, BoshOynalar.tsx, AsboblarBolim.tsx and
 * SuhbatlarSahifa.tsx; rows, chips, groups and parts are registry rows ([QobiqYol]). Numbers come from the server, nothing is computed here.
 */

/** Right pane of Bosh (site: `?o=`, `?k=1`, `?bar=1`, nothing = Bugun). */
sealed interface BoshOyna {
    data object Bugun : BoshOyna
    data object Kutilmoqda : BoshOyna
    data object Barcha : BoshOyna
    data class Obyekt(val id: Long, val tab: String? = null) : BoshOyna
    data class Chat(val id: String, val nom: String) : BoshOyna
}

@Composable
private fun SonPill(son: Int) {
    val c = Q.colors
    Box(Modifier.heightIn(min = 22.dp).widthIn(min = 22.dp).background(c.accent, CircleShape).padding(horizontal = 7.dp), contentAlignment = Alignment.Center) {
        Text(son.toString(), style = aMatn(QobiqMavzu.F12, FontWeight.Bold), color = c.onAccent, maxLines = 1)
    }
}

/** Pinned row on top of a list column (site `QatorTugma`): 44 dp accent-soft icon tile, 15 sp medium name, optional count. */
@Composable
fun QatorTugma(ikon: ImageVector, nom: String, son: Int? = null, faol: Boolean = false, onClick: () -> Unit) {
    val c = Q.colors
    Row(
        Modifier.fillMaxWidth().heightIn(min = 64.dp).clip(RoundedCornerShape(QobiqMavzu.R12.dp)).background(if (faol) c.accentSoft else Color.Transparent).clickable(onClick = onClick).padding(8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).background(c.accentSoft, RoundedCornerShape(QobiqMavzu.R12.dp)), contentAlignment = Alignment.Center) { Icon(ikon, null, Modifier.size(20.dp), tint = c.accentText) }
        Text(nom, Modifier.weight(1f), style = aMatn(QobiqMavzu.F15, FontWeight.Medium), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (son != null && son > 0) SonPill(son)
    }
}

@Composable
private fun UstunSarlavha(nom: String, oqilmagan: Int, onlayn: Boolean, amallar: @Composable () -> Unit) {
    val c = Q.colors
    Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(nom, Modifier.weight(1f), style = aMatn(16, FontWeight.SemiBold), color = c.text, maxLines = 1)
        if (oqilmagan > 0) SonPill(oqilmagan)
        Box(Modifier.size(8.dp).background(if (onlayn) c.ok else c.warn, CircleShape))
        amallar()
    }
    QDivider()
}

@Composable
private fun KichikTugma(ikon: ImageVector, nom: String, faol: Boolean = false, onClick: () -> Unit) {
    val c = Q.colors
    Box(Modifier.size(30.dp).clip(RoundedCornerShape(6.dp)).background(if (faol) c.accentSoft else Color.Transparent).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(ikon, nom, Modifier.size(18.dp), tint = if (faol) c.accentText else c.text)
    }
}

@Composable
private fun RoyxatQator(k: BoshKorinish, tanlangan: Boolean, kutilgan: Int, pinli: Boolean?, onPin: (() -> Unit)?, onClick: () -> Unit) {
    val c = Q.colors
    Row(Modifier.fillMaxWidth().background(if (tanlangan) c.surface2 else Color.Transparent), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).clickable(onClick = onClick).padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (k.obyekt) Box(Modifier.size(40.dp).background(c.surface3, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) { Icon(QIcons.HardHat, null, Modifier.size(20.dp), tint = c.text) }
            else Box(Modifier.size(40.dp).background(c.accentSoft, CircleShape), contentAlignment = Alignment.Center) { Text(qAvatarHarflar(k.nom), style = aMatn(QobiqMavzu.F13, FontWeight.Bold), color = c.accentText, maxLines = 1) }
            Column(Modifier.weight(1f)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(k.nom, Modifier.weight(1f), style = aMatn(QobiqMavzu.F15, FontWeight.Medium), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (!k.obyekt) k.vaqt?.let { Text(it, style = aMatn(14), color = c.textDim, maxLines = 1) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(listOfNotNull(k.korinish, k.vaqt.takeIf { k.obyekt }).joinToString(" · "), Modifier.weight(1f), style = aMatn(14), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    val son = if (k.obyekt) kutilgan else k.oqilmagan
                    if (son > 0) SonPill(son)
                }
            }
        }
        if (onPin != null) Box(Modifier.padding(end = 6.dp).size(30.dp).clip(RoundedCornerShape(6.dp)).clickable(onClick = onPin), contentAlignment = Alignment.Center) {
            Icon(QobiqIkon.Pin, st(if (pinli == true) "Qadashni olib tashlash" else "Qadab qo‘yish"), Modifier.size(16.dp), tint = if (pinli == true) c.accent else c.borderStrong)
        }
    }
}

private fun boshMatn() = BoshMatn(
    kecha = st("kecha"), siz = st("Siz: ").trim(),
    narxsiz = { st("{n} qator narxsiz", "n" to it) }, qator = { st("Smeta: {n} qator", "n" to it) }, smetaYoq = st("Smeta hali yuklanmagan"),
)

/**
 * Bosh list column, 360 dp (site «Mening ishim»): pinned rows, chips of the registry, then objects and chats in ONE list by last activity,
 * pinned ones first. [soz] is the header search text. [kontekst] is the app's Loyiha / Shartnoma filter (the site keeps it inside its pages).
 */
@Composable
fun BoshRoyxat(
    suhbat: SuhbatHolati, obyektlar: List<Obj>, kutilmoqda: List<KutilmoqdaKarta>, soz: String, onlayn: Boolean, cid: Long?, oyna: BoshOyna,
    kontekstFaol: Boolean, onKontekst: () -> Unit, onYangiChat: () -> Unit, onAi: () -> Unit, onTarmoq: () -> Unit, onOyna: (BoshOyna) -> Unit, modifier: Modifier = Modifier,
) {
    val c = Q.colors
    val til = I18n.lang
    var chip by remember { mutableStateOf(QobiqYol.HAMMASI) }
    var pinlar by remember(cid) { mutableStateOf(QobiqXotira.pinlar(cid)) }
    val kutgan = remember(kutilmoqda) { kutilmoqda.mapNotNull { it.obyektId }.groupingBy { it }.eachCount() }
    val qatorlar = remember(suhbat.holat, obyektlar, soz, til) {
        val bm = boshMatn()
        val obs = obyektlar.map { BoshObyekt(it.id, it.nom, SuhbatRoyxat.isoMs(it.yangilandi), it.unpriced, it.rows) }
        SuhbatRoyxat.aralash(SuhbatRoyxat.qatorlar(suhbat.holat, soz, st("Suhbat"), System.currentTimeMillis()), obs, soz).map { SuhbatRoyxat.korinish(it, bm) }
    }
    val chiplar: List<QobiqChip> = QobiqYol.boshChiplari()
    val korinadi = remember(qatorlar, chip, pinlar) {
        val f = qatorlar.filter { when (chip) { "obyektlar" -> it.obyekt; "odamlar" -> !it.obyekt; else -> true } }
        f.filter { it.kalit in pinlar } + f.filterNot { it.kalit in pinlar }
    }
    Column(modifier.fillMaxHeight().background(c.surface)) {
        UstunSarlavha(st("Mening ishim"), SuhbatRoyxat.jamiOqilmagan(suhbat.holat), onlayn) {
            KichikTugma(QIcons.FolderKanban, I18n.s("ier_context", "Kontekst"), kontekstFaol, onKontekst)
            KichikTugma(QobiqIkon.MessageSquarePlus, st("Yangi suhbat"), onClick = onYangiChat)
        }
        Column(Modifier.padding(start = 8.dp, end = 8.dp, top = 4.dp)) {
            QatorTugma(QobiqIkon.Clock, st("Kutilmoqda"), kutilmoqda.size, oyna == BoshOyna.Kutilmoqda) { onOyna(BoshOyna.Kutilmoqda) }
            QatorTugma(QobiqIkon.nom("Bot"), st("QURAI AI"), onClick = onAi)
            QatorTugma(QobiqIkon.Handshake, st("Tarmoq va hamkorlar"), onClick = onTarmoq)
            QatorTugma(QobiqIkon.ChartColumn, st("Barcha obyektlar"), faol = oyna == BoshOyna.Barcha) { onOyna(BoshOyna.Barcha) }
        }
        if (chiplar.size > 1) Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            chiplar.forEach { ch -> AChip(st(ch.nom), ch.kod == chip) { chip = ch.kod } }
        }
        LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
            if (korinadi.isEmpty()) item {
                Text(
                    when { suhbat.natija == QSuhbatHolat.Yuklanmoqda && obyektlar.isEmpty() -> st("Yuklanmoqda…"); qatorlar.isEmpty() && soz.isBlank() -> st("Hali obyekt ham, suhbat ham yo‘q. Boshlash uchun tanlang."); else -> st("Hech narsa topilmadi.") },
                    Modifier.fillMaxWidth().padding(16.dp), style = aMatn(14), color = c.textDim,
                )
            }
            items(korinadi, key = { it.kalit }) { k ->
                val id = k.kalit.removePrefix("o:").toLongOrNull()
                val tanlangan = if (k.obyekt) (oyna as? BoshOyna.Obyekt)?.id == id else (oyna as? BoshOyna.Chat)?.id == k.kalit.removePrefix("c:")
                RoyxatQator(k, tanlangan, if (k.obyekt) kutgan[id] ?: 0 else 0, k.kalit in pinlar, { pinlar = QobiqXotira.pinAlmashtir(cid, k.kalit) }) {
                    if (k.obyekt) id?.let { onOyna(BoshOyna.Obyekt(it)) } else onOyna(BoshOyna.Chat(k.kalit.removePrefix("c:"), k.nom))
                }
            }
        }
    }
}

@Composable
private fun Bolak(nom: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(nom.uppercase(), style = aMatn(QobiqMavzu.F13, FontWeight.SemiBold), color = Q.colors.textDim)
        content()
    }
}

@Composable
private fun HolatKarta(ikon: ImageVector, rang: String, qiymat: String, nom: String, izoh: String?, modifier: Modifier, onClick: (() -> Unit)?) {
    val c = Q.colors
    val (fon, old) = asbobRang(rang)
    Row(
        modifier.clip(RoundedCornerShape(QobiqMavzu.R12.dp)).background(c.surface).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QobiqMavzu.R12.dp)).let { if (onClick != null) it.clickable(onClick = onClick) else it }.padding(12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(40.dp).background(fon, RoundedCornerShape(QobiqMavzu.R12.dp)), contentAlignment = Alignment.Center) { Icon(ikon, null, Modifier.size(20.dp), tint = old) }
        Column(Modifier.weight(1f)) {
            Text(qiymat, style = aMatn(QobiqMavzu.F24, FontWeight.Bold), color = c.text, maxLines = 1)
            Text(nom, style = aMatn(QobiqMavzu.F13, FontWeight.Medium), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (izoh != null) Text(izoh, style = aMatn(QobiqMavzu.F12), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

private fun turIkoni(tur: String): ImageVector = when (tur) { "imzo" -> QIcons.PenLine; "tasdiq" -> QobiqIkon.CircleCheck; "javob" -> QobiqIkon.nom("MessageSquare"); "yuklash" -> QIcons.Upload; else -> QIcons.Inbox }
private fun turNomi(tur: String): String = st(when (tur) { "imzo" -> "Imzo"; "tasdiq" -> "Tasdiq"; "javob" -> "Javob"; "yuklash" -> "Yuklash"; else -> Kutilmoqda.turNomi(tur) })

/** One «Sizdan kutilmoqda» card as on the site: tinted type icon, title, type · from · due, «Kechikkan» pill, «Ochish». It decides nothing: opening goes to the existing flow page. */
@Composable
private fun KutilmoqdaKartaUi(k: KutilmoqdaKarta, onOch: () -> Unit) {
    val c = Q.colors
    val (fon, old) = asbobRang(if (k.kechikkan) "warn" else "accent")
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(QobiqMavzu.R12.dp)).background(c.surface).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QobiqMavzu.R12.dp)).clickable(onClick = onOch).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).background(fon, RoundedCornerShape(QobiqMavzu.R12.dp)), contentAlignment = Alignment.Center) { Icon(turIkoni(k.tur), null, Modifier.size(20.dp), tint = old) }
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (k.oqilmagan) Box(Modifier.size(8.dp).background(c.accent, CircleShape))
                Text(k.sarlavha, style = aMatn(QobiqMavzu.F15, FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text(listOfNotNull(turNomi(k.tur), k.kimdan, k.muddat?.let { st("Muddat: {sana}", "sana" to it) }).joinToString(" · "), style = aMatn(QobiqMavzu.F13), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (k.kechikkan) Box(Modifier.background(c.warnSoft, CircleShape).padding(horizontal = 8.dp, vertical = 2.dp)) { Text(st("Kechikkan"), style = aMatn(11, FontWeight.SemiBold), color = c.warn) }
        Box(Modifier.background(c.accent, RoundedCornerShape(QobiqMavzu.R10.dp)).padding(horizontal = 12.dp, vertical = 6.dp)) { Text(st("Ochish"), style = aMatn(QobiqMavzu.F13, FontWeight.SemiBold), color = c.onAccent) }
    }
}

/** «Bugun» (right pane of Bosh): Holat cards, Sizdan kutilmoqda, Oxirgi ochilganlar, Tez amallar; [qoshimcha] = the app's own today block below them. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BugunOyna(
    obyektSoni: Int, top: QobiqTop, oqilmagan: Int, oxirgi: List<QobiqXotira.Oxirgi>, qoshish: List<QobiqQoshish>,
    onKutilmoqda: () -> Unit, onKarta: (KutilmoqdaKarta) -> Unit, onOxirgi: (QobiqXotira.Oxirgi) -> Unit, onSahifa: (String) -> Unit, onQosh: (QobiqQoshish) -> Unit,
    qoshimcha: (@Composable () -> Unit)? = null,
) {
    val c = Q.colors
    val tayyor = top.kutHolat == QSuhbatHolat.Tayyor
    val kechikkan = top.kutilmoqda.count { it.kechikkan }
    Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = QobiqMavzu.BUGUN_MAX.dp).fillMaxWidth().padding(24.dp)) {
            Text(st("Bugun"), Modifier.padding(bottom = 16.dp), style = aMatn(QobiqMavzu.F24, FontWeight.Bold), color = c.text)
            Bolak(st("Holat")) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    HolatKarta(QIcons.HardHat, "accent", obyektSoni.toString(), st("Obyektlar"), null, Modifier.weight(1f), null)
                    HolatKarta(QobiqIkon.Clock, if (kechikkan > 0) "warn" else "ok", if (tayyor) top.kutilmoqda.size.toString() else Tx.dash, st("Sizdan kutilmoqda"), if (kechikkan > 0) st("Kechikkan") + ": " + kechikkan else null, Modifier.weight(1f), onKutilmoqda)
                    HolatKarta(QobiqIkon.nom("MessageSquare"), if (oqilmagan > 0) "accent" else "dim", oqilmagan.toString(), st("O‘qilmagan suhbatlar"), null, Modifier.weight(1f), null)
                }
            }
            Bolak(st("Sizdan kutilmoqda") + if (tayyor) " · ${top.kutilmoqda.size}" else "") {
                when {
                    top.kutHolat == QSuhbatHolat.Xato || top.kutHolat == QSuhbatHolat.Oflayn -> BoshHolat(QIcons.Inbox, st("Ro‘yxatni yuklab bo‘lmadi"), amal = { ATugma(st("Qayta urinish"), top.yangila, asosiy = false) })
                    tayyor && top.kutilmoqda.isEmpty() -> BoshHolat(QobiqIkon.CircleCheck, st("Hammasi tayyor"), st("Hozircha sizdan hech narsa kutilmayapti"))
                    else -> top.kutilmoqda.take(4).forEach { k -> KutilmoqdaKartaUi(k) { onKarta(k) } }
                }
            }
            Bolak(st("Oxirgi ochilganlar")) {
                if (oxirgi.isEmpty()) BoshHolat(QIcons.Inbox, st("Bu yerda oxirgi ochganlaringiz turadi"), st("Obyekt yoki asbobni oching — u shu yerda paydo bo‘ladi."))
                else FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    oxirgi.take(5).forEach { x ->
                        Row(Modifier.clip(CircleShape).background(c.surface).border(BorderStroke(1.dp, c.border), CircleShape).clickable { onOxirgi(x) }.padding(horizontal = 14.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(if (x.tur == QobiqXotira.OBYEKT) QIcons.HardHat else QobiqIkon.Clock, null, Modifier.size(16.dp), tint = c.text)
                            Text(x.nom, style = aMatn(14, FontWeight.Medium), color = c.text, maxLines = 1)
                        }
                    }
                }
            }
            Bolak(st("Tez amallar")) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    QobiqYol.TEZ_AMALLAR.forEach { k -> ATugma(st(QobiqIlova.reestr.asbobNomi(k)), { onSahifa(k) }) }
                    qoshish.forEach { q -> ATugma(st(q.nom), { onQosh(q) }, asosiy = false) }
                }
            }
            qoshimcha?.invoke()
        }
    }
}

/** «Sizdan kutilmoqda» (right pane, site `KutilmoqdaOyna`): type chips with counts and the cards. */
@Composable
fun KutilmoqdaOyna(top: QobiqTop, onKarta: (KutilmoqdaKarta) -> Unit) {
    val c = Q.colors
    var tur by remember { mutableStateOf("") }
    val sanoq = remember(top.kutilmoqda) { Kutilmoqda.tur(top.kutilmoqda) }
    Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = QobiqMavzu.BUGUN_MAX.dp).fillMaxWidth().padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(st("Sizdan kutilmoqda"), style = aMatn(QobiqMavzu.F20, FontWeight.Bold), color = c.text)
                if (top.kutHolat == QSuhbatHolat.Tayyor) Text(top.kutilmoqda.size.toString(), style = aMatn(QobiqMavzu.F15), color = c.textDim)
            }
            when {
                top.kutHolat == QSuhbatHolat.Xato || top.kutHolat == QSuhbatHolat.Oflayn -> BoshHolat(QIcons.Inbox, st("Ro‘yxatni yuklab bo‘lmadi"), amal = { ATugma(st("Qayta urinish"), top.yangila, asosiy = false) })
                top.kutHolat == QSuhbatHolat.Tayyor && top.kutilmoqda.isEmpty() -> BoshHolat(QobiqIkon.CircleCheck, st("Hammasi tayyor"), st("Hozircha sizdan hech narsa kutilmayapti"))
                else -> {
                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        AChip(st("Hammasi") + " · " + top.kutilmoqda.size, tur == "") { tur = "" }
                        sanoq.forEach { (t, n) -> AChip(turNomi(t) + " · " + n, tur == t) { tur = t } }
                    }
                    top.kutilmoqda.filter { tur == "" || it.tur == tur }.forEach { k -> KutilmoqdaKartaUi(k) { onKarta(k) } }
                }
            }
        }
    }
}

/** Object page in the right pane of Bosh (site `ObyektSahifa`): name, the registry's tabs, and the tab's own screen below. */
@Composable
fun ObyektOyna(nom: String, tablar: List<IlovaObyektTab>, faol: IlovaObyektTab?, onTab: (IlovaObyektTab) -> Unit, onOrqaga: (() -> Unit)?, content: @Composable () -> Unit) {
    val c = Q.colors
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxWidth().background(c.surface)) {
            Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                if (onOrqaga != null) Box(Modifier.size(36.dp).clip(RoundedCornerShape(6.dp)).clickable(onClick = onOrqaga), contentAlignment = Alignment.Center) { Icon(QIcons.ArrowLeft, st("Orqaga"), Modifier.size(18.dp), tint = c.text) }
                Box(Modifier.size(40.dp).background(c.accentSoft, RoundedCornerShape(QobiqMavzu.R12.dp)), contentAlignment = Alignment.Center) { Icon(QIcons.HardHat, null, Modifier.size(20.dp), tint = c.accentText) }
                Text(nom, Modifier.weight(1f), style = aMatn(QobiqMavzu.F17, FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (faol != null && tablar.size > 1) QTabs(tablar, faol, { st(it.nom) }, onTab, Modifier.padding(horizontal = 16.dp))
            QDivider()
        }
        Box(Modifier.weight(1f).fillMaxWidth()) { content() }
    }
}

/** Suhbat list column, 320 dp (site `SuhbatlarSahifa` in shell mode): own search, the pinned «Bitimlar» row, chats by last activity. */
@Composable
fun SuhbatRoyxatUstun(suhbat: SuhbatHolati, onlayn: Boolean, tanlangan: String?, onBitim: () -> Unit, onYangiChat: () -> Unit, onChat: (String, String) -> Unit, modifier: Modifier = Modifier) {
    val c = Q.colors
    val til = I18n.lang
    var soz by remember { mutableStateOf("") }
    val qatorlar = remember(suhbat.holat, soz, til) {
        val bm = boshMatn()
        SuhbatRoyxat.aralash(SuhbatRoyxat.qatorlar(suhbat.holat, soz, st("Suhbat"), System.currentTimeMillis()), emptyList(), soz).map { SuhbatRoyxat.korinish(it, bm) }
    }
    Column(modifier.fillMaxHeight().background(c.surface)) {
        UstunSarlavha(st("Suhbatlar"), SuhbatRoyxat.jamiOqilmagan(suhbat.holat), onlayn) { KichikTugma(QobiqIkon.MessageSquarePlus, st("Yangi suhbat"), onClick = onYangiChat) }
        Row(Modifier.padding(8.dp).fillMaxWidth().height(36.dp).background(c.surface2, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(QIcons.Search, null, Modifier.size(16.dp), tint = c.textDim)
            Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                if (soz.isEmpty()) Text(st("Qidirish"), style = aMatn(14), color = c.textDim)
                BasicTextField(soz, { soz = it }, Modifier.fillMaxWidth(), singleLine = true, textStyle = aMatn(14).copy(color = c.text), cursorBrush = SolidColor(c.accent))
            }
        }
        Box(Modifier.padding(horizontal = 8.dp)) { QatorTugma(QobiqIkon.Handshake, st(QobiqBitim.GURUH_NOMI), onClick = onBitim) }
        LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
            if (qatorlar.isEmpty()) item {
                Text(
                    when (suhbat.natija) {
                        QSuhbatHolat.Yuklanmoqda -> st("Yuklanmoqda…"); QSuhbatHolat.Yopiq -> st("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi."); QSuhbatHolat.Xato, QSuhbatHolat.Oflayn -> st("Suhbatlarni yuklab bo‘lmadi.")
                        else -> if (soz.isBlank()) st("Hali suhbat yo‘q. Yangi suhbat boshlang.") else st("Hech narsa topilmadi.")
                    },
                    Modifier.fillMaxWidth().padding(16.dp), style = aMatn(14), color = c.textDim,
                )
            }
            items(qatorlar, key = { it.kalit }) { k -> val id = k.kalit.removePrefix("c:"); RoyxatQator(k, id == tanlangan, 0, null, null) { onChat(id, k.nom) } }
        }
    }
}

/** «Asboblar» as on the site: title, count and search on one line, group chips, «Oxirgi ishlatilganlar», then per group a heading and cards (3 / 2 / 1 columns). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AsboblarBolim(oxirgi: List<QobiqXotira.Oxirgi>, onAsbob: (AsbobTavsif) -> Unit) {
    val c = Q.colors
    val til = I18n.lang
    var guruh by remember { mutableStateOf(QobiqYol.HAMMASI) }
    var soz by remember { mutableStateOf("") }
    val korinadi = remember(guruh, soz, til) { QobiqYol.katalog(guruh, soz, til) }
    val oxirgilar = remember(oxirgi) { oxirgi.filter { it.tur == QobiqXotira.ASBOB }.mapNotNull { x -> AsbobKatalog.asboblar.firstOrNull { it.id == x.kalit } }.take(4) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val ustun = when { maxWidth >= 900.dp -> 3; maxWidth >= 560.dp -> 2; else -> 1 }
        Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
            Column(Modifier.widthIn(max = QobiqMavzu.ASBOBLAR_MAX.dp).fillMaxWidth().padding(24.dp)) {
                Row(Modifier.fillMaxWidth().padding(bottom = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(st("Asboblar"), style = aMatn(QobiqMavzu.F24, FontWeight.Bold), color = c.text)
                    Text(QobiqYol.asbobSoni().toString(), style = aMatn(QobiqMavzu.F13), color = c.textDim)
                    Spacer(Modifier.weight(1f))
                    Row(Modifier.widthIn(max = 320.dp).fillMaxWidth().height(40.dp).background(c.surface2, RoundedCornerShape(QobiqMavzu.R10.dp)).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QobiqMavzu.R10.dp)).padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(QIcons.Search, null, Modifier.size(16.dp), tint = c.textDim)
                        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                            if (soz.isEmpty()) Text(st("Asbob qidirish"), style = aMatn(QobiqMavzu.F15), color = c.textDim, maxLines = 1)
                            BasicTextField(soz, { soz = it }, Modifier.fillMaxWidth(), singleLine = true, textStyle = aMatn(QobiqMavzu.F15).copy(color = c.text), cursorBrush = SolidColor(c.accent))
                        }
                    }
                }
                FlowRow(Modifier.padding(bottom = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AChip(st("Hammasi"), guruh == QobiqYol.HAMMASI) { guruh = QobiqYol.HAMMASI }
                    AsbobKatalog.guruhlar.forEach { g -> AChip(AsbobKatalog.guruhNomi(g, til), guruh == g.id) { guruh = g.id } }
                }
                if (oxirgilar.isNotEmpty() && guruh == QobiqYol.HAMMASI && soz.isBlank()) Bolak(st("Oxirgi ishlatilganlar")) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        oxirgilar.forEach { a ->
                            Box(Modifier.clip(CircleShape).background(c.surface).border(BorderStroke(1.dp, c.border), CircleShape).clickable { onAsbob(a) }.padding(horizontal = 14.dp, vertical = 8.dp)) {
                                Text(AsbobKatalog.nomi(a, til), style = aMatn(14, FontWeight.Medium), color = c.text, maxLines = 1)
                            }
                        }
                    }
                }
                if (korinadi.isEmpty()) Text(st("Hech narsa topilmadi."), style = aMatn(QobiqMavzu.F15), color = c.textDim)
                korinadi.forEach { (g, asboblar) ->
                    val (fon, old) = asbobRang(g.rang)
                    Column(Modifier.fillMaxWidth().padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(Modifier.size(28.dp).background(fon, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) { Icon(QobiqIkon.nom(g.ikon), null, Modifier.size(16.dp), tint = old) }
                            Text(AsbobKatalog.guruhNomi(g, til), style = aMatn(QobiqMavzu.F15, FontWeight.SemiBold), color = c.text)
                            Text(asboblar.size.toString(), style = aMatn(QobiqMavzu.F13), color = c.textDim)
                        }
                        asboblar.chunked(ustun).forEach { qator ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                qator.forEach { a ->
                                    val keyin = QobiqYol.asbob(a) == QobiqYol.Nishon.Keyin
                                    Row(
                                        Modifier.weight(1f).heightIn(min = 68.dp).alpha(if (keyin) 0.7f else 1f).clip(RoundedCornerShape(QobiqMavzu.R12.dp)).background(c.surface).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QobiqMavzu.R12.dp))
                                            .let { if (keyin) it else it.clickable { onAsbob(a) } }.padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        Box(Modifier.size(44.dp).background(fon, RoundedCornerShape(QobiqMavzu.R12.dp)), contentAlignment = Alignment.Center) { Icon(QobiqIkon.nom(a.ikon), null, Modifier.size(21.dp), tint = old) }
                                        Column(Modifier.weight(1f)) {
                                            Text(AsbobKatalog.nomi(a, til), style = aMatn(QobiqMavzu.F15, FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(AsbobKatalog.tavsifi(a, til), style = aMatn(QobiqMavzu.F13), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                        if (keyin) Box(Modifier.background(c.surface3, CircleShape).padding(horizontal = 8.dp, vertical = 2.dp)) { Text(st("Keyin"), style = aMatn(11, FontWeight.SemiBold), color = c.textDim) }
                                    }
                                }
                                repeat(ustun - qator.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * «Men» / settings layer (site `/q/men`): the registry's parts on the left, the chosen part on the right. [nativ] draws a part the app has itself
 * ([QobiqYol.MEN_NATIV]); the others are the site page in the same pane ([veb]).
 */
@Composable
fun MenBolim(
    sarlavha: String, bolimlar: List<QobiqSozlamaBolim>, tanlangan: String?, onTanla: (String) -> Unit,
    nativ: @Composable (String) -> Unit, veb: @Composable (QobiqSozlamaBolim, QobiqYol.Nishon.Veb) -> Unit,
) {
    val c = Q.colors
    val til = I18n.lang
    val faol = bolimlar.firstOrNull { it.kod == tanlangan } ?: bolimlar.firstOrNull()
    Row(Modifier.fillMaxSize()) {
        Column(Modifier.width(280.dp).fillMaxHeight().background(c.surface).verticalScroll(rememberScrollState()).padding(8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(sarlavha, Modifier.padding(8.dp), style = aMatn(QobiqMavzu.F20, FontWeight.Bold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            bolimlar.forEach { b ->
                val tan = b.kod == faol?.kod
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(QobiqMavzu.R10.dp)).background(if (tan) c.accentSoft else Color.Transparent).clickable { onTanla(b.kod) }.padding(horizontal = 12.dp, vertical = 8.dp)) {
                    Text(SiteI18n.t(b.nom, til), style = aMatn(QobiqMavzu.F15, if (tan) FontWeight.SemiBold else FontWeight.Medium), color = if (tan) c.accentText else c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    b.izoh?.let { Text(SiteI18n.t(it, til), style = aMatn(QobiqMavzu.F12), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                }
            }
        }
        Box(Modifier.width(1.dp).fillMaxHeight().background(c.border))
        Box(Modifier.weight(1f).fillMaxHeight()) {
            if (faol != null) when (val n = QobiqYol.menNishon(faol.kod)) {
                is QobiqYol.Nishon.Veb -> veb(faol, n)
                else -> Box(Modifier.fillMaxSize().padding(Q.layout.gutter)) { nativ(faol.kod) }
            }
        }
    }
}

/** «Mening kompaniyalarim» (Men): the workplaces of the account; choosing one is the header picker's action. */
@Composable
fun KompaniyalarimPanel(joylar: List<Workplace>, joriy: Workplace?, onTanla: (Workplace) -> Unit) {
    val c = Q.colors
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(st("Mening kompaniyalarim"), style = aMatn(QobiqMavzu.F20, FontWeight.Bold), color = c.text)
        joylar.forEach { j ->
            val tan = j.companyId == joriy?.companyId
            Row(
                Modifier.widthIn(max = 640.dp).fillMaxWidth().clip(RoundedCornerShape(QobiqMavzu.R12.dp)).background(c.surface).border(BorderStroke(1.dp, if (tan) c.accent else c.border), RoundedCornerShape(QobiqMavzu.R12.dp)).clickable { onTanla(j) }.padding(12.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Box(Modifier.size(40.dp).background(c.accentSoft, RoundedCornerShape(QobiqMavzu.R12.dp)), contentAlignment = Alignment.Center) { Icon(QobiqIkon.nom("Building2"), null, Modifier.size(20.dp), tint = c.accentText) }
                Column(Modifier.weight(1f)) {
                    Text(j.nom.ifBlank { st("Kompaniya") }, style = aMatn(QobiqMavzu.F15, FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(j.rol, style = aMatn(QobiqMavzu.F13), color = c.textDim, maxLines = 1)
                }
                if (tan) Icon(QIcons.Check, null, Modifier.size(18.dp), tint = c.accent)
            }
        }
    }
}
