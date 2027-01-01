package uz.anncorp.smeta.core.data

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * NAMUNA OBYEKT (`t2_obyekt.namuna`): the made-up object a new customer looks at. It stays in the lists and opens, but it enters NO company total or count.
 * The mark is the database's own column; there is no rule of the app's own (never the name, never a guess). The server reports leave the sample out themselves;
 * this file is only for the few figures the apps add up on the device (object tree, F-2 registry, the draft counters of the first screen).
 * Same read and same behaviour as the site and the bot: when the mark cannot be read nothing is left out.
 */
fun namunaRequest(companyId: Long): JsonObject = buildJsonObject {
    put("jadval", "t2_obyekt"); put("filtr", "kompaniya_id=eq.$companyId&namuna=is.true"); put("ustunlar", "id,namuna"); put("limit", 200)
}

/** Only an exact `true` is a sample (the site's `lib/namuna.ts` rule): no column, null or any other value leaves the object in the totals. */
fun namunami(o: JsonObject): Boolean = (o["namuna"] as? JsonPrimitive)?.let { !it.isString && it.booleanOrNull == true } == true

/** Ids of the company's sample objects; empty also for an answer that cannot be read. */
fun parseNamuna(body: JsonElement?): Set<Long> = parseSb(body)?.rows.orEmpty().filter(::namunami).mapNotNull { it["id"].num()?.toLong()?.takeIf { id -> id > 0 } }.toSet()

/**
 * Runs [oqish] and keeps the sample objects' ids beside its answer under `n`, so one cached copy holds both. When the connection drops only for the second read,
 * the whole read counts as offline: the caller keeps its previous copy instead of storing one whose totals would take the sample in.
 */
suspend fun namunaBilan(api: BffApi, companyId: Long, oqish: suspend () -> ApiResult): ApiResult = coroutineScope {
    val belgi = async { api.bff("/api/sb", "POST", namunaRequest(companyId)) }
    val r = oqish()
    val n = belgi.await()
    val o = r.body.obj()
    val namuna = n.body
    when {
        !r.ok || o == null -> r
        n.networkError -> n
        n.ok && namuna != null -> ApiResult(r.status, JsonObject(o + ("n" to namuna)))
        else -> r
    }
}

/** The ids [namunaBilan] kept beside an answer. */
fun javobdagiNamuna(javob: JsonObject?): Set<Long> = parseNamuna(javob?.get("n"))
