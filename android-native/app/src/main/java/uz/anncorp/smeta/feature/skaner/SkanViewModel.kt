package uz.anncorp.smeta.feature.skaner

import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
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
import uz.anncorp.qurai.ui.aosr.AosrWire
import uz.anncorp.qurai.ui.aosr.parseAkt
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.f2ListRequest
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.parseF2List
import uz.anncorp.smeta.core.data.parseSb
import uz.anncorp.smeta.core.data.shartnomaBogRequest
import uz.anncorp.smeta.core.data.shartnomaRequest
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.skaner.OchiqQrManba
import uz.anncorp.smeta.core.skaner.QrHolatManba
import uz.anncorp.smeta.core.skaner.QrNatija
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanNomzod
import uz.anncorp.smeta.core.skaner.SkanTaklif
import uz.anncorp.smeta.core.skaner.quraiQrHavola
import uz.anncorp.smeta.core.skaner.skanTakliflari
import uz.anncorp.smeta.core.suhbat.SuhbatKlient
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.feature.ombor.jurnalRequest
import uz.anncorp.smeta.feature.ombor.parseJurnal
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
    // Public verification reads go without any credentials: a client of its own, never [ApiClient.http].
    private val qrManba: QrHolatManba by lazy { OchiqQrManba(OkHttpClient(), BuildConfig.API_BASE_URL.toHttpUrl()) }

    init {
        viewModelScope.launch {
            work.current.flatMapLatest { w ->
                _ui.update { SkanUi(companyId = w?.companyId) }
                if (w == null) flowOf(emptyList()) else objects.observe(w.companyId)
            }.collectLatest { list ->
                val cid = _ui.value.companyId ?: return@collectLatest
                val oxirgi = _ui.value.obyekt?.id ?: prefs.getLong("obyekt:$cid", 0L)
                val tanlangan = list.firstOrNull { it.id == oxirgi } ?: list.firstOrNull()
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
            nomzodlar = runCatching { yigil(q.companyId, _ui.value.obyekt) }.getOrDefault(emptyList())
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

    /** What may be waiting for this scan. A read that fails (offline, no right) just adds nothing. */
    private suspend fun yigil(companyId: Long, o: ObyektEntity?): List<SkanNomzod> = coroutineScope {
        val aosr = async {
            if (o == null) emptyList() else {
                val r = api.bff("/api/sb", "POST", AosrWire.reestr(companyId, o.id))
                parseSb(r.body.takeIf { r.ok })?.rows.orEmpty().mapNotNull(::parseAkt)
                    .filter { it.holat != "bekor" && it.pdfUrl == null }
                    .map { SkanNomzod(SkanManzil.AOSR, it.id, "№ ${it.raqam} · ${it.ishNomi}".trim(), it.sana.orEmpty(), raqam = it.raqam, sana = it.sana) }
                    .take(20)
            }
        }
        val f2 = async {
            if (o == null) emptyList() else {
                val r = api.bff("/api/sb", "POST", f2ListRequest(o.id))
                parseF2List(r.body.takeIf { r.ok }).orEmpty()
                    .map { SkanNomzod(SkanManzil.F2, it.id, "Ф-2 ${it.raqam.orEmpty()}".trim(), it.oy.orEmpty().take(7), raqam = it.raqam) }.take(12)
            }
        }
        val kirim = async {
            if (o == null) emptyList() else {
                val r = api.bff("/api/sb", "POST", jurnalRequest(companyId, o.id))
                val chegara = LocalDate.now().minusDays(3).toString()
                parseJurnal(parseSb(r.body.takeIf { r.ok })?.rows.orEmpty())
                    .filter { it.amal == "kirim" && it.holat != "storno" && (it.sana ?: "") >= chegara }
                    // One delivery note has several material rows: one candidate per day and supplier.
                    .groupBy { it.sana to it.postavshik.orEmpty() }
                    .map { (_, g) ->
                        val a = g.first()
                        SkanNomzod(SkanManzil.KIRIM, a.id, a.postavshik?.takeIf { it.isNotBlank() } ?: a.nomi.orEmpty(),
                            "${a.sana.orEmpty()} · ${a.nomi.orEmpty()}" + if (g.size > 1) " +${g.size - 1}" else "", sana = a.sana, yetkazuvchi = a.postavshik)
                    }
            }
        }
        val shartnoma = async {
            val r = api.bff("/api/sb", "POST", shartnomaRequest(companyId))
            val bog = if (o == null) null else api.bff("/api/sb", "POST", shartnomaBogRequest(companyId))
            val bogli = parseSb(bog?.body.takeIf { bog?.ok == true })?.rows.orEmpty()
                .filter { it["obyekt_id"].num()?.toLong() == o?.id }.mapNotNull { it["shartnoma_id"].num()?.toLong() }.toSet()
            parseSb(r.body.takeIf { r.ok })?.rows.orEmpty().mapNotNull { x ->
                val id = x["id"].num()?.toLong() ?: return@mapNotNull null
                SkanNomzod(SkanManzil.SHARTNOMA, id, x["nom"].str() ?: x["raqam"].str().orEmpty(), x["raqam"].str().orEmpty(), raqam = x["raqam"].str())
            }.sortedByDescending { it.id in bogli }.take(if (bogli.isEmpty()) 5 else bogli.size.coerceAtMost(8))
        }
        aosr.await() + kirim.await() + f2.await() + shartnoma.await()
    }

    private val suhbatKlient by lazy { SuhbatKlient(client.http, BuildConfig.API_BASE_URL.toHttpUrl()) }

    fun suhbatlarniYukla() {
        if (Demo.enabled(app)) return
        viewModelScope.launch {
            val r = suhbatKlient.royxat() as? SuhbatNatija.Tayyor ?: return@launch
            val j = r.qiymat
            val list = j.royxat.filter { it.kompaniyaId == null || it.kompaniyaId == _ui.value.companyId }.map { e ->
                SkanSuhbat(e.suhbat, e.nom ?: e.hamroh?.let { j.profillar[it.toString()]?.ism } ?: e.suhbat.take(8))
            }.take(20)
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
        if (_ui.value.band || (o == null && manzil != SkanManzil.SHARTNOMA)) return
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
