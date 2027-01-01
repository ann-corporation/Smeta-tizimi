package uz.anncorp.smeta.feature.hse

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.SendVerdict
import uz.anncorp.smeta.core.data.judge
import uz.anncorp.smeta.core.data.sha256Hex
import java.io.File

class HodisaTest {
    private fun j(s: String) = Json.parseToJsonElement(s)
    private val f = HodisaForma(sana = "2026-12-31", soat = "14:05", joy = "2-qavat", vid = "elektr", tavsif = "Ochiq sim")
    private val rasm = byteArrayOf(1, 2, 3)

    private class Soxta(val javob: (String) -> ApiResult) : BffApi {
        val yol = mutableListOf<String>(); val tana = mutableListOf<JsonElement?>(); var yuklash = 0
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult { val a = body!!.jsonObject["amal"]!!.jsonPrimitive.content; yol += a; tana += body; return javob(a) }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult { yuklash++; yol += "yukla"; return javob("yukla") }
    }
    private fun ok(s: String) = ApiResult(200, j(s))
    private fun ish(n: Int = 1, yozuv: Long? = null) = HodisaIshi(9, 5, yozuv, hodisaYuki(f, 5), (1..n).map { HodisaSurati("/f$it", sha256Hex(rasm), "up-$it-xxxxxxxx", "ul-$it") })
    private val hammasi: (String) -> ApiResult = { a -> when (a) { "yukla" -> ok("""{"ok":true,"document_id":77}"""); "hse_hodisa_foto_v1" -> ok("""{"ok":true,"id":1,"amal":"x","ms":3}"""); else -> ok("""{"ok":true,"id":41,"raqam":"ПР-2026-001"}""") } }

    @Test fun incident_then_photo_then_link() = runBlocking {
        val api = Soxta(hammasi); val ochdi = mutableListOf<String>(); var saq = ish(2).toJson().toString()
        val r = hodisaYubor(api, "op-1", saq, { rasm }, { ochdi += it }) { saq = it }
        assertEquals(SendVerdict.SUCCESS, judge(r))
        assertEquals(listOf("hse_hodisa_yoz_v1", "yukla", "hse_hodisa_foto_v1", "yukla", "hse_hodisa_foto_v1"), api.yol)
        assertEquals("op-1", api.tana[0]!!.jsonObject["operation_id"]!!.jsonPrimitive.content)
        assertEquals("41", api.tana[1]!!.jsonObject["hodisa_id"]!!.jsonPrimitive.content); assertEquals("ul-1", api.tana[1]!!.jsonObject["operation_id"]!!.jsonPrimitive.content)
        assertEquals(listOf("/f1", "/f2"), ochdi)
        assertTrue(hodisaFayllari(KIND_HODISA, saq).isEmpty())
    }

    @Test fun lost_connection_resumes_without_a_second_incident() = runBlocking {
        var saq = ish().toJson().toString(); var uzuq = true
        val api = Soxta { a -> if (a == "yukla" && uzuq) ApiResult(0, null) else hammasi(a) }
        assertEquals(SendVerdict.RETRY, judge(hodisaYubor(api, "op-1", saq, { rasm }, {}) { saq = it }))
        assertEquals(41L, parseHodisaIshi(saq)!!.hodisaId)
        uzuq = false
        assertEquals(SendVerdict.SUCCESS, judge(hodisaYubor(api, "op-1", saq, { rasm }, {}) { saq = it }))
        assertEquals(1, api.yol.count { it == "hse_hodisa_yoz_v1" }); assertEquals(2, api.yuklash)
    }

    @Test fun uploaded_photo_is_not_uploaded_twice_when_only_the_link_failed() = runBlocking {
        var saq = ish().toJson().toString(); var uzuq = true
        val api = Soxta { a -> if (a == "hse_hodisa_foto_v1" && uzuq) ApiResult(502, null) else hammasi(a) }
        assertEquals(SendVerdict.RETRY, judge(hodisaYubor(api, "op", saq, { rasm }, { throw AssertionError("file removed before the link") }) { saq = it }))
        uzuq = false
        hodisaYubor(api, "op", saq, { rasm }, {}) { saq = it }
        assertEquals(1, api.yuklash)
    }

    @Test fun refusals_stay_visible_and_a_changed_file_is_not_sent() = runBlocking {
        val rad = hodisaYubor(Soxta { ok("""{"ok":false,"code":"OBYEKT_DOIRA"}""") }, "op", ish().toJson().toString(), { rasm }, {}) { }
        assertEquals(SendVerdict.REJECTED, judge(rad)); assertEquals("OBYEKT_DOIRA", rad.code); assertEquals("Bu obyekt sizga biriktirilmagan.", hodisaXatoKaliti(rad.code))
        assertEquals("FILE_CORRUPT", hodisaYubor(Soxta(hammasi), "op", ish().toJson().toString(), { byteArrayOf(9) }, {}) { }.code)
        assertEquals("FILE_MISSING", hodisaYubor(Soxta(hammasi), "op", ish().toJson().toString(), { null }, {}) { }.code)
        assertEquals("BAD_PAYLOAD", hodisaYubor(Soxta(hammasi), "op", "{}", { null }, {}) { }.code)
    }

    @Test fun incident_from_a_report_closes_the_report_in_the_same_step() = runBlocking {
        val api = Soxta(hammasi)
        hodisaYubor(api, "op", ish(0, yozuv = 88).toJson().toString(), { null }, {}) { }
        val t = api.tana.single()!!.jsonObject
        assertEquals("hse_xabar_yoz_v1", t["amal"]!!.jsonPrimitive.content); assertEquals("hodisa", t["xabar_amal"]!!.jsonPrimitive.content); assertEquals("88", t["yozuv_id"]!!.jsonPrimitive.content)
    }

    @Test fun form_rules_are_the_sites() {
        assertNull(hodisaSababi(f, 5, "2026-12-31"))
        assertEquals("Avval obyektni tanlang.", hodisaSababi(f, null, "2026-12-31"))
        assertEquals("Hodisa sanasi bugundan keyin bo‘lishi mumkin emas.", hodisaSababi(f.copy(sana = "2027-01-01"), 5, "2026-12-31"))
        assertEquals("Vaqt SS:DD ko‘rinishida bo‘lsin.", hodisaSababi(f.copy(soat = "25:00"), 5, "2026-12-31"))
        assertEquals("Hodisa joyini yozing.", hodisaSababi(f.copy(joy = " a "), 5, "2026-12-31"))
        assertEquals("Hodisa turini tanlang.", hodisaSababi(f.copy(vid = ""), 5, "2026-12-31"))
        assertEquals("Baxtsiz hodisada jabrlanuvchini kiriting.", hodisaSababi(f.copy(turi = "baxtsiz"), 5, "2026-12-31"))
        assertNull(hodisaSababi(f.copy(turi = "baxtsiz", jabrlanuvchilar = "Aliyev A."), 5, "2026-12-31"))
    }

    @Test fun people_are_sent_only_for_an_injury_and_empty_text_is_null() {
        val yaqin = hodisaYuki(f.copy(jabrlanuvchilar = "Aliyev A.", tavsif = " "), 5)
        assertEquals(0, yaqin["jabrlanuvchilar"]!!.jsonArray.size); assertEquals(JsonNull, yaqin["tavsif"])
        val q = hodisaYuki(f.copy(turi = "mikrotravma", jabrlanuvchilar = "Aliyev A., usta, qo‘l, barmoq\n\n x"), 5)["jabrlanuvchilar"]!!.jsonArray.single().jsonObject
        assertEquals("Aliyev A.", q["ism"]!!.jsonPrimitive.content); assertEquals("usta", q["lavozim"]!!.jsonPrimitive.content); assertEquals("qo‘l, barmoq", q["tashxis"]!!.jsonPrimitive.content)
    }

    @Test fun catalogue_equals_the_site() {
        val sayt = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "frontend/src/lib/hse/katalog.ts") }.first { it.isFile }.readText()
        val kodlar = Regex("kod: '([a-z_]+)', uz: '([^']+)'").findAll(sayt.substringAfter("export const HODISA_VIDLARI").substringBefore("];")).associate { it.groupValues[1] to it.groupValues[2] }
        assertEquals(kodlar, HODISA_VIDLARI)
        val turlar = Regex("(\\w+): \\{ uz: '([^']+)'").findAll(sayt.substringAfter("export const HODISA_TURI_NOMI").substringBefore("};")).associate { it.groupValues[1] to it.groupValues[2] }
        assertEquals(turlar, HODISA_TURLARI)
    }

    @Test fun reports_list() {
        val r = parseXavf(j("""{"ok":true,"natija":{"ok":true,"yopa_oladi":false,"ochiq_soni":2,"fotolar":[],"xabarlar":[
          {"yozuv_id":3,"obyekt_id":5,"obyekt":"A","vaqt":"2026-12-31T08:00:00Z","matn":"Panjara yo'q","foto":true,"kim":null,"holat":"yangi"},
          {"yozuv_id":4,"obyekt_id":5,"vaqt":"2026-12-31T08:00:00Z","holat":"noma'lum"},{"obyekt_id":5}]}}"""))!!
        assertFalse(r.yopaOladi); assertEquals(1, r.xabarlar.size); assertTrue(r.xabarlar[0].ochiq); assertNull(r.xabarlar[0].kim)
        listOf("""{"ok":true,"natija":{"ok":false,"code":"OBYEKT_DOIRA"}}""", """{"ok":false}""", """{"ok":true,"natija":{"ok":true}}""").forEach { assertNull(parseXavf(j(it))) }
        assertEquals("OBYEKT_DOIRA", xavfKodi(ApiResult(200, j("""{"ok":true,"natija":{"ok":false,"code":"OBYEKT_DOIRA"}}""")))); assertNull(xavfKodi(ApiResult(0, null)))
        assertEquals("Sababni yozing (kamida 3 belgi).", javobSababi("bartaraf", "ha")); assertNull(javobSababi("korildi", ""))
    }

    @Test fun unfinished_form_survives_and_a_report_opens_the_form_filled() {
        val q = HodisaQoralama("op-7", 5, 88, f.copy(jabrlanuvchilar = "Aliyev A."), ish(2).suratlar)
        assertEquals(q, parseQoralama(q.toJson().toString())); assertNull(parseQoralama(null)); assertNull(parseQoralama("buzuq"))
        val x = xabardanQoralama(XavfXabari(88, 5, "A", "2026-12-30T21:30:00Z", "Panjara yo'q", true, null, "yangi", null, null), "op")
        assertEquals("2026-12-31", x.forma.sana); assertEquals("02:30", x.forma.soat); assertEquals("Panjara yo'q", x.forma.tavsif); assertEquals(88L, x.yozuvId); assertEquals("", x.forma.vid)
    }

    @Test fun queue_rows_of_this_section() {
        val n = hodisaNavbatdan("a", KIND_HODISA, ish(2, yozuv = 88).toJson().toString(), "FAILED", """{"kod":"OBYEKT_DOIRA"}""", "x")!!
        assertEquals(88L, n.yozuvId); assertEquals(2, n.suratSoni); assertEquals("OBYEKT_DOIRA", n.kod)
        assertNull(hodisaNavbatdan("a", "boshqa", "{}", "FAILED", null, null))
    }

    @Test fun who_writes_incidents() {
        listOf("prorab", "pto", "boss", "mehnat_muhofaza").forEach { assertTrue(it, hodisaYozadi(it)) }
        listOf("usta", "brigadir", "omborchi", "ishchi", null).forEach { assertFalse("$it", hodisaYozadi(it)) }
    }
}
