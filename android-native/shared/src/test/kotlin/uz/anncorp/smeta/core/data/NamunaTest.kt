package uz.anncorp.smeta.core.data

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The sample (made-up) object is listed and opens, but every figure the apps add up themselves equals the figure without it. Synthetic data only. */
class NamunaTest {
    private fun e(s: String) = Json.parseToJsonElement(s)
    private val belgi = """{"ok":true,"qatorlar":[{"id":900,"namuna":true},{"id":901,"namuna":false},{"id":902,"namuna":null},{"id":903},{"id":904,"namuna":"true"}]}"""
    private val daraxt = """{"ok":true,"natija":{"ok":true,"loyihalar":[{"id":1,"nom":"A","holat":"faol"}],"shartnomalar":[{"id":10,"nom":"Bino","raqam":"7","loyiha_id":1}],
        "obyektlar":[{"id":101,"loyiha_id":1,"shartnoma_id":10},{"id":900,"loyiha_id":1,"shartnoma_id":10},{"id":102,"loyiha_id":null,"shartnoma_id":null}],"razdellar":{}}}"""

    /** [belgiJavob] = the answer to the mark read; the other reads answer like the server. */
    private inner class Api(val belgiJavob: ApiResult = ApiResult(200, e(belgi))) : BffApi {
        val soralgan = mutableListOf<String>()
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult = ApiResult(404, null)
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            val b = body as? JsonObject
            b?.get("filtr").str()?.let { soralgan += b?.get("jadval").str() + "?" + it }
            return when {
                b?.get("jadval").str() == "t2_obyekt" -> belgiJavob
                path == "/api/kesh" -> ApiResult(200, e(daraxt))
                b?.get("soro").str() == "akt_reestr_kompaniya_v1" -> ApiResult(200, e(reestr))
                b?.get("jadval").str() == "t2_akt" -> ApiResult(200, e("""{"ok":true,"jamiServerda":4,"qatorlar":[]}"""))
                else -> ApiResult(403, null, "PERMISSION_DENIED")
            }
        }
    }
    private val reestr = """{"ok":true,"natija":{"ok":true,"qatorlar":[
        {"id":1,"obyekt_id":101,"obyekt":"Korpus","oy":"2026-11-01","lifecycle_status":"approved","narxsiz_qator":0},
        {"id":2,"obyekt_id":900,"obyekt":"Namuna obyekt","oy":"2026-12-01","lifecycle_status":"draft","narxsiz_qator":3}]}}"""

    private val haqiqiy = listOf(
        ObjectLeaf(101, "Korpus", "obyekt", 3, 0, 112.0, 100.0, 90.0), ObjectLeaf(102, "Yolg'iz", "obyekt", 3, 0, null, null, 7.0),
    )
    /** No server package for it: the list's own direct sum is what used to slip into the totals. */
    private val namuna = objectLeaf(900, "Namuna obyekt", "obyekt", 72, 0, null, 491_629_000.0)

    @Test fun belgiFaqatAniqTrue() {
        assertEquals(setOf(900L), parseNamuna(e(belgi)))
        assertTrue(parseNamuna(null).isEmpty()); assertTrue(parseNamuna(e("""{"ok":false}""")).isEmpty())
        val s = namunaRequest(7)
        assertEquals("t2_obyekt", s["jadval"].str()); assertEquals("kompaniya_id=eq.7&namuna=is.true", s["filtr"].str())
    }

    @Test fun loyihaVaShartnomaJamlariNamunasizHolatBilanTeng() = runBlocking {
        val src = parseHierarchyBody(fetchIyerarxiya(Api(), 7).body)!!
        assertEquals(setOf(900L), src.namuna)
        val bor = buildObjectTree(haqiqiy + namuna, src); val yoq = buildObjectTree(haqiqiy, src)
        fun jam(a: SumAgg) = listOf(a.qqsBilan, a.ustamali, a.ustamasiz, a.missing, a.total)
        assertEquals(yoq.roots.map { jam(it.agg) }, bor.roots.map { jam(it.agg) })
        assertEquals(yoq.roots.flatMap { l -> l.contracts.map { jam(it.agg) } }, bor.roots.flatMap { l -> l.contracts.map { jam(it.agg) } })
        assertEquals(90.0, bor.roots[0].agg.ustamasiz!!, 1e-9)
        // counts: the shown count is the company's own objects, on the header, the project and the contract line
        assertEquals(2, bor.objects); assertEquals(3, bor.leafCount)
        assertEquals(flattenTree(yoq, null).filterIsInstance<GroupRow>().map { it.objects }, flattenTree(bor, null).filterIsInstance<GroupRow>().map { it.objects })
        // it stays in the list, marked, and the group says that something was left out
        val barg = flattenTree(bor, null).filterIsInstance<LeafRow>().single { it.leaf.id == 900L }.leaf
        assertTrue(barg.namuna); assertEquals(491_629_000.0, barg.ustamasiz!!, 1e-9)
        assertEquals(listOf(1, 0), bor.roots.map { it.agg.namuna })
    }

    @Test fun faqatNamunasiBorYangiMijozdaJamNomalumLekinObyektKorinadi() {
        val t = buildObjectTree(listOf(namuna), HierarchySource(loyihalar = listOf(HLoyiha(1, "A")), namuna = setOf(900L)))
        assertEquals(0, t.objects); assertNull(t.roots.single().agg.ustamasiz)            // unknown, never 0
        assertEquals(1, flattenTree(t, null).filterIsInstance<LeafRow>().size)
    }

    @Test fun f2ReestriJamlaridaNamunaAktiYoq() = runBlocking {
        val rows = buildRegistry(parseRegistry(fetchRegistry(Api(), 7).body)!!)
        assertEquals(listOf(101L), rows.map { it.objectId })
        assertEquals(RegistryTotals(objects = 1, approved = 1, draft = 0, inFlow = 0, rejected = 0), registryTotals(rows))
        assertTrue(filterRegistry(rows, RegistryFilter.PROBLEMS, "").isEmpty())
    }

    @Test fun boshSahifaQoralamaSanoqlariNamunasizSoraladi() = runBlocking {
        val api = Api(); val d = TodayRepository(api).load(7, "pto")
        assertEquals(4, d.f2Drafts); assertEquals(4, d.faktDrafts)
        for (tur in listOf("f2", "fakt")) assertTrue(tur, "t2_akt?kompaniya_id=eq.7&tur=eq.$tur&lifecycle_status=eq.draft&obyekt_id=not.in.(900)" in api.soralgan)
        assertEquals("kompaniya_id=eq.7&tur=eq.f2&lifecycle_status=eq.draft&obyekt_id=not.in.(5,9)", draftCountRequest(7, "f2", setOf(9, 5))["filtr"].str())
    }

    @Test fun belgiOqilmasaHechNarsaTushibQolmaydi() = runBlocking {
        val yopiq = Api(ApiResult(403, null, "PERMISSION_DENIED"))
        val src = parseHierarchyBody(fetchIyerarxiya(yopiq, 7).body)!!
        assertTrue(src.namuna.isEmpty()); assertEquals(3, buildObjectTree(haqiqiy + namuna, src).objects)
        assertEquals(2, parseRegistry(fetchRegistry(yopiq, 7).body)!!.size)
        TodayRepository(yopiq).load(7, "pto")
        assertTrue("t2_akt?kompaniya_id=eq.7&tur=eq.f2&lifecycle_status=eq.draft" in yopiq.soralgan)
    }

    @Test fun belgiOqilayotgandaAloqaUzilsaEskiNusxaQoladi() = runBlocking {
        // «offline», so the hosts keep their previous copy instead of storing one whose totals would take the sample in
        val uzildi = Api(ApiResult(0, null))
        assertTrue(fetchIyerarxiya(uzildi, 7).networkError); assertTrue(fetchRegistry(uzildi, 7).networkError)
    }
}
