package uz.anncorp.smeta.core.data

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity

// Android-only cache + sync of the boss panel (Room). The pure contract and parsing live in :shared (Rahbar.kt, same package).
class RahbarRepository(private val api: BffApi, private val db: AppDb, private val json: Json, private val money: MoneyRepository) {
    /** Cached panel for offline reading (the raw server object is stored; parsing is pure). */
    fun observe(companyId: Long): Flow<RahbarPanelData?> = db.meta().observe("rahbar:$companyId").map { s ->
        s?.let { runCatching { parseRahbarFull(json.parseToJsonElement(it) as? JsonObject) }.getOrNull() }
    }

    fun lastUpdated(companyId: Long): Flow<Long?> = db.meta().observe("rahbar_ts:$companyId").map { it?.toLongOrNull() }

    suspend fun refresh(companyId: Long, now: Long = System.currentTimeMillis()): SyncResult {
        val r = api.bff("/api/sb", "POST", rahbarPanelRequest(companyId))
        if (!r.ok) return when { r.networkError -> SyncResult.Offline; r.status == 403 -> SyncResult.Forbidden; else -> SyncResult.Failed(r.code ?: "HTTP ${r.status}") }
        val natija = rahbarNatija(r.body) ?: return SyncResult.Failed("BAD_SHAPE")
        if (parseRahbarFull(natija) == null) return SyncResult.Failed("BAD_SHAPE")
        db.meta().put(MetaEntity("rahbar:$companyId", natija.toString()))
        db.meta().put(MetaEntity("rahbar_ts:$companyId", now.toString()))
        parseRahbarPanel(r.body)?.let { money.store(it) }
        return SyncResult.Ok
    }
}
