package uz.anncorp.qurai.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import uz.anncorp.qurai.ui.menyu.qQol
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QIconButton
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q

/*
 * BITIM ekrani (Windows + Android uchun BITTA komponent): saytdagi `frontend/src/qobiq/bitim/BitimBolim.tsx` (ro'yxat, tur chiplari) va `BitimChat.tsx`
 * (qadalgan sarlavha, zanjir-karta lentasi, yozish qatori, tablar). Bu modul :shared ni bilmaydi: ma'lumot tayyor matn va bayroq bo'lib keladi
 * (`core/bitim/Bitim*` hisoblaydi, chaqiruvchi tarjima qiladi). Summa faqat serverdan kelgan tayyor matn: bu yerda hech narsa hisoblanmaydi.
 */

/** Ro'yxat qatori: [qadam] — joriy qadam nomi (bo'lsa), [sub] — «tur · rol · qarshi tomon», [obyektlar] — obyekt nomlari. */
data class QBitimQator(val id: Long, val harf: String, val nom: String, val sub: String, val obyektlar: String?, val qadam: String?)
data class QBitimTomon(val matn: String, val ozimiz: Boolean)
/** [holat]: 0 kutilmoqda, 1 joriy, 2 bajarildi. */
data class QBitimQadam(val nom: String, val holat: Int)
data class QBitimSarlavhaUi(val nom: String, val sub: String, val tomonlar: List<QBitimTomon>, val shartnoma: String?, val summa: String?, val qadamlar: List<QBitimQadam>)
data class QBitimTabUi(val kod: String, val nom: String)

/** Lentadagi bitta karta (zanjir: [javoblar] ota-karta ostida). [ajratgich] — yangi qadam boshlanganda qadam nomi. */
data class QBitimKartaUi(
    val id: Long, val ajratgich: String?, val muallif: String?, val mening: Boolean, val belgi: String?, val sarlavha: String, val matn: String?,
    val oddiy: Boolean, val bajarildi: String?, val kutilmoqda: String?, val javoblar: List<String>,
    val imzolash: Boolean, val korildi: Boolean, val javobYozish: Boolean, val vaqt: String,
)

/** Yuklash holati (tafsilot / lenta). */
enum class QBitimYuk { Yuklanmoqda, Tayyor, Oflayn, Yopiq, Xato }

data class QBitimMatn(
    val sarlavha: String = "Bitimlar", val yangilash: String = "Yangilash", val bosh: String = "Bu yerda siz tomon bo‘lgan bitim hali yo‘q",
    val oflayn: String = "Oflayn: bitimlar yuklanmadi", val xato: String = "Bitimlarni yuklab bo‘lmadi", val qayta: String = "Qayta urinish", val yuklanmoqda: String = "Yuklanmoqda…",
    val orqaga: String = "Orqaga", val tomonlar: String = "Tomonlar", val suhbat: String = "Suhbat", val filtrOlib: String = "Filtrni olib tashlash",
    val imzolash: String = "Imzolash", val korildi: String = "Ko‘rdim", val javobYozish: String = "Javob yozish", val xabarYozing: String = "Xabar yozing…",
    val yuborish: String = "Yuborish", val javobYozilmoqda: String = "Javob yozilmoqda", val bekor: String = "Bekor",
    val yopiq: String = "Bu bitim sizga ko‘rinmaydi yoki topilmadi", val yopiqIzoh: String = "Faqat tomonlar bitim suhbatini ko‘radi.", val bitimlarga: String = "Bitimlarga qaytish",
    val lentaBosh: String = "Bu bitimda hali karta yo‘q. Birinchi xabar yoki hujjatni yuboring.", val lentaXato: String = "Suhbatni yuklab bo‘lmadi",
    val oflaynYozish: String = "Oflayn: yozib bo‘lmaydi. Aloqa tiklangach qayta urining.", val vebOch: String = "Veb‘da ochish", val ochish: String = "Ochish",
    val vebIzoh: String = "Bu sahifa hozircha veb‘da ochiladi (imzolangan holda).", val bitimTanlang: String = "Bitimni tanlang",
    val bitimTanlangIzoh: String = "Bitim: ikki tomon orasidagi suhbat. Kelishuv, ijro, topshirish-qabul va to‘lov bitta joyda.", val bitimBelgi: String = "Bitim",
)

private fun qadamBelgi(h: Int) = when (h) { 2 -> "●"; 1 -> "◐"; else -> "○" }

/** Keng ekranda: ro'yxat chapda (360dp), bitim o'ngda; tor ekranda: bitim tanlangan bo'lsa faqat u, aks holda ro'yxat. */
@Composable
fun QBitimOyna(tanlangan: Boolean, matn: QBitimMatn, royxat: @Composable () -> Unit, tafsilot: @Composable () -> Unit, modifier: Modifier = Modifier) {
    if (Q.layout.wide) {
        Row(modifier.fillMaxSize()) {
            Box(Modifier.width(360.dp).fillMaxHeight()) { royxat() }
            Box(Modifier.width(1.dp).fillMaxHeight().background(Q.colors.border))
            Box(Modifier.weight(1f).fillMaxHeight()) { if (tanlangan) tafsilot() else QEmpty(matn.bitimTanlang + "\n" + matn.bitimTanlangIzoh, icon = QIcons.FileSignature) }
        }
    } else Box(modifier.fillMaxSize()) { if (tanlangan) tafsilot() else royxat() }
}

@Composable
fun QBitimRoyxati(
    qatorlar: List<QBitimQator>, chiplar: List<Pair<String, String>>, chip: String, onChip: (String) -> Unit, tanlangan: Long?, onOch: (Long) -> Unit,
    holat: QSuhbatHolat, matn: QBitimMatn, onYangila: () -> Unit, kabinetNomi: String?, onKabinetOlib: () -> Unit, onOrqaga: (() -> Unit)? = null,
    /** Kabinet rejimida sahifaning o'zini ochish (native ekran yoki imzolangan veb): tugma matni va amali. */
    kabinetOchMatn: String? = null, onKabinetOch: (() -> Unit)? = null, modifier: Modifier = Modifier,
) {
    val c = Q.colors
    Column(modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (onOrqaga != null) QIconButton(QIcons.ArrowLeft, matn.orqaga, onOrqaga)
            Text(matn.sarlavha, Modifier.weight(1f), style = Q.type.titleMedium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            QIconButton(QIcons.RefreshCw, matn.yangilash, onYangila)
        }
        if (kabinetNomi != null) {
            Row(Modifier.fillMaxWidth().padding(horizontal = Q.layout.gutter, vertical = 4.dp).background(c.accentSoft, Q.shape.small).padding(start = 12.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(kabinetNomi, Modifier.weight(1f), style = Q.type.labelMedium, color = c.accentText, maxLines = 1, overflow = TextOverflow.Ellipsis)
                QIconButton(QIcons.X, matn.filtrOlib, onKabinetOlib, tint = c.accentText)
            }
            if (onKabinetOch != null && kabinetOchMatn != null) Box(Modifier.padding(horizontal = Q.layout.gutter, vertical = 2.dp)) {
                QButton(kabinetOchMatn, onKabinetOch, kind = QButtonKind.Secondary, icon = QIcons.ChevronRight, fill = true)
            }
        }
        FlowRow(Modifier.fillMaxWidth().padding(horizontal = Q.layout.gutter, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            chiplar.forEach { (kod, nom) ->
                val sel = kod == chip
                Text(
                    nom, Modifier.heightIn(min = 32.dp).background(if (sel) c.accent else c.surface2, CircleShape).clickable { onChip(kod) }.padding(horizontal = 12.dp, vertical = 6.dp),
                    style = Q.type.labelMedium, color = if (sel) c.onAccent else c.textDim, maxLines = 1,
                )
            }
        }
        QDivider()
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            when {
                holat == QSuhbatHolat.Yuklanmoqda && qatorlar.isEmpty() -> QLoading(text = matn.yuklanmoqda)
                holat == QSuhbatHolat.Oflayn && qatorlar.isEmpty() -> Box(Modifier.padding(Q.layout.gutter)) { QNote(matn.oflayn, tone = QTone.Warn) }
                holat == QSuhbatHolat.Xato && qatorlar.isEmpty() -> Box(Modifier.padding(Q.layout.gutter)) { QError(matn.xato, onRetry = onYangila) }
                qatorlar.isEmpty() -> QEmpty(matn.bosh, icon = QIcons.FileSignature)
                else -> {
                    if (holat == QSuhbatHolat.Oflayn) Box(Modifier.padding(horizontal = Q.layout.gutter, vertical = 6.dp)) { QNote(matn.oflayn, tone = QTone.Warn) }
                    qatorlar.forEachIndexed { i, q ->
                        QBitimQatorUi(q, q.id == tanlangan) { onOch(q.id) }
                        if (i < qatorlar.lastIndex) QDivider(Modifier.padding(start = 64.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun QBitimQatorUi(q: QBitimQator, faol: Boolean, onClick: () -> Unit) {
    val c = Q.colors
    val nusxa = uz.anncorp.qurai.ui.menyu.qNusxalovchi()
    uz.anncorp.qurai.ui.menyu.QMenyuli({ uz.anncorp.qurai.ui.menyu.qQatorBandlari(onClick, "${q.nom}\t${q.sub}", nusxa) }) {
    Row(
        Modifier.fillMaxWidth().background(if (faol) c.accentSoft else androidx.compose.ui.graphics.Color.Transparent).qQol().clickable(onClick = onClick).heightIn(min = 64.dp).padding(horizontal = Q.layout.gutter, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(40.dp).background(c.accentSoft, CircleShape), contentAlignment = Alignment.Center) { Text(q.harf, style = Q.type.titleMedium, color = c.accentText) }
        Column(Modifier.weight(1f)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(q.nom, Modifier.weight(1f), style = Q.type.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (q.qadam != null) Text(q.qadam, style = Q.type.labelSmall, color = c.accentText, maxLines = 1)
            }
            Text(q.sub, style = Q.type.bodySmall, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (q.obyektlar != null) Text(q.obyektlar, style = Q.type.labelSmall, color = c.textMute, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
    }
}

/** Qadalgan sarlavha: nom, tur · rol · holat, tomonlar, shartnoma (+ summa faqat server bersa), holat chizig'i. */
@Composable
fun QBitimSarlavha(s: QBitimSarlavhaUi, matn: QBitimMatn, onOrqaga: (() -> Unit)?) {
    val c = Q.colors
    Column(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            if (onOrqaga != null) QIconButton(QIcons.ArrowLeft, matn.orqaga, onOrqaga)
            Column(Modifier.weight(1f)) {
                Text(s.nom, style = Q.type.titleMedium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(s.sub, style = Q.type.bodySmall, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text(matn.bitimBelgi, Modifier.background(c.accentSoft, CircleShape).padding(horizontal = 8.dp, vertical = 2.dp), style = Q.type.labelSmall, color = c.accentText)
        }
        if (s.tomonlar.isNotEmpty()) FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            s.tomonlar.forEach { t ->
                Text(
                    t.matn, Modifier.background(if (t.ozimiz) c.accentSoft else c.surface2, CircleShape).border(BorderStroke(1.dp, if (t.ozimiz) c.accent else c.border), CircleShape).padding(horizontal = 10.dp, vertical = 2.dp),
                    style = Q.type.labelMedium, color = if (t.ozimiz) c.accentText else c.text,
                )
            }
        }
        if (s.shartnoma != null || s.summa != null) FlowRow(
            Modifier.fillMaxWidth().background(c.surface2, Q.shape.small).padding(horizontal = 10.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            if (s.shartnoma != null) Text(s.shartnoma, style = Q.type.labelMedium.copy(fontWeight = FontWeight.Medium), color = c.text)
            if (s.summa != null) Text(s.summa, style = Q.type.labelMedium, color = c.text)
        }
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            s.qadamlar.forEach { q ->
                Text(
                    "${qadamBelgi(q.holat)} ${q.nom}", style = Q.type.labelMedium.copy(fontWeight = if (q.holat == 1) FontWeight.Bold else FontWeight.Normal),
                    color = if (q.holat == 1) c.accentText else if (q.holat == 2) c.text else c.textDim,
                )
            }
        }
    }
}

@Composable
private fun QBitimKarta(k: QBitimKartaUi, band: Boolean, matn: QBitimMatn, onAmal: (Long, Boolean) -> Unit, onJavob: (Long) -> Unit) {
    val c = Q.colors
    if (k.ajratgich != null) Box(Modifier.fillMaxWidth().padding(vertical = 4.dp), contentAlignment = Alignment.Center) {
        Text(k.ajratgich, Modifier.background(c.surface2, CircleShape).padding(horizontal = 12.dp, vertical = 2.dp), style = Q.type.labelMedium.copy(fontWeight = FontWeight.SemiBold), color = c.textDim)
    }
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (k.mening) Arrangement.End else Arrangement.Start) {
        Column(
            Modifier.widthIn(max = 520.dp).fillMaxWidth(if (k.oddiy) 0.88f else 0.92f)
                .background(if (k.mening) c.accentSoft else c.surface, Q.shape.medium).border(BorderStroke(1.dp, if (k.mening) c.accent.copy(alpha = 0.3f) else c.border), Q.shape.medium).padding(10.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            if (k.muallif != null) Text(k.muallif, style = Q.type.labelMedium.copy(fontWeight = FontWeight.SemiBold), color = c.accentText)
            if (k.belgi != null) Text(k.belgi, style = Q.type.labelSmall, color = c.textDim)
            Text(if (k.oddiy && k.matn != null) k.matn else k.sarlavha, style = if (k.oddiy) Q.type.bodyMedium else Q.type.bodyMedium.copy(fontWeight = FontWeight.SemiBold), color = c.text)
            if (!k.oddiy && k.matn != null) Text(k.matn, style = Q.type.bodySmall, color = c.textDim)
            if (k.bajarildi != null) Text(k.bajarildi, style = Q.type.labelSmall, color = c.ok)
            if (k.kutilmoqda != null) Text(k.kutilmoqda, style = Q.type.labelSmall, color = c.warn)
            k.javoblar.forEach { j -> Text(j, Modifier.padding(start = 8.dp), style = Q.type.bodySmall, color = c.text) }
            if (k.imzolash || k.korildi || k.javobYozish) Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (k.imzolash) QButton(matn.imzolash, { onAmal(k.id, true) }, kind = QButtonKind.Primary, enabled = !band)
                if (k.korildi) QButton(matn.korildi, { onAmal(k.id, false) }, kind = QButtonKind.Primary, enabled = !band)
                if (k.javobYozish) QButton(matn.javobYozish, { onJavob(k.id) }, kind = QButtonKind.Secondary, enabled = !band)
            }
            Text(k.vaqt, Modifier.fillMaxWidth(), style = Q.type.labelSmall, color = c.textMute, textAlign = androidx.compose.ui.text.style.TextAlign.End)
        }
    }
}

/**
 * Bitim suhbati: sarlavha, tablar (Suhbat + kabinetlar), lenta + yozish qatori. [faolTab] `null` = Suhbat. Boshqa tab — shu sahifa alohida ekranga
 * (native) yoki imzolangan veb'ga ([onTabOch]) o'tadi: panelda tugma. Yozish faqat onlayn: [oflaynYozish] bo'lsa yuborilmaydi va aniq xabar chiqadi.
 */
@Composable
fun QBitimSuhbati(
    yuk: QBitimYuk, sarlavha: QBitimSarlavhaUi?, tablar: List<QBitimTabUi>, faolTab: String?, onTab: (String?) -> Unit, onTabOch: (String) -> Unit, tabNativ: Boolean,
    lentaYuk: QBitimYuk, kartalar: List<QBitimKartaUi>, band: Boolean, xato: String?, javobMatni: String?, onAmal: (Long, Boolean) -> Unit, onJavob: (Long) -> Unit,
    onJavobBekor: () -> Unit, onYoz: (String, (Boolean) -> Unit) -> Unit, matn: QBitimMatn, onOrqaga: (() -> Unit)?, onQayta: () -> Unit, modifier: Modifier = Modifier,
) {
    val c = Q.colors
    when (yuk) {
        QBitimYuk.Yopiq -> Column(modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            androidx.compose.material3.Icon(QIcons.Lock, null, Modifier.size(28.dp), tint = c.textDim)
            Text(matn.yopiq, style = Q.type.titleMedium, color = c.text)
            Text(matn.yopiqIzoh, style = Q.type.bodySmall, color = c.textDim)
            if (onOrqaga != null) QButton(matn.bitimlarga, onOrqaga, kind = QButtonKind.Secondary)
        }
        QBitimYuk.Yuklanmoqda -> Box(modifier.fillMaxSize()) { QLoading(text = matn.yuklanmoqda) }
        QBitimYuk.Oflayn, QBitimYuk.Xato -> Column(modifier.fillMaxSize().padding(Q.layout.gutter), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (onOrqaga != null) QIconButton(QIcons.ArrowLeft, matn.orqaga, onOrqaga)
            if (yuk == QBitimYuk.Oflayn) QNote(matn.oflayn, tone = QTone.Warn) else QError(matn.xato)
            QButton(matn.qayta, onQayta, kind = QButtonKind.Secondary, icon = QIcons.RefreshCw)
        }
        QBitimYuk.Tayyor -> Column(modifier.fillMaxSize()) {
            if (sarlavha != null) QBitimSarlavha(sarlavha, matn, onOrqaga)
            if (tablar.isNotEmpty()) {
                FlowRow(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 12.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    (listOf<QBitimTabUi?>(null) + tablar).forEach { t ->
                        val sel = t?.kod == faolTab
                        Text(
                            t?.nom ?: matn.suhbat, Modifier.heightIn(min = 32.dp).background(if (sel) c.accent else c.surface2, CircleShape).clickable { onTab(t?.kod) }.padding(horizontal = 12.dp, vertical = 6.dp),
                            style = Q.type.labelMedium, color = if (sel) c.onAccent else c.textDim, maxLines = 1,
                        )
                    }
                }
            }
            QDivider()
            val tab = tablar.firstOrNull { it.kod == faolTab }
            if (tab != null) Column(Modifier.weight(1f).fillMaxWidth().padding(Q.layout.gutter), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(tab.nom, style = Q.type.titleMedium, color = c.text)
                if (!tabNativ) QNote(matn.vebIzoh)
                QButton(if (tabNativ) matn.ochish else matn.vebOch, { onTabOch(tab.kod) }, kind = QButtonKind.Primary, icon = QIcons.ChevronRight)
            } else {
                val skrol = rememberScrollState()
                LaunchedEffect(kartalar.size) { skrol.scrollTo(skrol.maxValue) }
                Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(skrol).padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    when {
                        lentaYuk == QBitimYuk.Xato -> QError(matn.lentaXato, onRetry = onQayta)
                        lentaYuk == QBitimYuk.Oflayn && kartalar.isEmpty() -> QNote(matn.oflayn, tone = QTone.Warn)
                        lentaYuk == QBitimYuk.Yuklanmoqda && kartalar.isEmpty() -> QLoading(text = matn.yuklanmoqda)
                        kartalar.isEmpty() -> Text(matn.lentaBosh, style = Q.type.bodyMedium, color = c.textDim)
                        else -> kartalar.forEach { QBitimKarta(it, band, matn, onAmal, onJavob) }
                    }
                }
                QBitimYozish(band, xato, javobMatni, onJavobBekor, onYoz, matn)
            }
        }
    }
}

@Composable
private fun QBitimYozish(band: Boolean, xato: String?, javobMatni: String?, onJavobBekor: () -> Unit, onYoz: (String, (Boolean) -> Unit) -> Unit, matn: QBitimMatn) {
    val c = Q.colors
    var yoz by rememberSaveable { mutableStateOf("") }
    Column(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 12.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (xato != null) QNote(xato, tone = QTone.Warn)
        if (javobMatni != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(javobMatni, Modifier.weight(1f, fill = false), style = Q.type.labelMedium, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(matn.bekor, Modifier.clickable(onClick = onJavobBekor), style = Q.type.labelMedium, color = c.accentText)
        }
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(yoz, { if (it.length <= 4000) yoz = it }, Modifier.weight(1f), placeholder = matn.xabarYozing, singleLine = false, minLines = 1, maxLines = 5, enabled = !band)
            QButton("", { onYoz(yoz) { ok -> if (ok) yoz = "" } }, kind = QButtonKind.Primary, icon = QIcons.Send, enabled = !band && yoz.isNotBlank(), loading = band)
        }
    }
}
