package uz.anncorp.smeta.core.qobiq

/*
 * BITTA navigatsiya, ikki ilova. Android va Windows qobig'i manzil/sahifa/asbobni BIR XIL kod bilan hal qiladi ([QobiqNav.hal], [QobiqNav.asbobNishoni]);
 * platformalar faqat MA'LUMOT bilan farq qiladi — qaysi sahifaning shu ilovada o'z ekrani bor va qaysi ekranlar qobiqning o'z joyida turadi.
 * Ilgari Windows'da alohida yo'l topuvchi (`desktop/QobiqYol.kt`) bor edi: u o'chirildi, ikkala qobiq shu ta'rif orqali `QobiqNav` ni chaqiradi.
 */
class QobiqPlatforma private constructor(
    /** Reestrdagi `platforma` qiymati (`android` | `windows`). */
    val kod: String,
    /** Sayt sahifa kaliti -> shu ilovadagi ekran kodi (umumiy jadval: [QobiqIlova.ANDROID_MODUL] / [QobiqIlova.ILOVA_ID]); `null` — ekran yo'q. */
    val sahifaJadvali: Map<String, String?>,
    /** Katalog asbobining shu ilovadagi ekrani ([AsbobKatalog.NATIV]). */
    val asbobEkrani: (AsbobTavsif) -> String?,
    /** Qobiqning o'z joyida turadigan ekranlar (Bosh qatorlari, AI, Men, Bitim kabinetlari): Asboblar va «Boshqa» guruhida takrorlanmaydi. */
    val qobiqJoylari: Set<String>,
    /** Men bo'limlaridan ilova o'zi chizadiganlari; qolgani sayt sahifasi qobiq ichida. */
    val menNativ: Set<String>,
) {
    override fun toString(): String = "QobiqPlatforma($kod)"

    companion object {
        val ANDROID = QobiqPlatforma(
            "android", QobiqIlova.ANDROID_MODUL, { it.androidModul },
            qobiqJoylari = setOf("bugun", "obyektlar", "jarvis", "kompaniya"),
            menNativ = setOf("profil", "pin", "seans", "korinish", "bildirish", "kompaniyalarim"),
        )
        val WINDOWS = QobiqPlatforma(
            "windows", QobiqIlova.ILOVA_ID, { it.ilovaId },
            qobiqJoylari = setOf("bugun", "obyektlar", "bildirish", "sozlama") + QobiqIlova.BITIM_KABINET_IDLARI,
            // maxfiylik: native over POST /api/suhbat sozlama/sozlama_yoz; token: native balances (read-only) + the site page for top-up/history.
            menNativ = setOf("profil", "seans", "bildirish", "korinish", "kompaniyalarim", "maxfiylik", "token"),
        )
        val HAMMASI: List<QobiqPlatforma> = listOf(ANDROID, WINDOWS)
    }
}
