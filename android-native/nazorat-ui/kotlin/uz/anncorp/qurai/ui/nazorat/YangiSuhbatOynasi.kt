package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatOdam
import uz.anncorp.smeta.core.suhbat.SuhbatOynaMantiq
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import java.util.UUID

/** «Yangi suhbat»: odamni topish (`qidir`) -> 1:1 (`dm`), yoki bir nechtasi + nom -> guruh (`guruh`). Faqat onlayn. */
@Composable
fun YangiSuhbatOynasi(klient: SuhbatXabarKlient, lang: Lang, onlayn: Boolean, onOchildi: (id: String, nom: String) -> Unit, onYop: () -> Unit) {
    val t = remember(lang) { NMatn(lang) }
    val scope = rememberCoroutineScope()
    var soz by remember { mutableStateOf("") }
    var topildi by remember { mutableStateOf<List<SuhbatOdam>?>(null) }
    var qidirXato by remember { mutableStateOf<String?>(null) }
    var guruh by remember { mutableStateOf(false) }
    var tanlangan by remember { mutableStateOf<List<SuhbatOdam>>(emptyList()) }
    var guruhNom by remember { mutableStateOf("") }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(soz) {
        qidirXato = null
        if (!SuhbatOynaMantiq.qidirsaBoladi(soz)) { topildi = null; return@LaunchedEffect }
        delay(300)
        when (val r = klient.qidir(soz.trim())) {
            is SuhbatNatija.Tayyor -> topildi = r.qiymat
            SuhbatNatija.Tarmoq -> { topildi = null; qidirXato = t("Aloqa yo‘q") }
            else -> { topildi = null; qidirXato = t("Amal bajarilmadi.") }
        }
    }
    fun xatoMatn(r: SuhbatNatija<*>) = when (r) {
        SuhbatNatija.Tarmoq -> t("Aloqa yo‘q"); SuhbatNatija.Yopiq -> t("Suhbatlar hali yoqilmagan. Tez orada ishga tushadi.")
        is SuhbatNatija.Xato -> if (r.kod == "RUXSAT_YOQ") t("Bu odam bilan yozishib bo‘lmaydi (maxfiylik sozlamasi).") else t("Amal bajarilmadi.")
        else -> null
    }
    fun dm(o: SuhbatOdam) {
        if (band || !onlayn) return
        band = true; xato = null
        scope.launch {
            val r = klient.dm(o.id)
            band = false
            if (r is SuhbatNatija.Tayyor) onOchildi(r.qiymat.info.id, o.ism.ifBlank { "#${o.id}" }) else xato = xatoMatn(r)
        }
    }
    // Bitta oyna — bitta operatsiya id: javob yo'qolib qayta bosilsa guruh ikkita bo'lmaydi.
    val opId = remember { UUID.randomUUID().toString() }
    QDialog(
        t("Yangi suhbat"), onYop, dismissText = t("Bekor qilish"),
        confirm = if (guruh) t("Guruh yaratish") else null,
        confirmEnabled = onlayn && !band && guruhNom.isNotBlank() && tanlangan.isNotEmpty(),
        onConfirm = {
            band = true; xato = null
            scope.launch {
                val r = klient.guruh(opId, guruhNom.trim(), tanlangan.map { it.id }, null)
                band = false
                if (r is SuhbatNatija.Tayyor) onOchildi(r.qiymat.info.id, r.qiymat.info.nom ?: guruhNom.trim()) else xato = xatoMatn(r)
            }
        },
    ) {
        Column(Modifier.fillMaxWidth().heightIn(max = 460.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!onlayn) QNote(t("Aloqa yo‘q: suhbat ochish uchun internet kerak."), tone = QTone.Warn)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                QButton(t("Shaxsiy"), { guruh = false }, kind = if (!guruh) QButtonKind.Primary else QButtonKind.Secondary, icon = QIcons.User)
                QButton(t("Guruh"), { guruh = true }, kind = if (guruh) QButtonKind.Primary else QButtonKind.Secondary, icon = QIcons.Users)
            }
            if (guruh) {
                QInput(guruhNom, { guruhNom = it.take(120) }, label = t("Guruh nomi"))
                tanlangan.forEach { o -> QButton(o.ism, { tanlangan = tanlangan - o }, kind = QButtonKind.Ghost, icon = QIcons.X) }
            }
            QInput(soz, { soz = it.take(80) }, placeholder = t("Ism, @username yoki telefon"), leading = QIcons.Search)
            qidirXato?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.danger) }
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                val r = topildi
                when {
                    r == null -> Text(t("Kamida 3 harf yozing."), style = Q.type.bodySmall, color = Q.colors.textDim)
                    r.isEmpty() -> Text(t("Hech kim topilmadi."), style = Q.type.bodySmall, color = Q.colors.textDim)
                    else -> r.forEach { o ->
                        Row(
                            Modifier.fillMaxWidth().clickable(enabled = onlayn && !band) { if (guruh) { if (o !in tanlangan) tanlangan = tanlangan + o } else dm(o) }.padding(vertical = 10.dp, horizontal = 4.dp),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(o.ism.ifBlank { "#${o.id}" }, Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            o.username?.let { Text("@$it", style = Q.type.bodySmall, color = Q.colors.textDim) }
                            if (o.umumiyKompaniya) Text(t("Hamkasb"), style = Q.type.labelSmall, color = Q.colors.accentText)
                        }
                    }
                }
            }
            if (band) QLoading()
            xato?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.danger) }
        }
    }
}
