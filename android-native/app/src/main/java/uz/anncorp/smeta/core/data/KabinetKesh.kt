package uz.anncorp.smeta.core.data

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.kompaniya.KEskiQator
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.KXotira
import uz.anncorp.qurai.ui.kompaniya.KeshliTransport
import uz.anncorp.qurai.ui.kompaniya.oflaynOqish
import uz.anncorp.smeta.core.demo.Demo
import java.io.File

/**
 * Offline copies of the shared screens (dala, kabinet, asbob): encrypted with a Keystore key, a folder per device credential (= per signed-in person), 72 h.
 * The folder lives INSIDE the read cache's folder [readCacheDir], so [CachingBffApi.wipe] at sign-out (MainActivity) removes it with the rest.
 */
class KabinetKesh(readCacheDir: File, cipher: SecretCipher, deviceId: String) : KXotira {
    private val cache = EncryptedCache(File(readCacheDir, PAPKA), cipher).apply { scope(deviceId) }
    override suspend fun ol(kalit: String): Pair<Long, String>? = withContext(Dispatchers.IO) { cache.get(kalit) }
    override suspend fun yoz(kalit: String, vaqt: Long, matn: String) = withContext(Dispatchers.IO) { cache.put(kalit, matn, vaqt) }
    override suspend fun ochir(kalit: String) = withContext(Dispatchers.IO) { cache.remove(kalit) }

    private companion object { const val PAPKA = "kabinet" }
}

@EntryPoint
@InstallIn(SingletonComponent::class)
interface KabinetKeshEntryPoint { fun tokens(): TokenStore }

/**
 * What this layer keeps on Android: only the reads that [CachingBffApi] (every injected [BffApi]) does not already keep. That one answers from its own copy with
 * status 200, so storing such an answer again would give an old copy a new date.
 */
internal fun kabinetOqish(path: String, method: String, body: JsonObject?): Boolean = oflaynOqish(path, method, body) && !isCacheableRead(path, method, body)

/** The device transport of a shared screen with offline reading. [onEski] gets the time of the copy on screen, null = live (draw it with [KabinetEskiQator]). */
fun keshliTransport(context: Context, api: BffApi, kompaniyaId: Long, onEski: (Long?) -> Unit): KTransport {
    val c = context.applicationContext
    val deviceId = if (Demo.enabled(c)) Demo.DEVICE_ID else EntryPointAccessors.fromApplication(c, KabinetKeshEntryPoint::class.java).tokens().load()?.deviceId
    val asl = KTransport { path, method, body -> api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
    // Signed out: nothing to keep and nobody to keep it for.
    if (deviceId == null) return asl
    return KeshliTransport(
        asl = asl,
        xotira = KabinetKesh(File(c.noBackupFilesDir, Demo.scoped(c, "readcache")), KeystoreCipher("qurai_kabinet_key"), deviceId),
        kalitOldi = "$deviceId:$kompaniyaId",
        hozir = System::currentTimeMillis,
        onEski = onEski,
        oqish = ::kabinetOqish,
    )
}

/** The offline line of a shared screen. While the app-wide «saved copy» banner (MainActivity, [CachingBffApi.staleSince]) is up, it is hidden: one line, not two. */
@Composable
fun KabinetEskiQator(api: BffApi, vaqt: Long?, t: (String) -> String) {
    val umumiyOqim: StateFlow<Long?> = remember(api) { (api as? CachingBffApi)?.staleSince ?: MutableStateFlow<Long?>(null) }
    val umumiy by umumiyOqim.collectAsStateWithLifecycle()
    if (umumiy == null) KEskiQator(vaqt, t)
}
