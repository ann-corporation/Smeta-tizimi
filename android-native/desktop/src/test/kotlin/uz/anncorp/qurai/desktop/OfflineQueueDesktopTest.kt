package uz.anncorp.qurai.desktop

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.AMAL_FAKT
import uz.anncorp.smeta.core.data.DrainResult
import uz.anncorp.smeta.core.data.FaktLine
import uz.anncorp.smeta.core.data.FileOutboxStore
import uz.anncorp.smeta.core.data.OfflineWriteQueue
import uz.anncorp.smeta.core.data.SecretCipher
import uz.anncorp.smeta.core.data.SubmitResult
import uz.anncorp.smeta.core.data.faktPayload
import uz.anncorp.smeta.core.db.OutboxState
import java.nio.file.Files

/** The Windows wiring: the real DPAPI cipher, the same factories the app uses, and a restart over the same files. */
class OfflineQueueDesktopTest {
    private val json = Json { ignoreUnknownKeys = true }
    private val device = "00000000-0000-4000-8000-0000000000aa"
    private val windows = System.getProperty("os.name").orEmpty().startsWith("Windows")
    private class Xor : SecretCipher {
        override fun encrypt(plain: ByteArray) = ByteArray(plain.size) { (plain[it].toInt() xor 0x5A).toByte() }
        override fun decrypt(data: ByteArray) = encrypt(data)
    }
    private fun cipher(): SecretCipher = if (windows) DpapiCipher() else Xor()

    @Test fun offlineFaktSurvivesRestartIsEncryptedAndReplaysOnce() = runBlocking {
        val dir = Files.createTempDirectory("qurai-outbox").toFile()
        val seen = mutableListOf<String>(); var online = false
        fun server(p: JsonObject): ApiResult {
            val op = (p["operation_id"] as kotlinx.serialization.json.JsonPrimitive).content
            if (!online) return ApiResult(0, null)
            val dup = op in seen; if (!dup) seen += op
            return ApiResult(200, json.parseToJsonElement("""{"ok":true,"raqam":"F-1","takror":$dup}"""))
        }
        fun queue() = OfflineWriteQueue(FileOutboxStore(dir, cipher(), json) { device }, { r -> server(json.parseToJsonElement(r.payloadJson) as JsonObject) }, json)
        val q1 = queue()
        val p = faktPayload(AMAL_FAKT, 1, 7, "2026-12-03", listOf(FaktLine(3, 1.5)), "11111111-1111-4111-8111-111111111111")
        assertTrue(q1.submit(p, 7, "Maxfiy obyekt", 1) { server(it) } is SubmitResult.Queued)
        val raw = dir.listFiles()!!.filter { it.extension == "bin" }.joinToString("") { String(it.readBytes(), Charsets.ISO_8859_1) }
        assertFalse(raw.contains("Maxfiy")); assertFalse(raw.contains("11111111-1111"))
        // restart + reconnect
        val q2 = queue(); q2.refresh()
        assertEquals(1, q2.rows.value.size)
        online = true
        assertEquals(DrainResult.IDLE, q2.drainNow())
        assertEquals(listOf("11111111-1111-4111-8111-111111111111"), seen)
        assertEquals(OutboxState.DONE, q2.rows.value.single().state)
        assertEquals(DrainResult.IDLE, queue().drainNow())
        assertEquals(1, seen.size)
    }
}
