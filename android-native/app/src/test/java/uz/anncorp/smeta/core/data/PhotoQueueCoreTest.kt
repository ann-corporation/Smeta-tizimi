package uz.anncorp.smeta.core.data

import androidx.work.NetworkType
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.RequestBody
import okio.Buffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.media.ImageMath

/** Offline photo queue: state machine, idempotent re-upload, cleanup only after the server confirmed, failures kept with a reason. */
class PhotoQueueCoreTest {
    private val bytes = ByteArray(400) { (it * 11).toByte() }
    private val BASE = System.currentTimeMillis()
    private val sha = ImageMath.sha256Hex(bytes)
    private fun job(size: Int = bytes.size, sha: String = this.sha) = PhotoJob("/x/p.jpg", sha, size, 8, 21, null, "2026-12-04", null, null, "beton")
    private fun entry(id: String, j: PhotoJob = job(), state: String = OutboxState.PENDING, kind: String = KIND_PHOTO, at: Long = BASE) =
        OutboxEntity(id, kind, j.toJson().toString(), 21, "Obj", 1, state, 0, null, null, at)

    private class Api(var upload: Int = 200, var link: Int = 200) : BffApi {
        val uploadOps = mutableListOf<String?>(); val uploadShas = mutableListOf<String?>(); var uploads = 0
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult =
            if (link != 200) ApiResult(link, null) else ApiResult(200, buildJsonObject { put("ok", true); put("id", 90) })
        override suspend fun upload(companyId: Long, obyektId: Long, body: RequestBody): ApiResult {
            uploads++
            val b = Buffer(); body.writeTo(b); val t = b.readString(Charsets.ISO_8859_1)
            fun field(n: String) = Regex("""name="$n"\r\n(?:Content-[^\r]+\r\n)*\r\n([^\r]+)""").find(t)?.groupValues?.get(1)
            uploadOps += field("operation_id"); uploadShas += field("sha256")
            return if (upload != 200) ApiResult(upload, null) else ApiResult(200, buildJsonObject { put("ok", true); put("document_id", 77) })
        }
    }

    private class Sched : OutboxScheduler { var calls = 0; override fun schedule() { calls++ } }

    // -- failure reasons -------------------------------------------------------------------------------------------------------------

    @Test fun failureReasonsAreTyped() {
        assertEquals(PhotoFailure.NONE, photoFailure(null))
        assertEquals(PhotoFailure.FILE_MISSING, photoFailure("FILE_MISSING"))
        assertEquals(PhotoFailure.FILE_CORRUPT, photoFailure("FILE_CORRUPT"))
        assertEquals(PhotoFailure.TOO_LARGE, photoFailure("TOO_LARGE"))
        assertEquals(PhotoFailure.TOO_LARGE, photoFailure("BODY_TOO_LARGE"))
        assertEquals(PhotoFailure.TOO_LARGE, photoFailure("HTTP 413"))
        assertEquals(PhotoFailure.NETWORK, photoFailure("network"))
        assertEquals(PhotoFailure.SERVER, photoFailure("HTTP 503"))
        assertEquals(PhotoFailure.REJECTED, photoFailure("UNSUPPORTED_TYPE"))
    }

    @Test fun queueItemsListOnlyPhotosOldestFirst() {
        val items = photoQueueItems(listOf(entry("b", at = BASE + 2000), entry("fact", kind = "fakt_yoz_v2", at = BASE + 500), entry("a", at = BASE + 1000), entry("x", j = job(), at = BASE + 1500).copy(payloadJson = "nope")))
        assertEquals(listOf("a", "x", "b"), items.map { it.id })
        assertEquals(PhotoFailure.BAD_PAYLOAD, items[1].failure)
        assertEquals(bytes.size, items[0].size); assertEquals("beton", items[0].note); assertFalse(items[0].hasRow)
    }

    // -- size ceiling and compression -----------------------------------------------------------------------------------------------

    @Test fun qualityLadderStopsAtTheFirstFit() {
        val tried = mutableListOf<Int>()
        val out = ImageMath.encodeWithin(1000) { q -> tried += q; ByteArray(q * 20) }       // 85->1700, 75->1500, 65->1300, 55->1100, 45->900
        assertEquals(listOf(85, 75, 65, 55, 45), tried); assertEquals(900, out.size)
    }

    @Test fun qualityLadderReturnsTheSmallestWhenNothingFits() {
        val out = ImageMath.encodeWithin(10) { q -> ByteArray(q * 20) }
        assertEquals(35 * 20, out.size)
    }

    @Test fun oversizedFileIsRejectedBeforeAnyUploadAndStays() = runBlocking {
        val big = ByteArray(PHOTO_MAX_UPLOAD_BYTES + 1)
        val dao = FakeOutboxDao(); val e = entry("big", job(big.size, ImageMath.sha256Hex(big))); dao.insertIgnore(e)
        val api = Api(); val deleted = mutableListOf<String>()
        val r = PhotoSender(api, dao, { big }, { deleted += it }).send(e)
        assertEquals(SendVerdict.REJECTED, judge(r)); assertEquals("TOO_LARGE", rejectionReason(r))
        assertEquals(0, api.uploads); assertTrue(deleted.isEmpty())
    }

    // -- state machine ----------------------------------------------------------------------------------------------------------------

    @Test fun rejectedThenRetriedThenDeliveredKeepsTheFileUntilConfirmed() = runBlocking {
        val dao = FakeOutboxDao(); val sched = Sched(); val deleted = mutableListOf<String>()
        var file: ByteArray? = null
        val sender = PhotoSender(Api(), dao, { file }, { deleted += it })
        val processor = OutboxProcessor(dao, { sender.send(it) }, Json)
        dao.insertIgnore(entry("p1"))

        assertEquals(DrainResult.IDLE, processor.drain())                                   // file missing: rejected, does not block the drain
        val failed = dao.get("p1")!!
        assertEquals(OutboxState.FAILED, failed.state); assertEquals("FILE_MISSING", failed.lastError); assertEquals(1, failed.attempts)
        assertTrue("a rejected photo keeps its file", deleted.isEmpty())

        val repo = OutboxRepository(dao, sched) { }
        assertEquals(1, PhotoQueueActions(repo, sched).retryAllFailed())                    // user: retry all
        assertEquals(OutboxState.PENDING, dao.get("p1")!!.state); assertNull(dao.get("p1")!!.lastError); assertTrue(sched.calls >= 2)

        file = bytes
        processor.drain()
        assertEquals(OutboxState.DONE, dao.get("p1")!!.state)
        assertEquals(listOf("/x/p.jpg"), deleted)                                           // deleted exactly once, only after the server confirmed
    }

    @Test fun networkFailureKeepsTheEntryQueuedWithReasonAndAttempts() = runBlocking {
        val dao = FakeOutboxDao(); dao.insertIgnore(entry("p2")); val deleted = mutableListOf<String>()
        val sender = PhotoSender(Api(upload = 0), dao, { bytes }, { deleted += it })
        assertEquals(DrainResult.RETRY_LATER, OutboxProcessor(dao, { sender.send(it) }, Json).drain())
        val e = dao.get("p2")!!
        assertEquals(OutboxState.PENDING, e.state); assertEquals(1, e.attempts)
        assertEquals(PhotoFailure.NETWORK, photoFailure(e.lastError)); assertTrue(deleted.isEmpty())
    }

    // -- idempotency --------------------------------------------------------------------------------------------------------------------

    @Test fun reUploadAfterALostAnswerCarriesTheSameOperationIdAndHash() = runBlocking {
        val dao = FakeOutboxDao(); val e = entry("op-77"); dao.insertIgnore(e)
        val api = Api(link = 503)
        PhotoSender(api, dao, { bytes }, {}).send(e)                                        // upload ok, link failed
        // The phone died before the progress was saved: the entry is back to the state it was enqueued in.
        dao.upsert(dao.get("op-77")!!.copy(payloadJson = job().toJson().toString()))
        PhotoSender(api, dao, { bytes }, {}).send(dao.get("op-77")!!)
        assertEquals(2, api.uploads)
        assertEquals(listOf("op-77", "op-77"), api.uploadOps); assertEquals(listOf(sha, sha), api.uploadShas)   // server dedupes on these
    }

    @Test fun enqueueingTheSameOperationTwiceCreatesOneEntry() = runBlocking {
        val dao = FakeOutboxDao(); val repo = OutboxRepository(dao, Sched()) { }
        assertTrue(repo.enqueue(entry("dup"))); assertFalse(repo.enqueue(entry("dup")))
        assertEquals(1, dao.rows.value.size)
    }

    @Test fun resumedEntryDoesNotUploadTheBytesAgain() = runBlocking {
        val dao = FakeOutboxDao(); val e = entry("op-8"); dao.insertIgnore(e)
        val api = Api(link = 503); PhotoSender(api, dao, { bytes }, {}).send(e)
        api.link = 200
        assertTrue(PhotoSender(api, dao, { bytes }, {}).send(dao.get("op-8")!!).ok)
        assertEquals(1, api.uploads)
    }

    // -- cleanup only after confirm ----------------------------------------------------------------------------------------------

    @Test fun fileSurvivesEveryFailingStep() = runBlocking {
        for ((up, link) in listOf(503 to 200, 0 to 200, 200 to 503, 200 to 0, 422 to 200)) {
            val dao = FakeOutboxDao(); val e = entry("s$up$link"); dao.insertIgnore(e); val deleted = mutableListOf<String>()
            val r = PhotoSender(Api(up, link), dao, { bytes }, { deleted += it }).send(e)
            assertFalse("step $up/$link must fail", r.ok); assertTrue("file kept at $up/$link", deleted.isEmpty())
        }
    }

    @Test fun serverRefusalOkFalseKeepsTheFile() = runBlocking {
        val dao = FakeOutboxDao(); val e = entry("ok-false"); dao.insertIgnore(e); val deleted = mutableListOf<String>()
        val api = object : BffApi {
            override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?) = ApiResult(200, buildJsonObject { put("ok", true); put("id", 1) })
            override suspend fun upload(companyId: Long, obyektId: Long, body: RequestBody) = ApiResult(200, buildJsonObject { put("ok", false); put("code", "QUOTA") })
        }
        val r = PhotoSender(api, dao, { bytes }, { deleted += it }).send(e)
        assertEquals(SendVerdict.REJECTED, judge(r)); assertTrue(deleted.isEmpty())
    }

    @Test fun discardRemovesTheFileOnlyOfUndeliveredEntries() = runBlocking {
        val dao = FakeOutboxDao(); val sched = Sched(); val cleaned = mutableListOf<String>()
        val repo = OutboxRepository(dao, sched) { cleaned += it.id }
        dao.insertIgnore(entry("failed", state = OutboxState.FAILED)); dao.insertIgnore(entry("done", state = OutboxState.DONE))
        val actions = PhotoQueueActions(repo, sched)
        actions.discard("done"); actions.discard("failed")
        assertEquals(listOf("failed"), cleaned)                                             // delivered history: no file to remove
        assertNull(dao.get("failed"))
    }

    @Test fun retryAllAndDiscardFailedTouchOnlyRejectedPhotos() = runBlocking {
        val dao = FakeOutboxDao(); val sched = Sched(); val cleaned = mutableListOf<String>()
        val repo = OutboxRepository(dao, sched) { cleaned += it.id }
        dao.insertIgnore(entry("ph-failed", state = OutboxState.FAILED)); dao.insertIgnore(entry("ph-pending"))
        dao.insertIgnore(entry("fact-failed", kind = "fakt_yoz_v2", state = OutboxState.FAILED))
        val actions = PhotoQueueActions(repo, sched)
        assertEquals(1, actions.discardFailed())
        assertEquals(listOf("ph-failed"), cleaned)
        assertEquals(setOf("ph-pending", "fact-failed"), dao.rows.value.map { it.id }.toSet())
        assertEquals(0, actions.retryAllFailed())
        assertEquals(OutboxState.FAILED, dao.get("fact-failed")!!.state)                    // a failed fact write is not a photo: untouched
        assertNotNull(dao.get("ph-pending"))
    }

    // -- schedule -----------------------------------------------------------------------------------------------------------------------

    @Test fun photoDrainWaitsForNetworkAndAHealthyBattery() {
        val c = photoConstraints()
        assertEquals(NetworkType.CONNECTED, c.requiredNetworkType); assertTrue(c.requiresBatteryNotLow())
        assertEquals("qurai-foto-navbat", PhotoWorkScheduler.UNIQUE)
    }
}
