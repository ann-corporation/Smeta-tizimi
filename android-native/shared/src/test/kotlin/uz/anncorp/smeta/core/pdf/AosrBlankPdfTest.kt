package uz.anncorp.smeta.core.pdf

import java.io.ByteArrayOutputStream
import java.util.zip.Inflater
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** PDF structure (header, xref offsets, page count, embedded font, Cyrillic text) and the blank's fields / order / fill-in lines (site: katak-xarita.ts). */
class AosrBlankPdfTest {
    private val fonts = PdfFonts.load()

    private val akt = AosrBlankKirish(
        tur = "aosr", raqam = "17", sana = "2026-12-01", ishNomi = "Армирование фундаментной плиты", obyektNomi = "г. Навои, парк «Янги Ўзбекистон»",
        ishTavsifi = "Армирование плиты Пм-1 в осях 1-5/А-Г", smoNomi = "New Times", loyihaTashkiloti = "ООО Проект", loyihaHujjati = "АР-12, 01.11.2026",
        materiallar = "Арматура А500С ø12 (сертификат № 5)", chetlanishlar = "", boshlanishSana = "2026-11-20", tugashSana = "2026-11-28", keyingiIshlar = "Бетонирование плиты",
        komissiya = listOf(
            AosrBlankAzo("smo", "Каримов К.", "прораб", "New Times"), AosrBlankAzo("texnadzor", "Рахимов Р.", "инженер", "Надзор"), AosrBlankAzo("loyihachi"),
        ),
    )

    // ---- helpers: a tiny PDF reader just for the tests
    private fun String.bytes() = toByteArray(Charsets.ISO_8859_1)
    private fun inflate(b: ByteArray): ByteArray {
        val i = Inflater(); i.setInput(b); val o = ByteArrayOutputStream(); val buf = ByteArray(4096)
        while (!i.finished()) { val n = i.inflate(buf); if (n == 0 && (i.needsInput() || i.needsDictionary())) break; o.write(buf, 0, n) }
        return o.toByteArray()
    }
    /** (object number -> raw body text, decompressed stream bytes when the object has a Flate stream) read through the xref table. */
    private fun objects(pdf: ByteArray): Map<Int, Pair<String, ByteArray?>> {
        val s = String(pdf, Charsets.ISO_8859_1)
        val startx = Regex("startxref\\n(\\d+)\\n%%EOF").find(s)!!.groupValues[1].toInt()
        assertTrue(s.startsWith("xref\n", startx))
        val lines = s.substring(startx).lines()
        val total = lines[1].split(" ")[1].toInt()
        val out = HashMap<Int, Pair<String, ByteArray?>>()
        for (n in 1 until total) {
            val off = lines[2 + n].substring(0, 10).toInt()
            assertTrue("offset of object $n", s.startsWith("$n 0 obj\n", off))
            val end = s.indexOf("endobj", off)
            val body = s.substring(off, end)
            val st = body.indexOf("stream\n")
            val data = if (st >= 0 && body.contains("/FlateDecode")) {
                val from = off + st + "stream\n".length
                val len = Regex("/Length (\\d+)").find(body)!!.groupValues[1].toInt()
                inflate(pdf.copyOfRange(from, from + len))
            } else null
            out[n] = body to data
        }
        return out
    }
    /** All text drawn on a page content stream, glyph ids mapped back to Unicode through the same fonts. */
    private fun textOf(content: ByteArray, bold: Boolean = false): String {
        val rev = fonts.font(bold).reverse()
        val sb = StringBuilder()
        for (m in Regex("<([0-9A-F]+)> Tj").findAll(String(content, Charsets.ISO_8859_1))) {
            m.groupValues[1].chunked(4).forEach { sb.appendCodePoint(rev[it.toInt(16)] ?: '?'.code) }
            sb.append('\n')
        }
        return sb.toString()
    }

    @Test fun fonts_cover_cyrillic_and_uzbek_letters() {
        val letters = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя" + "ЎўҚқҒғҲҳ" + "№«»—ø²³°"
        for (b in listOf(false, true)) assertEquals("missing glyphs (bold=$b)", "", letters.filter { !fonts.font(b).has(it.code) })
    }

    @Test fun measurer_is_proportional_and_wrap_respects_width() {
        val w1 = fonts.width("Привет", 10f, false); val w2 = fonts.width("Привет", 20f, false)
        assertTrue(w1 > 20f && w1 < 60f); assertEquals(w1 * 2, w2, 0.01f)
        assertTrue(fonts.width("Привет", 10f, true) >= w1)
        val lines = wrapText("раз два три четыре пять шесть семь восемь девять десять", 80f, 10f, false, fonts)
        assertTrue(lines.size > 2); lines.forEach { assertTrue(fonts.width(it, 10f, false) <= 80f + 0.01f) }
        assertEquals(listOf("а", "", "б"), wrapText("а\n\nб", 200f, 10f, false, fonts))
        assertTrue(wrapText("   ", 100f, 10f, false, fonts).isEmpty())
    }

    @Test fun pdf_structure_header_xref_pages_and_embedded_font() {
        val pages = AosrBlank.sahifalar(akt, fonts)
        val pdf = PdfWriter.write(pages, fonts, AosrBlank.sarlavha(akt))
        java.io.File("build/aosr-sample.pdf").also { it.parentFile.mkdirs() }.writeBytes(pdf) // for a manual look
        val s = String(pdf, Charsets.ISO_8859_1)
        assertTrue(s.startsWith("%PDF-1.4\n")); assertTrue(s.trimEnd().endsWith("%%EOF"))
        val o = objects(pdf)
        assertTrue(o.getValue(1).first.contains("/Type /Catalog"))
        assertTrue(o.getValue(2).first.contains("/Count ${pages.size}"))
        assertEquals(pages.size, o.values.count { it.first.contains("/Type /Page ") })
        assertTrue("embedded TrueType font", o.values.any { it.first.contains("/FontFile2") })
        assertTrue("font stream is the TTF file", o.values.any { (_, d) -> d != null && d.size == fonts.regular.data.size && d.contentEquals(fonts.regular.data) })
        assertTrue(o.values.any { it.first.contains("/ToUnicode") })
        val size = Regex("/Size (\\d+)").find(s)!!.groupValues[1].toInt()
        assertEquals(o.size + 1, size)
    }

    @Test fun pdf_has_cyrillic_text_in_blank_order() {
        val pdf = PdfWriter.write(AosrBlank.sahifalar(akt, fonts), fonts)
        val o = objects(pdf)
        val streams = o.values.mapNotNull { it.second }.filter { String(it, Charsets.ISO_8859_1).contains(" Tj") }
        assertTrue(streams.isNotEmpty())
        val reg = streams.joinToString("\n") { textOf(it, false) }; val bold = streams.joinToString("\n") { textOf(it, true) }
        // bold: title; regular: the rest (the glyph map of the bold font is the same letters but another gid set, so check each against its own font)
        assertTrue(bold.contains("АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ № 17"))
        assertTrue(reg.contains("Армирование фундаментной плиты"))
        assertTrue(reg.contains("Каримов К. - прораб «New Times»"))
        assertTrue(reg.contains("Начало работ: «20» ноября 2026 г."))
        assertTrue(reg.contains("Окончание работ: «28» ноября 2026 г."))
        assertTrue(reg.contains("«28» ноября 2026 г.")) // act date = end date (tugashSana ?: sana)
        assertTrue(reg.contains("(подпись)")); assertTrue(reg.contains("(Ф.И.О.)"))
        // order of the fields of the blank
        val order = listOf("выполненных в:", "Представитель технического надзора заказчика:", "и составила настоящий акт", "2. Работы выполнены", "3. При выполнении работ применены:", "4. При выполнении", "5. Даты", "6. Разрешается")
        var last = -1
        for (x in order) { val i = reg.indexOf(x); assertTrue("missing $x", i >= 0); assertTrue("order of $x", i > last); last = i }
    }

    @Test fun fields_follow_the_site_rules() {
        val d = AosrBlank.maydonlar(akt)
        assertEquals("АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ № 17", d.sarlavha)
        assertEquals("«28» ноября 2026 г.", d.aktSana)
        assertEquals("Нет", d.chetlanishlar)
        assertEquals("ООО Проект, АР-12, 01.11.2026", d.loyiha)
        assertEquals("«New Times»", d.tashkilot)
        assertEquals(listOf("smo", "texnadzor", "loyihachi"), d.komissiya.map { it.first })
        assertEquals("Каримов К. - прораб «New Times»", d.komissiya[0].second)
        assertEquals(AosrBlank.FIO_CHIZIQ, d.komissiya[2].second) // no name = fill-in line
        assertEquals(listOf("Каримов К.", "Рахимов Р.", AosrBlank.FIO_CHIZIQ), d.imzo.map { it.second })
        assertNull(AosrBlank.maydonlar(akt.copy(keyingiIshlar = "  ")).keyingi)
        assertNull(AosrBlank.maydonlar(akt.copy(materiallar = "")).materiallar)
    }

    @Test fun without_dates_the_fill_in_lines_stay_and_sanasiz_clears_them() {
        val e = AosrBlank.maydonlar(akt.copy(sana = null, tugashSana = null, boshlanishSana = null))
        assertEquals("«___» ______________ 20___ г.", e.aktSana); assertEquals(e.aktSana, e.boshlanish); assertEquals(e.aktSana, e.tugash)
        val s = AosrBlank.maydonlar(akt, sanasiz = true)
        assertEquals("«___» ______________ 20___ г.", s.aktSana); assertEquals("«___» ______________ 20___ г.", s.tugash)
        // act date falls back to the act's own date when the end date is missing
        assertEquals("«01» декабря 2026 г.", AosrBlank.maydonlar(akt.copy(tugashSana = null)).aktSana)
    }

    @Test fun variant_with_subcontractor_has_four_roles_and_its_organisation() {
        val k = akt.copy(blankVarianti = "subpudratchili", komissiya = listOf(AosrBlankAzo("subpudratchi", "Сидоров", "", "Суб МЧЖ"), AosrBlankAzo("bosh_pudratchi", "Иванов")))
        val d = AosrBlank.maydonlar(k)
        assertEquals(listOf("subpudratchi", "bosh_pudratchi", "texnadzor", "loyihachi"), d.komissiya.map { it.first })
        assertEquals("«Суб МЧЖ»", d.tashkilot)
        assertEquals("Сидоров «Суб МЧЖ»", d.komissiya[0].second)
        // the no-subcontractor blank takes the general contractor when there is no `smo`
        val g = AosrBlank.maydonlar(akt.copy(komissiya = listOf(AosrBlankAzo("bosh_pudratchi", "Иванов"))))
        assertEquals("Иванов", g.imzo[0].second)
    }

    @Test fun long_text_continues_on_next_pages_and_stays_inside_the_page() {
        val long = (1..140).joinToString("\n") { "Устройство армирования участка $it оси А-Г, ø12 А500С шаг 200х200" }
        val pages = AosrBlank.sahifalar(akt.copy(ishTavsifi = long), fonts)
        assertTrue(pages.size >= 3)
        for (p in pages) for (op in p.ops) when (op) {
            is PdfText -> assertTrue("text inside the page: ${op.y}", op.y > 0 && op.y < p.height && op.x >= 0)
            is PdfRect -> assertTrue(op.y + op.h <= p.height)
            is PdfLine -> assertTrue(op.y1 <= p.height)
        }
        // the signature blocks are on the last page together
        val last = pages.last().ops.filterIsInstance<PdfText>().map { it.text }
        assertEquals(3, last.count { it == "(подпись)" })
    }

    @Test fun print_book_starts_every_act_on_a_new_page_and_names_files_like_the_site() {
        val pages = AosrBlank.sahifalar(listOf(akt, akt.copy(raqam = "18"), akt.copy(raqam = "19")), fonts)
        assertEquals(3, pages.size)
        assertTrue(pages[2].ops.filterIsInstance<PdfText>().any { it.text.endsWith("№ 19") })
        assertFalse(pages[0].ops.filterIsInstance<PdfText>().any { it.text.endsWith("№ 19") })
        assertEquals("г. Навои, парк «Янги Ўзбекистон»_АОСР_17_2026-12-01.pdf", AosrBlank.faylNomi(akt.obyektNomi, "17", "2026-12-01"))
        assertEquals("Объект_АОСР_б-н.pdf", AosrBlank.faylNomi(null, "", null))
        assertEquals("Объект_АОСР_печатная_книга_5.pdf", AosrBlank.kitobNomi("", 5, null))
        assertNotNull(PdfWriter.write(pages, fonts))
    }

    @Test fun tayyorla_gives_site_file_names_and_a_content_hash_that_follows_the_content() {
        val one = AosrBlank.tayyorla(listOf(akt), false, false, "2026-12-18", fonts)
        assertEquals("г. Навои, парк «Янги Ўзбекистон»_АОСР_17_2026-12-01.pdf", one.faylNomi)
        assertEquals(32, one.xesh.length); assertTrue(one.xesh.all { it in "0123456789abcdef" })
        assertEquals(one.xesh, AosrBlank.tayyorla(listOf(akt), false, false, "2030-01-01", fonts).xesh) // the date of the day does not change a single act
        assertTrue(one.xesh != AosrBlank.tayyorla(listOf(akt.copy(ishNomi = "Другая работа")), false, false, "2026-12-18", fonts).xesh)
        assertTrue(one.xesh != AosrBlank.tayyorla(listOf(akt), false, true, "2026-12-18", fonts).xesh) // without dates it is another document
        assertEquals("АОСР № 17", one.sarlavha)
        val book = AosrBlank.tayyorla(listOf(akt, akt.copy(raqam = "18")), true, false, "2026-12-18", fonts)
        assertEquals("г. Навои, парк «Янги Ўзбекистон»_АОСР_печатная_книга_2_2026-12-18.pdf", book.faylNomi); assertEquals(2, book.pages.size)
        assertEquals("г. Навои, парк «Янги Ўзбекистон»_АОСР_печатная_книга_2.pdf", AosrBlank.tayyorla(listOf(akt, akt), true, true, "2026-12-18", fonts).faylNomi)
        val bytes = PdfWriter.write(book.pages, fonts, book.sarlavha)
        assertTrue(String(bytes, Charsets.ISO_8859_1).contains("/Count 2"))
    }

    @Test fun empty_act_still_makes_a_valid_page_with_fill_in_lines() {
        val pages = AosrBlank.sahifalar(AosrBlankKirish(), fonts)
        assertEquals(1, pages.size)
        val t = pages[0].ops.filterIsInstance<PdfText>().map { it.text }
        assertTrue(t.any { it.startsWith("АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ №") })
        assertTrue(t.contains(AosrBlank.FIO_CHIZIQ))
        assertTrue(t.contains("Нет"))
        assertTrue(PdfWriter.write(pages, fonts).size > 1000)
    }
}
