package uz.anncorp.smeta.core.data

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NakopQatorTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun page(s: String) = parseNakopPage(json.parseToJsonElement(s))

    private val first = """{"ok":true,"davr":"2026-10-01","qatorlar_jami":3,"keyingi_offset":2,
      "davrlar":[{"oy":"2026-09-01","joriy":false},{"oy":"2026-10-01","joriy":true},{"oy":"2026-10-01","joriy":true}],
      "jami":{"smeta_summa":1000.5,"oldingi_summa":200,"joriy_tasdiqlangan_summa":50,"jami_tasdiqlangan_summa":250,"qoldiq_summa":750.5,"bajarilish_foiz":25,"smeta_nakrutka":{"itogo4":1300,"vsego":1500}},
      "qatorlar":[
        {"qator_id":1,"tartib":1,"kod":"1.1","nom":"Beton","birlik":"м3","tur":"rs","smeta_hajm":10,"smeta_summa":1000,"oldingi_hajm":2,"oldingi_summa":200,"joriy_hajm":1,"joriy_summa":100,"jami_hajm":3,"jami_summa":300,"qoldiq_hajm":7,"qoldiq_summa":700,"bajarilish_foiz":30},
        {"qator_id":2,"tartib":2,"kod":"1.2","nom":"Арматура","birlik":"т","tur":"mat","smeta_hajm":null,"smeta_summa":null,"oldingi_hajm":0,"joriy_hajm":-1.5,"joriy_summa":-30,"jami_hajm":null,"qoldiq_hajm":-2,"qoldiq_summa":null,"zamena":true,"qoshimcha":false}]}"""

    @Test fun parsesRowsKeepingNullAndMinus() {
        val p = page(first)!!
        assertEquals(2, p.rows.size)
        assertEquals(3, p.total); assertEquals(2, p.nextOffset); assertEquals("2026-10-01", p.period)
        val r = p.rows[1]
        assertNull(r.estQty); assertNull(r.estSum); assertNull(r.totalQty); assertNull(r.leftSum); assertNull(r.prevSum)
        assertEquals(-1.5, r.curQty!!, 0.0); assertEquals(-2.0, r.leftQty!!, 0.0)
        assertTrue(r.replacement); assertEquals("Арматура", r.name)
        assertEquals(0.0, p.rows[1].prevQty!!, 0.0) // a real server 0 stays 0
    }

    @Test fun parsesTotalsAndPeriods() {
        val p = page(first)!!
        val t = p.totals!!
        assertEquals(1000.5, t.estSum!!, 0.0); assertEquals(750.5, t.leftSum!!, 0.0); assertEquals(1300.0, t.estMarkup!!, 0.0)
        assertEquals(listOf(NakopPeriod("2026-09", false), NakopPeriod("2026-10", true)), p.periods)
    }

    @Test fun markupAbsentStaysNull() {
        val p = page("""{"ok":true,"qatorlar":[],"jami":{"smeta_summa":5}}""")!!
        assertNull(p.totals!!.estMarkup); assertNull(p.totals!!.leftSum); assertNull(p.nextOffset)
    }

    @Test fun badShapesAreNull() {
        assertNull(page("""{"ok":false,"code":"X"}""")); assertNull(page("""{"ok":true}""")); assertNull(page("[]"))
    }

    @Test fun pathBuilder() {
        assertEquals("/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=5&limit=2000&faqat_faol=1", nakopPath(5))
        assertEquals("/api/hujjat-nazorat?amal=nakopitelniy&obyekt_id=5&davr=2026-10-01&limit=100&offset=100&faqat_faol=0", nakopPath(5, "2026-10", 100, 100, false))
        assertEquals("2026-10-01", nakopDavr("2026-10-01")); assertNull(nakopDavr("garbage")); assertNull(nakopDavr(null))
    }

    @Test fun computingPageAndStaleLabel() {
        val c = page("""{"ok":true,"hisoblanmoqda":true,"qayta_urinish_soniya":30}""")!!
        assertTrue(c.computing); assertTrue(c.rows.isEmpty())
        val s = page("""{"ok":true,"qatorlar":[],"eskirgan":true,"hisoblangan_vaqt":"2026-12-09T10:15:00+00:00"}""")!!
        assertTrue(s.stale); assertTrue(!s.computing)
        assertTrue(nakopStaleLabel(s.computedAt).startsWith("yangilanmoqda \u00b7 "))
        assertEquals("yangilanmoqda", nakopStaleLabel(null))
        assertTrue(!page("""{"ok":true,"qatorlar":[]}""")!!.stale)
    }

    @Test fun computingStopsLoading() = runTest {
        assertEquals(NakopLoad.Computing, loadAllNakopPages { NakopPage(emptyList(), null, null, null, null, emptyList(), computing = true) })
    }

    private fun pg(rows: Int, next: Int?) = NakopPage(List(rows) { NakopRow(it.toLong(), null, null, "n", null, null, null, false, false, null, null, null, null, null, null, null, null, null, null, null) }, null, next, null, null, emptyList())

    @Test fun pagingReadsUntilNull() = runTest {
        val asked = mutableListOf<Int>()
        val r = loadAllNakopPages { o -> asked += o; when (o) { 0 -> pg(2, 2); 2 -> pg(2, 4); else -> pg(1, null) } }
        assertEquals(listOf(0, 2, 4), asked)
        assertEquals(5, (r as NakopLoad.Ok).rows.size)
    }

    @Test fun pagingNeverReturnsPartial() = runTest {
        val r = loadAllNakopPages { o -> if (o == 0) pg(2, 2) else null }
        assertEquals("PAGE_FAILED", (r as NakopLoad.Failed).code)
    }

    @Test fun pagingStopsOnStuckOrTooMany() = runTest {
        assertEquals("PAGE_STUCK", (loadAllNakopPages { o -> if (o == 0) pg(1, 2) else pg(1, 2) } as NakopLoad.Failed).code)
        assertEquals("PAGE_LIMIT", (loadAllNakopPages(maxPages = 3) { o -> pg(1, o + 1) } as NakopLoad.Failed).code)
    }

    @Test fun searchLatinAndCyrillic() {
        val rows = page(first)!!.rows
        assertEquals(listOf(1L), filterNakopRows(rows, "beton").map { it.id })
        assertEquals(listOf(1L), filterNakopRows(rows, "бетон").map { it.id })
        assertEquals(listOf(2L), filterNakopRows(rows, "armatura").map { it.id })
        assertEquals(listOf(2L), filterNakopRows(rows, "1.2").map { it.id })
        assertEquals(2, filterNakopRows(rows, "  ").size)
    }
}
