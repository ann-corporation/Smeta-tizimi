package uz.anncorp.smeta.core.data

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.db.OutboxState
import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue

/** A conflict is sent once; transient failures are bounded and end parked with a reason. */
class RetryLimitsTest {
    private class Store(var row: OutboxRow) : OutboxStore {
        override suspend fun nextPending(): OutboxRow? = row.takeIf { it.state == OutboxState.PENDING }
        override suspend fun get(id: String): OutboxRow = row
        override suspend fun upsert(row: OutboxRow) { this.row = row }
        override suspend fun pauseAllPending() {}
        override suspend fun purgeDoneBefore(before: Long) {}
    }
    private fun row(attempts: Int = 0) = OutboxRow("a", "fakt", "{}", 1, "o", 1, OutboxState.PENDING, attempts, null, null, 1000)

    @Test fun conflict_is_sent_once() = runBlocking<Unit> {
        val s = Store(row()); var calls = 0
        val engine = OutboxEngine(s, { calls++; ApiResult(409, null) }, Json, { 2000 })
        engine.drain(); engine.drain()
        assertEquals(1, calls); assertEquals(OutboxState.FAILED, s.row.state)
    }

    @Test fun server_failures_are_capped() = runBlocking<Unit> {
        val s = Store(row(RetryLimits.MAX_ATTEMPTS - 1)); var calls = 0
        val engine = OutboxEngine(s, { calls++; ApiResult(503, null) }, Json, { 2000 })
        engine.drain(); engine.drain()
        assertEquals(1, calls); assertEquals(OutboxState.FAILED, s.row.state)
        assertTrue(s.row.lastError!!.startsWith("rad etildi"))
    }

    @Test fun offline_is_capped_by_age_only() {
        assertFalse(RetryLimits.exhausted(true, 500, 3_600_000))
        assertFalse(RetryLimits.exhausted(true, 1, RetryLimits.MAX_AGE_MS))
        assertTrue(RetryLimits.exhausted(true, RetryLimits.MIN_AGED_ATTEMPTS, RetryLimits.MAX_AGE_MS))
        assertEquals(15_000L, RetryLimits.backoffMs(1, 30_000, 0.0))
        assertEquals(900_000L, RetryLimits.backoffMs(30, 30_000, 1.0))
    }
}
