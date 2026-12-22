package uz.anncorp.qurai.desktop

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QBalansChip
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.AsbobTavsif
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqBitimKabinet
import uz.anncorp.smeta.core.qobiq.QobiqBolim
import uz.anncorp.smeta.core.qobiq.QobiqQoshish

/*
 * The frame of the site's desktop `/q` (frontend/src/qobiq/QobiqShell.tsx + QobiqUstBar.tsx), drawn for Windows with the same measures:
 * a 56 dp header across the whole window (Q tile, workplace, search, balances, «+», profile), a 72 dp rail under it, and the content area.
 * This file only DRAWS; what is shown comes from [QobiqYol] (registry). Texts are the site's own (`SiteI18n`, key = the Uzbek text of the site).
 */

/** Site text in the app language (key = the site's Uzbek string, same dictionary as `/q`). */
fun st(kalit: String, vararg p: Pair<String, Any>): String = SiteI18n.t(kalit, I18n.lang, p.toMap())

@Composable
fun QobiqRamka(ustbar: @Composable RowScope.() -> Unit, rels: @Composable () -> Unit, pastki: (@Composable () -> Unit)?, content: @Composable () -> Unit) {
    val c = Q.colors
    Column(Modifier.fillMaxSize().background(c.bg)) {
        Row(
            Modifier.fillMaxWidth().height(QobiqMavzu.USTBAR.dp).background(c.surface).padding(horizontal = if (Q.layout.wide) 16.dp else 12.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(if (Q.layout.wide) 12.dp else 8.dp), content = ustbar,
        )
        QDivider()
        Row(Modifier.weight(1f).fillMaxWidth()) {
            if (pastki == null) rels()
            Box(Modifier.weight(1f).fillMaxHeight()) { content() }
        }
        if (pastki != null) { QDivider(); pastki() }
    }
}

/** Rail (`data-testid="qobiq-rels"`): 72 dp, cells 64x56 with radius 12, icon 22 over a 12 sp label; the chosen one on accent-soft. [yotiq] = the phone-width bottom row. */
@Composable
fun QobiqRels(bolimlar: List<QobiqBolim>, faol: String, boshSoni: Int, yotiq: Boolean, onTanla: (String) -> Unit) {
    val c = Q.colors
    val katak: @Composable (QobiqBolim, Modifier) -> Unit = { b, m ->
        val tanlangan = b.kod == faol
        Column(
            m.heightIn(min = 56.dp).clip(RoundedCornerShape(QobiqMavzu.R12.dp)).background(if (tanlangan && !yotiq) c.accentSoft else androidx.compose.ui.graphics.Color.Transparent).clickable { onTanla(b.kod) },
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
        ) {
            Box {
                Icon(QobiqIkon.nom(b.belgi, QIcons.House), null, Modifier.size(22.dp), tint = if (tanlangan) c.accentText else c.textDim)
                if (b.kod == "bosh" && boshSoni > 0) Box(
                    Modifier.align(Alignment.TopEnd).offset(x = 12.dp, y = (-7).dp).widthIn(min = 18.dp).height(18.dp).background(c.accent, CircleShape).border(BorderStroke(2.dp, c.surface), CircleShape).padding(horizontal = 5.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(if (boshSoni > 99) "99+" else boshSoni.toString(), style = aMatn(11, FontWeight.Bold), color = c.onAccent, maxLines = 1) }
            }
            Text(QobiqYol.nomi(b, I18n.lang), style = aMatn(QobiqMavzu.F12, if (tanlangan) FontWeight.SemiBold else FontWeight.Normal), color = if (tanlangan) c.accentText else c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
    if (yotiq) Row(Modifier.fillMaxWidth().background(c.surface)) { bolimlar.filter { it.tabbar }.forEach { b -> katak(b, Modifier.weight(1f)) } }
    else Row(Modifier.fillMaxHeight()) {
        Column(Modifier.width(QobiqMavzu.RELS.dp).fillMaxHeight().background(c.surface).verticalScroll(rememberScrollState()).padding(vertical = 8.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            bolimlar.forEach { b -> katak(b, Modifier.width(64.dp)) }
        }
        Box(Modifier.width(1.dp).fillMaxHeight().background(c.border))
    }
}

/** The «Q» tile of the header (site: 32 px, radius 10, accent). */
@Composable
fun QBelgi() = Box(Modifier.size(32.dp).background(Q.colors.accent, RoundedCornerShape(QobiqMavzu.R10.dp)), contentAlignment = Alignment.Center) {
    Text("Q", style = aMatn(QobiqMavzu.F15, FontWeight.ExtraBold), color = Q.colors.onAccent)
}

/** Workplace picker (`IshJoyiTanlagich`): borderless, 13 sp semibold; SINOV workplaces hidden unless chosen (the shared rule). */
@Composable
fun IshJoyiTanlagich(joylar: List<Workplace>, joriy: Workplace?, onTanla: (Workplace) -> Unit) {
    val c = Q.colors
    var ochiq by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.height(40.dp).clip(RoundedCornerShape(QobiqMavzu.R10.dp)).clickable(enabled = joylar.isNotEmpty()) { ochiq = true }.padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(joriy?.nom?.ifBlank { null } ?: st("— kompaniyani tanlang —"), Modifier.widthIn(max = if (Q.layout.wide) 240.dp else 120.dp), style = aMatn(QobiqMavzu.F13, FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Icon(QIcons.ChevronDown, null, Modifier.size(14.dp), tint = c.textDim)
        }
        DropdownMenu(ochiq, { ochiq = false }) {
            joylar.forEach { j ->
                DropdownMenuItem(
                    text = { Text(j.nom.ifBlank { st("Kompaniya") }, style = aMatn(14, if (j.companyId == joriy?.companyId) FontWeight.SemiBold else FontWeight.Normal), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    onClick = { ochiq = false; onTanla(j) },
                )
            }
        }
    }
}

/**
 * Header search (`QobiqQidiruv`): a real input, 40 dp, surface-2, max 512 dp; results drop under it in groups, exactly while it has focus and text.
 * The same text filters the Bosh list (the caller owns [soz]). Enter opens the first result, Escape closes.
 */
@Composable
fun QobiqQidiruvMaydon(
    soz: String, onSoz: (String) -> Unit, natija: QobiqYol.Qidiruv, fokus: FocusRequester, modifier: Modifier = Modifier,
    onObyekt: (Long) -> Unit, onAsbob: (AsbobTavsif) -> Unit, onBitim: (QobiqBitimKabinet) -> Unit, onSozlama: (QobiqYol.SozlamaTopildi) -> Unit,
) {
    val c = Q.colors
    val til = I18n.lang
    val fm = LocalFocusManager.current
    var fokusda by remember { mutableStateOf(false) }
    var olcham by remember { mutableStateOf(IntSize.Zero) }
    fun yop() { fm.clearFocus() }
    fun birinchi(): Boolean {
        natija.obyektlar.firstOrNull()?.let { onObyekt(it.first); return true }
        natija.asboblar.firstOrNull()?.let { onAsbob(it); return true }
        natija.bitimlar.firstOrNull()?.let { onBitim(it); return true }
        natija.sozlamalar.firstOrNull()?.let { onSozlama(it); return true }
        return false
    }
    Box(Modifier.widthIn(max = QobiqMavzu.QIDIRUV_MAX.dp).then(modifier).onSizeChanged { olcham = it }) {
        Row(
            Modifier.fillMaxWidth().height(40.dp).background(if (fokusda) c.surface else c.surface2, RoundedCornerShape(QobiqMavzu.R10.dp))
                .border(BorderStroke(1.dp, if (fokusda) c.accent else androidx.compose.ui.graphics.Color.Transparent), RoundedCornerShape(QobiqMavzu.R10.dp)).padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(QIcons.Search, null, Modifier.size(16.dp), tint = c.textDim)
            Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                if (soz.isEmpty()) Text(st("Obyekt, suhbat, asbob"), style = aMatn(QobiqMavzu.F13), color = c.textDim, maxLines = 1)
                BasicTextField(
                    soz, onSoz, Modifier.fillMaxWidth().focusRequester(fokus).onFocusChanged { fokusda = it.isFocused }.onPreviewKeyEvent { e ->
                        if (e.type != KeyEventType.KeyDown) false
                        else when (e.key) { Key.Escape -> { yop(); true }; Key.Enter -> { if (birinchi()) yop(); true }; else -> false }
                    },
                    singleLine = true, textStyle = aMatn(QobiqMavzu.F13).copy(color = c.text), cursorBrush = SolidColor(c.accent),
                )
            }
            if (Q.layout.wide && soz.isEmpty()) Text("Ctrl K", style = aMatn(11), color = c.textDim)
        }
        if (fokusda && soz.isNotBlank()) Popup(offset = IntOffset(0, olcham.height + 4), onDismissRequest = { yop() }, properties = PopupProperties(focusable = false)) {
            val sarlavha: @Composable (String) -> Unit = { Text(it.uppercase(), Modifier.padding(start = 12.dp, top = 8.dp, end = 12.dp), style = aMatn(QobiqMavzu.F12, FontWeight.SemiBold), color = c.textDim) }
            val qator: @Composable (String, String?, () -> Unit) -> Unit = { nom, izoh, bos ->
                Row(Modifier.fillMaxWidth().clickable { bos(); yop() }.padding(horizontal = 12.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(nom, style = aMatn(14), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (izoh != null) Text("· $izoh", style = aMatn(14), color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            Column(
                Modifier.width(with(androidx.compose.ui.platform.LocalDensity.current) { olcham.width.toDp() }).heightIn(max = 480.dp).background(c.surface, RoundedCornerShape(QobiqMavzu.R12.dp))
                    .border(BorderStroke(1.dp, c.border), RoundedCornerShape(QobiqMavzu.R12.dp)).clip(RoundedCornerShape(QobiqMavzu.R12.dp)).verticalScroll(rememberScrollState()).padding(bottom = 4.dp),
            ) {
                if (natija.bosh) Text(st("Hech narsa topilmadi."), Modifier.padding(12.dp), style = aMatn(14), color = c.textDim)
                if (natija.obyektlar.isNotEmpty()) sarlavha(st("Obyektlar"))
                natija.obyektlar.forEach { (id, nom) -> qator(nom, null) { onObyekt(id) } }
                if (natija.asboblar.isNotEmpty()) sarlavha(st("Asboblar"))
                natija.asboblar.forEach { a -> qator(AsbobKatalog.nomi(a, til), AsbobKatalog.guruhNomi(AsbobKatalog.guruhlar.first { it.id == a.guruh }, til)) { onAsbob(a) } }
                if (natija.bitimlar.isNotEmpty()) sarlavha(st(QobiqBitim.GURUH_NOMI))
                natija.bitimlar.forEach { b -> qator(SiteI18n.t(b.nom, til), null) { onBitim(b) } }
                if (natija.sozlamalar.isNotEmpty()) sarlavha(st("Sozlamalar"))
                natija.sozlamalar.forEach { s -> qator(SiteI18n.t(s.bolim.nom, til), st(if (s.qatlam == QobiqYol.MEN) "Men" else "Kompaniya")) { onSozlama(s) } }
            }
        }
    }
}

/** Two balances in ONE bordered block (`qobiq-balanslar`): label 11 sp semibold uppercase over a 15 sp bold number; the payer on accent-soft. */
@Composable
fun QobiqBalanslarUi(men: QBalansChip, kompaniya: QBalansChip?, onClick: () -> Unit) {
    val c = Q.colors
    val katak: @Composable (QBalansChip) -> Unit = { b ->
        Column(Modifier.fillMaxHeight().background(if (b.tolaydi) c.accentSoft else androidx.compose.ui.graphics.Color.Transparent).clickable(onClick = onClick).padding(horizontal = 12.dp), verticalArrangement = Arrangement.Center) {
            Text(b.nom.uppercase(), style = aMatn(11, FontWeight.SemiBold), color = if (b.tolaydi) c.accentText else c.textDim, maxLines = 1)
            Text(b.qiymat, style = aMatn(QobiqMavzu.F15, FontWeight.Bold), color = c.text, maxLines = 1)
        }
    }
    Row(Modifier.height(40.dp).width(IntrinsicSize.Max).clip(RoundedCornerShape(QobiqMavzu.R10.dp)).border(BorderStroke(1.dp, c.border), RoundedCornerShape(QobiqMavzu.R10.dp))) {
        katak(men)
        if (kompaniya != null) { Box(Modifier.width(1.dp).fillMaxHeight().background(c.border)); katak(kompaniya) }
    }
}

/** «+» (`qobiq-qosh`): round 40 dp accent button, menu of the registry's `qoshish` rows. */
@Composable
fun QoshTugma(bandlar: List<QobiqQoshish>, onTanla: (QobiqQoshish) -> Unit) {
    val c = Q.colors
    var ochiq by remember { mutableStateOf(false) }
    Box {
        Box(Modifier.size(40.dp).clip(CircleShape).background(c.accent).clickable { ochiq = true }, contentAlignment = Alignment.Center) { Icon(QIcons.Plus, st("Yangi"), Modifier.size(20.dp), tint = c.onAccent) }
        DropdownMenu(ochiq, { ochiq = false }) {
            bandlar.forEach { b -> DropdownMenuItem(text = { Text(st(b.nom), style = aMatn(14), color = c.text) }, onClick = { ochiq = false; onTanla(b) }) }
        }
    }
}

/** Profile (`qobiq-profil`): round 36 dp avatar with initials; menu = the registry's settings layers this user may open + sign out. */
@Composable
fun ProfilTugma(harflar: String, menyu: List<QobiqBolim>, onBolim: (String) -> Unit, onChiqish: () -> Unit) {
    val c = Q.colors
    var ochiq by remember { mutableStateOf(false) }
    Box {
        Box(Modifier.size(36.dp).clip(CircleShape).background(c.accentSoft).border(BorderStroke(1.dp, c.border), CircleShape).clickable { ochiq = true }, contentAlignment = Alignment.Center) {
            Text(harflar, style = aMatn(QobiqMavzu.F13, FontWeight.Bold), color = c.accentText, maxLines = 1)
        }
        DropdownMenu(ochiq, { ochiq = false }) {
            menyu.forEach { b ->
                DropdownMenuItem(
                    text = { Text(QobiqYol.nomi(b, I18n.lang), style = aMatn(14), color = c.text) },
                    leadingIcon = { Icon(QobiqIkon.nom(b.belgi), null, Modifier.size(16.dp), tint = c.textDim) },
                    onClick = { ochiq = false; onBolim(b.kod) },
                )
            }
            DropdownMenuItem(text = { Text(st("Tizimdan chiqish"), style = aMatn(14), color = c.danger) }, onClick = { ochiq = false; onChiqish() })
        }
    }
}

/** Thin header of an opened page (site `AsbobYoli` / NativOyna): back arrow, title, actions on the right (object picker). */
@Composable
fun PaneSarlavha(nom: String, onOrqaga: (() -> Unit)?, amallar: @Composable RowScope.() -> Unit = {}) {
    val c = Q.colors
    Column(Modifier.fillMaxWidth().background(c.surface)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 52.dp).padding(horizontal = 8.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (onOrqaga != null) Box(Modifier.size(36.dp).clip(RoundedCornerShape(6.dp)).clickable(onClick = onOrqaga), contentAlignment = Alignment.Center) { Icon(QIcons.ArrowLeft, st("Orqaga"), Modifier.size(18.dp), tint = c.text) }
            else Spacer(Modifier.width(4.dp))
            Text(nom, style = aMatn(QobiqMavzu.F15, FontWeight.Medium), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.weight(1f))
            amallar()
        }
        QDivider()
    }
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
        Text(sarlavha, style = aMatn(QobiqMavzu.F15, FontWeight.SemiBold), color = c.text, textAlign = TextAlign.Center)
        if (matn != null) Text(matn, Modifier.widthIn(max = 320.dp), style = aMatn(QobiqMavzu.F13), color = c.textDim, textAlign = TextAlign.Center)
        amal?.invoke()
    }
}

/** Accent button of the shell (`rounded-[10px] bg-accent ... text-on-accent`). */
@Composable
fun ATugma(matn: String, onClick: () -> Unit, modifier: Modifier = Modifier, asosiy: Boolean = true) {
    val c = Q.colors
    Box(
        modifier.clip(RoundedCornerShape(QobiqMavzu.R10.dp)).background(if (asosiy) c.accent else androidx.compose.ui.graphics.Color.Transparent)
            .border(BorderStroke(1.dp, if (asosiy) c.accent else c.border), RoundedCornerShape(QobiqMavzu.R10.dp)).clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) { Text(matn, style = aMatn(QobiqMavzu.F15, if (asosiy) FontWeight.SemiBold else FontWeight.Medium), color = if (asosiy) c.onAccent else c.text, maxLines = 1) }
}

/** Chip of the shell (`h-9 rounded-full`): chosen = accent, otherwise bordered surface. */
@Composable
fun AChip(matn: String, tanlangan: Boolean, onClick: () -> Unit) {
    val c = Q.colors
    Box(
        Modifier.height(36.dp).clip(CircleShape).background(if (tanlangan) c.accent else c.surface).border(BorderStroke(1.dp, if (tanlangan) c.accent else c.border), CircleShape).clickable(onClick = onClick).padding(horizontal = 14.dp),
        contentAlignment = Alignment.Center,
    ) { Text(matn, style = aMatn(QobiqMavzu.F13, FontWeight.Medium), color = if (tanlangan) c.onAccent else c.text, maxLines = 1) }
}

/**
 * A page that has no own screen yet, INSIDE the shell (same header, rail and pane header as every other page): the app has no browser engine,
 * so the page itself is shown by the site. The button opens it signed in through the existing one-time ticket ([openWebSigned]); nothing is stored.
 */
@Composable
fun VebOyna(sv: Services, n: QobiqYol.Nishon.Veb, nom: String) {
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        BoshHolat(
            QIcons.LayoutDashboard, nom, st("Bu bo'lim saytda ochiladi (kirishingiz saqlanadi)"), Modifier.widthIn(max = 520.dp),
            amal = {
                ATugma(st("Saytda ochish"), { scope.launch { openWebSigned(sv, n.bilet, n.veb) } })
                Text(BuildInfo.API_BASE.removePrefix("https://").trimEnd('/') + n.veb, style = aMatn(QobiqMavzu.F12), color = Q.colors.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
            },
        )
    }
}
