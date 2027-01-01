package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.core.data.RetryLimits
import uz.anncorp.smeta.core.data.SecretCipher
import java.io.File
import java.security.MessageDigest
import java.util.UUID

/*
 * Yozilgan, lekin yuborilmagan matn (qoralama) va yuborish navbati — foydalanuvchi (qurilma) bo'yicha, diskda SHIFRLANGAN.
 * Saytdagidek: bir xil klient_id qayta yuboriladi (serverda bitta nusxa); tarmoq xatosi o'zi qayta uriniladi, server rad etgani — faqat tugma bilan.
 * Fayl baytlari diskka yozilmaydi: ilova qayta ochilsa «fayl yo'qoldi, qaytadan tanlang».
 */

@Serializable
data class NavbatXabar(
    val klientId: String, val suhbat: String, val matn: String, val javobSeq: Long? = null, val vaqt: Long,
    /** null — navbatda / yuborilmoqda; `TARMOQ`, server kodi yoki [SuhbatNavbat.FAYL_YOQOLDI]. */
    val xato: String? = null,
    val faylNom: String? = null, val faylMime: String? = null,
    /** Muvaffaqiyatsiz (tarmoq) urinishlar soni — umumiy [RetryLimits] chegarasi uchun. */
    val urinish: Int = 0,
)

@Serializable
data class SuhbatXotiraHolat(val qoralama: Map<String, String> = emptyMap(), val navbat: List<NavbatXabar> = emptyList())

class SuhbatNavbat(
    private val klient: () -> SuhbatXabarKlient,
    private val media: () -> SuhbatMediaYol,
    private val papka: File,
    private val cipher: SecretCipher,
    /** Qurilma / foydalanuvchi kaliti; null — kirilmagan (hech narsa yozilmaydi). */
    private val egasi: () -> String?,
    /** [egasi] kaliti o'zgargan bo'lsa (avval qurilma, endi odam bo'yicha) oldingi kalit: yangi fayl yo'q bo'lsa xotira bir marta o'sha yerdan olinadi. */
    private val avvalgiEga: () -> String? = { null },
    private val soat: () -> Long = System::currentTimeMillis,
) {
    private val json = Json { ignoreUnknownKeys = true }
    private val fayllar = HashMap<String, SuhbatFayl>()
    private val yuborilmoqda = HashSet<String>()
    private val qulf = Mutex()
    private var yuklanganEga: String? = null

    private val _holat = MutableStateFlow(SuhbatXotiraHolat())
    val holat: StateFlow<SuhbatXotiraHolat> = _holat.asStateFlow()
    private val _yuborildi = MutableSharedFlow<SuhbatXabar>(extraBufferCapacity = 32)
    /** Server qabul qilgan xabarlar (ochiq oyna lentaga qo'shadi). */
    val yuborildi: SharedFlow<SuhbatXabar> = _yuborildi.asSharedFlow()

    private fun fayl(ega: String) = File(papka, MessageDigest.getInstance("SHA-256").digest(ega.toByteArray()).joinToString("") { "%02x".format(it) }.take(32) + ".bin")

    /** Ega o'zgargan bo'lsa (chiqish / boshqa hisob) xotira almashtiriladi: birovning qoralamasi boshqaga ko'rinmaydi. */
    @Synchronized
    fun yukla() {
        val ega = egasi()
        if (ega == yuklanganEga) return
        yuklanganEga = ega
        fayllar.clear()
        if (ega != null && !fayl(ega).exists()) avvalgiEga()?.let(::fayl)?.takeIf { it.exists() }?.let { eski -> runCatching { eski.copyTo(fayl(ega)); eski.delete() } }
        val o = ega?.let { e -> runCatching { json.decodeFromString(SuhbatXotiraHolat.serializer(), String(cipher.decrypt(fayl(e).readBytes()), Charsets.UTF_8)) }.getOrNull() } ?: SuhbatXotiraHolat()
        _holat.value = o.copy(navbat = o.navbat.map { if (it.faylNom != null) it.copy(xato = FAYL_YOQOLDI) else it })
    }

    @Synchronized
    private fun ozgartir(f: (SuhbatXotiraHolat) -> SuhbatXotiraHolat) {
        yukla()
        val yangi = f(_holat.value)
        _holat.value = yangi
        val ega = yuklanganEga ?: return
        runCatching {
            papka.mkdirs()
            val maqsad = fayl(ega)
            val tmp = File(papka, maqsad.name + ".tmp")
            tmp.writeBytes(cipher.encrypt(json.encodeToString(SuhbatXotiraHolat.serializer(), yangi).toByteArray()))
            if (!tmp.renameTo(maqsad)) { maqsad.delete(); tmp.renameTo(maqsad) }
        }
    }

    fun qoralama(suhbat: String): String { yukla(); return _holat.value.qoralama[suhbat].orEmpty() }

    fun qoralamaYoz(suhbat: String, matn: String) = ozgartir {
        it.copy(qoralama = if (matn.isBlank()) it.qoralama - suhbat else it.qoralama + (suhbat to matn))
    }

    fun kutilayotgan(suhbat: String): List<NavbatXabar> = _holat.value.navbat.filter { it.suhbat == suhbat }

    fun qosh(suhbat: String, matn: String, javobSeq: Long?): String {
        val k = NavbatXabar(UUID.randomUUID().toString(), suhbat, matn.trim(), javobSeq, soat())
        ozgartir { it.copy(navbat = it.navbat + k, qoralama = it.qoralama - suhbat) }
        return k.klientId
    }

    fun qoshFayl(suhbat: String, f: SuhbatFayl, matn: String, javobSeq: Long?): String {
        val k = NavbatXabar(
            UUID.randomUUID().toString(), suhbat, matn.trim(), javobSeq, soat(), faylNom = f.nom, faylMime = f.mime,
            xato = if (f.bytes.size > SUHBAT_FAYL_MAX) "FILE_TOO_LARGE" else null,
        )
        ozgartir { fayllar[k.klientId] = f; it.copy(navbat = it.navbat + k) }
        return k.klientId
    }

    /** Yuborilmaganni ro'yxatdan olib tashlash (foydalanuvchi qarori). */
    fun olibTashla(klientId: String) = ozgartir { fayllar.remove(klientId); it.copy(navbat = it.navbat.filter { x -> x.klientId != klientId }) }

    private fun belgila(klientId: String, xato: String?) = ozgartir { h -> h.copy(navbat = h.navbat.map { if (it.klientId == klientId) it.copy(xato = xato) else it }) }

    /** Tarmoq xatosi sanaladi; umumiy chegaradan o'tgan yozuv to'xtaydi va faqat tugma bilan qayta yuboriladi. */
    private fun tarmoqXatosi(klientId: String) = ozgartir { h ->
        h.copy(navbat = h.navbat.map {
            if (it.klientId != klientId) it else {
                val n = it.urinish + 1
                it.copy(urinish = n, xato = if (RetryLimits.exhausted(true, n, soat() - it.vaqt)) URINISH_TUGADI else TARMOQ)
            }
        })
    }

    /** Bitta yozuvni yuboradi. true — server qabul qildi. */
    suspend fun yubor(klientId: String): Boolean {
        yukla()
        val k = _holat.value.navbat.firstOrNull { it.klientId == klientId } ?: return false
        synchronized(yuborilmoqda) { if (!yuborilmoqda.add(klientId)) return false }
        try {
            val f = if (k.faylNom != null) fayllar[klientId] else null
            if (k.faylNom != null && f == null) { belgila(klientId, FAYL_YOQOLDI); return false }
            if (k.xato == URINISH_TUGADI) ozgartir { h -> h.copy(navbat = h.navbat.map { if (it.klientId == klientId) it.copy(urinish = 0, vaqt = soat()) else it }) }
            belgila(klientId, null)
            val r = if (f != null) media().yukla(k.suhbat, k.klientId, f, k.matn, k.javobSeq) else klient().yubor(k.suhbat, k.klientId, k.matn, k.javobSeq)
            return when (r) {
                is SuhbatNatija.Tayyor -> { _yuborildi.tryEmit(r.qiymat); olibTashla(klientId); true }
                SuhbatNatija.Tarmoq -> { tarmoqXatosi(klientId); false }
                SuhbatNatija.Yopiq -> { belgila(klientId, "YOPIQ"); false }
                is SuhbatNatija.Xato -> { belgila(klientId, r.kod); false }
            }
        } finally { synchronized(yuborilmoqda) { yuborilmoqda.remove(klientId) } }
    }

    /**
     * Navbatdagi (hali urinilmagan yoki tarmoq xatosi olgan) hammasini yozilgan tartibda yuboradi. Bir suhbatda birinchisi o'tmasa,
     * o'sha suhbatning keyingilari kutadi (tartib buzilmaydi). Server rad etgani o'zi qayta yuborilmaydi.
     */
    suspend fun hammasiniYubor() = qulf.withLock {
        yukla()
        val toxtagan = HashSet<String>()
        _holat.value.navbat.filter { it.xato == null || it.xato == TARMOQ }.forEach { k ->
            if (k.suhbat !in toxtagan && !yubor(k.klientId)) toxtagan += k.suhbat
        }
    }

    companion object {
        const val TARMOQ = "TARMOQ"
        const val URINISH_TUGADI = "URINISH_TUGADI"
        const val FAYL_YOQOLDI = "FAYL_YOQOLDI"

        /** Server kodi -> odam tili (i18n kaliti). */
        fun xatoMatni(kod: String?): String? = when (kod) {
            null, TARMOQ -> null
            URINISH_TUGADI -> "Urinishlar tugadi — xabar yuborilmadi."
            FAYL_YOQOLDI -> "Fayl saqlanmagan — qaytadan tanlang."
            "FILE_TOO_LARGE" -> "Fayl juda katta (25 MB gacha)."
            "KVOTA_TUGADI" -> "Disk hajmi tugagan."
            "RUXSAT_YOQ", "AZO_EMAS" -> "Bu suhbatga yozib bo‘lmaydi."
            "MATN_UZUN" -> "Xabar juda uzun."
            else -> "Server qabul qilmadi."
        }
    }
}
