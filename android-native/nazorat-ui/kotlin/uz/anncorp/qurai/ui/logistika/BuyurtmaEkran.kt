package uz.anncorp.qurai.ui.logistika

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.logistika.Buyurtma
import uz.anncorp.smeta.feature.logistika.BuyurtmaKalit
import uz.anncorp.smeta.feature.logistika.BuyurtmaNatija
import uz.anncorp.smeta.feature.logistika.Joy
import uz.anncorp.smeta.feature.logistika.JoyManbasi
import uz.anncorp.smeta.feature.logistika.Nuqta
import uz.anncorp.smeta.feature.logistika.YUK_TURI_NOMI
import uz.anncorp.smeta.feature.logistika.buyurtmaKamchiligi
import uz.anncorp.smeta.feature.logistika.buyurtmaYubor
import uz.anncorp.smeta.feature.logistika.hozirgiJoy
import uz.anncorp.smeta.feature.logistika.joylarOqi
import uz.anncorp.smeta.feature.logistika.lgSababMatni

private fun t(uz: String, l: Lang) = SiteI18n.t(uz, l)

/** The form's state, held by the caller so it survives a screen rotation; typed input is never lost on an error. */
class BuyurtmaHolat {
    var b by mutableStateOf(Buyurtma())
    var natija by mutableStateOf<BuyurtmaNatija?>(null)
    var band by mutableStateOf(false)
    private var kalitQiymati: Pair<Buyurtma, BuyurtmaKalit>? = null
    /** Same input -> same operation ids (a retry adds nothing twice); changed input -> new ones. */
    fun kalit(): BuyurtmaKalit = (kalitQiymati?.takeIf { it.first == b }?.second ?: BuyurtmaKalit()).also { kalitQiymati = b to it }
}

/**
 * «Yuk buyurtma»: what, from where, to where, how much, when. A place is picked by name (address book, objects, «where I am now»),
 * coordinates are never shown or asked. [joyHozir] = the phone's position once (null on a computer).
 */
@Composable
fun BuyurtmaEkran(
    api: BffApi, companyId: Long, lang: Lang, holat: BuyurtmaHolat = remember(companyId) { BuyurtmaHolat() },
    joyHozir: (((Nuqta?) -> Unit) -> Unit)? = null, modifier: Modifier = Modifier,
) {
    val c = Q.colors
    val scope = rememberCoroutineScope()
    var manba by remember(companyId) { mutableStateOf<JoyManbasi?>(null) }
    var tanlov by remember { mutableStateOf<Int?>(null) }
    var joyXato by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(companyId) { manba = joylarOqi(api, companyId) }
    val b = holat.b
    fun qoy(y: Buyurtma) { holat.b = y; holat.natija = null }

    Box(modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 560.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            val n = holat.natija
            if (n is BuyurtmaNatija.Yuborildi) {
                Xabar(t("Buyurtma e’lon qilindi.", lang), t(if (n.navbatda) "Haydovchilarga taklif yuboriladi." else "Yuk birjada ko‘rinadi.", lang), true)
                QButton(t("Yangi buyurtma", lang), { holat.natija = null; holat.b = Buyurtma() }, Modifier.fillMaxWidth().heightIn(min = 48.dp), QButtonKind.Primary, fill = true)
                return@Column
            }
            QInput(b.nom, { qoy(b.copy(nom = it.take(200))) }, Modifier.fillMaxWidth(), label = t("Nima olib boriladi?", lang), placeholder = t("Masalan: qum", lang))
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                YUK_TURI_NOMI.forEach { (kod, nom) ->
                    val faol = b.turi == kod
                    Text(t(nom, lang), Modifier.clip(RoundedCornerShape(20.dp)).background(if (faol) c.accentSoft else c.surface).border(1.dp, if (faol) c.accent else c.border, RoundedCornerShape(20.dp))
                        .clickable { qoy(b.copy(turi = kod)) }.padding(horizontal = 14.dp, vertical = 10.dp), style = Q.type.labelLarge, color = if (faol) c.accentText else c.text)
                }
            }
            JoyQator(t("Qayerdan", lang), b.a, lang) { tanlov = 0 }
            JoyQator(t("Qayerga", lang), b.b, lang) { tanlov = 1 }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QInput(b.tonna, { qoy(b.copy(tonna = it.take(12))) }, Modifier.weight(1f), label = t("Tonna", lang), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                QInput(b.hajm, { qoy(b.copy(hajm = it.take(12))) }, Modifier.weight(1f), label = t("Hajmi, m³", lang), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            }
            QDateField(b.sana.ifBlank { null }, { qoy(b.copy(sana = it)) }, Modifier.fillMaxWidth(), label = t("Qachon", lang))
            if (n is BuyurtmaNatija.Xato) Xabar(t(lgSababMatni(n.sabab), lang), t(if (n.saqlandi) "Yuk qoralama bo‘lib saqlandi. Qayta yuboring — ikkinchi yuk ochilmaydi." else "Kiritganlaringiz saqlanib turibdi.", lang), false)
            val kam = buyurtmaKamchiligi(b)
            if (kam != null) Text(t(kam, lang), style = Q.type.bodySmall, color = c.textDim)
            QButton(
                t("E’lon qilish", lang),
                {
                    val kalit = holat.kalit(); val nusxa = holat.b
                    holat.band = true
                    scope.launch { try { holat.natija = buyurtmaYubor(api, companyId, nusxa, kalit) } finally { holat.band = false } }
                },
                Modifier.fillMaxWidth().heightIn(min = 56.dp), QButtonKind.Primary, icon = QIcons.Truck, enabled = kam == null && !holat.band, loading = holat.band, fill = true,
            )
            Text(t("Narxni haydovchilar taklif qiladi.", lang), style = Q.type.bodySmall, color = c.textDim)
        }
        tanlov?.let { qaysi ->
            JoyTanlash(
                t(if (qaysi == 0) "Qayerdan" else "Qayerga", lang), manba, lang, joyXato,
                hozir = joyHozir?.let { ol ->
                    {
                        joyXato = t("Joylashuv aniqlanmoqda…", lang)
                        ol { p ->
                            if (p == null) joyXato = t("Joylashuv aniqlanmadi.", lang)
                            else { val j = hozirgiJoy(p, manba?.joylar.orEmpty(), t("Hozir turgan joyim", lang)); qoy(if (qaysi == 0) holat.b.copy(a = j) else holat.b.copy(b = j)); joyXato = null; tanlov = null }
                        }
                    }
                },
                onYop = { tanlov = null; joyXato = null },
            ) { j -> qoy(if (qaysi == 0) holat.b.copy(a = j) else holat.b.copy(b = j)); tanlov = null; joyXato = null }
        }
    }
}

@Composable
private fun Xabar(sarlavha: String, izoh: String, yaxshi: Boolean) {
    val c = Q.colors
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(if (yaxshi) c.okSoft else c.surface).border(1.dp, if (yaxshi) c.ok else c.danger, RoundedCornerShape(12.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(sarlavha, style = Q.type.titleMedium, color = c.text)
        Text(izoh, style = Q.type.bodyMedium, color = c.textDim)
    }
}

@Composable
private fun JoyQator(yorliq: String, joy: Joy?, lang: Lang, onClick: () -> Unit) {
    val c = Q.colors
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, c.border, RoundedCornerShape(12.dp)).clickable(onClick = onClick).padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(QIcons.MapPin, null, Modifier.size(22.dp), tint = if (joy == null) c.textDim else c.accent)
        Column(Modifier.weight(1f).padding(start = 10.dp)) {
            Text(yorliq, style = Q.type.labelMedium, color = c.textDim)
            Text(joy?.nom ?: t("Joyni tanlang", lang), style = Q.type.titleSmall, color = if (joy == null) c.textDim else c.text, maxLines = 2)
        }
        Icon(QIcons.ChevronDown, null, Modifier.size(18.dp), tint = c.textDim)
    }
}

/** The place list, over the form. */
@Composable
internal fun JoyTanlash(sarlavha: String, manba: JoyManbasi?, lang: Lang, holatMatni: String?, hozir: (() -> Unit)?, onYop: () -> Unit, onTanla: (Joy) -> Unit) {
    val c = Q.colors
    var soz by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().background(c.bg).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(sarlavha, Modifier.weight(1f), style = Q.type.titleLarge, color = c.text)
            QButton(t("Yopish", lang), onYop, kind = QButtonKind.Ghost, icon = QIcons.X)
        }
        QInput(soz, { soz = it }, Modifier.fillMaxWidth(), placeholder = t("Qidirish", lang), leading = QIcons.Search)
        if (hozir != null) QButton(t("Hozir turgan joyim", lang), hozir, Modifier.fillMaxWidth().heightIn(min = 52.dp), icon = QIcons.MapPin, fill = true)
        holatMatni?.let { Text(it, style = Q.type.bodySmall, color = c.textDim) }
        if (manba == null) Text(t("Yuklanmoqda…", lang), style = Q.type.bodyMedium, color = c.textDim)
        manba?.daftarSababi?.let { Text(t("Manzillar daftari ko‘rinmayapti", lang) + ": " + t(lgSababMatni(it), lang), style = Q.type.bodySmall, color = c.warn) }
        manba?.obyektSababi?.let { Text(t("Obyektlar o‘qilmadi", lang) + ": " + t(lgSababMatni(it), lang), style = Q.type.bodySmall, color = c.warn) }
        val bor = manba?.joylar.orEmpty().filter { soz.isBlank() || it.nom.contains(soz.trim(), ignoreCase = true) || it.manzil?.contains(soz.trim(), ignoreCase = true) == true }
        if (manba != null && bor.isEmpty()) Text(t("Nuqtasi ma’lum joy topilmadi.", lang), style = Q.type.bodyMedium, color = c.textDim)
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())) {
            bor.take(200).forEach { j ->
                Column(Modifier.fillMaxWidth().clickable { onTanla(j) }.heightIn(min = 52.dp).padding(vertical = 8.dp)) {
                    Text(j.nom, style = Q.type.titleSmall, color = c.text, maxLines = 2)
                    Text(j.manzil?.takeIf { it.isNotBlank() } ?: t(if (j.tur == "obyekt") "Obyekt" else "Manzillar daftari", lang), style = Q.type.bodySmall, color = c.textDim, maxLines = 1)
                }
            }
        }
    }
}
