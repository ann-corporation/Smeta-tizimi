package uz.anncorp.qurai.desktop

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi

/** DEMO ONLY: the "network" of the demo. [offline] = writes fail as a network error (status 0). Starts from env `QURAI_DEMO_OFLAYN=1`; the demo top bar switches it. */
class DemoNet(initialOffline: Boolean = System.getenv("QURAI_DEMO_OFLAYN") == "1") {
    var offline by mutableStateOf(initialOffline)
}

/**
 * DEMO ONLY wrapper over [DesktopDemoApi] (installed by [Services.enterDemo] only; the real [uz.anncorp.smeta.core.data.ApiClient] never sees it).
 * Fakt writes (`POST /api/sb-yoz`) fail as a network error while [DemoNet.offline] is on, otherwise they reach a server stub that records each
 * `operation_id` ONCE ([receipts]); a replay of a known id answers `takror:true` exactly like the real server, so a drained queue never doubles a document.
 */
class DemoOfflineApi(private val inner: BffApi, val net: DemoNet, private val json: Json = Json { ignoreUnknownKeys = true }) : BffApi by inner {
    private val seen = LinkedHashSet<String>()
    /** Distinct operation ids the stub has received (what a real server would have stored as documents). */
    val receipts: List<String> get() = synchronized(seen) { seen.toList() }

    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
        if (!(path.startsWith("/api/sb-yoz") && method == "POST")) return inner.bff(path, method, body, etag)
        if (net.offline) return ApiResult(0, null, "NETWORK")
        val r = inner.bff(path, method, body, etag)
        val op = ((body as? JsonObject)?.get("operation_id") as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return r
        val dup = synchronized(seen) { !seen.add(op) }
        if (!dup || !r.ok) return r
        val o = r.body as? JsonObject ?: return r
        return r.copy(body = JsonObject(o + ("takror" to JsonPrimitive(true))))
    }
}

/** Labels of the demo-only network switch (shown in the top bar only while the demo is on). */
object DemoTx {
    const val offlineOn = "Demo: tarmoq YO'Q (yoqish)"
    const val offlineOff = "Demo: tarmoqni uzish"
}
