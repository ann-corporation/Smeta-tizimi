package uz.anncorp.qurai.desktop

import uz.anncorp.qurai.ui.aosr.AosrPdfAkt
import uz.anncorp.qurai.ui.aosr.AosrPdfNatija
import uz.anncorp.qurai.ui.aosr.AosrPdfYasovchi
import uz.anncorp.smeta.core.pdf.AosrBlank
import uz.anncorp.smeta.core.pdf.AosrBlankAzo
import uz.anncorp.smeta.core.pdf.AosrBlankKirish
import uz.anncorp.smeta.core.pdf.PdfFonts
import uz.anncorp.smeta.core.pdf.PdfWriter

/** Windows: the act blank / print book as a PDF written by the pure-Kotlin writer of `:shared` (embedded Noto Serif, so Cyrillic is real text). */
internal object AosrPdfWindows : AosrPdfYasovchi {
    private val fonts by lazy { PdfFonts.load() }

    override fun yasa(akts: List<AosrPdfAkt>, kitob: Boolean, sanasiz: Boolean, bugun: String): AosrPdfNatija {
        val t = AosrBlank.tayyorla(akts.map(::aosrBlankKirish), kitob, sanasiz, bugun, fonts)
        return AosrPdfNatija(PdfWriter.write(t.pages, fonts, t.sarlavha), t.faylNomi, t.xesh)
    }
}

internal fun aosrBlankKirish(a: AosrPdfAkt) = AosrBlankKirish(
    tur = a.tur, raqam = a.raqam, sana = a.sana, ishNomi = a.ishNomi, obyektNomi = a.obyektNomi, ishTavsifi = a.ishTavsifi, smoNomi = a.smoNomi,
    loyihaTashkiloti = a.loyihaTashkiloti, loyihaHujjati = a.loyihaHujjati, materiallar = a.materiallar, chetlanishlar = a.chetlanishlar,
    boshlanishSana = a.boshlanishSana, tugashSana = a.tugashSana, keyingiIshlar = a.keyingiIshlar, blankVarianti = a.blankVarianti,
    komissiya = a.komissiya.map { AosrBlankAzo(it.rol, it.fio, it.lavozim, it.tashkilot) }, seriyaNom = a.seriyaNom,
)
