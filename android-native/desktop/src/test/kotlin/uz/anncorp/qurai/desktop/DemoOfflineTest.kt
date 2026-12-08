package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.AMAL_FAKT
import uz.anncorp.smeta.core.data.DemoNotifications
import uz.anncorp.smeta.core.data.DrainResult
import uz.anncorp.smeta.core.data.FaktLine
import uz.anncorp.smeta.core.data.FileOutboxStore
import uz.anncorp.smeta.core.data.OfflineWriteQueue
import uz.anncorp.smeta.core.data.SecretCipher
import uz.anncorp.smeta.core.data.SubmitResult
import uz.anncorp.smeta.core.data.faktPayload
import uz.anncorp.smeta.core.data.parseNotifications
import uz.anncorp.smeta.core.db.OutboxState
import java.nio.file.Files

/** Desktop demo: notifications paging through the demo API, and the offline toggle -> queue -> drain cycle (no real network). */
class DemoOfflineTest {
    private val json = Json { ignoreUnknownKeys = true }
    private class Xor : SecretCipher {
        override fun encrypt(plain: ByteArray) = ByteArray(plain.size) { (plain[it].toInt() xor 0x5A).toByte() }
        override fun decrypt(data: ByteArray) = encrypt(data)
    }
    private val op1 = "22222222-2222-4222-8222-222222222221"
    private val op2 = "22222222-2222-4222-8222-222222222222"
    private fun payload(op: String) = faktPayload(AMAL_FAKT, 1, 101, "2026-12-04", listOf(FaktLine(1008, 1.0)), op)

    @Test fun demoApiPagesNotificationsByCursorAndUnreadFlag() = runBlocking {
        val api = DesktopDemoApi(json)
        val base = "/api/hujjat-aylanish?bolim=bildirishnomalar&limit=50"
        val p1 = parseNotifications(api.bff(base).body)!!
        assertEquals(50, p1.items.size)
        val p2 = parseNotifications(api.bff(base + "&keyin_id=" + p1.items.last().id).body)!!
        assertEquals(DemoNotifications.COUNT - 50, p2.items.size)
        val unread = parseNotifications(api.bff("$base&oqilmagan=1").body)!!
        assertTrue(unread.items.all { !it.oqildi }); assertEquals(p1.unread, unread.items.size)
        val raw = api.bff("/api/hujjat-aylanish?bolim=bildirishnomalar&limit=200").body!!.jsonObject["qatorlar"]!!.jsonArray
        assertEquals(DemoNotifications.objectIds.toSet(), raw.mapNotNull { it.jsonObject["parametrlar"]!!.jsonObject["obyekt_id"]?.jsonPrimitive?.content?.toLongOrNull() }.toSet())
    }

    @Test fun offlineToggleQueuesThenDrainsToTheStubIdempotently() = runBlocking {
        val net = DemoNet(initialOffline = true)
        val api = DemoOfflineApi(DesktopDemoApi(json), net, json)
        val dir = Files.createTempDirectory("qurai-demo-outbox").toFile()
        val q = OfflineWriteQueue(FileOutboxStore(dir, Xor(), json) { "00000000-0000-4000-8000-000000000000" }, { r -> api.bff("/api/sb-yoz", "POST", json.parseToJsonElement(r.payloadJson)) }, json)
        // offline: the write fails as a network error -> queued (this is what makes the yellow notice and the «Oflayn navbat: N» counter appear)
        val sub = q.submit(payload(op1), 101, "Demo korpus A", 1) { api.bff("/api/sb-yoz", "POST", it) }
        assertTrue(sub is SubmitResult.Queued)
        assertEquals(1, q.rows.value.count { it.state != OutboxState.DONE })
        assertTrue(api.receipts.isEmpty())
        // a drain pass while still offline keeps it queued
        assertEquals(DrainResult.RETRY_LATER, q.drainNow())
        assertEquals(1, q.rows.value.count { it.state == OutboxState.PENDING })
        assertTrue(api.receipts.isEmpty())
        // reads are not affected by the switch
        assertTrue(api.bff("/api/hujjat-aylanish?bolim=bildirishnomalar&limit=1").ok)
        // network back: the queue drains once, the stub recorded the operation id
        net.offline = false
        assertEquals(DrainResult.IDLE, q.drainNow())
        assertEquals(listOf(op1), api.receipts)
        assertTrue(q.rows.value.all { it.state == OutboxState.DONE })
        // direct write while online is a normal Sent; a replay of a known id is recognised (takror) and not stored twice
        val sent = q.submit(payload(op2), 101, "Demo korpus A", 1) { api.bff("/api/sb-yoz", "POST", it) }
        assertTrue(sent is SubmitResult.Sent && sent.result.ok)
        val replay = api.bff("/api/sb-yoz", "POST", payload(op2))
        assertEquals("true", ((replay.body as JsonObject)["takror"] as kotlinx.serialization.json.JsonPrimitive).content)
        assertEquals(listOf(op1, op2), api.receipts)
        assertEquals(DrainResult.IDLE, q.drainNow()); assertFalse(q.rows.value.any { it.state == OutboxState.PENDING })
    }

    @Test fun onlyFaktWritesAreAffectedByTheSwitch() = runBlocking {
        val api = DemoOfflineApi(DesktopDemoApi(json), DemoNet(initialOffline = true), json)
        assertEquals(0, api.bff("/api/sb-yoz", "POST", payload(op1)).status)
        assertEquals(403, api.bff("/api/sb", "POST", JsonObject(emptyMap())).status)   // other calls go to the demo server as before
        assertEquals(200, api.bff("/api/sessiya").status)
    }
}
