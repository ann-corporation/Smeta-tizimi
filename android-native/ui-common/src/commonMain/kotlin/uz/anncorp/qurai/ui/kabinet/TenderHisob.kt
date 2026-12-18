package uz.anncorp.qurai.ui.kabinet

import kotlin.math.abs
import kotlin.math.floor

/*
 * Tender takliflarini taqqoslash va ball bilan baholash: saytdagi sof funksiyalarning AYNAN ko'chirmasi.
 *   frontend/src/lib/tender/taqqoslash.ts  (taqqoslashJadvali, engArzonBolinma, engArzonEmas, ballashtir, tartibla, meyorXato)
 *   frontend/src/lib/tender/pul.ts + lib/hisob-yadro/{yaxlit,nds}.ts  (yaxlit2, qqsSumma, qqsBilan, pulJuft, qatorSumma)
 *   frontend/src/lib/tender/zayavka.ts     (zayavkadanQatorlar, qoldiqMiqdor)
 * Bu pul yozuvi emas: baholash formulasi. Sayt shu funksiyalarni klientda hisoblaydi, natija serverga `tender_baholash_saqla_v1` bilan boradi.
 * Noma'lum qiymat o'ylab topilmaydi (null, 0 emas). Testlar sayt testlaridagi misollarni qayta hisoblaydi (TenderHisobTest).
 */

// ------------------------------------------------------------------ hisob-yadro (yaxlit.ts, nds.ts, pul.ts)

private fun sonli(x: Double?): Boolean = x != null && x.isFinite()

/** Excel ROUND(x;2): yarmi noldan uzoqqa, ishoraga simmetrik, 15 muhim raqamgacha tozalab (1,005 -> 1,01; -2,675 -> -2,68). */
fun yaxlit2(x: Double): Double {
    if (!x.isFinite()) return x
    val a = tozala15(abs(x) * 100)
    val r = floor(a + 0.5) / 100            // JS Math.round(a) / 100 (a >= 0)
    if (r == 0.0) return 0.0
    return if (x < 0) -r else r
}
fun yaxlit2N(x: Double?): Double? = if (!sonli(x)) null else yaxlit2(x!!)

/** Qator summasi = ROUND(hajm x narx, 2); biri noma'lum — null. */
fun qatorSumma(hajm: Double?, narx: Double?): Double? = if (!sonli(hajm) || !sonli(narx)) null else yaxlit2(hajm!! * narx!!)

fun qqsSumma(asos: Double?, foiz: Double?): Double? = if (!sonli(asos) || !sonli(foiz)) null else yaxlit2(asos!! * foiz!! / 100)
fun qqsBilan(asos: Double?, foiz: Double?): Double? { val q = qqsSumma(asos, foiz); return if (q == null || asos == null) null else yaxlit2(asos + q) }

/** Yaroqli stavka (0 <= foiz < 100) yoki null. */
fun ndsFoizTozala(x: Double?): Double? = if (x != null && x.isFinite() && x >= 0 && x < 100) x else null

data class PulJuft(val qqsBilan: Double?, val qqsSiz: Double?, val qqs: Double?, val foiz: Double?)

/** NDS siz summa + stavkadan [QQS bilan, QQS siz, QQS summasi]. Stavka berilmasa — noma'lum (sukut 12 EMAS). */
fun pulJuft(qqsSizSumma: Double?, foiz: Double?): PulJuft {
    val f = ndsFoizTozala(foiz)
    val siz = yaxlit2N(qqsSizSumma)
    return PulJuft(if (f == null) null else qqsBilan(siz, f), siz, if (f == null) null else qqsSumma(siz, f), f)
}

// ------------------------------------------------------------------ taqqoslash.ts

enum class Mezon(val kod: String) { Narx("narx"), Muddat("muddat"), Tolov("tolov"), Kafolat("kafolat"), Reyting("reyting") }
val MEZONLAR: List<Mezon> = Mezon.values().toList()
typealias Meyor = Map<Mezon, Double>

/** Reytingi yo'q yetkazuvchiga beriladigan neytral ball. */
const val REYTING_NEYTRAL = 50.0

fun mezonNomi(m: Mezon) = when (m) { Mezon.Narx -> "Narx"; Mezon.Muddat -> "Yetkazish muddati"; Mezon.Tolov -> "To‘lov sharti"; Mezon.Kafolat -> "Kafolat"; Mezon.Reyting -> "Reyting" }

data class TaqQator(val id: Long, val qatorNo: Long, val lotNo: Long, val nom: String, val birlik: String, val miqdor: Double)
data class TaqTaklifQator(val rfqQatorId: Long, val narx: Double, val muddatKun: Int?, val mavjudMiqdor: Double?)
data class TaqTaklif(
    val id: Long, val yetkazuvchiId: Long, val nom: String, val qqsFoiz: Double?, val yetkazishNarx: Double?, val amalKun: Int?, val kafolatOy: Int?, val reyting: Double?,
    val qatorlar: List<TaqTaklifQator>,
)
data class Katak(
    val taklifId: Long, val narx: Double, val narxQqsBilan: Double?, val miqdor: Double, val summaQqsBilan: Double?, val summaNdsSiz: Double?, val muddatKun: Int?,
    val eng: Boolean, val qisman: Boolean,
)
data class Satr(val qator: TaqQator, val kataklar: List<Katak>, val engTaklifIdlar: List<Long>)
data class TaklifJami(
    val taklifId: Long, val nom: String, val yetkazuvchiId: Long, val jamiNdsSiz: Double?, val jamiQqsBilan: Double?, val qqsSumma: Double?, val yetkazishQqsBilan: Double?,
    val yopilgan: Int, val jamiQator: Int, val toliq: Boolean, val maxMuddatKun: Int?, val qqsNomalum: Boolean,
)
data class Jadval(val satrlar: List<Satr>, val jami: List<TaklifJami>, val engArzonToliqId: Long?)

private fun sonmi(n: Double?): Boolean = n != null && n.isFinite() && n >= 0

fun taqqoslashJadvali(qatorlar: List<TaqQator>, takliflar: List<TaqTaklif>): Jadval {
    val satrlar = qatorlar.map { qator ->
        val raw = ArrayList<Katak>()
        for (t in takliflar) {
            val tq = t.qatorlar.firstOrNull { it.rfqQatorId == qator.id }
            if (tq == null || !sonmi(tq.narx)) continue
            val miqdor = tq.mavjudMiqdor ?: qator.miqdor
            val birlik = pulJuft(tq.narx, t.qqsFoiz)
            val summa = pulJuft(qatorSumma(miqdor, tq.narx), t.qqsFoiz)
            raw += Katak(t.id, tq.narx, birlik.qqsBilan, miqdor, summa.qqsBilan, summa.qqsSiz, tq.muddatKun, false, tq.mavjudMiqdor != null && tq.mavjudMiqdor < qator.miqdor)
        }
        // Eng arzon: QQS bilan birlik narx; QQS noma'lum bo'lsa NDS siz narxga qaytamiz.
        fun kalit(k: Katak) = k.narxQqsBilan ?: k.narx
        val min = if (raw.isNotEmpty()) raw.minOf { kalit(it) } else null
        val kataklar = raw.map { it.copy(eng = min != null && kalit(it) == min) }
        Satr(qator, kataklar, kataklar.filter { it.eng }.map { it.taklifId })
    }

    val jami = takliflar.map { t ->
        var siz = 0.0; var yopilgan = 0; var maxM: Int? = null
        for (s in satrlar) {
            val k = s.kataklar.firstOrNull { it.taklifId == t.id }
            if (k == null || k.summaNdsSiz == null) continue
            siz += k.summaNdsSiz; yopilgan++
            if (k.muddatKun != null) maxM = maxOf(maxM ?: 0, k.muddatKun)
        }
        val toliq = yopilgan == qatorlar.size && qatorlar.isNotEmpty() && satrlar.all { s -> s.kataklar.firstOrNull { it.taklifId == t.id }?.qisman != true }
        val yet = if (sonmi(t.yetkazishNarx)) t.yetkazishNarx!! else 0.0
        val jamiSiz = if (yopilgan > 0) yaxlit2(siz + yet) else null
        val pj = pulJuft(jamiSiz, t.qqsFoiz)
        TaklifJami(t.id, t.nom, t.yetkazuvchiId, jamiSiz, pj.qqsBilan, pj.qqs, if (sonmi(t.yetkazishNarx)) pulJuft(t.yetkazishNarx, t.qqsFoiz).qqsBilan else null,
            yopilgan, qatorlar.size, toliq, maxM, t.qqsFoiz == null)
    }
    val toliqlar = jami.filter { it.toliq && (it.jamiQqsBilan ?: it.jamiNdsSiz) != null }
    fun v(j: TaklifJami) = (j.jamiQqsBilan ?: j.jamiNdsSiz)!!
    val eng = toliqlar.sortedWith(Comparator { a, b ->
        val c = v(a).compareTo(v(b)); if (c != 0) return@Comparator c
        val m = (a.maxMuddatKun?.toDouble() ?: Double.POSITIVE_INFINITY).compareTo(b.maxMuddatKun?.toDouble() ?: Double.POSITIVE_INFINITY); if (m != 0) return@Comparator m
        a.taklifId.compareTo(b.taklifId)
    }).firstOrNull()
    return Jadval(satrlar, jami, eng?.taklifId)
}

data class Bolinma(val taklifId: Long, val qatorIdlar: List<Long>)

/** Qator darajasida eng arzon taklifga bo'linma g'olib (teng narxda — oldingi taklif id). */
fun engArzonBolinma(j: Jadval): List<Bolinma> {
    val m = LinkedHashMap<Long, List<Long>>()
    for (s in j.satrlar) {
        if (s.engTaklifIdlar.isEmpty()) continue
        val id = s.engTaklifIdlar.min()
        m[id] = (m[id] ?: emptyList()) + s.qator.id
    }
    return m.map { (id, q) -> Bolinma(id, q) }.sortedBy { it.taklifId }
}

/** Tanlangan g'olib qatorlardan qaysilari eng arzon EMAS (asos yozilishi kerak). */
fun engArzonEmas(j: Jadval, tanlov: List<Bolinma>): List<Long> {
    val chiq = ArrayList<Long>()
    for (t in tanlov) for (qid in t.qatorIdlar) {
        val s = j.satrlar.firstOrNull { it.qator.id == qid }
        if (s != null && t.taklifId !in s.engTaklifIdlar) chiq += qid
    }
    return chiq
}

data class BallNatija(val taklifId: Long, val ballar: Map<Mezon, Double?>, val jami: Double?, val yetishmaydi: List<Mezon>, val toliq: Boolean)

private fun kichikYaxshi(min: Double, v: Double) = if (v <= 0) 100.0 else yaxlit2((min / v) * 100)
private fun kattaYaxshi(max: Double, v: Double) = if (max <= 0) 0.0 else yaxlit2((v / max) * 100)

fun ballashtir(jadval: Jadval, takliflar: List<TaqTaklif>, meyor: Meyor, qolda: Map<Long, Map<Mezon, Double>> = emptyMap()): List<BallNatija> {
    val vazn = MEZONLAR.filter { (meyor[it] ?: 0.0) > 0 }
    val toliqJami = jadval.jami.filter { it.toliq && (it.jamiQqsBilan ?: it.jamiNdsSiz) != null }
    fun narxQiy(j: TaklifJami) = (j.jamiQqsBilan ?: j.jamiNdsSiz)!!
    val minNarx = if (toliqJami.isNotEmpty()) toliqJami.minOf { narxQiy(it) } else null
    val muddatlar = jadval.jami.filter { it.toliq && it.maxMuddatKun != null }.map { it.maxMuddatKun!!.toDouble() }
    val minMuddat = muddatlar.minOrNull()
    val kafolatlar = takliflar.mapNotNull { t -> t.kafolatOy?.toDouble()?.takeIf { sonmi(it) } }
    val maxKafolat = kafolatlar.maxOrNull()
    val reytinglangan = takliflar.any { it.reyting != null }
    return takliflar.map { t ->
        val j = jadval.jami.first { it.taklifId == t.id }
        val q = qolda[t.id] ?: emptyMap()
        val ballar = LinkedHashMap<Mezon, Double?>()
        val yetishmaydi = ArrayList<Mezon>()
        for (m in vazn) {
            val qq = q[m]
            if (qq != null) { ballar[m] = minOf(100.0, maxOf(0.0, qq)); continue }
            when (m) {
                Mezon.Narx -> ballar[m] = if (j.toliq && minNarx != null && (j.jamiQqsBilan ?: j.jamiNdsSiz) != null) kichikYaxshi(minNarx, narxQiy(j)) else null
                Mezon.Muddat ->
                    if (j.toliq && j.maxMuddatKun != null && minMuddat != null) ballar[m] = kichikYaxshi(minMuddat, j.maxMuddatKun.toDouble())
                    else { ballar[m] = 0.0; yetishmaydi += m }
                Mezon.Kafolat ->
                    if (t.kafolatOy != null && maxKafolat != null) ballar[m] = kattaYaxshi(maxKafolat, t.kafolatOy.toDouble())
                    else { ballar[m] = 0.0; yetishmaydi += m }
                Mezon.Reyting ->
                    if (t.reyting != null) ballar[m] = yaxlit2(((t.reyting - 1) / 4) * 100)
                    else { ballar[m] = if (reytinglangan) REYTING_NEYTRAL else null; if (reytinglangan) yetishmaydi += m }
                Mezon.Tolov -> ballar[m] = null // faqat qo'lda
            }
        }
        val toliq = vazn.isNotEmpty() && vazn.all { ballar[it] != null }
        val w = vazn.sumOf { meyor[it]!! }
        val jami = if (toliq) yaxlit2(vazn.sumOf { meyor[it]!! * ballar[it]!! } / w) else null
        BallNatija(t.id, ballar, jami, yetishmaydi, toliq)
    }
}

/** Reyting jadvali: ball usulida jami kamayish bo'yicha (null — oxirida), narx usulida QQS bilan o'sish bo'yicha (to'liq emas — oxirida). */
fun tartibla(usuli: String, jadval: Jadval, ballar: List<BallNatija>): List<Long> {
    val ids = jadval.jami.map { it.taklifId }
    if (usuli == "ball") {
        return ids.sortedWith(Comparator { a, b ->
            val x = ballar.firstOrNull { it.taklifId == a }?.jami; val y = ballar.firstOrNull { it.taklifId == b }?.jami
            when {
                x == null && y == null -> a.compareTo(b)
                x == null -> 1
                y == null -> -1
                else -> { val c = y.compareTo(x); if (c != 0) c else a.compareTo(b) }
            }
        })
    }
    fun v(id: Long): Double { val q = jadval.jami.first { it.taklifId == id }; return if (q.toliq) (q.jamiQqsBilan ?: q.jamiNdsSiz ?: Double.POSITIVE_INFINITY) else Double.POSITIVE_INFINITY }
    return ids.sortedWith(Comparator { a, b ->
        val va = v(a); val vb = v(b)
        val c = if (va == vb) 0 else va.compareTo(vb)
        if (c != 0) c else a.compareTo(b)
    })
}

/** Meyor yig'indisi: ball usulida 100 bo'lishi va narx mezoni bo'lishi shart (baza `MEYOR_YIGINDI` bilan bir xil). */
fun meyorXato(usuli: String, meyor: Meyor): String? {
    var s = 0.0
    for (m in MEZONLAR) {
        val v = meyor[m] ?: continue
        if (!v.isFinite() || v < 0 || v > 100) return "MEYOR_NOTOGRI"
        s += v
    }
    if (usuli == "ball" && (s != 100.0 || meyor[Mezon.Narx] == null)) return "MEYOR_YIGINDI"
    return null
}

// ------------------------------------------------------------------ zayavka.ts

data class ZayavkaManba(
    val id: Long, val itemText: String, val requestedQty: Double, val unit: String?, val requiredDate: String?, val deliveredQty: Double = 0.0,
    val remainingQty: Double? = null, val status: String? = null, val note: String? = null,
)
data class TenderQatorQoralama(val nom: String, val birlik: String, val miqdor: Double, val lotNo: Int, val zayavkaId: Long, val talabSana: String? = null, val izoh: String? = null)
data class ZayavkaOtkazildi(val id: Long, val sabab: String)

/** Tenderga qo'yish mumkin bo'lgan zayavka holatlari (tasdiqlangan, hali yetkazilmagan). */
val TENDERGA_YARAYDI: List<String> = listOf("approved", "procurement")

/** Yetkazilmagan qoldiq: remainingQty (bazadan) yoki talab - yetkazilgan; <= 0 yoki noma'lum — null. */
fun qoldiqMiqdor(z: ZayavkaManba): Double? {
    val q = z.remainingQty ?: (z.requestedQty - z.deliveredQty)
    return if (q.isFinite() && q > 0) q else null
}

/** Saytdagi `statusOf` (t2-zayavka.ts): eski o'zbekcha holatlar inglizchaga, noma'lum — draft. */
fun zayavkaHolati(v: String?): String {
    val s = v ?: "draft"
    return when (s) {
        "kutilmoqda" -> "submitted"; "tasdiqlandi" -> "approved"; "yopildi" -> "delivered"; "rad" -> "cancelled"
        "draft", "submitted", "approved", "procurement", "ordered", "partially_delivered", "delivered", "closed", "cancelled" -> s
        else -> "draft"
    }
}

private val SANA_BOSHI =Regex("^\\d{4}-\\d{2}-\\d{2}")

fun zayavkadanQatorlar(zayavkalar: List<ZayavkaManba>, lotNo: Int = 1): Pair<List<TenderQatorQoralama>, List<ZayavkaOtkazildi>> {
    val qatorlar = ArrayList<TenderQatorQoralama>(); val otkazildi = ArrayList<ZayavkaOtkazildi>()
    for (z in zayavkalar) {
        if (z.status != null && z.status !in TENDERGA_YARAYDI) { otkazildi += ZayavkaOtkazildi(z.id, "holat"); continue }
        val nom = z.itemText.trim().take(300)
        if (nom.isEmpty()) { otkazildi += ZayavkaOtkazildi(z.id, "nom"); continue }
        val birlik = (z.unit ?: "").trim().take(40)
        if (birlik.isEmpty()) { otkazildi += ZayavkaOtkazildi(z.id, "birlik"); continue }   // birlik o'ylab topilmaydi
        val miqdor = qoldiqMiqdor(z)
        if (miqdor == null) { otkazildi += ZayavkaOtkazildi(z.id, "miqdor"); continue }
        val sana = z.requiredDate?.takeIf { SANA_BOSHI.containsMatchIn(it) }?.take(10)
        qatorlar += TenderQatorQoralama(nom, birlik, miqdor, lotNo, z.id, sana, z.note?.takeIf { it.isNotEmpty() }?.take(1000))
    }
    return qatorlar to otkazildi
}

// ------------------------------------------------------------------ smeta daraxti: lot bo'limini tanlash (SubpudratBoshqaruv / TenderOchiqBoshqaruv'dagi `tur === 'rz'`)

data class DaraxtBolim(val id: Long, val otaId: Long?, val daraja: Int, val kod: String?, val nom: String?, val tartib: Double?)

/** Bo'limlar (tur = rz) saytdagi tartibda: tartib o'sish, teng bo'lsa id (sbT2DaraxtOl `tartib.asc,id.asc`). Ro'yxat qatori matni: daraja bo'yicha «· » (eng ko'pi 4) + kod + nom. */
fun bolimlarTartibi(qatorlar: List<DaraxtBolim>): List<DaraxtBolim> =
    qatorlar.sortedWith(compareBy<DaraxtBolim>({ it.tartib ?: Double.POSITIVE_INFINITY }, { it.id }))

fun bolimMatni(b: DaraxtBolim): String = "· ".repeat(minOf(maxOf(b.daraja, 0), 4)) + (b.kod ?: "") + " " + (b.nom ?: "")

/** Bo'lim tanlanganda lot nomi bo'sh bo'lsa `kod nom` bilan to'ldiriladi (saytdagi onChange). */
fun lotNomiBolimdan(joriyNom: String, b: DaraxtBolim?): String = if (b != null && joriyNom.isBlank()) ((b.kod ?: "") + " " + (b.nom ?: "")).trim() else joriyNom
