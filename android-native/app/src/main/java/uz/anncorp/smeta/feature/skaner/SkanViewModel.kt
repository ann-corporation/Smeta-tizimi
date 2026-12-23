package uz.anncorp.smeta.feature.skaner

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.update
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
import uz.anncorp.smeta.core.skaner.SkanNomzod
import uz.anncorp.smeta.core.skaner.SkanTaklif
import uz.anncorp.smeta.core.skaner.quraiQrHavola
import uz.anncorp.smeta.core.skaner.skanTakliflari
import uz.anncorp.smeta.core.suhbat.SuhbatKlient
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import java.time.LocalDate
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
    val takliflar: List<SkanTaklif> = emptyList(),
    val suhbatlar: List<SkanSuhbat> = emptyList(),
    val qr: SkanQr? = null,
    val band: Boolean = false,
    val xabar: SkanXabar? = null,
)

enum class SkanXabar { NAVBATDA, XATO }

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
    private val _ui = MutableStateFlow(SkanUi())
    val ui: StateFlow<SkanUi> = _ui.asStateFlow()
    private var nomzodlar: List<SkanNomzod> = emptyList()
    // The gateway answers for the signed-in person; the public check goes without any credentials: a client of its own, never [ApiClient.http].
    private val qrManba: QrHolatManba by lazy { ShlyuzQrManba(api, OchiqQrManba(OkHttpClient(), BuildConfig.API_BASE_URL.toHttpUrl())) }
    private val suhbatKlient by lazy { SuhbatKlient(client.http, BuildConfig.API_BASE_URL.toHttpUrl()) }

    init {
        viewModelScope.launch {
            work.current.flatMapLatest { w ->
                _ui.update { SkanUi(companyId = w?.companyId) }
                if (w == null) flowOf(emptyList()) else objects.observe(w.companyId)
            }.collectLatest { list ->
                val cid = _ui.value.companyId ?: return@collectLatest
                val tanlangan = obyektTanlovi(list, { it.id }, _ui.value.obyekt?.id, prefs.getLong("obyekt:$cid", 0L))
                val tray = store.royxat(cid)
                _ui.update { it.copy(obyektlar = list, obyekt = tanlangan, qoralamalar = tray) }
            }
        }
    }

    fun obyektTanla(o: ObyektEntity) {
        val cid = _ui.value.companyId ?: return
        prefs.edit().putLong("obyekt:$cid", o.id).apply()
        _ui.update { it.copy(obyekt = o) }
        _ui.value.ochiq?.let { och(it) }
    }

    /** New pages from the scanner or camera: kept offline first, then read, then the sheet opens. */
    fun betlarKeldi(uris: List<Uri>, nom: String, davomi: SkanQoralama? = null) {
        val cid = _ui.value.companyId ?: return
        viewModelScope.launch {
            _ui.update { it.copy(band = true) }
            val q = runCatching { store.qosh(cid, davomi, nom, uris) }.getOrNull()
            // The plain camera's full-size original (with its metadata) is not kept once the page is stored.
            uris.filter { it.scheme == "file" }.forEach { u -> u.path?.let { java.io.File(it).delete() } }
            if (q == null) { _ui.update { it.copy(band = false, xabar = SkanXabar.XATO) }; return@launch }
            val oqilgan = skanOqi(q, { store.bet(q, it) }, BuildConfig.API_BASE_URL)
            store.saqla(oqilgan)
            val tray = store.royxat(cid)
            _ui.update { it.copy(band = false, qoralamalar = tray) }
            och(oqilgan)
        }
    }

    fun och(q: SkanQoralama) {
        _ui.update { it.copy(ochiq = q, takliflar = emptyList()) }
        viewModelScope.launch {
            nomzodlar = runCatching { skanNomzodlari(api, q.companyId, _ui.value.obyekt?.id, LocalDate.now()) }.getOrDefault(emptyList())
            saralash()
        }
    }

    fun yop() { _ui.update { it.copy(ochiq = null, takliflar = emptyList()) } }

    fun xabarKorildi() { _ui.update { it.copy(xabar = null) } }

    /** Any QR text: only our own verification links are asked about; everything else is shown as foreign and never opened. */
    fun qrOqildi(matn: String) {
        val havola = quraiQrHavola(matn, BuildConfig.API_BASE_URL)
        if (havola == null) { _ui.update { it.copy(qr = SkanQr(begona = true)) }; return }
        _ui.update { it.copy(qr = SkanQr(havola)) }
        viewModelScope.launch {
            val n = qrManba.holat(havola)
            _ui.update { if (it.qr?.havola == havola) it.copy(qr = SkanQr(havola, n)) else it }
        }
    }

    fun qrYop() { _ui.update { it.copy(qr = null) } }

    private fun saralash() {
        val q = _ui.value.ochiq ?: return
        val t = skanTakliflari(nomzodlar, q.matn, q.maydon, LocalDate.now().toString()).take(12)
        _ui.update { it.copy(takliflar = t) }
    }

    fun suhbatlarniYukla() {
        if (Demo.enabled(app)) return
        viewModelScope.launch {
            val r = suhbatKlient.royxat() as? SuhbatNatija.Tayyor ?: return@launch
            val list = suhbatlar(r.qiymat, _ui.value.companyId)
            _ui.update { it.copy(suhbatlar = list) }
        }
    }

    fun nomOzgartir(nom: String) {
        val q = _ui.value.ochiq ?: return
        val yangi = q.copy(nom = nom.take(80))
        _ui.update { it.copy(ochiq = yangi) }
        viewModelScope.launch { store.saqla(yangi); royxatniYangila() }
    }

    fun yubor(manzil: SkanManzil, manzilId: Long? = null, suhbat: String? = null, izoh: String? = null) {
        val q = _ui.value.ochiq ?: return
        val o = _ui.value.obyekt
        if (!yuborsaBoladi(_ui.value.band, o != null, manzil)) return
        _ui.update { it.copy(band = true) }
        viewModelScope.launch {
            val ok = runCatching { store.navbatga(q, outbox, o?.id, o?.nom.orEmpty(), manzil, manzilId, suhbat, izoh) }.getOrDefault(false)
            _ui.update { it.copy(band = false, ochiq = if (ok) null else it.ochiq, xabar = if (ok) SkanXabar.NAVBATDA else SkanXabar.XATO) }
            royxatniYangila()
        }
    }

    fun ochir(q: SkanQoralama) { viewModelScope.launch { store.ochir(q); _ui.update { it.copy(ochiq = null) }; royxatniYangila() } }

    fun betOchir(i: Int) {
        val q = _ui.value.ochiq ?: return
        viewModelScope.launch { val y = store.betOchir(q, i); _ui.update { it.copy(ochiq = y) }; royxatniYangila() }
    }

    fun betSur(i: Int, qadam: Int) {
        val q = _ui.value.ochiq ?: return
        val j = i + qadam
        if (j !in q.betlar.indices) return
        val y = q.copy(betlar = q.betlar.toMutableList().also { java.util.Collections.swap(it, i, j) })
        _ui.update { it.copy(ochiq = y) }
        viewModelScope.launch { store.saqla(y); royxatniYangila() }
    }

    fun betAlmashtir(i: Int, bitmap: Bitmap) {
        val q = _ui.value.ochiq ?: return
        viewModelScope.launch { val y = store.almashtir(q, i, bitmap); _ui.update { it.copy(ochiq = y) }; royxatniYangila() }
    }

    private suspend fun royxatniYangila() {
        val cid = _ui.value.companyId ?: return
        val l = store.royxat(cid)
        _ui.update { it.copy(qoralamalar = l) }
    }
}
