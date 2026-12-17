package uz.anncorp.smeta.core.data

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import javax.inject.Inject
import javax.inject.Singleton

/* Offline-cached repository of the resource statement; the pure parts (ResursLine, buildResourceStatement, filters) live in :shared (ResursVedPure.kt) and are reused by the Windows app. */

@Singleton
class ResursRepository @Inject constructor(private val api: BffApi, private val db: AppDb, private val json: Json) {
    fun observe(objectId: Long): Flow<List<ResursCategory>?> = db.meta().observe("resurs:$objectId").map { s ->
        s?.let { runCatching { json.decodeFromString<List<ResursCategory>>(it) }.getOrNull() }
    }

    fun lastUpdated(objectId: Long): Flow<Long?> = db.meta().observe("resurs_ts:$objectId").map { it?.toLongOrNull() }

    suspend fun refresh(objectId: Long, now: Long = System.currentTimeMillis()): SyncResult {
        val all = ArrayList<JsonObject>()
        for (kind in RESOURCE_KINDS) {
            val r = api.bff("/api/sb", "POST", resourceRequest(objectId, kind))
            if (!r.ok) return when { r.networkError -> SyncResult.Offline; r.status == 403 -> SyncResult.Forbidden; else -> SyncResult.Failed(r.code ?: "HTTP ${r.status}") }
            val rows = parseSb(r.body) ?: return SyncResult.Failed("BAD_SHAPE")
            if (!rows.complete) return SyncResult.Failed("INCOMPLETE")
            all += rows.rows
        }
        db.meta().put(MetaEntity("resurs:$objectId", json.encodeToString(buildResourceStatement(all))))
        db.meta().put(MetaEntity("resurs_ts:$objectId", now.toString()))
        return SyncResult.Ok
    }
}
