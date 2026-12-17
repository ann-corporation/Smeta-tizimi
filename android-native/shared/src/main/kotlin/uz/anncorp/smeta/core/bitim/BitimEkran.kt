package uz.anncorp.smeta.core.bitim

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.qobiq.QobiqBitimKabinet

enum class Yuk { YUKLANMOQDA, TAYYOR, OFLAYN, XATO, YOPIQ }

/** Amal xatosi: [oflayn] — tarmoq yo'q (yozish yuborilmadi); aks holda [matn] serverdan (bo'lsa). */
data class BitimXato(val oflayn: Boolean, val matn: String? = null)

/**
 * Bitim ekrani holati (Windows va Android uchun BITTA): ro'yxat (tur chiplari, kabinet filtri), tanlangan bitim (sarlavha + zanjir-karta lentasi), tab, yozish.
 * [tab] `null` = Suhbat. [band] amal ketayotganda ikkinchi bosish ushlanadi.
 */
data class BitimHolat(
    val kompaniyaId: Long? = null,
    val royxat: List<BitimQator> = emptyList(), val royxatYuk: Yuk = Yuk.YUKLANMOQDA,
    val chip: String = "hammasi", val kabinet: String? = null,
    val tanlangan: Long? = null,
    val tafsilot: BitimTafsilot? = null, val tafsilotYuk: Yuk = Yuk.YUKLANMOQDA,
    val suhbat: BitimSuhbat? = null, val suhbatYuk: Yuk = Yuk.YUKLANMOQDA,
    val tab: String? = null, val javobKarta: Long? = null,
    val band: Boolean = false, val xato: BitimXato? = null,
)

class BitimEkran(private val klient: BitimKlient, private val scope: CoroutineScope, private val superadmin: Boolean = false) {
    private val _holat = MutableStateFlow(BitimHolat())
    val holat: StateFlow<BitimHolat> = _holat.asStateFlow()
    private var royxatIsh: Job? = null
    private var bitimIsh: Job? = null

    /** Ekran ochilganda / kompaniya almashganda. Boshqa kompaniya — hamma narsa tozalanadi (begona kompaniya bitimi qolmaydi). */
    fun ochish(kompaniyaId: Long?, kabinet: String? = null, bitimId: Long? = null) {
        val eski = _holat.value
        if (eski.kompaniyaId != kompaniyaId) {
            bitimIsh?.cancel()
            _holat.value = BitimHolat(kompaniyaId = kompaniyaId, kabinet = kabinet)
        } else if (kabinet != eski.kabinet) _holat.update { it.copy(kabinet = kabinet) }
        if (kompaniyaId == null) return
        if (bitimId != null) tanla(bitimId)
        if (eski.kompaniyaId != kompaniyaId || _holat.value.royxatYuk != Yuk.TAYYOR) royxatniOqi()
    }

    fun yangila() { royxatniOqi(); _holat.value.tanlangan?.let { bitimniOqi(it, tozala = false) } }

    private fun royxatniOqi() {
        val kid = _holat.value.kompaniyaId ?: return
        royxatIsh?.cancel()
        if (_holat.value.royxat.isEmpty()) _holat.update { it.copy(royxatYuk = Yuk.YUKLANMOQDA) }
        royxatIsh = scope.launch {
            val r = klient.royxat(kid)
            if (_holat.value.kompaniyaId != kid) return@launch
            _holat.update { s ->
                when (r) {
                    is BitimNatija.Tayyor -> s.copy(royxat = r.qiymat, royxatYuk = Yuk.TAYYOR)
                    BitimNatija.Oflayn -> s.copy(royxatYuk = Yuk.OFLAYN)
                    is BitimNatija.Xato -> s.copy(royxatYuk = Yuk.XATO)
                }
            }
        }
    }

    fun chip(kod: String) = _holat.update { it.copy(chip = kod) }

    /** Kabinet filtri (reestr kodi) yoki `null` = hammasi. */
    fun kabinet(kod: String?) = _holat.update { it.copy(kabinet = kod) }

    fun tab(kod: String?) = _holat.update { it.copy(tab = kod, xato = null) }

    fun javob(kartaId: Long?) = _holat.update { it.copy(javobKarta = kartaId) }

    fun tanla(bitimId: Long) {
        if (_holat.value.tanlangan == bitimId && _holat.value.tafsilot != null) return
        _holat.update { it.copy(tanlangan = bitimId, tab = null, javobKarta = null, xato = null) }
        bitimniOqi(bitimId, tozala = true)
    }

    fun yop() {
        bitimIsh?.cancel()
        _holat.update { it.copy(tanlangan = null, tafsilot = null, suhbat = null, tab = null, javobKarta = null, xato = null, band = false) }
    }

    private fun bitimniOqi(id: Long, tozala: Boolean) {
        val kid = _holat.value.kompaniyaId ?: return
        bitimIsh?.cancel()
        if (tozala) _holat.update { it.copy(tafsilot = null, suhbat = null, tafsilotYuk = Yuk.YUKLANMOQDA, suhbatYuk = Yuk.YUKLANMOQDA) }
        bitimIsh = scope.launch {
            val t = klient.tafsilot(kid, id)
            if (_holat.value.tanlangan != id) return@launch
            _holat.update { s ->
                when (t) {
                    is BitimNatija.Tayyor -> s.copy(tafsilot = t.qiymat, tafsilotYuk = Yuk.TAYYOR)
                    BitimNatija.Oflayn -> s.copy(tafsilotYuk = if (s.tafsilot != null) Yuk.TAYYOR else Yuk.OFLAYN)
                    // Server rad etdi (tomon emas / topilmadi): saytdagidek «Bu bitim sizga ko'rinmaydi».
                    is BitimNatija.Xato -> s.copy(tafsilotYuk = Yuk.YOPIQ, tafsilot = null)
                }
            }
            if (_holat.value.tafsilotYuk == Yuk.YOPIQ) return@launch
            suhbatniOqi(kid, id)
        }
    }

    private suspend fun suhbatniOqi(kid: Long, id: Long) {
        val r = klient.suhbat(kid, id)
        if (_holat.value.tanlangan != id) return
        _holat.update { s ->
            when (r) {
                is BitimNatija.Tayyor -> s.copy(suhbat = r.qiymat, suhbatYuk = Yuk.TAYYOR)
                BitimNatija.Oflayn -> s.copy(suhbatYuk = if (s.suhbat != null) Yuk.TAYYOR else Yuk.OFLAYN)
                is BitimNatija.Xato -> s.copy(suhbatYuk = Yuk.XATO)
            }
        }
    }

    /** Imzolash / «Ko'rdim». Natija serverdan; xato lentadagi xabarda ko'rsatiladi. Onlayn bo'lmasa HECH NARSA yuborilmaydi. */
    fun amal(kartaId: Long, imzola: Boolean) {
        val s = _holat.value
        val kid = s.kompaniyaId ?: return
        val id = s.tanlangan ?: return
        if (s.band) return
        _holat.update { it.copy(band = true, xato = null) }
        scope.launch {
            val r = klient.amal(kid, id, kartaId, imzola)
            if (_holat.value.tanlangan != id) return@launch
            yozishNatijasi(r, kid, id)
        }
    }

    /** Xabar yoki javob yuborish: faqat onlayn. Oflayn bo'lsa [BitimXato.oflayn]; matn saqlanadi (chaqiruvchi bo'shatmaydi). Muvaffaqiyatda `true` qaytariladi. */
    fun yoz(matn: String, qaytdi: (Boolean) -> Unit = {}) {
        val s = _holat.value
        val kid = s.kompaniyaId ?: return qaytdi(false)
        val id = s.tanlangan ?: return qaytdi(false)
        if (s.band) return qaytdi(false)
        val ota = s.suhbat?.kartalar?.firstOrNull { it.id == s.javobKarta }
        val yangi = Bitim.yangiKarta(matn, s.tafsilot?.holatChizigi?.joriy, ota) ?: return qaytdi(false)
        _holat.update { it.copy(band = true, xato = null) }
        scope.launch {
            val r = klient.karta(kid, id, yangi)
            if (_holat.value.tanlangan != id) return@launch
            val ok = r is BitimNatija.Tayyor
            yozishNatijasi(r, kid, id)
            if (ok) _holat.update { it.copy(javobKarta = null) }
            qaytdi(ok)
        }
    }

    private suspend fun yozishNatijasi(r: BitimNatija<Unit>, kid: Long, id: Long) {
        when (r) {
            is BitimNatija.Tayyor -> { _holat.update { it.copy(band = false, xato = null) }; suhbatniOqi(kid, id); royxatniOqi() }
            BitimNatija.Oflayn -> _holat.update { it.copy(band = false, xato = BitimXato(true)) }
            is BitimNatija.Xato -> _holat.update { it.copy(band = false, xato = BitimXato(false, r.matn ?: r.kod ?: "HTTP ${r.status}")) }
        }
    }

    // ---- hosila (sof) ----
    /** Ro'yxatda ko'rinadigan bitimlar: kabinet filtri (tur+rol) va tur chipi. */
    fun korinadi(s: BitimHolat = _holat.value, kabinetlar: List<QobiqBitimKabinet>): List<BitimQator> {
        val k = kabinetlar.firstOrNull { it.kod == s.kabinet }
        return Bitim.chipFiltr(BitimTab.kabinetBitimlari(k, s.royxat, superadmin), s.chip)
    }

    /** Tanlangan bitimning tablari (Suhbat tabi bu ro'yxatda emas). */
    fun tablar(s: BitimHolat = _holat.value, r: uz.anncorp.smeta.core.qobiq.QobiqReestr = uz.anncorp.smeta.core.qobiq.QobiqIlova.reestr): List<QobiqBitimKabinet> =
        s.tafsilot?.let { BitimTab.tablari(it.turi, it.meningRolim, superadmin, r) }.orEmpty()
}
