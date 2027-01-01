package uz.anncorp.smeta.core.data

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.feature.home.MEN_NATIV_ANDROID
import uz.anncorp.smeta.feature.naryad.JonliOqish
import uz.anncorp.smeta.feature.naryad.NaryadDetail
import uz.anncorp.smeta.feature.naryad.NaryadLine
import uz.anncorp.smeta.feature.naryad.NaryadQabul
import java.io.File
import java.math.BigDecimal
import java.nio.file.Files

/** Offline copies of the shared screens on Android: encrypted, per person, gone at sign-out; and the acceptance never uses a stored fact. */
class KabinetKeshTest {
    private class Server(var tarmoq: Boolean = true) : BffApi {
        val yozilgan = mutableListOf<JsonElement?>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult = when {
            path == "/api/sb-yoz" -> { yozilgan += body; ApiResult(200, Json.parseToJsonElement("""{"ok":true,"natija":{"ok":true}}""")) }
            tarmoq -> ApiResult(200, Json.parseToJsonElement("""{"ok":true,"qatorlar":[{"qator_id":301,"fakt_hajm":25,"smeta_hajm":100}]}"""))
            else -> ApiResult(0, null)
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
    }

    private fun papka(): File = Files.createTempDirectory("kabinet-kesh").toFile()
    private fun tana(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    @Test fun encrypted_per_person_and_removed_by_the_sign_out_wipe() = runBlocking {
        val ildiz = papka()
        val umumiy = CachingBffApi(Server(), EncryptedCache(ildiz, FakeCipher()), { "qurilma-1" })
        val k = KabinetKesh(ildiz, FakeCipher(), "qurilma-1")
        k.yoz("a", System.currentTimeMillis(), """{"maosh":"Sinov"}""")
        assertEquals("""{"maosh":"Sinov"}""", k.ol("a")?.second)
        assertNull(KabinetKesh(ildiz, FakeCipher(), "qurilma-2").ol("a"))
        val diskda = ildiz.walkTopDown().filter { it.isFile }.joinToString("") { String(it.readBytes(), Charsets.ISO_8859_1) }
        assertTrue(diskda.isNotEmpty()); assertFalse(diskda.contains("Sinov"))
        umumiy.wipe()
        assertNull(k.ol("a"))
        // The same screen keeps working after the wipe (next sign-in on this phone).
        k.yoz("a", System.currentTimeMillis(), "{}"); assertNotNull(k.ol("a"))
    }

    /** What CachingBffApi keeps is not kept twice (its offline answer has status 200 and would look fresh). */
    @Test fun the_two_layers_do_not_overlap() {
        assertFalse(kabinetOqish("/api/sb", "POST", tana("""{"soro":"bux_kassa_kitob_v1"}""")))
        assertFalse(kabinetOqish("/api/tomon?bolim=taqdimlar&kompaniya_id=7", "GET", null))
        assertTrue(kabinetOqish("/api/laboratoriya?bolim=turlar&kompaniya_id=7", "GET", null))
        assertTrue(kabinetOqish("/api/kompaniya-sozlama?kompaniya_id=7", "GET", null))
        assertTrue(kabinetOqish("/api/ombor-buyruq", "POST", tana("""{"amal":"kontekst"}""")))
        assertFalse(kabinetOqish("/api/sb-yoz", "POST", tana("""{"amal":"naryad_yoz_v1"}""")))
    }

    @Test fun acceptance_sends_an_unknown_fact_instead_of_a_stored_one() = runBlocking {
        val server = Server()
        val api = CachingBffApi(server, EncryptedCache(papka(), FakeCipher()), { "qurilma-1" })
        val line = NaryadLine(11, 301, "Beton", "m3", 10.0, 10.0, 4.0, null, null)
        val d = NaryadDetail(5, 1, "Korpus", "N-5", "bajarildi", 3, "Usta", null, null, null, null, null, null, null, listOf(line))
        val qabul = NaryadQabul(JonliOqish(api))
        assertFalse(qabul.qabul(7, d, mapOf(11L to BigDecimal.ONE), "op-1").faktNomalum)
        // The network drops for the read and is back for the write: the stored 25 must not be sent as today's fact.
        server.tarmoq = false
        assertTrue(qabul.qabul(7, d, mapOf(11L to BigDecimal.ONE), "op-2").faktNomalum)
        val q = server.yozilgan.last()!!.jsonObject["yuk"]!!.jsonObject["qatorlar"]!!.jsonArray[0].jsonObject
        assertEquals(JsonNull, q["fakt_hozir"])
    }

    @Test fun men_sections_with_their_own_screen_exist_in_the_registry() {
        val bor = QobiqNav.menBolimlari().map { it.kod }.toSet()
        assertTrue(MEN_NATIV_ANDROID.all { it in bor })
    }
}
