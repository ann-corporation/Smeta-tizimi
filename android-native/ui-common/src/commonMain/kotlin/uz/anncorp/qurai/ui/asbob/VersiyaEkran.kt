package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTable
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.kabinet.kbPul
import uz.anncorp.qurai.ui.kompaniya.KOut
import kotlin.coroutines.cancellation.CancellationException

private val VER_TUR = mapOf(
    "dastlabki" to "Dastlabki smeta", "ekspertizaga_topshirilgan" to "Ekspertizaga topshirilgan (ekspertizagacha)", "ekspertiza" to "Ekspertiza xulosasi bo‘yicha",
    "korrektirovka" to "Korrektirovka", "boshqa" to "Boshqa versiya",
)
private val VER_HOLAT = mapOf(
    "kamaygan" to "Kamaygan", "ochirilgan" to "O‘chirilgan", "almashtirilgan" to "Almashtirilgan (zamena)", "noaniq" to "Noaniq moslik", "oshgan" to "Oshgan", "yangi" to "Yangi",
    "ozgarmagan" to "O‘zgarmagan",
)
private val VER_QAROR = mapOf("kutilmoqda" to "Qaror yo‘q", "qurilgan" to "Qurilgan", "qurilmagan" to "Qurilmagan", "qisman" to "Qisman")
private val VER_TASDIQ = mapOf("kutilmoqda" to "tasdiq kutilmoqda", "tasdiqlandi" to "tasdiqlangan", "rad" to "rad etilgan")
private const val KERAK = "kerak"
private const val HAMMASI = "hammasi"
private const val FARQ_TAB = "Versiyalar va farq"
private const val TALAB_TAB = "Talab (qurilgan)"

private fun verTon(holat: String): QTone = when (holat) {
    "kamaygan", "ochirilgan" -> QTone.Danger
    "oshgan" -> QTone.Ok
    "yangi" -> QTone.Info
    "almashtirilgan", "noaniq" -> QTone.Warn
    else -> QTone.Neutral
}

/** Object -> its estimate versions -> what changed against the current estimate. Read only: loading, matching and deciding stay on the site. */
@Composable
fun VersiyaEkran(ctx: AsbobCtx) {
    val api = remember(ctx) { VersiyaApi(ctx.tr, ctx.kompaniyaId) }
    var obyekt by remember(ctx.kompaniyaId, ctx.obyektId) { mutableStateOf(ctx.obyektId) }
    var bolim by remember { mutableStateOf(FARQ_TAB) }
    ASahifa {
        AObyektTanla(ctx, obyekt, { obyekt = it })
        val oid = obyekt
        if (oid == null) QEmpty(ctx.t("Obyekt tanlang"))
        else {
            QTabs(listOf(FARQ_TAB, TALAB_TAB), bolim, { ctx.t(it) }, { bolim = it })
            if (bolim == TALAB_TAB) AYukla(ctx, "ver-talab" to oid, { api.dava(oid) }) { x, _ -> VerTalab(ctx, x) }
            else AYukla(ctx, "ver-royxat" to oid, { api.versiyalar(oid) }) { x, _ -> VerRoyxat(ctx, api, oid, x) }
        }
        MoliyaSaytda(
            ctx, "Versiya yuklash, moslashni tasdiqlash, qaror qo‘yish, faollashtirish va Excel — saytda.", if (oid == null) "holat?panel=versiya" else "holat/$oid?panel=versiya",
        )
    }
}

@Composable
private fun VerRoyxat(ctx: AsbobCtx, api: VersiyaApi, obyektId: Long, versiyalar: List<VVersiya>) {
    val t = ctx.t
    var tanlangan by remember(obyektId) { mutableStateOf<Long?>(null) }
    if (versiyalar.isEmpty()) { QEmpty(t("Bu obyektda solishtiriladigan smeta versiyasi yo‘q.")); return }
    // As on the site: the newest finished version is opened by itself.
    val v = versiyalar.firstOrNull { it.id == tanlangan } ?: versiyalar.firstOrNull { it.tayyor }
    versiyalar.forEach { x ->
        QListRow(
            x.nom, sub = listOfNotNull(t(VER_TUR[x.tur] ?: x.tur), x.manbaSana?.let { t("Manba sanasi") + " " + moliyaSana(it) }, t("Yuklangan") + " " + moliyaSana(x.yaratildi)).joinToString(" · "),
            meta = x.pozitsiyaSoni?.let { t("{n} ta").moliyaQoy("n" to it) }, trailing = if (x.tayyor) null else ({ QChip(t("chala yuklangan"), tone = QTone.Warn) }),
            onClick = { tanlangan = x.id }, selected = x.id == v?.id,
        )
    }
    if (v == null) return
    if (!v.tayyor) { QNote(t("Bu versiya oxirigacha yuklanmagan — fayllarni qayta yuklang yoki bekor qiling."), tone = QTone.Warn); return }
    AYukla(ctx, "ver-farq" to v.id, {
        // The only message written by the app itself; the server's own messages stay as they are.
        api.farq(obyektId, v).let { r -> if (r is KOut.Fail && r.code == "CHALA") r.copy(message = t(r.message.orEmpty())) else r }
    }) { n, _ -> VerFarq(ctx, obyektId, v, n) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun VerFarq(ctx: AsbobCtx, obyektId: Long, v: VVersiya, n: VNatija) {
    val t = ctx.t
    // null = still reading; a failed read keeps the sums with markup unknown, the direct ones stay.
    val ustama by produceState<Result<((AKesim) -> AUstamali)?>?>(null, ctx, obyektId) {
        value = try { Result.success(ctx.ustama?.ol(obyektId)) } catch (e: CancellationException) { throw e } catch (e: Exception) { Result.failure(e) }
    }
    val hisobla = ustama?.getOrNull()
    fun ustamali(k: AKesim): AUstamali = hisobla?.invoke(k) ?: AUstamali(null)
    fun ustamaliMatn(k: AKesim): String = if (ustama == null) "…" else ustamali(k).let { u -> u.summa?.let { (if (u.taxminiy) "≈ " else "") + kbPul(it) } ?: t("noma’lum") }
    var holat by remember(v.id) { mutableStateOf(if (v.dastlabki) HAMMASI else KERAK) }
    var bolim by remember(v.id) { mutableStateOf<String?>(null) }
    var qidiruv by remember(v.id) { mutableStateOf("") }
    var ochiq by remember(v.id) { mutableStateOf<VFarq?>(null) }
    val kalitlar = remember(n) { n.qatorlar.associate { it.moslik.id to moliyaKalit(listOfNotNull(it.kod, it.nom, it.moslik.joriyKod, it.moslik.joriyNom, it.yol).joinToString(" ")) } }
    val soni = remember(n) { n.qatorlar.groupingBy { it.moslik.holat }.eachCount() }
    val korinadi = remember(n, holat, bolim, qidiruv) {
        val q = moliyaKalit(qidiruv)
        n.qatorlar.filter { x ->
            (holat == HAMMASI || (if (holat == KERAK) x.kerak else x.moslik.holat == holat)) && (bolim == null || x.bolim == bolim) && (q.isEmpty() || q in kalitlar[x.moslik.id].orEmpty())
        }
    }
    QPanel {
        QHint(t(if (v.dastlabki) "Faollashtirilgan versiya: eski → joriy (faol)" else "«Eski versiya» — siz yuklagan fayl. «Yangi versiya» — tizimdagi joriy smeta. Farq: eskisidan yangisiga nima o‘zgardi."))
        val k = n.jami.kesim
        FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            (if (v.dastlabki) listOf(
                Triple("Eski smeta (almashtirilgan)", k.eski, n.jami.eski), Triple("Joriy smeta (faol)", k.joriy, n.jami.joriy), Triple("Farq (joriy − eski)", k.farq, n.farq),
            ) else listOf(
                Triple("Eski versiya", k.eski, n.jami.eski), Triple("Yangi versiya (joriy smeta)", k.joriy, n.jami.joriy), Triple("Kesilgan", k.kesilgan, n.jami.kesilgan),
                Triple("Oshgan", k.oshgan, n.jami.oshgan), Triple("Talab (qurilgan)", k.dava, n.jami.dava),
            )).forEach { (nom, kesim, ustamasiz) -> Column { QKv(t(nom), ustamaliMatn(kesim)); QHint(t("ustamasiz") + " " + kbPul(ustamasiz)) } }
            if (!v.dastlabki) QKv(t("Qaror kutilmoqda"), n.jami.qarorKutilmoqda.toString())
        }
        QHint(t("Katta raqam ustamali, ostida ustamasiz. Hammasi QQS siz."))
        if (ustama != null && hisobla == null) QNote(t("Ustama foizlari o‘qilmadi, shuning uchun ustamali summa noma’lum."), tone = QTone.Warn)
        else if (listOf(k.eski, k.joriy, k.dava).any { ustamali(it).taxminiy }) QHint(t("≈ kategoriyasi noma’lum qism ustamasiz qo‘shilgan."))
        if (!v.dastlabki) QHint(t("Summalar QQS siz; eski va joriy pozitsiya bir xil narx katalogi (joriy smeta) bilan narxlangan — farq hajm va tarkibdan. Narxi topilmagan resurslar summaga 0 bo‘lib kirmaydi."))
        if (n.jami.narxsiz > 0) QHint(t(if (v.dastlabki) "Narxsiz qatorlar: {n}." else "Narxi to‘liq bo‘lmagan pozitsiyalar: {n}.").moliyaQoy("n" to n.jami.narxsiz))
        if (n.eskiChiqarildi > 0) QHint(t("Joriy smetadagi «(ekspertizagacha)» bo‘limlaridagi {n} ta qator solishtirishga kirmaydi (eski smeta shu daraxtga qo‘shilgan).").moliyaQoy("n" to n.eskiChiqarildi))
    }
    val bolimlar = remember(n) { n.bolimlar.filter { it.kesilgan > 0 || it.oshgan > 0 || it.dava > 0 }.take(80) }
    if (ctx.keng && bolimlar.isNotEmpty()) QTable(
        bolimlar,
        listOf<QCol<VBolim>>(
            QCol(t("Bo‘lim (lokal smeta)"), 300.dp) { it.nom },
            QCol(t("Eski versiya") + " (" + t("ustamasiz") + ")", 190.dp, numeric = true, sort = { it.eski }) { kbPul(it.eski) },
            QCol(t("Joriy smeta") + " (" + t("ustamasiz") + ")", 190.dp, numeric = true, sort = { it.joriy }) { kbPul(it.joriy) },
            QCol(t("Kesilgan") + " (" + t("ustamali") + ")", 170.dp, numeric = true) { ustamaliMatn(it.kesim.kesilgan) },
            QCol(t("Kesilgan") + " (" + t("ustamasiz") + ")", 170.dp, numeric = true, sort = { it.kesilgan }) { kbPul(it.kesilgan) },
            QCol(t("Oshgan") + " (" + t("ustamasiz") + ")", 170.dp, numeric = true, sort = { it.oshgan }) { kbPul(it.oshgan) },
            QCol(t("Talab") + " (" + t("ustamali") + ")", 170.dp, numeric = true) { ustamaliMatn(it.kesim.dava) },
            QCol(t("Talab") + " (" + t("ustamasiz") + ")", 170.dp, numeric = true, sort = { it.dava }) { kbPul(it.dava) },
            QCol(t("Qaror kutilmoqda"), 140.dp, numeric = true, sort = { it.qarorKutilmoqda }) { if (it.qarorKutilmoqda == 0) "—" else it.qarorKutilmoqda.toString() },
        ),
        Modifier.height(240.dp), key = { it.nom }, onClick = { bolim = if (bolim == it.nom) null else it.nom }, selected = { it.nom == bolim },
    )
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QSelect(
            holat, listOf(KERAK, HAMMASI) + VER_HOLAT.keys,
            { h -> if (h == KERAK) t("Qaror / tasdiq kerak") + " · " + n.qatorlar.count { it.kerak } else if (h == HAMMASI) t("Hammasi") + " · " + n.qatorlar.size else t(VER_HOLAT[h] ?: h) + " · " + (soni[h] ?: 0) },
            { holat = it }, title = t("Holat"),
        )
        if (bolimlar.isNotEmpty()) QSelect(bolim, listOf<String?>(null) + bolimlar.map { it.nom }, { it ?: t("Hammasi") }, { bolim = it }, title = t("Bo‘lim"), placeholder = t("Hammasi"))
    }
    QSearchField(qidiruv, { qidiruv = it }, placeholder = t("Qidirish..."))
    if (korinadi.isEmpty()) { QEmpty(t("Filtrga mos qator yo‘q.")); return }
    if (ctx.keng) QTable(
        korinadi.take(MOLIYA_CHEGARA),
        listOf<QCol<VFarq>>(
            QCol(t("Holat"), 130.dp, sort = { it.moslik.holat }) { t(VER_HOLAT[it.moslik.holat] ?: it.moslik.holat) },
            QCol(t("Shifr"), 120.dp, mono = true) { it.kod ?: "—" },
            QCol(t("Pozitsiya"), 330.dp) { it.nom },
            QCol(t("Birlik"), 80.dp) { it.birlik ?: "—" },
            QCol(t("Eski hajm"), 110.dp, numeric = true) { kbHajm(it.eskiHajm) },
            QCol(t("Joriy hajm"), 110.dp, numeric = true) { kbHajm(it.joriyHajm) },
            QCol(t("Eski summa"), 140.dp, numeric = true, sort = { it.eskiSumma }) { kbPul(it.eskiSumma) },
            QCol(t("Joriy summa"), 140.dp, numeric = true, sort = { it.joriySumma }) { kbPul(it.joriySumma) },
            QCol(t("Farq (ustamasiz)"), 140.dp, numeric = true, sort = { it.farq }) { kbPul(it.farq) },
            QCol(t("Qaror"), 110.dp) { if (it.moslik.qaror == "kutilmoqda") "—" else t(VER_QAROR[it.moslik.qaror] ?: it.moslik.qaror) },
            QCol(t("Talab (ustamasiz)"), 150.dp, numeric = true) { if (it.dava != null) kbPul(it.dava) else if (it.moslik.qaror == "qurilgan" || it.moslik.qaror == "qisman") t("noma’lum") else "—" },
        ),
        Modifier.height(480.dp), key = { it.moslik.id }, onClick = { ochiq = it },
    )
    else korinadi.take(MOLIYA_CHEGARA).forEach { x ->
        QListRow(
            listOfNotNull(x.kod, x.nom).joinToString(" "), sub = kbHajm(x.eskiHajm) + " → " + kbHajm(x.joriyHajm) + " " + x.birlik.orEmpty() + " · " + t("Farq") + " " + kbPul(x.farq),
            trailing = { QChip(t(VER_HOLAT[x.moslik.holat] ?: x.moslik.holat), tone = verTon(x.moslik.holat)) }, onClick = { ochiq = x },
        )
    }
    MoliyaYana(ctx, korinadi.size)
    ochiq?.let { VerTafsilot(ctx, it) { ochiq = null } }
}

@Composable
private fun VerTafsilot(ctx: AsbobCtx, x: VFarq, onYop: () -> Unit) = MoliyaTafsilot(ctx, listOfNotNull(x.kod, x.nom).joinToString(" "), onYop) {
    val t = ctx.t
    val m = x.moslik
    QHint(listOfNotNull(t(VER_HOLAT[m.holat] ?: m.holat), VER_TASDIQ[m.tasdiq]?.let { t(it) }, m.ishonch?.takeIf { it < 100 }?.let { t("moslik ishonchi") + " $it%" }).joinToString(" · "))
    if (x.yol.isNotBlank()) QHint(x.yol)
    val boshqa = listOfNotNull(m.joriyKod, m.joriyNom).joinToString(" ")
    if (m.pozitsiyaId != null && m.qatorId != null && boshqa.isNotEmpty() && (m.joriyKod != x.kod || m.joriyNom != x.nom)) QKv(t("Joriy smeta (faol)"), boshqa)
    val birlik = " " + x.birlik.orEmpty()
    MoliyaRaqamlar(t("Eski hajm") to kbHajm(x.eskiHajm) + birlik, t("Joriy hajm") to kbHajm(x.joriyHajm) + " " + (if (m.birlikFarq) m.joriyBirlik else x.birlik).orEmpty())
    if (x.eskiNarx != null || x.joriyNarx != null) MoliyaRaqamlar(t("Eski narx") to kbPul(x.eskiNarx), t("Joriy narx") to kbPul(x.joriyNarx))
    MoliyaRaqamlar(t("Eski summa") to kbPul(x.eskiSumma), t("Joriy summa") to kbPul(x.joriySumma), t("Farq (ustamasiz)") to kbPul(x.farq))
    if (x.narxToliqEmas) QNote(t("narx to‘liq emas"), tone = QTone.Warn)
    if (m.pozitsiyaId != null) {
        QKv(t("Qaror"), t(VER_QAROR[m.qaror] ?: m.qaror))
        if (m.qaror == "qurilgan" || m.qaror == "qisman") {
            MoliyaRaqamlar(t("Qurilgan hajm") to kbHajm(if (m.qaror == "qurilgan") m.eskiHajm else m.qurilganHajm) + birlik, t("Talab hajmi") to kbHajm(x.davaHajm) + birlik, t("Talab") to kbPul(x.dava))
            if (x.davaHajm == null) QHint(t("Birlik farq qiladi yoki joriy hajm noma’lum — talab hajmi aniqlanmadi"))
        }
        m.izoh?.takeIf { it.isNotBlank() }?.let { QKv(t("Izoh"), it) }
    }
}

/** Built but cut by the expertise: the server's own claim list of the object (volumes; the sums are in the version's difference). */
@Composable
private fun VerTalab(ctx: AsbobCtx, qatorlar: List<VDava>) {
    val t = ctx.t
    var qidiruv by remember { mutableStateOf("") }
    if (qatorlar.isEmpty()) { QEmpty(t("«Qurilgan» yoki «qisman» deb belgilangan pozitsiya yo‘q.")); return }
    QSearchField(qidiruv, { qidiruv = it }, placeholder = t("Qidirish..."))
    val korinadi = remember(qatorlar, qidiruv) { val q = moliyaKalit(qidiruv); if (q.isEmpty()) qatorlar else qatorlar.filter { q in moliyaKalit(listOfNotNull(it.kod, it.nom, it.bolim).joinToString(" ")) } }
    if (korinadi.isEmpty()) QEmpty(t("Filtrga mos qator yo‘q."))
    else if (ctx.keng) QTable(
        korinadi.take(MOLIYA_CHEGARA),
        listOf<QCol<VDava>>(
            QCol(t("Shifr"), 120.dp, mono = true) { it.kod ?: "—" },
            QCol(t("Pozitsiya"), 320.dp) { it.nom },
            QCol(t("Birlik"), 80.dp) { it.birlik ?: "—" },
            QCol(t("Eski hajm"), 110.dp, numeric = true) { kbHajm(it.eskiHajm) },
            QCol(t("Joriy hajm"), 110.dp, numeric = true) { kbHajm(it.joriyHajm) },
            QCol(t("Qurilgan hajm"), 130.dp, numeric = true) { kbHajm(it.qurilganHajm) },
            QCol(t("Talab hajmi"), 120.dp, numeric = true, sort = { it.davaHajm }) { it.davaHajm?.let { h -> kbHajm(h) } ?: t("noma’lum") },
            QCol(t("Qaror"), 110.dp) { t(VER_QAROR[it.qaror] ?: it.qaror) },
            QCol(t("Versiya"), 200.dp) { it.versiyaNom },
            QCol(t("Izoh"), 220.dp) { it.izoh.orEmpty() },
        ),
        Modifier.height(480.dp), key = { it.moslikId },
    )
    else korinadi.take(MOLIYA_CHEGARA).forEach { x ->
        QListRow(
            listOfNotNull(x.kod, x.nom).joinToString(" "), sub = listOfNotNull(t(VER_QAROR[x.qaror] ?: x.qaror) + " " + kbHajm(x.qurilganHajm) + " " + x.birlik.orEmpty(), x.versiyaNom, x.izoh).joinToString(" · "),
            meta = x.davaHajm?.let { kbHajm(it) } ?: t("noma’lum"),
        )
    }
    MoliyaYana(ctx, korinadi.size)
}
