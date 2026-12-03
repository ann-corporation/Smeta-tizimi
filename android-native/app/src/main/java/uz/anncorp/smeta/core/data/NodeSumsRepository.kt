package uz.anncorp.smeta.core.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity

// Room-backed cache of the shared node-sum contract (NodeSums.kt in :shared). Android only.

class NodeSumsRepository(private val api: BffApi, private val db: AppDb, private val json: Json) {
    /** Cached raw answer (works offline); parsed off the main thread. */
    fun observe(obyektId: Long): Flow<NodeSumsPack?> = db.meta().observe("tugun:$obyektId").map { s ->
        s?.let { runCatching { parseNodeSums(json.parseToJsonElement(it)) }.getOrNull() }
    }.flowOn(Dispatchers.Default)

    /** A failed call keeps the previous cache (the tree still shows the markup-free server sums). */
    suspend fun refresh(obyektId: Long): SyncResult {
        val r = api.bff(nodeSumsPath(obyektId))
        if (!r.ok) return when { r.networkError -> SyncResult.Offline; r.status == 403 -> SyncResult.Forbidden; else -> SyncResult.Failed(r.code ?: "HTTP ${r.status}") }
        if (parseNodeSums(r.body) == null) return SyncResult.Failed("BAD_SHAPE")
        db.meta().put(MetaEntity("tugun:$obyektId", r.body.toString()))
        return SyncResult.Ok
    }
}