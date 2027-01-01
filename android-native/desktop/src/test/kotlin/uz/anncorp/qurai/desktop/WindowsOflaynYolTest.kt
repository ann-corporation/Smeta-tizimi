package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.AMAL_FAKT
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.DrainResult
import uz.anncorp.smeta.core.data.FaktLine
import uz.anncorp.smeta.core.data.FileOutboxStore
import uz.anncorp.smeta.core.data.OfflineWriteQueue
import uz.anncorp.smeta.core.data.OutboxRow
import uz.anncorp.smeta.core.data.SecretCipher
import uz.anncorp.smeta.core.data.SubmitResult
import uz.anncorp.smeta.core.data.egaToxtatdi
import uz.anncorp.smeta.core.data.egasiz
import uz.anncorp.smeta.core.data.faktPayload
import uz.anncorp.smeta.core.db.OutboxState
import java.nio.file.Files

/**
 * A foreman's day on the Windows app, wired as in [Services], on made-up data: no network, the app closed and opened, a lost answer, an expired sign-in (which
 * gives the computer a NEW device id), another person at the same computer, the same person back.
 */
class WindowsOflaynYolTest {
    private val json = Json { ignoreUnknownKeys = true }
    private class Xor : SecretCipher {
        override fun encrypt(plain: ByteArray) = ByteArray(plain.size) { (plain[it].toInt() xor 0x5A).toByte() }
        override fun decrypt(data: ByteArray) = encrypt(data)
    }
    private val dir = Files.createTempDirectory("qurai-win-yol").toFile()

    /** What the server wrote: operation id -> who was signed in. */
    private val yozilgan = LinkedHashMap<String, Long>()
    private val xom = mutableListOf<JsonObject>()
    private var tarmoq = true
    private var javobYoqoldi = false
    private var sessiyaTirik = true
    private var qurilma: String? = null
    private var kim: Long? = null
    private var soat = 1_000L

    private fun server(p: JsonObject): ApiResult {
        if (!tarmoq) return ApiResult(0, null)
        if (!sessiyaTirik) { qurilma = null; kim = null; return ApiResult(401, null) }   // as ApiClient: a 401 drops the credential at once
        val op = (p["operation_id"] as JsonPrimitive).content
        xom += p
        val takror = op in yozilgan
        if (!takror) yozilgan[op] = kim!!
        if (javobYoqoldi) { javobYoqoldi = false; return ApiResult(0, null) }
        return ApiResult(200, json.parseToJsonElement("""{"ok":true,"raqam":"F-1","takror":$takror}"""))
    }

    private fun navbat() = OfflineWriteQueue(
        FileOutboxStore(dir, Xor(), json) { qurilma }, { r -> json.parseToJsonElement(r.payloadJson).let { p -> egaToxtatdi(p, kim) ?: server(egasiz(p) as JsonObject) } },
        json, now = { soat }, who = { kim },
    )
    private fun kirish(odam: Long, n: Int) { qurilma = "00000000-0000-4000-8000-00000000000$n"; kim = odam; sessiyaTirik = true }
    private fun fakt(op: String, vararg q: Pair<Long, Double>) = faktPayload(AMAL_FAKT, 1, 101, "2027-01-01", q.map { FaktLine(it.first, it.second) }, op)
    private suspend fun OfflineWriteQueue.yoz(p: JsonObject) = submit(p, 101, "Demo korpus A", 1) { server(it) }

    @Test fun offline_fakt_survives_closing_an_expired_sign_in_and_another_person() = runBlocking {
        kirish(7, 1); tarmoq = false
        val a = navbat(); a.resumeAfterLogin()
        assertNull(a.yoz(fakt("op-1", 5L to 10.0)).javob)
        // closed and opened without a network
        val b = navbat(); b.resumeAfterLogin()
        assertEquals(listOf("op-1"), b.rows.value.map { it.id }); assertEquals(1, b.rows.value.unsentCount())
        // the network is back, the sign-in has expired meanwhile
        tarmoq = true; sessiyaTirik = false; b.drainNow(); assertTrue(yozilgan.isEmpty())
        // another person signs in on this computer: nothing of the first one is shown or sent
        kirish(8, 2); val c = navbat(); c.resumeAfterLogin(); c.drainNow()
        assertTrue(c.rows.value.isEmpty()); assertTrue(yozilgan.isEmpty())
        // the first person is back, with a new device id
        kirish(7, 3); val d = navbat(); d.resumeAfterLogin()
        assertEquals(DrainResult.IDLE, d.drainNow())
        assertEquals(mapOf("op-1" to 7L), yozilgan); assertFalse(xom.single().containsKey("_kim"))
        // and it is gone from everywhere: no later sign-in sends it again
        kirish(7, 4); val e = navbat(); e.resumeAfterLogin(); e.drainNow(); assertEquals(1, xom.size); assertTrue(e.rows.value.isEmpty())
    }

    @Test fun lost_answer_and_double_press_make_one_document() = runBlocking {
        kirish(7, 1); val n = navbat(); javobYoqoldi = true
        val amal = BirAmal(); val op = amal.id("10"); assertEquals(op, amal.id("10")); assertNotEquals(op, amal.id("11"))
        assertTrue(n.yoz(fakt("op-2", 5L to 10.0)) is SubmitResult.Queued)          // written there, the answer was lost
        assertTrue(n.yoz(fakt("op-2", 5L to 10.0)).let { it is SubmitResult.Sent })   // pressed again: the same id
        assertEquals(DrainResult.IDLE, n.drainNow())
        assertEquals(1, yozilgan.size); assertEquals(0, n.rows.value.unsentCount())
    }

    @Test fun discarding_while_it_is_being_sent_does_not_bring_it_back() = runBlocking {
        kirish(7, 1); tarmoq = false
        lateinit var n: OfflineWriteQueue
        n = OfflineWriteQueue(FileOutboxStore(dir, Xor(), json) { qurilma }, { r -> n.discard(r.id); ApiResult(0, null) }, json, who = { kim })
        n.yoz(fakt("op-3", 5L to 1.0)); n.drainNow()
        assertTrue(n.rows.value.isEmpty())
    }

    private fun qator(id: String, holat: String, vaqt: Long?, tana: JsonObject, tur: String = AMAL_FAKT) = OutboxRow(id, tur, tana.toString(), 101, "x", 1, holat, 1, null, null, 10, vaqt)

    @Test fun queued_volumes_are_counted_until_the_screen_has_read_them() {
        val r = listOf(
            qator("a", OutboxState.PENDING, null, fakt("a", 5L to 10.0, 6L to 1.0)), qator("b", OutboxState.PAUSED, null, fakt("b", 5L to -2.0)),
            qator("c", OutboxState.FAILED, null, fakt("c", 5L to 100.0)), qator("d", OutboxState.DONE, 50, fakt("d", 6L to 4.0)),
        )
        assertEquals(mapOf(5L to 8.0, 6L to 5.0), navbatdagiFakt(r, 101, 40))    // read before "d" was delivered
        assertEquals(mapOf(5L to 8.0, 6L to 1.0), navbatdagiFakt(r, 101, 60)); assertEquals(1, yangiYetganlar(r, 101, 40)); assertEquals(0, yangiYetganlar(r, 101, 60))
        assertTrue(navbatdagiFakt(r, 102, 0).isEmpty())
        val jami = uz.anncorp.smeta.core.fakt.faktBelgilaV2Payload(1, 101, 5, 3.0, 9.0, "2027-01-01", "e", "")
        assertEquals(mapOf(5L to 6.0), navbatdagiFakt(listOf(qator("e", OutboxState.PENDING, null, jami, AMAL_FAKT_JAMI)), 101, 0))
    }

    @Test fun a_waiting_not_done_mark_is_not_queued_twice() {
        val belgi = uz.anncorp.smeta.core.fakt.bajarilmadiBelgilaPayload(1, 101, 5, 2.0, "texnik_sabab", null, "2027-01-01", "m")
        val bekor = uz.anncorp.smeta.core.fakt.bajarilmadiBekorPayload(1, 77, "n")
        val r = listOf(qator("m", OutboxState.PENDING, null, belgi, "bajarilmadi_belgila"), qator("n", OutboxState.PENDING, null, bekor, "bajarilmadi_bekor"))
        assertTrue(bajarilmadiKutadi(r, qatorId = 5)); assertFalse(bajarilmadiKutadi(r, qatorId = 6))
        assertTrue(bajarilmadiKutadi(r, belgiId = 77)); assertFalse(bajarilmadiKutadi(r, belgiId = 5))
        assertFalse(bajarilmadiKutadi(r.map { it.copy(state = OutboxState.DONE) }, qatorId = 5))
    }
}
