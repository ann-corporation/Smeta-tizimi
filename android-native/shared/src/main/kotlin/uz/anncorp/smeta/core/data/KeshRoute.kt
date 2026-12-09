package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Hisob keshi (server PR #971): the three heavy reads below are served by cached wrappers `t2_kesh_*_v1`. A cached wrapper WRITES the cache,
 * so PostgREST accepts it only as POST/RPC; `/api/sb` stays a GET-only proxy and keeps the original (uncached) functions. The clients keep
 * building the same `{"soro": ...}` requests (demo servers, caches and tests key on them); the REAL transport ([ApiClient]) re-routes just
 * these three to the allow-listed POST `/api/kesh` with `{"rpc": ...}` and the same arguments. The response shape is identical (`ok`, `natija`).
 * `akt_reestr_kompaniya_v1` (company-wide registry) has no cached wrapper and stays on `/api/sb`.
 */
internal val KESH_SORO: Map<String, String> = mapOf(
    "rahbar_panel_v1" to "t2_kesh_rahbar_panel_v1",
    "akt_reestr_obyekt_v1" to "t2_kesh_akt_reestr_v1",
    "akt_summa_paket_v1" to "t2_kesh_akt_summa_v1",
)

/** (path, body) as sent to the BFF; unchanged unless this is a POST `/api/sb` read of one of [KESH_SORO]. */
internal fun keshRoute(path: String, method: String, body: JsonElement?): Pair<String, JsonElement?> {
    if (method != "POST" || path != "/api/sb" || body !is JsonObject) return path to body
    val rpc = KESH_SORO[(body["soro"] as? JsonPrimitive)?.takeIf { it.isString }?.content] ?: return path to body
    val routed = LinkedHashMap<String, JsonElement>()
    routed["rpc"] = JsonPrimitive(rpc)
    for ((k, v) in body) if (k != "soro") routed[k] = v
    return "/api/kesh" to JsonObject(routed)
}
