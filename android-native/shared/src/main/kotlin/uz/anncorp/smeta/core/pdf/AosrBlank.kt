package uz.anncorp.smeta.core.pdf

import java.util.Locale

/*
 * AOSR blank (ШНК 3.01.01-22, Прил. 6) as a PDF page model. The FIELDS, their ORDER, the fill-in lines and the signature blocks are those of the site's blank:
 * frontend/src/lib/aosr-shablon/katak-xarita.ts (cell map + rules `UMUMIY_QOIDALAR`), aosr-export.ts (`AOSR_SARLAVHA`, `aosrSana`, role captions),
 * sinov-matn.ts (`birinchiBand`). An empty value is NOT invented: it stays a fill-in line. Company logo and the page footer of the xlsx are not drawn.
 */

data class AosrBlankAzo(val rol: String, val fio: String = "", val lavozim: String = "", val tashkilot: String = "")

/** Everything the blank needs, as plain text (ISO dates `yyyy-mm-dd`). */
data class AosrBlankKirish(
    val tur: String = "aosr", val raqam: String = "", val sana: String? = null, val ishNomi: String = "", val obyektNomi: String = "",
    val sarlavhaObyekt: String = "", val ishTavsifi: String = "", val smoNomi: String = "", val loyihaTashkiloti: String = "", val loyihaHujjati: String = "",
    val materiallar: String = "", val chetlanishlar: String = "", val boshlanishSana: String? = null, val tugashSana: String? = null, val keyingiIshlar: String = "",
    val blankVarianti: String = "subpudratchisiz", val komissiya: List<AosrBlankAzo> = emptyList(), val seriyaNom: String? = null,
)

/** The text of every field of the blank, exactly as the site writes it into the template (null = the template's own fill-in line stays). */
data class AosrBlankMaydon(
    val sarlavhaObyekt: String?, val sarlavha: String, val ishNomi: String?, val obyekt: String?, val aktSana: String,
    /** (role, text) of the commission lines in blank order. */
    val komissiya: List<Pair<String, String>>, val tashkilot: String?, val ishTavsifi: String?, val loyiha: String?, val materiallar: String?,
    val chetlanishlar: String, val boshlanish: String, val tugash: String, val keyingi: String?,
    /** (role, name or fill-in line) of the signature blocks in blank order. */
    val imzo: List<Pair<String, String>>, val variant: String,
)

object AosrBlank {
    const val FIO_CHIZIQ = "______________________"
    private val SARLAVHA = mapOf(
        "aosr" to "АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ", "oraliq_qabul" to "АКТ ПРОМЕЖУТОЧНОЙ ПРИЕМКИ ОТВЕТСТВЕННЫХ КОНСТРУКЦИЙ",
        "sinov" to "АКТ ИСПЫТАНИЯ", "ustanovka" to "АКТ УСТАНОВКИ (МОНТАЖА) ОБОРУДОВАНИЯ",
    )
    val ROL_MATNI = mapOf(
        "smo" to "Представитель строительно-монтажной организации:", "subpudratchi" to "Представитель субподрядной строительно-монтажной организации:",
        "bosh_pudratchi" to "Представитель генеральной подрядной организации:", "texnadzor" to "Представитель технического надзора заказчика:",
        "loyihachi" to "Представитель проектной организации (в случаях осуществления авторского надзора проектной организацией в соответствии с требованиями ШНК 1.03.07-2010):",
        "boshqa" to "Представитель:",
    )
    val ROL_IMZO = mapOf(
        "smo" to "Представитель строительно-монтажной организации", "subpudratchi" to "Представитель субподрядной организации",
        "bosh_pudratchi" to "Представитель генеральной подрядной организации", "texnadzor" to "Представитель технического надзора заказчика",
        "loyihachi" to "Представитель проектной организации", "boshqa" to "Представитель",
    )
    private val OYLAR = listOf("января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря")
    private val ISO = Regex("^(\\d{4})-(\\d{2})-(\\d{2})")

    /** `«19» декабря 2025 г.`; no date = the fill-in line (aosr-export.ts `aosrSana`). */
    fun aosrSana(iso: String?): String {
        val m = ISO.find(iso.orEmpty()) ?: return "«___» ______________ 20___ г."
        return "«${m.groupValues[3]}» ${OYLAR.getOrNull(m.groupValues[2].toInt() - 1) ?: "______"} ${m.groupValues[1]} г."
    }
    private fun toza(s: String?) = s.orEmpty().trim()
    private fun bosh(s: String?): String? = toza(s).ifEmpty { null }

    fun tashkilotQavsli(nom: String?): String {
        val s = toza(nom)
        if (s.isEmpty()) return ""
        return if (s.startsWith("«") && s.endsWith("»")) s else "«$s»"
    }

    /** katak-xarita.ts `komissiyaQatori`: "FIO - position «organisation»", the fill-in line when the name is missing. */
    fun komissiyaQatori(a: AosrBlankAzo?): String {
        val f = toza(a?.fio).ifEmpty { FIO_CHIZIQ }
        val p = toza(a?.lavozim); val o = tashkilotQavsli(a?.tashkilot)
        return when {
            p.isNotEmpty() && o.isNotEmpty() -> "$f - $p $o"
            p.isNotEmpty() -> "$f - $p"
            o.isNotEmpty() -> "$f $o"
            else -> f
        }
    }

    private fun rolAzosi(l: List<AosrBlankAzo>, rol: String): AosrBlankAzo? =
        if (rol == "smo") l.firstOrNull { it.rol == "smo" } ?: l.firstOrNull { it.rol == "bosh_pudratchi" } else l.firstOrNull { it.rol == rol }

    /** First band: the work description (the site adds the test parameters only for a test act, which the app does not read). */
    private fun birinchiBand(k: AosrBlankKirish): String? = bosh(k.ishTavsifi)

    fun maydonlar(k0: AosrBlankKirish, sanasiz: Boolean = false): AosrBlankMaydon {
        val k = if (sanasiz) k0.copy(sana = null, boshlanishSana = null, tugashSana = null) else k0
        val sub = k.blankVarianti == "subpudratchili"
        val kom = if (sub) listOf("subpudratchi", "bosh_pudratchi", "texnadzor", "loyihachi") else listOf("smo", "texnadzor", "loyihachi")
        val orgRol = if (sub) "subpudratchi" else "smo"
        val org = toza(rolAzosi(k.komissiya, orgRol)?.tashkilot).ifEmpty { toza(k.smoNomi) }
        val seriya = toza(k.seriyaNom).let { if (it.isNotEmpty()) " ($it)" else "" }
        return AosrBlankMaydon(
            sarlavhaObyekt = bosh(k.sarlavhaObyekt),
            sarlavha = "${SARLAVHA[k.tur] ?: SARLAVHA.getValue("aosr")} № ${toza(k.raqam)}$seriya".trim(),
            ishNomi = bosh(k.ishNomi), obyekt = bosh(k.obyektNomi), aktSana = aosrSana(k.tugashSana.takeIf { ISO.containsMatchIn(it.orEmpty()) } ?: k.sana),
            komissiya = kom.map { it to komissiyaQatori(rolAzosi(k.komissiya, it)) },
            tashkilot = if (org.isNotEmpty()) tashkilotQavsli(org) else null,
            ishTavsifi = birinchiBand(k),
            loyiha = bosh(listOf(toza(k.loyihaTashkiloti), toza(k.loyihaHujjati)).filter { it.isNotEmpty() }.joinToString(", ")),
            materiallar = bosh(k.materiallar), chetlanishlar = toza(k.chetlanishlar).ifEmpty { "Нет" },
            boshlanish = aosrSana(k.boshlanishSana), tugash = aosrSana(k.tugashSana), keyingi = bosh(k.keyingiIshlar),
            imzo = kom.map { it to toza(rolAzosi(k.komissiya, it)?.fio).ifEmpty { FIO_CHIZIQ } }, variant = if (sub) "subpudratchili" else "subpudratchisiz",
        )
    }

    // ------------------------------------------------------------------------------------------------ file names (aosr-export.ts)
    private fun fq(s: String) = s.replace(Regex("[\\\\/:*?\"<>|]+"), " ").replace(Regex("\\s+"), " ").trim().take(60)

    /** `<Object>_АОСР_<number>_<date>.pdf` — the site's `aosrFaylNomi` with the extension of the file we make. */
    fun faylNomi(obyekt: String?, raqam: String?, sana: String?): String =
        "${fq(toza(obyekt).ifEmpty { "Объект" })}_АОСР_${fq(toza(raqam).ifEmpty { "б-н" })}${if (toza(sana).isNotEmpty()) "_${toza(sana)}" else ""}.pdf"

    /** `<Object>_АОСР_печатная_книга_<N>_<date>.pdf` (`aosrKitobFaylNomi`). */
    fun kitobNomi(obyekt: String?, soni: Int, sana: String?): String =
        "${fq(toza(obyekt).ifEmpty { "Объект" })}_АОСР_печатная_книга_${soni}${if (toza(sana).isNotEmpty()) "_${toza(sana)}" else ""}.pdf"

    // ------------------------------------------------------------------------------------------------ layout
    private const val ML = 56.7f
    private const val MR = 42.5f
    private const val TOP = 42.5f
    private const val BOTTOM = A4_H - 42.5f
    private const val W = A4_W - ML - MR
    private const val BODY = 10f
    private const val SMALL = 7.5f

    private class Flow(val m: TextMeasurer) {
        val pages = ArrayList<PdfPage>()
        var ops = ArrayList<PdfOp>()
        var y = TOP
        fun page() { if (ops.isNotEmpty()) pages.add(PdfPage(ops)); ops = ArrayList(); y = TOP }
        /** Starts a new page unless [h] still fits. */
        fun need(h: Float) { if (y + h > BOTTOM && ops.isNotEmpty()) page() }
        fun finish(): List<PdfPage> { if (ops.isNotEmpty() || pages.isEmpty()) pages.add(PdfPage(ops)); return pages }

        fun textAt(x: Float, baseline: Float, s: String, size: Float, bold: Boolean) { if (s.isNotEmpty()) ops.add(PdfText(x, baseline, s, size, bold)) }
        fun lineAt(x1: Float, x2: Float, yy: Float, w: Float = 0.5f) { ops.add(PdfLine(x1, yy, x2, yy, w)) }

        /** One text line in a column [x, x+w) with the given alignment; moves down by its height. */
        fun row(s: String, size: Float, bold: Boolean = false, align: Int = 0, x: Float = ML, w: Float = W, underline: Boolean = false, gap: Float = 0f) {
            val h = size * 1.32f
            need(h + gap)
            y += gap
            val tw = m.width(s, size, bold)
            val tx = when (align) { 1 -> x + (w - tw) / 2f; 2 -> x + w - tw; else -> x }
            textAt(tx, y + size, s, size, bold)
            if (underline) lineAt(x, x + w, y + size + 2.4f)
            y += h
        }

        fun paragraph(s: String, size: Float, bold: Boolean = false, align: Int = 0, x: Float = ML, w: Float = W, underline: Boolean = false, gap: Float = 0f) {
            val lines = wrapText(s, w, size, bold, m)
            if (lines.isEmpty()) { if (underline) row("", size, bold, align, x, w, true, gap); return }
            lines.forEachIndexed { i, l -> row(l, size, bold, align, x, w, underline, if (i == 0) gap else 0f) }
        }

        fun caption(s: String) = row(s, SMALL, align = 1)
    }

    private fun numbered(f: Flow, label: String, value: String?, caption: String?) {
        f.paragraph(label, BODY, gap = 5f)
        f.paragraph(value.orEmpty(), BODY, underline = true)
        if (caption != null) f.caption(caption)
    }

    private fun render(f: Flow, d: AosrBlankMaydon) {
        // Short object text, top right (I2 of the blank).
        d.sarlavhaObyekt?.let { f.paragraph(it, 8.5f, align = 2, x = ML + W * 0.6f, w = W * 0.4f) }
        f.paragraph(d.sarlavha, 11.5f, bold = true, align = 1, gap = 8f)
        f.paragraph(d.ishNomi.orEmpty(), BODY, align = 1, underline = true, gap = 6f)
        f.caption("(наименование работ)")
        f.row("выполненных в:", BODY, gap = 4f)
        f.paragraph(d.obyekt.orEmpty(), BODY, align = 1, underline = true)
        f.caption("(наименование и место расположения объекта)")
        f.row(d.aktSana, BODY, align = 2, gap = 6f)

        for ((rol, qator) in d.komissiya) {
            f.paragraph(AosrBlank.ROL_MATNI[rol] ?: rol, 9.5f, gap = 5f)
            f.paragraph(qator, 9.5f, underline = true)
            f.caption("(фамилия, инициалы, должность)")
        }
        f.paragraph("произвела осмотр работ, выполненных:", BODY, gap = 6f)
        f.paragraph(d.tashkilot.orEmpty(), BODY, align = 1, underline = true)
        f.caption("(наименование строительно-монтажной организации)")
        f.paragraph("и составила настоящий акт о нижеследующем:", BODY, gap = 3f)

        // Item 1: «№ | Наименование работ» table with the work description in the first row.
        f.paragraph("1. К освидетельствованию предъявлены следующие работы:", BODY, gap = 5f)
        table(f, d.ishTavsifi.orEmpty())

        numbered(f, "2. Работы выполнены по проектной документации:", d.loyiha, "(наименование проектной организации, номера чертежей и дата их выдачи)")
        numbered(f, "3. При выполнении работ применены:", d.materiallar, "(наименование материалов, конструкций, изделий, сертификаты, паспорта и иные документы)")
        numbered(f, "4. При выполнении работ отклонения от проектной документации:", d.chetlanishlar, "(при наличии отклонений указывается, кем согласованы, № чертежей и дата согласования)")
        f.paragraph("5. Даты выполнения работ:", BODY, gap = 5f)
        f.row("Начало работ: ${d.boshlanish}", BODY)
        f.row("Окончание работ: ${d.tugash}", BODY)
        numbered(f, "6. Разрешается производство последующих работ по устройству:", d.keyingi, "(наименование работ и конструкций)")

        // Signature blocks stay together on one page: role | signature | name.
        val labelW = 215f; val sigW = 110f; val gapW = 14f; val fioW = W - labelW - sigW - 2 * gapW
        val rows = d.imzo.map { (rol, fio) -> Triple(wrapText(ROL_IMZO[rol] ?: rol, labelW, 9f, false, f.m), fio, rol) }
        val total = rows.sumOf { (it.first.size.coerceAtLeast(1) * 11.9f + 22f).toDouble() }.toFloat() + 14f
        f.need(total)
        f.y += 14f
        for ((lines, fio, _) in rows) {
            val h = lines.size.coerceAtLeast(1) * 11.9f
            val base = f.y + h
            lines.forEachIndexed { i, l -> f.textAt(ML, f.y + 9f + i * 11.9f, l, 9f, false) }
            val sx = ML + labelW + gapW
            f.lineAt(sx, sx + sigW, base)
            val fx = sx + sigW + gapW
            val fl = wrapText(fio, fioW, 9f, false, f.m).firstOrNull().orEmpty()
            f.textAt(fx + (fioW - f.m.width(fl, 9f, false)) / 2f, base - 2f, fl, 9f, false)
            f.lineAt(fx, fx + fioW, base)
            f.textAt(sx + (sigW - f.m.width("(подпись)", SMALL, false)) / 2f, base + 8.5f, "(подпись)", SMALL, false)
            f.textAt(fx + (fioW - f.m.width("(Ф.И.О.)", SMALL, false)) / 2f, base + 8.5f, "(Ф.И.О.)", SMALL, false)
            f.y = base + 22f
        }
    }

    /** Boxed two-column table (№ | text) that may continue on the next page; the number stays in the first row only. */
    private fun table(f: Flow, text: String) {
        val numW = 30f; val pad = 4f; val lineH = BODY * 1.3f
        val lines = wrapText(text, W - numW - 2 * pad, BODY, false, f.m)
        f.need(16f + lineH * 2 + 8f)
        val hy = f.y
        f.ops.add(PdfRect(ML, hy, W, 16f)); f.ops.add(PdfLine(ML + numW, hy, ML + numW, hy + 16f))
        f.textAt(ML + (numW - f.m.width("№", 9f, true)) / 2f, hy + 11.5f, "№", 9f, true)
        f.textAt(ML + numW + (W - numW - f.m.width("Наименование работ", 9f, true)) / 2f, hy + 11.5f, "Наименование работ", 9f, true)
        f.y = hy + 16f
        var i = 0; var first = true
        do {
            var room = ((BOTTOM - f.y - 2 * pad) / lineH).toInt()
            if (room < 1) { f.page(); room = ((BOTTOM - f.y - 2 * pad) / lineH).toInt() }
            val n = minOf(room, (lines.size - i).coerceAtLeast(0))
            val h = (n.coerceAtLeast(1)) * lineH + 2 * pad
            f.ops.add(PdfRect(ML, f.y, W, h)); f.ops.add(PdfLine(ML + numW, f.y, ML + numW, f.y + h))
            if (first) f.textAt(ML + (numW - f.m.width("1", BODY, false)) / 2f, f.y + pad + BODY, "1", BODY, false)
            for (j in 0 until n) f.textAt(ML + numW + pad, f.y + pad + BODY + j * lineH, lines[i + j], BODY, false)
            f.y += h; i += n; first = false
        } while (i < lines.size)
    }

    /** One act = one or more pages. */
    fun sahifalar(k: AosrBlankKirish, m: TextMeasurer, sanasiz: Boolean = false): List<PdfPage> = sahifalar(listOf(k), m, sanasiz)

    /** Print book: the acts in the given order, each beginning on a new page. */
    fun sahifalar(list: List<AosrBlankKirish>, m: TextMeasurer, sanasiz: Boolean = false): List<PdfPage> {
        val f = Flow(m)
        list.forEachIndexed { i, k -> if (i > 0) f.page(); render(f, maydonlar(k, sanasiz)) }
        return f.finish()
    }

    /**
     * Content hash for the token's «same content is free» rule: SHA-256 (first 16 bytes, hex) of the canonical blank text (all drawn text in order).
     * The site hashes its xlsx; the app has no xlsx, so the hash is of the blank's text: the same blank text always gives the same hash.
     */
    fun xesh(pages: List<PdfPage>): String {
        val sb = StringBuilder()
        for (p in pages) { for (op in p.ops) if (op is PdfText) sb.append(op.text).append('\n'); sb.append('\u000C') }
        val d = java.security.MessageDigest.getInstance("SHA-256").digest(sb.toString().toByteArray(Charsets.UTF_8))
        return d.take(16).joinToString("") { String.format(Locale.ROOT, "%02x", it.toInt() and 0xFF) }
    }

    class Tayyor(val pages: List<PdfPage>, val faylNomi: String, val xesh: String, val sarlavha: String)

    /** One call for the hosts: pages + the site's file name + content hash. [kitob] = the print book (file name of `aosrKitobFaylNomi`). */
    fun tayyorla(list: List<AosrBlankKirish>, kitob: Boolean, sanasiz: Boolean, bugun: String, m: TextMeasurer): Tayyor {
        require(list.isNotEmpty()) { "no acts" }
        val pages = sahifalar(list, m, sanasiz)
        val first = list.first()
        val nom = if (kitob) kitobNomi(first.obyektNomi, list.size, if (sanasiz) null else bugun) else faylNomi(first.obyektNomi, first.raqam, if (sanasiz) null else first.sana)
        return Tayyor(pages, nom, xesh(pages), if (kitob) "АОСР · ${toza(first.obyektNomi)}" else sarlavha(first))
    }

    /** Document title for the PDF info dictionary. */
    fun sarlavha(k: AosrBlankKirish): String = "АОСР № ${toza(k.raqam)}".trim()
}
