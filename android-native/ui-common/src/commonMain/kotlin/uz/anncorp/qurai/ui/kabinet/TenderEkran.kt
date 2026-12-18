package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlin.math.roundToInt
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QFilterBar
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.theme.Q

val TENDER_TURLAR = listOf("material", "xizmat", "subpudrat", "transport", "texnika_ijara", "loyihalash", "laboratoriya")
val TENDER_HOLATLAR = listOf("qoralama", "tasdiqlashda", "elon", "takliflar_yopildi", "baholash", "golib_tanlandi", "shartnoma", "bajarilmoqda", "yopildi", "bekor")

fun tenderTurNomi(x: String) = when (x) {
    "material" -> "Material (tovar)"; "xizmat" -> "Xizmat"; "subpudrat" -> "Subpudrat ishlari"; "transport" -> "Transport"; "texnika_ijara" -> "Texnika ijarasi"
    "loyihalash" -> "Loyihalash"; "laboratoriya" -> "Laboratoriya sinovi"; else -> x
}
fun tenderHolatNomi(h: String) = when (h) {
    "qoralama" -> "Qoralama"; "tasdiqlashda" -> "Tasdiqlashda"; "elon" -> "E’lon qilingan"; "takliflar_yopildi" -> "Takliflar yopildi"; "baholash" -> "Baholash"
    "golib_tanlandi" -> "G‘olib tanlandi"; "shartnoma" -> "Shartnoma"; "bajarilmoqda" -> "Bajarilmoqda"; "yopildi" -> "Yopildi"; "bekor" -> "Bekor qilindi"; else -> h
}
private fun tenderHolatTone(h: String) = when (h) {
    "elon", "baholash", "bajarilmoqda" -> QTone.Info; "tasdiqlashda", "takliflar_yopildi" -> QTone.Warn; "golib_tanlandi", "shartnoma" -> QTone.Ok; "bekor" -> QTone.Danger; else -> QTone.Neutral
}
private val HARAKAT_NOM = mapOf(
    "tahrir" to "Tahrirlash (saytda)", "tasdiqga" to "Tasdiqqa yuborish", "qaytarish" to "Qaytarish", "elon" to "Tasdiqlash va e’lon qilish", "erta_yopish" to "Muddatdan oldin yopish",
    "ochish" to "Takliflarni ochish", "baholash_saqlash" to "Ball bilan baholash (saytda)", "raund" to "Qayta raund (BAFO)", "golib" to "G‘olib", "shartnoma" to "Shartnomaga bog‘lash",
    "bajarilmoqda" to "Bajarilmoqda deb belgilash", "yopish" to "Yopish", "bekor" to "Bekor qilish",
)

/** «Tender / xarid» va «Ochiq tender»: ro'yxat, karta, holat amallari, taklif berish, savol-javob, g'olib tanlash, yangi tender / ochiq lot. */
@Composable
fun TenderEkran(ctx: KabCtx, ochiq: Boolean) {
    var tanlangan by remember { mutableStateOf<Long?>(null) }
    var yangi by remember { mutableStateOf(false) }
    val id = tanlangan
    when {
        yangi -> if (ochiq) LotForma(ctx, { yangi = false }) { yangi = false; tanlangan = it } else TenderForma(ctx, { yangi = false }) { yangi = false; tanlangan = it }
        id != null -> TenderTafsilotEkran(ctx, id, ochiq) { tanlangan = null }
        else -> TenderRoyxatEkran(ctx, ochiq, onOch = { tanlangan = it }, onYangi = { yangi = true })
    }
}

private enum class TYon(val kod: String, val nom: String) { Meniki("meniki", "Meniki"), Menga("menga", "Menga kelgan"), Ochiq("ochiq", "Ochiq tenderlar") }

/** Ro'yxat qatori: yetkazuvchi kabineti ham shuni ishlatadi. */
@Composable
internal fun TenderRoyxatQatori(ctx: KabCtx, r: TRoyxat, onClick: () -> Unit) {
    val t = ctx.t
    QListRow(
        (r.raqam?.let { "$it · " } ?: "") + r.nom,
        sub = listOfNotNull(t(tenderTurNomi(r.tur)), r.egasiNom, r.muddat?.take(10)?.let { t("Muddat") + ": " + it }).joinToString(" · "),
        meta = r.takliflarSoni?.let { t("Takliflar") + ": " + it },
        trailing = { QChip(t(tenderHolatNomi(r.effektivHolat)), tone = tenderHolatTone(r.effektivHolat)) }, onClick = onClick,
    )
}

@Composable
private fun TenderRoyxatEkran(ctx: KabCtx, ochiq: Boolean, onOch: (Long) -> Unit, onYangi: () -> Unit) {
    val t = ctx.t
    val yonalishlar = if (ochiq) listOf(TYon.Meniki, TYon.Ochiq) else TYon.values().toList()
    var yon by remember { mutableStateOf(TYon.Meniki) }
    var holat by remember { mutableStateOf<String?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(if (ochiq) t("Ochiq tender") else t("Tender / xarid"), Modifier.weight(1f), style = Q.type.titleMedium, color = Q.colors.text)
            QButton(if (ochiq) t("Yangi lot (smetadan)") else t("Yangi tender"), onYangi, kind = QButtonKind.Primary)
        }
        QTabs(yonalishlar, yon, { t(it.nom) }, { yon = it; holat = null })
        QFilterBar(listOf<String?>(null) + TENDER_HOLATLAR, holat, { it?.let { h -> t(tenderHolatNomi(h)) } ?: t("Hammasi") }, { holat = it })
        TenderSahifalar(ctx, yon.kod, holat, soloOchiq = ochiq && yon == TYon.Meniki, onOch = onOch)
    }
}

/** Sahifalab o'qish (keyset): birinchi sahifa + "Yana". */
@Composable
internal fun TenderSahifalar(ctx: KabCtx, yonalish: String, holat: String?, soloOchiq: Boolean = false, onOch: (Long) -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    KYukla(ctx, yonalish + "|" + holat, { ctx.api.tenderRoyxat(yonalish, null, holat) }) { s, _ ->
        var royxat by remember(s) { mutableStateOf(s.qatorlar) }
        var keyin by remember(s) { mutableStateOf(s.keyingiId) }
        var band by remember(s) { mutableStateOf(false) }
        var xato by remember(s) { mutableStateOf<String?>(null) }
        val korinadi = if (soloOchiq) royxat.filter { it.doira == "ochiq" } else royxat
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (korinadi.isEmpty()) QEmpty(t("Tender topilmadi."))
            korinadi.forEach { r -> TenderRoyxatQatori(ctx, r) { onOch(r.id) } }
            xato?.let { QNote(it, tone = QTone.Danger) }
            val k = keyin
            if (k != null) QButton(t("Yana yuklash"), {
                band = true
                scope.launch {
                    when (val n = ctx.api.tenderRoyxat(yonalish, null, holat, k)) {
                        is KOut.Ok -> { royxat = royxat + n.v.qatorlar; keyin = n.v.keyingiId; xato = null }
                        is KOut.Fail -> xato = n.kabMatn(t)
                    }
                    band = false
                }
            }, loading = band)
        }
    }
}

// ------------------------------------------------------------------ yangi tender (oddiy: ochiq doira)

@Composable
private fun TenderForma(ctx: KabCtx, orqaga: () -> Unit, saqlandi: (Long) -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var sarlavha by remember { mutableStateOf("") }
    var tur by remember { mutableStateOf("material") }
    var muddat by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    var tolov by remember { mutableStateOf("") }
    var qatorlar by remember { mutableStateOf(listOf(Triple("", "", ""))) }
    var op by remember { mutableStateOf(ctx.newOp()) }
    val yozuv = qatorlar.mapNotNull { (n, b, m) -> sonOqi(m)?.takeIf { it > 0 && n.isNotBlank() && b.isNotBlank() }?.let { TQatorYozuv(n.trim(), b.trim(), it) } }
    val muddatIsoVal = if (muddat.isBlank()) null else muddatIso(muddat)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        QButton(t("Ro‘yxatga"), orqaga, kind = QButtonKind.Ghost)
        Text(t("Yangi tender (ochiq)"), style = Q.type.titleMedium, color = Q.colors.text)
        QHint(t("Qoralama yaratiladi. Tasdiqqa yuborish va e’lon qilish — tender kartasida. Taklif etilgan doira, byudjet va ball mezonlari — saytda."))
        QInput(sarlavha, { sarlavha = it }, Modifier.fillMaxWidth(), label = t("Sarlavha"))
        QSelect(tur, TENDER_TURLAR, { t(tenderTurNomi(it)) }, { tur = it }, title = t("Turi"), fill = true)
        QDateField(muddat.ifBlank { null }, { muddat = it }, label = t("Takliflar qabul qilish muddati"))
        QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
        QInput(tolov, { tolov = it }, Modifier.fillMaxWidth(), label = t("To‘lov sharti"))
        Text(t("Pozitsiyalar"), style = Q.type.titleSmall, color = Q.colors.text)
        qatorlar.forEachIndexed { i, (n, b, m) ->
            QPanel {
                QInput(n, { v -> qatorlar = qatorlar.toMutableList().also { it[i] = Triple(v, b, m) } }, Modifier.fillMaxWidth(), label = t("Nomi"))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QInput(b, { v -> qatorlar = qatorlar.toMutableList().also { it[i] = Triple(n, v, m) } }, Modifier.weight(1f), label = t("Birlik"))
                    QInput(m, { v -> qatorlar = qatorlar.toMutableList().also { it[i] = Triple(n, b, v) } }, Modifier.weight(1f), label = t("Miqdor"), isError = m.isNotBlank() && (sonOqi(m) ?: 0.0) <= 0.0)
                }
                if (qatorlar.size > 1) QButton(t("O‘chirish"), { qatorlar = qatorlar.toMutableList().also { it.removeAt(i) } }, kind = QButtonKind.Ghost)
            }
        }
        QButton(t("Pozitsiya qo‘shish"), { qatorlar = qatorlar + Triple("", "", "") })
        QButton(t("Qoralamani saqlash"), {
            amal.bajar(scope, ctx, "Qoralama saqlandi.", { ctx.api.tenderSaqla(null, null, tur, "ochiq", muddatIsoVal, sarlavha.trim(), izoh, tolov, null, yozuv, op) }, { r -> op = ctx.newOp(); r.id?.let(saqlandi) })
        }, kind = QButtonKind.Primary, enabled = sarlavha.isNotBlank() && yozuv.isNotEmpty() && (muddat.isBlank() || muddatIsoVal != null), loading = amal.busy)
        KAmalXabar(amal)
    }
}

@Composable
private fun LotForma(ctx: KabCtx, orqaga: () -> Unit, saqlandi: (Long) -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var tur by remember { mutableStateOf("material") }
    var muddat by remember { mutableStateOf("") }
    var nom by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    var op by remember { mutableStateOf(ctx.newOp()) }
    val muddatIsoVal = muddatIso(muddat)
    KYukla(ctx, "lot-obyekt", { ctx.api.obyektlarSavdo() }) { obyektlar, _ ->
        var obyekt by remember(obyektlar) { mutableStateOf(obyektlar.firstOrNull()) }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            QButton(t("Ro‘yxatga"), orqaga, kind = QButtonKind.Ghost)
            Text(t("Yangi ochiq lot (smetadan)"), style = Q.type.titleMedium, color = Q.colors.text)
            QHint(t("Lot obyekt smetasidan server tomonida shakllanadi (pozitsiyalar va hajmlar smetadan olinadi). Bo‘lim tanlash — saytda."))
            QSelect(obyekt, obyektlar, { it.nom }, { obyekt = it }, title = t("Obyekt"), fill = true)
            QSelect(tur, listOf("material", "subpudrat", "texnika_ijara"), { t(tenderTurNomi(it)) }, { tur = it }, title = t("Turi"), fill = true)
            QDateField(muddat.ifBlank { null }, { muddat = it }, label = t("Takliflar qabul qilish muddati"))
            QInput(nom, { nom = it }, Modifier.fillMaxWidth(), label = t("Nomi (ixtiyoriy)"))
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
            QButton(t("Lot yaratish"), {
                amal.bajar(scope, ctx, "Lot yaratildi.", { ctx.api.lotSmetadan(obyekt!!.id, tur, "ochiq", muddatIsoVal!!, nom, izoh, op) }, { r -> op = ctx.newOp(); r.id?.let(saqlandi) })
            }, kind = QButtonKind.Primary, enabled = obyekt != null && muddatIsoVal != null, loading = amal.busy)
            KAmalXabar(amal)
        }
    }
}

// ------------------------------------------------------------------ karta

@Composable
internal fun TenderTafsilotEkran(ctx: KabCtx, rfqId: Long, ochiq: Boolean, orqaga: () -> Unit) {
    val t = ctx.t
    KYukla(ctx, rfqId, { ctx.api.tenderTafsilot(rfqId) }) { td, reload ->
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QButton(t("Ro‘yxatga"), orqaga, kind = QButtonKind.Ghost)
                QButton(t("Yangilash"), reload, kind = QButtonKind.Ghost)
            }
            TenderSarlavha(ctx, td)
            if (td.egasi) TenderHarakatlar(ctx, td, reload)
            if (td.egasi && ochiq) OchiqAmallar(ctx, td, reload)
            TenderQatorlar(ctx, td)
            if (!td.egasi && td.effektivHolat == "elon") TaklifForma(ctx, td, reload)
            TenderTakliflar(ctx, td, ochiq, reload)
            if (td.egasi && td.ochilgan && td.takliflar.isNotEmpty() && "golib" in TenderHolatlar.harakatlar(td.holat, td.ruxsatYoz, td.ruxsatTasdiq, false)) GolibTanlash(ctx, td, reload)
            TenderSavollar(ctx, td, reload)
            TenderBuyurtmalar(ctx, td, reload)
        }
    }
}

@Composable
private fun TenderSarlavha(ctx: KabCtx, td: TTafsilot) {
    val t = ctx.t
    QPanel {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text((td.raqam?.let { "$it · " } ?: "") + td.nom, Modifier.weight(1f), style = Q.type.titleMedium, color = Q.colors.text)
            QChip(t(tenderHolatNomi(td.effektivHolat)), tone = tenderHolatTone(td.effektivHolat))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QChip(t(tenderTurNomi(td.tur)))
            if (td.raund > 1) QChip(t("Raund {n}").replace("{n}", td.raund.toString()), tone = QTone.Accent)
            QChip(td.valyuta)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            QKv(t("Muddat"), td.muddat?.take(16)?.replace('T', ' ') ?: "—")
            if (td.byudjetQqsBilan != null) QKv(t("Byudjet (QQS bilan)"), son(td.byudjetQqsBilan))
            QKv(t("QQS"), td.qqsFoiz?.let { son(it) + "%" } ?: "—")
        }
        td.izoh?.takeIf { it.isNotBlank() }?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.textDim) }
        td.tolovSharti?.takeIf { it.isNotBlank() }?.let { QKv(t("To‘lov sharti"), it) }
        td.golibAsos?.takeIf { it.isNotBlank() }?.let { QKv(t("Tanlash asosi"), it) }
    }
}

@Composable
private fun TenderHarakatlar(ctx: KabCtx, td: TTafsilot, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    val muddatOtdi = td.holat == "elon" && td.effektivHolat == "takliflar_yopildi"
    val tugmalar = TenderHolatlar.harakatlar(td.holat, td.ruxsatYoz, td.ruxsatTasdiq, muddatOtdi).filter { it != "golib" }
    var tanlangan by remember { mutableStateOf<String?>(null) }
    var izoh by remember { mutableStateOf("") }
    var raundMuddat by remember { mutableStateOf("") }
    var shartnoma by remember { mutableStateOf<Shartnoma?>(null) }
    var shartnomalar by remember { mutableStateOf<List<Shartnoma>>(emptyList()) }
    LaunchedEffect(tanlangan) {
        if (tanlangan == "shartnoma") { val r = ctx.api.shartnomalar(); if (r is KOut.Ok) shartnomalar = r.v }
    }
    if (tugmalar.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            tugmalar.forEach { h ->
                QButton(t(HARAKAT_NOM[h] ?: h), {
                    if (h == "tahrir" || h == "baholash_saqlash") ctx.openWeb?.invoke("tender")
                    else { izoh = ""; raundMuddat = ""; shartnoma = null; tanlangan = h }
                }, kind = if (h == "elon" || h == "ochish" || h == "tasdiqga") QButtonKind.Primary else if (h == "bekor") QButtonKind.Danger else QButtonKind.Secondary,
                    enabled = (h != "tahrir" && h != "baholash_saqlash") || ctx.openWeb != null)
            }
        }
        KAmalXabar(amal)
    }
    tanlangan?.let { h ->
        val ga = TenderHolatlar.HARAKAT_GA[h]
        val izohKerak = h == "raund" || (ga != null && TenderHolatlar.izohKerak(td.holat, ga))
        val m = muddatIso(raundMuddat)
        val tayyor = when {
            h == "raund" -> m != null && izoh.trim().length >= 3
            izohKerak -> izoh.trim().length >= 3
            h == "shartnoma" -> shartnoma != null
            else -> true
        }
        QDialog(t(HARAKAT_NOM[h] ?: h), { tanlangan = null }, confirm = t("Bajarish"), dismissText = t("Yopish"), confirmEnabled = tayyor, danger = h == "bekor",
            onConfirm = {
                tanlangan = null
                if (h == "raund") amal.bajar(scope, ctx, "Bajarildi.", { ctx.api.tenderRaund(td.id, td.versiya, m!!, izoh.trim()) }, { reload() })
                else amal.bajar(scope, ctx, "Bajarildi.", { ctx.api.tenderOtish(td.id, td.versiya, ga!!, izoh.trim().ifBlank { null }, if (h == "shartnoma") shartnoma?.id else null) }, { reload() })
            }) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (h == "ochish") QHint(t("Takliflar ochiladi: xaridor tomoni ko‘radi, ochgan kishi va vaqt jurnalga yoziladi."))
                if (h == "raund") QDateField(raundMuddat.ifBlank { null }, { raundMuddat = it }, label = t("Yangi muddat"))
                if (h == "shartnoma") QSelect(shartnoma, shartnomalar, { it.raqam }, { shartnoma = it }, title = t("Shartnoma"), fill = true)
                QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = if (izohKerak) t("Sabab (majburiy)") else t("Izoh"), singleLine = false, minLines = 2)
            }
        }
    }
}

@Composable
private fun OchiqAmallar(ctx: KabCtx, td: TTafsilot, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    QPanel {
        Text(t("Ochiq tender amallari"), style = Q.type.titleSmall, color = Q.colors.text)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QButton(t("Ko‘rsatish"), { amal.bajar(scope, ctx, "Bajarildi.", { ctx.api.korsatish(td.id, true) }, { reload() }) }, loading = amal.busy)
            QButton(t("Yashirish"), { amal.bajar(scope, ctx, "Bajarildi.", { ctx.api.korsatish(td.id, false) }, { reload() }) }, loading = amal.busy)
        }
        if (td.ochilgan) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QButton(t("Narx manbasiga yozish"), { amal.bajar(scope, ctx, "Bajarildi.", { ctx.api.narxManba(td.id) }, { reload() }) }, loading = amal.busy)
            QButton(t("Ish topshirig‘i"), { amal.bajar(scope, ctx, "Bajarildi.", { ctx.api.ishQadam(td.id, "topshiriq") }, { reload() }) }, loading = amal.busy)
            QButton(t("Shartnoma havolasi"), { amal.bajar(scope, ctx, "Bajarildi.", { ctx.api.ishQadam(td.id, "shartnoma") }, { reload() }) }, loading = amal.busy)
        }
        val h = ctx.hujjat
        if (h != null) {
            if (td.ochilgan) uz.anncorp.qurai.ui.hujjat.HujjatTugma(
                t, h, t("Bayonnoma (Excel)"), t("Bayonnoma yuklab olinsinmi?"), listOf(td.nom),
                { dz ->
                    val r = ctx.api.bayonnoma(td.id)
                    val b = (r as? uz.anncorp.qurai.ui.kompaniya.KOut.Ok)?.v ?: throw IllegalStateException((r as uz.anncorp.qurai.ui.kompaniya.KOut.Fail).kabMatn(t))
                    TenderBayonnoma.spec(b, ctx.api.kompaniyaId, dz)
                },
            )
        } else ctx.openWeb?.let { web -> QButton(t("Bayonnoma (Excel) — saytda"), { web("tender-ochiq") }, kind = QButtonKind.Ghost) }
        KAmalXabar(amal)
    }
}

@Composable
private fun TenderQatorlar(ctx: KabCtx, td: TTafsilot) {
    val t = ctx.t
    Text(t("Pozitsiyalar") + " (" + td.qatorlar.size + ")", style = Q.type.titleSmall, color = Q.colors.text)
    td.qatorlar.forEach { q ->
        QListRow("${q.qatorNo}. ${q.nom}", sub = q.yetkazishJoyi, meta = son(q.miqdor) + " " + q.birlik,
            trailing = if (q.yutganim == true) ({ QChip(t("Siz yutdingiz"), tone = QTone.Ok) }) else null)
    }
}

@Composable
private fun TenderTakliflar(ctx: KabCtx, td: TTafsilot, ochiq: Boolean, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    val muhr = td.egasi && !td.ochilgan && (td.effektivHolat == "elon" || td.effektivHolat == "takliflar_yopildi")
    if (td.egasi || td.takliflar.isNotEmpty()) Text(t("Takliflar") + (td.takliflarSoni?.let { " ($it)" } ?: ""), style = Q.type.titleSmall, color = Q.colors.text)
    if (muhr) { QNote(t("Takliflar muhrlangan: muddat tugagach «Takliflarni ochish» tugmasi paydo bo‘ladi. Ungacha faqat soni ko‘rinadi.")); return }
    if (td.egasi && td.takliflar.isEmpty()) QEmpty(t("Taklif kelmagan."))
    val nomi = td.qatorlar.associate { it.id to it.nom }
    td.takliflar.forEach { k ->
        QPanel {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(k.nom ?: t("Ishtirokchi"), Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                QChip(k.holat)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                QKv(t("QQS"), k.qqsFoiz?.let { son(it) + "%" } ?: "—"); QKv(t("Yetkazish (QQS siz)"), son(k.yetkazishNarx))
                QKv(t("Amal (kun)"), k.amalKun?.toString() ?: "—"); QKv(t("Kafolat (oy)"), k.kafolatOy?.toString() ?: "—")
            }
            k.tolovSharti?.takeIf { it.isNotBlank() }?.let { QKv(t("To‘lov sharti"), it) }
            k.qatorlar.forEach { q ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(nomi[q.rfqQatorId] ?: "#${q.rfqQatorId}", Modifier.weight(1f), style = Q.type.bodySmall, color = Q.colors.textDim)
                    Text(son(q.narx) + (q.muddatKun?.let { " · $it " + t("kun") } ?: ""), style = Q.type.bodySmall, color = Q.colors.text)
                }
            }
            QHint(t("Narxlar QQS siz, server qiymati."))
            if (ochiq && td.egasi && td.ochilgan) QButton(t("Aloqa o‘rnatish"), { amal.bajar(scope, ctx, "Aloqa o‘rnatildi.", { ctx.api.aloqaOrnat(td.id, k.id) }, { reload() }) }, loading = amal.busy)
        }
    }
    KAmalXabar(amal)
}

@Composable
private fun GolibTanlash(ctx: KabCtx, td: TTafsilot, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var tanlov by remember { mutableStateOf<Map<Long, Long>>(emptyMap()) }
    var asos by remember { mutableStateOf("") }
    var yakun by remember { mutableStateOf(true) }
    val guruh = tanlov.entries.groupBy({ it.value }, { it.key }).map { (k, q) -> k to q }
    QPanel {
        Text(t("G‘olibni tanlash"), style = Q.type.titleSmall, color = Q.colors.text)
        QHint(t("Har pozitsiya uchun g‘olib taklifni belgilang. Narxlar yuqoridagi takliflarda."))
        td.qatorlar.forEach { q ->
            val variantlar = td.takliflar.filter { k -> k.qatorlar.any { it.rfqQatorId == q.id } }
            Text("${q.qatorNo}. ${q.nom}", style = Q.type.bodySmall, color = Q.colors.text)
            QFilterBar(listOf<Long?>(null) + variantlar.map { it.id }, tanlov[q.id], { id -> if (id == null) "—" else (variantlar.first { it.id == id }.nom ?: "#$id") + " · " + son(variantlar.first { it.id == id }.qatorlar.first { it.rfqQatorId == q.id }.narx) },
                { id -> tanlov = if (id == null) tanlov - q.id else tanlov + (q.id to id) })
        }
        QInput(asos, { asos = it }, Modifier.fillMaxWidth(), label = t("Tanlash asosi (majburiy, kamida 10 belgi)"), singleLine = false, minLines = 3)
        QFilterBar(listOf(true, false), yakun, { if (it) t("Yakuniy (buyurtmalar yaratiladi)") else t("Oraliq") }, { yakun = it })
        QButton(t("G‘olibni tasdiqlash"), {
            amal.bajar(scope, ctx, "G‘olib tanlandi, buyurtmalar yaratildi.", { ctx.api.tenderGolib(td.id, td.versiya, guruh, asos.trim(), yakun) }, { reload() })
        }, kind = QButtonKind.Primary, enabled = guruh.isNotEmpty() && asos.trim().length >= 10, loading = amal.busy)
        KAmalXabar(amal)
    }
}

@Composable
private fun TaklifForma(ctx: KabCtx, td: TTafsilot, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    val mening = td.takliflar.firstOrNull { it.holat == "berildi" || it.holat == "faol" }
    fun boshi(rid: Long) = mening?.qatorlar?.firstOrNull { it.rfqQatorId == rid }
    var narx by remember(td.id, mening?.id) { mutableStateOf(td.qatorlar.associate { it.id to xomSon(boshi(it.id)?.narx) }) }
    var muddatKun by remember(td.id, mening?.id) { mutableStateOf(td.qatorlar.associate { it.id to (boshi(it.id)?.muddatKun?.toString() ?: "") }) }
    var qqs by remember(td.id, mening?.id) { mutableStateOf(xomSon(mening?.qqsFoiz ?: td.qqsFoiz)) }
    var yetkazish by remember(td.id, mening?.id) { mutableStateOf(xomSon(mening?.yetkazishNarx)) }
    var tolov by remember(td.id, mening?.id) { mutableStateOf(mening?.tolovSharti.orEmpty()) }
    var amalKun by remember(td.id, mening?.id) { mutableStateOf(mening?.amalKun?.toString().orEmpty()) }
    var kafolat by remember(td.id, mening?.id) { mutableStateOf(mening?.kafolatOy?.toString().orEmpty()) }
    var izoh by remember(td.id, mening?.id) { mutableStateOf(mening?.izoh.orEmpty()) }
    var op by remember { mutableStateOf(ctx.newOp()) }
    val qatorlar = td.qatorlar.mapNotNull { q -> sonOqi(narx[q.id].orEmpty())?.let { n -> TTaklifYozuvQator(q.id, n, sonOqi(muddatKun[q.id].orEmpty())?.roundToInt()) } }
    val foiz = sonOqi(qqs)
    QPanel {
        Text(if (mening != null) t("Sizning taklifingiz (muddatgacha o‘zgartirish mumkin)") else t("Taklif berish"), style = Q.type.titleSmall, color = Q.colors.text)
        QHint(t("Narxlar QQS siz. Taklif muddat tugaguncha xaridorga ko‘rinmaydi."))
        td.qatorlar.forEach { q ->
            Text("${q.qatorNo}. ${q.nom} · " + son(q.miqdor) + " " + q.birlik, style = Q.type.bodySmall, color = Q.colors.text)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QInput(narx[q.id].orEmpty(), { v -> narx = narx + (q.id to v) }, Modifier.weight(1f), label = t("Birlik narxi"), isError = !narx[q.id].isNullOrBlank() && sonOqi(narx[q.id].orEmpty()) == null)
                QInput(muddatKun[q.id].orEmpty(), { v -> muddatKun = muddatKun + (q.id to v) }, Modifier.weight(1f), label = t("Muddat (kun)"))
            }
        }
        QInput(qqs, { qqs = it }, Modifier.fillMaxWidth(), label = t("QQS stavkasi (%)"), isError = foiz == null || foiz > 100)
        QInput(yetkazish, { yetkazish = it }, Modifier.fillMaxWidth(), label = t("Yetkazish narxi (QQS siz)"))
        QInput(tolov, { tolov = it }, Modifier.fillMaxWidth(), label = t("To‘lov sharti"))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(amalKun, { amalKun = it }, Modifier.weight(1f), label = t("Taklif amal qilish (kun)"))
            QInput(kafolat, { kafolat = it }, Modifier.weight(1f), label = t("Kafolat (oy)"))
        }
        QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(if (mening != null) t("Yangilash") else t("Taklif yuborish"), {
                val shart = TTaklifShart(foiz!!, sonOqi(yetkazish), tolov.trim(), sonOqi(amalKun)?.roundToInt(), sonOqi(kafolat)?.roundToInt())
                amal.bajar(scope, ctx, if (mening != null) "Taklif yangilandi." else "Taklif yuborildi.", { ctx.api.tenderTaklif(td.id, qatorlar, izoh.trim(), shart, op) }, { op = ctx.newOp(); reload() })
            }, kind = QButtonKind.Primary, enabled = qatorlar.isNotEmpty() && foiz != null && foiz <= 100, loading = amal.busy)
            if (mening != null) QButton(t("Qaytarib olish"), { amal.bajar(scope, ctx, "Taklif qaytarib olindi.", { ctx.api.tenderTaklifQaytar(mening.id, mening.versiya) }, { reload() }) }, loading = amal.busy)
        }
        if (qatorlar.isEmpty()) QHint(t("Kamida bitta pozitsiyaga narx kiriting."))
        KAmalXabar(amal)
    }
}

@Composable
private fun TenderSavollar(ctx: KabCtx, td: TTafsilot, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var savol by remember { mutableStateOf("") }
    val javoblar = remember { mutableStateOf<Map<Long, String>>(emptyMap()) }
    Text(t("Savol-javob"), style = Q.type.titleSmall, color = Q.colors.text)
    if (td.savollar.isEmpty()) QHint(t("Savol yo‘q."))
    td.savollar.forEach { s ->
        QPanel {
            Text(s.savol, style = Q.type.bodyMedium, color = Q.colors.text)
            if (s.javob != null) Text(s.javob, style = Q.type.bodySmall, color = Q.colors.textDim)
            else if (td.egasi) {
                val v = javoblar.value[s.id].orEmpty()
                QInput(v, { x -> javoblar.value = javoblar.value + (s.id to x) }, Modifier.fillMaxWidth(), label = t("Javob"), singleLine = false, minLines = 2)
                QButton(t("Javob berish (hammaga ochiq)"), { amal.bajar(scope, ctx, "Javob berildi.", { ctx.api.tenderJavob(s.id, v.trim(), true) }, { reload() }) }, enabled = v.isNotBlank(), loading = amal.busy)
            }
        }
    }
    if (!td.egasi && td.effektivHolat == "elon") {
        QInput(savol, { savol = it }, Modifier.fillMaxWidth(), label = t("Savol (kamida 5 belgi)"), singleLine = false, minLines = 2)
        QButton(t("Savol berish"), { amal.bajar(scope, ctx, "Savol yuborildi.", { ctx.api.tenderSavolBer(td.id, savol.trim()) }, { savol = ""; reload() }) }, enabled = savol.trim().length >= 5, loading = amal.busy)
    }
    KAmalXabar(amal)
}

@Composable
private fun TenderBuyurtmalar(ctx: KabCtx, td: TTafsilot, reload: () -> Unit) {
    val t = ctx.t
    if (td.buyurtmalar.isEmpty()) return
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    Text(t("Buyurtmalar"), style = Q.type.titleSmall, color = Q.colors.text)
    td.buyurtmalar.forEach { b ->
        QPanel {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("#${b.id} · " + (b.ijrochiNom ?: ""), Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                QChip(t(BuyurtmaHolatlar.NOMI[b.holat] ?: b.holat))
            }
            QKv(t("Summa (QQS siz)"), son(b.summaNdsSiz))
            if (b.baho != null) QKv(t("Baho"), son(b.baho))
            if (td.egasi && td.ruxsatYoz && b.baho == null && b.holat in listOf("qabul_qilindi_yakuniy", "qisman", "nizo")) {
                Text(t("Yetkazuvchini baholang") + ":", style = Q.type.bodySmall, color = Q.colors.textDim)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    (1..5).forEach { n -> QButton(n.toString(), { amal.bajar(scope, ctx, "Baho saqlandi.", { ctx.api.tenderBahoBer(b.id, n.toDouble()) }, { reload() }) }, loading = amal.busy) }
                }
            }
        }
    }
    KAmalXabar(amal)
}
