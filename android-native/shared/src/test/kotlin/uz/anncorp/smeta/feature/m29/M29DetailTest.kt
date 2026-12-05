package uz.anncorp.smeta.feature.m29

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class M29DetailTest {
    private fun rows(s: String): List<JsonObject> = Json.parseToJsonElement(s).jsonArray.map { it.jsonObject }

    @Test fun bodyFiltersByCompanyAndDocument() {
        val b = m29LinesBody(7, 42)
        assertEquals("t2_sklad_harakat", b["jadval"]!!.jsonPrimitive.content)
        assertEquals("kompaniya_id=eq.7&m29_hujjat_id=eq.42", b["filtr"]!!.jsonPrimitive.content)
    }

    @Test fun parsesOnlyIssuesAndKeepsUnknownQuantityNull() {
        val l = parseM29DocLines(rows("""[
            {"id":1,"nomi":" Sement ","birligi":"t","obyomi":2.5,"operatsiya":"rasxod","holat":"faol"},
            {"id":2,"nomi":"Qum","birligi":"","obyomi":null,"operatsiya":"rasxod","holat":"bekor"},
            {"id":3,"nomi":"Kirim","birligi":"t","obyomi":9,"operatsiya":"prixod"},
            {"id":4,"nomi":"  ","birligi":"t","obyomi":1,"operatsiya":"rasxod"},
            {"nomi":"IdYoq","obyomi":1,"operatsiya":"rasxod"}
        ]"""))
        assertEquals(listOf("Sement", "Qum"), l.map { it.nomi })
        assertEquals(2.5, l[0].fakt!!, 0.0)
        assertNull(l[1].fakt)
        assertNull(l[1].birligi)
        assertEquals(true, l[1].cancelled)
    }

    @Test fun overspendIsUnknownWhenEitherSideIsUnknown() {
        assertNull(overspend(null, 5.0))
        assertNull(overspend(5.0, null))
        assertNull(overspend(null, null))
        assertEquals(3.0, overspend(2.0, 5.0)!!, 0.0)
        assertEquals(-2.0, overspend(5.0, 3.0)!!, 0.0)
        assertEquals(0.0, overspend(0.0, 0.0)!!, 0.0)
        assertNull(M29DocLine(1, "x", null, 5.0).farq)
    }

    @Test fun unknownIsDashNeverZero() {
        assertEquals("—", m29Qty(null, "t"))
        assertEquals("—", m29Diff(null, "t"))
        assertEquals("0 t", m29Qty(0.0, "t"))
        assertEquals("12,5", m29Qty(12.5, null))
        assertEquals("+3 t", m29Diff(3.0, "t"))
        assertEquals("-2,5 t", m29Diff(-2.5, "t"))
    }

    @Test fun verdicts() {
        assertEquals(M29Verdict.UNKNOWN, verdictOf(null))
        assertEquals(M29Verdict.OVER, verdictOf(0.5))
        assertEquals(M29Verdict.SAVING, verdictOf(-0.5))
        assertEquals(M29Verdict.EQUAL, verdictOf(0.0))
    }
}
