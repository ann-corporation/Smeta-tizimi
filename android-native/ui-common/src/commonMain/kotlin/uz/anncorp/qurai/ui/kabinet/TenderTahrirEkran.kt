package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlin.math.floor
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QFilterBar
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.theme.Q

val TENDER_VALYUTALAR = listOf("UZS", "USD", "EUR", "RUB")
const val TENDER_QQS_SUKUT = "12"

/** Formadagi bitta pozitsiya (saytdagi TenderTahrir `Qator`): hammasi matn, saqlashda tekshiriladi. */
data class TahrirQator(
    val nom: String = "", val birlik: String = "", val miqdor: String = "", val lot: String = "1", val talabSana: String = "", val joy: String = "", val spets: String = "",
    val zayavkaId: Long? = null, val resursKodi: String? = null,
)

/** Forma qiymatlari (saytdagi TenderTahrir holati). [muddatAsl]/[savolMuddatAsl] — tahrirda serverdagi aniq vaqt: foydalanuvchi sanani o'zgartirmasa o'sha yuboriladi. */
data class TahrirForma(
    val sarlavha: String = "", val tur: String = "material", val doira: String = "taklif", val muddat: String = "", val muddatAsl: String? = null,
    val savolMuddat: String = "", val savolMuddatAsl: String? = null, val valyuta: String = "UZS", val qqs: String = TENDER_QQS_SUKUT, val byudjet: String = "",
    val byudjetKorsat: Boolean = false, val tolovSharti: String = "", val usuli: String = "narx",
    val meyor: Map<Mezon, String> = mapOf(Mezon.Narx to "60", Mezon.Muddat to "20", Mezon.Reyting to "20"),
    val izoh: String = "", val obyektId: Long? = null, val qabul: Set<Long> = emptySet(), val qatorlar: List<TahrirQator> = listOf(TahrirQator()),
)

/** Mavjud tenderdan forma (saytdagi `useEffect` — `tahrir` bo'lsa). */
fun tahrirFormasi(td: TTafsilot): TahrirForma = TahrirForma(
    sarlavha = td.nom, tur = td.tur, doira = td.doira, muddat = td.muddat?.take(10).orEmpty(), muddatAsl = td.muddat, savolMuddat = td.savolMuddat?.take(10).orEmpty(), savolMuddatAsl = td.savolMuddat,
    valyuta = td.valyuta, qqs = td.qqsFoiz?.let { xomSon(it) } ?: TENDER_QQS_SUKUT, byudjet = xomSon(td.byudjetQqsBilan), byudjetKorsat = td.byudjetKorsatish, tolovSharti = td.tolovSharti.orEmpty(),
    usuli = td.baholashUsuli, meyor = MEZONLAR.mapNotNull { m -> td.meyor[m.kod]?.let { m to xomSon(it) } }.toMap(), izoh = td.izoh.orEmpty(), obyektId = td.obyektId, qabul = td.qabulKompaniyaIdlar.toSet(),
    qatorlar = td.qatorlar.map { q ->
        TahrirQator(q.nom, q.birlik, xomSon(q.miqdor), q.lotNo.toString(), q.talabSana?.take(10).orEmpty(), q.yetkazishJoyi.orEmpty(), q.spets.orEmpty(), q.zayavkaId, q.resursKodi)
    }.ifEmpty { listOf(TahrirQator()) },
)

/** Mezon vaznlari (faqat > 0): saytdagi `meyorSon`. */
fun meyorSon(m: Map<Mezon, String>): Meyor = MEZONLAR.mapNotNull { k -> sonOqi(m[k].orEmpty())?.takeIf { it > 0 }?.let { k to it } }.toMap()

/** Zayavkadan tanlangan qatorlarni forma qatorlariga qo'shish (saytdagi `zayavkaQosh`): bo'sh qatorlar tashlanadi, bir xil zayavka ikki marta qo'shilmaydi. */
fun zayavkaQosh(qatorlar: List<TahrirQator>, yangi: List<TenderQatorQoralama>): List<TahrirQator> {
    val mavjud = qatorlar.mapNotNull { it.zayavkaId }.toSet()
    return qatorlar.filter { it.nom.isNotBlank() || it.birlik.isNotBlank() } +
        yangi.filter { it.zayavkaId !in mavjud }.map { TahrirQator(it.nom, it.birlik, xomSon(it.miqdor), it.lotNo.toString(), it.talabSana.orEmpty(), zayavkaId = it.zayavkaId) }
}

/** Saqlashdan oldingi tekshiruv (saytdagi `saqla`, shu tartibda). null = tayyor; aks holda foydalanuvchi matni. */
fun tahrirXatosi(f: TahrirForma): String? {
    if (f.sarlavha.trim().length < 3) return "Tender nomini yozing."
    for (q in f.qatorlar) {
        if (q.nom.isBlank() && q.birlik.isBlank() && q.miqdor.isBlank()) continue
        val m = sonOqi(q.miqdor)
        if (q.nom.isBlank() || q.birlik.isBlank() || m == null || m <= 0) return "Har pozitsiyada nom, birlik va miqdor (0 dan katta) bo‘lishi kerak."
    }
    if (f.qatorlar.none { !(it.nom.isBlank() && it.birlik.isBlank() && it.miqdor.isBlank()) }) return "Kamida bitta pozitsiya kiriting."
    if (meyorXato(f.usuli, meyorSon(f.meyor)) != null) return "Ball usulida mezon vaznlari yig‘indisi 100 bo‘lishi va narx mezoni bo‘lishi kerak."
    if (f.doira == "taklif" && f.qabul.isEmpty()) return "Taklif qilinadigan yetkazuvchilarni tanlang yoki «Ochiq» ni belgilang."
    val q = sonOqi(f.qqs)
    if (q == null || q > 100) return "QQS stavkasi 0–100 bo‘lsin."
    return null
}

/** Formadan `tender_saqla_v1` so'rovi (saytdagi `saqla` tanasi). Oldin [tahrirXatosi] == null bo'lishi kerak. */
fun tahrirSaqla(f: TahrirForma, rfqId: Long?, kutilgan: Long?): TSaqla {
    val yoz = f.qatorlar.filter { !(it.nom.isBlank() && it.birlik.isBlank() && it.miqdor.isBlank()) }.map { q ->
        TQatorYozuv(q.nom.trim(), q.birlik.trim(), sonOqi(q.miqdor)!!, maxOf(1, floor((sonOqi(q.lot) ?: 1.0) + 0.5).toInt()), q.talabSana.ifBlank { null },
            q.joy.trim().ifBlank { null }, q.spets.trim().ifBlank { null }, q.zayavkaId, q.resursKodi)
    }
    fun vaqt(sana: String, asl: String?) = if (sana.isBlank()) null else if (asl != null && asl.take(10) == sana) asl else muddatIso(sana)
    return TSaqla(
        rfqId, kutilgan, f.tur, f.doira, if (f.doira == "taklif") f.qabul.toList() else null, f.obyektId, vaqt(f.muddat, f.muddatAsl),
        f.sarlavha.trim(), f.izoh.trim().ifBlank { null }, sonOqi(f.byudjet), f.byudjetKorsat, sonOqi(f.qqs)!!, f.valyuta, f.usuli, meyorSon(f.meyor),
        vaqt(f.savolMuddat, f.savolMuddatAsl), f.tolovSharti.trim().ifBlank { null }, yoz,
    )
}

@Composable
internal fun KBelgi(matn: String, yoqilgan: Boolean, onChange: (Boolean) -> Unit) {
    QButton((if (yoqilgan) "✓ " else "") + matn, { onChange(!yoqilgan) }, kind = if (yoqilgan) QButtonKind.Primary else QButtonKind.Secondary)
}

/** «Yangi tender» va «Tenderni tahrirlash» (saytdagi TenderTahrir): bitta forma. [tahrir] != null — qoralamani tahrirlash (versiya bilan). */
@Composable
fun TenderTahrirEkran(ctx: KabCtx, tahrir: TTafsilot?, orqaga: () -> Unit, saqlandi: (Long) -> Unit) {
    KYukla(ctx, "tahrir-malumot", {
        val o = ctx.api.obyektlarSavdo()
        if (o is KOut.Fail) o else KOut.Ok(((o as KOut.Ok).v) to ((ctx.api.tenderYetkazuvchilar() as? KOut.Ok)?.v ?: emptyList<TYetkazuvchi>()))
    }) { malumot, _ ->
        TenderTahrirForma(ctx, tahrir, malumot.first, malumot.second, orqaga, saqlandi)
    }
}

@Composable
private fun TenderTahrirForma(ctx: KabCtx, tahrir: TTafsilot?, obyektlar: List<Obyekt>, yetkazuvchilar: List<TYetkazuvchi>, orqaga: () -> Unit, saqlandi: (Long) -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var f by remember(tahrir?.id) { mutableStateOf(tahrir?.let { tahrirFormasi(it) } ?: TahrirForma()) }
    var xato by remember { mutableStateOf<String?>(null) }
    var op by remember { mutableStateOf(ctx.newOp()) }
    var zOchiq by remember { mutableStateOf(false) }
    val yigindi = MEZONLAR.sumOf { sonOqi(f.meyor[it].orEmpty())?.takeIf { v -> v > 0 } ?: 0.0 }
    val meyorXatosi = meyorXato(f.usuli, meyorSon(f.meyor)) != null
    fun yangila(i: Int, p: (TahrirQator) -> TahrirQator) { f = f.copy(qatorlar = f.qatorlar.mapIndexed { j, q -> if (j == i) p(q) else q }) }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        QButton(t("Ro‘yxatga"), orqaga, kind = QButtonKind.Ghost)
        Text(if (tahrir != null) t("Tenderni tahrirlash") else t("Yangi tender"), style = Q.type.titleMedium, color = Q.colors.text)
        QHint(t("Qoralama saqlanadi. Tasdiqqa yuborish va e’lon qilish — tender kartasida."))
        QInput(f.sarlavha, { f = f.copy(sarlavha = it) }, Modifier.fillMaxWidth(), label = t("Tender nomi"))
        QSelect(f.tur, TENDER_TURLAR, { t(tenderTurNomi(it)) }, { f = f.copy(tur = it) }, title = t("Turi"), fill = true)
        QDateField(f.muddat.ifBlank { null }, { f = f.copy(muddat = it) }, label = t("Takliflarni qabul qilish muddati"))
        QHint(t("Muddat tugamaguncha takliflar sizga ko‘rinmaydi."))
        QDateField(f.savolMuddat.ifBlank { null }, { f = f.copy(savolMuddat = it) }, label = t("Savol berish muddati"))
        QSelect(obyektlar.firstOrNull { it.id == f.obyektId }, obyektlar, { it.nom }, { f = f.copy(obyektId = it.id) }, title = t("Obyekt"), placeholder = t("— tanlanmagan —"), fill = true)
        if (f.obyektId != null) QButton(t("Obyektni olib tashlash"), { f = f.copy(obyektId = null) }, kind = QButtonKind.Ghost)

        Text(t("Pul va shartlar"), style = Q.type.titleSmall, color = Q.colors.text)
        QPanel {
            QInput(f.byudjet, { f = f.copy(byudjet = it) }, Modifier.fillMaxWidth(), label = t("Byudjet (QQS bilan)"), hint = t("Ixtiyoriy. Sukut bo‘yicha yetkazuvchilardan yashirin."), isError = f.byudjet.isNotBlank() && sonOqi(f.byudjet) == null)
            QSelect(f.valyuta, TENDER_VALYUTALAR, { it }, { f = f.copy(valyuta = it) }, title = t("Valyuta"), fill = true)
            QInput(f.qqs, { f = f.copy(qqs = it) }, Modifier.fillMaxWidth(), label = t("QQS stavkasi, %"), isError = sonOqi(f.qqs).let { it == null || it > 100 })
            KBelgi(t("Byudjetni yetkazuvchilarga ko‘rsatish"), f.byudjetKorsat) { f = f.copy(byudjetKorsat = it) }
            QInput(f.tolovSharti, { f = f.copy(tolovSharti = it) }, Modifier.fillMaxWidth(), label = t("To‘lov sharti"))
        }

        Text(t("G‘olibni aniqlash usuli"), style = Q.type.titleSmall, color = Q.colors.text)
        QPanel {
            QFilterBar(listOf("narx", "ball"), f.usuli, { if (it == "narx") t("Eng past narx (QQS bilan)") else t("Ball bilan (vaznli mezonlar)") }, { f = f.copy(usuli = it) })
            if (f.usuli == "ball") {
                MEZONLAR.forEach { m ->
                    QInput(f.meyor[m].orEmpty(), { v -> f = f.copy(meyor = f.meyor + (m to v)) }, Modifier.fillMaxWidth(), label = t(mezonNomi(m)) + ", %")
                }
                Text(t("Vaznlar yig‘indisi") + ": " + xomSon(yigindi) + "%" + if (meyorXatosi) " — " + t("100 bo‘lishi va narx mezoni bo‘lishi kerak") else "",
                    style = Q.type.bodySmall, color = if (meyorXatosi) Q.colors.danger else Q.colors.ok)
            }
        }

        Text(t("Kimlar taklif beradi"), style = Q.type.titleSmall, color = Q.colors.text)
        QPanel {
            QFilterBar(listOf("taklif", "ochiq"), f.doira, { if (it == "taklif") t("Taklif qilingan yetkazuvchilar") else t("Ochiq e’lon (hamma ko‘radi)") }, { f = f.copy(doira = it) })
            if (f.doira == "taklif") {
                if (yetkazuvchilar.isEmpty()) QHint(t("Faol aloqadagi yetkazuvchi yo‘q. Avval «Tomonlar» orqali aloqa o‘rnating yoki ochiq e’lonni tanlang."))
                yetkazuvchilar.forEach { y ->
                    KBelgi(y.nom + " · " + (y.reytingBall?.let { xomSon(it) + " / 5" } ?: t("baho yo‘q")), y.kompaniyaId in f.qabul) { on -> f = f.copy(qabul = if (on) f.qabul + y.kompaniyaId else f.qabul - y.kompaniyaId) }
                }
            }
        }

        Text(t("Pozitsiyalar (lotlar bo‘yicha)"), style = Q.type.titleSmall, color = Q.colors.text)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Pozitsiya qo‘shish"), { f = f.copy(qatorlar = f.qatorlar + TahrirQator()) })
            QButton(t("Zayavkadan import"), { zOchiq = true })
        }
        f.qatorlar.forEachIndexed { i, q ->
            QPanel {
                QInput(q.nom, { v -> yangila(i) { it.copy(nom = v) } }, Modifier.fillMaxWidth(), label = t("Nomi"))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QInput(q.miqdor, { v -> yangila(i) { it.copy(miqdor = v) } }, Modifier.weight(1f), label = t("Miqdor"), isError = q.miqdor.isNotBlank() && (sonOqi(q.miqdor) ?: 0.0) <= 0.0)
                    QInput(q.birlik, { v -> yangila(i) { it.copy(birlik = v) } }, Modifier.weight(1f), label = t("Birlik"))
                    QInput(q.lot, { v -> yangila(i) { it.copy(lot = v) } }, Modifier.weight(1f), label = t("Lot"))
                }
                QDateField(q.talabSana.ifBlank { null }, { v -> yangila(i) { it.copy(talabSana = v) } }, label = t("Kerak sana"))
                QInput(q.joy, { v -> yangila(i) { it.copy(joy = v) } }, Modifier.fillMaxWidth(), label = t("Yetkazish joyi"))
                QInput(q.spets, { v -> yangila(i) { it.copy(spets = v) } }, Modifier.fillMaxWidth(), label = t("Texnik talab / marka"))
                q.zayavkaId?.let { QHint(t("Zayavka") + " #" + it) }
                QButton(t("O‘chirish"), { f = f.copy(qatorlar = f.qatorlar.filterIndexed { j, _ -> j != i }) }, kind = QButtonKind.Ghost)
            }
        }
        QInput(f.izoh, { f = f.copy(izoh = it) }, Modifier.fillMaxWidth(), label = t("Umumiy izoh / talablar"), singleLine = false, minLines = 2)
        xato?.let { QNote(t(it), tone = QTone.Warn) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Bekor qilish"), orqaga, kind = QButtonKind.Ghost)
            QButton(t("Qoralamani saqlash"), {
                val e = tahrirXatosi(f)
                xato = e
                if (e == null) amal.bajar(scope, ctx, "Qoralama saqlandi. Keyingi qadam — tasdiqqa yuborish.", { ctx.api.tenderSaqla(tahrirSaqla(f, tahrir?.id, tahrir?.versiya), op) }, { r -> op = ctx.newOp(); r.id?.let(saqlandi) })
            }, kind = QButtonKind.Primary, loading = amal.busy)
        }
        KAmalXabar(amal)
    }
    if (zOchiq) ZayavkaTanlash(ctx, { zOchiq = false }) { tanlangan ->
        val (yangi, otkazildi) = zayavkadanQatorlar(tanlangan)
        f = f.copy(qatorlar = zayavkaQosh(f.qatorlar, yangi))
        xato = if (otkazildi.isNotEmpty()) t("{n} ta zayavka o‘tkazib yuborildi (birlik/qoldiq/holat noto‘g‘ri).").replace("{n}", otkazildi.size.toString()) else null
        zOchiq = false
    }
}

/** Zayavkalardan tanlash oynasi (saytdagi «Zayavkalardan tanlang»): faqat tasdiqlangan, yetkazilmagan zayavkalar. */
@Composable
private fun ZayavkaTanlash(ctx: KabCtx, yop: () -> Unit, qosh: (List<ZayavkaManba>) -> Unit) {
    val t = ctx.t
    var tanla by remember { mutableStateOf<Set<Long>>(emptySet()) }
    var royxat by remember { mutableStateOf<List<ZayavkaManba>?>(null) }
    var xato by remember { mutableStateOf<String?>(null) }
    androidx.compose.runtime.LaunchedEffect(Unit) {
        when (val r = ctx.api.zayavkalar()) { is KOut.Ok -> royxat = r.v; is KOut.Fail -> { xato = r.kabMatn(t); royxat = emptyList() } }
    }
    val korinadi = royxat?.filter { it.status in TENDERGA_YARAYDI }
    QDialog(t("Zayavkalardan tanlang"), yop, confirm = t("Tenderga qo‘shish") + " (" + tanla.size + ")", dismissText = t("Bekor qilish"), confirmEnabled = tanla.isNotEmpty(),
        onConfirm = { qosh(royxat.orEmpty().filter { it.id in tanla }) }) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            xato?.let { QNote(it, tone = QTone.Danger) }
            when {
                korinadi == null -> QHint(t("Yuklanmoqda…"))
                korinadi.isEmpty() -> QEmpty(t("Tasdiqlangan (yetkazilmagan) zayavka yo‘q."))
                else -> korinadi.forEach { z ->
                    KBelgi(z.itemText + " · " + xomSon(z.remainingQty ?: z.requestedQty) + " " + (z.unit ?: ""), z.id in tanla) { on -> tanla = if (on) tanla + z.id else tanla - z.id }
                }
            }
        }
    }
}
