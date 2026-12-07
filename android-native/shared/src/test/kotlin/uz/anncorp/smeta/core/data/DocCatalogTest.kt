package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Universal documents screen: any type the server's registry announces shows up, with its name, price and preview, without app changes. */
class DocCatalogTest {
    private val json = Json { ignoreUnknownKeys = true }

    private val list = """{"ok":true,"hujjatlar":[
        {"kalit":"f2:1","tur":"f2","sarlavha":"Ф-2 № 1","holat":"tasdiqlangan","summa":10,"parametrlar":{"akt_id":1},"formatlar":["xlsx","pdf"],"narx_token":12,"korinish":true},
        {"kalit":"aosr:7","tur":"aosr","tur_nom":"АОСР","sarlavha":"АОСР № 7","holat":"qoralama","parametrlar":{"aosr_id":7,"shakl":"to'liq","imzosiz":true},"formatlar":["pdf"],"bepul":true},
        {"kalit":"f2:2","tur":"f2","sarlavha":"Ф-2 № 2","holat":"qoralama","parametrlar":{"akt_id":2},"formatlar":["pdf"]},
        {"kalit":"yangi:1","tur":"yangi_tur","sarlavha":"Kelajak hujjati","holat":"","parametrlar":{},"formatlar":["xlsx"]}]}"""

    private fun items() = parseGenList(json.parseToJsonElement(list))!!

    @Test fun groupsByTypeInServerOrderAndKeepsUnknownTypes() {
        val g = groupGenItems(items())
        assertEquals(listOf("Forma-2 (bajarilgan ishlar akti)", "АОСР", "yangi_tur"), g.map { it.first })
        assertEquals(listOf("f2:1", "f2:2"), g[0].second.map { it.key })
    }

    @Test fun priceFreeAndPreviewAreFeatureDetected() {
        val (f2, aosr, f2b) = items()
        assertEquals(12, f2.priceTokens); assertTrue(f2.previewable); assertFalse(f2.free)
        assertTrue(aosr.free); assertFalse(aosr.previewable)
        assertNull(f2b.priceTokens)
        assertEquals("PDF · 12 token", genButtonLabel(f2, "pdf"))
        assertEquals("PDF · bepul", genButtonLabel(aosr, "pdf"))
        assertEquals("PDF", genButtonLabel(f2b, "pdf")) // price unknown: no "0 token"
    }

    @Test fun nonNumericParametersGoBackUnchanged() {
        val aosr = items()[1]
        val body = genCreateRequestBody(3, 4, aosr, "pdf")
        assertEquals("yarat", body["amal"]!!.jsonPrimitive.content)
        assertEquals("aosr", body["tur"]!!.jsonPrimitive.content)
        assertEquals("to'liq", body["shakl"]!!.jsonPrimitive.content)
        assertEquals("true", body["imzosiz"]!!.jsonPrimitive.content)
        assertEquals("7", body["aosr_id"]!!.jsonPrimitive.content)
        assertEquals("4", body["obyekt_id"]!!.jsonPrimitive.content)
        val prev = genPreviewRequestBody(3, 4, aosr)
        assertEquals("korinish", prev["amal"]!!.jsonPrimitive.content); assertNull(prev["format"])
    }

    @Test fun parametersCannotOverrideTheRequestFrame() {
        val evil = parseGenList(json.parseToJsonElement("""{"ok":true,"hujjatlar":[{"kalit":"x","tur":"f2","parametrlar":{"obyekt_id":999,"amal":"boshqa","akt_id":5},"formatlar":["pdf"]}]}"""))!![0]
        val body = genCreateRequestBody(3, 4, evil, "pdf")
        assertEquals("4", body["obyekt_id"]!!.jsonPrimitive.content); assertEquals("yarat", body["amal"]!!.jsonPrimitive.content)
        assertEquals("5", body["akt_id"]!!.jsonPrimitive.content)
    }

    @Test fun cachedItemsFromBeforeThisChangeStillBuildTheirBody() {
        val old = GenItem("f2:9", "f2", "t", "x", null, mapOf("akt_id" to 9L), listOf("pdf"))
        assertEquals("9", genCreateRequestBody(1, 2, old, "pdf")["akt_id"]!!.jsonPrimitive.content)
        assertEquals("Forma-2 (bajarilgan ishlar akti)", genTypeLabel(old))
    }
}
