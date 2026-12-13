package uz.anncorp.smeta.core.qobiq

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/*
 * YANGI QOBIQ REESTRI (Windows + Android). Saytning Telegramsimon qobig'i (/q/...) bo'limlari, obyekt tablari va Asboblar panjarasi
 * `frontend/src/qobiq/qobiq-reestr.json` da; bu yerda uning AYNAN nusxasi o'qiladi (`resources/qobiq/qobiq-reestr.json`,
 * `frontend/scripts/qobiq-reestr-ilova.mjs` yozadi, sayt testi eskirganini rad etadi). Ilova o'zi bo'lim/tab o'ylab topmaydi:
 * nom, tartib va guruh saytdagidek. Ruxsat (kim nimani ko'radi) serverda va har platformaning modul darvozasida qoladi.
 */

@Serializable
data class QobiqBolim(val kod: String, val belgi: String = "", val nom: String, val yol: String = "", val uy: Boolean = false)

@Serializable
data class QobiqChip(val kod: String, val nom: String)

@Serializable
data class QobiqQoshish(val kod: String, val nom: String, val sahifa: String? = null, val yol: String? = null)

@Serializable
data class QobiqObyektTab(val kod: String, val nom: String, val sahifa: String, val obyektYolda: Boolean = false)

@Serializable
data class QobiqAsbobGuruhi(val guruh: String, val sahifalar: List<String>)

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
    val asbobNomlari: Map<String, String> = emptyMap(),
    val asboblar: List<QobiqAsbobGuruhi> = emptyList(),
) {
    /** Uy bo'limi (sayt `QOBIQ_UY`): `uy: true` bo'lgani, bo'lmasa birinchisi. */
    val uy: QobiqBolim get() = bolimlar.firstOrNull { it.uy } ?: bolimlar.first()

    /** Asbob nomi saytdagidek: `asbobNomlari`, topilmasa sahifa kalitining o'zi. */
    fun asbobNomi(kalit: String): String = asbobNomlari[kalit] ?: kalit
}

/** Sayt sahifasi (asbob yoki obyekt tabi) ilovada: [ilovaId] — umumiy navigatsiya (QNav) bandi; [native] — shu platformada o'z ekrani bor. */
data class IlovaSahifa(val kalit: String, val nom: String, val ilovaId: String?, val native: Boolean)

data class IlovaAsbobGuruhi(val guruh: String, val sahifalar: List<IlovaSahifa>)

data class IlovaObyektTab(val kod: String, val nom: String, val sahifa: IlovaSahifa)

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
        "solishtiruv" to null,
        "dashboard" to null,      // rahbar paneli: Android'da alohida ekran, umumiy nav bandi yo'q
    )

    /** Ilova ichidagi nusxadan o'qiydi. Resurs yo'q yoki buzilgan bo'lsa — xato (jim bo'sh menyu ko'rsatilmaydi). */
    fun yukla(): QobiqReestr {
        val text = QobiqIlova::class.java.getResourceAsStream("/qobiq/qobiq-reestr.json")
            ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
            ?: error("qobiq/qobiq-reestr.json resursi topilmadi")
        return parse(text)
    }

    fun parse(text: String): QobiqReestr = json.decodeFromString(QobiqReestr.serializer(), text)

    val reestr: QobiqReestr by lazy { yukla() }

    fun ilovaId(kalit: String): String? = ILOVA_ID[kalit]

    /** Sahifa [mavjud] (platforma ochadigan nav id lari, masalan Windows `Mod.ids`) bilan: o'z ekrani bormi yoki vebda ochiladimi. */
    fun sahifa(kalit: String, nom: String, mavjud: Set<String>): IlovaSahifa {
        val id = ilovaId(kalit)
        return IlovaSahifa(kalit, nom, id, id != null && id in mavjud)
    }

    /** Asboblar panjarasi saytdagi tartibda. Sahifa tushib qolmaydi: o'z ekrani yo'qlari `native = false` (vebda ochiladi). */
    fun asboblar(mavjud: Set<String>, r: QobiqReestr = reestr): List<IlovaAsbobGuruhi> =
        r.asboblar.map { g -> IlovaAsbobGuruhi(g.guruh, g.sahifalar.map { k -> sahifa(k, r.asbobNomi(k), mavjud) }) }
            .filter { it.sahifalar.isNotEmpty() }

    /** Obyekt ichidagi tablar saytdagi tartib va nomda. */
    fun obyektTablari(mavjud: Set<String>, r: QobiqReestr = reestr): List<IlovaObyektTab> =
        r.obyektTablari.map { t -> IlovaObyektTab(t.kod, t.nom, sahifa(t.sahifa, t.nom, mavjud)) }

    /** Reestrdagi barcha sahifa kalitlari (asboblar, obyekt tablari, «+» bandlari, obyektlar umumiy ko'rinishi). */
    fun barchaKalitlar(r: QobiqReestr = reestr): Set<String> = buildSet {
        r.asboblar.forEach { addAll(it.sahifalar) }
        r.obyektTablari.forEach { add(it.sahifa) }
        r.qoshish.mapNotNullTo(this) { it.sahifa }
        r.obyektlarUmumiy?.let { add(it) }
    }
}
