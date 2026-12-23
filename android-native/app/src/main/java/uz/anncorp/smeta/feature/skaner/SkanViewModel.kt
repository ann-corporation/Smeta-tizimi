package uz.anncorp.smeta.feature.skaner

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.skaner.OchiqQrManba
import uz.anncorp.smeta.core.skaner.QrHolatManba
import uz.anncorp.smeta.core.skaner.QrNatija
import uz.anncorp.smeta.core.skaner.ShlyuzQrManba
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanTaklif
import uz.anncorp.smeta.core.suhbat.SuhbatKlient
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import javax.inject.Inject

/** One conversation the scan can be announced in. */
data class SkanSuhbat(val id: String, val nom: String)

/** The QR result screen: [natija] null while the server is being asked; [begona] = not a QURAI document code. */
data class SkanQr(val havola: String? = null, val natija: QrNatija? = null, val begona: Boolean = false)

data class SkanUi(
    val companyId: Long? = null,
    val obyektlar: List<ObyektEntity> = emptyList(),
    val obyekt: ObyektEntity? = null,
    val qoralamalar: List<SkanQoralama> = emptyList(),
    /** The scan whose «Nima qilamiz?» sheet is open. */
    val ochiq: SkanQoralama? = null,
    /** Size of the open scan's pages in bytes; null = not yet known. */
    val hajm: Long? = null,
    val takliflar: List<SkanTaklif> = emptyList(),
    val suhbatlar: List<SkanSuhbat> = emptyList(),
    val qr: SkanQr? = null,
    val band: Boolean = false,
    val xabar: SkanXabar? = null,
)

enum class SkanXabar { NAVBATDA, XATO }

/** Wires [SkanBoshqaruv] (the screen's logic) to Android: files, outbox, preferences, network. */
@HiltViewModel
@OptIn(ExperimentalCoroutinesApi::class)
class SkanViewModel @Inject constructor(
    @ApplicationContext private val app: Context,
    private val api: BffApi,
    private val client: ApiClient,
    private val outbox: OutboxRepository,
    private val work: WorkContext,
    private val objects: ObjectsRepository,
) : ViewModel() {
    val store = SkanStore(app)
    private val prefs = app.getSharedPreferences("skaner", Context.MODE_PRIVATE)
    // The gateway answers for the signed-in person; the public check goes without any credentials: a client of its own, never [ApiClient.http].
    private val qrManba: QrHolatManba by lazy { ShlyuzQrManba(api, OchiqQrManba(OkHttpClient(), BuildConfig.API_BASE_URL.toHttpUrl())) }
    private val suhbatKlient by lazy { SuhbatKlient(client.http, BuildConfig.API_BASE_URL.toHttpUrl()) }

    private val mantiq = SkanBoshqaruv(
        scope = viewModelScope,
        ombor = object : SkanOmbor {
            override suspend fun royxat(companyId: Long) = store.royxat(companyId)
            override suspend fun saqla(q: SkanQoralama) = store.saqla(q)
            override suspend fun ochir(q: SkanQoralama) = store.ochir(q)
            override suspend fun betOchir(q: SkanQoralama, i: Int) = store.betOchir(q, i)
            override suspend fun hajm(q: SkanQoralama) = store.hajm(q)
            override suspend fun navbatga(q: SkanQoralama, obyektId: Long?, obyektNom: String, manzil: SkanManzil, manzilId: Long?, suhbat: String?, izoh: String?) =
                store.navbatga(q, outbox, obyektId, obyektNom, manzil, manzilId, suhbat, izoh)
        },
        eslab = object : SkanEslab {
            override fun oxirgiObyekt(companyId: Long) = prefs.getLong("obyekt:$companyId", 0L)
            override fun obyektSaqla(companyId: Long, obyektId: Long) = prefs.edit().putLong("obyekt:$companyId", obyektId).apply()
        },
        nomzodlarOl = { companyId, obyektId, bugun -> skanNomzodlari(api, companyId, obyektId, bugun) },
        qrManba = { qrManba },
        baza = BuildConfig.API_BASE_URL,
    )
    val ui: StateFlow<SkanUi> = mantiq.ui

    init {
        viewModelScope.launch {
            work.current.flatMapLatest { w ->
                mantiq.kompaniyaAlmashdi(w?.companyId)
                if (w == null) flowOf(emptyList()) else objects.observe(w.companyId)
            }.collectLatest { mantiq.obyektlarKeldi(it) }
        }
    }

    fun obyektTanla(o: ObyektEntity) = mantiq.obyektTanla(o)

    /** New pages from the scanner or camera: kept offline first, then read, then the sheet opens. */
    fun betlarKeldi(uris: List<Uri>, nom: String, davomi: SkanQoralama? = null) {
        val cid = ui.value.companyId ?: return
        viewModelScope.launch {
            mantiq.band(true)
            val q = runCatching { store.qosh(cid, davomi, nom, uris) }.getOrNull()
            // The plain camera's full-size original (with its metadata) is not kept once the page is stored.
            uris.filter { it.scheme == "file" }.forEach { u -> u.path?.let { java.io.File(it).delete() } }
            if (q == null) { mantiq.xato(); return@launch }
            val oqilgan = skanOqi(q, { store.bet(q, it) }, BuildConfig.API_BASE_URL)
            store.saqla(oqilgan)
            mantiq.yangila()
            mantiq.band(false)
            mantiq.och(oqilgan)
        }
    }

    fun och(q: SkanQoralama) = mantiq.och(q)
    fun yop() = mantiq.yop()
    fun xabarKorildi() = mantiq.xabarKorildi()
    fun qrOqildi(matn: String) = mantiq.qrOqildi(matn)
    fun qrYop() = mantiq.qrYop()

    fun suhbatlarniYukla() {
        if (Demo.enabled(app)) return
        viewModelScope.launch {
            val r = suhbatKlient.royxat() as? SuhbatNatija.Tayyor ?: return@launch
            mantiq.suhbatlarKeldi(suhbatlar(r.qiymat, ui.value.companyId))
        }
    }

    fun nomOzgartir(nom: String) = mantiq.nomOzgartir(nom)
    fun yubor(manzil: SkanManzil, manzilId: Long? = null, suhbat: String? = null, izoh: String? = null) = mantiq.yubor(manzil, manzilId, suhbat, izoh)
    fun ochir(q: SkanQoralama) = mantiq.ochir(q)
    fun betOchir(i: Int) = mantiq.betOchir(i)
    fun betSur(i: Int, qadam: Int) = mantiq.betSur(i, qadam)

    fun betAlmashtir(i: Int, bitmap: Bitmap) {
        val q = ui.value.ochiq ?: return
        viewModelScope.launch { mantiq.ozgardi(store.almashtir(q, i, bitmap)) }
    }
}
