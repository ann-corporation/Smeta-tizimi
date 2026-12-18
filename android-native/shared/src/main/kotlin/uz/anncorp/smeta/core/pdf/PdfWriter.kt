package uz.anncorp.smeta.core.pdf

import java.io.ByteArrayOutputStream
import java.util.Locale
import java.util.zip.Deflater

/**
 * Minimal PDF 1.4 writer (JVM only): text, lines and rectangles. Each used font is embedded whole as a Type0 / CIDFontType2 (Identity-H, glyph ids as
 * 2-byte codes) with a ToUnicode map, so Cyrillic text is real, selectable, searchable text. Streams are Flate-compressed. The cross-reference table
 * holds exact byte offsets.
 */
object PdfWriter {
    fun write(pages: List<PdfPage>, fonts: PdfFonts, title: String = ""): ByteArray {
        require(pages.isNotEmpty()) { "PDF needs at least one page" }
        val used = arrayOf(LinkedHashSet<Int>(), LinkedHashSet<Int>()) // glyph ids used per font: 0 regular, 1 bold
        val contents = pages.map { content(it, fonts, used) }

        val out = ByteArrayOutputStream()
        val offsets = ArrayList<Int>()
        fun put(s: String) = out.write(s.toByteArray(Charsets.ISO_8859_1))
        fun begin(): Int { offsets.add(out.size()); val n = offsets.size; put("$n 0 obj\n"); return n }
        fun end() = put("endobj\n")
        fun stream(dict: String, body: ByteArray, compress: Boolean, extra: String = "") {
            val b = if (compress) deflate(body) else body
            put("<< $dict${if (compress) " /Filter /FlateDecode" else ""} $extra/Length ${b.size} >>\nstream\n"); out.write(b); put("\nendstream\n")
        }

        // object numbers: 1 catalog, 2 pages, 3 info, 4.. fonts (5 objects each, only fonts that are used), then page + content pairs
        val fontObj = IntArray(2) { 0 }
        var next = 4
        for (f in 0..1) if (used[f].isNotEmpty()) { fontObj[f] = next; next += 5 }
        val pageObj = IntArray(pages.size) { next + it * 2 }

        put("%PDF-1.4\n"); out.write(byteArrayOf(0x25, 0xE2.toByte(), 0xE3.toByte(), 0xCF.toByte(), 0xD3.toByte(), 0x0A))
        begin(); put("<< /Type /Catalog /Pages 2 0 R >>\n"); end()
        begin(); put("<< /Type /Pages /Count ${pages.size} /Kids [${pageObj.joinToString(" ") { "$it 0 R" }}] >>\n"); end()
        begin(); put("<< /Producer (QURAI) /Title ${hexUtf16(title)} >>\n"); end()

        for (f in 0..1) {
            if (used[f].isEmpty()) continue
            val font = fonts.font(f == 1)
            val base = fontObj[f]
            val name = if (f == 1) "NotoSerif-Bold" else "NotoSerif"
            val scale = 1000f / font.unitsPerEm
            val w = used[f].sorted().joinToString(" ") { g -> "$g [${(font.advanceUnits(g) * scale).toInt()}]" }
            begin(); put("<< /Type /Font /Subtype /Type0 /BaseFont /$name /Encoding /Identity-H /DescendantFonts [${base + 1} 0 R] /ToUnicode ${base + 4} 0 R >>\n"); end()
            begin(); put("<< /Type /Font /Subtype /CIDFontType2 /BaseFont /$name /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${base + 2} 0 R /DW 1000 /W [$w] /CIDToGIDMap /Identity >>\n"); end()
            begin()
            put("<< /Type /FontDescriptor /FontName /$name /Flags 32 /FontBBox [${font.bbox.joinToString(" ") { (it * scale).toInt().toString() }}] /ItalicAngle 0 " +
                "/Ascent ${(font.ascent * scale).toInt()} /Descent ${(font.descent * scale).toInt()} /CapHeight ${(font.capHeight * scale).toInt()} /StemV ${if (f == 1) 140 else 80} /FontFile2 ${base + 3} 0 R >>\n")
            end()
            begin(); stream("/Length1 ${font.data.size}", font.data, true); end()
            begin(); stream("", toUnicode(used[f], font.reverse()), true); end()
        }

        for ((i, p) in pages.withIndex()) {
            val fontRes = (0..1).filter { fontObj[it] != 0 }.joinToString(" ") { "/F${it + 1} ${fontObj[it]} 0 R" }
            begin(); put("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(p.width)} ${num(p.height)}] /Resources << /Font << $fontRes >> >> /Contents ${pageObj[i] + 1} 0 R >>\n"); end()
            begin(); stream("", contents[i], true); end()
        }

        val xref = out.size()
        val count = offsets.size + 1
        put("xref\n0 $count\n0000000000 65535 f \n")
        for (o in offsets) put(String.format(Locale.ROOT, "%010d 00000 n \n", o))
        put("trailer\n<< /Size $count /Root 1 0 R /Info 3 0 R >>\nstartxref\n$xref\n%%EOF\n")
        return out.toByteArray()
    }

    private fun num(v: Float): String {
        val s = String.format(Locale.ROOT, "%.2f", v)
        return if (s.contains('.')) s.trimEnd('0').trimEnd('.') else s
    }

    private fun hex4(v: Int) = String.format(Locale.ROOT, "%04X", v)

    private fun hexUtf16(s: String): String = "<FEFF" + s.toByteArray(Charsets.UTF_16BE).joinToString("") { String.format(Locale.ROOT, "%02X", it.toInt() and 0xFF) } + ">"

    private fun deflate(b: ByteArray): ByteArray {
        val d = Deflater(Deflater.BEST_COMPRESSION)
        d.setInput(b); d.finish()
        val o = ByteArrayOutputStream(b.size / 2 + 64)
        val buf = ByteArray(8192)
        while (!d.finished()) o.write(buf, 0, d.deflate(buf))
        d.end()
        return o.toByteArray()
    }

    private fun content(p: PdfPage, fonts: PdfFonts, used: Array<LinkedHashSet<Int>>): ByteArray {
        val sb = StringBuilder()
        for (op in p.ops) when (op) {
            is PdfText -> {
                val cps = fonts.cleanCodePoints(op.text)
                if (cps.isEmpty()) continue
                val idx = if (op.bold) 1 else 0
                val f = fonts.font(op.bold)
                val h = StringBuilder()
                for (c in cps) { val g = f.glyph(c); used[idx].add(g); h.append(hex4(g)) }
                sb.append("BT /F${idx + 1} ${num(op.size)} Tf ${num(op.x)} ${num(p.height - op.y)} Td <$h> Tj ET\n")
            }
            is PdfLine -> sb.append("${num(op.width)} w ${num(op.x1)} ${num(p.height - op.y1)} m ${num(op.x2)} ${num(p.height - op.y2)} l S\n")
            is PdfRect -> sb.append("${num(op.width)} w ${num(op.x)} ${num(p.height - op.y - op.h)} ${num(op.w)} ${num(op.h)} re S\n")
        }
        return sb.toString().toByteArray(Charsets.ISO_8859_1)
    }

    private fun toUnicode(glyphs: Set<Int>, reverse: Map<Int, Int>): ByteArray {
        val pairs = glyphs.sorted().filter { it != 0 && reverse.containsKey(it) }
        val sb = StringBuilder()
        sb.append("/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n")
        sb.append("/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n")
        for (chunk in pairs.chunked(100)) {
            sb.append("${chunk.size} beginbfchar\n")
            for (g in chunk) {
                val cp = reverse.getValue(g)
                val u = String(Character.toChars(cp)).toByteArray(Charsets.UTF_16BE).joinToString("") { String.format(Locale.ROOT, "%02X", it.toInt() and 0xFF) }
                sb.append("<${hex4(g)}> <$u>\n")
            }
            sb.append("endbfchar\n")
        }
        sb.append("endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n")
        return sb.toString().toByteArray(Charsets.ISO_8859_1)
    }
}
