package uz.anncorp.smeta.core.demo

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import uz.anncorp.smeta.core.data.SendVerdict
import uz.anncorp.smeta.core.data.judge
import uz.anncorp.smeta.feature.hse.HodisaForma
import uz.anncorp.smeta.feature.hse.javobPayload
import uz.anncorp.smeta.feature.hse.parseXavf
import uz.anncorp.smeta.feature.hse.xavfBody
import uz.anncorp.smeta.feature.hse.HodisaIshi
import uz.anncorp.smeta.feature.hse.hodisaYubor
import uz.anncorp.smeta.feature.hse.hodisaYuki
import uz.anncorp.smeta.feature.naryad.ORIN_USTA
import uz.anncorp.smeta.feature.naryad.imzoKutilgan
import uz.anncorp.smeta.feature.naryad.imzoOlBody
import uz.anncorp.smeta.feature.naryad.imzoPayload
import uz.anncorp.smeta.feature.naryad.parseImzoRoyxat
import java.io.File

/** The demo a person tries on a phone in airplane mode answers like the server: it is silent without network, remembers, and never writes twice. */
class DemoMaydonTest {
    @get:Rule val tmp = TemporaryFolder()

    @Test fun signature_waits_for_the_network_and_is_remembered_after_a_restart() {
        val f = File(tmp.root, "maydon-demo"); var tarmoq = true
        fun demo() = DemoMaydon(f) { tarmoq }
        fun kutilgan() = imzoKutilgan(parseImzoRoyxat(demo().javob("/api/sb", imzoOlBody(2, 201))!!.body)!!, ORIN_USTA).map { it.naryad.id }
        assertEquals(listOf(71L, 72L), kutilgan())
        tarmoq = false
        assertEquals(SendVerdict.RETRY, judge(demo().javob("/api/sb-yoz", imzoPayload(2, 71, ORIN_USTA, 2, "op"))!!)); assertTrue(!f.exists())
        tarmoq = true
        repeat(2) { assertEquals(SendVerdict.SUCCESS, judge(demo().javob("/api/sb-yoz", imzoPayload(2, 71, ORIN_USTA, 2, "op"))!!)) }
        assertEquals(1, f.readLines().size); assertEquals(listOf(72L), kutilgan())
    }

    @Test fun hazard_report_and_incident() = runBlocking {
        val d = DemoMaydon(File(tmp.root, "m-demo")) { true }
        fun holat() = parseXavf(d.javob("/api/sb", xavfBody(1, null))!!.body)!!.xabarlar.single().holat
        assertEquals("yangi", holat()); d.javob("/api/sb-yoz", javobPayload(1, 3, "korildi", null, "a")); assertEquals("korildi", holat())
        val api = object : uz.anncorp.smeta.core.data.BffApi {
            override suspend fun bff(path: String, method: String, body: kotlinx.serialization.json.JsonElement?, etag: String?) = d.javob(path, body)!!
            override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = throw AssertionError()
        }
        val ish = HodisaIshi(1, 101, 3, hodisaYuki(HodisaForma(sana = "2026-12-31", joy = "3-qavat", vid = "boshqa"), 101), emptyList())
        assertEquals(SendVerdict.SUCCESS, judge(hodisaYubor(api, "b", ish.toJson().toString(), { null }, {}) { }))
        assertEquals("hodisa", holat())
    }

    @Test fun other_calls_are_left_to_the_rest_of_the_demo() {
        val d = DemoMaydon(File(tmp.root, "x-demo")) { true }
        assertNull(d.javob("/api/sb", null)); assertNull(d.javob("/api/sb-yoz", imzoPayload(1, 1, ORIN_USTA, 1, "o").let { kotlinx.serialization.json.JsonObject(it + ("amal" to kotlinx.serialization.json.JsonPrimitive("fakt_yoz_v2"))) }))
        assertNull(d.javob("/api/sb", kotlinx.serialization.json.JsonObject(mapOf("jadval" to kotlinx.serialization.json.JsonPrimitive("t2_obyekt_jami")))))
    }
}
