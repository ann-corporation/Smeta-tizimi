package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTable
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut

// ---------------------------------------------------------------- shared by the four money screens

/** Rows drawn at once; the rest is counted in one line ([MoliyaYana]). */
internal const val MOLIYA_CHEGARA = 200

@Composable
internal fun MoliyaYana(ctx: AsbobCtx, jami: Int) {
    if (jami > MOLIYA_CHEGARA) QHint(ctx.t("Yana {n} ta qator ko‘rsatilmadi: qidiruv yoki filtr bilan toraytiring.").moliyaQoy("n" to (jami - MOLIYA_CHEGARA)))
}

/** What stays on the site, said once, with the button to the exact page. */
@Composable
internal fun MoliyaSaytda(ctx: AsbobCtx, izoh: String, sahifa: String) = QPanel {
    QHint(ctx.t(izoh))
    val och = ctx.openWeb
    if (och != null) QButton(ctx.t("Saytda ochish"), { och(sahifa) })
}

/** Labelled figures that wrap to the next line. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun MoliyaRaqamlar(vararg juftlar: Pair<String, String>) =
    FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { juftlar.forEach { (k, v) -> QKv(k, v) } }

/** Read-only details of one row. */
@Composable
internal fun MoliyaTafsilot(ctx: AsbobCtx, sarlavha: String, onYop: () -> Unit, content: @Composable ColumnScope.() -> Unit) =
    QDialog(sarlavha, onYop, dismissText = ctx.t("Yopish")) {
        Column(Modifier.heightIn(max = 460.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }

// ---------------------------------------------------------------- F-3

private val F3_HOLAT = mapOf("qoralama" to "tayyorlanmagan", "tayyor" to "tayyor (yuborildi)", "imzolangan" to "imzolandi")
private val F3_TOLOV = mapOf("sotuv" to "Sotuv (F3)", "tolov" to "To‘lov", "avans" to "Avans", "qaytarim" to "Qaytarim")
private val F3_BOLIM = listOf("F-3", "Akt-sverka", "F-2", "Bog‘lanmagan")

private fun f3Ton(holat: String): QTone = when (holat) { "imzolangan" -> QTone.Ok; "tayyor" -> QTone.Info; else -> QTone.Neutral }

/** Contract -> F-3 sales with their F-2, payments and the balance. Everything here is read; writing stays on the site. */
@Composable
fun F3Ekran(ctx: AsbobCtx) {
    val api = remember(ctx) { F3Api(ctx.tr, ctx.kompaniyaId) }
    var tanlangan by remember(ctx.kompaniyaId) { mutableStateOf<Long?>(null) }
    ASahifa {
        AYukla(ctx, "f3-svod" to ctx.kompaniyaId, { api.svod() }) { shartnomalar, _ ->
            val sh = shartnomalar.firstOrNull { it.id == tanlangan } ?: shartnomalar.firstOrNull { s -> ctx.obyektId != null && s.obyektlar.any { it.id == ctx.obyektId } }
                ?: shartnomalar.firstOrNull { it.asosiy } ?: shartnomalar.firstOrNull()
            if (sh == null) QEmpty(ctx.t("Shartnoma topilmadi"))
            else {
                QSelect(sh, shartnomalar, { x -> "№ " + F3Hisob.raqam(x.raqam) + (x.nom?.let { " · $it" } ?: "") }, { tanlangan = it.id }, title = ctx.t("Shartnoma"), minWidth = 240)
                F3Shartnoma(ctx, api, sh)
            }
        }
        MoliyaSaytda(ctx, "F-3 kiritish, F-2 ga bog‘lash, to‘lov yozish va Excel — saytda.", "nakopitelniy?f3=shartnoma")
    }
}

@Composable
private fun F3Shartnoma(ctx: AsbobCtx, api: F3Api, sh: FShartnoma) {
    val t = ctx.t
    // The headline sums are the server's own; until they arrive (or if they cannot be read) the site page's sum of the same rows stands in.
    var server by remember(ctx.kompaniyaId) { mutableStateOf<Map<Long, FQarz>>(emptyMap()) }
    LaunchedEffect(ctx.kompaniyaId) { (api.qarzlar() as? KOut.Ok)?.let { server = it.v } }
    val s = remember(sh, server) {
        val asl = F3Hisob.svod(sh)
        server[sh.id]?.let { asl.copy(f3 = F3Hisob.tiyin(it.f3), tolov = F3Hisob.tiyin(it.tolangan), qoldiq = F3Hisob.tiyin(it.qarz)) } ?: asl
    }
    var bolim by remember { mutableStateOf(F3_BOLIM.first()) }
    // The F-2 links come from a second, heavier read: its failure must not hide the contract itself.
    var javob by remember(ctx.kompaniyaId) { mutableStateOf<KOut<List<FMoslash>>?>(null) }
    var urinish by remember { mutableStateOf(0) }
    LaunchedEffect(ctx.kompaniyaId, urinish) { javob = api.moslash() }
    QPanel {
        MoliyaRaqamlar(
            t("Shartnoma summasi (qo‘shimcha kelishuvlar bilan)") to (s.joriy?.let { F3Hisob.pul(it) } ?: t("noma’lum")),
            t("Sotuv (F3)") to F3Hisob.pul(s.f3), t("To‘lov") to F3Hisob.pul(s.tolov), t("Qoldiq") to F3Hisob.pul(s.qoldiq), t("F2 (ustamasiz)") to F3Hisob.pul(s.f2),
        )
        QHint(t(if (s.qoldiq > 0) "mijoz qarzi (sotuv − to‘lov)" else if (s.qoldiq < 0) "ishlanmagan avans (to‘lov > sotuv)" else "qarz yo‘q"))
        QHint(t("Shartnoma, F-3, to‘lov va qoldiq — QQS bilan. F-2 — QQS siz."))
    }
    if (s.joriy == null) QNote(t("Shartnoma summasi kiritilmagan — oshish hisoblanmaydi."), tone = QTone.Warn)
    else if (s.f3 > s.joriy) QNote(t("Sotuv (F3) shartnomadan {s} so‘m ko‘p — qo‘shimcha kelishuv (DS) kerak.").moliyaQoy("s" to F3Hisob.pul(s.f3 - s.joriy)), tone = QTone.Warn)
    if (s.tolov > s.f3) QNote(t("To‘lov sotuvdan {s} so‘m ko‘p — ishlanmagan avans.").moliyaQoy("s" to F3Hisob.pul(s.tolov - s.f3)), tone = QTone.Warn)
    if (s.f2Summasiz > 0) QNote(t("{n} ta tasdiqlangan F2 da hujjat summasi yo‘q.").moliyaQoy("n" to s.f2Summasiz), tone = QTone.Warn)
    if (s.imzosiz > 0) QNote(t("{n} ta F3 buyurtmachi tomonidan imzolanmagan.").moliyaQoy("n" to s.imzosiz), tone = QTone.Warn)
    QTabs(F3_BOLIM, bolim, { t(it) }, { bolim = it })
    val j = javob
    val m = if (j is KOut.Ok) j.v.firstOrNull { it.id == sh.id } else null
    if (bolim != "Akt-sverka") {
        if (j == null) QLoading()
        else if (j is KOut.Fail) QError(t("F-2 bog‘lanishlari o‘qilmadi.") + " " + j.aMatn(t), onRetry = { javob = null; urinish++ })
        else if (m == null) QHint(t("Bu shartnomaning F-2 bog‘lanishlari noma’lum."))
    }
    when (bolim) {
        "F-3" -> F3Royxat(ctx, sh, m)
        "Akt-sverka" -> F3Sverka(ctx, sh)
        "F-2" -> F3Oylar(ctx, s, m)
        else -> { if (m != null) F3Boglanmagan(ctx, m) }
    }
}

private class F3Satr(val f: FSotuv, val siz: Long, val qqs: Long, val jami: Long, val boglangan: List<FBirlik>?) {
    /** Known sums only; [nomalum] says how many are missing. */
    val f2 = boglangan?.sumOf { it.asosiy ?: 0L }
    val nomalum = boglangan?.count { it.asosiy == null } ?: 0
}

@Composable
private fun F3Royxat(ctx: AsbobCtx, sh: FShartnoma, m: FMoslash?) {
    val t = ctx.t
    var ochiq by remember(sh.id) { mutableStateOf<F3Satr?>(null) }
    val satrlar = remember(sh, m) {
        val b = m?.let { F3Hisob.birliklar(it) }
        F3Hisob.sotuvlar(sh).reversed().map { f ->
            val jami = F3Hisob.tiyin(f.summa)
            val (siz, qqs) = F3Hisob.qqsAjrat(jami, f.ndsFoiz ?: F3Hisob.NDS_SUKUT_FOIZ)
            F3Satr(f, siz, qqs, jami, b?.filter { it.forma3Id == f.id })
        }
    }
    fun f2Matn(x: F3Satr): String = if (x.boglangan == null) t("noma’lum") else if (x.boglangan.isEmpty()) t("Bog‘lanmagan") else F3Hisob.pul(x.f2) + (if (x.nomalum > 0) " + ${x.nomalum} " + t("noma’lum") else "")
    if (satrlar.isEmpty()) { QEmpty(t("Bu shartnomada sotuv F-3 yo‘q.")); return }
    if (ctx.keng) QTable(
        satrlar.take(MOLIYA_CHEGARA),
        listOf<QCol<F3Satr>>(
            QCol("№", 80.dp) { it.f.raqam ?: "—" },
            QCol(t("Sana"), 110.dp, sort = { it.f.sana }) { moliyaSana(it.f.sana) },
            QCol(t("QQS siz"), 170.dp, numeric = true, sort = { it.siz }) { F3Hisob.pul(it.siz) },
            QCol(t("QQS"), 150.dp, numeric = true) { F3Hisob.pul(it.qqs) },
            QCol(t("QQS bilan"), 170.dp, numeric = true, sort = { it.jami }) { F3Hisob.pul(it.jami) },
            QCol(t("Bog‘langan F-2 (QQS bilan)"), 230.dp, numeric = true) { f2Matn(it) },
            QCol(t("Holati"), 170.dp) { t(F3_HOLAT[it.f.holat] ?: it.f.holat) },
        ),
        Modifier.height(420.dp), key = { it.f.id }, onClick = { ochiq = it },
    )
    else satrlar.take(MOLIYA_CHEGARA).forEach { x ->
        QListRow(
            "F-3 № " + (x.f.raqam ?: "—") + " · " + moliyaSana(x.f.sana), sub = t("QQS siz") + " " + F3Hisob.pul(x.siz) + " · F-2: " + f2Matn(x), meta = F3Hisob.pul(x.jami),
            trailing = { QChip(t(F3_HOLAT[x.f.holat] ?: x.f.holat), tone = f3Ton(x.f.holat)) }, onClick = { ochiq = x },
        )
    }
    MoliyaYana(ctx, satrlar.size)
    ochiq?.let { x ->
        MoliyaTafsilot(ctx, "F-3 № " + (x.f.raqam ?: "—") + " · " + moliyaSana(x.f.sana), { ochiq = null }) {
            MoliyaRaqamlar(t("QQS siz") to F3Hisob.pul(x.siz), t("QQS") to F3Hisob.pul(x.qqs), t("QQS bilan") to F3Hisob.pul(x.jami))
            val bs = x.boglangan
            if (bs == null) QHint(t("Bu shartnomaning F-2 bog‘lanishlari noma’lum."))
            else if (bs.isEmpty()) QHint(t("Bog‘lanmagan"))
            else {
                bs.forEach { F3Birlik(ctx, it) }
                if (x.f2 != null && x.nomalum == 0) QKv(t("Sotuv − F-2 (QQS bilan)"), F3Hisob.pul(x.jami - x.f2))
            }
        }
    }
}

/** One F-2: with QQS, with overheads and direct cost side by side. */
@Composable
private fun F3Birlik(ctx: AsbobCtx, b: FBirlik, onClick: (() -> Unit)? = null) {
    val t = ctx.t
    val obyekt = ctx.obyektlar.firstOrNull { it.id == b.obyektId }?.nom ?: b.izoh
    QListRow(
        listOfNotNull("F-2 № " + (b.raqam ?: "—"), b.oy, obyekt).joinToString(" · "),
        sub = t("Ustamali (QQS siz)") + " " + (b.ustamali?.let { F3Hisob.pul(it) } ?: t("noma’lum")) + " · " + t("ustamasiz") + " " + (b.ustamasiz?.let { F3Hisob.pul(it) } ?: t("noma’lum")) +
            (if (b.reestrdan) " · " + t("reestr") else ""),
        meta = b.asosiy?.let { F3Hisob.pul(it) } ?: t("noma’lum"), onClick = onClick,
    )
}

@Composable
private fun F3Sverka(ctx: AsbobCtx, sh: FShartnoma) {
    val t = ctx.t
    val v = remember(sh) { F3Hisob.sverka(sh) }
    if (v.qatorlar.isEmpty()) { QEmpty(t("Ma’lumot yo‘q")); return }
    fun hujjat(q: FSverkaQator) = t(F3_TOLOV[q.tur] ?: q.tur) + (q.raqam?.let { " № " + F3Hisob.raqam(it) } ?: "")
    MoliyaRaqamlar(t("Debet (sotuv)") to F3Hisob.pul(v.debet), t("Kredit (to‘lov)") to F3Hisob.pul(v.kredit), t("Yakuniy qoldiq") to F3Hisob.pul(v.yakuniy))
    val yangi = remember(v) { v.qatorlar.reversed() }
    if (ctx.keng) QTable(
        yangi.take(MOLIYA_CHEGARA),
        listOf<QCol<FSverkaQator>>(
            QCol(t("Sana"), 110.dp) { moliyaSana(it.sana) },
            QCol(t("Hujjat"), 200.dp) { hujjat(it) },
            QCol(t("Debet (sotuv)"), 170.dp, numeric = true) { if (it.debet != 0L) F3Hisob.pul(it.debet) else "" },
            QCol(t("Kredit (to‘lov)"), 170.dp, numeric = true) { if (it.kredit != 0L) F3Hisob.pul(it.kredit) else "" },
            QCol(t("Qoldiq"), 170.dp, numeric = true) { F3Hisob.pul(it.qoldiq) },
            QCol(t("Izoh"), 260.dp) { it.izoh.orEmpty() },
        ),
        Modifier.height(420.dp), key = { it.tur + it.id },
    )
    else yangi.take(MOLIYA_CHEGARA).forEach { q ->
        QListRow(hujjat(q), sub = listOfNotNull(moliyaSana(q.sana), t("Qoldiq") + " " + F3Hisob.pul(q.qoldiq), q.izoh).joinToString(" · "), meta = if (q.tur == "sotuv") "+" + F3Hisob.pul(q.debet) else F3Hisob.pul(-q.kredit))
    }
    MoliyaYana(ctx, yangi.size)
}

/** F-2 by month (direct cost, as on the site) and, when the links were read, each document with its overheads. */
@Composable
private fun F3Oylar(ctx: AsbobCtx, s: FSvod, m: FMoslash?) {
    val t = ctx.t
    if (s.oylar.isEmpty()) QEmpty(t("F2 yo‘q"))
    if (ctx.keng && s.oylar.isNotEmpty()) QTable(
        s.oylar.reversed(),
        listOf<QCol<FOy>>(
            QCol(t("Oy"), 120.dp) { it.oy }, QCol(t("Soni"), 90.dp, numeric = true) { it.soni.toString() },
            QCol(t("F2 (ustamasiz)"), 190.dp, numeric = true) { F3Hisob.pul(it.summa) }, QCol(t("Nakopitelniy"), 190.dp, numeric = true) { F3Hisob.pul(it.nakopitel) },
        ),
        Modifier.height(260.dp), key = { it.oy },
    )
    else s.oylar.reversed().forEach { QListRow(it.oy, sub = t("{n} ta").moliyaQoy("n" to it.soni) + " · " + t("Nakopitelniy") + " " + F3Hisob.pul(it.nakopitel), meta = F3Hisob.pul(it.summa)) }
    if (m == null) return
    val b = remember(m) { F3Hisob.birliklar(m).reversed() }
    if (b.isNotEmpty()) QHint(t("Har bir F-2: o‘ngda QQS bilan summa."))
    b.take(MOLIYA_CHEGARA).forEach { F3Birlik(ctx, it) }
    MoliyaYana(ctx, b.size)
}

@Composable
private fun F3Boglanmagan(ctx: AsbobCtx, m: FMoslash) {
    val t = ctx.t
    val takror = remember(m) { F3Hisob.takrorlar(m) }
    val ochiq = remember(m) { F3Hisob.boglanmaganlar(m) }
    if (takror.isNotEmpty()) QNote(t("Takror F-3 raqamlari") + ": " + takror.joinToString(", ") { (r, n) -> "№ $r — " + t("{n} marta").moliyaQoy("n" to n) }, tone = QTone.Warn)
    if (ochiq.isEmpty()) { QEmpty(t("Bog‘lanmagan F-3 yo‘q.")); return }
    QHint(t("Bog‘lanmagan F-3: {n}").moliyaQoy("n" to ochiq.size))
    ochiq.take(MOLIYA_CHEGARA).forEach { x ->
        QPanel {
            QListRow("F-3 № " + (x.f3.raqam ?: "—") + " · " + moliyaSana(x.f3.sana), meta = F3Hisob.pul(F3Hisob.tiyin(x.f3.summa)))
            if (x.nomzodlar.isEmpty()) QHint(t("Bu oygacha bo‘sh turgan tasdiqlangan F-2 yo‘q."))
            // Same-month documents are the site's own suggestion; the rest are only counted here.
            x.nomzodlar.filter { it.kalit in x.taklif }.forEach { F3Birlik(ctx, it) }
            val boshqa = x.nomzodlar.size - x.taklif.size
            if (boshqa > 0) QHint(t("Oldingi oylardan bo‘sh F-2: {n} ta.").moliyaQoy("n" to boshqa))
        }
    }
    MoliyaYana(ctx, ochiq.size)
}
