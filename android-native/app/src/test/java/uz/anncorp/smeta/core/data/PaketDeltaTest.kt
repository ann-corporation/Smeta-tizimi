package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Delta merge == fresh full packet, damaged deltas are refused, unknown values stay null, and the sync plan decision. */
class PaketDeltaTest {
    private val json = Json { ignoreUnknownKeys = true }
    private val kod = "a".repeat(32)

    private data class T(val id: Long, val ota: Long?, val tartib: Int, val tur: String, val nom: String, val hajm: Double? = null, val fakt: Double? = null)

    private fun num(v: Double?) = v?.toString() ?: "null"

    /** Same columnar shape the server's t2_obyekt_paket_v1 returns (dictionary-coded kind and name). */
    private fun packet(rows: List<T>): String {
        val sorted = rows.sortedWith(compareBy({ it.tartib }, { it.id }))
        val turs = listOf("rz", "bl", "rs", "mat", "ob")
        val noms = sorted.map { it.nom }.distinct().sorted()
        fun col(f: (T) -> String) = sorted.joinToString(",", "[", "]") { f(it) }
        return """{"format":"t2-paket/1","obyekt_id":4,"obyekt_nom":"X","soni":${sorted.size},
          "lugat":{"nom":[${noms.joinToString(",") { "\"$it\"" }}],"kod":[],"birlik":[],"tur":[${turs.joinToString(",") { "\"$it\"" }}],"kat":[]},
          "q":{"id":${col { it.id.toString() }},"ota_id":${col { it.ota?.toString() ?: "null" }},"tartib":${col { it.tartib.toString() }},
               "tur":${col { turs.indexOf(it.tur).toString() }},"nom":${col { noms.indexOf(it.nom).toString() }},"kod":${col { "null" }},"birlik":${col { "null" }},
               "kat":${col { "null" }},"hajm":${col { num(it.hajm) }},"narx":${col { "null" }},"summa":${col { "null" }},"norma":${col { "null" }}},
          "h":{"fakt_hajm":${col { num(it.fakt) }},"fakt_summa":${col { "null" }},"f2_hajm":${col { "null" }},"f2_summa":${col { "null" }},
               "smeta_hajm":{},"almashtirilgan_hajm":{}}}"""
    }

    private fun deltaRow(t: T) = """{"id":${t.id},"ota_id":${t.ota ?: "null"},"tartib":${t.tartib},"tur":"${t.tur}","nom":"${t.nom}","kod":null,"birlik":null,"kat":null,
        "hajm":${num(t.hajm)},"narx":null,"summa":null,"norma":null,"fakt_hajm":${num(t.fakt)},"fakt_summa":null,"f2_hajm":null,"f2_summa":null,"almashtirilgan_hajm":0}"""

    private fun delta(rows: List<T>, gone: List<Long>, children: Map<Long, List<Long>>, all: List<T>, xmin: String = "100"): String =
        """{"format":"t2-delta/1","toliq_kerak":false,"obyekt_id":4,"xmin":"$xmin","kod":"$kod","soni":${all.size},"id_jami":${all.sumOf { it.id }},
        "qatorlar":[${rows.joinToString(",") { deltaRow(it) }}],"ochirilgan":[${gone.joinToString(",")}],
        "bolalar":{${children.entries.joinToString(",") { (k, v) -> "\"$k\":[${v.joinToString(",")}]" }}},"f2":[],"meta_bor":false,"meta":null}"""

    private val base = listOf(
        T(1, null, 1, "rz", "Razdel A"), T(2, 1, 1, "bl", "Ish 2", 10.0, 1.0), T(3, 1, 2, "bl", "Ish 3", 20.0, null),
        T(4, 2, 1, "rs", "Resurs 4", 1.0), T(9, null, 2, "rz", "Razdel B"), T(10, 9, 1, "bl", "Ish 10", 5.0, 0.0),
    )
    private fun fullNodes(rows: List<T>) = parsePaket(json.parseToJsonElement(packet(rows)))!!
    private fun applied(cache: List<T>, d: String) = (parseDelta(json.parseToJsonElement(d), 4) as DeltaReply.Changes).delta.let { applyDelta(fullNodes(cache).nodes, it) }

    private fun assertSameAsFull(after: List<T>, merged: List<uz.anncorp.smeta.core.db.NodeEntity>?) {
        val want = fullNodes(after)
        assertNotNull(merged)
        assertEquals(want.nodes, merged)
        val rows = rowsFromNodes(4, merged!!).sortedBy { it.qatorId }
        assertEquals(want.rows.sortedBy { it.qatorId }, rows)
    }

    @Test fun changedValuesRefreshRowAndSections() {
        val after = base.map { if (it.id == 2L) it.copy(hajm = 12.0, fakt = 3.0) else it }
        val d = delta(listOf(after[1]), emptyList(), mapOf(1L to listOf(2L, 3L)), after)
        assertSameAsFull(after, applied(base, d))
    }

    @Test fun deletedRowAndItsChildrenDisappear() {
        val after = base.filterNot { it.id == 2L || it.id == 4L }
        val d = delta(listOf(after[0]), listOf(2, 4), mapOf(1L to listOf(3L), 0L to listOf(1L, 9L)), after)
        assertSameAsFull(after, applied(base, d))
    }

    @Test fun insertMoveAndReorderFollowServerChildOrder() {
        val after = base.map { if (it.id == 3L) it.copy(ota = 9, tartib = 0) else it } + T(5, 1, 0, "bl", "Yangi", null, null)
        val d = delta(listOf(after[0], after[2], after.last(), after[4]), emptyList(), mapOf(1L to listOf(5L, 2L), 9L to listOf(3L, 10L), 0L to listOf(1L, 9L)), after)
        val merged = applied(base, d)
        assertSameAsFull(after, merged)
        assertEquals(listOf(1L, 5, 2, 4, 9, 3, 10), merged!!.map { it.id })
        assertEquals(listOf(0, 1, 1, 2, 0, 1, 1), merged.map { it.depth })
        assertNull(merged.first { it.id == 5L }.hajm)            // unknown stays null, never 0
        assertTrue(merged.first { it.id == 9L }.hasChildren)
    }

    @Test fun emptyDeltaKeepsTheCache() {
        assertSameAsFull(base, applied(base, delta(emptyList(), emptyList(), emptyMap(), base)))
    }

    @Test fun replayOfAnOlderDeltaIsIdempotent() {
        val after = base.map { if (it.id == 3L) it.copy(hajm = 21.0) else it }
        val d = delta(listOf(after[0], after[2]), emptyList(), mapOf(1L to listOf(2L, 3L), 0L to listOf(1L, 9L)), after)
        val once = applied(base, d)!!
        val twice = applyDelta(once, (parseDelta(json.parseToJsonElement(d), 4) as DeltaReply.Changes).delta)
        assertEquals(once, twice)
    }

    @Test fun inconsistentDeltasAreRefusedSoTheCallerReloadsInFull() {
        val after = base.map { if (it.id == 2L) it.copy(hajm = 12.0) else it }
        val ok = delta(listOf(after[1]), emptyList(), mapOf(1L to listOf(2L, 3L)), after)
        assertNotNull(applied(base, ok))
        // count / id-sum mismatch (a lost change)
        assertNull(applied(base, ok.replace("\"soni\":6", "\"soni\":7")))
        assertNull(applied(base, ok.replace("\"id_jami\":29", "\"id_jami\":30")))
        // child list names an id nobody knows
        assertNull(applied(base, delta(listOf(after[1]), emptyList(), mapOf(1L to listOf(2L, 3L, 77L)), after)))
        // a row left out of every child list (its parent was not refreshed)
        assertNull(applied(base, delta(listOf(after[1]), emptyList(), mapOf(1L to listOf(2L)), after)))
        // a row listed under the wrong parent
        assertNull(applied(base, delta(listOf(after[1]), emptyList(), mapOf(1L to listOf(2L, 3L), 9L to listOf(10L, 2L)), after)))
        // a cycle: 9 under 10 and 10 under 9
        val cyc = base.map { if (it.id == 9L) it.copy(ota = 10) else it }
        assertNull(applied(base, delta(listOf(cyc[4]), emptyList(), mapOf(10L to listOf(9L), 0L to listOf(1L)), cyc)))
    }

    @Test fun corruptedCacheIsRefused() {
        val d = (parseDelta(json.parseToJsonElement(delta(emptyList(), emptyList(), emptyMap(), base)), 4) as DeltaReply.Changes).delta
        val nodes = fullNodes(base).nodes
        assertNull(applyDelta(nodes + nodes.first(), d))                 // duplicated cached id
        assertNull(applyDelta(nodes.drop(1), d))                          // a cached row is missing
    }

    @Test fun parsingIsStrict() {
        fun p(s: String) = parseDelta(json.parseToJsonElement(s), 4)
        val ok = delta(emptyList(), emptyList(), emptyMap(), base)
        assertTrue(p(ok) is DeltaReply.Changes)
        assertNull(parseDelta(json.parseToJsonElement(ok), 5))                                   // another object
        assertNull(p(ok.replace("t2-delta/1", "t2-delta/9")))
        assertNull(p(ok.replace("\"xmin\":\"100\"", "\"xmin\":\"1;drop\"")))                    // horizon must be digits
        assertNull(p(ok.replace("\"kod\":\"$kod\"", "\"kod\":\"zz\"")))
        assertNull(p(ok.replace("\"qatorlar\":[]", "\"qatorlar\":7")))
        assertNull(p(delta(listOf(base[1].copy(tur = "xx")), emptyList(), emptyMap(), base)))    // unknown kind is never guessed
        val full = p("""{"format":"t2-delta/1","toliq_kerak":true,"sabab":"gorizont_eski","obyekt_id":4,"xmin":"555","kod":"$kod"}""")
        assertEquals(DeltaReply.FullNeeded("gorizont_eski", "555", kod), full)
        assertNull(p("""{"format":"t2-paket/1","obyekt_id":4}"""))                              // a whole packet is not a delta
    }

    @Test fun deltaRowKeepsUnknownNull() {
        val r = (parseDelta(json.parseToJsonElement(delta(listOf(base[2].copy(hajm = null, fakt = null)), emptyList(), mapOf(1L to listOf(2L, 3L)), base)), 4) as DeltaReply.Changes).delta.rows.single()
        assertNull(r.hajm); assertNull(r.narx); assertNull(r.summa); assertNull(r.norma)
    }

    @Test fun smetaVolumeOverrideWinsLikeTheFullReader() {
        val d = delta(listOf(base[1]), emptyList(), mapOf(1L to listOf(2L, 3L)), base).replace("\"fakt_summa\":null", "\"smeta_hajm\":100,\"fakt_summa\":null")
        assertEquals(100.0, (parseDelta(json.parseToJsonElement(d), 4) as DeltaReply.Changes).delta.rows.single().hajm!!, 0.0)
    }

    // ---------- plan ----------
    private val now = 10_000_000_000L
    @Test fun planUsesDeltaOnlyWithFreshValidHorizon() {
        fun plan(rows: Boolean = true, nodes: Boolean = true, src: String? = RowSource.PACKET, etag: String? = "W/\"e\"", xmin: String? = "100", k: String? = kod, at: Long? = now - 1000) =
            planSync(rows, nodes, src, etag, xmin, k, at, now)
        assertEquals(SyncPlan.Delta("100", kod, "W/\"e\""), plan())
        assertEquals(SyncPlan.Full(null), plan(rows = false))
        assertEquals(SyncPlan.Full(null), plan(nodes = false))
        assertEquals(SyncPlan.Full(null), plan(src = RowSource.TABLE))
        assertEquals(SyncPlan.Full(null), plan(at = now - DELTA_MAX_AGE_MS - 1))          // old chain -> full, no conditional 304
        assertEquals(SyncPlan.Full(null), plan(at = now + 5))                              // clock went backwards
        assertEquals(SyncPlan.Full(null), plan(at = null))
        assertEquals(SyncPlan.Full(null), plan(xmin = "12x"))
        assertEquals(SyncPlan.Full(null), plan(k = "short"))
        assertEquals(SyncPlan.Full("W/\"e\""), plan(xmin = "", k = ""))                    // server never gave a horizon: old conditional full read
        assertEquals(SyncPlan.Full("W/\"e\""), plan(xmin = null, k = null))
    }
}
