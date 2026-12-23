package uz.anncorp.smeta.feature.skaner

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.skaner.QrHolatManba
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanNomzod
import uz.anncorp.smeta.core.skaner.quraiQrHavola
import uz.anncorp.smeta.core.skaner.skanTakliflari
import java.time.LocalDate
import java.util.Collections

/*
 * The scanner screen's state and actions without Context, Uri or Bitmap: [SkanViewModel] supplies the platform parts
 * ([SkanOmbor] over files and the outbox) and keeps only the capture / image work.
 */

/** Files of the tray and the send queue. */
interface SkanOmbor {
    suspend fun royxat(companyId: Long): List<SkanQoralama>
    suspend fun saqla(q: SkanQoralama)
    suspend fun ochir(q: SkanQoralama)
    suspend fun betOchir(q: SkanQoralama, i: Int): SkanQoralama?
    /** Size of the pages in bytes: what will go up, shown before sending. */
    suspend fun hajm(q: SkanQoralama): Long
    suspend fun navbatga(q: SkanQoralama, obyektId: Long?, obyektNom: String, manzil: SkanManzil, manzilId: Long?, suhbat: String?, izoh: String?): Boolean
}

/** The object used last in a company. */
interface SkanEslab {
    fun oxirgiObyekt(companyId: Long): Long
    fun obyektSaqla(companyId: Long, obyektId: Long)
}

class SkanBoshqaruv(
    private val scope: CoroutineScope,
    private val ombor: SkanOmbor,
    private val eslab: SkanEslab,
    private val nomzodlarOl: suspend (companyId: Long, obyektId: Long?, bugun: LocalDate) -> List<SkanNomzod>,
    private val qrManba: () -> QrHolatManba,
    private val baza: String,
    private val bugun: () -> LocalDate = LocalDate::now,
) {
    private val _ui = MutableStateFlow(SkanUi())
    val ui: StateFlow<SkanUi> = _ui.asStateFlow()
    private var nomzodlar: List<SkanNomzod> = emptyList()

    /** Another company (or sign-out): nothing of the previous one stays on the screen. */
    fun kompaniyaAlmashdi(companyId: Long?) {
        nomzodlar = emptyList()
        _ui.update { SkanUi(companyId = companyId) }
    }

    suspend fun obyektlarKeldi(list: List<ObyektEntity>) {
        val cid = _ui.value.companyId ?: return
        val tanlangan = obyektTanlovi(list, { it.id }, _ui.value.obyekt?.id, eslab.oxirgiObyekt(cid))
        val tray = ombor.royxat(cid)
        _ui.update { it.copy(obyektlar = list, obyekt = tanlangan, qoralamalar = tray) }
    }

    fun obyektTanla(o: ObyektEntity) {
        val cid = _ui.value.companyId ?: return
        eslab.obyektSaqla(cid, o.id)
        _ui.update { it.copy(obyekt = o) }
        _ui.value.ochiq?.let { och(it) }
    }

    fun band(b: Boolean) { _ui.update { it.copy(band = b) } }
    fun xato() { _ui.update { it.copy(band = false, xabar = SkanXabar.XATO) } }

    fun och(q: SkanQoralama) {
        _ui.update { it.copy(ochiq = q, takliflar = emptyList(), hajm = null) }
        hajmniHisobla(q)
        scope.launch {
            val obyekt = _ui.value.obyekt?.id
            nomzodlar = runCatching { nomzodlarOl(q.companyId, obyekt, bugun()) }.getOrDefault(emptyList())
            saralash()
        }
    }

    fun yop() { _ui.update { it.copy(ochiq = null, takliflar = emptyList()) } }

    fun xabarKorildi() { _ui.update { it.copy(xabar = null) } }

    /** Any QR text: only our own verification links are asked about; everything else is shown as foreign and never opened. */
    fun qrOqildi(matn: String) {
        val havola = quraiQrHavola(matn, baza)
        if (havola == null) { _ui.update { it.copy(qr = SkanQr(begona = true)) }; return }
        _ui.update { it.copy(qr = SkanQr(havola)) }
        scope.launch {
            val n = qrManba().holat(havola)
            _ui.update { if (it.qr?.havola == havola) it.copy(qr = SkanQr(havola, n)) else it }
        }
    }

    fun qrYop() { _ui.update { it.copy(qr = null) } }

    private fun saralash() {
        val q = _ui.value.ochiq ?: return
        val t = skanTakliflari(nomzodlar, q.matn, q.maydon, bugun().toString()).take(12)
        _ui.update { it.copy(takliflar = t) }
    }

    private fun hajmniHisobla(q: SkanQoralama) {
        scope.launch {
            val h = runCatching { ombor.hajm(q) }.getOrNull()
            _ui.update { if (it.ochiq?.id == q.id) it.copy(hajm = h) else it }
        }
    }

    fun suhbatlarKeldi(list: List<SkanSuhbat>) { _ui.update { it.copy(suhbatlar = list) } }

    fun nomOzgartir(nom: String) {
        val q = _ui.value.ochiq ?: return
        val yangi = q.copy(nom = nom.take(80))
        _ui.update { it.copy(ochiq = yangi) }
        scope.launch { ombor.saqla(yangi); yangila() }
    }

    fun yubor(manzil: SkanManzil, manzilId: Long? = null, suhbat: String? = null, izoh: String? = null) {
        val q = _ui.value.ochiq ?: return
        val o = _ui.value.obyekt
        if (!yuborsaBoladi(_ui.value.band, o != null, manzil)) return
        band(true)
        scope.launch {
            val ok = runCatching { ombor.navbatga(q, o?.id, o?.nom.orEmpty(), manzil, manzilId, suhbat, izoh) }.getOrDefault(false)
            _ui.update { it.copy(band = false, ochiq = if (ok) null else it.ochiq, xabar = if (ok) SkanXabar.NAVBATDA else SkanXabar.XATO) }
            yangila()
        }
    }

    fun ochir(q: SkanQoralama) { scope.launch { ombor.ochir(q); _ui.update { it.copy(ochiq = null) }; yangila() } }

    fun betOchir(i: Int) {
        val q = _ui.value.ochiq ?: return
        scope.launch { ozgardi(ombor.betOchir(q, i)) }
    }

    fun betSur(i: Int, qadam: Int) {
        val q = _ui.value.ochiq ?: return
        val j = i + qadam
        if (i !in q.betlar.indices || j !in q.betlar.indices) return
        val y = q.copy(betlar = q.betlar.toMutableList().also { Collections.swap(it, i, j) })
        _ui.update { it.copy(ochiq = y) }
        scope.launch { ombor.saqla(y); yangila() }
    }

    /** The open scan was changed by the platform (a page was cropped or removed; null = the scan is gone). */
    suspend fun ozgardi(q: SkanQoralama?) {
        _ui.update { it.copy(ochiq = q, hajm = null) }
        q?.let { hajmniHisobla(it) }
        yangila()
    }

    suspend fun yangila() {
        val cid = _ui.value.companyId ?: return
        val l = ombor.royxat(cid)
        _ui.update { it.copy(qoralamalar = l) }
    }
}

/** «820 KB», «1,4 MB»: shown before the upload. */
fun hajmMatni(bayt: Long): String =
    if (bayt < 1024 * 1024) "${((bayt + 1023) / 1024)} KB" else String.format(java.util.Locale.ROOT, "%.1f MB", bayt / 1048576.0)
