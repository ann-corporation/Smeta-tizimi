package uz.anncorp.smeta.core.xlsx

import java.util.Locale
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import uz.anncorp.smeta.core.xlsx.QatorBalandlik.balandlik

/*
 * Noldan yasaladigan rasmiy hujjat varag'i — saytdagi `RasmiyVaraq` (frontend/src/lib/hujjat-yozuvchi/rasmiy.ts) ning Kotlin porti, kompaniya `hujjat.dizayn` uslubi bilan:
 *   sarlavha + ost-sarlavhalar, titul, jadval sarlavhasi (guruhli bo'lsa ikki qator) + 1|2|3 raqamlash qatori (har sahifada takrorlanadi), ramkali jadval
 *   (oddiy / ish / bo'lim / ИТОГО / ВСЕГО qatorlari daraja uslubi bilan), «diqqat» ro'yxati, imzo bloki, A4 bir sahifa eniga, sahifa raqami kolontitulda.
 * Pul va formula hech qachon bu yerda o'zgarmaydi: faqat ko'rinish. Formulalar nisbiy (`$` siz) va keshlangan qiymat bilan yoziladi; kitob `fullCalcOnLoad`.
 * Qamrov: saytning titul/guruhli sarlavha/qator/bo'lim/izoh/diqqat/imzo/avtofiltr imkoniyatlari + ikkiTomonRekvizit, oldBloklar, titulSumma, maxsusSarlavha (Forma-3 blankasi).
 */

const val HUJJAT_KOLONTITUL = "Сформировано в системе «QURAI» — qurai.uz"
private const val TITUL_CHIZIQ = "________________________________________"
private const val IMZO_CHIZIQ = "________________________________________"
private const val IMZO_IMZO_CHIZIQ = "____________________"
private const val IMZO_IZOH = "(наименование организации, должность, Ф.И.О.)"
private const val IMZO_IZOH_SHAXS = "(должность, Ф.И.О.)"
private const val IMZO_PODPIS = "(подпись)"
private const val IMZO_MP = "М.П."
private const val IMZO_SANA = "«____» ____________ 20__ г."
private const val IMZO_SANA_IZOH = "(дата)"
private val MUHRLI_ROLLAR = setOf("ЗАКАЗЧИК", "ПОДРЯДЧИК", "СУБПОДРЯДЧИК", "ТЕХНАДЗОР", "ПРОЕКТИРОВЩИК", "ЭКСПЛУАТИРУЮЩАЯ ОРГАНИЗАЦИЯ", "ЛАБОРАТОРИЯ")

enum class UstunTuri { TARTIB, KOD, MATN, BIRLIK, HAJM, NARX, PUL, FOIZ, NORMA, TEXNIK }
enum class QatorTuri { ODDIY, ISH, BOLIM, JAMI, VSEGO }

data class RasmiyUstun(
    val sarlavha: String, val kenglik: Double, val tur: UstunTuri,
    /** Ikki qatorli sarlavha: bir xil `guruh` li qo'shni ustunlar ustida umumiy nom. */
    val guruh: String? = null, val yashirin: Boolean = false, val belgi: Boolean = false,
)

data class ImzoTomon(val rol: String, val nom: String? = null, val lavozim: String? = null)

/** Titul ostidagi ALOHIDA son katagi (F-3 etalonida shartnoma summasi: yorliq | son | «сўм»). */
data class TitulSumma(val yorliq: String, val qiymat: Double?, val birlik: String)

/** Ikki tomon rekvizitining bir qatori: chap (ПОДРЯДЧИК) yorliq/qiymat | o'ng (ЗАКАЗЧИК) yorliq/qiymat. */
data class Rekvizit4(val chapYorliq: String, val chapQiymat: String?, val ongYorliq: String, val ongQiymat: String?)

/** Erkin blok katagi: c1..c2 ustunlar birlashtiriladi. [tur]: yorliq | qiymat | quti | qutiQalin | imzo | izoh | ost | qalin (sukut qiymat). */
data class BlokKatak(val c1: Int, val c2: Int? = null, val matn: XQiymat = XQiymat.Bosh, val tur: String? = null)

/** Maxsus sarlavha katagi: [qator] — sarlavha ichidagi 0-asosli qator; [qatorlar] — vertikal birlashma. */
data class SarlavhaKatak(val c1: Int, val qator: Int, val matn: String, val c2: Int? = null, val qatorlar: Int = 1)

/** Maxsus ko'p qavatli jadval sarlavhasi (Форма № 3 — uch qavat, 16 grafa); berilsa `guruh` asosidagi avtomatik sarlavha o'rniga yoziladi. */
data class MaxsusSarlavha(val qatorSoni: Int, val kataklar: List<SarlavhaKatak>, val balandliklar: List<Double> = emptyList())

data class RasmiyVaraqSozlama(
    val nom: String, val sarlavha: String,
    val ostSarlavha: List<String> = emptyList(),
    /** Titul: (yorliq, qiymat); qiymat bo'sh bo'lsa to'ldirish chizig'i (o'ylab topilmaydi). */
    val titul: List<Pair<String, String?>> = emptyList(),
    /** Sarlavhadan OLDIN titul (imzolangan Ф-2 shakli). */
    val yuqoriTitul: List<Pair<String, String?>> = emptyList(),
    val titulSumma: TitulSumma? = null,
    /** Ikki tomon rekvizitlari yonma-yon (sarlavhadan keyin, tituldan oldin); ikkala qiymat bo'sh qator tashlab ketiladi. */
    val ikkiTomonRekvizit: List<Rekvizit4> = emptyList(),
    /** Sarlavhadan keyin, rekvizitdan oldin erkin qatorlar (Форма № 3 ramkali qutisi). */
    val oldBloklar: List<List<BlokKatak>> = emptyList(),
    val maxsusSarlavha: MaxsusSarlavha? = null,
    val ustunlar: List<RasmiyUstun>,
    /** `portrait` | `landscape` | null (dizayn / landscape). */
    val yonalish: String? = null,
    val muzlatUstun: Int = 0,
    val muzlatma: Boolean = true,
    /** Smeta matnlari katta harfga (sukut true; smeta bo'lmagan hujjatda false). */
    val kattaHarf: Boolean = true,
    val filtr: Boolean = false,
    val dizayn: HujjatDizayn = HujjatDizayn.SUKUT,
    /** Rang mavzusi: kulrang | kok | yashil | qahva | rangsiz | kategoriya. */
    val mavzu: String = "kulrang",
)

private class KatakB(val col: Int, val qiymat: XQiymat, val uslub: XUslub)
private class MatnO(val matn: String, val col: Int, val qalin: Boolean, val otstup: Int, val sz: Int)
private class QatorB(val kataklar: List<KatakB>, val ht: Double?, val daraja: Int, val matnlar: List<MatnO>?)

/** Hujjat dizaynidan uslublar (`rasmiyStylesXml` ning xf jadvali o'rniga: har uslub o'z shrifti/foni/chegarasi bilan). */
internal class RasmiyStillar(val d: HujjatDizayn, val mavzu: String) {
    val S = d.shriftOlcham
    private val sol: String? = if (d.chegara == "none") null else d.chegara

    private fun shrift(k: Int, kursivga: Boolean = false): XShrift {
        val s = when (k) {
            0 -> XShrift(d.shriftNom, S)
            1 -> XShrift(d.shriftNom, S, qalin = true)
            2 -> XShrift(d.shriftNom, S + 3, qalin = true)
            3 -> XShrift(d.shriftNom, max(6, S - 2), kursiv = true)
            4 -> XShrift(d.shriftNom, S, kursiv = true)
            5 -> XShrift(d.shriftNom, S, qalin = true, kursiv = true)
            else -> XShrift(d.shriftNom, S, kursiv = true, rang = "595959")
        }
        // «almashtirilgan» — kulrang KURSIV: oddiy -> kulrang kursiv (6), qalin -> qalin kursiv (5).
        return if (kursivga) when (k) { 0 -> shrift(6); 1 -> shrift(5); else -> s } else s
    }

    private fun chegara(k: Int): XChegara = when (k) {
        0 -> XChegara.YOQ
        1 -> XChegara(sol, sol, sol, sol)
        2 -> XChegara(sol, sol, "medium", "medium")
        3 -> XChegara(sol, sol, if (d.blQalinChiziq) "medium" else sol, sol)
        4 -> XChegara(sol, sol, if (d.jamiQosChiziq) "double" else sol, sol)
        else -> XChegara(sol, sol, if (d.jamiQosChiziq) "double" else sol, "medium")
    }

    val pulKod: String = "#,##0" + (if (d.xonaPul > 0) "." + "0".repeat(d.xonaPul) else "")
    val hajmKod: String = "#,##0" + (if (d.xonaHajm > 0) "." + "0".repeat(d.xonaHajm) + "#".repeat(max(0, 6 - d.xonaHajm)) else "")
    val foizKod: String = d.foizKod ?: "0.00"
    private val NORMA_KOD = "0.0000##"

    private val L = XTekislash("left", "top", true)
    private val C = XTekislash("center", "center", true)
    private val R = XTekislash("right", "top")

    private fun xf(fmt: String?, font: Int, border: Int, al: XTekislash?, fill: String?, kursivga: Boolean = false) =
        XUslub(shrift(font, kursivga), fill, chegara(border), al ?: XTekislash(), fmt)

    /** Baza uslubi (saytdagi `RS.*` indekslari); [fill] — qator rangi (mavzudan). */
    fun baza(k: Baza, fill: String?, kursivga: Boolean = false): XUslub = when (k) {
        Baza.ODDIY -> xf(null, 0, 0, null, fill, kursivga)
        Baza.SARLAVHA -> xf(null, 2, 0, C, fill, kursivga)
        Baza.OST -> xf(null, 0, 0, C, fill, kursivga)
        Baza.TITUL_YORLIQ -> xf(null, 1, 0, XTekislash("left", "top"), fill, kursivga)
        Baza.TITUL_QIYMAT -> xf(null, 0, 0, L, fill, kursivga)
        Baza.RAQAM -> xf(null, 3, 1, XTekislash("center", "center"), fill, kursivga)
        Baza.MATN -> xf(null, 0, 1, L, fill, kursivga)
        Baza.MARKAZ -> xf(null, 0, 1, XTekislash("center", "top", true), fill, kursivga)
        Baza.PUL -> xf(pulKod, 0, 1, R, fill, kursivga)
        Baza.HAJM -> xf(hajmKod, 0, 1, R, fill, kursivga)
        Baza.NORMA -> xf(NORMA_KOD, 0, 1, R, fill, kursivga)
        Baza.FOIZ -> xf(foizKod, 0, 1, R, fill, kursivga)
        Baza.BOLIM_MATN -> xf(null, 1, 1, L, fill, kursivga)
        Baza.BOLIM_PUL -> xf(pulKod, 1, 1, R, fill, kursivga)
        Baza.BOLIM_HAJM -> xf(hajmKod, 1, 1, R, fill, kursivga)
        Baza.BOLIM_MARKAZ -> xf(null, 1, 1, XTekislash("center", "top", true), fill, kursivga)
        Baza.JAMI_MATN -> xf(null, 1, 1, L, fill, kursivga)
        Baza.JAMI_PUL -> xf(pulKod, 1, 1, R, fill, kursivga)
        Baza.JAMI_HAJM -> xf(hajmKod, 1, 1, R, fill, kursivga)
        Baza.JAMI_MARKAZ -> xf(null, 1, 1, XTekislash("center", "top"), fill, kursivga)
        Baza.VSEGO_MATN -> xf(null, 1, 2, L, fill, kursivga)
        Baza.VSEGO_PUL -> xf(pulKod, 1, 2, R, fill, kursivga)
        Baza.VSEGO_MARKAZ -> xf(null, 1, 2, XTekislash("center", "top"), fill, kursivga)
        Baza.IMZO_MATN -> xf(null, 0, 0, XTekislash("left", "bottom"), fill, kursivga)
        Baza.IMZO_IZOH -> xf(null, 3, 0, XTekislash("center", "top"), fill, kursivga)
        Baza.BOLIM_SARLAVHA -> xf(null, 1, 0, XTekislash("left", "center"), fill, kursivga)
        Baza.IZOH -> xf(null, 4, 0, L, fill, kursivga)
        Baza.QUTI_MARKAZ -> xf(null, 0, 1, C, fill, kursivga)
        Baza.MARKAZ_SON -> xf(null, 0, 1, XTekislash("center", "top"), fill, kursivga)
    }

    /** Qator rangi bilan baza uslubi (`rangli`): fon mavzudan, «almashtirilgan» — kursiv. */
    fun rangli(k: Baza, rang: String?): XUslub = if (rang == null) baza(k, null) else baza(k, RangMavzulari.fon(mavzu, rang), kursivga = rang == "almashtirilgan")

    val header: XUslub get() = XUslub(shrift(1), headerFon, chegara(1), C)
    val headerYashirin: XUslub get() = XUslub(shrift(1), headerFon, chegara(1), XTekislash("center", "center"))
    private val headerFon: String? get() = if (mavzu == "rangsiz") null else d.sarlavhaFon ?: RangMavzulari.fon(mavzu, "header")

    private val LEV_CHEGARA = mapOf("rz" to 1, "bl" to 3, "rs" to 1, "mat" to 1, "ob" to 1, "jami" to 4, "vsego" to 5)

    /** Daraja uslubi (BL/RS/MAT/OB/razdel/jami/ВСЕГО). Fon: o'zgarish rangi > daraja foni > mavzu/toifa rangi > zebra (`darajaUslubi`). */
    fun daraja(lv: String, kind: Kind, rang: String?, zebraJuft: Boolean): XUslub {
        val u = d.daraja(lv)
        val ozgarish = rang == "qoshimcha" || rang == "zamena" || rang == "almashtirilgan"
        val guruhda = lv == "bl" || lv == "rs" || lv == "mat" || lv == "ob"
        val fon: String? = when {
            ozgarish -> RangMavzulari.fon(mavzu, rang!!)
            d.zebra && guruhda && zebraJuft && (u.fon == null || u.fon == "FFFFFF") -> d.zebraFon
            u.fon != null -> if (mavzu != "rangsiz") u.fon else null
            rang != null -> RangMavzulari.fon(mavzu, rang)
            else -> null
        }
        val sz = max(6, S + u.olchamQosh)
        val shrift = if (rang == "almashtirilgan") XShrift(d.shriftNom, sz, u.qalin, true, "595959") else XShrift(d.shriftNom, sz, u.qalin, u.kursiv, u.matnRang)
        val fmt = when (kind) { Kind.PUL -> pulKod; Kind.HAJM -> hajmKod; Kind.NORMA -> NORMA_KOD; Kind.FOIZ -> foizKod; else -> null }
        val al = when (kind) {
            Kind.MATN -> XTekislash("left", "top", true, u.otstup)
            Kind.MARKAZ -> XTekislash("center", "top", true)
            Kind.MARKAZ_SON -> XTekislash("center", "top")
            Kind.TEXNIK -> XTekislash("left", "top")
            else -> R
        }
        return XUslub(shrift, fon, chegara(LEV_CHEGARA.getValue(lv)), al, fmt)
    }

    enum class Kind { MATN, MARKAZ, PUL, HAJM, NORMA, FOIZ, MARKAZ_SON, TEXNIK }
    enum class Baza {
        ODDIY, SARLAVHA, OST, TITUL_YORLIQ, TITUL_QIYMAT, RAQAM, MATN, MARKAZ, PUL, HAJM, NORMA, FOIZ, BOLIM_MATN, BOLIM_PUL, BOLIM_HAJM, BOLIM_MARKAZ,
        JAMI_MATN, JAMI_PUL, JAMI_HAJM, JAMI_MARKAZ, VSEGO_MATN, VSEGO_PUL, VSEGO_MARKAZ, IMZO_MATN, IMZO_IZOH, BOLIM_SARLAVHA, IZOH, QUTI_MARKAZ, MARKAZ_SON,
    }
}

/** Qator turi + «Тип» belgisi + toifa rangidan daraja (`darajaAniqla`); null — darajasiz oddiy qator. */
internal fun darajaAniqla(tur: QatorTuri, belgi: String?, rang: String?): String? {
    when (tur) { QatorTuri.VSEGO -> return "vsego"; QatorTuri.JAMI -> return "jami"; QatorTuri.BOLIM -> return "rz"; QatorTuri.ISH -> return "bl"; else -> Unit }
    val b = belgi?.trim()?.lowercase().orEmpty()
    if (b == "bl" || b == "rz" || b == "rs" || b == "mat" || b == "ob") return b
    if (rang == "МАТ") return "mat"
    if (rang == "ОБ") return "ob"
    if (rang == "ЧЕЛ" || rang == "МАШ" || rang == "КАБ" || rang == "М/К" || rang == "БЕЗ СКЛАД") return "rs"
    return null
}

class RasmiyVaraq(private val o: RasmiyVaraqSozlama) {
    val nom: String = o.nom.replace(Regex("[\\\\/?*\\[\\]:]"), "_").take(31)
    val dizayn: HujjatDizayn = o.dizayn
    private val st = RasmiyStillar(o.dizayn, o.mavzu)
    val ustunlar: List<RasmiyUstun> = o.ustunlar.map { if (it.belgi && !dizayn.tipKorsat) it.copy(yashirin = true) else it }
    private val qatorlar = mutableListOf<QatorB>()
    private val merges = mutableListOf<String>()
    private val yonalish: String = o.yonalish ?: if (dizayn.yonalish == "auto") "landscape" else dizayn.yonalish
    private val korinadigan: List<Int> = ustunlar.indices.filter { !ustunlar[it].yashirin }
    private val kerak = IntArray(ustunlar.size)
    private var zebraTartib = 0
    private var filtrOxir: Int? = null

    var sarlavhaQatori: Int = 0; private set
    var raqamQatori: Int = 0; private set

    val r: Int get() = qatorlar.size + 1
    val oxirgiUstun: Int get() = korinadigan.lastOrNull() ?: 0
    val malumotBoshi: Int get() = raqamQatori + 1
    /** Nom (matn) ustuni — bo'lim va jami yorlig'i shu yerda. */
    val matnUstuni: Int get() = ustunlar.indexOfFirst { it.tur == UstunTuri.MATN }.let { if (it < 0) 0 else it }
    fun harf(i: Int): String = Xlsx.harf(i)

    init {
        val oxir = oxirgiUstun
        if (o.yuqoriTitul.isNotEmpty()) { titulQatorlari(o.yuqoriTitul, oxir); put(emptyList()) }
        put(listOf(KatakB(0, XQiymat.Matn(o.sarlavha), st.baza(RasmiyStillar.Baza.SARLAVHA, null))), balandlik(o.sarlavha, kenglikJami(0, oxir), 18.0))
        merge(0, r - 1, oxir)
        for (s in o.ostSarlavha) { put(listOf(KatakB(0, XQiymat.Matn(s), st.baza(RasmiyStillar.Baza.OST, null)))); merge(0, r - 1, oxir) }
        if (o.oldBloklar.isNotEmpty()) { put(emptyList()); for (b in o.oldBloklar) blok(b) }
        if (o.ikkiTomonRekvizit.isNotEmpty()) { put(emptyList()); ikkiTomonRekvizit(o.ikkiTomonRekvizit, oxir) }
        if (o.titul.isNotEmpty()) {
            put(emptyList()); titulQatorlari(o.titul, oxir)
            o.titulSumma?.let { ts ->
                var yorliqOxiri = 0
                while (yorliqOxiri < oxir - 1 && kenglikJami(0, yorliqOxiri) < 16) yorliqOxiri++
                val c0 = yorliqOxiri + 1; val c1 = min(oxir - 1, c0 + 3)
                val rr = put(listOf(
                    KatakB(0, XQiymat.Matn(ts.yorliq), st.baza(RasmiyStillar.Baza.TITUL_YORLIQ, null)),
                    KatakB(c0, ts.qiymat?.takeIf { it.isFinite() }?.let { XQiymat.Son(it) } ?: XQiymat.Bosh, st.baza(RasmiyStillar.Baza.PUL, null)),
                    KatakB(c1 + 1, XQiymat.Matn(ts.birlik), st.baza(RasmiyStillar.Baza.TITUL_QIYMAT, null)),
                ))
                if (yorliqOxiri > 0) merge(0, rr, yorliqOxiri)
                if (c1 > c0) merge(c0, rr, c1)
            }
        }
        put(emptyList())

        val ms = o.maxsusSarlavha
        if (ms != null) {
            // Maxsus ko'p qavatli sarlavha (Форма № 3): kataklar aniq joyi va birlashmalari bilan.
            val h0 = r
            sarlavhaQatori = h0
            for (k in 0 until ms.qatorSoni) {
                val kat = ms.kataklar.filter { it.qator == k }
                val cells = mutableListOf<KatakB>()
                // Ramka uzluksiz bo'lishi uchun har ko'rinadigan ustunga katak (bo'shi ham).
                for (i in 0..oxir) {
                    if (ustunlar.getOrNull(i)?.yashirin == true) continue
                    val t = kat.firstOrNull { it.c1 == i }
                    cells.add(KatakB(i, if (t != null) XQiymat.Matn(t.matn) else XQiymat.Bosh, st.header))
                }
                put(cells, ms.balandliklar.getOrNull(k))
            }
            for (x in ms.kataklar) {
                val r1 = h0 + x.qator; val r2 = r1 + max(1, x.qatorlar) - 1; val c2 = x.c2 ?: x.c1
                if (r2 > r1 || c2 > x.c1) merges.add("${harf(x.c1)}$r1:${harf(c2)}$r2")
            }
            var n = 0
            raqamQatori = put(ustunlar.mapIndexed { idx, u -> KatakB(idx, if (u.yashirin) XQiymat.Bosh else XQiymat.Son((++n).toDouble()), st.baza(RasmiyStillar.Baza.RAQAM, null)) })
        } else {
        // Jadval sarlavhasi (guruh bo'lsa — ikki qator).
        val ikki = ustunlar.any { !it.guruh.isNullOrEmpty() }
        val h1 = r
        sarlavhaQatori = h1
        val bir = mutableListOf<KatakB>(); val ikkinchi = mutableListOf<KatakB>()
        fun hdr(u: RasmiyUstun) = if (u.yashirin) st.headerYashirin else st.header
        var i = 0
        while (i < ustunlar.size) {
            val u = ustunlar[i]
            if (!ikki || u.guruh.isNullOrEmpty()) {
                bir.add(KatakB(i, XQiymat.Matn(u.sarlavha), hdr(u)))
                if (ikki) { ikkinchi.add(KatakB(i, XQiymat.Bosh, hdr(u))); merges.add("${harf(i)}$h1:${harf(i)}${h1 + 1}") }
                i++; continue
            }
            var j = i
            while (j + 1 < ustunlar.size && ustunlar[j + 1].guruh == u.guruh) j++
            bir.add(KatakB(i, XQiymat.Matn(u.guruh.orEmpty()), st.header))
            for (k in i + 1..j) bir.add(KatakB(k, XQiymat.Bosh, st.header))
            if (j > i) merges.add("${harf(i)}$h1:${harf(j)}$h1")
            for (k in i..j) ikkinchi.add(KatakB(k, XQiymat.Matn(ustunlar[k].sarlavha), hdr(ustunlar[k])))
            i = j + 1
        }
        // Sarlavha balandligi — qalin shriftda, o'ralgan matn, faqat ko'rinadigan ustunlardan; bir qator — 15 pt.
        val S = dizayn.shriftOlcham
        fun sarlavhaBal(kk: List<Pair<String, Double>>): Double = QatorBalandlik.qatorBalandligi(kk.map { QatorBalandlik.Katak(it.first, it.second, qalin = true, sz = S) }) ?: 15.0
        val hBal = sarlavhaBal(ustunlar.filter { !it.yashirin }.map { it.sarlavha to it.kenglik })
        fun guruhBal(): Double {
            val kk = mutableListOf<Pair<String, Double>>()
            var a = 0
            while (a < ustunlar.size) {
                val u = ustunlar[a]
                if (u.guruh.isNullOrEmpty()) { a++; continue }
                var b = a
                while (b + 1 < ustunlar.size && ustunlar[b + 1].guruh == u.guruh) b++
                kk.add(u.guruh.orEmpty() to kenglikJami(a, b)); a = b + 1
            }
            return sarlavhaBal(kk)
        }
        put(bir, if (ikki) guruhBal() else hBal)
        if (ikki) put(ikkinchi, hBal)
        // 1 | 2 | 3 … raqamlash (yashirin ustun raqamlanmaydi).
        var n = 0
        raqamQatori = put(ustunlar.mapIndexed { idx, u -> KatakB(idx, if (u.yashirin) XQiymat.Bosh else XQiymat.Son((++n).toDouble()), st.baza(RasmiyStillar.Baza.RAQAM, null)) })
        }
    }

    /** Ikki tomon rekvizitlari YONMA-YON (chap ПОДРЯДЧИК, o'ng ЗАКАЗЧИК). Ikkala qiymat bo'sh bo'lsa qator tashlab ketiladi (chiziq emas). */
    private fun ikkiTomonRekvizit(q: List<Rekvizit4>, oxir: Int) {
        val yarim = max(1, (oxir + 1) / 2) - 1
        var chapYorliqOxiri = 0
        while (chapYorliqOxiri < yarim && kenglikJami(0, chapYorliqOxiri) < 13) chapYorliqOxiri++
        var ongYorliqOxiri = yarim + 1
        while (ongYorliqOxiri < oxir && kenglikJami(yarim + 1, ongYorliqOxiri) < 13) ongYorliqOxiri++
        for (t in q) {
            val cq = t.chapQiymat?.trim().orEmpty(); val oq = t.ongQiymat?.trim().orEmpty()
            if (cq.isEmpty() && oq.isEmpty()) continue
            val rr = put(listOf(
                KatakB(0, XQiymat.Matn(t.chapYorliq), st.baza(RasmiyStillar.Baza.TITUL_YORLIQ, null)),
                KatakB(chapYorliqOxiri + 1, if (cq.isEmpty()) XQiymat.Bosh else XQiymat.Matn(cq), st.baza(RasmiyStillar.Baza.TITUL_QIYMAT, null)),
                KatakB(yarim + 1, XQiymat.Matn(t.ongYorliq), st.baza(RasmiyStillar.Baza.TITUL_YORLIQ, null)),
                KatakB(ongYorliqOxiri + 1, if (oq.isEmpty()) XQiymat.Bosh else XQiymat.Matn(oq), st.baza(RasmiyStillar.Baza.TITUL_QIYMAT, null)),
            ), max(balandlik(cq, kenglikJami(chapYorliqOxiri + 1, yarim)) ?: 0.0, balandlik(oq, kenglikJami(ongYorliqOxiri + 1, oxir)) ?: 0.0).takeIf { it > 0.0 })
            if (chapYorliqOxiri > 0) merge(0, rr, chapYorliqOxiri)
            merge(chapYorliqOxiri + 1, rr, yarim)
            if (ongYorliqOxiri > yarim + 1) merge(yarim + 1, rr, ongYorliqOxiri)
            merge(ongYorliqOxiri + 1, rr, oxir)
        }
    }

    /** Erkin qator: har katak c1..c2 ga birlashtiriladi (quti / qutiQalin — ramkali, ichki kataklar ham ramkali). */
    fun blok(kataklar: List<BlokKatak>, ht: Double? = null): Int {
        fun uslub(t: String?): XUslub = when (t) {
            "yorliq" -> st.baza(RasmiyStillar.Baza.TITUL_YORLIQ, null); "quti" -> st.baza(RasmiyStillar.Baza.QUTI_MARKAZ, null); "qutiQalin" -> st.header
            "imzo" -> st.baza(RasmiyStillar.Baza.IMZO_MATN, null); "izoh" -> st.baza(RasmiyStillar.Baza.IMZO_IZOH, null); "ost" -> st.baza(RasmiyStillar.Baza.OST, null)
            "qalin" -> st.baza(RasmiyStillar.Baza.BOLIM_SARLAVHA, null); else -> st.baza(RasmiyStillar.Baza.TITUL_QIYMAT, null)
        }
        val cells = mutableListOf<KatakB>()
        for (k in kataklar) {
            val s = uslub(k.tur)
            cells.add(KatakB(k.c1, k.matn, s))
            if (k.tur == "quti" || k.tur == "qutiQalin") for (i in k.c1 + 1..(k.c2 ?: k.c1)) cells.add(KatakB(i, XQiymat.Bosh, s))
        }
        val auto = ht ?: QatorBalandlik.qatorBalandligi(kataklar.map { QatorBalandlik.Katak((it.matn as? XQiymat.Matn)?.s, kenglikJami(it.c1, it.c2 ?: it.c1)) })
        val rr = put(cells, auto)
        for (k in kataklar) merge(k.c1, rr, k.c2 ?: k.c1)
        return rr
    }

    private fun titulQatorlari(titul: List<Pair<String, String?>>, oxir: Int) {
        var yorliqOxiri = 0
        while (yorliqOxiri < oxir - 1 && kenglikJami(0, yorliqOxiri) < 16) yorliqOxiri++
        for ((yorliq, qiymat) in titul) {
            val q = qiymat?.trim().orEmpty().ifEmpty { TITUL_CHIZIQ }
            val rr = put(
                listOf(KatakB(0, XQiymat.Matn(yorliq), st.baza(RasmiyStillar.Baza.TITUL_YORLIQ, null)), KatakB(yorliqOxiri + 1, XQiymat.Matn(q), st.baza(RasmiyStillar.Baza.TITUL_QIYMAT, null))),
                balandlik(q, kenglikJami(yorliqOxiri + 1, oxir)),
            )
            if (yorliqOxiri > 0) merge(0, rr, yorliqOxiri)
            merge(yorliqOxiri + 1, rr, oxir)
        }
    }

    private fun kenglikJami(a: Int, b: Int): Double {
        var s = 0.0
        for (i in a..b) if (ustunlar.getOrNull(i)?.yashirin != true) s += ustunlar.getOrNull(i)?.kenglik ?: 9.0
        return s
    }

    private fun put(cells: List<KatakB>, ht: Double? = null, daraja: Int = 0, matnlar: List<MatnO>? = null): Int {
        qatorlar.add(QatorB(cells, ht, daraja, matnlar)); return qatorlar.size
    }

    private fun merge(c1: Int, rr: Int, c2: Int) { if (c2 > c1) merges.add("${harf(c1)}$rr:${harf(c2)}$rr") }

    private val TUR_RANGI = mapOf(QatorTuri.ODDIY to null, QatorTuri.ISH to "ish", QatorTuri.BOLIM to "bolim", QatorTuri.JAMI to "jami", QatorTuri.VSEGO to "vsego")
    private val MATN_TURLARI = setOf(UstunTuri.MATN, UstunTuri.KOD, UstunTuri.BIRLIK)

    private fun baza(tur: QatorTuri, ut: UstunTuri): RasmiyStillar.Baza {
        val sonmi = ut == UstunTuri.PUL || ut == UstunTuri.NARX
        val hajmmi = ut == UstunTuri.HAJM
        val markaz = ut == UstunTuri.TARTIB || ut == UstunTuri.KOD || ut == UstunTuri.BIRLIK
        return when (tur) {
            QatorTuri.ODDIY -> if (sonmi) RasmiyStillar.Baza.PUL else if (hajmmi) RasmiyStillar.Baza.HAJM else if (ut == UstunTuri.NORMA) RasmiyStillar.Baza.NORMA else if (ut == UstunTuri.FOIZ) RasmiyStillar.Baza.FOIZ else if (markaz) RasmiyStillar.Baza.MARKAZ else RasmiyStillar.Baza.MATN
            QatorTuri.ISH, QatorTuri.BOLIM -> if (sonmi) RasmiyStillar.Baza.BOLIM_PUL else if (hajmmi) RasmiyStillar.Baza.BOLIM_HAJM else if (ut == UstunTuri.NORMA) RasmiyStillar.Baza.NORMA else if (ut == UstunTuri.FOIZ) RasmiyStillar.Baza.FOIZ else if (markaz) RasmiyStillar.Baza.BOLIM_MARKAZ else RasmiyStillar.Baza.BOLIM_MATN
            QatorTuri.JAMI -> if (sonmi) RasmiyStillar.Baza.JAMI_PUL else if (hajmmi) RasmiyStillar.Baza.JAMI_HAJM else if (ut == UstunTuri.FOIZ) RasmiyStillar.Baza.FOIZ else if (markaz) RasmiyStillar.Baza.JAMI_MARKAZ else RasmiyStillar.Baza.JAMI_MATN
            QatorTuri.VSEGO -> if (sonmi || hajmmi) RasmiyStillar.Baza.VSEGO_PUL else if (markaz) RasmiyStillar.Baza.VSEGO_MARKAZ else RasmiyStillar.Baza.VSEGO_MATN
        }
    }

    /**
     * Jadval qatori. [qiymatlar] ustunlar tartibida; qator raqamini oladi (nisbiy formulalar o'z qatoriga havola qilishi uchun).
     * [rang] berilmasa — qator turining sukut rangi; [rangsiz] true — rang umuman yo'q.
     */
    fun qator(tur: QatorTuri, daraja: Int = 0, rang: String? = null, rangsiz: Boolean = false, uslub: String? = null, qiymatlar: (Int) -> List<XQiymat>): Int {
        val rr = r
        val xom = qiymatlar(rr)
        val q = if (o.kattaHarf) xom.mapIndexed { i, v -> if (v is XQiymat.Matn && ustunlar.getOrNull(i)?.tur?.let { it in MATN_TURLARI } == true) XQiymat.Matn(kattaHarfga(v.s)) else v } else xom
        val rg: String? = if (rangsiz) null else rang ?: TUR_RANGI[tur]
        val belgiI = ustunlar.indexOfFirst { it.belgi }
        val belgi = (q.getOrNull(belgiI) as? XQiymat.Matn)?.s
        val lv = uslub ?: darajaAniqla(tur, if (belgiI >= 0) belgi else null, rg)
        if (lv == "bl") zebraTartib++
        val dz = lv?.let { dizayn.daraja(it) }
        val qalin = if (lv != null) dz!!.qalin else tur != QatorTuri.ODDIY
        val sz = dizayn.shriftOlcham + (dz?.olchamQosh ?: 0)
        val matnlar = mutableListOf<MatnO>()
        val cells = ustunlar.mapIndexed { i, u ->
            val v = q.getOrElse(i) { XQiymat.Bosh }
            val ku: XFormat? = when (v) { is XQiymat.Son -> v.format; is XQiymat.Formula -> v.format; else -> null }
            kerakYangila(i, u, v, ku, qalin, sz)
            val texnik = u.yashirin || u.tur == UstunTuri.TEXNIK
            if (!texnik && v is XQiymat.Matn) matnlar.add(MatnO(v.s, i, qalin, if (u.tur == UstunTuri.MATN) dz?.otstup ?: 0 else 0, sz))
            val markazUstun = u.tur == UstunTuri.TARTIB || u.tur == UstunTuri.KOD || u.tur == UstunTuri.BIRLIK
            val oddiySon = v is XQiymat.Son && v.format == null
            val s: XUslub = if (lv == null) {
                val b = if (texnik) RasmiyStillar.Baza.ODDIY
                else if (ku == XFormat.NORMA) RasmiyStillar.Baza.NORMA
                else if (ku == XFormat.FOIZ) RasmiyStillar.Baza.FOIZ
                else if (markazUstun && (oddiySon || u.tur == UstunTuri.TARTIB)) RasmiyStillar.Baza.MARKAZ_SON
                else baza(tur, u.tur)
                st.rangli(b, rg)
            } else {
                val sonmi = u.tur == UstunTuri.PUL || u.tur == UstunTuri.NARX
                val kind = if (texnik) RasmiyStillar.Kind.TEXNIK
                else if (ku == XFormat.NORMA) RasmiyStillar.Kind.NORMA
                else if (ku == XFormat.FOIZ) RasmiyStillar.Kind.FOIZ
                else if (sonmi) RasmiyStillar.Kind.PUL
                else if (u.tur == UstunTuri.HAJM) RasmiyStillar.Kind.HAJM
                else if (u.tur == UstunTuri.NORMA) RasmiyStillar.Kind.NORMA
                else if (u.tur == UstunTuri.FOIZ) RasmiyStillar.Kind.FOIZ
                else if (markazUstun) (if (oddiySon || u.tur == UstunTuri.TARTIB) RasmiyStillar.Kind.MARKAZ_SON else RasmiyStillar.Kind.MARKAZ)
                else RasmiyStillar.Kind.MATN
                st.daraja(lv, kind, rg, zebraTartib % 2 == 1)
            }
            KatakB(i, v, s)
        }
        return put(cells, null, daraja, matnlar)
    }

    private fun kerakYangila(i: Int, u: RasmiyUstun, v: XQiymat, ku: XFormat?, qalin: Boolean, sz: Int) {
        if (u.yashirin || u.tur == UstunTuri.TEXNIK) return
        val d = dizayn
        val ol = (sz / 10.0) * (if (qalin) 1.12 else 1.0)
        var len = 0.0
        val sonV: Double? = when (v) { is XQiymat.Son -> v.n; is XQiymat.Formula -> v.son; else -> null }
        val matnV: String? = when (v) { is XQiymat.Matn -> v.s; is XQiymat.Formula -> if (v.son == null) v.matn else null; else -> null }
        if (sonV != null && sonV.isFinite()) {
            len = when {
                ku == XFormat.NORMA || u.tur == UstunTuri.NORMA -> QatorBalandlik.sonUzunligi(sonV, 4, 6)
                ku == XFormat.FOIZ || u.tur == UstunTuri.FOIZ -> QatorBalandlik.sonUzunligi(sonV, 2, 2)
                u.tur == UstunTuri.HAJM -> QatorBalandlik.sonUzunligi(sonV, d.xonaHajm, if (d.xonaHajm > 0) 6 else 0)
                u.tur == UstunTuri.PUL || u.tur == UstunTuri.NARX -> QatorBalandlik.sonUzunligi(sonV, d.xonaPul, d.xonaPul)
                else -> Xlsx.son(sonV).length
            }.toDouble()
        } else if (matnV != null && (u.tur == UstunTuri.KOD || u.tur == UstunTuri.BIRLIK || u.tur == UstunTuri.TARTIB)) {
            val soz = matnV.split(Regex("\\s+")).maxOfOrNull { it.length } ?: 0
            len = soz * (if (matnV == matnV.uppercase() && Regex("[А-ЯЁ]").containsMatchIn(matnV)) 1.25 else 1.0)
        }
        val chek = if (u.tur == UstunTuri.KOD) 18 else 45
        if (len > 0) kerak[i] = max(kerak[i], min(chek, ceil(len * ol + 2).toInt()))
    }

    /** Ustunning yakuniy eni: belgilangan eni va mazmun talabidan kattasi. */
    fun kenglik(i: Int): Double = max(ustunlar.getOrNull(i)?.kenglik ?: 9.0, (kerak.getOrNull(i) ?: 0).toDouble())

    private fun matnBalandligi(m: List<MatnO>): Double? =
        QatorBalandlik.qatorBalandligi(m.map { QatorBalandlik.Katak(it.matn, kenglik(it.col), ustunlar.getOrNull(it.col)?.yashirin == true, it.qalin, it.sz, it.otstup) }, dizayn.qatorMaks)

    /** Bo'lim (РАЗДЕЛ) sarlavhasi — butun jadval eni bo'ylab birlashtirilgan. */
    fun bolim(matnXom: String, daraja: Int = 0): Int {
        val matn = if (o.kattaHarf) kattaHarfga(matnXom) else matnXom
        val oxir = oxirgiUstun
        val s = st.daraja("rz", RasmiyStillar.Kind.MATN, "bolim", false)
        val sT = st.daraja("rz", RasmiyStillar.Kind.TEXNIK, "bolim", false)
        val cells = ustunlar.mapIndexed { i, u -> KatakB(i, if (i == 0) XQiymat.Matn(matn) else XQiymat.Bosh, if (u.yashirin) sT else s) }
        val sz = dizayn.shriftOlcham + dizayn.daraja("rz").olchamQosh
        val rr = put(cells, balandlik(matn, kenglikJami(0, oxir) * (10.0 / sz) * 0.9, 13.0 * (sz / 10.0)), daraja)
        merge(0, rr, oxir)
        return rr
    }

    fun bosh(): Int = put(emptyList())

    /** Jadvaldan tashqaridagi qalin sarlavha (masalan «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ»). */
    fun sarlavhaMatn(matn: String): Int {
        val rr = put(listOf(KatakB(0, XQiymat.Matn(matn), st.baza(RasmiyStillar.Baza.BOLIM_SARLAVHA, null))))
        merge(0, rr, oxirgiUstun); return rr
    }

    /** Izoh (kursiv) — butun eni bo'ylab. */
    fun izoh(matn: String): Int {
        val rr = put(listOf(KatakB(0, XQiymat.Matn(matn), st.baza(RasmiyStillar.Baza.IZOH, null))), balandlik(matn, kenglikJami(0, oxirgiUstun)))
        merge(0, rr, oxirgiUstun); return rr
    }

    /** «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ (n)» — hal qilinmagan joylar; ro'yxat bo'sh bo'lsa hech narsa yozilmaydi. */
    fun diqqat(bandlar: List<Triple<String, String, String?>>, sarlavha: String = "ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ") {
        if (bandlar.isEmpty()) return
        bosh(); sarlavhaMatn("$sarlavha (${bandlar.size})")
        bandlar.forEachIndexed { i, (nom, sabab, joy) -> izoh("${i + 1}. $nom${if (joy != null) " — $joy" else ""}: $sabab") }
    }

    /** Imzo bloki: har tomon — «РОЛЬ:  Nom yoki chiziq» | «____» | «(подпись)» | «М.П.». */
    fun imzo(tomonlar: List<ImzoTomon>) {
        bosh()
        val oxir = oxirgiUstun; val mc = matnUstuni
        val vis = korinadigan.filter { it > mc }
        val imzoC = vis.getOrNull(vis.size / 2) ?: oxir
        tomonlar.forEachIndexed { i, t ->
            if (i > 0) put(emptyList(), 8.0)
            val muhrli = t.rol in MUHRLI_ROLLAR
            val rr = put(listOf(KatakB(0, XQiymat.Matn("${t.rol}:  ${t.nom?.trim().orEmpty().ifEmpty { IMZO_CHIZIQ }}"), st.baza(RasmiyStillar.Baza.IMZO_MATN, null)), KatakB(imzoC, XQiymat.Matn(IMZO_IMZO_CHIZIQ), st.baza(RasmiyStillar.Baza.IMZO_MATN, null))), 24.0)
            merge(0, rr, max(mc, imzoC - 1))
            val izohKatak = mutableListOf(
                KatakB(0, XQiymat.Matn(if (t.lavozim != null) "(${t.lavozim}, Ф.И.О.)" else if (muhrli) IMZO_IZOH else IMZO_IZOH_SHAXS), st.baza(RasmiyStillar.Baza.IMZO_IZOH, null)),
                KatakB(imzoC, XQiymat.Matn(IMZO_PODPIS), st.baza(RasmiyStillar.Baza.IMZO_IZOH, null)),
            )
            if (muhrli && oxir > imzoC) izohKatak.add(KatakB(oxir, XQiymat.Matn(IMZO_MP), st.baza(RasmiyStillar.Baza.IMZO_IZOH, null)))
            val r2 = put(izohKatak)
            merge(0, r2, max(mc, imzoC - 1))
            val sanaYorlig = IMZO_SANA_IZOH.replace("(", "").replace(")", "").replaceFirstChar { if (it == 'д') 'Д' else it }
            put(listOf(KatakB(imzoC, XQiymat.Matn("$sanaYorlig: $IMZO_SANA"), st.baza(RasmiyStillar.Baza.IMZO_IZOH, null))))
        }
    }

    /** Avtofiltr qamrovining oxirgi qatori (jadval ma'lumotlari tugagan joy). */
    fun filtrOxiri(rr: Int) { filtrOxir = rr }

    private val filtrRef: String? get() {
        if (!o.filtr) return null
        val oxir = max(raqamQatori + 1, filtrOxir ?: qatorlar.size)
        return "A$raqamQatori:${harf(ustunlar.size - 1)}$oxir"
    }

    /** Yozuvchi uchun tayyor varaq (qator balandliklari yakuniy ustun enlari bilan hisoblanadi). */
    fun varaq(): XVaraq {
        val xq = qatorlar.map { q -> XQator(q.kataklar.map { XKatak(it.col, it.qiymat, it.uslub) }, q.ht ?: q.matnlar?.let { matnBalandligi(it) }, q.daraja) }
        val muzlatma = o.muzlatma
        return XVaraq(
            nom = nom, ustunlar = ustunlar.mapIndexed { i, u -> XUstun(kenglik(i), u.yashirin) }, qatorlar = xq, birlashmalar = merges.toList(), yonalish = yonalish,
            chekka = XChekka(dizayn.chekkaChap, dizayn.chekkaOng, dizayn.chekkaYuqori, dizayn.chekkaPast),
            muzlatUstun = if (muzlatma) o.muzlatUstun.coerceAtLeast(0) else 0, muzlatQator = if (muzlatma) raqamQatori else 0,
            takrorQatorlar = sarlavhaQatori..raqamQatori, oxirgiUstun = oxirgiUstun, filtr = filtrRef, kolontitul = HUJJAT_KOLONTITUL,
        )
    }
}

fun kattaHarfga(v: String): String = v.uppercase(Locale.forLanguageTag("ru-RU"))

class RasmiyKitobNatija(val bytes: ByteArray, val yacheykalar: Int)

object RasmiyKitob {
    /** Bir yoki bir nechta rasmiy varaqdan .xlsx. `yacheykalar` — tizim HISOBLAGAN (formula bor) kataklar soni (token hisobi shundan). */
    fun yoz(varaqlar: List<RasmiyVaraq>, sarlavha: String? = null): RasmiyKitobNatija {
        require(varaqlar.isNotEmpty()) { "RASMIY_KITOB_BOSH" }
        val d = varaqlar[0].dizayn
        val bytes = Xlsx.yoz(XKitob(varaqlar.map { it.varaq() }, XShrift(d.shriftNom, d.shriftOlcham), sarlavha))
        return RasmiyKitobNatija(bytes, XlsxHisob.yacheykaSoni(bytes))
    }
}
