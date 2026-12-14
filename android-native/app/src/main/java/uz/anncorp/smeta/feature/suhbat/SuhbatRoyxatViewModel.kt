package uz.anncorp.smeta.feature.suhbat

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.suhbat.BoshObyekt
import uz.anncorp.smeta.core.suhbat.SuhbatKlient
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import javax.inject.Inject

/**
 * Qobiq «Bosh»idagi suhbatlar ro'yxati: POST /api/suhbat {amal:"royxat"} (sayt va Windows bilan bitta BFF, qurilma Bearer'i mavjud
 * [ApiClient.http] interceptor'i orqali) + joriy kompaniya obyektlari (Room, mavjud obyekt ro'yxati). Yangilash — ekran ochilganda va tugma
 * bilan (fon so'rovi yo'q). Ilovada chat oynasi hali yo'q: qator saytdagi suhbat sahifasini bir martalik bilet bilan ochadi.
 */
@HiltViewModel
@OptIn(ExperimentalCoroutinesApi::class)
class SuhbatRoyxatViewModel @Inject constructor(
    @ApplicationContext app: Context,
    private val api: ApiClient,
    work: WorkContext,
    objects: ObjectsRepository,
    private val push: uz.anncorp.smeta.core.suhbat.PushUlanish,
) : ViewModel() {
    private val demo = Demo.enabled(app)
    private val base = BuildConfig.API_BASE_URL
    private val klient by lazy { SuhbatKlient(api.http, base.toHttpUrl()) }

    private val _holat = MutableStateFlow(SuhbatRoyxatHolat())
    val holat: StateFlow<SuhbatRoyxatHolat> = _holat.asStateFlow()
    private val _natija = MutableStateFlow(if (demo) QSuhbatHolat.Tayyor else QSuhbatHolat.Yuklanmoqda)
    val natija: StateFlow<QSuhbatHolat> = _natija.asStateFlow()

    /** Joriy kompaniya obyektlari (saytdagi aralash ro'yxat kabi; vaqt — `yangilandi`). */
    val obyektlar: StateFlow<List<BoshObyekt>> = work.current
        .flatMapLatest { w -> if (w == null) flowOf(emptyList<ObyektEntity>()) else objects.observe(w.companyId) }
        .map { l -> l.map { BoshObyekt(it.id, it.nom, SuhbatRoyxat.isoMs(it.yangilandi), it.narxsiz, it.qatorSoni) } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private var yuklanmoqda = false
    private var ochilmoqda = false

    init {
        yangila()
        // F3 push: yangi xabar yoki uzilib qayta ulanish — ro'yxat bir marta qayta o'qiladi (polling yo'q).
        viewModelScope.launch {
            push.hodisa.collect { h -> if (h is uz.anncorp.smeta.core.suhbat.PushHodisa.Xabar || h is uz.anncorp.smeta.core.suhbat.PushHodisa.Qayta) yangila() }
        }
    }

    fun yangila() {
        if (demo || yuklanmoqda) return
        yuklanmoqda = true
        if (_holat.value.royxat.isEmpty()) _natija.value = QSuhbatHolat.Yuklanmoqda
        viewModelScope.launch {
            try {
                _natija.value = when (val r = klient.royxat()) {
                    is SuhbatNatija.Tayyor -> { _holat.value = SuhbatRoyxat.keldi(_holat.value, r.qiymat); QSuhbatHolat.Tayyor }
                    SuhbatNatija.Yopiq -> QSuhbatHolat.Yopiq
                    SuhbatNatija.Tarmoq -> QSuhbatHolat.Oflayn
                    is SuhbatNatija.Xato -> QSuhbatHolat.Xato
                }
            } finally { yuklanmoqda = false }
        }
    }

    /** Chat qatori: saytdagi suhbat sahifasi (bilet bilan kirgan holda; bilet bo'lmasa — oddiy sahifa). */
    fun ochSuhbat(id: String, och: (String) -> Unit) {
        val bilet = SuhbatYol.bilet(id) ?: return
        val veb = SuhbatYol.veb(id) ?: return
        ochVeb(bilet, veb, och)
    }

    fun ochYangi(och: (String) -> Unit) = ochVeb(SuhbatYol.YANGI_BILET, SuhbatYol.YANGI_VEB, och)

    private fun ochVeb(bilet: String, veb: String, och: (String) -> Unit) {
        if (ochilmoqda) return
        if (demo) { och(base.trimEnd('/') + veb); return }
        ochilmoqda = true
        viewModelScope.launch {
            try { och(SuhbatYol.imzoliUrl(api, bilet, veb, base)) } finally { ochilmoqda = false }
        }
    }
}
