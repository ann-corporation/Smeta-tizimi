package uz.anncorp.smeta.core.data

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import uz.anncorp.smeta.core.db.OutboxState
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

class OfflineWriteQueueTest {
    @get:Rule val folder = TemporaryFolder()
    private val json = Json { ignoreUnknownKeys = true }
    private val device = "00000000-0000-4000-8000-000000000001"

    private class TestCipher : SecretCipher {
        private val key = SecretKeySpec(ByteArray(32) { 42 }, "AES")
        override fun encrypt(plain: ByteArray): ByteArray = Cipher.getInstance("AES/GCM/NoPadding").run { init(Cipher.ENCRYPT_MODE, key); iv + doFinal(plain) }
        override fun decrypt(data: ByteArray): ByteArray = Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, data.copyOfRange(0, 12))); doFinal(data, 12, data.size - 12)
        }
    }

    /** A server that dedups by operation_id exactly like the sb-yoz write RPC (second delivery answers takror:true and creates nothing). */
    private class FakeServer(val json: Json) {
        var online = false
        var rejectWith: String? = null
        var lostResponseOnce = false
        val created = mutableListOf<String>()
        val attempts = mutableListOf<String>()
        fun call(p: JsonObject): ApiResult {
            val op = (p["operation_id"] as JsonPrimitive).content
            attempts += op
            if (!online) return ApiResult(0, null)
            rejectWith?.let { return ApiResult(200, json.parseToJsonElement("""{"ok":false,"error":"$it"}""")) }
            val dup = op in created
            if (!dup) created += op
            if (lostResponseOnce) { lostResponseOnce = false; return ApiResult(0, null) }   // reached the server, answer lost
            return ApiResult(200, json.parseToJsonElement("""{"ok":true,"raqam":"F-${created.size}","jami":10.5,"takror":$dup}"""))
        }
    }

    private fun payload(op: String) = faktPayload(AMAL_FAKT, 1, 5, "2026-12-03", listOf(FaktLine(11, 2.5)), op)
    private fun store(dir: java.io.File = folder.root.resolve("q"), dev: () -> String? = { device }) = FileOutboxStore(dir, TestCipher(), json, dev)
    private fun queue(s: FileOutboxStore, srv: FakeServer) = OfflineWriteQueue(s, { r -> srv.call(json.parseToJsonElement(r.payloadJson) as JsonObject) }, json)

    @Test fun queuedWhileOfflineThenReplayedOnceOnReconnect() = runBlocking {
        val srv = FakeServer(json); val q = queue(store(), srv)
        val r = q.submit(payload("op-1"), 5, "Obyekt", 1) { srv.call(it) }
        assertEquals(SubmitResult.Queued("op-1", false), r)
        assertEquals(listOf(OutboxState.PENDING), q.rows.value.map { it.state })
        assertEquals(DrainResult.RETRY_LATER, q.drainNow())          // still offline: stays queued, not dropped
        assertEquals(listOf(OutboxState.PENDING), q.rows.value.map { it.state })
        assertTrue(srv.created.isEmpty())
        srv.online = true
        assertEquals(DrainResult.IDLE, q.drainNow())                 // reconnect
        assertEquals(listOf("op-1"), srv.created)
        assertEquals(OutboxState.DONE, q.rows.value.single().state)
        assertEquals(DrainResult.IDLE, q.drainNow())                 // a further pass sends nothing
        assertEquals(1, srv.created.size)
    }

    @Test fun duplicateReplayIsIdempotent() = runBlocking {
        val srv = FakeServer(json); val q = queue(store(), srv)
        // same operation id queued twice (user pressed save twice offline): one entry
        assertEquals(SubmitResult.Queued("op-2", false), q.submit(payload("op-2"), 5, "O", 1) { srv.call(it) })
        assertEquals(SubmitResult.Queued("op-2", true), q.submit(payload("op-2"), 5, "O", 1) { srv.call(it) })
        assertEquals(1, q.rows.value.size)
        // the request reached the server but the answer was lost: the retry carries the same id and the server recognises it
        srv.online = true; srv.lostResponseOnce = true
        assertEquals(DrainResult.RETRY_LATER, q.drainNow())
        assertEquals(listOf("op-2"), srv.created)
        assertEquals(DrainResult.IDLE, q.drainNow())
        assertEquals(listOf("op-2"), srv.created)                    // still exactly one document
        val done = q.rows.value.single()
        assertEquals(OutboxState.DONE, done.state); assertTrue(done.info!!.contains("\"takror\":true"))
    }

    @Test fun rejectionKeepsTheItemWithItsErrorAndDoesNotBlockOthers() = runBlocking {
        val srv = FakeServer(json); val q = queue(store(), srv)
        q.submit(payload("bad"), 5, "O", 1) { srv.call(it) }
        srv.online = true; srv.rejectWith = "sana noto'g'ri"
        assertEquals(DrainResult.IDLE, q.drainNow())
        val bad = q.rows.value.single()
        assertEquals(OutboxState.FAILED, bad.state); assertEquals("sana noto'g'ri", bad.lastError)
        assertTrue(srv.created.isEmpty())
        // it is still there after a restart and is only removed by an explicit user action
        val reopened = queue(store(), srv); reopened.refresh()
        assertEquals(OutboxState.FAILED, reopened.rows.value.single().state)
        assertFalse(reopened.discard("nope"))
        srv.rejectWith = null
        assertTrue(reopened.retry("bad"))
        assertEquals(DrainResult.IDLE, reopened.drainNow())
        assertEquals(listOf("bad"), srv.created)
        assertEquals(OutboxState.DONE, reopened.rows.value.single().state)
    }

    @Test fun discardIsExplicitAndOnlyForUndelivered() = runBlocking {
        val srv = FakeServer(json); val q = queue(store(), srv)
        q.submit(payload("x"), 5, "O", 1) { srv.call(it) }
        assertTrue(q.discard("x")); assertTrue(q.rows.value.isEmpty())
    }

    @Test fun restartPreservesTheQueueEncryptedAtRest() = runBlocking {
        val srv = FakeServer(json)
        val dir = folder.root.resolve("persist")
        val q1 = queue(store(dir), srv)
        q1.submit(payload("keep-1"), 5, "Maxfiy obyekt", 1) { srv.call(it) }
        q1.submit(payload("keep-2"), 5, "Maxfiy obyekt", 1) { srv.call(it) }
        val raw = dir.listFiles()!!.filter { it.extension == "bin" }.joinToString("") { String(it.readBytes(), Charsets.ISO_8859_1) }
        assertFalse(raw.contains("Maxfiy")); assertFalse(raw.contains("keep-1")); assertFalse(raw.contains("fakt_yoz"))
        // "restart": brand-new objects over the same files
        val q2 = queue(store(dir), srv); q2.refresh()
        assertEquals(listOf("keep-1", "keep-2"), q2.rows.value.map { it.id })
        srv.online = true
        assertEquals(DrainResult.IDLE, q2.drainNow())
        assertEquals(listOf("keep-1", "keep-2"), srv.created)         // FIFO
    }

    @Test fun anotherDeviceNeverSeesOrReplaysTheQueue() = runBlocking {
        val srv = FakeServer(json); val dir = folder.root.resolve("dev")
        queue(store(dir), srv).submit(payload("mine"), 5, "O", 1) { srv.call(it) }
        val other = queue(store(dir) { "00000000-0000-4000-8000-000000000002" }, srv); other.refresh()
        assertTrue(other.rows.value.isEmpty()); assertNull(other.unavailable.value)
        // a queue file copied under a foreign device name is refused, not replayed and not overwritten
        val copy = dir.resolve("00000000-0000-4000-8000-000000000003.bin"); dir.resolve("$device.bin").copyTo(copy)
        val thief = queue(store(dir) { "00000000-0000-4000-8000-000000000003" }, srv); thief.refresh()
        assertNotNull(thief.unavailable.value)
    }

    @Test fun corruptFileIsKeptNotOverwritten() = runBlocking {
        val srv = FakeServer(json); val dir = folder.root.resolve("bad"); dir.mkdirs()
        dir.resolve("$device.bin").writeBytes(byteArrayOf(1, 2, 3, 4))
        val q = queue(store(dir), srv)
        val r = q.submit(payload("o"), 5, "O", 1) { srv.call(it) }
        assertTrue(r is SubmitResult.NotQueued)                       // caller shows the offline error; nothing silently lost
        assertEquals(listOf<Byte>(1, 2, 3, 4), dir.resolve("$device.bin").readBytes().toList())
        assertNotNull(q.unavailable.value)
    }

    @Test fun unauthorizedPausesUntilLogin() = runBlocking {
        val srv = FakeServer(json)
        val q = OfflineWriteQueue(store(), { ApiResult(401, null) }, json)
        q.submit(payload("u"), 5, "O", 1) { srv.call(it) }
        assertEquals(DrainResult.NEEDS_LOGIN, q.drainNow())
        assertTrue(q.needsLogin.value); assertEquals(OutboxState.PAUSED, q.rows.value.single().state)
        q.resumeAfterLogin()
        assertEquals(OutboxState.PENDING, q.rows.value.single().state); assertFalse(q.needsLogin.value)
    }

    @Test fun serverAnswerIsNeverQueued() = runBlocking {
        val srv = FakeServer(json); srv.online = true; srv.rejectWith = "x"
        val q = queue(store(), srv)
        assertTrue(q.submit(payload("a"), 5, "O", 1) { srv.call(it) } is SubmitResult.Sent)
        assertTrue(q.rows.value.isEmpty())
    }
}
