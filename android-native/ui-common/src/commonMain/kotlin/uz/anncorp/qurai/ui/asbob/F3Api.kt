package uz.anncorp.qurai.ui.asbob

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kabinet.kbPul
import uz.anncorp.qurai.ui.kabinet.yaxlit2
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str
import kotlin.math.abs
import kotlin.math.roundToLong

/*
 * «F-3 sotuv» — read only. Two reads the site page makes (/api/sb): `shartnoma_svod_v1` and `sverka_moslash_v1`.
 * The site adds them up in the browser, so its pure functions are ported 1:1 in [F3Hisob] (lib/nakopitelniy-svod.ts, lib/sverka-1c/f2-moslash.ts,
 * lib/hujjat-toliqlik.ts, qqsAjratTiyin of lib/hisob-yadro/nds.ts). Money inside is whole tiyin (Long). No formula of our own.
 * The first block is shared by the four money screens of this package (Versiya, Kontragent, F3, TaminotNazorat).
 */

/** Fills `{kalit}` places of a translated text; null = «—». */
internal fun String.moliyaQoy(vararg qiymat: Pair<String, Any?>): String = qiymat.fold(this) { s, (k, v) -> s.replace("{$k}", v?.toString() ?: "—") }

/** `yyyy-mm-dd…` -> `dd.mm.yyyy`; empty = «—». */
internal fun moliyaSana(s: String?): String = if (s.isNullOrBlank()) "—" else s.take(10).split("-").reversed().joinToString(".")

private val KIRILL_LOTIN = mapOf(
    'а' to "a", 'б' to "b", 'в' to "v", 'г' to "g", 'д' to "d", 'ё' to "yo", 'ж' to "j", 'з' to "z", 'и' to "i", 'й' to "y", 'к' to "k", 'л' to "l", 'м' to "m", 'н' to "n", 'о' to "o",
    'п' to "p", 'р' to "r", 'с' to "s", 'т' to "t", 'у' to "u", 'ф' to "f", 'х' to "x", 'ц' to "ts", 'ч' to "ch", 'ш' to "sh", 'щ' to "sh", 'ъ' to "", 'ы' to "i", 'ь' to "", 'э' to "e",
    'ю' to "yu", 'я' to "ya", 'ў' to "o", 'қ' to "q", 'ғ' to "g", 'ҳ' to "h",
)
private const val KIRILL_UNLI = "аеёиоуэюяўыъь"
private const val APOSTROFLAR = "ʻʼ‘’'`´"

/** Site `qidiruvKaliti` (i18n/lotin-kirill.ts): Latin and Cyrillic spelling, case and apostrophes give one key. */
internal fun moliyaKalit(s: String): String {
    val m = s.lowercase()
    val b = StringBuilder()
    m.forEachIndexed { i, c ->
        when {
            c in APOSTROFLAR -> Unit
            c == 'е' -> { val old = if (i > 0) m[i - 1] else ' '; b.append(if (old !in 'Ѐ'..'ӿ' || old in KIRILL_UNLI) "ye" else "e") }
            else -> { val l = KIRILL_LOTIN[c]; if (l != null) b.append(l) else b.append(c) }
        }
    }
    return b.toString().replace(Regex("\\s+"), " ").trim()
}

// ---------------------------------------------------------------- F-3

data class FDs(val id: Long, val raqam: String?, val sana: String?, val jami: Double?)
data class FAkt(val aktId: Long, val obyektId: Long?, val oy: String?, val raqam: String?, val hujjatJami: Double?)
/** [holat]: qoralama | tayyor | imzolangan. [summa] is with QQS. */
data class FSotuv(val id: Long, val manba: String, val raqam: String?, val sana: String?, val summa: Double?, val ndsFoiz: Double?, val holat: String)
data class FTolov(val id: Long, val sana: String, val summa: Double?, val tur: String, val izoh: String?)
data class FShartnoma(
    val id: Long, val raqam: String, val nom: String?, val asosiy: Boolean, val jami: Double?, val obyektlar: List<AObyekt>, val ds: List<FDs>, val f2: List<FAkt>, val f3: List<FSotuv>, val tolovlar: List<FTolov>,
)

data class FOy(val oy: String, val soni: Int, val summa: Long, val nakopitel: Long)
data class FSvod(
    val joriy: Long?, val f2: Long, val f3: Long, val tolov: Long, val qoldiq: Long, val oylar: List<FOy>, val f2Summasiz: Int, val imzosiz: Int,
)
data class FSverkaQator(val sana: String, val tur: String, val raqam: String?, val izoh: String?, val debet: Long, val kredit: Long, val qoldiq: Long, val id: Long)
data class FSverka(val qatorlar: List<FSverkaQator>, val debet: Long, val kredit: Long, val yakuniy: Long)

/** Money of one contract as the server counts it. */
data class FQarz(val f3: Double, val tolangan: Double, val qarz: Double)

/** Server's estimate of one act with overheads; [katsiz] = rows without a category (outside the overheads). */
data class FUstama(val ustamali: Double?, val katsiz: Double?, val itogo4: Double?, val nds: Double?, val vsego: Double?)
data class FMAkt(val aktId: Long, val obyektId: Long?, val oy: String?, val raqam: String?, val holat: String, val hujjatJami: Double?, val ustama: FUstama?)
data class FMReestr(val id: Long, val aktId: Long?, val raqam: String?, val izoh: String?, val davr: String?, val oy: String?, val qqssiz: Double?, val qqsBilan: Double?, val holat: String?, val forma3Id: Long?)
data class FMSotuv(val id: Long, val raqam: String?, val sana: String, val summa: Double?, val aktIds: List<Long>)
data class FMoslash(val id: Long, val raqam: String, val f2: List<FMAkt>, val f3: List<FMSotuv>, val reestr: List<FMReestr>)

/** One F-2 document. [asosiy] = with QQS (official register first, else from the rows); null = unknown. */
data class FBirlik(
    val kalit: String, val aktId: Long?, val obyektId: Long?, val oy: String?, val raqam: String?, val holat: String?, val izoh: String?, val ustamasiz: Long?, val ustamali: Long?, val asosiy: Long?,
    val reestrdan: Boolean, val forma3Id: Long?,
)
data class FBoglanmagan(val f3: FMSotuv, val nomzodlar: List<FBirlik>, val taklif: List<String>)

class F3Api(private val tr: KTransport, val kompaniyaId: Long) {
    fun soroBody(soro: String): JsonObject = buildJsonObject { put("soro", soro); put("kompaniya_id", kompaniyaId) }

    private fun JsonObject.royxat(k: String): List<JsonObject>? = this[k].arr()?.mapNotNull { it.obj() }

    suspend fun svod(): KOut<List<FShartnoma>> = tr.call("/api/sb", "POST", soroBody("shartnoma_svod_v1")).out { o ->
        (o["natija"].obj()?.royxat("shartnomalar") ?: return@out null).map { s ->
            FShartnoma(
                s["id"].lng() ?: return@out null, s["raqam"].str().orEmpty(), s["nom"].str(), s["asosiy"].str() == "true", s["jami_nds_bilan"].dbl(),
                s.royxat("obyektlar").orEmpty().mapNotNull { x -> x["id"].lng()?.let { AObyekt(it, x["nom"].str().orEmpty()) } },
                (s.royxat("ds") ?: return@out null).mapNotNull { x -> x["id"].lng()?.let { FDs(it, x["raqam"].str(), x["sana"].str(), x["jami_nds_bilan"].dbl()) } },
                (s.royxat("f2") ?: return@out null).mapNotNull { x -> x["akt_id"].lng()?.let { FAkt(it, x["obyekt_id"].lng(), x["oy"].str(), x["raqam"].str(), x["hujjat_jami"].dbl()) } },
                (s.royxat("f3") ?: return@out null).mapNotNull { x ->
                    x["id"].lng()?.let { FSotuv(it, x["manba"].str().orEmpty(), x["raqam"].str(), x["sotuv_sana"].str(), x["sotuv_summa"].dbl(), x["nds_foiz"].dbl(), x["holat"].str().orEmpty()) }
                },
                (s.royxat("tolovlar") ?: return@out null).mapNotNull { x -> x["id"].lng()?.let { FTolov(it, x["sana"].str().orEmpty(), x["summa"].dbl(), x["tur"].str().orEmpty(), x["izoh"].str()) } },
            )
        }
    }

    /** The server's own per-contract F-3 / paid / debt (`qarz_svod_v1`, the source of the site's debtors page). A subcontract has no debt there. */
    suspend fun qarzlar(): KOut<Map<Long, FQarz>> = tr.call("/api/sb", "POST", soroBody("qarz_svod_v1")).out { o ->
        (o["natija"].obj()?.royxat("qatorlar") ?: return@out null).mapNotNull { x ->
            val f3 = x["f3_sotuv"].dbl(); val tolangan = x["tolangan"].dbl(); val qarz = x["qarz"].dbl()
            val id = x["shartnoma_id"].lng()
            if (id == null || f3 == null || tolangan == null || qarz == null) null else id to FQarz(f3, tolangan, qarz)
        }.toMap()
    }

    suspend fun moslash(): KOut<List<FMoslash>> = tr.call("/api/sb", "POST", soroBody("sverka_moslash_v1")).out { o ->
        // As on the site, a contract with a broken list is skipped, not shown half.
        (o["natija"].obj()?.royxat("shartnomalar") ?: return@out null).mapNotNull { s ->
            FMoslash(
                s["id"].lng() ?: return@mapNotNull null, s["raqam"].str().orEmpty(),
                (s.royxat("f2") ?: return@mapNotNull null).mapNotNull { x ->
                    val u = x["ustama"].obj()
                    val p = u?.get("podval").obj()
                    FMAkt(
                        x["akt_id"].lng() ?: return@mapNotNull null, x["obyekt_id"].lng(), x["oy"].str(), x["raqam"].str(), x["holat"].str().orEmpty(), x["hujjat_jami"].dbl(),
                        u?.let { FUstama(it["ustamali"].dbl(), it["katsiz"].dbl(), p?.get("itogo4").dbl(), p?.get("nds").dbl(), p?.get("vsego").dbl()) },
                    )
                },
                (s.royxat("f3") ?: return@mapNotNull null).mapNotNull { x ->
                    FMSotuv(x["id"].lng() ?: return@mapNotNull null, x["raqam"].str(), x["sotuv_sana"].str().orEmpty(), x["sotuv_summa"].dbl(), x["akt_ids"].arr()?.mapNotNull { it.lng() }.orEmpty())
                },
                (s.royxat("f2_reestr") ?: return@mapNotNull null).mapNotNull { x ->
                    FMReestr(
                        x["id"].lng() ?: return@mapNotNull null, x["akt_id"].lng(), x["raqam"].str(), x["obyekt_ish"].str(), x["davr"].str(), x["oy"].str(), x["qqssiz"].dbl(), x["qqs_bilan"].dbl(),
                        x["holat_matn"].str(), x["forma3_id"].lng(),
                    )
                },
            )
        }
    }
}

object F3Hisob {
    /** The site's `NDS_SUKUT_FOIZ`, used by it only where the F-3 row itself carries no rate. */
    const val NDS_SUKUT_FOIZ = 12.0

    fun tiyin(x: Double?): Long = if (x == null || x.isNaN() || x.isInfinite()) 0L else (yaxlit2(x) * 100).roundToLong()
    private fun tiyinYoki(x: Double?): Long? = if (x == null || x.isNaN() || x.isInfinite()) null else tiyin(x)
    fun pul(t: Long?): String = kbPul(t?.let { it / 100.0 })

    /** `raqamTozala`: the stored number may already start with «№». */
    fun raqam(r: String?): String = r.orEmpty().trim().replace(Regex("^(?:[№#]\\s*)+"), "").replace(Regex("^N[°º]\\s*"), "").trim()

    /** With QQS -> [without, QQS]: ROUND(jami / (1 + foiz/100)), half away from zero, exact in whole numbers. */
    fun qqsAjrat(jami: Long, foiz: Double): Pair<Long, Long> {
        val maxraj = 10_000L + (foiz * 100).roundToLong()
        val a = abs(jami) * 10_000L
        val siz = (a / maxraj + if (a % maxraj * 2 >= maxraj) 1 else 0) * (if (jami < 0) -1 else 1)
        return siz to jami - siz
    }

    private fun kun(s: String?) = s.orEmpty().take(10)
    /** lib/moliya/tolov-ishora.ts: a refund is always subtracted, whatever sign it was stored with. */
    fun tolovTiyin(x: FTolov): Long = tiyin(x.summa).let { if (x.tur == "qaytarim") -abs(it) else it }

    /** F-3 rows that are a sale (a draft made from an F-2 is not money). */
    fun sotuvlar(sh: FShartnoma): List<FSotuv> = sh.f3.filter { it.manba == "sotuv" && it.sana != null && it.summa != null }.sortedWith(compareBy({ kun(it.sana) }, { it.id }))

    /** Contract sum: the newest additional agreement, else the contract itself, else unknown. */
    fun joriySumma(sh: FShartnoma): Double? = sh.ds.sortedWith(compareBy({ kun(it.sana) }, { it.id })).lastOrNull()?.jami ?: sh.jami

    fun svod(sh: FShartnoma): FSvod {
        val sotuv = sotuvlar(sh)
        val f3 = sotuv.sumOf { tiyin(it.summa) }
        val tolov = sh.tolovlar.sumOf { tolovTiyin(it) }
        var nak = 0L
        val oylar = sh.f2.groupBy { it.oy.orEmpty().take(7).ifEmpty { "—" } }.entries.sortedBy { it.key }.map { (oy, xs) ->
            val s = xs.sumOf { tiyin(it.hujjatJami) }
            nak += s
            FOy(oy, xs.size, s, nak)
        }
        return FSvod(tiyinYoki(joriySumma(sh)), sh.f2.sumOf { tiyin(it.hujjatJami) }, f3, tolov, f3 - tolov, oylar, sh.f2.count { it.hujjatJami == null }, sotuv.count { it.holat != "imzolangan" })
    }

    /** Running balance: sales minus payments; on one day sales come first. */
    fun sverka(sh: FShartnoma): FSverka {
        val s = sotuvlar(sh).map { Triple(kun(it.sana), 0, FSverkaQator(kun(it.sana), "sotuv", it.raqam, null, tiyin(it.summa), 0L, 0L, it.id)) }
        val t = sh.tolovlar.map { Triple(kun(it.sana), 1, FSverkaQator(kun(it.sana), it.tur, null, it.izoh, 0L, tolovTiyin(it), 0L, it.id)) }
        var qoldiq = 0L
        val qatorlar = (s + t).sortedWith(compareBy({ it.first }, { it.second }, { it.third.id })).map { (_, _, q) -> qoldiq += q.debet - q.kredit; q.copy(qoldiq = qoldiq) }
        return FSverka(qatorlar, qatorlar.sumOf { it.debet }, qatorlar.sumOf { it.kredit }, qoldiq)
    }

    fun davrOyi(davr: String?, oy: String?): String? {
        if (!oy.isNullOrEmpty()) return oy.take(7)
        val s = davr.orEmpty()
        Regex("\\d{1,2}\\.(\\d{1,2})\\.(\\d{4})").findAll(s).lastOrNull()?.let { return it.groupValues[2] + "-" + it.groupValues[1].padStart(2, '0') }
        Regex("\\b(\\d{1,2})\\.(\\d{4})\\b").findAll(s).lastOrNull()?.let { return it.groupValues[2] + "-" + it.groupValues[1].padStart(2, '0') }
        return Regex("(\\d{4})-(\\d{2})").findAll(s).lastOrNull()?.let { it.groupValues[1] + "-" + it.groupValues[2] }
    }

    /** vsego + rows without a category taxed at the same rate; no footer = unknown. */
    fun qatorQqsBilan(u: FUstama?): Long? {
        val vsego = u?.vsego ?: return null
        val itogo4 = u.itogo4 ?: 0.0
        val katsiz = u.katsiz ?: 0.0
        return tiyin(vsego + katsiz + (if (itogo4 > 0) katsiz * ((u.nds ?: 0.0) / itogo4) else 0.0))
    }

    /** F-2 documents of a contract: acts joined with the official register, then register rows that have no act in the system. */
    fun birliklar(m: FMoslash): List<FBirlik> {
        val reestrAkt = m.reestr.filter { it.aktId != null }.associateBy { it.aktId }
        val aktSotuv = HashMap<Long, Long>()
        m.f3.forEach { f -> f.aktIds.forEach { aktSotuv[it] = f.id } }
        val aktlar = m.f2.map { a ->
            val r = reestrAkt[a.aktId]
            val rs = tiyinYoki(r?.qqssiz)
            val rq = tiyinYoki(r?.qqsBilan)
            FBirlik(
                "akt:${a.aktId}", a.aktId, a.obyektId, davrOyi(r?.davr, a.oy), a.raqam ?: r?.raqam, a.holat, r?.izoh, tiyinYoki(a.hujjatJami), rs ?: tiyinYoki(a.ustama?.ustamali),
                rq ?: if (rs != null) null else qatorQqsBilan(a.ustama), rq != null, aktSotuv[a.aktId],
            )
        }
        val aktBor = m.f2.map { it.aktId }.toSet()
        val reestrdan = m.reestr.filter { it.aktId == null || it.aktId !in aktBor }.map { r ->
            FBirlik("reestr:${r.id}", null, null, davrOyi(r.davr, r.oy), r.raqam, r.holat, r.izoh, null, tiyinYoki(r.qqssiz), tiyinYoki(r.qqsBilan), r.qqsBilan != null, r.forma3Id)
        }
        return (aktlar + reestrdan).sortedWith(compareBy({ it.oy ?: "9999" }, { it.raqam.orEmpty().filter(Char::isDigit).toLongOrNull() ?: Long.MAX_VALUE }, { it.raqam.orEmpty() }))
    }

    /** Sales with no F-2 linked: free confirmed F-2 up to that month; the ones of the same month are the suggestion. */
    fun boglanmaganlar(m: FMoslash): List<FBoglanmagan> {
        val b = birliklar(m)
        return m.f3.filter { f -> f.aktIds.isEmpty() && b.none { it.forma3Id == f.id } }.map { f ->
            val oy = f.sana.take(7)
            val nomzod = b.filter { it.forma3Id == null && it.oy != null && it.oy <= oy && (it.aktId == null || it.holat == "tasdiqlangan") }
            FBoglanmagan(f, nomzod, nomzod.filter { it.oy == oy }.map { it.kalit })
        }
    }

    /** The same F-3 number more than once inside one contract. */
    fun takrorlar(m: FMoslash): List<Pair<String, Int>> = m.f3.map { it.raqam.orEmpty().trim() }.filter { it.isNotEmpty() }.groupingBy { it }.eachCount().filter { it.value > 1 }.toList()
}
