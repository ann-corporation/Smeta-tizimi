package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * «Shartnoma svodi» - the read side of the site's Shartnomalar va tomonlar page (frontend/src/admin/sahifalar/ShartnomaLiniya.tsx; `shartnoma-liniya` page).
 * Reads (all /api/sb, same as the site):
 *   `shartnoma_liniya_v1`  -> loyihalar, shartnomalar (raqam, nom, turi, asosiy, summa, tomonlar, obyektlar), obyektlar (api/t2-shartnoma-liniya.ts)
 *   `shartnoma_svod_v1`    -> per contract: DS (qo'shimcha kelishuv), F-2, F-3 sotuv and payment rows (api/t2-nakopitelniy.ts `shartnomaSvodOl`)
 *   `qarz_svod_v1`         -> the server's per-contract contract / F-3 / paid / debt figures (Qarzdor.kt [parseDebts])
 * Money rule: every figure is the server's. Nothing is added up on the device: a contract shows its own server row values; the only thing picked here is WHICH
 * server value is the current contract sum (the site's `joriyShartnomaSummasi`: the latest active DS, else the contract itself, else unknown = null, never 0).
 * Writing contracts stays on the site (a long form with parties / objects); this screen is read-only.
 */

/** [extra] = the server row of the party as is (id, kontragent_id, tomon_kompaniya_id, rekvizit...): sent back unchanged when the contract is edited (not part of equality). */
data class LiniyaTomon(val rol: String, val nom: String, val inn: String?) { var extra: JsonObject? = null }

data class LiniyaShartnoma(
    val id: Long, val loyihaId: Long?, val raqam: String, val nom: String?, val turi: String?, val asosiy: Boolean, val holat: String?,
    val summaBezNds: Double?, val nds: Double?, val jamiNdsBilan: Double?, val tomonlar: List<LiniyaTomon>, val obyektlar: List<Long>,
    val versiya: Long? = null, val izoh: String? = null,
)

data class LiniyaObyekt(val id: Long, val nom: String, val loyihaId: Long?, val asosiyShartnomaId: Long?)
data class LiniyaLoyiha(val id: Long, val nom: String)
data class Liniya(val loyihalar: List<LiniyaLoyiha>, val shartnomalar: List<LiniyaShartnoma>, val obyektlar: List<LiniyaObyekt>)

fun liniyaRequest(companyId: Long): JsonObject = buildJsonObject { put("soro", "shartnoma_liniya_v1"); put("kompaniya_id", companyId) }
fun svodRequest(companyId: Long): JsonObject = buildJsonObject { put("soro", "shartnoma_svod_v1"); put("kompaniya_id", companyId) }

private fun JsonElement?.sBool(): Boolean? = (this as? JsonPrimitive)?.booleanOrNull

private fun natijaOf(body: JsonElement?): JsonObject? {
    val root = body.obj() ?: return null
    if (root["ok"].sBool() != true) return null
    val n = root["natija"].obj() ?: return null
    return if (n["ok"].sBool() == false) null else n
}

fun parseLiniya(body: JsonElement?): Liniya? {
    val n = natijaOf(body) ?: return null
    val loyihalar = n["loyihalar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { LiniyaLoyiha(it["id"].num()?.toLong() ?: return@mapNotNull null, it["nom"].str().orEmpty()) } }
    val shartnomalar = (n["shartnomalar"].arr() ?: return null).mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        LiniyaShartnoma(
            o["id"].num()?.toLong() ?: return@mapNotNull null, o["loyiha_id"].num()?.toLong(), o["raqam"].str().orEmpty(), o["nom"].str(), o["turi"].str(),
            o["asosiy"].sBool() ?: false, o["holat"].str(), o["summa_bez_nds"].num(), o["nds"].num(), o["jami_nds_bilan"].num(),
            o["tomonlar"].arr().orEmpty().mapNotNull { t -> t.obj()?.let { x -> LiniyaTomon(x["rol"].str().orEmpty(), x["nom"].str().orEmpty(), x["inn"].str()).also { it.extra = x } } },
            o["obyektlar"].arr().orEmpty().mapNotNull { it.num()?.toLong() },
            o["versiya"].num()?.toLong(), o["izoh"].str(),
        )
    }
    val obyektlar = n["obyektlar"].arr().orEmpty().mapNotNull { e ->
        e.obj()?.let { LiniyaObyekt(it["id"].num()?.toLong() ?: return@mapNotNull null, it["nom"].str().orEmpty(), it["loyiha_id"].num()?.toLong(), it["asosiy_shartnoma_id"].num()?.toLong()) }
    }
    return Liniya(loyihalar, shartnomalar, obyektlar)
}

/** Loyiha -> contracts (site `liniyaDaraxt`): main contracts first, then the additional ones; contracts without a known project go to the last node (id null). */
data class LoyihaTuguni(val id: Long?, val nom: String, val asosiy: List<LiniyaShartnoma>, val qoshimcha: List<LiniyaShartnoma>, val obyektSoni: Int) {
    val shartnomalar: List<LiniyaShartnoma> get() = asosiy + qoshimcha
}

fun liniyaDaraxt(l: Liniya): List<LoyihaTuguni> {
    val ids = l.loyihalar.map { it.id }.toSet()
    fun key(s: LiniyaShartnoma): Long? = s.loyihaId?.takeIf { it in ids }
    val nodes = l.loyihalar.map { p ->
        val own = l.shartnomalar.filter { key(it) == p.id }
        LoyihaTuguni(p.id, p.nom, own.filter { it.asosiy }, own.filter { !it.asosiy }, l.obyektlar.count { it.loyihaId == p.id })
    }
    val loose = l.shartnomalar.filter { key(it) == null }
    return if (loose.isEmpty()) nodes else nodes + LoyihaTuguni(null, "Loyihasiz shartnomalar", loose.filter { it.asosiy }, loose.filter { !it.asosiy }, 0)
}

/** Main-contract-less objects (the site's amber block): the owner attaches them on the site. */
fun shartnomasizObyektlar(l: Liniya): List<LiniyaObyekt> = l.obyektlar.filter { it.asosiyShartnomaId == null }

// ---------- shartnoma_svod_v1 rows ----------

data class SvodDs(val id: Long, val raqam: String?, val sana: String?, val jamiNdsBilan: Double?, val izoh: String?)
data class SvodF2(val aktId: Long, val obyektId: Long?, val oy: String?, val raqam: String?, val hujjatJami: Double?)
data class SvodF3(val id: Long, val manba: String?, val raqam: String?, val sotuvSana: String?, val sotuvSumma: Double?, val holat: String?)
data class SvodTolov(val id: Long, val sana: String?, val summa: Double?, val tur: String?, val izoh: String?)
data class SvodShartnoma(val id: Long, val raqam: String, val jamiNdsBilan: Double?, val ds: List<SvodDs>, val f2: List<SvodF2>, val f3: List<SvodF3>, val tolovlar: List<SvodTolov>,
    /** Payments are closed to this person (no `financial.read`): the list is empty, which does NOT mean «not paid». */
    val tolovYopiq: Boolean = false)

fun parseSvod(body: JsonElement?): Map<Long, SvodShartnoma>? {
    val n = natijaOf(body) ?: return null
    val list = n["shartnomalar"].arr() ?: return null
    return list.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        val id = o["id"].num()?.toLong() ?: return@mapNotNull null
        SvodShartnoma(
            id, o["raqam"].str().orEmpty(), o["jami_nds_bilan"].num(),
            o["ds"].arr().orEmpty().mapNotNull { x -> x.obj()?.let { SvodDs(it["id"].num()?.toLong() ?: return@mapNotNull null, it["raqam"].str(), it["sana"].str(), it["jami_nds_bilan"].num(), it["izoh"].str()) } },
            o["f2"].arr().orEmpty().mapNotNull { x -> x.obj()?.let { SvodF2(it["akt_id"].num()?.toLong() ?: return@mapNotNull null, it["obyekt_id"].num()?.toLong(), it["oy"].str(), it["raqam"].str(), it["hujjat_jami"].num()) } },
            o["f3"].arr().orEmpty().mapNotNull { x -> x.obj()?.let { SvodF3(it["id"].num()?.toLong() ?: return@mapNotNull null, it["manba"].str(), it["raqam"].str(), it["sotuv_sana"].str(), it["sotuv_summa"].num(), it["holat"].str()) } },
            o["tolovlar"].arr().orEmpty().mapNotNull { x -> x.obj()?.let { SvodTolov(it["id"].num()?.toLong() ?: return@mapNotNull null, it["sana"].str(), it["summa"].num(), it["tur"].str(), it["izoh"].str()) } },
            o["tolov_yopiq"].toString() == "true",
        )
    }.associateBy { it.id }
}

/** Where the current contract sum comes from: the latest DS, the contract itself, or nowhere (unknown). */
enum class SummaManba { DS, SHARTNOMA, NOMALUM }

/** [summa] null = unknown (shown as a dash, never 0). */
data class JoriySumma(val summa: Double?, val manba: SummaManba, val dsRaqam: String?)

private fun dateKey(s: String?) = s.orEmpty().take(10)

/**
 * The site's `joriyShartnomaSummasi`: the latest (date, id) DS wins, otherwise the contract's own sum, otherwise unknown. This only SELECTS a server
 * value; nothing is calculated. [sh] is the svod row of the contract (null when the svod could not be read: the contract's own sum from the list is used).
 */
fun joriySumma(own: Double?, sh: SvodShartnoma?): JoriySumma {
    val last = sh?.ds.orEmpty().sortedWith(compareBy<SvodDs>({ dateKey(it.sana) }, { it.id })).lastOrNull()
    if (last != null) return JoriySumma(last.jamiNdsBilan, SummaManba.DS, last.raqam)
    val base = sh?.jamiNdsBilan ?: own
    return if (base != null) JoriySumma(base, SummaManba.SHARTNOMA, null) else JoriySumma(null, SummaManba.NOMALUM, null)
}

/** F-3 rows that count as a sale (the site: manba = sotuv with a date and a sum), oldest first. */
fun sotuvF3lar(sh: SvodShartnoma): List<SvodF3> =
    sh.f3.filter { it.manba == "sotuv" && it.sotuvSana != null && it.sotuvSumma != null }.sortedWith(compareBy<SvodF3>({ dateKey(it.sotuvSana) }, { it.id }))

/** One contract line of the screen: the list row + the server's contract / F-3 / paid / debt (when `qarz_svod_v1` has the contract) + the picked current sum. */
data class SvodQator(val shartnoma: LiniyaShartnoma, val joriy: JoriySumma, val qarz: DebtLine?, val svod: SvodShartnoma?)

fun svodQatorlar(l: Liniya, svod: Map<Long, SvodShartnoma>?, qarzlar: List<DebtLine>?): Map<Long, SvodQator> {
    val byContract = qarzlar.orEmpty().associateBy { it.contractId }
    return l.shartnomalar.associate { s -> s.id to SvodQator(s, joriySumma(s.jamiNdsBilan, svod?.get(s.id)), byContract[s.id], svod?.get(s.id)) }
}

/** Search: number, name, type, party names, object names (case / apostrophe insensitive). Order is kept. */
fun filterSvod(daraxt: List<LoyihaTuguni>, l: Liniya, query: String): List<LoyihaTuguni> {
    val q = normalizeSearch(query.trim())
    if (q.isEmpty()) return daraxt
    val objName = l.obyektlar.associate { it.id to it.nom }
    fun hit(s: LiniyaShartnoma) = normalizeSearch(listOfNotNull(s.raqam, s.nom, s.turi).joinToString(" ") + " " + s.tomonlar.joinToString(" ") { it.nom } + " " + s.obyektlar.joinToString(" ") { objName[it].orEmpty() }).contains(q)
    return daraxt.mapNotNull { t ->
        val a = t.asosiy.filter(::hit); val b = t.qoshimcha.filter(::hit)
        if (a.isEmpty() && b.isEmpty() && !normalizeSearch(t.nom).contains(q)) null
        else if (a.isEmpty() && b.isEmpty()) t else t.copy(asosiy = a, qoshimcha = b)
    }
}

class SvodRepository(private val api: BffApi) {
    sealed interface Yuk {
        data class Ok(val liniya: Liniya, val svod: Map<Long, SvodShartnoma>?, val qarzlar: List<DebtLine>?) : Yuk
        data object Offline : Yuk
        data object Taqiq : Yuk
        data object Xato : Yuk
    }

    /** The list is mandatory; the svod and the debt figures are optional extras (like the site: a failed svod only hides the chain, the list stays). */
    suspend fun yukla(companyId: Long): Yuk {
        val r = api.bff("/api/sb", "POST", liniyaRequest(companyId))
        if (r.networkError) return Yuk.Offline
        if (r.status == 403) return Yuk.Taqiq
        if (!r.ok) return Yuk.Xato
        val l = parseLiniya(r.body) ?: return Yuk.Xato
        val s = api.bff("/api/sb", "POST", svodRequest(companyId)).takeIf { it.ok }?.let { parseSvod(it.body) }
        val q = api.bff("/api/sb", "POST", debtRequest(companyId)).takeIf { it.ok }?.let { parseDebts(it.body) }
        return Yuk.Ok(l, s, q)
    }
}
