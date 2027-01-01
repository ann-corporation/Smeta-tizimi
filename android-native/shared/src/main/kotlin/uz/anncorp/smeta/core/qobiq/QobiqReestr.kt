package uz.anncorp.smeta.core.qobiq

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/*
 * YANGI QOBIQ REESTRI (Windows + Android). Saytning Telegramsimon qobig'i (/q/...) bo'limlari, obyekt tablari va Asboblar panjarasi
 * `frontend/src/qobiq/qobiq-reestr.json` da; bu yerda uning AYNAN nusxasi o'qiladi (`resources/qobiq/qobiq-reestr.json`,
 * `frontend/scripts/qobiq-reestr-ilova.mjs` yozadi, sayt testi eskirganini rad etadi). Ilova o'zi bo'lim/tab o'ylab topmaydi:
 * nom, tartib va guruh saytdagidek. Ruxsat (kim nimani ko'radi) serverda va har platformaning modul darvozasida qoladi.
 */

/**
 * Qobiq bo'limi (v3, Variant A). [belgi] — lucide nomi (`QIcons.kt` bilan bir xil: House, MessageSquare, LayoutDashboard, Bot, Building2, Crown, User);
 * [kim] — `hamma` | `ruxsatli` (Sozlama qatlami ruxsati) | `superadmin`; [platforma] — qaysi ilovada ("veb", "windows", "android"; Pult faqat veb);
 * [tabbar] `false` — telefon pastki tabbariga chiqmaydi.
 */
@Serializable
data class QobiqBolim(
    val kod: String, val belgi: String = "", val nom: String, val yol: String = "", val uy: Boolean = false,
    val kim: String = "hamma", val platforma: List<String> = listOf("veb", "windows", "android"), val tabbar: Boolean = true,
)

@Serializable
data class QobiqChip(val kod: String, val nom: String)

@Serializable
data class QobiqQoshish(val kod: String, val nom: String, val sahifa: String? = null, val yol: String? = null)

@Serializable
data class QobiqObyektTab(val kod: String, val nom: String, val sahifa: String, val obyektYolda: Boolean = false)

/** F2 Obyekt sahifasi tabi (`obyektSahifa.tablar`): [sahifa] `null` — sayt o'z ekranida chizadi (Bitimlar), [faqatTomon] — egasi bo'lmagan tomonga ham ko'rinadi. */
@Serializable
data class QobiqObyektSahifaTab(val kod: String, val nom: String, val sahifa: String? = null, val faqatTomon: Boolean = false)

@Serializable
data class QobiqHujjatTugma(val kod: String, val nom: String, val sahifa: String)

@Serializable
data class QobiqObyektSahifa(
    val tablar: List<QobiqObyektSahifaTab> = emptyList(),
    val hujjatTugmalari: List<QobiqHujjatTugma> = emptyList(),
    /** Eski obyekt tablari (F-2 tayyorlash, Pul, Ombor): saytda «Boshqa» tabi plitkalari, ilovada alohida tab bo'lib ochiladi. */
    val boshqaTugmalari: List<QobiqHujjatTugma> = emptyList(),
)

@Serializable
data class QobiqAsbobGuruhi(val guruh: String, val sahifalar: List<String>)

/** Sozlama 3 qatlami (F4): Men / Kompaniya / Pult. `platforma`: qaysi ilovada ("veb", "windows", "android"); Pult faqat veb. */
@Serializable
data class QobiqSozlamaQatlam(val kod: String, val belgi: String = "", val nom: String, val yol: String = "", val kim: String = "hamma", val platforma: List<String> = emptyList())

@Serializable
data class QobiqSozlamaBolim(val qatlam: String, val kod: String, val nom: String, val izoh: String? = null, val ruxsat: String? = null)

@Serializable
data class QobiqSozlama(val qatlamlar: List<QobiqSozlamaQatlam> = emptyList(), val bolimlar: List<QobiqSozlamaBolim> = emptyList())
/** «Asboblar» katalogi (`asbobKatalog`, Variant A): [ikon] — lucide nomi (`QIcons.byName`), [rang] — dizayn token nomi (accent|ok|warn|danger|dim). */
@Serializable
data class QobiqKatalogGuruh(val kod: String, val nom: String, val ikon: String = "", val rang: String = "accent")

/** Katalog asbobi: [sahifalar] — sahifa kalitlari (birinchisi ochiladi); [keyin] yoki bo'sh [sahifalar] — hali yo'q, bosilmaydi. */
@Serializable
data class QobiqKatalogAsbob(
    val kod: String, val guruh: String, val nom: String, val tavsif: String = "", val ikon: String = "",
    val sahifalar: List<String> = emptyList(), val keyin: Boolean = false,
    /** [ichki] bo'lsa [vebSahifa] — o'z sahifa kaliti yo'q ichki sahifa (`/admin/<x>`); [qobiqYol] — faqat sayt uchun. */
    val ichki: Boolean = false, val vebSahifa: String? = null, val qobiqYol: String? = null,
)

/** Bitim ichidagi sahifa (kabinet): [kod] — `/q/bitim?s=<kod>`, [sahifa] — eski `/admin/<sahifa>` kaliti. */
@Serializable
data class QobiqBitimKabinet(val kod: String, val nom: String, val sahifa: String)

@Serializable
data class QobiqBitimKabinetlar(val royxat: List<QobiqBitimKabinet> = emptyList())

@Serializable
data class QobiqAsbobKatalog(val guruhlar: List<QobiqKatalogGuruh> = emptyList(), val asboblar: List<QobiqKatalogAsbob> = emptyList())

@Serializable
data class QobiqReestr(
    val versiya: Int,
    val bolimlar: List<QobiqBolim>,
    val boshChiplari: List<QobiqChip> = emptyList(),
    val suhbatChiplari: List<QobiqChip> = emptyList(),
    val qoshish: List<QobiqQoshish> = emptyList(),
    val tarmoq: List<String> = emptyList(),
    val obyektlarUmumiy: String? = null,
    val obyektTablari: List<QobiqObyektTab> = emptyList(),
    val obyektSahifa: QobiqObyektSahifa = QobiqObyektSahifa(),
    val asbobNomlari: Map<String, String> = emptyMap(),
    val asboblar: List<QobiqAsbobGuruhi> = emptyList(),
    val sozlama: QobiqSozlama = QobiqSozlama(),
    val asbobKatalog: QobiqAsbobKatalog = QobiqAsbobKatalog(),
    val bitimKabinetlar: QobiqBitimKabinetlar = QobiqBitimKabinetlar(),
) {
    /** Shu ilovada ko'rinadigan sozlama qatlamlari (reestr platforma bo'yicha; Pult — faqat veb). */
    fun sozlamaQatlamlari(platforma: String): List<QobiqSozlamaQatlam> = sozlama.qatlamlar.filter { platforma in it.platforma }

    fun sozlamaBolimlari(qatlam: String): List<QobiqSozlamaBolim> = sozlama.bolimlar.filter { it.qatlam == qatlam }

    /** Shu ilovada ko'rinadigan bo'limlar reestr tartibida (v3): Pult — faqat veb. Ruxsat (kim) chaqiruvchida/serverda tekshiriladi. */
    fun bolimlar(platforma: String): List<QobiqBolim> = bolimlar.filter { platforma in it.platforma }

    /** Uy bo'limi (sayt `QOBIQ_UY`): `uy: true` bo'lgani, bo'lmasa birinchisi. */
    val uy: QobiqBolim get() = bolimlar.firstOrNull { it.uy } ?: bolimlar.first()

    /**
     * Sahifa kalitining odam tilidagi nomi saytdagidek: asbob nomi, obyekt tab/tugma nomi, «+» bandi, bitim kabineti, so'ng sayt sahifalari jadvali
     * ([QobiqSahifaNomi]). Hech biri topilmasa `null` (xom kalit nom EMAS).
     */
    fun sahifaNomi(kalit: String): String? = asbobNomlari[kalit]
        ?: obyektSahifa.hujjatTugmalari.firstOrNull { it.sahifa == kalit }?.nom
        ?: obyektSahifa.boshqaTugmalari.firstOrNull { it.sahifa == kalit }?.nom
        ?: obyektSahifa.tablar.firstOrNull { it.sahifa == kalit }?.nom
        ?: obyektTablari.firstOrNull { it.sahifa == kalit }?.nom
        ?: bitimKabinetlar.royxat.firstOrNull { it.sahifa == kalit }?.nom
        ?: qoshish.firstOrNull { it.sahifa == kalit }?.nom
        ?: QobiqSahifaNomi.NOMLAR[kalit]
        ?: asbobKatalog.asboblar.firstOrNull { it.sahifalar.firstOrNull() == kalit }?.nom

    /** Sarlavhada ko'rsatiladigan nom: [sahifaNomi]; faqat reestrda ham, jadvalda ham yo'q kalit uchun kalitning o'zi (test buni rad etadi). */
    fun nomi(kalit: String): String = sahifaNomi(kalit) ?: kalit

    /** Faqat `asbobNomlari` (qisqa asbob nomi); topilmasa kalitning o'zi. Sarlavha uchun [nomi] ishlating. */
    fun asbobNomi(kalit: String): String = asbobNomlari[kalit] ?: kalit
}

/** Sayt sahifasi (asbob yoki obyekt tabi) ilovada: [ilovaId] — umumiy navigatsiya (QNav) bandi; [native] — shu platformada o'z ekrani bor. */
data class IlovaSahifa(val kalit: String, val nom: String, val ilovaId: String?, val native: Boolean)

data class IlovaAsbobGuruhi(val guruh: String, val sahifalar: List<IlovaSahifa>)

data class IlovaObyektTab(val kod: String, val nom: String, val sahifa: IlovaSahifa)

/** Android «Barcha modullar» ro'yxatining bir guruhi: [nom] saytdagi asboblar guruhi (`null` — reestrda yo'q modullar), [kodlar] — `ModuleCatalog` kodlari. */
data class ModulGuruhi(val nom: String?, val kodlar: List<String>)

object QobiqIlova {
    private val json = Json { ignoreUnknownKeys = true }

    /**
     * Sayt sahifa kaliti (`frontend/src/lib/reestr/sahifa.ts` `kalit`) -> ilovalardagi umumiy navigatsiya bandi (`ui-common` QNav id,
     * Windows `Mod.id`, Android bo'lim). `null` — ilovada o'z ekrani hali yo'q, platforma «Veb'da ochish» beradi
     * (Windows: bir martalik bilet bilan brauzer, Android: WebView). Reestrga yangi asbob qo'shilsa shu ro'yxat ham to'ldiriladi
     * (`QobiqReestrTest` buni talab qiladi), shunda hech bir platforma jim qolmaydi.
     */
    val ILOVA_ID: Map<String, String?> = linkedMapOf(
        "obyektlar" to "obyektlar",
        "holat" to "smeta",
        "fakt" to "fakt",
        "f2-tayyorlash" to "f2",
        "documents" to "hujjat",
        "moliya" to "moliya",
        "logistika" to "ombor",
        "narxlar" to "narx",
        "m29" to "m29",
        "shartnoma-liniya" to "tomonlar",
        "smeta-studio" to null,   // smeta tahriri ikkala ilovada ham veb (PLATFORMA_PARITET §3 P3)
        "aosr" to null,           // AOSR yaratish hali ilovada yo'q (PLATFORMA_PARITET §3 P1)
        "f2-reestr" to null,      // F2 Obyekt sahifasi «Hujjatlar» og'ir bandlari: ilovada alohida ekran yo'q — veb'da
        "nakopitelniy" to null,
        "hujjat-nazorat" to null, // Obyekt -> Hujjatlar tugmasi (sahifa-joyi.json): ilovada alohida ekran yo'q — veb'da
        "chizmalar" to null,
        "solishtiruv" to null,
        "dashboard" to null,      // rahbar paneli: Android'da alohida ekran, umumiy nav bandi yo'q
        // Bitim kabinetlari (`bitimKabinetlar`): ikkala ilovada ham o'z ekrani bor (ui-common `kabinet`), Bitim tabidan ochiladi.
        "nazorat" to "nazorat",
        "nazorat/tekshiruv" to "nazorat-tekshiruv",
        "nazorat/jurnal" to "nazorat-jurnal",
        "zakazchik" to "zakazchik",
        "laboratoriya" to "laboratoriya",
        "subpudratchi" to "subpudratchi",
        "subpudrat" to "subpudrat",
        "yetkazuvchi" to "yetkazuvchi",
        "tender" to "tender",
        "tender-ochiq" to "tender-ochiq",
    )

    /**
     * ILOVA_ID dagi bitim kabinetlari ekranlari: ular umumiy navigatsiyaning (QNav) bandi EMAS, Bitim tabi ichidan ochiladi
     * (`BitimTab.nishon` -> Nativ). `QobiqNavMoslikTest` QNav'da bo'lmagan id ni faqat shu ro'yxatda bo'lsa qabul qiladi.
     */
    val BITIM_KABINET_IDLARI: Set<String> = setOf(
        "nazorat", "nazorat-tekshiruv", "nazorat-jurnal", "zakazchik", "laboratoriya",
        "subpudratchi", "subpudrat", "yetkazuvchi", "tender", "tender-ochiq",
    )

    /**
     * Sayt sahifa kaliti -> Android `ModuleCatalog` kodi (`app/.../core/data/Modules.kt`). `null` — Android'da bunday modul yo'q
     * (veb'da ochiladi). `obyektlarUmumiy` (dashboard) ham shu yerda: u Asboblar panjarasida emas, lekin modul ro'yxatida «Rahbar».
     */
    val ANDROID_MODUL: Map<String, String?> = linkedMapOf(
        "obyektlar" to "obyektlar",
        "holat" to "smeta",
        "fakt" to "fakt",
        "f2-tayyorlash" to "f2",
        "documents" to "hujjat",
        "moliya" to "moliya",
        "logistika" to "ombor",
        "narxlar" to "narx",
        "m29" to "m29",
        "aosr" to "aosr",
        "dashboard" to "rahbar",
        "haydovchi" to "haydovchi",   // «Transport» asbobining ikkinchi sahifasi: havoladan ham o'z ekrani ochiladi
        "smeta-studio" to null,
        "solishtiruv" to null,
        "shartnoma-liniya" to null,
        "f2-reestr" to null,
        "nakopitelniy" to null,
        "hujjat-nazorat" to null,
        "chizmalar" to null,
    )

    /** Qobiqning o'z ekranlari (sahifa kaliti emas): Bildirishnomalar, Sozlamalar. */
    private val QOBIQ_EKRAN_NOMLARI = mapOf("bildirish" to "Bildirishnomalar", "sozlama" to "Sozlamalar", "bugun" to "Bugun",
        "kochirish" to "Boshqa obyektga ko‘chirish", "f2-izoh" to "F-2 izohlari", "kassa" to "Kassa", "chegara" to "Narx chegarasi")

    /**
     * Platforma ekran kodining (Windows `Mod.id`) odam nomi: shu ekranga olib boradigan sahifa kaliti nomi, katalog asbobi nomi, qobiq ekrani.
     * Hech biri bo'lmasa `null` — ekran kodi sarlavhada xom ko'rinmasin (`SahifaNomiTest` har `Mod` uchun tekshiradi).
     */
    fun ekranNomi(id: String, r: QobiqReestr = reestr): String? =
        ILOVA_ID.entries.firstOrNull { it.value == id }?.key?.let { r.sahifaNomi(it) }
            ?: AsbobKatalog.qur(r).second.firstOrNull { it.ilovaId == id }?.nom
            ?: QOBIQ_EKRAN_NOMLARI[id] ?: r.sahifaNomi(id)

    /** Saytdagi sahifa manzili qobiq ichida: har reestr kaliti `/admin/<kalit>` sahifasi, qobiqda `/q/a/<kalit>` (E4 «Veb'da ochish»). */
    fun vebYol(kalit: String): String = "/q/a/$kalit"

    /**
     * Bir martalik bilet (`POST /api/mobil/web-bilet`, ADR W1) faqat `/admin/...` yo'lni qabul qiladi (server `BILET_YOL`), `/q/a/...` ni emas:
     * bilet shu yo'lga yo'naltiradi, sayt o'zi yangi qobiqqa o'tkazadi. Serverga o'zgartirish kerak emas.
     */
    fun biletYol(kalit: String): String = "/admin/$kalit"

    /**
     * Android modul kodlarini saytdagi asboblar guruhlariga bo'ladi: guruh va tartib saytdagidek, har kod BIR marta (yo'qolmaydi, takrorlanmaydi).
     * Reestrda hech qaysi guruhga tushmagan kodlar oxirgi `nom = null` guruhiga (chaqiruvchi o'zi nomlaydi) tartibini saqlab tushadi.
     * [kodlar] — foydalanuvchiga ko'rinadigan modullar (ruxsat/modul darvozasi chaqiruvchida o'tgan).
     */
    fun modulGuruhlari(kodlar: List<String>, r: QobiqReestr = reestr): List<ModulGuruhi> {
        val bor = kodlar.toSet()
        val olingan = mutableSetOf<String>()
        val guruhlar = r.asboblar.mapNotNull { g ->
            val ichida = g.sahifalar.mapNotNull { ANDROID_MODUL[it] }.filter { it in bor && olingan.add(it) }
            if (ichida.isEmpty()) null else ModulGuruhi(g.guruh, ichida)
        }
        val qolgan = kodlar.distinct().filter { it !in olingan }
        return if (qolgan.isEmpty()) guruhlar else guruhlar + ModulGuruhi(null, qolgan)
    }

    /** Ilova ichidagi nusxadan o'qiydi. Resurs yo'q yoki buzilgan bo'lsa — xato (jim bo'sh menyu ko'rsatilmaydi). */
    fun yukla(): QobiqReestr {
        val text = QobiqIlova::class.java.getResourceAsStream("/qobiq/qobiq-reestr.json")
            ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
            ?: error("qobiq/qobiq-reestr.json resursi topilmadi")
        return parse(text)
    }

    fun parse(text: String): QobiqReestr = json.decodeFromString(QobiqReestr.serializer(), text)

    val reestr: QobiqReestr by lazy { yukla() }

    /**
     * Bitim kabinetlari o'z native ekraniga ega (ui-common `BitimKabinetEkran`): ular umumiy navigatsiya (QNav) bo'limi emas, bitim tabi ichida ochiladi,
     * shuning uchun QNav bilan bog'langan [ILOVA_ID] ga emas shu yerga yoziladi. Qiymat = ekran kaliti.
     */
    val BITIM_ILOVA_ID: Map<String, String> = linkedMapOf("taqdimlar" to "taqdimlar", "murojaatlar" to "murojaatlar", "loyihachi" to "loyihachi")

    fun ilovaId(kalit: String): String? = ILOVA_ID[kalit] ?: BITIM_ILOVA_ID[kalit]

    /** Hamma native bitim kabinetlari (13): [BITIM_KABINET_IDLARI] (Windows Mod + ui-common kabinet) + [BITIM_ILOVA_ID] (ui-common itim). BitimTab.nishon shu ro'yxat bilan Nativ/Veb ni hal qiladi. */
    val BITIM_NATIV_HAMMASI: Set<String> by lazy { BITIM_KABINET_IDLARI + BITIM_ILOVA_ID.values }

    /** Sahifa [mavjud] (platforma ochadigan nav id lari, masalan Windows `Mod.ids`) bilan: o'z ekrani bormi yoki vebda ochiladimi. */
    fun sahifa(kalit: String, nom: String, mavjud: Set<String>): IlovaSahifa {
        val id = ilovaId(kalit)
        return IlovaSahifa(kalit, nom, id, id != null && id in mavjud)
    }

    /** Asboblar panjarasi saytdagi tartibda. Sahifa tushib qolmaydi: o'z ekrani yo'qlari `native = false` (vebda ochiladi). */
    fun asboblar(mavjud: Set<String>, r: QobiqReestr = reestr): List<IlovaAsbobGuruhi> =
        r.asboblar.map { g -> IlovaAsbobGuruhi(g.guruh, g.sahifalar.map { k -> sahifa(k, r.nomi(k), mavjud) }) }
            .filter { it.sahifalar.isNotEmpty() }

    /** Obyekt ichidagi tablar saytdagi tartib va nomda. */
    fun obyektTablari(mavjud: Set<String>, r: QobiqReestr = reestr): List<IlovaObyektTab> =
        r.obyektTablari.map { t -> IlovaObyektTab(t.kod, t.nom, sahifa(t.sahifa, t.nom, mavjud)) }

    /**
     * F2 Obyekt sahifasining tablari saytdagi tartib va nomda (`obyektSahifa.tablar`). O'z ekrani bor tab mavjud ekranga o'raladi
     * (Smeta va fakt, Fakt, Hujjatlar); `sahifa == null` (Bitimlar) — ilovada hali o'z ekrani yo'q: `native = false`, veb'da ochiladi.
     */
    fun obyektSahifaTablari(mavjud: Set<String>, r: QobiqReestr = reestr): List<IlovaObyektTab> =
        r.obyektSahifa.tablar.flatMap { t ->
            // «Boshqa» saytda plitkalar; ilovada har plitka o'z ekraniga ega alohida tab (F-2, Pul, Ombor yo'qolmaydi).
            if (t.kod == "boshqa") r.obyektSahifa.boshqaTugmalari.map { b -> IlovaObyektTab(b.kod, b.nom, sahifa(b.sahifa, b.nom, mavjud)) }
            else listOf(IlovaObyektTab(t.kod, t.nom, t.sahifa?.let { sahifa(it, t.nom, mavjud) } ?: IlovaSahifa(t.kod, t.nom, null, false)))
        }

    /** Ilova qobig'ida (Windows Shell) HAQIQATAN ko'rinadigan obyekt tablari: faqat o'z ekrani borlari (Bitimlar — vebda). Shell ham, test ham shu ro'yxatni ishlatadi. */
    fun obyektTablariIlovada(mavjud: Set<String>, r: QobiqReestr = reestr): List<IlovaObyektTab> =
        obyektSahifaTablari(mavjud, r).filter { it.sahifa.native }

    /** Reestrdagi barcha sahifa kalitlari (asboblar, obyekt tablari, «+» bandlari, obyektlar umumiy ko'rinishi). */
    fun barchaKalitlar(r: QobiqReestr = reestr): Set<String> = buildSet {
        r.asboblar.forEach { addAll(it.sahifalar) }
        r.obyektTablari.forEach { add(it.sahifa) }
        r.obyektSahifa.tablar.mapNotNullTo(this) { it.sahifa }
        r.obyektSahifa.hujjatTugmalari.forEach { add(it.sahifa) }
        r.obyektSahifa.boshqaTugmalari.forEach { add(it.sahifa) }
        r.qoshish.mapNotNullTo(this) { it.sahifa }
        r.obyektlarUmumiy?.let { add(it) }
    }
}
