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
import uz.anncorp.qurai.ui.icons.QobiqIkon
import uz.anncorp.qurai.ui.nav.AChip
import uz.anncorp.qurai.ui.nav.QBugunOyna
import uz.anncorp.qurai.ui.nav.QHolatKarta
import uz.anncorp.qurai.ui.nav.QKutilmoqdaKarta
import uz.anncorp.qurai.ui.nav.QKutilmoqdaOyna
import uz.anncorp.qurai.ui.nav.QOxirgi
import uz.anncorp.qurai.ui.nav.QTezAmal
import uz.anncorp.qurai.ui.nav.QatorTugma
import uz.anncorp.qurai.ui.nav.SonPill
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
import uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib
import uz.anncorp.smeta.core.qobiq.QobiqChip
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma
import uz.anncorp.smeta.core.qobiq.QobiqSozlamaBolim
import uz.anncorp.smeta.core.suhbat.BoshKorinish
import uz.anncorp.smeta.core.suhbat.BoshMatn
import uz.anncorp.smeta.core.suhbat.BoshObyekt
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.feature.common.Obj

/*
 * The sections of the site's `/q` as the Windows shell draws them: Bosh (list column + right pane: Bugun / Kutilmoqda / object), Suhbat (list
 * column), Asboblar (chips + cards) and Men (settings parts). The CONTENT (top rows, Bugun parts, Holat cards, «Boshqa», Men list) is the shared
 * model in :shared (QobiqBoshTarkib, QobiqNav, QobiqMen) and the drawing of Bugun / Kutilmoqda / rows is the shared ui-common composable — the
 * Android app draws the same. Numbers come from the server, nothing is computed here.
 */

/** Right pane of Bosh (site: `?o=`, `?k=1`, `?bar=1`, nothing = Bugun). */
sealed interface BoshOyna {
    data object Bugun : BoshOyna
    data object Kutilmoqda : BoshOyna
    data object Barcha : BoshOyna
    data class Obyekt(val id: Long, val tab: String? = null) : BoshOyna
    data class Chat(val id: String, val nom: String) : BoshOyna
}

/** Translator for the shared ui-common composables: the site's own dictionary in the app language. */
val tr: (String) -> String = { st(it) }

/** A waiting card in the shared UI shape (type and due already translated; [QKutilmoqdaKarta.kalit] maps back to the server card). */
fun KutilmoqdaKarta.ui(): QKutilmoqdaKarta = QKutilmoqdaKarta(
    "$manbaJadval:$manbaId", sarlavha, st(Kutilmoqda.turNomi(tur)), kimdan, muddat?.let { st("Muddat: {sana}", "sana" to it) }, kechikkan, oqilmagan, st("Ochish"), tur,
)

fun QobiqBoshTarkib.Holat.ui(): QHolatKarta = QHolatKarta(kod, st(nom), belgi, rang, qiymat, izohKalit?.let { k -> st(k) + (izohSon?.let { ": $it" } ?: "") }, bosiladi)

@Composable
private fun UstunSarlavha(nom: String, oqilmagan: Int, onlayn: Boolean, amallar: @Composable () -> Unit) {
    val c = Q.colors
    Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(nom, Modifier.weight(1f), style = aMatn(QobiqMavzu.F17, FontWeight.SemiBold), color = c.text, maxLines = 1)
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
                    if (!k.obyekt) k.vaqt?.let { Text(it, style = aMatn(QobiqMavzu.F13), color = c.textDim, maxLines = 1) }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(listOfNotNull(k.korinish, k.vaqt.takeIf { k.obyekt }).joinToString(" · "), Modifier.weight(1f), style = aMatn(QobiqMavzu.F13), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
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
 * Bosh list column, 360 dp (site «Mening ishim»): the shared top rows ([QobiqBoshTarkib.tepa]: Kutilmoqda, QURAI AI, Tarmoq va hamkorlar, Barcha
 * obyektlar, plus «Bugun» when there is no right pane), chips of the registry, then objects and chats in ONE list by last activity, pinned ones first.
 * [birUstun] = narrow window (list OR pane). [kontekst] is the app's Loyiha / Shartnoma filter (the site keeps it inside its pages).
 */
@Composable
fun BoshRoyxat(
    suhbat: SuhbatHolati, obyektlar: List<Obj>, kutilmoqda: List<KutilmoqdaKarta>, soz: String, onlayn: Boolean, cid: Long?, oyna: BoshOyna, birUstun: Boolean,
    kontekstFaol: Boolean, onKontekst: () -> Unit, onYangiChat: () -> Unit, onTepa: (String) -> Unit, onOyna: (BoshOyna) -> Unit, modifier: Modifier = Modifier,
) {
    val c = Q.colors
    val til = I18n.lang
    var chip by remember { mutableStateOf(QobiqNav.HAMMASI) }
    var pinlar by remember(cid) { mutableStateOf(QobiqXotira.pinlar(cid)) }
    val kutgan = remember(kutilmoqda) { kutilmoqda.mapNotNull { it.obyektId }.groupingBy { it }.eachCount() }
    val qatorlar = remember(suhbat.holat, obyektlar, soz, til) {
        val bm = boshMatn()
        val obs = obyektlar.map { BoshObyekt(it.id, it.nom, SuhbatRoyxat.isoMs(it.yangilandi), it.unpriced, it.rows) }
        SuhbatRoyxat.aralash(SuhbatRoyxat.qatorlar(suhbat.holat, soz, st("Suhbat"), System.currentTimeMillis()), obs, soz).map { SuhbatRoyxat.korinish(it, bm) }
    }
    val chiplar: List<QobiqChip> = QobiqIlova.reestr.boshChiplari
    val korinadi = remember(qatorlar, chip, pinlar) {
        QobiqBoshTarkib.pinlabTartib(qatorlar.filter { when (chip) { "obyektlar" -> it.obyekt; "odamlar" -> !it.obyekt; else -> true } }, pinlar) { it.kalit }
    }
    val faol = when (oyna) { BoshOyna.Kutilmoqda -> QobiqBoshTarkib.KUTILMOQDA; BoshOyna.Barcha -> QobiqBoshTarkib.OBYEKTLAR; else -> null }
    Column(modifier.fillMaxHeight().background(c.surface)) {
        UstunSarlavha(st("Mening ishim"), SuhbatRoyxat.jamiOqilmagan(suhbat.holat), onlayn) {
            KichikTugma(QIcons.FolderKanban, I18n.s("ier_context", "Kontekst"), kontekstFaol, onKontekst)
            KichikTugma(QobiqIkon.MessageSquarePlus, st("Yangi suhbat"), onClick = onYangiChat)
        }
        Column(Modifier.padding(start = 8.dp, end = 8.dp, top = 4.dp)) {
            QobiqBoshTarkib.tepa(birUstun).forEach { q ->
                QatorTugma(QobiqIkon.nom(q.belgi, QIcons.House), st(q.nom), if (q.kod == QobiqBoshTarkib.KUTILMOQDA) kutilmoqda.size else null, q.kod == faol) { onTepa(q.kod) }
            }
        }
        if (chiplar.size > 1) Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            chiplar.forEach { ch -> AChip(st(ch.nom), ch.kod == chip) { chip = ch.kod } }
        }
        LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
            if (korinadi.isEmpty()) item {
                Text(
                    when { suhbat.natija == QSuhbatHolat.Yuklanmoqda && obyektlar.isEmpty() -> st("Yuklanmoqda…"); qatorlar.isEmpty() && soz.isBlank() -> st("Hali obyekt ham, suhbat ham yo‘q. Boshlash uchun tanlang."); else -> st("Hech narsa topilmadi.") },
                    Modifier.fillMaxWidth().padding(16.dp), style = aMatn(QobiqMavzu.F13), color = c.textDim,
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

/** «Bugun» (right pane of Bosh): the shared ui-common [QBugunOyna] fed from the shared model; [qoshimcha] = the app's own today block below them. */
@Composable
fun BugunOyna(
    obyektSoni: Int, top: QobiqTop, oqilmagan: Int, oxirgi: List<QobiqBoshTarkib.Oxirgi>, tezAmallar: List<QobiqBoshTarkib.TezAmal>, qoshish: List<QobiqNav.Qoshish>,
    onKutilmoqda: () -> Unit, onKarta: (KutilmoqdaKarta) -> Unit, onOxirgi: (QobiqBoshTarkib.Oxirgi) -> Unit, onNishon: (QobiqNishon, String) -> Unit,
    qoshimcha: (@Composable () -> Unit)? = null,
) {
    val tayyor = top.kutHolat == QSuhbatHolat.Tayyor
    val holat = QobiqBoshTarkib.holat(obyektSoni, if (tayyor) top.kutilmoqda.size else null, top.kutilmoqda.count { it.kechikkan }, oqilmagan).map { it.ui() }
    val kartalar = top.kutilmoqda.associateBy { "${it.manbaJadval}:${it.manbaId}" }
    val tez = tezAmallar.map { QTezAmal("t:" + it.kalit, st(it.nom), true) } + qoshish.map { QTezAmal("q:" + it.kod, st(it.nom), false) }
    QBugunOyna(
        tr, holat, top.kutilmoqda.map { it.ui() }, top.kutHolat, oxirgi.map { QOxirgi(it.tur, it.kalit, it.nom, it.tur == QobiqBoshTarkib.OBYEKT) }, tez,
        onHolat = { onKutilmoqda() }, onKarta = { k -> kartalar[k.kalit]?.let(onKarta) }, onKutYangila = top.yangila,
        onOxirgi = { x -> onOxirgi(QobiqBoshTarkib.Oxirgi(x.tur, x.kalit, x.nom)) },
        onTezAmal = { a ->
            tezAmallar.firstOrNull { "t:" + it.kalit == a.kalit }?.let { onNishon(it.nishon, a.nom) }
            qoshish.firstOrNull { "q:" + it.kod == a.kalit }?.let { onNishon(it.nishon, a.nom) }
        },
        maxEn = QobiqMavzu.BUGUN_MAX, kutilmoqdaKorinadi = QobiqBoshTarkib.KUTILMOQDA_KORINADI, oxirgiKorinadi = QobiqBoshTarkib.OXIRGI_KORINADI, qoshimcha = qoshimcha,
    )
}

/** «Sizdan kutilmoqda» (right pane, site `KutilmoqdaOyna`): the shared ui-common [QKutilmoqdaOyna]. */
@Composable
fun KutilmoqdaOyna(top: QobiqTop, onKarta: (KutilmoqdaKarta) -> Unit) {
    val kartalar = top.kutilmoqda.associateBy { "${it.manbaJadval}:${it.manbaId}" }
    QKutilmoqdaOyna(tr, top.kutilmoqda.map { it.ui() }, top.kutHolat, { k -> kartalar[k.kalit]?.let(onKarta) }, top.yangila)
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
                if (soz.isEmpty()) Text(st("Qidirish"), style = aMatn(QobiqMavzu.F13), color = c.textDim)
                BasicTextField(soz, { soz = it }, Modifier.fillMaxWidth(), singleLine = true, textStyle = aMatn(QobiqMavzu.F13).copy(color = c.text), cursorBrush = SolidColor(c.accent))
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
                    Modifier.fillMaxWidth().padding(16.dp), style = aMatn(QobiqMavzu.F13), color = c.textDim,
                )
            }
            items(qatorlar, key = { it.kalit }) { k -> val id = k.kalit.removePrefix("c:"); RoyxatQator(k, id == tanlangan, 0, null, null) { onChat(id, k.nom) } }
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

/** A card of Asboblar (catalogue tool or a «Boshqa» screen): tinted icon, name, description, «Keyin» pill when not built yet. */
@Composable
private fun AsbobKarta(ikon: String, fon: Color, old: Color, nom: String, tavsif: String?, keyin: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val c = Q.colors
    Row(
        modifier.heightIn(min = 68.dp).alpha(if (keyin) 0.7f else 1f).clip(RoundedCornerShape(QobiqMavzu.R12.dp)).background(c.surface).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QobiqMavzu.R12.dp))
            .let { if (keyin) it else it.clickable(onClick = onClick) }.padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(44.dp).background(fon, RoundedCornerShape(QobiqMavzu.R12.dp)), contentAlignment = Alignment.Center) { Icon(QobiqIkon.nom(ikon), null, Modifier.size(21.dp), tint = old) }
        Column(Modifier.weight(1f)) {
            Text(nom, style = aMatn(QobiqMavzu.F15, FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (tavsif != null) Text(tavsif, style = aMatn(QobiqMavzu.F13), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (keyin) Box(Modifier.background(c.surface3, CircleShape).padding(horizontal = 8.dp, vertical = 2.dp)) { Text(st("Keyin"), style = aMatn(QobiqMavzu.F12, FontWeight.SemiBold), color = c.textDim) }
    }
}

/**
 * «Asboblar» as on the site: title, count and search on one line, group chips, «Oxirgi ishlatilganlar», then per group a heading and cards (3 / 2 / 1
 * columns). The last group «Boshqa» is the SAME derived rule as Android ([QobiqNav.boshqa]: own screens − catalogue tools − the shell's own places);
 * it is drawn only when non-empty. [boshqa] = (screen id, name) of those screens.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AsboblarBolim(oxirgi: List<QobiqBoshTarkib.Oxirgi>, boshqa: List<Pair<String, String>>, onAsbob: (AsbobTavsif) -> Unit, onEkran: (String) -> Unit) {
    val c = Q.colors
    val til = I18n.lang
    var guruh by remember { mutableStateOf(QobiqNav.HAMMASI) }
    var soz by remember { mutableStateOf("") }
    val korinadi = remember(guruh, soz, til) { QobiqNav.katalog(AsbobKatalog.asboblar, guruh, soz, tr) }
    val boshqaKorinadi = boshqa.filter { (guruh == QobiqNav.HAMMASI || guruh == QobiqNav.BOSHQA_GURUH.id) && (soz.isBlank() || it.second.contains(soz.trim(), ignoreCase = true)) }
    val oxirgilar = remember(oxirgi) { oxirgi.filter { it.tur == QobiqBoshTarkib.ASBOB }.mapNotNull { x -> AsbobKatalog.asboblar.firstOrNull { it.id == x.kalit } }.take(4) }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val ustun = when { maxWidth >= 900.dp -> 3; maxWidth >= 560.dp -> 2; else -> 1 }
        Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
            Column(Modifier.widthIn(max = QobiqMavzu.ASBOBLAR_MAX.dp).fillMaxWidth().padding(24.dp)) {
                Row(Modifier.fillMaxWidth().padding(bottom = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(st("Asboblar"), style = aMatn(QobiqMavzu.F24, FontWeight.Bold), color = c.text)
                    Text(QobiqIlova.reestr.asbobKatalog.asboblar.size.toString(), style = aMatn(QobiqMavzu.F13), color = c.textDim)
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
                    AChip(st("Hammasi"), guruh == QobiqNav.HAMMASI) { guruh = QobiqNav.HAMMASI }
                    AsbobKatalog.guruhlar.forEach { g -> AChip(AsbobKatalog.guruhNomi(g, til), guruh == g.id) { guruh = g.id } }
                    if (boshqa.isNotEmpty()) AChip(st(QobiqNav.BOSHQA_GURUH.nom), guruh == QobiqNav.BOSHQA_GURUH.id) { guruh = QobiqNav.BOSHQA_GURUH.id }
                }
                if (oxirgilar.isNotEmpty() && guruh == QobiqNav.HAMMASI && soz.isBlank()) Bolak(st("Oxirgi ishlatilganlar")) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        oxirgilar.forEach { a ->
                            Box(Modifier.clip(CircleShape).background(c.surface).border(BorderStroke(1.dp, c.border), CircleShape).clickable { onAsbob(a) }.padding(horizontal = 14.dp, vertical = 8.dp)) {
                                Text(AsbobKatalog.nomi(a, til), style = aMatn(QobiqMavzu.F13, FontWeight.Medium), color = c.text, maxLines = 1)
                            }
                        }
                    }
                }
                if (korinadi.isEmpty() && boshqaKorinadi.isEmpty()) Text(st("Hech narsa topilmadi."), style = aMatn(QobiqMavzu.F15), color = c.textDim)
                val guruhUi: @Composable (String, String, String, Int, List<@Composable (Modifier) -> Unit>) -> Unit = { ikon, rang, nom, son, kartalar ->
                    val (fon, old) = asbobRang(rang)
                    Column(Modifier.fillMaxWidth().padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Box(Modifier.size(28.dp).background(fon, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) { Icon(QobiqIkon.nom(ikon), null, Modifier.size(16.dp), tint = old) }
                            Text(nom, style = aMatn(QobiqMavzu.F15, FontWeight.SemiBold), color = c.text)
                            Text(son.toString(), style = aMatn(QobiqMavzu.F13), color = c.textDim)
                        }
                        kartalar.chunked(ustun).forEach { qator ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                qator.forEach { k -> k(Modifier.weight(1f)) }
                                repeat(ustun - qator.size) { Spacer(Modifier.weight(1f)) }
                            }
                        }
                    }
                }
                korinadi.forEach { (g, asboblar) ->
                    val (fon, old) = asbobRang(g.rang)
                    guruhUi(g.ikon, g.rang, AsbobKatalog.guruhNomi(g, til), asboblar.size, asboblar.map { a ->
                        @Composable { m: Modifier ->
                            AsbobKarta(a.ikon, fon, old, AsbobKatalog.nomi(a, til), AsbobKatalog.tavsifi(a, til), QobiqNav.asbobNishoni(a, Mod.ids, QobiqPlatforma.WINDOWS) == QobiqNishon.Yoq, m) { onAsbob(a) }
                        }
                    })
                }
                if (boshqaKorinadi.isNotEmpty()) {
                    val g = QobiqNav.BOSHQA_GURUH
                    val (fon, old) = asbobRang(g.rang)
                    guruhUi(g.ikon, g.rang, st(g.nom), boshqaKorinadi.size, boshqaKorinadi.map { (id, nom) ->
                        @Composable { m: Modifier -> AsbobKarta(g.ikon, fon, old, nom, null, false, m) { onEkran(id) } }
                    })
                }
            }
        }
    }
}

/**
 * «Men» / settings layer (site `/q/men`): the registry's parts on the left, the chosen part on the right. What a part opens is the shared rule
 * ([QobiqNav.menAmal] for Windows): an own screen ([nativ]) or the site page in the same pane ([veb]) — the same list and rule as the Android Men tab.
 */
@Composable
fun MenBolim(
    sarlavha: String, bolimlar: List<QobiqSozlamaBolim>, tanlangan: String?, onTanla: (String) -> Unit,
    nativ: @Composable (String) -> Unit, veb: @Composable (QobiqSozlamaBolim, QobiqNishon.Veb) -> Unit,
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
            if (faol != null) when (val a = QobiqNav.menAmal(faol.kod, QobiqPlatforma.WINDOWS)) {
                is QobiqNav.MenAmal.Veb -> veb(faol, QobiqNishon.Veb(a.biletYol, SiteI18n.t(faol.nom, til)))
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
