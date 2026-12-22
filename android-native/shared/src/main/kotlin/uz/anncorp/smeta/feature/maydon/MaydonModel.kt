package uz.anncorp.smeta.feature.maydon

import java.time.LocalDate
import java.time.format.DateTimeParseException

/*
 * «Qurilish maydoni» for the phone (prorab, master, brigadir, PTO, omborchi): pure models, no network, no money.
 * Ports of the site models (frontend/src/lib/ish-jurnali/yigish.ts and the «Qurilish maydoni» models in lib/quruvchi:
 * bugun-taxta, brigada-hisobot, eslatma-kuzatuv, umumiy) and of the labour-only part of lib/grafik/reja.ts (dates of each section).
 * Rules kept from the site: a source that could not be read stays `Manba.Yoq(sabab)` and the screen says «ma'lumot yo'q (sabab)» —
 * never an empty list and never 0. Volumes are summed per unit (3 decimals, like the site `r3`); no sum of money is formed here.
 */

/** One source of a view: read rows, or the reason it could not be read. */
sealed interface Manba<out T> {
    data class Bor<T>(val qatorlar: List<T>, val toliqEmas: Boolean = false) : Manba<T>
    data class Yoq(val sabab: String) : Manba<Nothing>
}

val <T> Manba<T>.qatorlarYoki: List<T>? get() = (this as? Manba.Bor<T>)?.qatorlar

private val ISO = Regex("^\\d{4}-\\d{2}-\\d{2}$")

/** A real calendar date yyyy-MM-dd (31 Feb is not). */
fun isoMi(s: String?): Boolean = s != null && ISO.matches(s) && try { LocalDate.parse(s); true } catch (_: DateTimeParseException) { false }

/** First 10 characters when they are a real date (`2026-12-01T08:00` -> `2026-12-01`), else null. Same as the site `kun10`. */
fun kun10(s: String?): String? = s?.takeIf { it.length >= 10 }?.substring(0, 10)?.takeIf(::isoMi)

fun kunQosh(iso: String, n: Int): String = LocalDate.parse(iso).plusDays(n.toLong()).toString()
fun kunFarqi(a: String, b: String): Int = (LocalDate.parse(b).toEpochDay() - LocalDate.parse(a).toEpochDay()).toInt()

/** Monday..Sunday week of [iso]. */
fun haftaOraligi(iso: String): Pair<String, String> {
    val d = LocalDate.parse(iso)
    val dan = d.minusDays((d.dayOfWeek.value - 1).toLong())
    return dan.toString() to dan.plusDays(6).toString()
}

/** Volume (not money) rounding to 3 decimals, half away from zero like `Math.round(x*1000)/1000` for positives. */
fun r3(x: Double): Double = Math.round(x * 1000.0) / 1000.0

data class BirlikJami(val birlik: String, val hajm: Double)

/** Volumes summed per unit (no unit -> key ""), sorted by unit. Not money. */
fun birlikBoyicha(qatorlar: List<Pair<String?, Double>>): List<BirlikJami> {
    val m = LinkedHashMap<String, Double>()
    for ((b, h) in qatorlar) { if (!h.isFinite()) continue; val k = b.orEmpty().trim(); m[k] = (m[k] ?: 0.0) + h }
    return m.map { (k, v) -> BirlikJami(k, r3(v)) }.sortedWith(compareBy(java.text.Collator.getInstance(java.util.Locale("ru"))) { it.birlik })
}

// ───────────────────────────── Ish jurnali (Общий журнал работ: yig'ma) ─────────────────────────────

data class FaktYozuv(val sana: String, val qatorId: Long, val kod: String?, val nom: String, val birlik: String?, val hajm: Double, val aktQatorId: Long? = null)
data class OdamYozuv(val sana: String, val ism: String)
data class NaryadYozuv(val raqam: String, val usta: String, val brigada: String?, val dan: String?, val gacha: String?, val yaratildi: String?, val qatorIdlar: List<Long>? = null)
data class TexnikaYozuv(val sana: String, val nom: String, val raqam: String?, val haydovchi: String?)
data class MaterialYozuv(val id: Long?, val sana: String, val nomi: String, val birlik: String?, val hajm: Double, val yetkazuvchi: String?, val izoh: String? = null, val ombor: String? = null)
data class AosrYozuv(val sana: String?, val raqam: String?, val nom: String?, val holat: String)
data class LabYozuv(val sana: String?, val raqam: String, val tur: String, val natija: String, val konstruksiya: String?, val natijaKod: String = "", val holat: String? = null)
data class MurojaatYozuv(val id: Long, val turi: String, val sarlavha: String, val holat: String, val berildi: String, val yopildi: String?, val muddat: String?)
data class FotoYozuv(val sana: String, val soni: Int)

data class ManbaToplam(
    val fakt: Manba<FaktYozuv>, val odam: Manba<OdamYozuv>, val naryad: Manba<NaryadYozuv>, val texnika: Manba<TexnikaYozuv>, val material: Manba<MaterialYozuv>,
    val aosr: Manba<AosrYozuv>, val lab: Manba<LabYozuv>, val murojaat: Manba<MurojaatYozuv>, val foto: Manba<FotoYozuv>,
) {
    fun bolimlar(): List<Pair<String, Manba<*>>> = listOf("fakt" to fakt, "odam" to odam, "naryad" to naryad, "texnika" to texnika, "material" to material,
        "aosr" to aosr, "lab" to lab, "murojaat" to murojaat, "foto" to foto)
}

/** Section names: the site's Uzbek keys (`BOLIM_NOMI`). */
val BOLIM_NOMI: Map<String, String> = linkedMapOf(
    "fakt" to "Bajarilgan ishlar", "odam" to "Tabel (xodimlar)", "naryad" to "Naryad (brigadalar)", "texnika" to "Texnika (reyslar)", "material" to "Kelgan materiallar",
    "aosr" to "Yashirin ishlar dalolatnomalari", "lab" to "Laboratoriya natijalari", "murojaat" to "Remark va predpisaniyalar", "foto" to "Foto-dalil",
)

data class KunIsh(val kod: String?, val nom: String, val birlik: String?, val hajm: Double)
data class Brigada(val usta: String, val brigada: String?)
data class KunYozuvi(
    val sana: String, val ishlar: List<KunIsh>, val odamlar: List<String>, val brigadalar: List<Brigada>, val texnika: List<TexnikaYozuv>,
    val materiallar: List<MaterialYozuv>, val aosr: List<AosrYozuv>, val lab: List<LabYozuv>, val berilgan: List<MurojaatYozuv>, val yopilgan: List<MurojaatYozuv>,
    /** null = no photo count for that day (not 0). */
    val fotoSoni: Int?,
)
data class JurnalModeli(val dan: String, val gacha: String, val kunlar: List<KunYozuvi>, val yoq: List<Pair<String, String>>, val jami: List<BirlikJami>, val murojaatlar: List<MurojaatYozuv>)

const val MAX_KUN = 62

fun kunlarRoyxati(dan: String, gacha: String): List<String> {
    if (!isoMi(dan) || !isoMi(gacha) || dan > gacha) return emptyList()
    val out = ArrayList<String>()
    var d = LocalDate.parse(dan)
    while (out.size < MAX_KUN) { val s = d.toString(); if (s > gacha) break; out.add(s); d = d.plusDays(1) }
    return out
}

private class KunM(val sana: String) {
    val ishlar = ArrayList<KunIsh>(); val odamlar = ArrayList<String>(); val brigadalar = ArrayList<Brigada>(); val texnika = ArrayList<TexnikaYozuv>()
    val materiallar = ArrayList<MaterialYozuv>(); val aosr = ArrayList<AosrYozuv>(); val lab = ArrayList<LabYozuv>()
    val berilgan = ArrayList<MurojaatYozuv>(); val yopilgan = ArrayList<MurojaatYozuv>(); var fotoSoni: Int? = null
    fun bitir() = KunYozuvi(sana, ishlar.toList(), odamlar.toList(), brigadalar.toList(), texnika.toList(), materiallar.toList(), aosr.toList(), lab.toList(), berilgan.toList(), yopilgan.toList(), fotoSoni)
}

/** Port of the site `jurnalYigish`: every source split by day of [dan]..[gacha]; unread sources are listed in `yoq`. */
fun jurnalYigish(m: ManbaToplam, dan: String, gacha: String): JurnalModeli {
    val sanalar = kunlarRoyxati(dan, gacha)
    val bor = sanalar.toHashSet()
    val xarita = LinkedHashMap<String, KunM>()
    fun kun(s: String?): KunM? = if (s == null || s !in bor) null else xarita.getOrPut(s) { KunM(s) }
    val yoq = m.bolimlar().mapNotNull { (k, x) -> (x as? Manba.Yoq)?.let { k to it.sabab } }

    (m.fakt as? Manba.Bor)?.let { f ->
        val ish = HashMap<String, Int>()
        for (r in f.qatorlar) {
            val k = kun(r.sana) ?: continue
            if (!r.hajm.isFinite() || r.hajm == 0.0) continue
            val kalit = r.sana + ":" + r.qatorId
            val i = ish[kalit]
            if (i != null) { val e = k.ishlar[i]; k.ishlar[i] = e.copy(hajm = r3(e.hajm + r.hajm)) }
            else { ish[kalit] = k.ishlar.size; k.ishlar.add(KunIsh(r.kod, r.nom, r.birlik, r3(r.hajm))) }
        }
    }
    (m.odam as? Manba.Bor)?.qatorlar?.forEach { o -> kun(o.sana)?.let { k -> if (o.ism !in k.odamlar) k.odamlar.add(o.ism) } }
    (m.naryad as? Manba.Bor)?.qatorlar?.forEach { n ->
        val dn = kun10(n.dan) ?: kun10(n.yaratildi); val gc = kun10(n.gacha) ?: dn
        if (dn != null && gc != null) for (s in sanalar) if (s >= dn && s <= gc) {
            val k = kun(s)!!; val b = Brigada(n.usta, n.brigada); if (b !in k.brigadalar) k.brigadalar.add(b)
        }
    }
    (m.texnika as? Manba.Bor)?.qatorlar?.forEach { t -> kun(t.sana)?.texnika?.add(t) }
    (m.material as? Manba.Bor)?.qatorlar?.forEach { t -> kun(t.sana)?.materiallar?.add(t) }
    (m.aosr as? Manba.Bor)?.qatorlar?.forEach { a -> kun(kun10(a.sana))?.aosr?.add(a) }
    (m.lab as? Manba.Bor)?.qatorlar?.forEach { a -> kun(kun10(a.sana))?.lab?.add(a) }
    (m.foto as? Manba.Bor)?.qatorlar?.forEach { f -> kun(f.sana)?.let { k -> k.fotoSoni = (k.fotoSoni ?: 0) + f.soni } }
    val murojaatlar = ArrayList<MurojaatYozuv>()
    (m.murojaat as? Manba.Bor)?.qatorlar?.forEach { x ->
        val b = kun10(x.berildi); val y = kun10(x.yopildi)
        if ((b != null && b in bor) || (y != null && y in bor)) murojaatlar.add(x)
        kun(b)?.berilgan?.add(x); kun(y)?.yopilgan?.add(x)
    }
    val kunlar = xarita.values.map { it.bitir() }.sortedBy { it.sana }
    return JurnalModeli(dan, gacha, kunlar, yoq, birlikBoyicha(kunlar.flatMap { k -> k.ishlar.map { it.birlik to it.hajm } }),
        murojaatlar.sortedWith(compareBy<MurojaatYozuv> { it.berildi }.thenBy { it.id }))
}

fun kunBoshmi(k: KunYozuvi?): Boolean = k == null || (k.ishlar.isEmpty() && k.odamlar.isEmpty() && k.brigadalar.isEmpty() && k.texnika.isEmpty() &&
    k.materiallar.isEmpty() && k.aosr.isEmpty() && k.lab.isEmpty() && k.berilgan.isEmpty() && k.yopilgan.isEmpty())

// ───────────────────────────── Ish grafigi: bo'limlar sanasi (faqat mehnat, pul yo'q) ─────────────────────────────

data class GrafikRazdel(val id: Long, val otaId: Long?, val tartib: Int, val nom: String, val kod: String?, val chelSoat: Double, val faktBirinchi: String?, val faktOxirgi: String?)
data class GrafikSozlama(val razdelId: Long, val brigada: Double?, val smena: Double?, val boshlanish: String?, val kun: Int?)
data class GrafikMalumot(val bugun: String, val obyektNom: String, val razdellar: List<GrafikRazdel>, val shartnomaSana: String?, val sozlama: List<GrafikSozlama>)

/** One scheduled section with its own labour: planned start/end (working days, Sunday off), fact dates from the server. */
data class RejaIsh(val id: Long, val nom: String, val kod: String?, val bosh: String, val tugash: String, val kun: Int, val brigada: Double, val smena: Double, val faktBirinchi: String?, val faktOxirgi: String?)
data class GrafikJadval(val ishlar: List<RejaIsh>, val boshSana: String?, val boshManba: String?, val sanasiz: Int)

const val BRIGADA_SUKUT = 10.0
const val SMENA_SUKUT = 8.0

private fun yakshanbami(n: Long): Boolean = (((n + 4) % 7) + 7) % 7 == 0L
private fun ishgaOt(n: Long): Long = if (yakshanbami(n)) n + 1 else n
private fun ishKunQosh(n: Long, k: Int): Long {
    var m = n + (k / 6) * 7L; var r = k % 6
    while (r > 0) { m += 1; if (!yakshanbami(m)) r -= 1 }
    return m
}
private fun epoch(iso: String): Long = LocalDate.parse(iso.substring(0, 10)).toEpochDay()
private fun isoKun(n: Long): String = LocalDate.ofEpochDay(n).toString()

/**
 * Step 1 of the site `grafikHisobla` (sequential placement by section order; duration = own labour / (brigade x shift), default 10 x 8;
 * start = object override -> contract date). Sections without labour are not placed (no invented dates). Plan / fact PERCENT and the
 * «late» status are NOT computed on the phone: on the site they are weighted by estimate sums (money) — the screen links to the site for them.
 */
fun grafikJadval(m: GrafikMalumot): GrafikJadval {
    val soz = m.sozlama.associateBy { it.razdelId }
    val ob = soz[0L]
    val brigada0 = ob?.brigada ?: BRIGADA_SUKUT; val smena0 = ob?.smena ?: SMENA_SUKUT
    val boshSana = ob?.boshlanish ?: m.shartnomaSana
    val boshManba = if (ob?.boshlanish != null) "override" else if (m.shartnomaSana != null) "shartnoma" else null
    var kursor: Long? = boshSana?.let(::epoch)
    val out = ArrayList<RejaIsh>(); var sanasiz = 0
    for (r in m.razdellar.sortedWith(compareBy<GrafikRazdel> { it.tartib }.thenBy { it.id })) {
        if (!(r.chelSoat > 0)) continue
        val s = soz[r.id]
        val brigada = s?.brigada ?: brigada0; val smena = s?.smena ?: smena0
        val hisobKun = maxOf(1, Math.ceil(r.chelSoat / (brigada * smena)).toInt())
        val kun = s?.kun ?: hisobKun
        val startRaw = s?.boshlanish?.let(::epoch) ?: kursor
        if (startRaw == null) { sanasiz += 1; continue }
        val startN = ishgaOt(startRaw); val endN = ishKunQosh(startN, kun - 1)
        kursor = endN + 1
        out.add(RejaIsh(r.id, r.nom, r.kod, isoKun(startN), isoKun(endN), kun, brigada, smena, r.faktBirinchi, r.faktOxirgi))
    }
    return GrafikJadval(out, boshSana, boshManba, sanasiz)
}

/** Sections planned on [bugun] (start <= today <= end). */
fun bugungiReja(j: GrafikJadval, bugun: String): List<RejaIsh> = j.ishlar.filter { it.bosh <= bugun && it.tugash >= bugun }

/** Sections whose plan overlaps the week [dan]..[gacha], by start. */
fun haftaRejasi(j: GrafikJadval, dan: String, gacha: String): List<RejaIsh> = j.ishlar.filter { it.bosh <= gacha && it.tugash >= dan }.sortedWith(compareBy<RejaIsh> { it.bosh }.thenBy { it.id })

// ───────────────────────────── Prorab «Bugun» ─────────────────────────────

data class ZayavkaQator(val id: Long, val nom: String, val birlik: String?, val qoldi: Double?, val kerak: String?, val holat: String)
data class MaterialKutish(val id: Long, val nom: String, val birlik: String?, val qoldi: Double?, val kerak: String, val muddatOtgan: Boolean, val holat: String)
data class OdamHolat(val ism: String, val belgi: String?, val tatil: String?)
data class YoqOdam(val ism: String, val sabab: String)
data class OdamXulosa(val kelmadi: List<YoqOdam>, val keldi: Int, val belgilanmagan: Int)
data class KutayotganAkt(val tur: String, val raqam: String?, val nom: String?, val sana: String?)
data class BugunAosr(val raqam: String?, val ishNomi: String?, val holat: String, val sana: String?)

data class BugunTaxta(
    val bugun: String, val reja: Manba<RejaIsh>, val material: Manba<MaterialKutish>, val odam: Manba<OdamXulosa>, val aktlar: Manba<KutayotganAkt>,
    /** Every open material request of the object (not only the ones due soon). */
    val zayavkaOchiq: Manba<ZayavkaQator>? = null,
    /** Work orders waiting for the foreman's acceptance; null = not read. */
    val qabul: Manba<NaryadKutuvchi>? = null,
    /** Waiting minutes recorded on today's trips (the server has no downtime register); null = not read. */
    val kutish: Manba<TexnikaKutishi>? = null,
)

data class NaryadKutuvchi(val id: Long, val raqam: String, val usta: String, val brigada: String?)
data class TexnikaKutishi(val mashina: String, val daqiqa: Double, val reys: Int)

const val MATERIAL_OYNA_KUN = 2
private val YOPIQ_ZAYAVKA = setOf("delivered", "closed", "cancelled", "draft")
private val TATIL_BELGI = mapOf("otpusk" to "O", "otgul" to "D", "kasal" to "B")
/** The site `TABEL_NOMI` (Uzbek keys). */
val TABEL_NOMI: Map<String, String> = linkedMapOf("K" to "Keldi", "N" to "Kelmadi", "O" to "Otpusk", "B" to "Kasal", "D" to "Otgul")
val TABEL_BELGILAR: Set<String> = TABEL_NOMI.keys

/** Status mapping of the site `statusOf` (old Uzbek values -> procurement statuses). */
fun zayavkaHolati(v: String?): String = when (val s = v ?: "draft") {
    "kutilmoqda" -> "submitted"; "tasdiqlandi" -> "approved"; "yopildi" -> "delivered"; "rad" -> "cancelled"
    in setOf("draft", "submitted", "approved", "procurement", "ordered", "partially_delivered", "delivered", "closed", "cancelled") -> s
    else -> "draft"
}

/**
 * Port of the site `bugunTaxta` with one difference stated on screen: the plan section uses the planned dates only (the site also drops a section
 * whose money-weighted fact percent reached 100 %, which the phone does not compute) and the «late» list is on the site.
 */
fun bugunTaxta(bugun: String, grafik: Manba<GrafikJadval>, zayavka: Manba<ZayavkaQator>, odamlar: Manba<OdamHolat>, aosr: Manba<BugunAosr>, lab: Manba<LabYozuv>): BugunTaxta {
    val reja: Manba<RejaIsh> = when (grafik) { is Manba.Bor -> Manba.Bor(grafik.qatorlar.flatMap { bugungiReja(it, bugun) }); is Manba.Yoq -> grafik }
    val chegara = kunQosh(bugun, MATERIAL_OYNA_KUN)
    val material: Manba<MaterialKutish> = when (zayavka) {
        is Manba.Bor -> Manba.Bor(zayavka.qatorlar.filter { it.holat !in YOPIQ_ZAYAVKA && kun10(it.kerak) != null && kun10(it.kerak)!! <= chegara }
            .map { MaterialKutish(it.id, it.nom, it.birlik, it.qoldi, kun10(it.kerak)!!, kun10(it.kerak)!! < bugun, it.holat) }
            .sortedWith(compareBy<MaterialKutish> { it.kerak }.thenBy { it.id }))
        is Manba.Yoq -> zayavka
    }
    val odam: Manba<OdamXulosa> = when (odamlar) {
        is Manba.Bor -> {
            val kelmadi = ArrayList<YoqOdam>(); var keldi = 0; var belgilanmagan = 0
            for (o in odamlar.qatorlar) {
                val b = o.belgi ?: o.tatil?.let { TATIL_BELGI[it] }
                when { b == "K" -> keldi += 1; b != null -> kelmadi.add(YoqOdam(o.ism, TABEL_NOMI[b] ?: b)); else -> belgilanmagan += 1 }
            }
            Manba.Bor(listOf(OdamXulosa(kelmadi.sortedWith(compareBy(java.text.Collator.getInstance(java.util.Locale("ru"))) { it.ism }), keldi, belgilanmagan)))
        }
        is Manba.Yoq -> odamlar
    }
    val akt = ArrayList<KutayotganAkt>(); val sabab = ArrayList<String>()
    when (aosr) { is Manba.Bor -> aosr.qatorlar.filter { it.holat == "yangi" }.forEach { akt.add(KutayotganAkt("aosr", it.raqam, it.ishNomi, kun10(it.sana))) }; is Manba.Yoq -> sabab.add(aosr.sabab) }
    when (lab) { is Manba.Bor -> lab.qatorlar.filter { it.natijaKod == "kutilmoqda" && it.holat != "bekor" }.forEach { akt.add(KutayotganAkt("lab", it.raqam, it.konstruksiya, kun10(it.sana))) }; is Manba.Yoq -> sabab.add(lab.sabab) }
    val aktlar: Manba<KutayotganAkt> = if (aosr is Manba.Yoq && lab is Manba.Yoq) Manba.Yoq(sabab.joinToString("; "))
    else Manba.Bor(akt.sortedBy { it.sana ?: "9999" }, toliqEmas = sabab.isNotEmpty())
    val ochiq: Manba<ZayavkaQator> = when (zayavka) {
        is Manba.Bor -> Manba.Bor(zayavka.qatorlar.filter { it.holat !in YOPIQ_ZAYAVKA }, zayavka.toliqEmas)
        is Manba.Yoq -> zayavka
    }
    return BugunTaxta(bugun, reja, material, odam, aktlar, ochiq)
}

// ───────────────────────────── Brigada kunlik hisoboti ─────────────────────────────

data class BrigadaIsh(val qatorId: Long, val kod: String?, val nom: String, val birlik: String?, val hajm: Double)
data class BrigadaKun(val raqam: String, val usta: String, val brigada: String?, val ishlar: List<BrigadaIsh>, val jami: List<BirlikJami>, val tafsilotYoq: Boolean)
data class IkkilanganIsh(val ish: BrigadaIsh, val naryadlar: List<String>)
data class BrigadaHisobot(val sana: String, val brigadalar: List<BrigadaKun>, val brigadasiz: List<BrigadaIsh>, val ikkilangan: List<IkkilanganIsh>, val odamlar: List<String>, val jami: List<BirlikJami>)

fun naryadFaolmi(n: NaryadYozuv, sana: String): Boolean {
    val dn = kun10(n.dan) ?: kun10(n.yaratildi); val gc = kun10(n.gacha) ?: dn
    return dn != null && gc != null && sana >= dn && sana <= gc
}

private fun kunIshlari(fakt: List<FaktYozuv>, sana: String): List<BrigadaIsh> {
    val m = LinkedHashMap<Long, BrigadaIsh>()
    for (f in fakt) {
        if (f.sana.take(10) != sana || !f.hajm.isFinite() || f.hajm == 0.0) continue
        val e = m[f.qatorId]
        m[f.qatorId] = if (e != null) e.copy(hajm = r3(e.hajm + f.hajm)) else BrigadaIsh(f.qatorId, f.kod, f.nom, f.birlik, r3(f.hajm))
    }
    val c = java.text.Collator.getInstance(java.util.Locale("ru"))
    return m.values.sortedWith(Comparator { a, b -> c.compare(a.kod.orEmpty(), b.kod.orEmpty()).takeIf { it != 0 } ?: a.qatorId.compareTo(b.qatorId) })
}

/** Port of the site `brigadaHisoboti`: work is tied to a brigade ONLY through an active work order holding that estimate row. */
fun brigadaHisoboti(sana: String, fakt: List<FaktYozuv>, odam: List<OdamYozuv>, naryad: List<NaryadYozuv>): BrigadaHisobot {
    val ishlar = kunIshlari(fakt, sana)
    val faol = naryad.filter { naryadFaolmi(it, sana) }
    val egalar = HashMap<Long, MutableList<Int>>()
    faol.forEachIndexed { i, n -> n.qatorIdlar?.forEach { id -> val l = egalar.getOrPut(id) { ArrayList() }; if (i !in l) l.add(i) } }
    val bIshlar = faol.map { ArrayList<BrigadaIsh>() }
    val brigadasiz = ArrayList<BrigadaIsh>(); val ikkilangan = ArrayList<IkkilanganIsh>()
    for (i in ishlar) {
        val e = egalar[i.qatorId].orEmpty()
        when { e.size == 1 -> bIshlar[e[0]].add(i); e.size > 1 -> ikkilangan.add(IkkilanganIsh(i, e.map { faol[it].raqam })); else -> brigadasiz.add(i) }
    }
    val brigadalar = faol.mapIndexed { i, n -> BrigadaKun(n.raqam, n.usta, n.brigada, bIshlar[i].toList(), birlikBoyicha(bIshlar[i].map { it.birlik to it.hajm }), n.qatorIdlar == null) }
    val c = java.text.Collator.getInstance(java.util.Locale("ru"))
    val odamlar = odam.filter { it.sana.take(10) == sana }.map { it.ism }.distinct().sortedWith(c)
    return BrigadaHisobot(sana, brigadalar, brigadasiz, ikkilangan, odamlar, birlikBoyicha(ishlar.map { it.birlik to it.hajm }))
}

// ───────────────────────────── Remark / predpisaniya kuzatuvi (muddat bilan) ─────────────────────────────

/** One remark of `/api/tomon?bolim=eslatmalar` (site type `Eslatma`). */
data class Eslatma(
    val id: Long, val turi: String, val sarlavha: String, val holat: String, val muddat: String?, val obyektId: Long?, val joy: String?,
    val qatorKod: String?, val qatorNom: String?, val manba: String?, val menga: Boolean?, val yaratildi: String?,
)

data class KuzatuvQator(
    val kalit: String, val manba: String, val sarlavha: String, val joy: String?, val muddat: String?,
    /** muddat - bugun (days); negative = overdue; null = no deadline. */
    val qolganKun: Int?, val kechikkan: Boolean, val tekshiruvda: Boolean, val menga: Boolean?, val havola: String,
)
data class KuzatuvSon(val ochiq: Int, val kechikkan: Int, val yaqin7: Int, val muddatsiz: Int, val tekshiruvda: Int)
data class Kuzatuv(val qatorlar: List<KuzatuvQator>, val son: KuzatuvSon)
/** A repeat-briefing deadline from the HSE module (computed there; null davr = no deadline). */
data class KuzatuvHse(val kadrId: Long, val ism: String, val lavozim: String?, val keyingi: String?, val otgan: Boolean)

/** Source names (site `KUZATUV_MANBA_NOMI`). */
val KUZATUV_MANBA_NOMI: Map<String, String> = linkedMapOf("remark" to "Remark", "predpisaniya" to "Predpisaniya", "lab" to "Laboratoriya", "nuqson" to "Nuqson (bitim)", "hse" to "Mehnat muhofazasi")
const val YAQIN_KUN_7 = 7

/** Site `eslatmaDan` status mapping: bajarildi -> tekshiruvda, yopildi -> yopilgan, ochiq -> ochiq, else rad. */
fun eslatmaHolati(h: String): String = when (h) { "bajarildi" -> "tekshiruvda"; "yopildi" -> "yopilgan"; "ochiq" -> "ochiq"; else -> "rad" }

/** Site `kechikkanmi`: open (or fixed, awaiting check) and the deadline day is before today. */
fun kechikkanmi(holat: String, muddat: String?, bugun: String): Boolean =
    holat != "yopilgan" && holat != "rad" && kun10(muddat) != null && kun10(muddat)!! < bugun

fun kuzatuv(bugun: String, eslatmalar: List<Eslatma>, hse: List<KuzatuvHse>?): Kuzatuv {
    val q = ArrayList<KuzatuvQator>()
    for (e in eslatmalar) {
        val holat = eslatmaHolati(e.holat)
        if (holat != "ochiq" && holat != "tekshiruvda") continue
        val manba = if (e.manba == "lab_avto") "lab" else if (e.turi == "predpisaniya") "predpisaniya" else "remark"
        val qatorMatn = listOfNotNull(e.qatorKod?.trim()?.takeIf { it.isNotEmpty() }, e.qatorNom?.trim()?.takeIf { it.isNotEmpty() }).joinToString(" ").ifEmpty { null }
        val muddat = kun10(e.muddat)
        q.add(KuzatuvQator("murojaat:${e.id}", manba, e.sarlavha, listOfNotNull(e.joy?.takeIf { it.isNotBlank() }, qatorMatn).joinToString(" / ").ifEmpty { null }, muddat,
            muddat?.let { kunFarqi(bugun, it) }, kechikkanmi(holat, muddat, bugun), holat == "tekshiruvda", e.menga,
            "/admin/murojaatlar?id=${e.id}&yonalish=${if (e.menga == true) "menga" else "mendan"}"))
    }
    for (h in hse.orEmpty()) {
        q.add(KuzatuvQator("hse:${h.kadrId}", "hse", h.ism, h.lavozim, h.keyingi, h.keyingi?.let { kunFarqi(bugun, it) }, h.otgan, false, true, "/admin/hr"))
    }
    val t = q.sortedWith(compareBy<KuzatuvQator> { if (it.kechikkan) 0 else 1 }.thenBy { it.qolganKun ?: 99999 }.thenBy { it.kalit })
    return Kuzatuv(t, KuzatuvSon(t.size, t.count { it.kechikkan }, t.count { !it.kechikkan && it.qolganKun != null && it.qolganKun in 0..YAQIN_KUN_7 },
        t.count { it.muddat == null }, t.count { it.tekshiruvda }))
}

// ───────────────────────────── Ro'yxatni bo'laklab ko'rsatish ─────────────────────────────

/** List screens show [sahifa] rows at a time and grow on «Yana» (no extra request: the rows are already on the phone). */
const val SAHIFA_HAJMI = 40
fun <T> sahifala(l: List<T>, sahifalar: Int, hajm: Int = SAHIFA_HAJMI): List<T> = l.take(maxOf(1, sahifalar) * hajm)
fun <T> yanaBormi(l: List<T>, sahifalar: Int, hajm: Int = SAHIFA_HAJMI): Boolean = l.size > maxOf(1, sahifalar) * hajm
