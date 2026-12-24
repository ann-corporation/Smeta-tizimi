package uz.anncorp.qurai.ui.logistika

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.HierarchySource
import uz.anncorp.smeta.core.data.fetchIyerarxiya
import uz.anncorp.smeta.core.data.parseHierarchyBody
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.logistika.DOSKA_QADAM
import uz.anncorp.smeta.feature.logistika.Daraja
import uz.anncorp.smeta.feature.logistika.Doska
import uz.anncorp.smeta.feature.logistika.DoskaGuruh
import uz.anncorp.smeta.feature.logistika.DoskaYuk
import uz.anncorp.smeta.feature.logistika.LgSabab
import uz.anncorp.smeta.feature.logistika.MASHINA_HOLAT
import uz.anncorp.smeta.feature.logistika.doskaDaraxt
import uz.anncorp.smeta.feature.logistika.doskaGuruh
import uz.anncorp.smeta.feature.logistika.doskaOqi
import uz.anncorp.smeta.feature.logistika.doskaXulosa
import uz.anncorp.smeta.feature.logistika.lgSababMatni
import uz.anncorp.smeta.feature.logistika.obyektJoySoro
import uz.anncorp.smeta.feature.logistika.parseObyektlar
import java.time.Instant

private fun t(uz: String, l: Lang) = SiteI18n.t(uz, l)

private class DoskaMalumot(val doska: Doska?, val sabab: LgSabab?, val nomlar: Map<Long, String>, val daraxt: HierarchySource?)

@Composable
private fun rang(g: DoskaGuruh): Color = when (g) {
    DoskaGuruh.KECHIKKAN -> Q.colors.danger; DoskaGuruh.HAYDOVCHISIZ -> Q.colors.warn; DoskaGuruh.YOLDA -> Q.colors.accent
    DoskaGuruh.YETKAZILDI -> Q.colors.ok; DoskaGuruh.QORALAMA -> Q.colors.textDim
}

/**
 * The logist's board: the conclusion first, then one coloured bar (what share is late / waiting / on the road / done), then the loads under
 * loyiha → shartnoma → obyekt. No money. The map stays on the site ([onXarita]).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DoskaEkran(
    api: BffApi, companyId: Long, lang: Lang, modifier: Modifier = Modifier, yangilash: Int = 0, hozir: () -> Instant = Instant::now,
    onBuyurtma: (() -> Unit)? = null, onXarita: (() -> Unit)? = null,
) {
    val c = Q.colors
    var bump by remember { mutableStateOf(0) }
    var m by remember(companyId) { mutableStateOf<DoskaMalumot?>(null) }
    LaunchedEffect(companyId, yangilash, bump) {
        val (d, sabab) = doskaOqi(api, companyId)
        val o = api.bff("/api/sb", "POST", obyektJoySoro(companyId))
        val h = fetchIyerarxiya(api, companyId)
        m = DoskaMalumot(d, sabab, (if (o.ok) parseObyektlar(o.body)?.nomlar else null).orEmpty(), if (h.ok) parseHierarchyBody(h.body) else null)
    }
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 1100.dp).fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val v = m
            if (v == null) { Text(t("Yuklanmoqda…", lang), style = Q.type.bodyMedium, color = c.textDim); return@Column }
            val d = v.doska
            if (d == null) {
                Text(t(lgSababMatni(v.sabab ?: LgSabab.BOSHQA), lang), style = Q.type.titleMedium, color = c.text)
                QButton(t("Qayta urinish", lang), { m = null; bump++ }, icon = QIcons.RefreshCw)
                return@Column
            }
            val vaqt = hozir()
            val x = doskaXulosa(d.yuklar, vaqt)
            val (fon, chet) = when (x.daraja) { Daraja.XAVF -> c.surface to c.danger; Daraja.OGOH -> c.surface to c.warn; Daraja.YAXSHI -> c.okSoft to c.ok; Daraja.TINCH -> c.surface to c.border }
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(fon).border(2.dp, chet, RoundedCornerShape(12.dp)).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(if (x.daraja == Daraja.YAXSHI) QIcons.Check else QIcons.Truck, null, Modifier.size(28.dp), tint = chet)
                Text(t(x.matn, lang).replace("{n}", x.soni.toString()), Modifier.padding(start = 12.dp), style = Q.type.titleLarge, color = c.text)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (onBuyurtma != null) QButton(t("Yuk buyurtma", lang), onBuyurtma, kind = QButtonKind.Primary, icon = QIcons.Plus)
                if (onXarita != null) QButton(t("Xarita (saytda)", lang), onXarita, icon = QIcons.MapPin)
                QButton(t("Yangilash", lang), { bump++ }, kind = QButtonKind.Ghost, icon = QIcons.RefreshCw)
            }
            if (!d.toliq) Text(t("Haydovchi, uning joyi va mashinalar server yangilangach ko‘rinadi.", lang) + " " + t(lgSababMatni(d.sabab ?: LgSabab.BOSHQA), lang), style = Q.type.bodySmall, color = c.warn)

            val guruhlar = DoskaGuruh.entries.map { g -> g to d.yuklar.count { doskaGuruh(it, vaqt) == g } }.filter { it.second > 0 }
            if (guruhlar.isNotEmpty()) {
                Row(Modifier.fillMaxWidth().height(14.dp).clip(RoundedCornerShape(7.dp)), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    guruhlar.forEach { (g, n) -> Box(Modifier.weight(n.toFloat()).height(14.dp).background(rang(g))) }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    guruhlar.forEach { (g, n) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(10.dp).clip(CircleShape).background(rang(g)))
                            Text(t(g.nom, lang) + " · " + n, Modifier.padding(start = 6.dp), style = Q.type.labelMedium, color = c.textDim)
                        }
                    }
                }
            }

            var oldingi: Pair<String?, String?>? = null
            doskaDaraxt(d.yuklar.filter { doskaGuruh(it, vaqt) != null }, v.nomlar, v.daraxt).forEach { tugun ->
                if (v.daraxt != null && tugun.obyekt != null && oldingi != tugun.loyiha to tugun.shartnoma) {
                    if (oldingi?.first != tugun.loyiha || oldingi == null) Text(tugun.loyiha ?: t("Loyihasiz", lang), style = Q.type.titleMedium, color = c.text)
                    Text(tugun.shartnoma ?: t("Shartnomasiz", lang), Modifier.padding(start = 10.dp), style = Q.type.labelLarge, color = c.textDim)
                    oldingi = tugun.loyiha to tugun.shartnoma
                }
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(12.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(tugun.obyekt ?: t("Obyekt ko‘rsatilmagan", lang), style = Q.type.titleSmall, color = c.text)
                    tugun.yuklar.sortedBy { doskaGuruh(it, vaqt)?.ordinal ?: 99 }.forEach { YukQatori(it, doskaGuruh(it, vaqt) ?: return@forEach, lang) }
                }
            }

            if (d.mashinalar.isNotEmpty()) {
                Text(t("Mashinalar", lang), style = Q.type.titleMedium, color = c.text)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    d.mashinalar.forEach { mm ->
                        val r = when (mm.holat) { "bosh" -> c.ok; "band" -> c.accent; "remontda" -> c.warn; else -> c.textDim }
                        Row(Modifier.clip(RoundedCornerShape(20.dp)).border(1.dp, r, RoundedCornerShape(20.dp)).padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(8.dp).clip(CircleShape).background(r))
                            Text(mm.nom + " · " + t(MASHINA_HOLAT[mm.holat] ?: mm.holat, lang), Modifier.padding(start = 6.dp), style = Q.type.labelMedium, color = c.text)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun YukQatori(y: DoskaYuk, g: DoskaGuruh, lang: Lang) {
    val c = Q.colors
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
        Box(Modifier.width(5.dp).height(52.dp).clip(RoundedCornerShape(3.dp)).background(rang(g)))
        Column(Modifier.weight(1f).padding(start = 10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            val miqdor = y.tonna?.let { tonnaMatni(it) + " " + t("t", lang) } ?: y.hajm?.let { tonnaMatni(it) + " m³" }
            Text(listOfNotNull(y.nom, miqdor).joinToString(" · "), style = Q.type.bodyMedium, color = c.text, maxLines = 2)
            Text((y.aNom ?: "—") + " → " + (y.bNom ?: "—"), style = Q.type.bodySmall, color = c.textDim, maxLines = 2)
            val b = y.bron
            val holat = if (b != null) listOfNotNull(b.haydovchi, b.mashina, t(DOSKA_QADAM[b.qadam] ?: b.qadam, lang), b.telefon).joinToString(" · ")
                else if (y.takliflar > 0) t("{n} ta taklif keldi", lang).replace("{n}", y.takliflar.toString())
                else null
            Text(listOfNotNull(t(g.nom, lang), holat).joinToString(" — "), style = Q.type.labelMedium, color = rang(g), maxLines = 2)
        }
        // Stops as dots: how many are unloaded, without reading a number.
        if (y.bekatJami > 1) Row(horizontalArrangement = Arrangement.spacedBy(3.dp), modifier = Modifier.padding(start = 8.dp, top = 4.dp)) {
            repeat(y.bekatJami.coerceAtMost(10)) { i -> Box(Modifier.size(8.dp).clip(CircleShape).background(if (i < y.bekatTushirildi) c.ok else c.border)) }
        }
    }
}
