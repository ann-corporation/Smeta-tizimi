package uz.anncorp.smeta.core.pdf

/*
 * ONE drawing model for every PDF the app builds on a device: a document is a list of pages, a page is a list of drawing primitives in points
 * (A4, origin = top-left, y grows downwards). The layout (what goes where) is plain Kotlin and measures text through [TextMeasurer]; the two
 * backends only paint the primitives: [PdfWriter] (pure JVM, Windows + tests; embeds Liberation Sans so Cyrillic and Uzbek letters are real text)
 * and the Android `android.graphics.pdf.PdfDocument` renderer in the app module.
 */

const val A4_W = 595.28f
const val A4_H = 841.89f

sealed interface PdfOp

/** [y] is the text BASELINE measured from the page top. */
data class PdfText(val x: Float, val y: Float, val text: String, val size: Float, val bold: Boolean = false) : PdfOp
data class PdfLine(val x1: Float, val y1: Float, val x2: Float, val y2: Float, val width: Float = 0.6f) : PdfOp
data class PdfRect(val x: Float, val y: Float, val w: Float, val h: Float, val width: Float = 0.6f) : PdfOp

class PdfPage(val ops: List<PdfOp>, val width: Float = A4_W, val height: Float = A4_H)

fun interface TextMeasurer {
    /** Advance width of [text] in points at [size]. */
    fun width(text: String, size: Float, bold: Boolean): Float
}

/** Greedy word wrap: explicit newlines are kept, a word wider than the line is cut by characters. Empty input gives no lines. */
fun wrapText(text: String, maxWidth: Float, size: Float, bold: Boolean, m: TextMeasurer): List<String> {
    if (text.isBlank()) return emptyList()
    val out = ArrayList<String>()
    for (para in text.replace("\r\n", "\n").replace('\r', '\n').split('\n')) {
        val words = para.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (words.isEmpty()) { out.add(""); continue }
        var cur = ""
        for (w0 in words) {
            var w = w0
            while (m.width(w, size, bold) > maxWidth && w.length > 1) {
                // a single word wider than the line: put as many characters as fit
                if (cur.isNotEmpty()) { out.add(cur); cur = "" }
                var n = w.length - 1
                while (n > 1 && m.width(w.substring(0, n), size, bold) > maxWidth) n--
                out.add(w.substring(0, n)); w = w.substring(n)
            }
            val cand = if (cur.isEmpty()) w else "$cur $w"
            if (cur.isNotEmpty() && m.width(cand, size, bold) > maxWidth) { out.add(cur); cur = w } else cur = cand
        }
        if (cur.isNotEmpty()) out.add(cur)
    }
    return out
}
