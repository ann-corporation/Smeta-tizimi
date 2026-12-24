package uz.anncorp.qurai.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import uz.anncorp.qurai.ui.menyu.qQol
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QIconButton
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q

/*
 * Qobiq «Bosh» ro'yxati (suhbatlar + obyektlar) — Android va Windows uchun BITTA komponent: saytdagi `frontend/src/suhbat/SuhbatlarSahifa.tsx`
 * bosh rejimidagi qatorlar (avatar harflari, sarlavha, oxirgi xabar, vaqt, o'qilmaganlar nishoni). Ma'lumot `:shared` dagi
 * `core/suhbat/SuhbatRoyxat` dan tayyor qiymat bo'lib keladi (bu modul :shared ni bilmaydi), matnlar chaqiruvchida tarjima qilingan.
 */

/** Bitta qator. [obyekt] = qurilish obyekti (suhbat emas): avatar o'rnida bino belgisi, [korinish] — smeta holati. */
data class QSuhbatQator(
    val kalit: String, val nom: String, val korinish: String? = null, val vaqt: String? = null, val oqilmagan: Int = 0,
    val guruh: Boolean = false, val obyekt: Boolean = false,
)

enum class QSuhbatHolat { Yuklanmoqda, Tayyor, Oflayn, Yopiq, Xato }

/** Komponent matnlari (chaqiruvchi tarjima qiladi; sukut — o'zbekcha manba matn, saytdagidek). */
data class QSuhbatMatn(
    val sarlavha: String = "Mening ishim",
    val bosh: String = "Hali suhbat yo‘q. Yangi suhbat boshlang.",
    val oflayn: String = "Aloqa yo‘q: oxirgi yuklangan ro‘yxat.",
    val yopiq: String = "Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.",
    val xato: String = "Suhbatlarni yuklab bo‘lmadi.",
    val yangilash: String = "Yangilash",
    val yangi: String = "Yangi suhbat",
    val hammasi: (Int) -> String = { "Hammasi ($it)" },
    val kamroq: String = "Kamroq",
)

/** Avatar harflari: birinchi ikki so'zning bosh harfi (bitta so'z — bitta harf); harf yo'q — "?". */
fun qAvatarHarflar(nom: String): String {
    val sozlar = nom.trim().split(Regex("\\s+")).map { s -> s.firstOrNull { it.isLetterOrDigit() } }.filterNotNull()
    return sozlar.take(2).joinToString("") { it.uppercaseChar().toString() }.ifEmpty { "?" }
}

/** Yig'ilgan ro'yxat: [ochiq] bo'lmasa birinchi [qisqa] qator; [qisqa] dan bittagina ortiq bo'lsa hammasi (bitta qator uchun «Hammasi» tugmasi chiqmaydi). */
fun <T> qKorinadigan(qatorlar: List<T>, ochiq: Boolean, qisqa: Int): List<T> = if (ochiq || qatorlar.size <= qisqa + 1) qatorlar else qatorlar.take(qisqa)

/** Jami o'qilmaganlar: faqat suhbat qatorlari (obyekt nishoni — boshqa narsa). */
fun qJamiOqilmagan(qatorlar: List<QSuhbatQator>): Int = qatorlar.filter { !it.obyekt }.sumOf { it.oqilmagan.coerceAtLeast(0) }

/**
 * Ro'yxat bloki: sarlavha (jami o'qilmagan, «Yangilash», «Yangi suhbat»), holat (yuklanmoqda / oflayn / yopiq / xato / bo'sh) va qatorlar.
 * Yig'ilganda [qisqa] qator; ochilganda [maxBalandlik] ichida o'z aylantirishi bilan (ota sahifa — «Bugun» — pastda qoladi).
 */
@Composable
fun QSuhbatRoyxati(
    qatorlar: List<QSuhbatQator>, holat: QSuhbatHolat, onOch: (QSuhbatQator) -> Unit, modifier: Modifier = Modifier,
    matn: QSuhbatMatn = QSuhbatMatn(), onYangila: (() -> Unit)? = null, onYangi: (() -> Unit)? = null, qisqa: Int = 5, maxBalandlik: Int = 420,
) {
    val c = Q.colors
    var ochiq by rememberSaveable { mutableStateOf(false) }
    val jami = qJamiOqilmagan(qatorlar)
    Column(modifier.fillMaxWidth().background(c.surface, Q.shape.medium)) {
        Row(Modifier.fillMaxWidth().padding(start = Q.layout.gutter, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(matn.sarlavha, Modifier.weight(1f, fill = false), style = Q.type.titleMedium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (jami > 0) Nishon(jami)
            Box(Modifier.weight(1f))
            if (onYangila != null) QIconButton(QIcons.RefreshCw, matn.yangilash, onYangila)
            if (onYangi != null) QIconButton(QIcons.Plus, matn.yangi, onYangi)
        }
        QDivider()
        when {
            holat == QSuhbatHolat.Yuklanmoqda && qatorlar.isEmpty() -> QLoading()
            holat == QSuhbatHolat.Yopiq && qatorlar.isEmpty() -> Box(Modifier.padding(Q.layout.gutter)) { QNote(matn.yopiq) }
            holat == QSuhbatHolat.Xato && qatorlar.isEmpty() -> Box(Modifier.padding(Q.layout.gutter)) { QError(matn.xato, onRetry = onYangila) }
            holat == QSuhbatHolat.Oflayn && qatorlar.isEmpty() -> Box(Modifier.padding(Q.layout.gutter)) { QNote(matn.oflayn, tone = QTone.Warn) }
            qatorlar.isEmpty() ->
                if (onYangi == null) QEmpty(matn.bosh, icon = QIcons.MessageSquare)
                else QEmpty(matn.bosh, icon = QIcons.MessageSquare, action = { QButton(matn.yangi, onYangi, kind = QButtonKind.Primary, icon = QIcons.Plus) })
            else -> {
                // Ro'yxat bor, lekin yangilab bo'lmadi: eski qatorlar qoladi, ustida yupqa ogohlantirish.
                if (holat == QSuhbatHolat.Oflayn) Box(Modifier.padding(horizontal = Q.layout.gutter, vertical = 6.dp)) { QNote(matn.oflayn, tone = QTone.Warn) }
                if (holat == QSuhbatHolat.Xato) Box(Modifier.padding(horizontal = Q.layout.gutter, vertical = 6.dp)) { QNote(matn.xato, tone = QTone.Danger) }
                val korinadi = qKorinadigan(qatorlar, ochiq, qisqa)
                Column(if (ochiq) Modifier.heightIn(max = maxBalandlik.dp).verticalScroll(rememberScrollState()) else Modifier) {
                    korinadi.forEachIndexed { i, q ->
                        QSuhbatQatorUi(q) { onOch(q) }
                        if (i < korinadi.lastIndex) QDivider(Modifier.padding(start = 64.dp))
                    }
                }
                if (qatorlar.size > korinadi.size || ochiq && qatorlar.size > qisqa + 1) {
                    QDivider()
                    QButton(if (ochiq) matn.kamroq else matn.hammasi(qatorlar.size), { ochiq = !ochiq }, Modifier.fillMaxWidth(), kind = QButtonKind.Ghost, icon = if (ochiq) QIcons.ChevronUp else QIcons.ChevronDown)
                }
            }
        }
    }
}

/** Bitta qator: 40dp avatar (harflar / guruh / obyekt belgisi), sarlavha + vaqt, oxirgi xabar + o'qilmaganlar nishoni. */
@Composable
fun QSuhbatQatorUi(q: QSuhbatQator, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Q.colors
    val nusxa = uz.anncorp.qurai.ui.menyu.qNusxalovchi()
    uz.anncorp.qurai.ui.menyu.QMenyuli({ uz.anncorp.qurai.ui.menyu.qQatorBandlari(onClick, q.nom, nusxa) }, modifier) {
    Row(
        Modifier.fillMaxWidth().qQol().clickable(onClick = onClick).heightIn(min = 56.dp).padding(horizontal = Q.layout.gutter, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            Modifier.size(40.dp).background(if (q.obyekt) c.surface3 else c.accentSoft, if (q.obyekt) Q.shape.medium else CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            when {
                q.obyekt -> Icon(QIcons.Building2, null, Modifier.size(20.dp), tint = c.textDim)
                q.guruh -> Icon(QIcons.Users, null, Modifier.size(18.dp), tint = c.accentText)
                else -> Text(qAvatarHarflar(q.nom), style = Q.type.labelLarge, fontWeight = FontWeight.SemiBold, color = c.accentText)
            }
        }
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(q.nom, Modifier.weight(1f), style = Q.type.bodyLarge, fontWeight = FontWeight.Medium, color = c.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                q.vaqt?.let { Text(it, style = Q.type.labelSmall, color = if (q.oqilmagan > 0 && !q.obyekt) c.accentText else c.textMute, maxLines = 1) }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(q.korinish.orEmpty(), Modifier.weight(1f), style = Q.type.bodySmall, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (q.oqilmagan > 0) Nishon(q.oqilmagan)
            }
        }
    }
    }
}

@Composable
private fun Nishon(son: Int) {
    val c = Q.colors
    Box(Modifier.widthIn(min = 20.dp).heightIn(min = 20.dp).background(c.accent, CircleShape).padding(horizontal = 6.dp), contentAlignment = Alignment.Center) {
        Text(if (son > 99) "99+" else son.toString(), style = Q.type.labelSmall, color = c.onAccent, textAlign = TextAlign.Center, maxLines = 1)
    }
}
