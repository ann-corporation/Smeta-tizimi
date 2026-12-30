package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSectionLabel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTable
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.theme.Q

private val TN_DAVR = linkedMapOf("3" to "3 oy", "6" to "6 oy", "12" to "12 oy", "hammasi" to "Hammasi")
private const val TN_MATERIAL = "Materiallar"
private const val TN_TAMINOTCHI = "Ta’minotchilar"
private const val TN_YOPILGAN = "Arzon yopilgan ishlar"

private fun tnTon(daraja: String): QTone = when (daraja) { "shubhali" -> QTone.Danger; "kuzatuv" -> QTone.Warn; "normal" -> QTone.Ok; else -> QTone.Neutral }

/** Who sells dearer and how prices moved, for the whole company or one object. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TaminotNazoratEkran(ctx: AsbobCtx) {
    val api = remember(ctx) { TaminotNazoratApi(ctx.tr, ctx.kompaniyaId) }
    val t = ctx.t
    var bolim by remember { mutableStateOf(TN_MATERIAL) }
    var davr by remember { mutableStateOf("12") }
    var obyekt by remember(ctx.kompaniyaId, ctx.obyektId) { mutableStateOf(ctx.obyektId) }
    var tanlangan by remember(davr, obyekt, ctx.kompaniyaId) { mutableStateOf<TnMaterial?>(null) }
    ASahifa {
        QHint(t("Material narxi qanday o‘zgargan, kim qimmat sotgan va qancha ortiqcha to‘langan. Narxlar QQS siz."))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AObyektTanla(ctx, obyekt, { obyekt = it }, bosh = "Hamma obyektlar")
            if (bolim != TN_YOPILGAN) QSelect(davr, TN_DAVR.keys.toList(), { t(TN_DAVR[it] ?: it) }, { davr = it }, title = t("Davr"), minWidth = 120)
        }
        QTabs(listOf(TN_MATERIAL, TN_TAMINOTCHI, TN_YOPILGAN), bolim, { t(it) }, { bolim = it; tanlangan = null })
        val m = tanlangan
        if (bolim == TN_YOPILGAN) AYukla(ctx, "tn-yopilgan" to obyekt, { api.yopilgan(obyekt) }) { x, _ -> TnYopilganBolim(ctx, x) }
        else if (m != null) {
            QButton(t("Ro‘yxatga qaytish"), { tanlangan = null }, kind = QButtonKind.Ghost)
            TnMaterialBosh(ctx, m)
            AYukla(ctx, listOf(m.kalit, davr, obyekt), { api.toliq(m.kalit, davr, obyekt) }) { x, _ -> TnMaterialTafsil(ctx, x) }
        } else AYukla(ctx, Triple("tn-xulosa", davr, obyekt), { api.xulosa(davr, obyekt) }) { x, _ ->
            TnQamrov(ctx, x)
            if (bolim == TN_MATERIAL) TnMateriallar(ctx, x) { tanlangan = it } else TnTaminotchilar(ctx, x)
        }
        MoliyaSaytda(ctx, "Narx kiritish, 1C importi va obyekt bo‘yicha «Narx harakati» — saytda.", "taminot-nazorat")
    }
}

@Composable
private fun TnMatn(matn: String) = Text(matn, style = Q.type.bodySmall, color = Q.colors.text)

/** How much of the receipts has a price at all, and why the rest has none. */
@Composable
private fun TnQamrov(ctx: AsbobCtx, n: TnXulosa) = QPanel {
    val t = ctx.t
    val narxli = n.narxliSoni + n.chetda
    TnMatn(t("{j} ta kirimdan {n} tasida narx bor.").moliyaQoy("j" to n.kirimSoni, "n" to narxli) + (if (narxli == 0L && n.kirimSoni > 0 && n.narxRuxsat) " " + t("Narx yozilmaguncha tizim hech kimni baholay olmaydi.") else ""))
    if (!n.narxRuxsat) QNote(t("Narxlarni ko‘rishga ruxsatingiz yo‘q — ular «noma’lum» bo‘lib turadi."), tone = QTone.Warn)
    else {
        QKv(t("Ortiqcha to‘langan (taxmin)"), tnPul(t, n.ortiqcha))
        QHint(t("Solishtirilgan kirim: {s} ta, kamida {k} ta kerak.").moliyaQoy("s" to n.solishtirilgan, "k" to n.kerak))
        if (n.sabab.isNotEmpty()) {
            QHint(t("{n} ta kirimda narx yo‘q. Sababi:").moliyaQoy("n" to n.sabab.sumOf { it.second }))
            n.sabab.forEach { (k, soni) -> QHint("$soni — " + t(TN_NARXSIZ[k] ?: k)) }
        }
        if (n.nomalum > 0) QHint(t("{n} ta narxning QQS holati yozilmagan: ular faqat bir-biri bilan solishtiriladi.").moliyaQoy("n" to n.nomalum))
        if (n.chetda > 0) QHint(t("QQS holati boshqacha bo‘lgan {n} ta narx solishtirilmadi.").moliyaQoy("n" to n.chetda))
        if (n.taxminiy > 0) QHint(t("{n} ta narx taxminiy: o‘z hujjatidan emas, o‘rtacha yoki yaqin oydagi fakturadan olingan.").moliyaQoy("n" to n.taxminiy))
        if (n.tashlangan > 0) QHint(t("{n} ta kirimda nom yoki birlik yo‘q — hisobga kirmadi.").moliyaQoy("n" to n.tashlangan))
    }
    QHint(t("Bu statistik belgi, isbot emas: sifat, yetkazib berish va to‘lov sharti farq qilishi mumkin. Qarordan oldin hujjatni ko‘ring."))
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TnMateriallar(ctx: AsbobCtx, n: TnXulosa, onTanla: (TnMaterial) -> Unit) {
    val t = ctx.t
    var qidiruv by remember { mutableStateOf("") }
    var daraja by remember { mutableStateOf<String?>(null) }
    if (n.materiallar.isEmpty()) { QEmpty(t("Bu davrda kirim yo‘q. Davrni kengaytiring yoki boshqa obyektni tanlang.")); return }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        TN_DARAJA.forEach { (k, nom) ->
            QButton(t(nom) + " " + (n.darajalar[k] ?: 0L), { daraja = if (daraja == k) null else k }, kind = if (daraja == k) QButtonKind.Primary else QButtonKind.Secondary)
        }
    }
    QSearchField(qidiruv, { qidiruv = it }, placeholder = t("Material qidirish"))
    val korinadi = remember(n, daraja, qidiruv) { val q = moliyaKalit(qidiruv); n.materiallar.filter { (daraja == null || it.daraja == daraja) && (q.isEmpty() || q in moliyaKalit(it.nomi)) } }
    if (korinadi.isEmpty()) QEmpty(t("Bunday material topilmadi."))
    else if (ctx.keng) QTable(
        korinadi.take(MOLIYA_CHEGARA),
        listOf<QCol<TnMaterial>>(
            QCol(t("Xulosa"), 120.dp, sort = { TN_DARAJA.keys.indexOf(it.daraja) }) { t(TN_DARAJA[it.daraja] ?: it.daraja) },
            QCol(t("Material"), 300.dp, sort = { it.nomi }) { it.nomi },
            QCol(t("Birlik"), 80.dp) { it.birligi ?: "—" },
            QCol(t("Oxirgi narx"), 130.dp, numeric = true, sort = { it.oxirgi?.narx }) { tnPul(t, it.oxirgi?.narx) },
            QCol(t("Sana"), 110.dp, sort = { it.oxirgi?.sana }) { moliyaSana(it.oxirgi?.sana) },
            QCol(t("Ta’minotchi"), 200.dp, sort = { it.oxirgi?.taminotchi }) { it.oxirgi?.taminotchi ?: "—" },
            QCol(t("Eng arzon"), 130.dp, numeric = true) { tnPul(t, it.min) },
            QCol(t("O‘rta (mediana)"), 140.dp, numeric = true) { tnPul(t, it.mediana) },
            QCol(t("Eng qimmat"), 130.dp, numeric = true) { tnPul(t, it.max) },
            QCol(t("Smeta narxi"), 130.dp, numeric = true) { tnPul(t, it.smeta) },
            QCol(t("Smetadan farq"), 120.dp, numeric = true, sort = { it.smetaFarq }) { if (it.smetaFarq == null) "—" else tnFoiz(t, it.smetaFarq, true) },
            QCol(t("Xavf ostida"), 140.dp, numeric = true, sort = { it.xavf }) { if (it.xavf == null || it.xavf == 0.0) "—" else tnPul(t, it.xavf) },
        ),
        Modifier.height(480.dp), key = { it.kalit }, onClick = onTanla,
    )
    else korinadi.take(MOLIYA_CHEGARA).forEach { m ->
        QListRow(
            listOfNotNull(m.nomi, m.birligi).joinToString(", "), sub = m.sabablar.firstNotNullOfOrNull { tnSabab(t, it) }, meta = tnPul(t, m.oxirgi?.narx),
            trailing = { QChip(t(TN_DARAJA[m.daraja] ?: m.daraja), tone = tnTon(m.daraja)) }, onClick = { onTanla(m) },
        )
    }
    MoliyaYana(ctx, korinadi.size)
}

@Composable
private fun TnMaterialBosh(ctx: AsbobCtx, m: TnMaterial) = QPanel {
    val t = ctx.t
    Text(listOfNotNull(m.nomi, m.birligi).joinToString(", "), style = Q.type.titleMedium, color = Q.colors.text)
    QChip(t(TN_DARAJA[m.daraja] ?: m.daraja), tone = tnTon(m.daraja))
    m.sabablar.mapNotNull { tnSabab(t, it) }.forEach { TnMatn(it) }
    MoliyaRaqamlar(
        t("Oxirgi narx") to tnPul(t, m.oxirgi?.narx), t("Eng arzon") to tnPul(t, m.min), t("O‘rta (mediana)") to tnPul(t, m.mediana), t("Eng qimmat") to tnPul(t, m.max), t("Smeta narxi") to tnPul(t, m.smeta),
    )
}

/** `2026-Q2` -> «2-chorak 2026». */
private fun tnChorak(t: (String) -> String, c: String?): String = if (c == null || c.length < 7) "" else c.substring(6) + "-" + t("chorak") + " " + c.take(4)
private fun tnOy(oy: String): String = if (oy.length < 7) oy else oy.substring(5, 7) + "." + oy.take(4)

@Composable
private fun TnMaterialTafsil(ctx: AsbobCtx, x: TnToliq) {
    val t = ctx.t
    fun obyektNomi(id: Long?): String = if (id == null) t("Markaziy ombor") else ctx.obyektlar.firstOrNull { it.id == id }?.nom ?: "#$id"
    fun manba(n: TnNarx?) = if (n == null) null else listOfNotNull(moliyaSana(n.sana), n.taminotchi).joinToString(", ")
    QSectionLabel(t("To‘rt narx yonma-yon"))
    QListRow(t("Smeta"), meta = tnPul(t, x.tort.smeta))
    QListRow(t("Katalog"), sub = tnChorak(t, x.tort.katalogChorak).ifEmpty { null }, meta = tnPul(t, x.tort.katalog))
    QListRow(t("Faktura"), sub = manba(x.tort.faktura), meta = tnPul(t, x.tort.faktura?.narx))
    QListRow(t("Kirim"), sub = manba(x.tort.kirim), meta = tnPul(t, x.tort.kirim?.narx))
    x.tortXulosa.mapNotNull { (k, f) -> tnTort(t, k, f) }.forEach { TnMatn(it) }

    QSectionLabel(t("Oyma-oy narx, QQS siz"))
    if (x.oylik.isEmpty()) QHint(t("Bu material kirimlarining narxi yozilmagan."))
    // Suppliers of a month come cheapest first.
    fun kimdan(o: TnOy) = o.taminotchi.joinToString(" · ") { (nom, narx) -> nom + " " + tnPul(t, narx) }
    val oylik = remember(x) { x.oylik.reversed() }
    if (ctx.keng && oylik.isNotEmpty()) QTable(
        oylik,
        listOf<QCol<TnOy>>(
            QCol(t("Oy"), 90.dp) { tnOy(it.oy) }, QCol(t("Eng arzon"), 130.dp, numeric = true) { tnPul(t, it.min) }, QCol(t("O‘rta (mediana)"), 140.dp, numeric = true) { tnPul(t, it.mediana) },
            QCol(t("Eng qimmat"), 130.dp, numeric = true) { tnPul(t, it.max) }, QCol(t("Kirimlar"), 90.dp, numeric = true) { it.soni.toString() }, QCol(t("Ta’minotchilar"), 520.dp) { kimdan(it) },
        ),
        Modifier.height(280.dp), key = { it.oy },
    )
    else oylik.forEach { QListRow(tnOy(it.oy) + ": " + tnPul(t, it.min) + " — " + tnPul(t, it.max), sub = kimdan(it).ifEmpty { null }, meta = tnPul(t, it.mediana)) }

    if (x.tarqoqlik.isNotEmpty()) {
        QSectionLabel(t("Bir oyda har xil narx"))
        fun nom(q: TnTarqoq, n: String) = if (q.obyektmi) obyektNomi(n.toLongOrNull()?.takeIf { it > 0 }) else n
        x.tarqoqlik.take(8).forEach { q -> TnMatn(tnOy(q.oy) + ": " + nom(q, q.arzon) + " — " + tnPul(t, q.arzonNarx) + ", " + nom(q, q.qimmat) + " — " + tnPul(t, q.qimmatNarx) + " (" + tnFoiz(t, q.foiz, true) + ")") }
    }

    QSectionLabel(t("Kirimlar") + " (" + x.material.kirimSoni + ")")
    x.kirimlar.take(MOLIYA_CHEGARA).forEach { k ->
        QListRow(
            moliyaSana(k.sana) + " · " + (k.taminotchi?.takeIf { it.isNotBlank() } ?: t("ta’minotchi yozilmagan")),
            sub = listOfNotNull(
                obyektNomi(k.obyektId), (if (k.miqdor == null) t("noma’lum") else kbHajm(k.miqdor, 4)) + " " + k.birligi.orEmpty(), k.hujjat, if (k.narx != null && k.taxminiy) t("taxminiy") else null,
                k.ortiqcha?.takeIf { it != 0.0 }?.let { t("ortiqcha") + " " + tnPul(t, it) },
            ).joinToString(" · "),
            meta = tnPul(t, k.narx),
        )
    }
    if (x.material.kirimSoni > 200) QHint(t("Oxirgi 200 ta kirim ko‘rsatildi."))
}

@Composable
private fun TnTaminotchilar(ctx: AsbobCtx, n: TnXulosa) {
    val t = ctx.t
    if (n.taminotchilar.isEmpty()) { QEmpty(t("Bu davrdagi kirimlarda ta’minotchi yozilmagan.")); return }
    if (ctx.keng) QTable(
        n.taminotchilar.take(MOLIYA_CHEGARA),
        listOf<QCol<TnTaminotchi>>(
            QCol(t("Ta’minotchi"), 240.dp, sort = { it.nom }) { it.nom },
            QCol(t("Xulosa"), 420.dp, sort = { TN_DARAJA.keys.indexOf(it.daraja) }) { t(TN_DARAJA[it.daraja] ?: it.daraja) + ". " + tnTaminotchi(t, it).orEmpty() },
            QCol(t("Kirimlar"), 100.dp, numeric = true, sort = { it.kirimSoni }) { it.kirimSoni.toString() },
            QCol(t("Xarid"), 160.dp, numeric = true, sort = { it.summa }) { tnPul(t, it.summa) },
            QCol(t("Ulushi"), 90.dp, numeric = true, sort = { it.ulush }) { tnFoiz(t, it.ulush) },
            QCol(t("Boshqalardan farq"), 130.dp, numeric = true, sort = { it.ortachaFarq }) { if (it.ortachaFarq == null) "—" else tnFoiz(t, it.ortachaFarq, true) },
            QCol(t("Ortiqcha to‘langan (taxmin)"), 190.dp, numeric = true, sort = { it.ortiqcha }) { if (it.ortiqcha == null || it.ortiqcha == 0.0) "—" else tnPul(t, it.ortiqcha) },
            QCol(t("Narxi davr ichida"), 130.dp, numeric = true, sort = { it.trend }) { if (it.trend == null) "—" else tnFoiz(t, it.trend, true) },
            QCol(t("Faqat shundan olinadi"), 320.dp) { tnYagona(it) },
        ),
        Modifier.height(480.dp), key = { it.kalit + it.nom },
    )
    else n.taminotchilar.take(MOLIYA_CHEGARA).forEach { x ->
        QPanel {
            QListRow(x.nom, sub = t("{n} ta kirim").moliyaQoy("n" to x.kirimSoni) + " · " + t("xarid") + " " + tnPul(t, x.summa), trailing = { QChip(t(TN_DARAJA[x.daraja] ?: x.daraja), tone = tnTon(x.daraja)) })
            tnTaminotchi(t, x)?.let { TnMatn(it) }
            val izoh = listOfNotNull(
                if (x.ulush == null) t("ulushi noma’lum") else t("xaridning {f} qismi").moliyaQoy("f" to tnFoiz(t, x.ulush)), x.ortiqcha?.takeIf { it != 0.0 }?.let { t("ortiqcha") + " " + tnPul(t, it) },
                x.trend?.let { t("narxi davr ichida") + " " + tnFoiz(t, it, true) }, if (x.yagona.isEmpty()) null else t("Faqat shundan olinadi") + ": " + tnYagona(x),
            )
            QHint(izoh.joinToString(" · "))
        }
    }
    MoliyaYana(ctx, n.taminotchilar.size)
}

private fun tnYagona(x: TnTaminotchi): String = x.yagona.take(5).joinToString(", ") + (if (x.yagona.size > 5) " +${x.yagona.size - 5}" else "")

/** Confirmed F-2 rows closed below (or above) the real purchase price. The act itself is never touched. */
@Composable
private fun TnYopilganBolim(ctx: AsbobCtx, r: TnYopilganlar) {
    val t = ctx.t
    var qimmat by remember { mutableStateOf(false) }
    if (!r.narxBor) { QEmpty(t("Haqiqiy narx hali yo‘q, shuning uchun yopilgan aktlarni tekshirib bo‘lmaydi. Avval «Narxsiz kirimlar» da narx kiriting.")); return }
    QPanel {
        val zarar = r.zarar
        TnMatn(
            (if (zarar == null) t("Yopilgan aktlardagi materiallarga mos haqiqiy narx topilmadi.") else if (zarar > 0) t("Arzon yopilgan materiallardan {s} so‘m zarar.").moliyaQoy("s" to tnPul(t, zarar))
            else t("Haqiqiy narxdan arzon yopilgan material topilmadi.")) +
                (r.foyda?.takeIf { it != 0.0 }?.let { " " + t("Qimmatroq yopilganlaridan {s} so‘m foyda.").moliyaQoy("s" to tnPul(t, it)) } ?: ""),
        )
        QHint(t("Tekshirildi: {a} ta qator, haqiqiy narxi noma’lum: {b} ta. Akt oyigacha bo‘lgan oxirgi 12 oydagi eng so‘nggi kirim narxi olinadi. QQS siz, ustamasiz. Kirim narxiga yetkazib berish ham qo‘shilgan bo‘lishi mumkin.").moliyaQoy("a" to r.tekshirildi, "b" to r.nomalum))
    }
    QTabs(listOf(false, true), qimmat, { t(if (it) "Qimmat yopilgan" else "Arzon yopilgan") + " " + (if (it) r.qimmat else r.arzon).size }, { qimmat = it })
    val satrlar = if (qimmat) r.qimmat else r.arzon
    fun obyektNomi(id: Long?): String = if (id == null) t("Markaziy ombor") else ctx.obyektlar.firstOrNull { it.id == id }?.nom ?: "#$id"
    fun asos(x: TnYopilgan) = listOfNotNull(
        t(if (x.kirimdan) "Kirim" else "Faktura"), moliyaSana(x.realSana), x.realTaminotchi, x.realHujjat, if (x.qqsNomalum) t("QQS holati noma’lum") else null, if (x.taxminiy) t("taxminiy") else null,
    ).joinToString(" · ")
    fun zararMatni(x: TnYopilgan) = (if (x.zarar > 0) "−" else "+") + tnPul(t, kotlin.math.abs(x.zarar))
    if (satrlar.isEmpty()) QEmpty(t("Ma’lumot yo‘q"))
    else if (ctx.keng) QTable(
        satrlar.take(MOLIYA_CHEGARA),
        listOf<QCol<TnYopilgan>>(
            QCol(t("Material"), 280.dp, sort = { it.nomi }) { listOfNotNull(it.nomi, it.birligi).joinToString(", ") },
            QCol(t("Obyekt"), 200.dp) { obyektNomi(it.obyektId) },
            QCol(t("F-2 №"), 90.dp) { it.akt ?: "—" },
            QCol(t("Hajm"), 110.dp, numeric = true) { kbHajm(it.hajm, 4) },
            QCol(t("Aktdagi narx"), 130.dp, numeric = true) { tnPul(t, it.narx) },
            QCol(t("Haqiqiy narx"), 130.dp, numeric = true) { tnPul(t, it.realNarx) },
            QCol(t("Farq"), 90.dp, numeric = true, sort = { it.foiz }) { tnFoiz(t, it.foiz, true) },
            QCol(t("Zarar / foyda"), 150.dp, numeric = true, sort = { it.zarar }) { zararMatni(it) },
            QCol(t("Narx manbasi"), 340.dp) { asos(it) },
        ),
        Modifier.height(480.dp),
    )
    else satrlar.take(MOLIYA_CHEGARA).forEach { x ->
        QPanel {
            QListRow(listOfNotNull(x.nomi, x.birligi).joinToString(", "), sub = obyektNomi(x.obyektId) + " · " + t("F-2 №") + " " + (x.akt ?: "—"), meta = zararMatni(x))
            TnMatn(t("Aktda {a}, haqiqiy narx {b} ({f}), hajm {h}.").moliyaQoy("a" to tnPul(t, x.narx), "b" to tnPul(t, x.realNarx), "f" to tnFoiz(t, x.foiz, true), "h" to kbHajm(x.hajm, 4)))
            QHint(asos(x))
        }
    }
    MoliyaYana(ctx, satrlar.size)
}
