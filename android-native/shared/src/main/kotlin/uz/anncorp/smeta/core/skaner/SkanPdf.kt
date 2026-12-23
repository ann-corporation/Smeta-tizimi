package uz.anncorp.smeta.core.skaner

import java.io.ByteArrayOutputStream
import java.util.Locale

/** One scanned page: an RGB JPEG with its pixel size. */
class SkanBet(val jpeg: ByteArray, val eni: Int, val boyi: Int)

/**
 * Minimal PDF writer: every JPEG is embedded as is (DCTDecode), so the file is about the sum of the pages. Each page is A4 width
 * (595 pt) with the image's own proportion.
 */
fun skanPdf(betlar: List<SkanBet>): ByteArray {
    require(betlar.isNotEmpty())
    val out = ByteArrayOutputStream()
    val joylar = mutableListOf<Int>()
    fun yoz(s: String) = out.write(s.toByteArray(Charsets.US_ASCII))
    fun obyekt(tana: () -> Unit) { joylar += out.size(); yoz("${joylar.size} 0 obj\n"); tana(); yoz("\nendobj\n") }
    yoz("%PDF-1.4\n")
    // 1 = catalog, 2 = page tree, then three objects per page: page, image, content.
    obyekt { yoz("<< /Type /Catalog /Pages 2 0 R >>") }
    obyekt { yoz("<< /Type /Pages /Count ${betlar.size} /Kids [${betlar.indices.joinToString(" ") { "${3 + it * 3} 0 R" }}] >>") }
    betlar.forEachIndexed { i, b ->
        val bet = 3 + i * 3
        val w = 595.0
        val h = 595.0 * b.boyi / b.eni
        val olcham = String.format(Locale.ROOT, "%.2f %.2f", w, h)
        obyekt { yoz("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 $olcham] /Resources << /XObject << /Im ${bet + 1} 0 R >> >> /Contents ${bet + 2} 0 R >>") }
        obyekt {
            yoz("<< /Type /XObject /Subtype /Image /Width ${b.eni} /Height ${b.boyi} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${b.jpeg.size} >>\nstream\n")
            out.write(b.jpeg)
            yoz("\nendstream")
        }
        val chiz = String.format(Locale.ROOT, "q %.2f 0 0 %.2f 0 0 cm /Im Do Q", w, h)
        obyekt { yoz("<< /Length ${chiz.length} >>\nstream\n$chiz\nendstream") }
    }
    val xref = out.size()
    yoz("xref\n0 ${joylar.size + 1}\n0000000000 65535 f \n")
    joylar.forEach { yoz(String.format(Locale.ROOT, "%010d 00000 n \n", it)) }
    yoz("trailer\n<< /Size ${joylar.size + 1} /Root 1 0 R >>\nstartxref\n$xref\n%%EOF\n")
    return out.toByteArray()
}
