package uz.anncorp.smeta.core.fakt

import java.io.File
import java.math.BigDecimal
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * PERMANENT PARITY: Kotlin exact money core == SQL (numeric). The fixture is the SAME file the site test reads
 * (frontend/src/lib/hisob-yadro/fixtures/paritet-sql.json, generated from the real SQL functions by frontend/scripts/hisob-paritet-fixture.mjs).
 * Numbers are synthetic. The Kotlin port has no transport-exclusion (tkm / narx_ichida / ish) yet: cascade cases with a transport exclusion and
 * row-list cases that use a transport method are skipped here (the site test covers them).
 */
class HisobAniqParityTest {
    private val fix: JsonObject = run {
        val f = File("../../frontend/src/lib/hisob-yadro/fixtures/paritet-sql.json")
        assertTrue("fixture missing: ${f.absolutePath}", f.exists())
        Json.parseToJsonElement(f.readText()).jsonObject
    }
    private fun arr(k: String): JsonArray = fix[k]!!.jsonArray
    private fun strs(a: JsonArray): List<String> = a.map { it.jsonPrimitive.content }
    private val katlar = strs(arr("katlar")).map { katAniqla(it)!! }
    private val koef = strs(arr("koef"))
    private val keys = strs(arr("keys"))
    private val usul = arr("usul").map { if (it.toString() == "null") null else it.jsonPrimitive.content }

    private fun podvalOf(nk: List<String>) = standartPodval(koef.indices.associate { koef[it] to nk[it].toDouble() })
    private fun d(s: String) = s.toDouble()

    @Test fun cascadeEqualsSql() {
        val yomon = ArrayList<String>(); var tekshirildi = 0
        arr("kaskadlar").forEachIndexed { n, c ->
            val o = c.jsonObject
            val tr = strs(o["tr"]!!.jsonArray)
            if (tr.any { d(it) != 0.0 }) return@forEachIndexed
            val cs = strs(o["cs"]!!.jsonArray); val out = strs(o["out"]!!.jsonArray)
            val q = kaskad(katlar.indices.associate { katlar[it] to d(cs[it]) }, podvalOf(strs(o["nk"]!!.jsonArray))).qiymat
            tekshirildi++
            keys.forEachIndexed { j, k -> if (q[k] != d(out[j])) yomon.add("#$n $k: Kotlin ${q[k]} SQL ${out[j]}") }
        }
        assertTrue("too few cases: $tekshirildi", tekshirildi > 200)
        assertEquals(emptyList<String>(), yomon.take(5))
    }

    @Test fun rowListEqualsSqlAndIsOrderIndependent() {
        val yomon = ArrayList<String>(); var tekshirildi = 0; var katta = false
        arr("qatorli").forEachIndexed { n, c ->
            val o = c.jsonObject
            val rows = o["rows"]!!.jsonArray.map { r -> val a = r.jsonArray; Triple(a[0].jsonPrimitive.content.toInt(), a[1].jsonPrimitive.content, a[2].jsonPrimitive.content.toInt()) }
            if (rows.any { usul[it.third] != null }) return@forEachIndexed
            val out = strs(o["out"]!!.jsonArray); val podval = podvalOf(strs(o["nk"]!!.jsonArray))
            var birinchi: String? = null
            val orders = listOf(rows, rows.reversed(), rows.sortedBy { d(it.second) }, rows.shuffled(java.util.Random(7)), rows.shuffled(java.util.Random(11)))
            for (t in orders) {
                val k = bosKesim()
                for ((kat, s, _) in t) kesimgaQosh(k, katlar[kat].kod, d(s))
                val h = hisob(k, podval)
                val q = h.kaskad!!.qiymat
                keys.forEachIndexed { j, key -> if (q[key] != d(out[j])) yomon.add("#$n(${rows.size}) $key: Kotlin ${q[key]} SQL ${out[j]}") }
                val imzo = listOf(h.itogo4, h.qqs, h.qqsBilan, h.ustamasiz).joinToString("|") + h.kategoriyalar.toString()
                if (birinchi == null) birinchi = imzo else if (imzo != birinchi) yomon.add("#$n order dependent")
            }
            tekshirildi++; if (rows.size >= 5000) katta = true
        }
        assertTrue("too few row-list cases: $tekshirildi", tekshirildi >= 3)
        assertTrue("no 5000-row case", katta)
        assertEquals(emptyList<String>(), yomon.take(5))
    }

    @Test fun rowSumEqualsSql() {
        val yomon = arr("qatorSummalar").map { it.jsonArray }.filter { a -> qatorSumma(d(a[0].jsonPrimitive.content), d(a[1].jsonPrimitive.content)) != d(a[2].jsonPrimitive.content) }.take(5).map { it.toString() }
        assertEquals(emptyList<String>(), yomon)
    }

    @Test fun vatEqualsSql() {
        val yomon = arr("qqslar").map { it.jsonArray }.filter { a ->
            val x = d(a[0].jsonPrimitive.content); val f = d(a[1].jsonPrimitive.content)
            qqsAjrat2(x, f) != d(a[2].jsonPrimitive.content) || qqsOshir2(x, f) != d(a[3].jsonPrimitive.content) || foiz2(x, f) != d(a[4].jsonPrimitive.content)
        }.take(5).map { it.toString() }
        assertEquals(emptyList<String>(), yomon)
    }

    @Test fun floatErrorsAreGone() {
        assertEquals(0.3, qosh(0.1, 0.2), 0.0)
        assertEquals(1.01, yaxlit2(1.005), 0.0); assertEquals(-2.68, yaxlit2(-2.675), 0.0)
        // 77.8 - 71.9 = 5.8999999999999915 in float; exact 5.9 x 15 % = 0.885 -> 0.89
        val p = standartPodval(mapOf(PodvalTexts.Koef.TRANSPORT_KABEL to 15.0))
        val b = BigDecimal("77.8").subtract(BigDecimal("71.9"))
        assertEquals("5.9", b.toPlainString())
        assertEquals(0.89, foiz2(ayir(77.8, 71.9), 15.0), 0.0)
        assertTrue(p.qatorlar.isNotEmpty())
    }
}
