package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.feature.hse.KIND_HODISA
import uz.anncorp.smeta.feature.hse.hodisaYubor
import uz.anncorp.smeta.feature.hse.isHodisaKind
import uz.anncorp.smeta.feature.hse.sbYozNatijasi
import uz.anncorp.smeta.feature.naryad.isImzoKind
import uz.anncorp.smeta.feature.omborasbob.OMBOR_BUYRUQ
import uz.anncorp.smeta.feature.omborasbob.isOmborAsbobKind
import java.io.File

/** On-site entries of the outbox: work-order signature, incident with photos, answer to a hazard report, warehouse tool. */
fun maydonmi(kind: String): Boolean = isImzoKind(kind) || isHodisaKind(kind) || isOmborAsbobKind(kind)

/** Sends one of them, only under the name of the person who wrote it (a site phone changes hands, NavbatEgasi.kt). */
suspend fun maydonYubor(e: OutboxEntity, db: AppDb, api: BffApi, json: Json): ApiResult {
    val yuk = json.parseToJsonElement(e.payloadJson)
    egaToxtatdi(yuk, db.meta().get(SESSIYA_KIM)?.toLongOrNull())?.let { return it }
    return when {
        // Incident, upload, link: the progress is kept in the entry, a local file goes only after the server has it linked.
        e.kind == KIND_HODISA -> hodisaYubor(api, e.id, e.payloadJson, { f -> runCatching { File(f).takeIf { it.isFile }?.readBytes() }.getOrNull() }, { f -> runCatching { File(f).delete() } }) { p ->
            db.outbox().get(e.id)?.let { db.outbox().upsert(it.copy(payloadJson = egaBilan(json.parseToJsonElement(p).jsonObject, egasi(yuk)).toString())) }
        }
        // Tools go to the warehouse command endpoint, exactly as on the site.
        isOmborAsbobKind(e.kind) -> api.bff(OMBOR_BUYRUQ, "POST", egasiz(yuk))
        else -> sbYozNatijasi(api.bff("/api/sb-yoz", "POST", egasiz(yuk)))
    }
}
