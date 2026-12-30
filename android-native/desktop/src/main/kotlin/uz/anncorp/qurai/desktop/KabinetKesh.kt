package uz.anncorp.qurai.desktop

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.KXotira
import uz.anncorp.qurai.ui.kompaniya.KeshliTransport
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.EncryptedCache

/**
 * Offline copies of the shared screens, kept in the app's ONE encrypted read cache ([Services.cache]: DPAPI, a folder per user, 72 h). So the existing
 * clean-ups cover them too: `Services.signOut`, a rejected credential at start (Main.kt) and «Oflayn nusxani tozalash» in Settings.
 */
class KabinetKesh(private val cache: EncryptedCache) : KXotira {
    override suspend fun ol(kalit: String): Pair<Long, String>? = withContext(Dispatchers.IO) { cache.get(kalit) }
    override suspend fun yoz(kalit: String, vaqt: Long, matn: String) = withContext(Dispatchers.IO) { cache.put(kalit, matn, vaqt) }
    override suspend fun ochir(kalit: String) = withContext(Dispatchers.IO) { cache.remove(kalit) }
}

/** The device transport of a shared screen with offline reading. [onEski] gets the time of the copy on screen, null = live (draw it with `KEskiQator`). */
fun keshliTransport(sv: Services, kompaniyaId: Long, onEski: (Long?) -> Unit): KTransport = KeshliTransport(
    asl = KTransport { path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } },
    xotira = KabinetKesh(sv.cache),
    kalitOldi = "kabinet:" + (if (sv.demo) "demo" else sv.tokens.load()?.deviceId.orEmpty()) + ":" + kompaniyaId,
    hozir = System::currentTimeMillis,
    onEski = onEski,
)

/** The same offline reading for screens written over [BffApi] (Qurilish maydoni). Reads only: files and uploads are not part of these screens. */
class KeshliBff(private val tr: KTransport) : BffApi {
    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult =
        tr.call(path, method, body as? JsonObject).let { ApiResult(it.status, it.body, it.code) }

    override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult = ApiResult(0, null)
}
