package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The server answers a stale version with HTTP 409 (PT409 in the database, previously 40001): final, never resent. */
class VersionConflictTest {
    private fun repoFile(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    @Test fun server_contract_maps_db_conflicts_to_409_conflict() {
        val xato = repoFile("frontend/functions/_shared/xato.ts")
        assertTrue(xato.contains("PT409"))
        assertTrue(xato.contains("'CONFLICT'"))
    }

    @Test fun conflict_is_rejected_whatever_status_carries_it() {
        listOf(409 to "CONFLICT", 409 to "PT409", 500 to "40001", 500 to "PT409", 502 to "CONFLICT").forEach { (status, code) ->
            val r = ApiResult(status, null, code)
            assertEquals("$status $code", SendVerdict.REJECTED, judge(r))
            assertEquals(VERSION_CONFLICT_TEXT, rejectionReason(r))
        }
        assertEquals(VERSION_CONFLICT_TEXT, rejectionReason(ApiResult(409, null)))
    }

    @Test fun other_answers_are_unchanged() {
        assertEquals(SendVerdict.RETRY, judge(ApiResult(500, null)))
        val body = Json.parseToJsonElement("""{"ok":false,"error":"QOLDIQ_YETMAYDI"}""")
        assertEquals("QOLDIQ_YETMAYDI", rejectionReason(ApiResult(409, body, "QOLDIQ_YETMAYDI")))
    }
}