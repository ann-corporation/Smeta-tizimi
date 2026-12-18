package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.NazoratJurnal
import uz.anncorp.qurai.ui.kabinet.TenderBayonnoma
import uz.anncorp.qurai.ui.kabinet.ZakazchikHisobot
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.smeta.core.xlsx.RasmiyTavsif
import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream
import javax.xml.parsers.DocumentBuilderFactory

/**
 * Native Excel hujjatlari saytdagi yasovchilar bilan bir xil KATAK tarkibini beradi.
 * Resurslar (papka `excel-sayt`, jurnal/zakazchik/bayonnoma .json) — sayt funksiyalarini vitest bilan yurgizib olingan natija (frontend/src/lib/native-excel-paritet.test.ts); bu test
 * o'sha kirishni xuddi server javobi kabi API orqali o'qiydi, native hujjatni yasaydi va kataklarni (matn / son / formula + keshlangan qiymat) solishtiradi.
 */
class ExcelParitetTest {
    private fun resurs(n: String): JsonObject =
        Json.parseToJsonElement(javaClass.getResourceAsStream("/excel-sayt/$n.json")!!.readBytes().toString(Charsets.UTF_8)).jsonObject

    private class Tr(val javob: (String) -> JsonElement) : KTransport {
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes = KRes(200, javob(path))
    }

    data class Q(val r: Int, val k: List<String>)

    private fun canon(v: String): String {
        val d = v.toDoubleOrNull()
        return if (d != null && v.isNotBlank()) (if (d == Math.floor(d) && Math.abs(d) < 1e15) d.toLong().toString() else d.toString()) else v
    }

    /** Sayt testidagi `katakQatorlari` bilan bir xil algoritm. */
    private fun katakQatorlari(bytes: ByteArray): List<Q> {
        val fayllar = mutableMapOf<String, ByteArray>()
        ZipInputStream(ByteArrayInputStream(bytes)).use { z -> generateSequence { z.nextEntry }.forEach { e -> fayllar[e.name] = z.readBytes() } }
        fun dom(b: ByteArray) = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(ByteArrayInputStream(b)).documentElement
        fun Element.bolalar(n: String): List<Element> = (0 until childNodes.length).mapNotNull { childNodes.item(it) as? Element }.filter { it.tagName == n }
        fun Element.matnlar(): String = (0 until getElementsByTagName("t").length).joinToString("") { getElementsByTagName("t").item(it).textContent }
        val sst = fayllar["xl/sharedStrings.xml"]?.let { dom(it).bolalar("si").map { si -> si.matnlar() } } ?: emptyList()
        val sheet = dom(fayllar.getValue("xl/worksheets/sheet1.xml"))
        val out = mutableListOf<Q>()
        for (data in sheet.bolalar("sheetData")) for (row in data.bolalar("row")) {
            val k = mutableListOf<String>()
            for (c in row.bolalar("c")) {
                val t = c.getAttribute("t").takeIf { it.isNotEmpty() }
                val f = c.bolalar("f").firstOrNull()?.textContent
                val v = c.bolalar("v").firstOrNull()?.textContent
                val isT = c.bolalar("is").firstOrNull()?.matnlar()
                when {
                    f != null -> k.add("f:" + f + (if (v != null && v != "") "|" + (if (t == "str") v else canon(v)) else ""))
                    t == "s" && v != null -> sst[v.toInt()].let { if (it != "") k.add("s:$it") }
                    t == "inlineStr" && isT != null -> if (isT != "") k.add("s:$isT")
                    t == "str" && v != null -> if (v != "") k.add("s:$v")
                    v != null && v != "" -> k.add("n:" + canon(v))
                }
            }
            if (k.isNotEmpty()) out.add(Q(row.getAttribute("r").toInt(), k))
        }
        return out
    }

    private fun kutilgan(a: JsonArray): List<Q> = a.map { e -> Q(e.jsonObject["r"]!!.jsonPrimitive.content.toInt(), e.jsonObject["k"]!!.jsonArray.map { it.jsonPrimitive.content }) }

    private fun api(javob: (String) -> JsonElement) = KabinetApi(Tr(javob), 8) { "op" }
    private fun ok(natija: JsonElement): JsonElement = buildJsonObject { put("ok", true); put("natija", natija) }

    // ------------------------------------------------------------------ jurnal
    @Test fun nazorat_jurnal_cells_equal_the_sites() = runBlocking {
        val r = resurs("jurnal")
        val royxat = (api { ok(r["kirish"]!!) }.tekshiruvlar("2026-11-01", "2026-11-30") as KOut.Ok).v
        val tavsif = NazoratJurnal.tavsif(royxat, r["davr"]!!.jsonPrimitive.content, r["inspektor"]!!.jsonPrimitive.content, null)
        val n = RasmiyTavsif.yoz(tavsif)
        assertEquals(kutilgan(r["qatorlar"]!!.jsonArray), katakQatorlari(n.bytes))
        assertEquals(r["faylNomi"]!!.jsonPrimitive.content, NazoratJurnal.faylNomi(r["davr"]!!.jsonPrimitive.content, "2026-12-18"))
        // token/Disk metasi (saytdagi `hujjatTokenBilan` + `diskJoy`)
        val sp = NazoratJurnal.spec(royxat, "2026-11-01", "2026-11-30", 8, "X", "2026-12-18", null)
        assertEquals("ZHURNAL_PROVEROK", sp.hujjat); assertEquals("Журнал проверок · 01.11.2026 - 30.11.2026", sp.sabab)
        assertEquals("kompaniya_tekshiruv_jurnal", sp.disk!!.turi); assertEquals("kompaniya_tekshiruv_jurnal:k8:-:01-11-2026", sp.disk!!.manba.kalit)
        assertEquals("Tekshiruvlar jurnali — -", sp.disk!!.manba.nom)   // sayt qismNom ' - ' ni trim qiladi, '-' qoladi (disk-hujjat.ts `qism()`)
        assertNull(sp.disk!!.davr)
    }

    // ------------------------------------------------------------------ buyurtmachi hisoboti
    @Test fun zakazchik_report_cells_equal_the_sites() = runBlocking {
        val r = resurs("zakazchik")
        val sana = r["sana"]!!.jsonPrimitive.content
        val bugun = buildJsonObject {
            put("obyektlar", r["kirish"]!!)
            put("kutayotgan", buildJsonObject { put("taqdim", buildJsonObject { }); put("murojaat_menga_ochiq", 0); put("murojaat_tekshiruv", 0); put("murojaat_kechikkan", 0); put("tolov_xabar_kutilmoqda", 0) })
            put("sana", sana)
        }
        val b = (api { ok(bugun) }.bugun() as KOut.Ok).v
        val tavsif = ZakazchikHisobot.tavsif(b.obyektlar, r["kompaniya"]!!.jsonPrimitive.content, sana, null)
        assertEquals(kutilgan(r["qatorlar"]!!.jsonArray), katakQatorlari(RasmiyTavsif.yoz(tavsif).bytes))
        assertEquals(r["faylNomi"]!!.jsonPrimitive.content, ZakazchikHisobot.faylNomi(sana))
        val sp = ZakazchikHisobot.spec(b.obyektlar, "X", sana, 8, null)
        assertEquals("ZAKAZCHIK_HISOBOT", sp.hujjat); assertEquals("Oylik hisobot 2026-11-11", sp.sabab)
        assertEquals("kompaniya_zakazchik_hisobot:k8:2026-11", sp.disk!!.manba.kalit); assertEquals("2026-11", sp.disk!!.davr)
    }

    // ------------------------------------------------------------------ tender bayonnomasi
    /** Formula qator raqamlarini birinchi ma'lumot qatoriga nisbatan olamiz (native hujjatda sarlavha bloki/raqam qatori boshqacha). */
    private fun nisbiy(f: String, boshi: Int): String = Regex("(\\$?[A-Z]{1,3})(\\$?)(\\d+)").replace(f) { m -> m.groupValues[1] + m.groupValues[2] + "{" + (m.groupValues[3].toInt() - boshi) + "}" }

    private fun normal(q: List<Q>, raqamQatoriBor: Boolean): List<List<String>> {
        val h = q.first { it.k.take(2) == listOf("s:№", "s:Pozitsiya") }
        val boshi = h.r + 1 + (if (raqamQatoriBor) 1 else 0)
        return q.filterNot { raqamQatoriBor && it.r == h.r + 1 }
            .map { x -> x.k.map { c -> if (c.startsWith("f:")) "f:" + nisbiy(c.substring(2), boshi) else c } }
    }

    @Test fun tender_bayonnoma_cells_equal_the_sites() = runBlocking {
        val r = resurs("bayonnoma")
        for (h in r["holatlar"]!!.jsonArray) {
            val o = h.jsonObject
            val b = (api { ok(o["kirish"]!!) }.bayonnoma(1) as KOut.Ok).v
            val n = RasmiyTavsif.yoz(TenderBayonnoma.tavsif(b, null))
            assertEquals(o["faylNomi"]!!.jsonPrimitive.content, TenderBayonnoma.faylNomi(b))
            // Sayt: xom ExcelJS (raqamlash qatori yo'q, sarlavha bloki bir qatorli); native: umumiy generator (raqam qatori bor). Katak MATNI/qiymati/formulasi (qator raqamlari nisbiy) bir xil.
            val sayt = normal(kutilgan(o["qatorlar"]!!.jsonArray), false)
            val native = normal(katakQatorlari(n.bytes), true)
            assertEquals(sayt.flatten(), native.flatten())
        }
        val b0 = (api { ok(r["holatlar"]!!.jsonArray[0].jsonObject["kirish"]!!) }.bayonnoma(1) as KOut.Ok).v
        val sp = TenderBayonnoma.spec(b0, 8, null)
        assertEquals("TENDER_BAYONNOMA", sp.hujjat); assertEquals("Tender bayonnomasi · T-2026-077", sp.sabab)
        assertEquals("kompaniya_tender_bayonnoma:k8:-:77", sp.disk!!.manba.kalit)
        assertEquals("Tender bayonnomasi — №", sp.disk!!.manba.nom)
    }
}
