package uz.anncorp.smeta.feature.aosr

import android.content.Context
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.math.roundToInt
import uz.anncorp.qurai.ui.aosr.AosrPdfAkt
import uz.anncorp.qurai.ui.aosr.AosrPdfNatija
import uz.anncorp.qurai.ui.aosr.AosrPdfYasovchi
import uz.anncorp.smeta.core.pdf.AosrBlank
import uz.anncorp.smeta.core.pdf.AosrBlankAzo
import uz.anncorp.smeta.core.pdf.AosrBlankKirish
import uz.anncorp.smeta.core.pdf.PdfFonts
import uz.anncorp.smeta.core.pdf.PdfLine
import uz.anncorp.smeta.core.pdf.PdfPage
import uz.anncorp.smeta.core.pdf.PdfRect
import uz.anncorp.smeta.core.pdf.PdfText

/**
 * Android: the act blank / print book through `android.graphics.pdf.PdfDocument`. The layout is the shared page model of `:shared` (measured with the same Noto Serif
 * metrics the JVM writer uses), so the text wraps the same as on Windows; this class only paints the drawing primitives.
 */
class AosrPdfAndroid(private val context: Context) : AosrPdfYasovchi {
    private val fonts by lazy { PdfFonts.load() }
    private val faces: Pair<Typeface, Typeface> by lazy {
        fun face(name: String, ttf: ByteArray): Typeface {
            val f = File(context.cacheDir, name)
            if (!f.exists() || f.length() != ttf.size.toLong()) f.writeBytes(ttf)
            return Typeface.createFromFile(f)
        }
        face("aosr-font-regular.ttf", fonts.regular.data) to face("aosr-font-bold.ttf", fonts.bold.data)
    }

    override fun yasa(akts: List<AosrPdfAkt>, kitob: Boolean, sanasiz: Boolean, bugun: String): AosrPdfNatija {
        val t = AosrBlank.tayyorla(akts.map(::aosrBlankKirish), kitob, sanasiz, bugun, fonts)
        return AosrPdfNatija(render(t.pages), t.faylNomi, t.xesh)
    }

    private fun render(pages: List<PdfPage>): ByteArray {
        val doc = PdfDocument()
        val (regular, bold) = faces
        val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.BLACK }
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.BLACK; style = Paint.Style.STROKE }
        try {
            pages.forEachIndexed { i, p ->
                val page = doc.startPage(PdfDocument.PageInfo.Builder(p.width.roundToInt(), p.height.roundToInt(), i + 1).create())
                val cv = page.canvas
                for (op in p.ops) when (op) {
                    is PdfText -> {
                        val cps = fonts.cleanCodePoints(op.text)
                        val s = String(cps, 0, cps.size)
                        if (s.isNotEmpty()) { text.typeface = if (op.bold) bold else regular; text.textSize = op.size; cv.drawText(s, op.x, op.y, text) }
                    }
                    is PdfLine -> { line.strokeWidth = op.width; cv.drawLine(op.x1, op.y1, op.x2, op.y2, line) }
                    is PdfRect -> { line.strokeWidth = op.width; cv.drawRect(op.x, op.y, op.x + op.w, op.y + op.h, line) }
                }
                doc.finishPage(page)
            }
            val out = ByteArrayOutputStream()
            doc.writeTo(out)
            return out.toByteArray()
        } finally { doc.close() }
    }
}

internal fun aosrBlankKirish(a: AosrPdfAkt) = AosrBlankKirish(
    tur = a.tur, raqam = a.raqam, sana = a.sana, ishNomi = a.ishNomi, obyektNomi = a.obyektNomi, ishTavsifi = a.ishTavsifi, smoNomi = a.smoNomi,
    loyihaTashkiloti = a.loyihaTashkiloti, loyihaHujjati = a.loyihaHujjati, materiallar = a.materiallar, chetlanishlar = a.chetlanishlar,
    boshlanishSana = a.boshlanishSana, tugashSana = a.tugashSana, keyingiIshlar = a.keyingiIshlar, blankVarianti = a.blankVarianti,
    komissiya = a.komissiya.map { AosrBlankAzo(it.rol, it.fio, it.lavozim, it.tashkilot) }, seriyaNom = a.seriyaNom,
)
