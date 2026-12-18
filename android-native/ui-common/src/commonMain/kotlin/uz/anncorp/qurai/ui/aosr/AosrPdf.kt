package uz.anncorp.qurai.ui.aosr

/*
 * The act blank as a PDF is laid out by the platform (the layout + the PDF writers live in `:shared` / the Android app: ui-common has no dependency on them).
 * This file is the plain-data contract between the screen and the host, so the screen stays the same on Windows and Android.
 */

/** One act as the blank needs it (all text; ISO dates). Same fields as the site's `AosrKirish`. */
data class AosrPdfAkt(
    val id: Long, val tur: String, val raqam: String, val sana: String?, val ishNomi: String, val obyektNomi: String, val ishTavsifi: String, val smoNomi: String,
    val loyihaTashkiloti: String, val loyihaHujjati: String, val materiallar: String, val chetlanishlar: String, val boshlanishSana: String?, val tugashSana: String?,
    val keyingiIshlar: String, val blankVarianti: String, val komissiya: List<AosrKom>, val seriyaNom: String?,
)

class AosrPdfNatija(val bytes: ByteArray, val faylNomi: String, /** SHA-256 (first 16 bytes, hex) of the canonical blank text: a repeat of the same blank is free. */ val xesh: String)

fun interface AosrPdfYasovchi {
    /** [kitob] = the print book (every act on its own page); otherwise exactly one act. [bugun] = ISO date for the book's file name. */
    fun yasa(akts: List<AosrPdfAkt>, kitob: Boolean, sanasiz: Boolean, bugun: String): AosrPdfNatija
}

fun aosrPdfAkt(a: AosrAkt, obyektNom: String, kompaniyaNom: String) = AosrPdfAkt(
    a.id, a.tur, a.raqam, a.sana, a.ishNomi, obyektNom, a.ishTavsifi, kompaniyaNom, a.loyihaTashkiloti, a.loyihaHujjati, a.materiallar, a.chetlanishlar,
    a.boshlanish, a.tugash, a.keyingiIshlar, a.blank, a.komissiya, a.seriya,
)

/** Same text as the site for the token record (`sabab`). */
fun aosrPdfSabab(a: AosrAkt, obyektNom: String) = "АОСР PDF № ${a.raqam} · $obyektNom"
fun aosrKitobSabab(obyektNom: String, soni: Int) = "Печатная книга АОСР · $obyektNom · $soni акт"
