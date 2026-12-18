package uz.anncorp.smeta.core.pdf

/**
 * Minimal TrueType reader: just what a PDF needs (units per em, ascent / descent, bbox, glyph advances and the Unicode -> glyph map).
 * Supports cmap formats 4 and 12 (the formats of Liberation / DejaVu / Noto). No subsetting: the whole file is embedded.
 */
class TtfFont(val data: ByteArray) {
    private fun u8(o: Int) = data[o].toInt() and 0xFF
    private fun u16(o: Int) = (u8(o) shl 8) or u8(o + 1)
    private fun s16(o: Int) = u16(o).toShort().toInt()
    private fun u32(o: Int) = (u16(o).toLong() shl 16) or u16(o + 2).toLong()

    private val tables = HashMap<String, Int>()
    val unitsPerEm: Int
    val ascent: Int
    val descent: Int
    val bbox: IntArray
    val capHeight: Int
    private val numGlyphs: Int
    private val numHMetrics: Int
    private val hmtx: Int
    private val cmap = HashMap<Int, Int>()

    init {
        val n = u16(4)
        for (i in 0 until n) {
            val r = 12 + i * 16
            tables[String(data, r, 4, Charsets.ISO_8859_1)] = u32(r + 8).toInt()
        }
        val head = tables["head"] ?: error("TTF: head table missing")
        unitsPerEm = u16(head + 18)
        bbox = intArrayOf(s16(head + 36), s16(head + 38), s16(head + 40), s16(head + 42))
        val hhea = tables["hhea"] ?: error("TTF: hhea table missing")
        ascent = s16(hhea + 4); descent = s16(hhea + 6); numHMetrics = u16(hhea + 34)
        numGlyphs = u16((tables["maxp"] ?: error("TTF: maxp table missing")) + 4)
        hmtx = tables["hmtx"] ?: error("TTF: hmtx table missing")
        val os2 = tables["OS/2"]
        capHeight = if (os2 != null && u16(os2) >= 2) s16(os2 + 88).takeIf { it > 0 } ?: (ascent * 7 / 10) else ascent * 7 / 10
        readCmap(tables["cmap"] ?: error("TTF: cmap table missing"))
    }

    private fun readCmap(base: Int) {
        val count = u16(base + 2)
        var f4 = -1; var f12 = -1
        for (i in 0 until count) {
            val plat = u16(base + 4 + i * 8); val enc = u16(base + 6 + i * 8); val off = base + u32(base + 8 + i * 8).toInt()
            val fmt = u16(off)
            if (fmt == 12 && ((plat == 3 && enc == 10) || plat == 0)) f12 = off
            if (fmt == 4 && ((plat == 3 && enc == 1) || (plat == 0 && f4 < 0))) f4 = off
        }
        if (f4 >= 0) readFormat4(f4)
        if (f12 >= 0) readFormat12(f12)
        if (cmap.isEmpty()) error("TTF: no usable Unicode cmap")
    }

    private fun readFormat4(o: Int) {
        val segX2 = u16(o + 6); val segs = segX2 / 2
        val endO = o + 14; val startO = endO + segX2 + 2; val deltaO = startO + segX2; val rangeO = deltaO + segX2
        for (s in 0 until segs) {
            val end = u16(endO + s * 2); val start = u16(startO + s * 2); val delta = s16(deltaO + s * 2); val ro = u16(rangeO + s * 2)
            if (start > end || start == 0xFFFF) continue
            for (c in start..end) {
                val g = if (ro == 0) (c + delta) and 0xFFFF else {
                    val a = rangeO + s * 2 + ro + (c - start) * 2
                    if (a + 1 >= data.size) 0 else u16(a).let { v -> if (v == 0) 0 else (v + delta) and 0xFFFF }
                }
                if (g != 0) cmap[c] = g
            }
        }
    }

    private fun readFormat12(o: Int) {
        val groups = u32(o + 12).toInt()
        for (i in 0 until groups) {
            val r = o + 16 + i * 12
            val start = u32(r).toInt(); val end = u32(r + 4).toInt(); val g0 = u32(r + 8).toInt()
            if (end - start > 0x20000) continue
            for (c in start..end) cmap[c] = g0 + (c - start)
        }
    }

    /** Glyph id of a code point, 0 (.notdef) when the font has none. */
    fun glyph(cp: Int): Int = cmap[cp] ?: 0
    fun has(cp: Int): Boolean = cmap.containsKey(cp)
    fun advanceUnits(gid: Int): Int {
        val g = if (gid < 0 || gid >= numGlyphs) 0 else gid
        return u16(hmtx + (if (g < numHMetrics) g else numHMetrics - 1) * 4)
    }
    /** Unicode of a glyph (the first code point that maps to it) for the ToUnicode map. */
    fun reverse(): Map<Int, Int> {
        val r = HashMap<Int, Int>()
        for ((cp, g) in cmap.entries.sortedByDescending { it.key }) r[g] = cp
        return r
    }
}

/**
 * Regular + bold Noto Serif from the module resources (SIL Open Font License, see LICENSE_NOTO.txt). A serif like the official blank's Times New Roman, and it
 * has every Russian and Uzbek-Cyrillic letter (Ў Қ Ғ Ҳ) which the site's Liberation subset lacks.
 */
class PdfFonts(val regular: TtfFont, val bold: TtfFont) : TextMeasurer {
    fun font(bold: Boolean) = if (bold) this.bold else regular

    /** Code points as the PDF writes them: no-break space and tabs become a plain space, other control characters are dropped. */
    fun cleanCodePoints(text: String): IntArray {
        val out = ArrayList<Int>(text.length)
        for (c in text.codePoints().toArray()) {
            when {
                c == 0xA0 || c == 0x09 || c == 0x2007 || c == 0x202F -> out.add(0x20)
                c < 0x20 || c == 0x7F -> Unit
                else -> out.add(c)
            }
        }
        return out.toIntArray()
    }

    override fun width(text: String, size: Float, bold: Boolean): Float {
        val f = font(bold)
        var u = 0L
        for (c in cleanCodePoints(text)) u += f.advanceUnits(f.glyph(c))
        return u.toFloat() * size / f.unitsPerEm
    }

    companion object {
        private const val BASE = "/uz/anncorp/smeta/core/pdf/"
        fun load(): PdfFonts {
            fun read(n: String) = (PdfFonts::class.java.getResourceAsStream(BASE + n) ?: error("PDF font resource missing: $n")).use { it.readBytes() }
            return PdfFonts(TtfFont(read("NotoSerif-Regular.ttf")), TtfFont(read("NotoSerif-Bold.ttf")))
        }
    }
}
