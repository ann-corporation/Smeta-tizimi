package uz.anncorp.qurai.desktop

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.AuthEvents
import uz.anncorp.smeta.core.data.AuthRepository
import uz.anncorp.smeta.core.data.EncryptedCache
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.JarvisRepository
import uz.anncorp.smeta.core.data.JarvisOutbox
import uz.anncorp.smeta.core.data.FileOutboxStore
import uz.anncorp.smeta.core.data.OfflineWriteQueue
import uz.anncorp.smeta.core.data.SessionRepository
import uz.anncorp.smeta.core.data.TokenStore
import java.util.concurrent.TimeUnit


private const val DEMO_DEVICE_ID = "00000000-0000-4000-8000-000000000000"

/** Wires the shared (Android-free) core to Windows: DPAPI token store, encrypted cache, the same BFF client and auth as the Android app. */
class Services(apiBase: String = System.getenv("QURAI_API_BASE") ?: BuildInfo.API_BASE) {
    val json = Json { ignoreUnknownKeys = true }
    private val base = apiBase.toHttpUrl()
    private val cipher = DpapiCipher()
    val tokens = TokenStore(AppPaths.token, cipher, json)
    val events = AuthEvents()
    val cache = EncryptedCache(AppPaths.cache, cipher)

    private val http = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS).readTimeout(45, TimeUnit.SECONDS).callTimeout(60, TimeUnit.SECONDS).build()

    private val realApi = ApiClient(base, tokens, events, json, BuildInfo.VERSION, http)
    private val jonli = ZiddiyatApi(realApi)
    /** The API in use: the real one, or [DesktopDemoApi] while the demo is on (the saved real session is never touched by the demo). */
    var api: uz.anncorp.smeta.core.data.BffApi = jonli; private set
    var demo = false; private set
    /** Demo-only switchable "network" (null outside the demo). */
    var demoNet: DemoNet? = null; private set
    // Unsaved drafts are not read-cache entries: clearing offline copies must not delete them.
    val jarvisOutbox = JarvisOutbox(java.io.File(AppPaths.root, "jarvis-outbox"), cipher, json) {
        if (demo) "00000000-0000-4000-8000-000000000000" else tokens.load()?.deviceId
    }
    /** Offline write queue (fakt writes): encrypted at rest with the same DPAPI cipher, one file per device credential; replayed with the original operation_id. */
    val offline = OfflineWriteQueue(
        // Demo: a fixed synthetic device id gives the demo its own queue file (it used to be "unavailable"), so the demo offline switch can queue and drain.
        FileOutboxStore(java.io.File(AppPaths.root, "outbox"), cipher, json) { if (demo) DEMO_DEVICE_ID else tokens.load()?.deviceId },
        { row -> api.bff("/api/sb-yoz", "POST", json.parseToJsonElement(row.payloadJson)) },
        json,
    )
    /** Confirmed file sends waiting for the network (encrypted on disk, bound to this device credential). */
    val skanNavbat = uz.anncorp.smeta.core.skaner.SkanNavbat(java.io.File(AppPaths.root, "skaner"), cipher) { if (demo) null else tokens.load()?.deviceId }
    /** One send of a queued scan: upload, then link - the same steps as the manual send. */
    suspend fun skanYubor(id: String, payload: String, saqla: (String) -> Unit): ApiResult =
        uz.anncorp.smeta.core.skaner.SkanYuboruvchi(realApi, skanNavbat::oqi, { _, p -> saqla(p) },
            { _, _, _ -> ApiResult(422, kotlinx.serialization.json.JsonObject(emptyMap()), "BAD_PAYLOAD") }).yubor(id, payload)

    val auth = AuthRepository(
        base, tokens, json, BuildInfo.VERSION,
        deviceName = { System.getenv("COMPUTERNAME") ?: "Windows" },
        osName = { System.getProperty("os.name") ?: "Windows" },
        base = http,
        platform = uz.anncorp.smeta.core.data.PLATFORM_WINDOWS,
    )
    /** Suhbatlar ro'yxati (POST /api/suhbat): sayt va Android bilan bitta BFF, qurilma Bearer'i [ApiClient.http] interceptor'i orqali. Demo'da ishlatilmaydi. */
    val suhbat by lazy { uz.anncorp.smeta.core.suhbat.SuhbatKlient(realApi.http, base) }
    /** F3 push: bitta WebSocket (`/api/suhbat-ws`): bildirish/kutilmoqda/balans signallari va suhbat o'qilmaganlari. Polling o'rniga. Demo'da ulanmaydi. */
    val push by lazy { uz.anncorp.smeta.core.suhbat.PushUlanish(realApi.http, base) }
    private val suhbatHttp by lazy { uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient.http(realApi.http, base) }
    /** Inside a chat (history, send, read cursor, new chat, privacy): the same POST /api/suhbat; the demo answers from synthetic chats ([DemoSuhbat]). */
    val suhbatIchi: uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient get() = if (demo) demoSuhbat else suhbatHttp
    private val demoSuhbat by lazy { DemoSuhbat.klient { demoNet?.offline == true } }
    private val mediaHttp by lazy { uz.anncorp.smeta.core.suhbat.SuhbatMediaKlient(realApi.http, base) }
    private val demoMedia by lazy { DemoSuhbat.media { demoNet?.offline == true } }
    /** Chat files: /api/suhbat-media (same Bearer); demo answers from memory. */
    val suhbatMedia: uz.anncorp.smeta.core.suhbat.SuhbatMediaYol get() = if (demo) demoMedia else mediaHttp
    /** Unsent chat messages and drafts, encrypted per device credential. */
    val suhbatNavbat by lazy {
        uz.anncorp.smeta.core.suhbat.SuhbatNavbat({ suhbatIchi }, { suhbatMedia }, java.io.File(AppPaths.root, "suhbat-navbat"), cipher, { if (demo) DEMO_DEVICE_ID else tokens.load()?.deviceId })
    }
    var session = SessionRepository(realApi, json); private set
    var jarvis = JarvisRepository(realApi); private set

    fun enterDemo() {
        demo = true
        val d = DesktopDemoApi(json)
        val net = DemoNet().also { demoNet = it }
        api = DemoOfflineApi(d, net, json); session = SessionRepository(d, json); jarvis = JarvisRepository(d)
        cache.scope(-1L); Log.i("demo on")
    }
    private fun leaveDemo() {
        demo = false; demoNet = null; api = jonli; session = SessionRepository(realApi, json); jarvis = JarvisRepository(realApi); Log.i("demo off")
    }

    /** Server read with an encrypted offline copy: fresh answer is stored, a network failure falls back to the stored copy (72 h). */
    suspend fun <T> read(key: String, call: suspend () -> ApiResult, parse: (JsonElement?) -> T?): Loaded<T> {
        val r = call()
        if (r.ok) {
            val parsed = parse(r.body)
            if (parsed == null) { Log.i("read $key bad-shape"); return Loaded.Failed("BAD_SHAPE") }
            r.body?.let { cache.put(key, it.toString()) }
            Log.i("read $key ok")
            return Loaded.Fresh(parsed)
        }
        if (r.status == 403) { Log.i("read $key forbidden"); return Loaded.Forbidden }
        if (r.networkError) {
            val c = cache.get(key)
            Log.i("read $key offline cache=${c != null}")
            val parsed = c?.let { parse(runCatching { json.parseToJsonElement(it.second) }.getOrNull()) }
            return if (c != null && parsed != null) Loaded.Offline(parsed, c.first) else Loaded.NoData
        }
        Log.i("read $key http=${r.status}")
        return Loaded.Failed(r.code ?: "HTTP ${r.status}")
    }

    private val lastUserFile = java.io.File(AppPaths.root, "me.bin")
    fun saveLastUser(s: String) { runCatching { lastUserFile.writeBytes(cipher.encrypt(s.toByteArray())) } }
    fun loadLastUser(): String? = runCatching { String(cipher.decrypt(lastUserFile.readBytes())) }.getOrNull()

    fun signOut() {
        if (demo) { leaveDemo(); events.emitLogout(); return }
        tokens.clear(); cache.wipe(); lastUserFile.delete(); events.emitLogout(); Log.i("signed out")
    }
}
