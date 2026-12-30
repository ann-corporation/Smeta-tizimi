package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.kabinet.kbPul
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.menyu.QBand
import uz.anncorp.qurai.ui.menyu.qCtrlS
import uz.anncorp.qurai.ui.theme.Q

/** Search results shown at once; the rest is counted under the list. */
private const val KORSATISH = 200
/** A small smeta opens unfolded (site `Ajratish.tsx`). */
private const val OCHIQ_ISH = 80
/** Height inside a page that scrolls by itself (the cabinet), where the free height is unknown. */
private val SAHIFA_ICHIDA = 640.dp

/** Server reason codes of `sub_topshir` (20261216300000_t2_subpudratchi_v1.sql) in plain words. */
private val SABAB = mapOf(
    "QATOR_BEGONA" to "bu qator shu obyektda topilmadi", "TUR" to "bu turdagi qator ajratilmaydi", "NARX_MANFIY" to "narx manfiy bo‘lmaydi",
    "HAJM" to "hajm noto‘g‘ri", "HAJM_ORTIQ" to "qolgan hajmdan oshib ketdi", "QATOR_BAND" to "boshqa subpudratchiga berilgan",
    "HAJM_PAST" to "yuborilgan akt hajmidan kam", "NARX_QULF" to "akt yuborilgan, narx o‘zgarmaydi",
)

private data class AjKirit(val hajm: String = "", val narx: String = "")

/** Everything typed on the page; a failed write changes nothing here. */
@Stable
private class AjForma(asos: AjAsos) {
    var qidiruv by mutableStateOf("")
    var bolim by mutableStateOf<AjRazdel?>(null)
    var ochiq by mutableStateOf<Set<Long>>(if (asos.daraxt.ishlar.size <= OCHIQ_ISH) asos.daraxt.razdellar.map { it.q.id }.toSet() else emptySet())

    var tanlov by mutableStateOf<Map<Long, AjKirit>>(emptyMap())
    /** The whole section is handed over (`bolim_id`); the separate rows are kept but not sent. */
    var butun by mutableStateOf<AjRazdel?>(null)
    var tomon by mutableStateOf<AjTomon?>(asos.tomonlar.singleOrNull())
    var shartnoma by mutableStateOf<AjShartnoma?>(null)
    var qqs by mutableStateOf("12")
    var ulgurji by mutableStateOf("")
    var sabablar by mutableStateOf<Map<Long, String>>(emptyMap())
    /** Phone only: the second step (whom, price, send). */
    var berish by mutableStateOf(false)

    fun tanla(qatorlar: List<AjQator>, ha: Boolean) {
        butun = null
        sabablar = emptyMap()
        tanlov = if (ha) tanlov + qatorlar.filter { it.id !in tanlov }.associate { it.id to AjKirit() } else tanlov - qatorlar.map { it.id }.toSet()
    }

    fun yoz(id: Long, k: AjKirit) {
        sabablar = sabablar - id
        tanlov = tanlov + (id to k)
    }

    fun butunBolim(r: AjRazdel?) {
        butun = r
        sabablar = emptyMap()
        if (r != null) berish = true
    }

    fun ochYop(id: Long) { ochiq = if (id in ochiq) ochiq - id else ochiq + id }

    fun yuborildi() {
        tanlov = emptyMap()
        butun = null
        ulgurji = ""
        berish = false
    }
}

private fun hajmBirlik(q: AjQator): String = kbHajm(q.hajm) + (q.birlik?.let { " $it" } ?: "")

/** First problem of one filled row, null = fine. A blank field is allowed: whole volume / unknown price. With a lump sum the price is not sent, so it is not checked. */
private fun qatorXatosi(q: AjQator, k: AjKirit, ulgurjiBor: Boolean, t: (String) -> String): String? {
    val hajm = ajRaqam(k.hajm)
    val bor = q.hajm
    return when {
        k.hajm.isNotBlank() && (hajm == null || hajm <= 0.0) -> t("hajm noto‘g‘ri")
        hajm != null && bor != null && hajm > bor -> t("qolgan hajm: {n}").replace("{n}", kbHajm(bor))
        !ulgurjiBor && k.narx.isNotBlank() && ajRaqam(k.narx) == null -> t("narx noto‘g‘ri")
        else -> null
    }
}

/** The server's own texts go through the dictionary, as the site does with `t(r.error)`. */
private fun <T> KOut<T>.tarjima(t: (String) -> String): KOut<T> = if (this is KOut.Fail) KOut.Fail(kind, code, message?.let { t(it) }) else this

/**
 * «Ishlarni ajratish»: object -> works from the smeta tree -> subcontractor, volume, agreed price -> confirm. The work is assigned at once, without the other
 * side's consent (the site's quick way); offers with price variants stay on the site. Fits both a full page and a page that already scrolls.
 */
@Composable
fun AjratishEkran(ctx: AsbobCtx) {
    val api = remember(ctx.tr, ctx.kompaniyaId) { AjratishApi(ctx.tr, ctx.kompaniyaId) }
    var obyekt by remember(ctx.kompaniyaId) { mutableStateOf(ctx.obyektId ?: ctx.obyektlar.singleOrNull()?.id) }
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val balandlik = if (constraints.hasBoundedHeight) maxHeight else SAHIFA_ICHIDA
        Column(Modifier.fillMaxWidth().height(balandlik).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val o = obyekt
            AObyektTanla(ctx, o, { obyekt = it })
            if (o == null) QEmpty(ctx.t("Avval obyektni tanlang."))
            else AYukla(ctx, o, { api.asos(o).tarjima(ctx.t) }) { asos, _ ->
                val forma = remember(asos) { AjForma(asos) }
                if (asos.daraxt.ishlar.isEmpty()) QEmpty(ctx.t("Smetada ajratiladigan ish yo‘q"))
                else AYukla(ctx, o, { api.bandlar(o).tarjima(ctx.t) }) { bandlar, qayta ->
                    Ichi(ctx, api, o, asos, bandlar, forma, qayta, Modifier.weight(1f).fillMaxWidth())
                }
            }
        }
    }
}

@Composable
private fun Ichi(ctx: AsbobCtx, api: AjratishApi, obyektId: Long, asos: AjAsos, bandlar: AjBandlar, forma: AjForma, qayta: () -> Unit, modifier: Modifier) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember(asos) { AAmal() }
    val tanlangan = remember(asos, forma.tanlov.keys) { asos.daraxt.ishlar.filter { it.id in forma.tanlov } }
    val soni = forma.butun?.ishlar?.size ?: tanlangan.size
    val yubor: (AjKirim) -> Unit = { k ->
        amal.bajar(scope, ctx, "Topshirildi: yangi {n}, yangilandi {m}", {
            val javob = api.topshir(k)
            forma.sabablar = javob.sabablar
            javob.natija.tarjima(t)
        }) { y ->
            amal.xabar = true to t("Topshirildi: yangi {n}, yangilandi {m}").replace("{n}", y.yangi.toString()).replace("{m}", y.yangilandi.toString())
            forma.yuborildi()
            qayta()
        }
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        AAmalXabar(amal)
        if (ctx.keng) {
            Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Tanlash(ctx, asos, bandlar, forma, Modifier.weight(1.3f).fillMaxHeight())
                Berish(ctx, obyektId, asos, forma, tanlangan, amal.band, yubor, Modifier.weight(1f).fillMaxHeight())
            }
        } else if (!forma.berish) {
            Tanlash(ctx, asos, bandlar, forma, Modifier.weight(1f).fillMaxWidth())
            QButton(
                t("Subpudratchiga berish") + " (" + soni + ")", { forma.berish = true }, kind = QButtonKind.Primary, enabled = soni > 0, fill = true,
            )
        } else {
            QButton(t("Orqaga"), { forma.berish = false }, kind = QButtonKind.Ghost, icon = QIcons.ArrowLeft)
            Berish(ctx, obyektId, asos, forma, tanlangan, amal.band, yubor, Modifier.weight(1f).fillMaxWidth())
        }
    }
}

// ---------------- step 1: the tree

@Composable
private fun Tanlash(ctx: AsbobCtx, asos: AjAsos, bandlar: AjBandlar, forma: AjForma, modifier: Modifier) {
    val t = ctx.t
    val d = asos.daraxt
    val kalit = ajKalit(forma.qidiruv)
    val bolim = forma.bolim
    val satrlar = remember(d, forma.ochiq, bolim, kalit) {
        if (kalit.isEmpty()) d.satrlar(forma.ochiq, bolim?.q?.id)
        else (bolim?.ishlar ?: d.ishlar).filter { kalit in it.kalit }.map { AjSatr(it, null, 0) }
    }
    val korinadi = if (kalit.isEmpty()) satrlar else satrlar.take(KORSATISH)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QSearchField(forma.qidiruv, { forma.qidiruv = it }, Modifier.fillMaxWidth(), placeholder = t("Kod yoki nom bo‘yicha qidirish"))
        val bolimlar: List<AjRazdel?> = listOf<AjRazdel?>(null) + tanlovBolimlari(d)
        QSelect(
            bolim, bolimlar, { r -> if (r == null) t("Barcha bo‘limlar") else "· ".repeat(minOf(r.daraja, 4)) + r.q.sarlavha }, { forma.bolim = it },
            Modifier.fillMaxWidth(), placeholder = t("Barcha bo‘limlar"), title = t("Bo‘lim"), fill = true,
        )
        if (bolim != null) {
            if (butunMumkin(bolim, bandlar)) QButton(t("Butun bo‘limni topshirish") + " (" + bolim.ishlar.size + ")", { forma.butunBolim(bolim) })
            else QHint(t("Bu bo‘limni butunlay topshirib bo‘lmaydi (topshirilgan yoki ichma-ich ishlar bor): kerakli ishlarni ro‘yxatdan belgilang."))
        }
        val berilgan = remember(d, bandlar) { d.ishlar.count { it.id in bandlar.kimda } }
        QHint(t("{a} ta ishdan {b} tasi subpudratga berilgan.").replace("{a}", d.ishlar.size.toString()).replace("{b}", berilgan.toString()))
        if (bandlar.kesilgan) QNote(t("Bu obyektda topshiriq ko‘p: ro‘yxatda faqat birinchi 500 tasi belgilangan."), tone = QTone.Warn)
        if (korinadi.isEmpty()) QEmpty(t("Hech narsa topilmadi"))
        LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
            items(korinadi, key = { it.q.id }) { s ->
                val r = s.razdel
                if (r != null) RazdelSatri(ctx, s, r, bandlar, forma) else IshSatri(ctx, s, bandlar, forma, if (kalit.isEmpty()) null else d.bolimNomi(s.q.id))
            }
            if (satrlar.size > korinadi.size) item {
                QHint(t("Yana {n} ta ish bor. Kerakligini yuqoridan nomi bilan qidiring.").replace("{n}", (satrlar.size - korinadi.size).toString()), Modifier.padding(8.dp))
            }
        }
    }
}

/** The section filter keeps the menu short: a very large smeta lists only its two upper levels (deeper sections are in the tree). */
private fun tanlovBolimlari(d: AjDaraxt): List<AjRazdel> = if (d.razdellar.size <= KORSATISH) d.razdellar else d.razdellar.filter { it.daraja <= 1 }

/** `bolim_id` hands over everything the server finds in the section, so it is offered only when that is exactly what the screen shows as free. */
private fun butunMumkin(r: AjRazdel, bandlar: AjBandlar): Boolean =
    !bandlar.kesilgan && r.serverSoni == r.ishlar.size && r.ishlar.none { it.id in bandlar.kimda }

@Composable
private fun RazdelSatri(ctx: AsbobCtx, s: AjSatr, r: AjRazdel, bandlar: AjBandlar, forma: AjForma) {
    val t = ctx.t
    val bosh = remember(r, bandlar) { r.ishlar.filter { it.id !in bandlar.kimda } }
    val belgilangan = remember(bosh, forma.tanlov.keys) { bosh.count { it.id in forma.tanlov } }
    QListRow(
        s.q.sarlavha, Modifier.padding(start = (12 * minOf(s.daraja, 5)).dp),
        sub = if (belgilangan > 0) t("tanlangan ishlar: {n}").replace("{n}", belgilangan.toString()) else null, meta = r.ishlar.size.toString(),
        icon = if (s.q.id in forma.ochiq) QIcons.ChevronDown else QIcons.ChevronRight,
        trailing = { Checkbox(bosh.isNotEmpty() && belgilangan == bosh.size, { forma.tanla(bosh, it) }, enabled = bosh.isNotEmpty()) },
        onClick = { forma.ochYop(s.q.id) },
        menyu = {
            buildList {
                add(QBand(t("Butun razdelni tanlash"), yoqilgan = bosh.isNotEmpty()) { forma.tanla(bosh, true) })
                if (belgilangan > 0) add(QBand(t("Tanlovdan olib tashlash")) { forma.tanla(bosh, false) })
                if (butunMumkin(r, bandlar)) add(QBand(t("Butun bo‘limni topshirish")) { forma.butunBolim(r) })
            }
        },
    )
}

@Composable
private fun IshSatri(ctx: AsbobCtx, s: AjSatr, bandlar: AjBandlar, forma: AjForma, bolimNomi: String?) {
    val t = ctx.t
    val q = s.q
    val kimda = bandlar.kimda[q.id]
    val tanlangan = q.id in forma.tanlov
    QListRow(
        q.sarlavha, Modifier.padding(start = (12 * minOf(s.daraja, 5)).dp),
        sub = listOfNotNull(hajmBirlik(q), kimda, bolimNomi).joinToString(" · "),
        trailing = {
            if (kimda != null) QChip(t("topshirilgan"), tone = QTone.Info) else Checkbox(tanlangan, { forma.tanla(listOf(q), it) })
        },
        onClick = if (kimda == null) ({ forma.tanla(listOf(q), !tanlangan) }) else null,
        selected = tanlangan,
        menyu = {
            if (kimda != null) emptyList()
            else listOf(QBand(t(if (tanlangan) "Tanlovdan olib tashlash" else "Hammasini berish")) { forma.tanla(listOf(q), !tanlangan) })
        },
    )
}

// ---------------- step 2: whom, how much, at what price

@Composable
private fun Berish(
    ctx: AsbobCtx, obyektId: Long, asos: AjAsos, forma: AjForma, tanlangan: List<AjQator>, band: Boolean, yubor: (AjKirim) -> Unit, modifier: Modifier,
) {
    val t = ctx.t
    var soraladi by remember(asos) { mutableStateOf(false) }
    val butun = forma.butun
    val tomon = forma.tomon
    val qqs = ajRaqam(forma.qqs)?.takeIf { it <= 100.0 }
    val ulgurji = ajRaqam(forma.ulgurji)
    val ulgurjiXato = forma.ulgurji.isNotBlank() && ulgurji == null
    val soni = butun?.ishlar?.size ?: tanlangan.size
    val xatolar = if (butun != null) 0 else tanlangan.count { q -> qatorXatosi(q, forma.tanlov[q.id] ?: AjKirit(), ulgurji != null, t) != null }
    val narxsiz = when {
        ulgurji != null -> 0
        butun != null -> soni
        else -> tanlangan.count { q -> forma.tanlov[q.id]?.narx.isNullOrBlank() }
    }
    val yetishmaydi = when {
        soni == 0 -> t("Ishlarni ro‘yxatdan belgilang.")
        butun == null && soni > AJ_QATOR_CHEGARA -> t("Bir martada ko‘pi bilan 300 ta ish: kamroq belgilang yoki butun bo‘limni topshiring.")
        xatolar > 0 -> t("Xato hajmli qatorlar: {n}").replace("{n}", xatolar.toString())
        tomon == null -> t("Kimga berishni tanlang.")
        qqs == null -> t("QQS foizi 0 dan 100 gacha bo‘lishi kerak.")
        ulgurjiXato -> t("Ulgurji summa noto‘g‘ri.")
        else -> null
    }
    // Ctrl+S opens the same confirmation as the button: the work goes to another company, so it is never sent by a key alone.
    LazyColumn(modifier.qCtrlS(yetishmaydi == null && !band) { soraladi = true }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            if (asos.tomonlar.isEmpty()) QNote(t("Kompaniyani aloqaga taklif qiling (roli: subpudratchi). U qabul qilgach shu yerda chiqadi."), tone = QTone.Warn)
            else QSelect(tomon, asos.tomonlar, { it.nom }, { forma.tomon = it }, Modifier.fillMaxWidth(), placeholder = t("Kimga berishni tanlang."), title = t("Subpudratchi"), fill = true)
        }
        if (butun != null) item {
            QPanel {
                QKv(t("Butun bo‘limni topshirish"), butun.q.sarlavha)
                QHint(t("Tanlangan ishlar: {n}").replace("{n}", soni.toString()))
                forma.sabablar.entries.take(5).forEach { (id, sabab) ->
                    QNote((asos.daraxt.ishlar.firstOrNull { it.id == id }?.sarlavha ?: "#$id") + ": " + t(SABAB[sabab] ?: sabab), tone = QTone.Danger)
                }
                QButton(t("Ishlarni alohida belgilash"), { forma.butunBolim(null) }, kind = QButtonKind.Ghost)
            }
        } else {
            item { Text(t("Tanlangan ishlar: {n}").replace("{n}", soni.toString()), style = Q.type.titleSmall, color = Q.colors.text) }
            items(tanlangan, key = { it.id }) { q -> QatorForma(ctx, asos.daraxt, q, forma, ulgurji != null) }
        }
        item {
            QPanel {
                val shartnomalar = asos.shartnomalar
                if (shartnomalar == null) QHint(t("Shartnomalar ro‘yxati o‘qilmadi: ish shartnomasiz topshiriladi."))
                else {
                    val bandlar: List<AjShartnoma?> = listOf<AjShartnoma?>(null) + shartnomalar
                    QSelect(
                        forma.shartnoma, bandlar, { it?.nom ?: t("— shartnomasiz —") }, { forma.shartnoma = it }, Modifier.fillMaxWidth(),
                        placeholder = t("— shartnomasiz —"), title = t("Shartnoma (ixtiyoriy)"), fill = true,
                    )
                }
                QInput(forma.qqs, { forma.qqs = it }, Modifier.fillMaxWidth(), label = t("QQS, % (shartnoma bo‘yicha; QQS to‘lamaydigan — 0)"), isError = qqs == null, keyboardOptions = RAQAMLI)
                QInput(
                    forma.ulgurji, { forma.ulgurji = it }, Modifier.fillMaxWidth(), label = t("Ulgurji summa (QQS siz, ixtiyoriy)"), isError = ulgurjiXato, keyboardOptions = RAQAMLI,
                    hint = t("Ulgurji summa kiritilsa, topshirilgan qator(lar)ning butun mazmuni shu summaga chiqadi (smeta puliga mutanosib taqsimlanadi)."),
                )
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (narxsiz > 0) QNote(narxsizMatn(narxsiz, t), tone = QTone.Warn)
                // Offers waiting for an answer (`sub_qamrov*`) are not readable from a device.
                QHint(t("Saytda yuborilib, javobi kutilayotgan takliflar bu ro‘yxatda belgilanmaydi."))
                QHint(yetishmaydi ?: t("Bu tez usul: ish rozilik so‘ralmasdan darhol topshiriladi."))
                QButton(t("Ish topshirish"), { soraladi = true }, kind = QButtonKind.Primary, enabled = yetishmaydi == null && !band, loading = band, fill = true)
                ctx.openWeb?.let { och ->
                    QButton(t("Taklif va narx variantlari bilan berish — saytda"), { och("subpudrat?bolim=ajratish&obyekt=$obyektId") }, kind = QButtonKind.Ghost)
                }
            }
        }
    }
    if (soraladi && tomon != null && qqs != null) {
        QDialog(
            t("Ish subpudratchiga topshirilsinmi?"), { soraladi = false }, confirm = t("Ish topshirish"), dismissText = t("Bekor qilish"), confirmEnabled = yetishmaydi == null && !band,
            onConfirm = {
                soraladi = false
                val qatorlar = if (butun != null) emptyList<AjKirQator>() else tanlangan.map { q ->
                    val k = forma.tanlov[q.id] ?: AjKirit()
                    // With a lump sum the server sets every price itself, so the typed ones are not sent.
                    AjKirQator(q.id, ajRaqam(k.hajm), if (ulgurji != null) null else ajRaqam(k.narx))
                }
                yubor(AjKirim(tomon.aloqaId, obyektId, qatorlar, butun?.q?.id, forma.shartnoma?.id, qqs, ulgurji))
            },
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QKv(t("Subpudratchi"), tomon.nom)
                QKv(t("Obyekt"), ctx.obyektlar.firstOrNull { it.id == obyektId }?.nom ?: "#$obyektId")
                if (butun != null) QKv(t("Bo‘lim"), butun.q.sarlavha)
                QHint(t("Tanlangan ishlar: {n}").replace("{n}", soni.toString()))
                QKv(t("Shartnoma"), forma.shartnoma?.nom ?: t("— shartnomasiz —"))
                QKv(t("QQS"), kbPul(qqs) + " %")
                if (ulgurji != null) QKv(t("Ulgurji summa (QQS siz, ixtiyoriy)"), kbPul(ulgurji))
                if (narxsiz > 0) QNote(narxsizMatn(narxsiz, t), tone = QTone.Warn)
                QNote(t("Bu tez usul: ish rozilik so‘ralmasdan darhol topshiriladi."), tone = QTone.Warn)
            }
        }
    }
}

private val RAQAMLI = KeyboardOptions(keyboardType = KeyboardType.Decimal)

private fun narxsizMatn(n: Int, t: (String) -> String): String =
    t("Narxi kiritilmagan ishlar: {n}. Ular narxi noma’lum bo‘lib yoziladi, 0 emas.").replace("{n}", n.toString())

@Composable
private fun QatorForma(ctx: AsbobCtx, d: AjDaraxt, q: AjQator, forma: AjForma, ulgurjiBor: Boolean) {
    val t = ctx.t
    val k = forma.tanlov[q.id] ?: return
    val xato = qatorXatosi(q, k, ulgurjiBor, t) ?: forma.sabablar[q.id]?.let { t(SABAB[it] ?: it) }
    val narx = remember(d, q) { d.smetaNarxi(q) }
    QPanel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(q.sarlavha, Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
            QButton(t("Olib tashlash"), { forma.tanla(listOf(q), false) }, kind = QButtonKind.Ghost)
        }
        QHint(t("Smeta hajmi") + ": " + hajmBirlik(q) + " · " + t("Smeta narxi (ustamasiz)") + ": " + (if (narx == null) t("noma’lum") else kbPul(narx)))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(k.hajm, { forma.yoz(q.id, k.copy(hajm = it)) }, Modifier.weight(1f), label = t("Beriladigan hajm"), placeholder = t("hammasi"), keyboardOptions = RAQAMLI)
            if (!ulgurjiBor) QInput(k.narx, { forma.yoz(q.id, k.copy(narx = it)) }, Modifier.weight(1f), label = t("Kelishilgan narx (QQS siz)"), placeholder = t("noma’lum"), keyboardOptions = RAQAMLI)
        }
        if (xato != null) QNote(xato, tone = QTone.Danger)
    }
}
