package uz.anncorp.qurai.ui.kompaniya

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q

/*
 * «Hujjat dizayni» editor (site: `/admin/hujjat-dizayn`, HujjatDizayni + UslubTahrir) as ONE native screen for Windows and Android: colour theme per document type, ready-made
 * styles, font, number places, borders, zebra, margins, per-level styles (bold / italic / size / colours / indent) with a live sample. It reads and writes the company
 * setting `hujjat.dizayn` exactly as the site does. The sample is drawn on the device from the same rules as the site's own sample (the real XLSX/PDF is built by the server's
 * document engine from this saved value). Unlike the site (silent 0.8 s autosave) the native screen has an explicit «Saqlash» and shows an error if saving fails.
 */

private fun rang(hex: String?): Color? = hex?.let { h -> h.toLongOrNull(16)?.let { Color(0xFF000000 or it) } }

@Composable
internal fun KDizaynMuharriri(ctx: KContext, s: KSozlama, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    val asl = remember(s) { dizaynTozala(s.dizayn?.get("_uslub")) }
    val aslMavzu = remember(s) { mavzularOqi(s.dizayn) }
    var d by remember(s) { mutableStateOf(asl) }
    var mavzu by remember(s) { mutableStateOf(aslMavzu) }
    var tanlangan by remember { mutableStateOf("f2") }
    val yoz = s.yozishMumkin
    val ozgardi = d != asl || mavzu != aslMavzu
    fun o(yangi: KDizayn) { d = yangi.copy(preset = "maxsus") }
    fun daraja(k: String, f: (KDaraja) -> KDaraja) = o(d.copy(daraja = d.daraja + (k to f(d.daraja.getValue(k)))))
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (!yoz) QNote(t("Sozlamalarni faqat kompaniya profilini o‘zgartirish huquqi bor xodim tahrirlay oladi. Sizda faqat ko‘rish."))
        // ---- theme per document type
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Sarlavha(t("Hujjat dizayni"), t("Har bir hujjat turi uchun rang mavzusi (Excel va ko‘rish oynasida)."))
                Text(t("Hammasiga bir xil:"), style = Q.type.bodySmall, color = Q.colors.textDim)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    RANG_MAVZULARI.forEach { m -> QButton(t(RANG_MAVZU_NOMI.getValue(m)), { mavzu = HUJJAT_TURLARI.keys.associateWith { m } }, kind = QButtonKind.Ghost, enabled = yoz) }
                }
                HUJJAT_TURLARI.forEach { (tur, nom) ->
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(nom, style = Q.type.bodyMedium, color = if (tur == tanlangan) Q.colors.accent else Q.colors.text, modifier = Modifier.clickable { tanlangan = tur })
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            RANG_MAVZULARI.forEach { m ->
                                val faol = mavzu[tur] == m
                                val rr = mavzuRangi(m)
                                Row(Modifier.size(width = 44.dp, height = 28.dp).border(BorderStroke(if (faol) 2.dp else 1.dp, if (faol) Q.colors.accent else Q.colors.border), Q.shape.small)
                                    .clickable(enabled = yoz) { mavzu = mavzu + (tur to m); tanlangan = tur }) {
                                    listOf("bolim", "ish", "jami").forEach { k -> Box(Modifier.weight(1f).height(28.dp).background(rang(rr[k]) ?: Color.White)) }
                                }
                            }
                        }
                    }
                }
                QHint(t(HUJJAT_TURLARI.getValue(tanlangan)) + " — " + t(RANG_MAVZU_NOMI.getValue(mavzu.getValue(tanlangan))))
                TemaNamuna(mavzu.getValue(tanlangan))
            }
        }
        // ---- style editor
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Sarlavha(t("Hujjat dizayni"), t("Dizayn kompaniya sozlamasi sifatida saqlanadi va barcha rasmiy hujjatlarga (F2, Forma-3, LRV, M-29, ostatka va boshqalar) qollanadi."))
                Text(t("Tayyor andozalar") + ":", style = Q.type.bodySmall, color = Q.colors.textDim)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    PRESET_KALITLAR.forEach { p -> QButton(t(PRESET_NOMI.getValue(p)), { d = DIZAYN_PRESETLAR.getValue(p) }, kind = if (d.preset == p) QButtonKind.Primary else QButtonKind.Secondary, enabled = yoz) }
                }
                QSelect(d.shriftNom, SHRIFTLAR, { it }, { o(d.copy(shriftNom = it)) }, title = t("Shrift"), enabled = yoz, fill = true)
                Son(t("Shrift hajmi"), d.shriftOlcham.toDouble(), d.preset, yoz, 7.0, 14.0, butun = true) { o(d.copy(shriftOlcham = it.toInt())) }
                Belgi(t("Tip belgisi ustuni hujjatda korinsin"), d.tipKorsat, yoz) { o(d.copy(tipKorsat = it)) }
                Belgi(t("Ish guruhlari navbatlashgan fon bilan"), d.zebra, yoz) { o(d.copy(zebra = it)) }
                Rang(t("Zebra foni"), d.zebraFon, d.preset, yoz, bosh = false) { o(d.copy(zebraFon = it ?: "F7F7F7")) }
                Son(t("Pul xonalari (verguldan keyin)"), d.xonaPul.toDouble(), d.preset, yoz, 0.0, 4.0, butun = true) { o(d.copy(xonaPul = it.toInt())) }
                Son(t("Hajm xonalari"), d.xonaHajm.toDouble(), d.preset, yoz, 0.0, 6.0, butun = true) { o(d.copy(xonaHajm = it.toInt())) }
                QSelect(d.chegara, CHEGARA_TURLARI, { t(CHEGARA_NOMI.getValue(it)) }, { o(d.copy(chegara = it)) }, title = t("Katak chegarasi"), enabled = yoz, fill = true)
                Rang(t("Jadval sarlavhasi foni"), d.sarlavhaFon, d.preset, yoz) { o(d.copy(sarlavhaFon = it)) }
                Belgi(t("Yangi ish boshida qalin yuqori chiziq"), d.blQalinChiziq, yoz) { o(d.copy(blQalinChiziq = it)) }
                Belgi(t("Jami ustida qosh chiziq"), d.jamiQosChiziq, yoz) { o(d.copy(jamiQosChiziq = it)) }
                Belgi(t("Logo va kolontitul"), d.logoKolontitul, yoz) { o(d.copy(logoKolontitul = it)) }
                Son(t("Qator balandligi (matn qatori, 0 — cheklovsiz)"), d.qatorMaks.toDouble(), d.preset, yoz, 0.0, 20.0, butun = true) { o(d.copy(qatorMaks = it.toInt())) }
                QSelect(d.yonalish, YONALISH_TURLARI, { t(YONALISH_NOMI.getValue(it)) }, { o(d.copy(yonalish = it)) }, title = t("Varaq yonalishi"), enabled = yoz, fill = true)
                Text(t("Chekkalar (dyuym)") + ":", style = Q.type.bodySmall, color = Q.colors.textDim)
                Son(t("Chap"), d.chekka.chap, d.preset, yoz, 0.0, 2.0) { o(d.copy(chekka = d.chekka.copy(chap = it))) }
                Son(t("Ong"), d.chekka.ong, d.preset, yoz, 0.0, 2.0) { o(d.copy(chekka = d.chekka.copy(ong = it))) }
                Son(t("Yuqori"), d.chekka.yuqori, d.preset, yoz, 0.0, 2.0) { o(d.copy(chekka = d.chekka.copy(yuqori = it))) }
                Son(t("Past"), d.chekka.past, d.preset, yoz, 0.0, 2.0) { o(d.copy(chekka = d.chekka.copy(past = it))) }
            }
        }
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Sarlavha(t("Daraja uslublari"))
                DARAJALAR.forEach { k ->
                    val u = d.daraja.getValue(k)
                    val nom = t(DARAJA_NOMI.getValue(k))
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(nom, style = Q.type.titleSmall, color = Q.colors.text)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            QButton((if (u.qalin) "● " else "○ ") + t("Qalin"), { daraja(k) { it.copy(qalin = !it.qalin) } }, enabled = yoz, kind = if (u.qalin) QButtonKind.Primary else QButtonKind.Secondary)
                            QButton((if (u.kursiv) "● " else "○ ") + t("Kursiv"), { daraja(k) { it.copy(kursiv = !it.kursiv) } }, enabled = yoz, kind = if (u.kursiv) QButtonKind.Primary else QButtonKind.Secondary)
                        }
                        Son(t("Hajm farqi (pt)"), u.olchamQosh.toDouble(), d.preset, yoz, -3.0, 4.0, butun = true) { v -> daraja(k) { it.copy(olchamQosh = v.toInt()) } }
                        Rang(t("Matn rangi"), u.matnRang, d.preset, yoz) { v -> daraja(k) { it.copy(matnRang = v) } }
                        Rang(t("Fon"), u.fon, d.preset, yoz) { v -> daraja(k) { it.copy(fon = v) } }
                        Son(t("Otstup"), u.otstup.toDouble(), d.preset, yoz, 0.0, 6.0, butun = true) { v -> daraja(k) { it.copy(otstup = v.toInt()) } }
                    }
                }
            }
        }
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Sarlavha(t("Jonli korinish"))
                DizaynNamuna(d)
            }
        }
        if (yoz) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Saqlash"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.dizaynSaqla(dizaynQiymat(s.dizayn, mavzu, d)) }, { reload() }) }, kind = QButtonKind.Primary, enabled = ozgardi, loading = amal.busy)
            if (ozgardi) QButton(t("Bekor qilish"), { d = asl; mavzu = aslMavzu })
        }
        AmalXabar(amal)
    }
}

@Composable
private fun Belgi(nom: String, qiymat: Boolean, yoz: Boolean, onChange: (Boolean) -> Unit) {
    QButton((if (qiymat) "● " else "○ ") + nom, { onChange(!qiymat) }, Modifier.fillMaxWidth(), kind = if (qiymat) QButtonKind.Primary else QButtonKind.Secondary, enabled = yoz)
}

/** A number field: what is typed stays as typed; a valid number is clamped into [lo, hi] and handed on. [reset] re-reads the value (a ready-made style was picked). */
@Composable
private fun Son(nom: String, qiymat: Double, reset: String, yoz: Boolean, lo: Double, hi: Double, butun: Boolean = false, onChange: (Double) -> Unit) {
    fun show(v: Double) = if (butun) v.toInt().toString() else v.toString()
    var txt by remember(reset) { mutableStateOf(show(qiymat)) }
    QInput(txt, { v ->
        txt = v
        v.replace(',', '.').toDoubleOrNull()?.let { x -> onChange((if (butun) kotlin.math.floor(x + 0.5) else x).coerceIn(lo, hi)) }
    }, Modifier.fillMaxWidth(), label = nom, enabled = yoz)
}

/** A hex colour field (6 digits, no `#`); empty = no colour when [bosh] allows it. A wrong value is not applied and is flagged. */
@Composable
private fun Rang(nom: String, qiymat: String?, reset: String, yoz: Boolean, bosh: Boolean = true, onChange: (String?) -> Unit) {
    var txt by remember(reset) { mutableStateOf(qiymat.orEmpty()) }
    val yomon = txt.isNotBlank() && hex6(txt) == null
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(28.dp).background(rang(hex6(txt)) ?: Color.White, Q.shape.small).border(BorderStroke(1.dp, Q.colors.border), Q.shape.small))
        QInput(txt, { v ->
            txt = v.filter { it.isLetterOrDigit() }.take(6)
            if (txt.isBlank()) { if (bosh) onChange(null) } else hex6(txt)?.let(onChange)
        }, Modifier.weight(1f), label = nom, placeholder = "RRGGBB", enabled = yoz, error = if (yomon) "RRGGBB" else null)
    }
}

// ---------------------------------------------------------------- samples

@Composable
private fun TemaNamuna(mavzu: String) {
    val r = mavzuRangi(mavzu)
    val kat = mavzu == "kategoriya"
    val q = listOf(
        Triple("header", "Наименование работ и затрат" to "Сумма", true), Triple("bolim", "ФУНДАМЕНТЫ" to "", true), Triple("ish", "УСТРОЙСТВО ФУНДАМЕНТОВ" to "359 093,52", true),
        Triple(if (kat) "chel" else "", "Затраты труда рабочих" to "151 049,77", false), Triple(if (kat) "mash" else "", "Краны на автомобильном ходу" to "15 799,12", false),
        Triple(if (kat) "mat" else "", "Раствор цементно-песчаный" to "173 723,88", false), Triple("jami", "Итого по разделу" to "359 093,52", true), Triple("vsego", "ИТОГО ПО АКТУ" to "150 026 606,32", true),
    )
    Column(Modifier.fillMaxWidth().background(Color.White)) {
        q.forEach { (k, tx, qalin) ->
            Row(Modifier.fillMaxWidth().background(rang(r[k]) ?: Color.White).border(BorderStroke(1.dp, Color(0xFFA3A3A3)))) {
                Text(tx.first, Modifier.weight(1f).padding(horizontal = 6.dp, vertical = 2.dp), color = Color.Black, fontSize = 11.sp, fontFamily = FontFamily.Serif, fontWeight = if (qalin) FontWeight.Bold else FontWeight.Normal)
                Text(tx.second, Modifier.widthIn(min = 96.dp).padding(horizontal = 6.dp, vertical = 2.dp), color = Color.Black, fontSize = 11.sp, fontFamily = FontFamily.Serif, textAlign = TextAlign.End, fontWeight = if (qalin) FontWeight.Bold else FontWeight.Normal)
            }
        }
    }
}

private class NamunaQator(val d: String, val nom: String, val ed: String, val kol: Double?, val narx: Double?, val summa: Double?, val tip: String, val guruh: Int = 0)

private val NAMUNA = listOf(
    NamunaQator("sarlavha", "Наименование работ и затрат", "Ед.", null, null, null, "Тип"),
    NamunaQator("rz", "РАЗДЕЛ 1. ФУНДАМЕНТЫ", "", null, null, null, "rz"),
    NamunaQator("bl", "УСТРОЙСТВО ФУНДАМЕНТНЫХ ПЛИТ", "М3", 12.5, null, 1234567.5, "bl", 1),
    NamunaQator("rs", "Затраты труда рабочих", "чел-ч", 31.25, 15000.0, 468750.0, "rs", 1),
    NamunaQator("mat", "БЕТОН ТЯЖЁЛЫЙ", "М3", 12.75, 52000.0, 663000.0, "mat", 1),
    NamunaQator("ob", "ВИБРАТОР ГЛУБИННЫЙ", "ШТ", 1.0, 102817.5, 102817.5, "ob", 1),
    NamunaQator("bl", "ГИДРОИЗОЛЯЦИЯ ОБМАЗОЧНАЯ", "М2", 80.0, null, 345000.0, "bl", 2),
    NamunaQator("rs", "Затраты труда рабочих", "чел-ч", 20.0, 15000.0, 300000.0, "rs", 2),
    NamunaQator("mat", "МАСТИКА БИТУМНАЯ", "КГ", 9.0, 5000.0, 45000.0, "mat", 2),
    NamunaQator("jami", "Итого по разделу", "", null, null, 1579567.5, ""),
    NamunaQator("vsego", "ВСЕГО", "", null, null, 1579567.5, ""),
)

/** `1 234 567,50` with [x] decimals (the sample uses ru-RU grouping like the site). */
internal fun namunaSon(v: Double?, x: Int): String {
    if (v == null) return ""
    var p = 1L; repeat(x) { p *= 10 }
    val tiyin = kotlin.math.floor(kotlin.math.abs(v) * p + 0.5).toLong()
    val butun = (tiyin / p).toString().reversed().chunked(3).joinToString(" ").reversed()
    return (if (v < 0) "-" else "") + butun + if (x == 0) "" else "," + (tiyin % p).toString().padStart(x, '0')
}

@Composable
internal fun DizaynNamuna(d: KDizayn) {
    val family = if (d.shriftNom == "Times New Roman" || d.shriftNom == "Cambria") FontFamily.Serif else FontFamily.SansSerif
    val bd = when (d.chegara) { "none" -> null; "hair" -> BorderStroke(1.dp, Color(0xFF777777)); "medium" -> BorderStroke(2.dp, Color(0xFF333333)); else -> BorderStroke(1.dp, Color(0xFF333333)) }
    Column(Modifier.fillMaxWidth().background(Color.White).horizontalScroll(rememberScrollState())) {
        NAMUNA.forEach { q ->
            val sar = q.d == "sarlavha"
            val u = if (sar) null else d.daraja[q.d]
            val zebra = d.zebra && !sar && q.d in setOf("bl", "rs", "mat", "ob") && q.guruh == 1 && (u?.fon == null || u.fon == "FFFFFF")
            val fon = rang(if (sar) d.sarlavhaFon else if (zebra) d.zebraFon else u?.fon) ?: Color.White
            val qalin = sar || u?.qalin == true
            val size = ((d.shriftOlcham + (u?.olchamQosh ?: 0)) * 1.1f).sp
            val cell = Modifier.background(fon).let { m -> if (bd != null) m.border(bd) else m }
            @Composable fun C(text: String, w: Int, right: Boolean = false, center: Boolean = false, indent: Int = 0) =
                Text(text, cell.widthIn(min = w.dp).padding(start = (5 + indent * 9).dp, end = 5.dp, top = 2.dp, bottom = 2.dp), color = rang(u?.matnRang) ?: Color.Black, fontSize = size, fontFamily = family,
                    fontWeight = if (qalin) FontWeight.Bold else FontWeight.Normal, fontStyle = if (u?.kursiv == true) FontStyle.Italic else FontStyle.Normal,
                    textAlign = if (right) TextAlign.End else if (center || sar) TextAlign.Center else TextAlign.Start, maxLines = 1)
            Row {
                C(q.nom, 260, indent = u?.otstup ?: 0); C(q.ed, 48, center = true); C(namunaSon(q.kol, d.xonaHajm), 70, right = true)
                C(namunaSon(q.narx, d.xonaPul), 90, right = true); C(if (sar) "Сумма" else namunaSon(q.summa, d.xonaPul), 100, right = true)
                if (d.tipKorsat) C(q.tip, 40, center = true)
            }
        }
    }
}
