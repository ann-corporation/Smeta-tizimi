package uz.anncorp.smeta.core.data

import android.content.Context
import android.os.Build
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.security.AppLockController
import uz.anncorp.smeta.core.security.DeviceKey
import uz.anncorp.smeta.core.security.LockPrefs
import uz.anncorp.smeta.core.security.QulfRepository
import uz.anncorp.smeta.core.security.TasdiqStore
import java.io.File
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

/** Canonical API host first, then the fallbacks from BuildConfig (see app/build.gradle.kts). */
internal fun apiBases(): List<okhttp3.HttpUrl> =
    (listOf(BuildConfig.API_BASE_URL) + BuildConfig.API_FALLBACK_URLS.split(",")).map { it.trim() }.filter { it.isNotEmpty() }.mapNotNull { it.toHttpUrlOrNull() }

@Module
@InstallIn(SingletonComponent::class)
object DataModule {
    @Provides @Singleton
    fun json(): Json = Json { ignoreUnknownKeys = true; coerceInputValues = true; isLenient = true }

    @Provides @Singleton
    fun okHttp(): OkHttpClient = OkHttpClient.Builder()
        .addInterceptor(HostFallbackInterceptor(apiBases()))
        .connectTimeout(15, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS).callTimeout(45, TimeUnit.SECONDS).build()

    @Provides @Singleton
    fun tokenStore(@ApplicationContext c: Context, json: Json) = TokenStore(File(c.noBackupFilesDir, "device.bin"), KeystoreCipher(), json)

    @Provides @Singleton
    fun events() = AuthEvents()

    @Provides @Singleton
    fun prefs(@ApplicationContext c: Context) = Prefs(c.getSharedPreferences(Demo.scoped(c, "qurai_prefs"), Context.MODE_PRIVATE))

    @Provides @Singleton
    fun apiClient(tokens: TokenStore, events: AuthEvents, json: Json, http: OkHttpClient, tasdiq: TasdiqStore) =
        ApiClient(BuildConfig.API_BASE_URL.toHttpUrl(), tokens, events, json, BuildConfig.VERSION_NAME, http, tasdiq)

    /** F3 push: bitta WebSocket (`/api/suhbat-ws`), ilova oldingi planda bo'lganda ulanadi (HomeScreen); FCM klienti yo'q. */
    @Provides @Singleton
    fun pushUlanish(api: ApiClient) = uz.anncorp.smeta.core.suhbat.PushUlanish(api.http, BuildConfig.API_BASE_URL.toHttpUrl())

    /** QULF: in-memory step-up marker, server QULF client and the app-lock controller (also the ApiClient's step-up handler). */
    @Provides @Singleton
    fun tasdiqStore() = TasdiqStore()

    @Provides @Singleton
    fun qulfRepository(api: BffApi, tasdiq: TasdiqStore) = QulfRepository(api, tasdiq)

    @Provides @Singleton
    fun appLock(@ApplicationContext c: Context, repo: QulfRepository, tasdiq: TasdiqStore, client: ApiClient): AppLockController =
        AppLockController(repo, tasdiq, LockPrefs(c.getSharedPreferences(Demo.scoped(c, "qurai_lock"), Context.MODE_PRIVATE)), DeviceKey()).also { client.stepUp = it }

    @Provides @Singleton
    fun authRepository(tokens: TokenStore, json: Json, http: OkHttpClient) = AuthRepository(
        BuildConfig.API_BASE_URL.toHttpUrl(), tokens, json, BuildConfig.VERSION_NAME,
        deviceName = { Build.MODEL ?: "Android" }, osName = { "Android ${Build.VERSION.RELEASE}" }, base = http,
    )

    /** Real network client, or (when the demo flag file exists; separate files, see [Demo]) fixture-backed demo data. */
    @Provides @Singleton
    fun bffApi(caching: CachingBffApi): BffApi = caching

    /** Offline read copies: encrypted (Keystore), per device credential (= per signed-in user), 72 h, wiped on sign-out. Reads only; writes stay online-only. */
    @Provides @Singleton
    fun cachingBffApi(@ApplicationContext c: Context, api: ApiClient, json: Json, tasdiq: TasdiqStore, tokens: TokenStore): CachingBffApi {
        val cache = EncryptedCache(File(c.noBackupFilesDir, Demo.scoped(c, "readcache")), KeystoreCipher("qurai_readcache_key"))
        val base: BffApi = Demo.bff(c, json, { api.stepUp }, tasdiq) ?: api
        return CachingBffApi(base, cache, { if (Demo.enabled(c)) Demo.DEVICE_ID else tokens.load()?.deviceId })
    }

    @Provides @Singleton
    fun updateChecker(@ApplicationContext c: Context, http: OkHttpClient, json: Json): UpdateChecker {
        val base = BuildConfig.API_BASE_URL.toHttpUrl()
        val demo = Demo.updateManifest(c)
        return UpdateChecker(if (Demo.enabled(c)) ({ demo }) else UpdateChecker.network(http, base), BuildConfig.VERSION_NAME, base, json)
    }

    @Provides @Singleton
    fun sessionRepository(api: BffApi, json: Json) = SessionRepository(api, json)

    @Provides @Singleton
    fun appDb(@ApplicationContext c: Context): AppDb = AppDb.open(c, name = Demo.scoped(c, "qurai.db")).also { db -> if (Demo.enabled(c)) kotlinx.coroutines.runBlocking { Demo.seed(c, db); uz.anncorp.smeta.core.demo.DemoFoto.seed(c, db) } }

    @Provides @Singleton
    fun workContext() = WorkContext()

    @Provides @Singleton
    fun connectivity(@ApplicationContext c: Context) = ConnectivityMonitor(c) { Demo.forcedOffline(c) }

    @Provides @Singleton
    fun objectsRepository(api: BffApi, db: AppDb) = ObjectsRepository(api, db)

    @Provides @Singleton
    fun rowsRepository(api: BffApi, db: AppDb, json: Json) = RowsRepository(api, db, json)

    @Provides @Singleton
    fun outboxScheduler(@ApplicationContext c: Context): OutboxScheduler = if (Demo.enabled(c)) object : OutboxScheduler { override fun schedule() {} } else WorkManagerScheduler(c)

    @Provides @Singleton
    fun outboxRepository(db: AppDb, scheduler: OutboxScheduler) = OutboxRepository(db.outbox(), scheduler) { e ->
        PhotoRepository.cleanup(e); uz.anncorp.smeta.feature.skaner.SkanStore.cleanup(e)
        uz.anncorp.smeta.feature.hse.hodisaFayllari(e.kind, e.payloadJson).forEach { f -> runCatching { File(f).delete() } }
    }

    @Provides @Singleton
    fun photoSender(db: AppDb, api: BffApi) = PhotoSender(api, db.outbox(), { path -> runCatching { File(path).readBytes() }.getOrNull() }, { path -> runCatching { File(path).delete() } })

    /** One outbox, two kinds of entries: the fact write (sb-yoz) and the photo evidence (upload + link). */
    @Provides @Singleton
    fun outboxProcessor(db: AppDb, api: BffApi, json: Json, photos: PhotoSender, client: ApiClient) = OutboxProcessor(
        db.outbox(),
        { e ->
            when {
                e.kind == KIND_PHOTO -> photos.send(e)
                // Scanned documents: upload, then link to the chosen place (resumable, progress kept in the entry).
                e.kind == uz.anncorp.smeta.core.skaner.KIND_SKAN -> uz.anncorp.smeta.feature.skaner.skanYubor(e, db.outbox(), api, client)
                // Driver writes go to the freight gateway, exactly as the web driver page does; a business rejection (200 + natija.ok=false) is mapped to a rejected verdict.
                uz.anncorp.smeta.feature.haydovchi.isYukKind(e.kind) -> uz.anncorp.smeta.feature.haydovchi.yukNatijasi(api.bff(uz.anncorp.smeta.feature.haydovchi.YT_PATH, "POST", json.parseToJsonElement(e.payloadJson)))
                // HSE briefing (sb-yoz): a business rejection in a 200 answer becomes a visible FAILED entry, as on the site (`ok && code == null`).
                uz.anncorp.smeta.feature.hse.isHseKind(e.kind) -> uz.anncorp.smeta.feature.hse.hseNatijasi(api.bff("/api/sb-yoz", "POST", json.parseToJsonElement(e.payloadJson)))
                // Incident with photos: incident, upload, link; progress is kept in the entry, a local file goes only after the server has it linked.
                e.kind == uz.anncorp.smeta.feature.hse.KIND_HODISA -> uz.anncorp.smeta.feature.hse.hodisaYubor(
                    api, e.id, e.payloadJson, { f -> runCatching { File(f).takeIf { it.isFile }?.readBytes() }.getOrNull() }, { f -> runCatching { File(f).delete() } },
                ) { p -> db.outbox().get(e.id)?.let { db.outbox().upsert(it.copy(payloadJson = p)) } }
                e.kind == uz.anncorp.smeta.feature.hse.KIND_XAVF_JAVOB || uz.anncorp.smeta.feature.naryad.isImzoKind(e.kind) ->
                    uz.anncorp.smeta.feature.hse.sbYozNatijasi(api.bff("/api/sb-yoz", "POST", json.parseToJsonElement(e.payloadJson)))
                // Warehouse tools go to the warehouse command endpoint, exactly as on the site.
                uz.anncorp.smeta.feature.omborasbob.isOmborAsbobKind(e.kind) -> api.bff(uz.anncorp.smeta.feature.omborasbob.OMBOR_BUYRUQ, "POST", json.parseToJsonElement(e.payloadJson))
                // Daily report: the entry holds only the intent; the report is composed from server reads at send time.
                e.kind == uz.anncorp.smeta.feature.quruvchi.KIND_KUNLIK -> uz.anncorp.smeta.feature.quruvchi.kunlikYubor(api, json.parseToJsonElement(e.payloadJson))
                else -> api.bff("/api/sb-yoz", "POST", json.parseToJsonElement(e.payloadJson))
            }
        },
        json,
    )

    @Provides @Singleton
    fun nodeSumsRepository(api: BffApi, db: AppDb, json: Json) = NodeSumsRepository(api, db, json)

    @Provides @Singleton
    fun moneyRepository(api: BffApi, db: AppDb, json: Json) = MoneyRepository(api, db, json)

    @Provides @Singleton
    fun hierarchyRepository(api: BffApi, db: AppDb, json: Json) = HierarchyRepository(api, db, json)

    @Provides @Singleton
    fun rahbarRepository(api: BffApi, db: AppDb, json: Json, money: MoneyRepository) = RahbarRepository(api, db, json, money)

    @Provides @Singleton
    fun f2Repository(api: BffApi, db: AppDb, json: Json) = F2Repository(api, db, json)

    /** Downloaded documents are kept AES-GCM encrypted (own Keystore key) in the no-backup directory; cleared on sign-out. */
    @Provides @Singleton
    fun docCache(@ApplicationContext c: Context) = DocCache(File(c.noBackupFilesDir, Demo.scoped(c, "docs")), KeystoreCipher("qurai_doc_key"))

    @Provides @Singleton
    fun f2TransitionRepository(api: BffApi) = F2TransitionRepository(api)
    @Provides @Singleton
    fun docGenRepository(api: BffApi) = DocGenRepository(api)

    @Provides @Singleton
    fun documentsRepository(api: BffApi, db: AppDb, json: Json, cache: DocCache) = DocumentsRepository(api, db, json, cache)

    @Provides @Singleton
    fun approvalsRepository(api: BffApi, db: AppDb) = ApprovalsRepository(api) { id -> db.obyekt().get(id)?.nom }

    @Provides @Singleton
    fun todayRepository(api: BffApi) = TodayRepository(api)

    @Provides @Singleton
    fun photoProcessor(@ApplicationContext c: Context) = uz.anncorp.smeta.core.media.PhotoProcessor(c)

    @Provides @Singleton
    fun photoRepository(@ApplicationContext c: Context, db: AppDb) = PhotoRepository(
        // Photos drain on network + battery-not-low (PhotoWorkScheduler); same DAO as the generic outbox, so one queue.
        OutboxRepository(db.outbox(), if (Demo.enabled(c)) object : OutboxScheduler { override fun schedule() {} } else PhotoWorkScheduler(c), PhotoRepository.Companion::cleanup),
        File(c.noBackupFilesDir, Demo.scoped(c, "photos")),
    )

    @Provides @Singleton
    fun faktRepository(db: AppDb, outbox: OutboxRepository, json: Json) = FaktRepository(db, outbox, json)

    @Provides @Singleton
    fun companyRepository(api: BffApi) = CompanyRepository(api)

    @Provides @Singleton
    fun sinovRepository(api: BffApi) = SinovRepository(api)

    @Provides @Singleton
    fun peopleRepository(api: BffApi) = PeopleRepository(api)

    @Provides @Singleton
    fun settingsRepository(api: BffApi) = SettingsRepository(api) { DeviceInfo(Build.MODEL ?: "Android", "Android ${Build.VERSION.RELEASE}", BuildConfig.VERSION_NAME, PLATFORM_ANDROID) }

    @Provides @Singleton
    fun nazoratRepository(api: BffApi) = NazoratRepository(api)

    @Provides @Singleton
    fun jarvisRepository(api: BffApi) = JarvisRepository(api)

    @Provides @Singleton
    fun jarvisPendingStore(@ApplicationContext c: Context, tokens: TokenStore, json: Json): JarvisPendingStore =
        JarvisOutbox(File(c.noBackupFilesDir, Demo.scoped(c, "jarvis-outbox")), KeystoreCipher("qurai_jarvis_outbox"), json) {
            if (Demo.enabled(c)) Demo.DEVICE_ID else tokens.load()?.deviceId
        }

    @Provides @Singleton
    fun workspaceRepository(api: BffApi, json: Json, prefs: Prefs) = WorkspaceRepository(api, json, prefs)

    @Provides @Singleton
    fun modulesRepository(api: BffApi, json: Json, prefs: Prefs) = ModulesRepository(api, json, prefs)

    @Provides @Singleton
    fun catalogRepository(api: BffApi, json: Json, @ApplicationContext c: Context) = CatalogRepository(api, json, PrefsCatalogCache(c.getSharedPreferences(Demo.scoped(c, "qurai_catalog"), Context.MODE_PRIVATE)))
}
