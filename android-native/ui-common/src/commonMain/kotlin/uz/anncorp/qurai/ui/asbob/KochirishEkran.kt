package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTable
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.components.isoToDisplay
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.menyu.QBand
import uz.anncorp.qurai.ui.theme.Q

/* «Boshqa obyektga ko‘chirish»: one document moves a material from one object to another; the journal below it cancels a document with a reason. */

private const val OGOH = "Material miqdori ko‘chadi. Xarajati hozircha beruvchi obyektda qoladi: qoidasi rahbar qarorini kutmoqda."
private const val KORINADI = 200
private const val TASDIQDA = 12

private class KoMalumot(val qoldiqlar: KoQoldiqlar, val royxat: List<KoHujjat>)

private suspend fun koOqi(api: KochirishApi, t: (String) -> String): KOut<KoMalumot> {
    val royxat = when (val r = api.royxat()) {
        is KOut.Fail -> return koOqishXatosi(r, t)
        is KOut.Ok -> r.v
    }
    return when (val q = api.qoldiqlar()) {
        is KOut.Fail -> koOqishXatosi(q, t)
        is KOut.Ok -> KOut.Ok(KoMalumot(q.v, royxat))
    }
}

private fun koOqishXatosi(f: KOut.Fail, t: (String) -> String): KOut.Fail =
    if (f.kind == KFail.OFFLINE || f.message != null || f.code == null) f else f.copy(message = koXatoMatni(KoNatija.Rad(f.code), t))

/** The answer in the shape [AAmal] shows; a lost connection keeps its own text («the form is kept»). */
private fun KoNatija.kout(t: (String) -> String): KOut<Long?> = when (this) {
    is KoNatija.Bajarildi -> KOut.Ok(raqam)
    is KoNatija.Rad -> KOut.Fail(if (kod == "NETWORK") KFail.OFFLINE else KFail.OTHER, kod, koXatoMatni(this, t))
}

@Composable
fun KochirishEkran(ctx: AsbobCtx) {
    val api = remember(ctx) { KochirishApi(ctx.tr, ctx.kompaniyaId, ctx.newOp) }
    val amal = remember(ctx.kompaniyaId) { AAmal() }
    var bekor by remember(ctx.kompaniyaId) { mutableStateOf<KoHujjat?>(null) }
    AYukla(ctx, ctx.kompaniyaId, { koOqi(api, ctx.t) }) { m, yangila ->
        if (ctx.keng) Row(Modifier.fillMaxSize().padding(12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(Modifier.weight(0.45f).fillMaxHeight().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) { KoForma(ctx, api, m.qoldiqlar, amal, yangila) }
            Column(Modifier.weight(0.55f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                var tanlangan by remember { mutableStateOf<Long?>(null) }
                Text(ctx.t("Ko‘chirish hujjatlari"), style = Q.type.titleMedium, color = Q.colors.text)
                QTable(
                    m.royxat, koUstunlar(ctx.t), Modifier.weight(1f).fillMaxWidth(), key = { it.id }, onClick = { tanlangan = it.id }, selected = { it.id == tanlangan },
                    empty = ctx.t("Hali ko‘chirish hujjati yo‘q."),
                    menyu = { h -> if (h.bekor) emptyList() else listOf(QBand(ctx.t("Bekor qilish")) { bekor = h }) },
                )
                m.royxat.firstOrNull { it.id == tanlangan }?.let { h -> KoKarta(h, ctx.t) { bekor = h } }
            }
        } else ASahifa {
            KoForma(ctx, api, m.qoldiqlar, amal, yangila)
            Text(ctx.t("Ko‘chirish hujjatlari"), style = Q.type.titleMedium, color = Q.colors.text)
            if (m.royxat.isEmpty()) QEmpty(ctx.t("Hali ko‘chirish hujjati yo‘q."))
            m.royxat.forEach { h -> KoKarta(h, ctx.t) { bekor = h } }
        }
        bekor?.let { h ->
            KoBekorOyna(ctx, api, h, { bekor = null }) { bekor = null; amal.xabar = true to ctx.t("Hujjat bekor qilindi, material qaytdi"); yangila() }
        }
    }
}

private fun koMateriallar(h: KoHujjat): String = h.materiallar.joinToString(", ") { (it.nom + " " + kbHajm(it.miqdor) + " " + it.birlik.orEmpty()).trim() }

private fun koUstunlar(t: (String) -> String): List<QCol<KoHujjat>> = listOf(
    QCol(t("Raqam"), 70.dp, numeric = true, sort = { it.raqam }) { it.raqam?.toString() ?: "—" },
    QCol(t("Sana"), 100.dp, sort = { it.sana }) { isoToDisplay(it.sana) },
    QCol(t("Qayerdan"), 150.dp, sort = { it.beruvchi }) { it.beruvchi },
    QCol(t("Qayerga"), 150.dp, sort = { it.qabul }) { it.qabul },
    QCol(t("Materiallar"), 240.dp) { koMateriallar(it) },
    QCol(t("Holat"), 110.dp, sort = { it.bekor }) { if (it.bekor) t("Bekor qilingan") else t("Yozildi") },
)

@Composable
private fun KoKarta(h: KoHujjat, t: (String) -> String, onBekor: () -> Unit) = QPanel {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("№" + (h.raqam?.toString() ?: "—") + " · " + isoToDisplay(h.sana), Modifier.weight(1f), style = Q.type.titleSmall, color = Q.colors.text)
        if (h.bekor) QChip(t("Bekor qilingan"), tone = QTone.Warn) else QButton(t("Bekor qilish"), onBekor, kind = QButtonKind.Ghost)
    }
    Text(h.beruvchi + " → " + h.qabul, style = Q.type.bodyMedium, color = Q.colors.text)
    QHint(koMateriallar(h))
    if (h.sabab.isNotBlank()) QHint(h.sabab)
    if (h.bekor && !h.bekorSabab.isNullOrBlank()) QHint(t("Bekor qilingan") + ": " + h.bekorSabab)
}

@Composable
private fun KoForma(ctx: AsbobCtx, api: KochirishApi, q: KoQoldiqlar, amal: AAmal, yangila: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val beruvchilar = ctx.obyektlar.filter { o -> q.qatorlar.any { it.obyektId == o.id } }
    var beruvchi by rememberSaveable(ctx.kompaniyaId) { mutableStateOf(ctx.obyektId?.takeIf { id -> beruvchilar.any { it.id == id } }) }
    var qabul by rememberSaveable(ctx.kompaniyaId) { mutableStateOf<Long?>(null) }
    var sana by rememberSaveable { mutableStateOf(ctx.bugun()) }
    var sabab by rememberSaveable { mutableStateOf("") }
    var qidiruv by rememberSaveable { mutableStateOf("") }
    var miqdorlar by rememberSaveable(ctx.kompaniyaId) { mutableStateOf(mapOf<String, String>()) }
    // One id per filled-in form: the same data keeps it, a changed form gets a new one.
    var opKalit by rememberSaveable { mutableStateOf("") }
    var op by rememberSaveable { mutableStateOf("") }
    var tasdiq by remember { mutableStateOf<KoYozuv?>(null) }

    val bor = q.qatorlar.filter { it.obyektId == beruvchi }
    val yozilgan = bor.filter { !miqdorlar[it.nom].isNullOrBlank() }
    fun xatosi(x: KoQoldiq): String? {
        val s = miqdorlar[x.nom]?.takeIf { it.isNotBlank() } ?: return null
        val son = koMiqdor(s)?.toDouble() ?: return t("Musbat son kiriting")
        return if (son > x.qoldiq) t("Beruvchi obyektda bu miqdor yo‘q.") else null
    }
    val kelajak = sana > ctx.bugun()
    val a = beruvchi
    val b = qabul
    val yozuv: KoYozuv? = if (a != null && b != null && a != b && yozilgan.isNotEmpty() && yozilgan.none { xatosi(it) != null } && sabab.trim().length >= 3 && !kelajak)
        KoYozuv(a, b, sana, sabab, yozilgan.map { KoQator(it.nom, it.birlik, koMiqdor(miqdorlar[it.nom].orEmpty()).orEmpty()) }) else null

    fun yubor(y: KoYozuv) {
        val kalit = api.yozBody(y, "").toString()
        if (kalit != opKalit) { opKalit = kalit; op = ctx.newOp() }
        val id = op
        amal.bajar(scope, ctx, "Yozildi", { api.yoz(y, id).kout(t) }) { raqam ->
            miqdorlar = emptyMap(); sabab = ""; qabul = null; opKalit = ""
            amal.xabar = true to t("Ko‘chirildi: hujjat №{n}").replace("{n}", raqam?.toString() ?: "—")
            yangila()
        }
    }

    QCard(title = t("Boshqa obyektga ko‘chirish")) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QHint(t(OGOH))
            if (ctx.obyektlar.size < 2) QNote(t("Ko‘chirish uchun kamida ikkita obyekt kerak."), tone = QTone.Warn)
            if (!q.toliq) QNote(t("Ro‘yxat to‘liq emas: hamma qator olinmadi."), tone = QTone.Warn)
            QSelect(
                beruvchilar.firstOrNull { it.id == beruvchi }, beruvchilar, { it.nom }, { beruvchi = it.id; miqdorlar = emptyMap(); if (qabul == it.id) qabul = null },
                placeholder = t("Obyekt tanlang"), title = t("Qaysi obyektdan"), fill = true,
            )
            QSelect(
                ctx.obyektlar.firstOrNull { it.id == qabul }, ctx.obyektlar.filter { it.id != beruvchi }, { it.nom }, { qabul = it.id },
                placeholder = t("Obyekt tanlang"), title = t("Qaysi obyektga"), fill = true,
            )
            if (beruvchi != null) {
                Text(t("Obyektda turgan materiallar"), style = Q.type.labelMedium, color = Q.colors.textDim)
                if (bor.size > 6) QSearchField(qidiruv, { qidiruv = it }, placeholder = t("Material nomi bo‘yicha…"))
                val s = qidiruv.trim()
                // A row with a typed quantity stays visible whatever the search says.
                val topilgan = bor.filter { !miqdorlar[it.nom].isNullOrBlank() || it.nom.contains(s, ignoreCase = true) }
                if (topilgan.isEmpty()) QHint(t("Bu obyektda ko‘chiradigan material yo‘q."))
                val korinadi = topilgan.filterIndexed { i, x -> i < KORINADI || !miqdorlar[x.nom].isNullOrBlank() }
                korinadi.forEach { x -> KoMaterialQator(x, miqdorlar[x.nom].orEmpty(), xatosi(x), t) { v -> miqdorlar = miqdorlar + (x.nom to v) } }
                if (topilgan.size > korinadi.size) QHint(t("Yana {n} ta material bor. Qidiruvni aniqlashtiring.").replace("{n}", (topilgan.size - korinadi.size).toString()))
            }
            QInput(sabab, { sabab = it.take(500) }, Modifier.fillMaxWidth(), label = t("Nega ko‘chirilyapti"))
            QDateField(sana, { sana = it }, Modifier.fillMaxWidth(), label = t("Sana"))
            if (kelajak) QNote(t("Sana kelajakda bo‘lishi mumkin emas."), tone = QTone.Danger)
            AAmalXabar(amal)
            QButton(t("Ko‘chirish"), { tasdiq = yozuv }, kind = QButtonKind.Primary, enabled = yozuv != null && !amal.band, loading = amal.band)
        }
    }
    tasdiq?.let { y ->
        QDialog(t("Boshqa obyektga ko‘chirish"), { tasdiq = null }, confirm = t("Ko‘chirish"), onConfirm = { tasdiq = null; yubor(y) }, dismissText = t("Bekor qilish")) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                fun nom(id: Long) = ctx.obyektlar.firstOrNull { it.id == id }?.nom ?: "#$id"
                Text(nom(y.beruvchiId) + " → " + nom(y.qabulId) + " · " + isoToDisplay(y.sana), style = Q.type.bodyMedium, color = Q.colors.text)
                y.qatorlar.take(TASDIQDA).forEach { x -> Text("• " + x.nom + ": " + kbHajm(x.miqdor.toDoubleOrNull()) + " " + x.birlik.orEmpty(), style = Q.type.bodySmall, color = Q.colors.text) }
                if (y.qatorlar.size > TASDIQDA) QHint(t("Yana {n} ta material").replace("{n}", (y.qatorlar.size - TASDIQDA).toString()))
                QHint(y.sabab.trim())
            }
        }
    }
}

@Composable
private fun KoMaterialQator(x: KoQoldiq, qiymat: String, xato: String?, t: (String) -> String, onQiymat: (String) -> Unit) {
    val birlik = x.birlik ?: "—"
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) {
                Text(x.nom, style = Q.type.bodyMedium, color = Q.colors.text)
                QHint(t("bor") + ": " + kbHajm(x.qoldiq) + " " + birlik)
            }
            QInput(
                qiymat, onQiymat, Modifier.width(140.dp), isError = xato != null, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                trailing = { Text(birlik, style = Q.type.bodySmall, color = Q.colors.textMute) },
            )
        }
        if (xato != null) Text(xato + " · " + t("bor") + ": " + kbHajm(x.qoldiq) + " " + birlik, style = Q.type.bodySmall, color = Q.colors.danger)
    }
}

@Composable
private fun KoBekorOyna(ctx: AsbobCtx, api: KochirishApi, h: KoHujjat, onYop: () -> Unit, onBekor: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember(h.id) { AAmal() }
    var sabab by rememberSaveable(h.id) { mutableStateOf("") }
    QDialog(
        t("Ko‘chirish №{n} ni bekor qilish").replace("{n}", h.raqam?.toString() ?: "—"), { if (!amal.band) onYop() }, confirm = t("Hujjatni bekor qilish"),
        onConfirm = { amal.bajar(scope, ctx, "Hujjat bekor qilindi, material qaytdi", { api.bekor(h.id, sabab).kout(t) }) { onBekor() } },
        dismissText = t("Yopish"), confirmEnabled = sabab.trim().length >= 3 && !amal.band, danger = true,
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(t("Material «{nom}» obyektiga qaytadi. Hujjat ro‘yxatda «bekor» bo‘lib qoladi.").replace("{nom}", h.beruvchi), style = Q.type.bodySmall, color = Q.colors.text)
            QInput(sabab, { sabab = it.take(500) }, Modifier.fillMaxWidth(), label = t("Sababi"))
            AAmalXabar(amal)
        }
    }
}
