package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.db.NodeEntity
import uz.anncorp.smeta.core.db.QatorEntity

/*
 * Delta sync of the object packet (ADR OBYEKT_PAKET_OFFLINE_DESKTOP_V1 section 1.3, ROADMAP #9).
 *   GET /api/obyekt-paket?obyekt_id=N&dan_xmin=<horizon>&kod=<code seal>  ->  { format:'t2-delta/1', ... }  (t2_obyekt_paket_delta_v1)
 * The horizon is the server's snapshot xmin (xid8, kept as an opaque decimal string), the code seal changes whenever the
 * packet formulas change. Pure functions only: the repository does the I/O and runs the result in one Room transaction.
 * Any inconsistency (counts, parents, cycles, shape) returns null from [applyDelta] and the caller reloads the full packet.
 */

const val DELTA_FORMAT = "t2-delta/1"
/** A cached packet older than this is reloaded in full even if deltas keep working: a safety net against a missed server dependency. */
const val DELTA_MAX_AGE_MS = 24L * 60 * 60 * 1000
/** Placeholders for the probe that only asks the server for a fresh horizon (the server answers "full needed" in a few milliseconds). */
const val DELTA_PROBE_XMIN = "0"
const val DELTA_PROBE_KOD = "00000000000000000000000000000000"
private val XMIN = Regex("^[0-9]{1,19}$")
private val KOD = Regex("^[0-9a-f]{32}$")
private val TURLAR = setOf("rz", "bl", "rs", "mat", "ob")

/** One changed active row. Same value meaning as the full packet; the fact/F-2 counters keep the packet reader's 0 default. */
data class DeltaRow(
    val id: Long, val parentId: Long?, val tur: String, val kat: String?, val kod: String?, val nom: String, val birlik: String?,
    val hajm: Double?, val narx: Double?, val summa: Double?, val norma: Double?,
    val faktHajm: Double, val faktSumma: Double, val f2Hajm: Double, val f2Summa: Double, val almashtirilgan: Double,
)

data class PaketDelta(
    val obyektId: Long, val xmin: String, val kod: String, val soni: Int, val idJami: Long,
    val rows: List<DeltaRow>, val gone: Set<Long>,
    /** parent id (0 = root) -> ordered children, authoritative for every parent present. */
    val children: Map<Long, List<Long>>,
)

sealed interface DeltaReply {
    /** The server cannot answer incrementally; [xmin]/[kod] is still a valid fresh horizon taken in that snapshot. */
    data class FullNeeded(val reason: String, val xmin: String?, val kod: String?) : DeltaReply
    data class Changes(val delta: PaketDelta) : DeltaReply
}

/** Null = malformed (callers reload in full). Never returns half a delta. */
fun parseDelta(body: JsonElement?, obyektId: Long): DeltaReply? {
    val o = body.obj() ?: return null
    if (o["format"].str() != DELTA_FORMAT) return null
    if (o["obyekt_id"].num()?.toLong() != obyektId) return null
    val xmin = o["xmin"].str()?.takeIf { XMIN.matches(it) }
    val kod = o["kod"].str()?.takeIf { KOD.matches(it) }
    if (o["toliq_kerak"].str() == "true") return DeltaReply.FullNeeded(o["sabab"].str().orEmpty(), xmin, kod)
    if (o["toliq_kerak"].str() != "false" || xmin == null || kod == null) return null
    val soni = o["soni"].num()?.toInt() ?: return null
    val idJami = o["id_jami"].num()?.toLong() ?: return null
    val rows = o["qatorlar"].arr()?.map { parseRow(it.obj() ?: return null) ?: return null } ?: return null
    val gone = o["ochirilgan"].arr()?.map { it.num()?.toLong() ?: return null }?.toSet() ?: return null
    val ch = HashMap<Long, List<Long>>()
    for ((k, v) in o["bolalar"].obj() ?: return null) ch[k.toLongOrNull() ?: return null] = v.arr()?.map { it.num()?.toLong() ?: return null } ?: return null
    if (rows.map { it.id }.toSet().size != rows.size) return null
    return DeltaReply.Changes(PaketDelta(obyektId, xmin, kod, soni, idJami, rows, gone, ch))
}

private fun parseRow(r: JsonObject): DeltaRow? {
    val id = r["id"].num()?.toLong() ?: return null
    val tur = r["tur"].str()?.takeIf { it in TURLAR } ?: return null
    return DeltaRow(
        id = id, parentId = r["ota_id"].num()?.toLong()?.takeIf { it != 0L && it != id }, tur = tur, kat = r["kat"].str(), kod = r["kod"].str(),
        nom = r["nom"].str().orEmpty(), birlik = r["birlik"].str(),
        // the same rule as the full reader: the effective estimate volume (replacement plan) wins over the stored one, unknown stays null
        hajm = r["smeta_hajm"].num() ?: r["hajm"].num(), narx = r["narx"].num(), summa = r["summa"].num(), norma = r["norma"].num(),
        faktHajm = r["fakt_hajm"].num() ?: 0.0, faktSumma = r["fakt_summa"].num() ?: 0.0,
        f2Hajm = r["f2_hajm"].num() ?: 0.0, f2Summa = r["f2_summa"].num() ?: 0.0, almashtirilgan = r["almashtirilgan_hajm"].num() ?: 0.0,
    )
}

/**
 * Applies [d] to the cached tree. Returns the new tree in depth-first order (ord/depth/hasChildren recomputed) or null when the
 * result is not provably the server's tree (unknown ids, wrong parent lists, count / id-sum mismatch, cycle).
 */
fun applyDelta(cache: List<NodeEntity>, d: PaketDelta): List<NodeEntity>? {
    val byId = HashMap<Long, NodeEntity>(cache.size * 2)
    for (n in cache) if (byId.put(n.id, n) != null) return null
    // children lists in the cached depth-first order (relative sibling order is preserved by it)
    val ch = HashMap<Long, MutableList<Long>>()
    for (n in cache.sortedBy { it.ord }) ch.getOrPut(n.parentId ?: 0L) { ArrayList() } += n.id
    for (g in d.gone) { byId.remove(g)?.let { ch[it.parentId ?: 0L]?.remove(g) } }
    for (r in d.rows) {
        byId[r.id]?.let { ch[it.parentId ?: 0L]?.remove(r.id) }
        byId[r.id] = NodeEntity(
            d.obyektId, r.id, r.parentId, 0, 0, r.tur, r.kat, r.kod, r.nom, r.birlik, r.hajm, r.narx, r.summa, r.norma,
            r.faktHajm, r.faktSumma, r.f2Hajm, r.f2Summa, r.almashtirilgan, false,
        )
    }
    for ((p, l) in d.children) ch[p] = ArrayList(l)
    // validation: every id listed exactly once, under its own parent, parents exist
    var listed = 0
    for ((p, l) in ch) {
        if (l.isEmpty()) continue
        if (p != 0L && !byId.containsKey(p)) return null
        for (id in l) { val n = byId[id] ?: return null; if ((n.parentId ?: 0L) != p) return null }
        listed += l.size
    }
    if (listed != byId.size || byId.size != d.soni || byId.keys.sum() != d.idJami) return null
    // depth-first renumbering
    val out = ArrayList<NodeEntity>(byId.size)
    val seen = HashSet<Long>(byId.size * 2)
    val stack = ArrayDeque<Pair<Long, Int>>()
    ch[0L]?.asReversed()?.forEach { stack.addLast(it to 0) }
    while (stack.isNotEmpty()) {
        val (id, depth) = stack.removeLast()
        if (!seen.add(id)) return null
        val kids = ch[id].orEmpty()
        out += byId.getValue(id).copy(ord = out.size, depth = depth, hasChildren = kids.isNotEmpty())
        kids.asReversed().forEach { stack.addLast(it to depth + 1) }
    }
    return if (out.size == byId.size) out else null
}

/**
 * The fact-entry rows (kind bl) of a tree, with the section name of the nearest `rz` ancestor (else the top-most named ancestor) -
 * the same result the full packet reader produces for the same tree.
 */
fun rowsFromNodes(obyektId: Long, nodes: List<NodeEntity>): List<QatorEntity> {
    val byId = nodes.associateBy { it.id }
    fun section(start: NodeEntity): String? {
        var cur = start; var top: String? = null
        for (hop in 0 until 12) {
            val parent = byId[cur.parentId ?: return top] ?: return top
            val name = parent.nom.trim().takeIf { it.isNotEmpty() }
            if (parent.tur == "rz" && name != null) return name
            if (name != null) top = name
            cur = parent
        }
        return top
    }
    return nodes.filter { it.tur == "bl" }.map { n ->
        QatorEntity(
            obyektId = obyektId, qatorId = n.id, kod = n.kod, nom = n.nom, birlik = n.birlik, smetaHajm = n.hajm, narx = n.narx,
            smetaSumma = n.summa, faktHajm = n.faktHajm, faktSumma = n.faktSumma, f2Hajm = n.f2Hajm, f2Summa = n.f2Summa,
            almashtirilgan = n.almashtirilgan, bolim = section(n),
        )
    }
}

/** What to ask the server for. Kept pure so the decision is unit-tested. */
sealed interface SyncPlan {
    /** Conditional delta request with the stored horizon. */
    data class Delta(val xmin: String, val kod: String, val etag: String?) : SyncPlan
    /**
     * Full download. [etag] is sent only when the server never gave this object a horizon (delta switched off there): then the
     * old conditional full read keeps answering 304. A stale or damaged horizon always means an unconditional download.
     */
    data class Full(val etag: String?) : SyncPlan
}

fun planSync(haveRows: Boolean, haveNodes: Boolean, source: String?, etag: String?, xmin: String?, kod: String?, fullAt: Long?, now: Long): SyncPlan {
    if (!haveRows || !haveNodes || source != RowSource.PACKET) return SyncPlan.Full(null)
    val hasHorizon = !xmin.isNullOrBlank() || !kod.isNullOrBlank()
    if (!hasHorizon) return SyncPlan.Full(etag)
    val fresh = fullAt != null && now - fullAt in 0..DELTA_MAX_AGE_MS
    return if (fresh && xmin != null && XMIN.matches(xmin) && kod != null && KOD.matches(kod)) SyncPlan.Delta(xmin, kod, etag) else SyncPlan.Full(null)
}
