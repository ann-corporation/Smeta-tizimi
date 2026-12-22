package uz.anncorp.qurai.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.text.font.FontStyle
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
 * Bitta suhbat oynasi — Android va Windows uchun BITTA komponent (saytdagi `SuhbatlarSahifa.tsx` ning o'ng qismi: sarlavha, xabarlar lentasi,
 * yozish maydoni). Ma'lumot `:shared` `core/suhbat/SuhbatXabarlar.kt` dan tayyor qiymat bo'lib keladi (bu modul :shared ni bilmaydi);
 * matnlar chaqiruvchida tarjima qilingan. Enter — yuborish, Shift+Enter — yangi qator (saytdagidek).
 */

enum class QXabarHolat { Yuborildi, Yuborilmoqda, Xato }

/** Lentadagi bitta xabar (chizishga tayyor). [muallif] — guruhda boshqalar xabari tepasidagi ism (1:1 va o'z xabarida null). */
data class QXabarUi(
    val kalit: String, val matn: String, val meniki: Boolean, val muallif: String?, val vaqt: String,
    val holat: QXabarHolat = QXabarHolat.Yuborildi, val ochirilgan: Boolean = false, val tahrirlangan: Boolean = false,
)

data class QSuhbatOynaMatn(
    val xabarYozing: String = "Xabar yozing…",
    val yuborish: String = "Yuborish",
    val orqaga: String = "Orqaga",
    val yangilash: String = "Yangilash",
    val eski: String = "Oldingi xabarlar",
    val bosh: String = "Hali xabar yo‘q. Birinchi bo‘lib yozing.",
    val xato: String = "Xabarlarni yuklab bo‘lmadi.",
    val oflayn: String = "Aloqa yo‘q: xabar yuborib bo‘lmaydi.",
    val yopiq: String = "Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.",
    val yuborilmoqda: String = "yuborilmoqda…",
    val yuborilmadi: String = "yuborilmadi",
    val qayta: String = "Qayta yuborish",
    val tahrirlangan: String = "tahrirlangan",
)

@Composable
fun QSuhbatOyna(
    sarlavha: String, guruh: Boolean, xabarlar: List<QXabarUi>, yuk: QSuhbatHolat, yana: Boolean, matnQiymat: String, onMatn: (String) -> Unit,
    onYubor: () -> Unit, yuborsaBoladi: Boolean, modifier: Modifier = Modifier, izoh: String? = null, matn: QSuhbatOynaMatn = QSuhbatOynaMatn(),
    onOrqaga: (() -> Unit)? = null, onYangila: (() -> Unit)? = null, onEski: (() -> Unit)? = null, onQayta: ((String) -> Unit)? = null,
    amallar: (@Composable () -> Unit)? = null,
) {
    val c = Q.colors
    val royxat = rememberLazyListState()
    val oxirgi = xabarlar.lastOrNull()?.kalit
    // Yangi xabar kelganda yoki yuborilganda lenta pastga (reverseLayout: 0-element — eng pastki).
    LaunchedEffect(oxirgi) { if (oxirgi != null) royxat.scrollToItem(0) }
    Column(modifier.fillMaxSize().background(c.bg)) {
        Row(Modifier.fillMaxWidth().background(c.surface).padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (onOrqaga != null) QIconButton(QIcons.ArrowLeft, matn.orqaga, onOrqaga)
            Box(Modifier.size(36.dp).background(c.accentSoft, CircleShape), contentAlignment = Alignment.Center) {
                if (guruh) Icon(QIcons.Users, null, Modifier.size(18.dp), tint = c.accentText)
                else Text(qAvatarHarflar(sarlavha), style = Q.type.labelLarge, fontWeight = FontWeight.SemiBold, color = c.accentText)
            }
            Column(Modifier.weight(1f)) {
                Text(sarlavha, style = Q.type.titleMedium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (izoh != null) Text(izoh, style = Q.type.bodySmall, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            amallar?.invoke()
            if (onYangila != null) QIconButton(QIcons.RefreshCw, matn.yangilash, onYangila)
        }
        QDivider()
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                yuk == QSuhbatHolat.Yuklanmoqda && xabarlar.isEmpty() -> QLoading()
                yuk == QSuhbatHolat.Yopiq -> Box(Modifier.padding(16.dp)) { QNote(matn.yopiq) }
                yuk == QSuhbatHolat.Xato && xabarlar.isEmpty() -> Box(Modifier.padding(16.dp)) { QError(matn.xato, onRetry = onYangila) }
                yuk == QSuhbatHolat.Oflayn && xabarlar.isEmpty() -> Box(Modifier.padding(16.dp)) { QNote(matn.oflayn, tone = QTone.Warn) }
                xabarlar.isEmpty() -> QEmpty(matn.bosh, icon = QIcons.MessageSquare)
                else -> LazyColumn(Modifier.fillMaxSize(), state = royxat, reverseLayout = true, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(xabarlar.asReversed(), key = { it.kalit }) { x -> XabarPufak(x, matn, onQayta) }
                    if (yana && onEski != null) item(key = "_eski") {
                        Box(Modifier.fillMaxWidth().padding(8.dp), contentAlignment = Alignment.Center) { QButton(matn.eski, onEski, kind = QButtonKind.Ghost, icon = QIcons.ChevronUp) }
                    }
                }
            }
        }
        if (yuk == QSuhbatHolat.Oflayn && xabarlar.isNotEmpty()) Box(Modifier.padding(horizontal = 12.dp, vertical = 4.dp)) { QNote(matn.oflayn, tone = QTone.Warn) }
        QDivider()
        Row(Modifier.fillMaxWidth().background(c.surface).padding(10.dp), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(
                matnQiymat, onMatn,
                Modifier.weight(1f).onPreviewKeyEvent { e ->
                    if (e.type == KeyEventType.KeyDown && e.key == Key.Enter && !e.isShiftPressed) { if (yuborsaBoladi) onYubor(); true } else false
                },
                placeholder = matn.xabarYozing, singleLine = false, maxLines = 6, enabled = yuk != QSuhbatHolat.Yopiq,
            )
            QButton(matn.yuborish, onYubor, kind = QButtonKind.Primary, icon = QIcons.Send, enabled = yuborsaBoladi)
        }
    }
}

@Composable
private fun XabarPufak(x: QXabarUi, matn: QSuhbatOynaMatn, onQayta: ((String) -> Unit)?) {
    val c = Q.colors
    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = if (x.meniki) Arrangement.End else Arrangement.Start) {
        Column(
            Modifier.widthIn(max = 560.dp).background(if (x.meniki) c.accentSoft else c.surface, RoundedCornerShape(12.dp)).padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            if (x.muallif != null) Text(x.muallif, style = Q.type.labelMedium, fontWeight = FontWeight.SemiBold, color = c.accentText, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(x.matn, style = Q.type.bodyMedium, color = if (x.ochirilgan) c.textMute else c.text, fontStyle = if (x.ochirilgan) FontStyle.Italic else FontStyle.Normal)
            Row(Modifier.heightIn(min = 16.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (x.tahrirlangan) Text(matn.tahrirlangan, style = Q.type.labelSmall, color = c.textMute)
                Text(x.vaqt, style = Q.type.labelSmall, color = c.textMute)
                when (x.holat) {
                    QXabarHolat.Yuborilmoqda -> Text(matn.yuborilmoqda, style = Q.type.labelSmall, color = c.textMute)
                    QXabarHolat.Xato -> Text(
                        matn.yuborilmadi + (if (onQayta != null) " · " + matn.qayta else ""), style = Q.type.labelSmall, color = c.danger,
                        modifier = if (onQayta != null) Modifier.clickable { onQayta(x.kalit) } else Modifier,
                    )
                    QXabarHolat.Yuborildi -> Unit
                }
            }
        }
    }
}
