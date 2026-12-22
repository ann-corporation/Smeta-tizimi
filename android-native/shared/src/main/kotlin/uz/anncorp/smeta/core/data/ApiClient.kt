package uz.anncorp.smeta.core.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import uz.anncorp.smeta.core.security.StepUpHandler
import uz.anncorp.smeta.core.security.TasdiqStore
import java.io.IOException
import java.util.UUID

const val ANDROID_ORIGIN = "app://qurai-android"
const val VERSION_HEADER = "X-Smeta-Desktop-Version"
const val STEP_UP_CODE = "STEP_UP_KERAK"
private const val AVATAR_PATH = "/api/mobil/avatar"
/** Identity reads that may be served from the session memo (revalidated after [MEMO_TTL_MS]); /api/sessiya is deliberately NOT here (revocation checks stay live). */
private val MEMO_PATHS = setOf("/api/profil", "/api/company?me=1")
private const val MEMO_TTL_MS = 60_000L
/** One merged identity packet (/api/men: role, companies, balances, modules, permissions); the two reads below are served from it (5 min memo). */
private const val MEN_PATH = "/api/men"
private const val MEN_TTL_MS = 5 * 60_000L
private const val MODULLARIM_PREFIX = "/api/modullarim?kompaniya_id="
private const val AVATAR_READ_MAX = 3L * 1024 * 1024

/** Emits when the server rejects the device credential or the user signs out; the UI returns to Login. */
class AuthEvents {
    private val _logout = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val logout: SharedFlow<Unit> = _logout.asSharedFlow()
    fun emitLogout() { _logout.tryEmit(Unit) }
}

/**
 * Adds the native-app identity headers. The Bearer token is attached when present; a 401 on an authenticated
 * request means the device was revoked or expired, so the token is dropped and [onUnauthorized] fires.
 */
class NativeHeadersInterceptor(
    private val tokenProvider: () -> String?,
    private val versionName: String,
    private val onUnauthorized: () -> Unit,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokenProvider()
        val b = chain.request().newBuilder()
            .header("Origin", ANDROID_ORIGIN)
            .header(VERSION_HEADER, versionName)
        if (token != null) b.header("Authorization", "Bearer $token")
        val response = chain.proceed(b.build())
        if (token != null && response.code == 401) onUnauthorized()
        return response
    }
}

/** Result of a call through the BFF. [status]==0 means the network failed before any HTTP answer. */
data class ApiResult(val status: Int, val body: JsonElement?, val code: String? = null, val etag: String? = null) {
    val ok get() = status in 200..299
    val networkError get() = status == 0
    val unauthorized get() = status == 401
}

/** Binary answer of a BFF GET (documents). [status]==0 = network failure; [code] is the server error code of a JSON error body. */
class BytesResult(val status: Int, val bytes: ByteArray?, val mime: String? = null, val filename: String? = null, val code: String? = null) {
    val ok get() = status in 200..299
}

/** The only thing feature repositories need from the network layer; a debug-only demo implementation exists. */
interface BffApi {
    suspend fun bff(path: String, method: String = "GET", body: JsonElement? = null, etag: String? = null): ApiResult

    /** Binary GET through the BFF (document download). Answers larger than [maxBytes] are refused with status 413. */
    suspend fun bffBytes(path: String, maxBytes: Long): BytesResult = BytesResult(404, null)

    /** Binary POST through the BFF (server-side document generation: the server returns the final XLSX/PDF). Same limits/errors as [bffBytes]. */
    suspend fun bffPostBytes(path: String, body: JsonElement, maxBytes: Long): BytesResult = BytesResult(404, null)

    /** Multipart upload through POST /api/mobil/yukla (the canonical document upload; tenant scope travels in the query). */
    suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult

    /** Multipart upload into the Disk (POST /api/mobil/hujjat-yukla: one file up to 25 MB, device-bound actor; quota/permission/MIME are enforced by the same server code as the site). */
    suspend fun diskUpload(body: okhttp3.RequestBody): ApiResult = ApiResult(404, null)

    /** Company-level system-document upload (Disk save of a generated Excel): POST /api/mobil/yukla; [obyektId] null = no obyekt_id (company scope), like the site. */
    suspend fun tizimUpload(companyId: Long, obyektId: Long?, body: okhttp3.RequestBody): ApiResult = ApiResult(404, null)

    /** Freight-trip proof photo / receiver signature (POST /api/mobil/yuk-dalil: multipart `fayl` + `operation_id`, JPEG/PNG/WebP up to 2 MiB). Answer `{ok, r2_kalit, sha256}`. */
    suspend fun yukDalilUpload(body: okhttp3.RequestBody): ApiResult = ApiResult(404, null)

    /** One-time (30 s) link that signs the in-app WebView into the website page [path] (POST /api/mobil/web-bilet; body "url"). */
    suspend fun webTicket(path: String): ApiResult = ApiResult(404, null)

    /** The user's own profile photo (GET /api/mobil/avatar): bytes, or status 404 when none. */
    suspend fun avatarGet(): BytesResult = BytesResult(404, null)

    /** Replaces the photo with already cropped/downsized image bytes ([mime] image/jpeg | png | webp; server cap 2 MiB, magic bytes verified). */
    suspend fun avatarPut(bytes: ByteArray, mime: String): ApiResult = ApiResult(404, null)

    suspend fun avatarDelete(): ApiResult = ApiResult(404, null)
}

class ApiClient(
    private val baseUrl: HttpUrl,
    private val tokens: TokenStore,
    private val events: AuthEvents,
    private val json: Json,
    versionName: String,
    base: OkHttpClient = OkHttpClient(),
    /** In-memory step-up marker sent as envelope field 	asdiq (QULF). */
    private val tasdiq: TasdiqStore? = null,
) : BffApi {
    /** Set by the app-lock controller; asked to confirm (PIN/biometrics) when the server answers 403 STEP_UP_KERAK. Null = no step-up UI (tests, demo). */
    @Volatile var stepUp: StepUpHandler? = null

    val http: OkHttpClient = base.newBuilder()
        .addInterceptor(NativeHeadersInterceptor({ tokens.token() }, versionName) { tokens.clear(); memo.clear(); events.emitLogout() })
        .build()

    /** Photo / avatar uploads on a slow mobile link: the default 10 s write and 45 s call limits cut a 1 MB body off half way. Same interceptors, longer limits. */
    private val uploadHttp: OkHttpClient = http.newBuilder()
        .writeTimeout(60, java.util.concurrent.TimeUnit.SECONDS).readTimeout(60, java.util.concurrent.TimeUnit.SECONDS)
        .callTimeout(150, java.util.concurrent.TimeUnit.SECONDS).build()

    // ---- KAM-SOROV (AGENTS.md §7): fewer requests against the throttled Free database ----
    /** Identical plain GETs in flight share ONE network call (single-flight); results are not cached by this alone. */
    private val inflight = java.util.concurrent.ConcurrentHashMap<String, kotlinx.coroutines.CompletableDeferred<ApiResult>>()
    /** Session memo of the two idempotent identity reads only ([MEMO_PATHS]); cleared by any non-GET call, sign-out and 401. */
    private val memo = java.util.concurrent.ConcurrentHashMap<String, Pair<Long, ApiResult>>()
    internal var nowMs: () -> Long = { System.currentTimeMillis() }

    /** Drops the memoized identity reads (explicit user action: pull-to-refresh, account switch). */
    fun invalidateMemo() { memo.clear() }

    /** Calls an allow-listed API path through POST /api/mobil/bff (the server derives all authority from the device). */
    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
        if (method != "GET") {
            memo.clear()
            return bffStepUp(path, method, body, etag).also { memo.clear() }   // a write (e.g. profile update) must be visible on the next read
        }
        if (body != null || etag != null) return bffStepUp(path, method, body, etag)
        return coalesced(path)
    }

    private suspend fun coalesced(path: String): ApiResult {
        if (path == "/api/company?me=1" || path.startsWith(MODULLARIM_PREFIX)) menSlice(path)?.let { return it }
        val key = (tokens.token() ?: "") + "|" + path
        val memoPath = path in MEMO_PATHS || path.startsWith(MEN_PATH)
        val ttl = if (path.startsWith(MEN_PATH)) MEN_TTL_MS else MEMO_TTL_MS
        if (memoPath) memo[key]?.let { (t, r) -> if (nowMs() - t < ttl) return r else memo.remove(key) }
        val mine = kotlinx.coroutines.CompletableDeferred<ApiResult>()
        val other = inflight.putIfAbsent(key, mine)
        if (other != null) {
            try { return other.await() } catch (e: kotlinx.coroutines.CancellationException) {
                kotlinx.coroutines.currentCoroutineContext().ensureActive()   // leader was cancelled, we were not: do our own call
                return bffStepUp(path, "GET", null, null)
            }
        }
        try {
            val r = bffStepUp(path, "GET", null, null)
            if (r.ok && memoPath) memo[key] = nowMs() to r
            if (r.unauthorized) memo.clear()
            mine.complete(r)
            return r
        } catch (t: Throwable) { mine.completeExceptionally(t); throw t } finally { inflight.remove(key, mine) }
    }

    @Volatile private var menKid: Long = 0

    /** Answers `/api/company?me=1` and `/api/modullarim?kompaniya_id=N` from the single /api/men packet; null (-> legacy endpoint) if the packet or the slice is missing. */
    private suspend fun menSlice(path: String): ApiResult? {
        val kid = if (path.startsWith(MODULLARIM_PREFIX)) path.removePrefix(MODULLARIM_PREFIX).toLongOrNull()?.also { menKid = it } else menKid.takeIf { it > 0 }
        val packet = coalesced(if (kid != null) "$MEN_PATH?kompaniya_id=$kid" else MEN_PATH)
        val obj = (packet.body as? JsonObject)?.takeIf { packet.ok } ?: return null
        if (path == "/api/company?me=1") {
            val men = obj["men"] as? JsonObject ?: return null
            return ApiResult(200, men)
        }
        val tanlov = obj["tanlov"] as? JsonObject ?: return null
        if ((obj["kompaniya_id"] as? kotlinx.serialization.json.JsonPrimitive)?.content?.toLongOrNull() != kid) return null
        return ApiResult(200, JsonObject(tanlov + ("ok" to kotlinx.serialization.json.JsonPrimitive(true))))
    }

    private suspend fun bffStepUp(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
        val first = bffOnce(path, method, body, etag)
        val handler = stepUp
        if (first.status != 403 || first.code != STEP_UP_CODE || handler == null) return first
        val methods = ((first.body as? JsonObject)?.get("usullar") as? JsonArray).orEmpty().mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }
        // Money/signature action needs a fresh PIN/biometric confirmation: ask once, then replay the same request with the new token.
        return if (handler.request(methods)) bffOnce(path, method, body, etag) else first
    }

    private suspend fun bffOnce(path0: String, method: String, body0: JsonElement?, etag: String?): ApiResult {
        val (path, body) = keshRoute(path0, method, body0)   // cached heavy reads -> POST /api/kesh (see KeshRoute.kt)
        val envelope = buildJsonObject {
            put("path", path)
            put("method", method)
            if (body != null && body !is JsonNull) put("body", body)
            if (etag != null) put("etag", etag)
            tasdiq?.current()?.let { put("tasdiq", it) }
        }
        return post("/api/mobil/bff", envelope)
    }

    override suspend fun bffBytes(path: String, maxBytes: Long): BytesResult = bytesCall(path, "GET", null, maxBytes)

    override suspend fun bffPostBytes(path: String, body: JsonElement, maxBytes: Long): BytesResult = bytesCall(path, "POST", body, maxBytes)

    private suspend fun bytesCall(path: String, method: String, body: JsonElement?, maxBytes: Long): BytesResult {
        val envelope = buildJsonObject {
            put("path", path)
            put("method", method)
            if (body != null) put("body", body)
            tasdiq?.current()?.let { put("tasdiq", it) }
        }
        val request = Request.Builder().url(baseUrl.resolve("/api/mobil/bff")!!).post(envelope.toRequestBody()).build()
        return withContext(Dispatchers.IO) {
            try {
                http.newCall(request).execute().use { r ->
                    val body = r.body
                    val type = r.header("Content-Type").orEmpty()
                    val declared = body?.contentLength() ?: -1L
                    when {
                        body == null -> BytesResult(r.code, null)
                        declared > maxBytes -> BytesResult(413, null, code = "TOO_LARGE")
                        !r.isSuccessful || type.startsWith("application/json") && declared in 0..65536 -> {
                            // Error (or JSON error body): read the small text and keep only the code.
                            val parsed = runCatching { json.parseToJsonElement(body.string()) }.getOrNull()
                            val code = (parsed as? JsonObject)?.get("code")?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }
                            BytesResult(if (r.isSuccessful) 502 else r.code, null, code = code)
                        }
                        else -> {
                            val out = java.io.ByteArrayOutputStream()
                            val src = body.source()
                            val buf = okio.Buffer()
                            var total = 0L
                            while (true) {
                                val n = src.read(buf, 8192)
                                if (n < 0) break
                                total += n
                                if (total > maxBytes) return@use BytesResult(413, null, code = "TOO_LARGE")
                                out.write(buf.readByteArray())
                            }
                            BytesResult(r.code, out.toByteArray(), type.substringBefore(';').trim(), parseDispositionName(r.header("Content-Disposition")))
                        }
                    }
                }
            } catch (e: IOException) {
                BytesResult(0, null)
            }
        }
    }

    override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult {
        val url = baseUrl.resolve("/api/mobil/yukla")!!.newBuilder()
            .addQueryParameter("kompaniya_id", companyId.toString()).addQueryParameter("obyekt_id", obyektId.toString()).build()
        return send(Request.Builder().url(url).post(body).build(), uploadHttp)
    }

    override suspend fun tizimUpload(companyId: Long, obyektId: Long?, body: okhttp3.RequestBody): ApiResult {
        val url = baseUrl.resolve("/api/mobil/yukla")!!.newBuilder().addQueryParameter("kompaniya_id", companyId.toString())
            .also { b -> if (obyektId != null) b.addQueryParameter("obyekt_id", obyektId.toString()) }.build()
        return send(Request.Builder().url(url).post(body).build(), uploadHttp)
    }

    override suspend fun diskUpload(body: okhttp3.RequestBody): ApiResult =
        send(Request.Builder().url(baseUrl.resolve("/api/mobil/hujjat-yukla")!!).post(body).build(), uploadHttp)

    override suspend fun yukDalilUpload(body: okhttp3.RequestBody): ApiResult =
        send(Request.Builder().url(baseUrl.resolve(uz.anncorp.smeta.feature.haydovchi.YT_DALIL_PATH)!!).post(body).build(), uploadHttp)

    override suspend fun webTicket(path: String): ApiResult = post("/api/mobil/web-bilet", buildJsonObject { put("yol", path) })

    override suspend fun avatarGet(): BytesResult = withContext(Dispatchers.IO) {
        try {
            http.newCall(Request.Builder().url(baseUrl.resolve(AVATAR_PATH)!!).get().build()).execute().use { r ->
                val type = r.header("Content-Type").orEmpty()
                if (!r.isSuccessful || !type.startsWith("image/")) BytesResult(if (r.isSuccessful) 502 else r.code, null)
                else {
                    val src = r.body?.source()
                    val bytes = src?.let { s -> s.request(AVATAR_READ_MAX + 1); if (s.buffer.size > AVATAR_READ_MAX) null else s.buffer.readByteArray() }
                    if (bytes == null) BytesResult(413, null) else BytesResult(r.code, bytes, type.substringBefore(';').trim())
                }
            }
        } catch (e: IOException) { BytesResult(0, null) }
    }

    override suspend fun avatarPut(bytes: ByteArray, mime: String): ApiResult =
        send(Request.Builder().url(baseUrl.resolve(AVATAR_PATH)!!).post(bytes.toRequestBody(mime.toMediaType())).build(), uploadHttp)

    override suspend fun avatarDelete(): ApiResult = send(Request.Builder().url(baseUrl.resolve(AVATAR_PATH)!!).delete().build())

    /** Revokes this device on the server (best effort) and forgets the credential locally. */
    suspend fun signOut() {
        val cred = tokens.load()
        if (cred != null) {
            val body = buildJsonObject { put("operation_id", UUID.randomUUID().toString()); put("device_id", cred.deviceId) }
            runCatching { send(Request.Builder().url(baseUrl.resolve("/api/desktop/qurilma")!!).method("DELETE", body.toRequestBody()).build()) }
        }
        tokens.clear()
        events.emitLogout()
    }

    private suspend fun post(path: String, body: JsonObject): ApiResult =
        send(Request.Builder().url(baseUrl.resolve(path)!!).post(body.toRequestBody()).build())

    private suspend fun send(request: Request, client: OkHttpClient = http): ApiResult = withContext(Dispatchers.IO) {
        try {
            client.newCall(request).execute().use { r ->
                val text = r.body?.string().orEmpty()
                val parsed = runCatching { json.parseToJsonElement(text) }.getOrNull()
                val code = (parsed as? JsonObject)?.get("code")?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.content }
                ApiResult(r.code, parsed, code, r.header("ETag"))
            }
        } catch (e: IOException) {
            ApiResult(0, null)
        }
    }

    private fun JsonObject.toRequestBody() = toString().toRequestBody("application/json; charset=utf-8".toMediaType())
}

