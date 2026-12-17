package uz.anncorp.smeta.feature

import java.math.BigDecimal
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.FeedCatalog
import uz.anncorp.smeta.core.data.buildResourceStatement
import uz.anncorp.smeta.core.data.feedRequest
import uz.anncorp.smeta.core.data.openResources
import uz.anncorp.smeta.feature.naryad.NaryadGroup
import uz.anncorp.smeta.feature.naryad.NaryadLine
import uz.anncorp.smeta.feature.naryad.canReportNaryad
import uz.anncorp.smeta.feature.naryad.naryadListBody
import uz.anncorp.smeta.feature.naryad.naryadSteps
import uz.anncorp.smeta.feature.naryad.othersUnreported
import uz.anncorp.smeta.feature.naryad.parseNaryadDetail
import uz.anncorp.smeta.feature.naryad.parseNaryadList
import uz.anncorp.smeta.feature.naryad.reportPayload
import uz.anncorp.smeta.feature.naryad.validateReport
import uz.anncorp.smeta.feature.zayavka.StatusGroup
import uz.anncorp.smeta.feature.zayavka.StepState
import uz.anncorp.smeta.feature.zayavka.canRequestMaterial
import uz.anncorp.smeta.feature.zayavka.filterRequests
import uz.anncorp.smeta.feature.zayavka.parseRequests
import uz.anncorp.smeta.feature.zayavka.requestPayload
import uz.anncorp.smeta.feature.zayavka.requestsReadBody
import uz.anncorp.smeta.feature.zayavka.timeline
import uz.anncorp.smeta.feature.zayavka.validateRequest

/** Ish asboblari (Ta'minot, Naryad, Zamena, AOSR): Windows va Android bir xil umumiy mantiqdan foydalanadi — so'rov tanalari va holat o'tishlari. */
class IshAsboblariTest {
    @Test fun zayavka_royxat_sorovi_va_yozuv_tanasi() {
        val rb = requestsReadBody(7)
        assertEquals("t2_zayavka_royxat", rb["jadval"]!!.jsonPrimitive.content)
        assertEquals("kompaniya_id=eq.7", rb["filtr"]!!.jsonPrimitive.content)
        val p = requestPayload(7, 3, " Sement ", BigDecimal("12.50"), "t", "2027-01-05", "yuqori", null, "op-1")
        assertEquals("erp_amal", p["amal"]!!.jsonPrimitive.content)
        assertEquals("zayavka_yarat", p["operatsiya"]!!.jsonPrimitive.content)
        val pl = p["payload"]!!.jsonObject
        assertEquals("Sement", pl["item_text"]!!.jsonPrimitive.content)
        assertEquals("op-1", pl["operation_id"]!!.jsonPrimitive.content)
        assertEquals(12.5, pl["requested_qty"]!!.jsonPrimitive.content.toDouble(), 0.0)
    }

    @Test fun zayavka_tekshiruv_va_rol() {
        assertNull(validateRequest(1, "Sement", "5", ""))
        assertEquals("obyekt", validateRequest(null, "Sement", "5", ""))
        assertEquals("nom", validateRequest(1, "S", "5", ""))
        assertEquals("sana", validateRequest(1, "Sement", "5", "05.01.2027"))
        assertTrue(canRequestMaterial("prorab"))
        assertTrue(!canRequestMaterial("usta"))
    }

    @Test fun zayavka_holat_guruhi_va_jadval() {
        val rows = parseRequests(listOf(
            buildJsonObject { put("id", 1); put("obyekt_id", 3); put("item_text", "Sement"); put("status", "submitted") },
            buildJsonObject { put("id", 2); put("obyekt_id", 3); put("item_text", "Armatura"); put("status", "delivered") },
            buildJsonObject { put("id", 3); put("obyekt_id", 4); put("item_text", "Qum"); put("status", "kutilmoqda") },
        ))
        assertEquals(listOf(1L, 3L), filterRequests(rows, StatusGroup.OPEN, null, "").map { it.id })
        assertEquals(listOf(3L), filterRequests(rows, StatusGroup.OPEN, 4, "").map { it.id })
        val t = timeline("approved")
        assertEquals(StepState.CURRENT, t.first { it.code == "approved" }.state)
        assertEquals(StepState.DONE, t.first { it.code == "submitted" }.state)
        assertEquals(StepState.TODO, t.first { it.code == "ordered" }.state)
    }

    @Test fun naryad_sorovi_va_royxat_parsi() {
        val b = naryadListBody(7, 50)
        assertEquals("naryad_ol_v1", b["soro"]!!.jsonPrimitive.content)
        assertEquals("royxat", b["bolim"]!!.jsonPrimitive.content)
        val body = buildJsonObject {
            put("ok", true)
            put("natija", buildJsonObject { put("ok", true); put("naryadlar", buildJsonArray { add(buildJsonObject { put("id", 5); put("obyekt_id", 2); put("raqam", "N-5"); put("holat", "bajarildi") }) }) })
        }
        val l = parseNaryadList(body)!!
        assertEquals(1, l.size)
        assertEquals(NaryadGroup.OPEN, uz.anncorp.smeta.feature.naryad.naryadGroup(l[0].holat))
        assertNull(l[0].rejaSumma)   // noma'lum = null, 0 emas
        assertNull(parseNaryadList(buildJsonObject { put("ok", false) }))
    }

    @Test fun naryad_bajardim_tanasi_ishchi_birligida_va_oxirgi_qator() {
        val line = NaryadLine(11, 100, "Suvoq", "m2", 2.0, 10.0, null, null, 5.0)
        val p = reportPayload(7, 5, 3, line, BigDecimal("4"), " izoh ", false, "op-9")
        assertEquals("naryad_usta_bajarildi_v1", p["amal"]!!.jsonPrimitive.content)
        assertEquals("3", p["kutilgan_versiya"]!!.jsonPrimitive.content)
        assertEquals("op-9", p["operation_id"]!!.jsonPrimitive.content)
        assertEquals(8.0, p["qatorlar"]!!.jsonArray[0].jsonObject["bajarilgan_hajm"]!!.jsonPrimitive.content.toDouble(), 1e-9)   // 4 x koef 2
        assertEquals("izoh", p["izoh"]!!.jsonPrimitive.content)
        assertEquals("hajm", validateReport(BigDecimal.ZERO))
        assertNull(validateReport(BigDecimal.ONE))
        assertEquals(1, othersUnreported(listOf(line, line.copy(id = 12)), 11))
        assertTrue(canReportNaryad("brigadir") && !canReportNaryad("omborchi"))
        assertEquals(listOf("berildi" to 1, "bajarildi" to 0, "qabul" to -1, "hisoblandi" to -1), naryadSteps("bajarildi"))
    }

    @Test fun resurs_vedomost_toplami_va_qolgan_filtri() {
        fun r(tur: String, nom: String, smeta: Double, f2: Double, qoldiq: Double) = buildJsonObject {
            put("tur", tur); put("kat", "MAT"); put("nom", nom); put("birlik", "kg"); put("smeta_hajm", smeta); put("smeta_summa", smeta * 10); put("f2_hajm", f2); put("f2_summa", f2 * 10); put("qoldiq_hajm", qoldiq); put("qoldiq_summa", qoldiq * 10)
        }
        val cats = buildResourceStatement(listOf(r("mat", "Sement", 10.0, 4.0, 6.0), r("mat", "Sement", 5.0, 5.0, 0.0), r("mat", "Qum", 3.0, 3.0, 0.0), r("is", "Ish", 1.0, 0.0, 1.0)))
        assertEquals(1, cats.size)
        val sement = cats[0].lines.first { it.name == "Sement" }
        assertEquals(15.0, sement.estQty, 1e-9); assertEquals(6.0, sement.leftQty, 1e-9); assertEquals(2, sement.rowCount)
        assertEquals(listOf("Sement"), openResources(cats).flatMap { it.lines }.map { it.name })
    }

    @Test fun aosr_reestr_oqish_sorovi() {
        val src = FeedCatalog.module("aosr", "2027-01")!!.sources.single()
        val (path, body) = feedRequest(7, src)
        assertEquals("/api/sb", path)
        assertEquals("t2_aosr_reestr", body!!["jadval"]!!.jsonPrimitive.content)
    }
}
