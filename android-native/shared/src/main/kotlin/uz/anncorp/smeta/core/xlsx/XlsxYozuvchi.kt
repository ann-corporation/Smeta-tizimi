package uz.anncorp.smeta.core.xlsx

import java.io.ByteArrayOutputStream
import java.math.BigDecimal
import java.util.GregorianCalendar
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/*
 * Yengil .xlsx yozuvchi (sof Kotlin: java.util.zip + OOXML XML; Apache POI YO'Q). Windows va Android uchun bitta amalga oshirish.
 * Saytdagi `hujjat-yozuvchi` (frontend/src/lib/hujjat-yozuvchi/rasmiy.ts) ishlatadigan imkoniyatlar: varaqlar, birlashtirilgan kataklar, shrift / qalin / kursiv / rang,
 * chegara, to'ldirish rangi, raqam formati, ustun kengligi, sahifa sozlamalari (yo'nalish, chekkalar, sarlavha qatorlari takrori, sahifaga sig'dirish), muzlatish, avtofiltr,
 * formula + keshlangan qiymat. Bu qatlam FAQAT fayl formatini biladi; hujjat dizayni va jadval quruvchi `RasmiyVaraq` da.
 * Uslublar KATAK bilan birga beriladi ([XUslub]); `styles.xml` dagi indekslar yozuvchi ichida bir xil uslubni bitta qatorga yig'adi (dedup).
 */

/** Shrift: nom, o'lcham (pt), qalin / kursiv, rang (6 belgili hex yoki null = avtomatik/qora). */
data class XShrift(val nom: String, val olcham: Int, val qalin: Boolean = false, val kursiv: Boolean = false, val rang: String? = null)

/** Katak chegarasi: har tomon uchun OOXML uslubi (`thin`, `hair`, `medium`, `double`, ...) yoki null = chiziq yo'q. */
data class XChegara(val chap: String? = null, val ong: String? = null, val yuqori: String? = null, val past: String? = null) {
    companion object { val YOQ = XChegara() }
}

/** Tekislash: gorizontal (`left` / `center` / `right`), vertikal (`top` / `center` / `bottom`), matn o'ralishi, otstup. null = Excel sukuti. */
data class XTekislash(val gorizontal: String? = null, val vertikal: String? = null, val oralgan: Boolean = false, val otstup: Int = 0) {
    internal val bosh: Boolean get() = gorizontal == null && vertikal == null && !oralgan && otstup == 0
}

/** Katak uslubi. [format] — Excel format kodi (`#,##0.00`, `0.0000##`); null = umumiy. [fon] — 6 belgili hex. */
data class XUslub(
    val shrift: XShrift, val fon: String? = null, val chegara: XChegara = XChegara.YOQ, val tekislash: XTekislash = XTekislash(), val format: String? = null,
)

/** Raqam formati qo'shimcha belgisi (qiymat o'zgarmaydi — faqat ko'rinish). */
enum class XFormat { NORMA, FOIZ }

sealed interface XQiymat {
    data object Bosh : XQiymat
    data class Matn(val s: String) : XQiymat
    data class Son(val n: Double, val format: XFormat? = null) : XQiymat
    /** Formula (`=` siz) va keshlangan natija: [son] yoki [matn]; ikkalasi null = keshsiz (Excel o'zi hisoblaydi). */
    data class Formula(val f: String, val son: Double? = null, val matn: String? = null, val format: XFormat? = null) : XQiymat
}

class XKatak(val col: Int, val qiymat: XQiymat, val uslub: XUslub)
class XQator(val kataklar: List<XKatak>, val balandlik: Double? = null, val daraja: Int = 0)
class XUstun(val kenglik: Double, val yashirin: Boolean = false)
data class XChekka(val chap: Double = 0.4, val ong: Double = 0.4, val yuqori: Double = 0.5, val past: Double = 0.6)

class XVaraq(
    val nom: String,
    val ustunlar: List<XUstun>,
    val qatorlar: List<XQator>,
    /** `A1:C1` ko'rinishida. */
    val birlashmalar: List<String> = emptyList(),
    val yonalish: String = "landscape",
    val chekka: XChekka = XChekka(),
    /** Chapdan nechta ustun muzlatiladi. */
    val muzlatUstun: Int = 0,
    /** Tepadan nechta qator muzlatiladi (0 = muzlatilmaydi). */
    val muzlatQator: Int = 0,
    /** Chop etishda har sahifada takrorlanadigan qatorlar (1-asosli, ikki chegara ham kiradi). */
    val takrorQatorlar: IntRange? = null,
    /** Chop etish eng o'ng ustuni (0-asosli); ko'rinadigan oxirgi ustun. */
    val oxirgiUstun: Int = (ustunlar.size - 1).coerceAtLeast(0),
    /** Avtofiltr diapazoni (`A7:S120`) yoki null. */
    val filtr: String? = null,
    /** Pastki kolontitul chap qismi (sahifa raqami markazda avtomatik). null = kolontitul yo'q. */
    val kolontitul: String? = null,
)

class XKitob(val varaqlar: List<XVaraq>, val bazaShrift: XShrift, val sarlavha: String? = null)

object Xlsx {
    /** Zip yozuvlarining sanasi — har yasalishda bir xil bayt chiqishi uchun (sayt `BARQAROR_VAQT` bilan bir xil g'oya). */
    private val BARQAROR_VAQT: Long = GregorianCalendar(2000, 0, 1, 0, 0, 0).timeInMillis

    /** Ustun indeksi (0-asosli) -> Excel harfi: 0 -> A, 26 -> AA. */
    fun harf(col: Int): String {
        var n = col + 1; var s = ""
        while (n > 0) { val r = (n - 1) % 26; s = ('A'.code + r).toChar() + s; n = (n - 1) / 26 }
        return s
    }

    /** XML matniga qochirish; XML 1.0 da taqiqlangan boshqaruv belgilari tashlab yuboriladi. */
    fun esc(s: String): String {
        val b = StringBuilder(s.length + 8)
        for (ch in s) {
            when {
                ch == '&' -> b.append("&amp;")
                ch == '<' -> b.append("&lt;")
                ch == '>' -> b.append("&gt;")
                ch == '"' -> b.append("&quot;")
                ch.code < 0x20 && ch != '\t' && ch != '\n' && ch != '\r' -> Unit
                ch.code == 0xFFFE || ch.code == 0xFFFF -> Unit
                else -> b.append(ch)
            }
        }
        return b.toString()
    }

    /** Sonni XML matniga (JS `String(n)` ga mos: butun son kasrsiz, -0 -> 0, ilmiy yozuvsiz). */
    fun son(n: Double): String {
        if (n == 0.0) return "0"
        if (n % 1.0 == 0.0 && kotlin.math.abs(n) < 1e15) return n.toLong().toString()
        return BigDecimal.valueOf(n).stripTrailingZeros().toPlainString()
    }

    private fun sheetRef(nom: String) = "'" + nom.replace("'", "''") + "'"

    /** Kitobni .xlsx baytlariga yozadi. Varaq nomlari takrorlansa raqam qo'shiladi (Excel cheklovi 31 belgi). */
    fun yoz(kitob: XKitob): ByteArray {
        require(kitob.varaqlar.isNotEmpty()) { "XLSX_BOSH_KITOB" }
        val nomlar = mutableListOf<String>()
        for (v in kitob.varaqlar) {
            var nom = v.nom.ifBlank { "Лист" }.replace(Regex("[\\\\/?*\\[\\]:]"), "_").take(31)
            var i = 2
            while (nomlar.any { it.equals(nom, ignoreCase = true) }) { nom = v.nom.take(28) + " " + i; i++ }
            nomlar.add(nom)
        }
        val stil = Stillar(kitob.bazaShrift)
        val varaqXml = kitob.varaqlar.map { varaqXml(it, stil) }   // avval varaqlar: uslublar yig'iladi
        val files = linkedMapOf<String, ByteArray>()
        val sheets = nomlar.mapIndexed { i, n -> "<sheet name=\"${esc(n)}\" sheetId=\"${i + 1}\" r:id=\"rId${i + 1}\"/>" }.joinToString("")
        val dn = kitob.varaqlar.flatMapIndexed { i, v ->
            val oxirQator = v.qatorlar.size.coerceAtLeast(1)
            buildList {
                add("<definedName name=\"_xlnm.Print_Area\" localSheetId=\"$i\">${esc("${sheetRef(nomlar[i])}!\$A\$1:\$${harf(v.oxirgiUstun)}\$$oxirQator")}</definedName>")
                v.takrorQatorlar?.let { add("<definedName name=\"_xlnm.Print_Titles\" localSheetId=\"$i\">${esc("${sheetRef(nomlar[i])}!\$${it.first}:\$${it.last}")}</definedName>") }
                v.filtr?.let { f ->
                    val abs = f.replace(Regex("([A-Z]+)(\\d+)")) { m -> "\$${m.groupValues[1]}\$${m.groupValues[2]}" }
                    add("<definedName name=\"_xlnm._FilterDatabase\" localSheetId=\"$i\" hidden=\"1\">${esc("${sheetRef(nomlar[i])}!$abs")}</definedName>")
                }
            }
        }.joinToString("")
        val head = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
        files["[Content_Types].xml"] = (head + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>" +
            kitob.varaqlar.indices.joinToString("") { "<Override PartName=\"/xl/worksheets/sheet${it + 1}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>" } +
            "<Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/><Override PartName=\"/docProps/core.xml\" ContentType=\"application/vnd.openxmlformats-package.core-properties+xml\"/></Types>").toByteArray()
        files["_rels/.rels"] = (head + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/><Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties\" Target=\"docProps/core.xml\"/></Relationships>").toByteArray()
        files["docProps/core.xml"] = (head + "<cp:coreProperties xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:dcterms=\"http://purl.org/dc/terms/\" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\"><dc:title>${esc(kitob.sarlavha ?: nomlar[0])}</dc:title></cp:coreProperties>").toByteArray()
        files["xl/workbook.xml"] = (head + "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><bookViews><workbookView activeTab=\"0\"/></bookViews><sheets>$sheets</sheets>" +
            (if (dn.isNotEmpty()) "<definedNames>$dn</definedNames>" else "") + "<calcPr calcId=\"0\" fullCalcOnLoad=\"1\"/></workbook>").toByteArray()
        files["xl/_rels/workbook.xml.rels"] = (head + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">" +
            kitob.varaqlar.indices.joinToString("") { "<Relationship Id=\"rId${it + 1}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet${it + 1}.xml\"/>" } +
            "<Relationship Id=\"rId${kitob.varaqlar.size + 1}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/></Relationships>").toByteArray()
        files["xl/styles.xml"] = stil.xml().toByteArray()
        varaqXml.forEachIndexed { i, x -> files["xl/worksheets/sheet${i + 1}.xml"] = x.toByteArray() }
        return zip(files)
    }

    private fun zip(files: Map<String, ByteArray>): ByteArray {
        val out = ByteArrayOutputStream()
        ZipOutputStream(out).use { z ->
            z.setLevel(Deflater.DEFAULT_COMPRESSION)
            for ((nom, b) in files) {
                val e = ZipEntry(nom); e.time = BARQAROR_VAQT
                z.putNextEntry(e); z.write(b); z.closeEntry()
            }
        }
        return out.toByteArray()
    }

    private fun katakXml(ref: String, s: Int, q: XQiymat): String = when (q) {
        XQiymat.Bosh -> "<c r=\"$ref\" s=\"$s\"/>"
        is XQiymat.Matn -> if (q.s.isEmpty()) "<c r=\"$ref\" s=\"$s\"/>" else "<c r=\"$ref\" s=\"$s\" t=\"inlineStr\"><is><t xml:space=\"preserve\">${esc(q.s)}</t></is></c>"
        is XQiymat.Son -> if (q.n.isFinite()) "<c r=\"$ref\" s=\"$s\"><v>${son(q.n)}</v></c>" else "<c r=\"$ref\" s=\"$s\"/>"
        is XQiymat.Formula -> {
            val f = esc(q.f.removePrefix("="))
            when {
                q.matn != null -> "<c r=\"$ref\" s=\"$s\" t=\"str\"><f>$f</f><v>${esc(q.matn)}</v></c>"
                q.son != null && q.son.isFinite() -> "<c r=\"$ref\" s=\"$s\"><f>$f</f><v>${son(q.son)}</v></c>"
                else -> "<c r=\"$ref\" s=\"$s\"><f>$f</f></c>"
            }
        }
    }

    private fun varaqXml(v: XVaraq, stil: Stillar): String {
        val maxD = v.qatorlar.maxOfOrNull { it.daraja } ?: 0
        val rows = StringBuilder()
        v.qatorlar.forEachIndexed { i, q ->
            val r = i + 1
            val attrs = (q.balandlik?.let { " ht=\"${son(it)}\" customHeight=\"1\"" } ?: "") + (if (q.daraja > 0) " outlineLevel=\"${minOf(7, q.daraja)}\"" else "")
            if (q.kataklar.isEmpty()) { rows.append("<row r=\"$r\"$attrs/>"); return@forEachIndexed }
            rows.append("<row r=\"$r\"$attrs>")
            for (k in q.kataklar.sortedBy { it.col }) rows.append(katakXml("${harf(k.col)}$r", stil.xf(k.uslub), k.qiymat))
            rows.append("</row>")
        }
        val cols = v.ustunlar.mapIndexed { i, u -> "<col min=\"${i + 1}\" max=\"${i + 1}\" width=\"${son(u.kenglik)}\" customWidth=\"1\"${if (u.yashirin) " hidden=\"1\"" else ""}/>" }.joinToString("")
        val oxirQ = maxOf(1, v.qatorlar.size)
        val lastCol = harf((v.ustunlar.size - 1).coerceAtLeast(0))
        val x = v.muzlatUstun; val y = v.muzlatQator
        val bosh = "${harf(x)}${y + 1}"
        val pane = when {
            y == 0 && x == 0 -> ""
            x > 0 && y > 0 -> "<pane xSplit=\"$x\" ySplit=\"$y\" topLeftCell=\"$bosh\" activePane=\"bottomRight\" state=\"frozen\"/><selection pane=\"topRight\"/><selection pane=\"bottomLeft\"/><selection pane=\"bottomRight\" activeCell=\"$bosh\" sqref=\"$bosh\"/>"
            y > 0 -> "<pane ySplit=\"$y\" topLeftCell=\"A${y + 1}\" activePane=\"bottomLeft\" state=\"frozen\"/><selection pane=\"bottomLeft\" activeCell=\"A${y + 1}\" sqref=\"A${y + 1}\"/>"
            else -> "<pane xSplit=\"$x\" topLeftCell=\"${harf(x)}1\" activePane=\"topRight\" state=\"frozen\"/><selection pane=\"topRight\" activeCell=\"${harf(x)}1\" sqref=\"${harf(x)}1\"/>"
        }
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" +
            "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">" +
            "<sheetPr><outlinePr summaryBelow=\"0\"/><pageSetUpPr fitToPage=\"1\"/></sheetPr>" +
            "<dimension ref=\"A1:$lastCol$oxirQ\"/>" +
            "<sheetViews><sheetView showGridLines=\"0\" workbookViewId=\"0\">$pane</sheetView></sheetViews>" +
            "<sheetFormatPr defaultRowHeight=\"13.2\"${if (maxD > 0) " outlineLevelRow=\"${minOf(7, maxD)}\"" else ""}/>" +
            "<cols>$cols</cols><sheetData>$rows</sheetData>" +
            (v.filtr?.let { "<autoFilter ref=\"$it\"/>" } ?: "") +
            (if (v.birlashmalar.isNotEmpty()) "<mergeCells count=\"${v.birlashmalar.size}\">${v.birlashmalar.joinToString("") { "<mergeCell ref=\"$it\"/>" }}</mergeCells>" else "") +
            "<printOptions horizontalCentered=\"1\"/>" +
            "<pageMargins left=\"${son(v.chekka.chap)}\" right=\"${son(v.chekka.ong)}\" top=\"${son(v.chekka.yuqori)}\" bottom=\"${son(v.chekka.past)}\" header=\"0.3\" footer=\"0.3\"/>" +
            "<pageSetup paperSize=\"9\" orientation=\"${v.yonalish}\" fitToWidth=\"1\" fitToHeight=\"0\"/>" +
            (v.kolontitul?.let { "<headerFooter><oddFooter>${esc("&L&7$it&C&8Страница &P из &N")}</oddFooter></headerFooter>" } ?: "") +
            "<ignoredErrors><ignoredError sqref=\"A1:$lastCol$oxirQ\" numberStoredAsText=\"1\"/></ignoredErrors>" +
            "</worksheet>"
    }

    /** `styles.xml` yig'uvchisi: shrift / to'ldirish / chegara / son formati / xf — har biri bir marta, indeks bo'yicha. */
    internal class Stillar(baza: XShrift) {
        private val shriftlar = LinkedHashMap<XShrift, Int>()
        private val fonlar = LinkedHashMap<String, Int>()
        private val chegaralar = LinkedHashMap<XChegara, Int>()
        private val formatlar = LinkedHashMap<String, Int>()
        private val xflar = LinkedHashMap<List<Any?>, Int>()
        private val xfXml = mutableListOf<String>()
        private val bazaUslub = XUslub(baza)

        init {
            shriftlar[baza] = 0
            chegaralar[XChegara.YOQ] = 0
            xf(bazaUslub)                 // 0-indeks: sukut uslub
        }

        private fun shriftId(s: XShrift) = shriftlar.getOrPut(s) { shriftlar.size }
        private fun fonId(hex: String?): Int = if (hex == null) 0 else 2 + fonlar.getOrPut(hex.uppercase()) { fonlar.size }
        private fun chegaraId(c: XChegara) = chegaralar.getOrPut(c) { chegaralar.size }
        private fun formatId(kod: String?): Int {
            if (kod == null) return 0
            BUILTIN[kod]?.let { return it }
            return formatlar.getOrPut(kod) { 164 + formatlar.size }
        }

        /** Uslub -> `cellXfs` indeksi (bir xil uslub bir xil indeks). */
        fun xf(u: XUslub): Int {
            val kalit = listOf(u.shrift, u.fon?.uppercase(), u.chegara, u.tekislash, u.format)
            xflar[kalit]?.let { return it }
            val font = shriftId(u.shrift); val fill = fonId(u.fon); val border = chegaraId(u.chegara); val fmt = formatId(u.format)
            val t = u.tekislash
            val al = if (t.bosh) "" else "<alignment${t.gorizontal?.let { " horizontal=\"$it\"" } ?: ""}${t.vertikal?.let { " vertical=\"$it\"" } ?: ""}${if (t.oralgan) " wrapText=\"1\"" else ""}${if (t.otstup > 0) " indent=\"${t.otstup}\"" else ""}/>"
            val attrs = "numFmtId=\"$fmt\" fontId=\"$font\" fillId=\"$fill\" borderId=\"$border\" xfId=\"0\"" +
                (if (fmt != 0) " applyNumberFormat=\"1\"" else "") + " applyFont=\"1\"" + (if (border != 0) " applyBorder=\"1\"" else "") + (if (fill != 0) " applyFill=\"1\"" else "") + (if (al.isNotEmpty()) " applyAlignment=\"1\"" else "")
            xfXml.add(if (al.isEmpty()) "<xf $attrs/>" else "<xf $attrs>$al</xf>")
            return (xfXml.size - 1).also { xflar[kalit] = it }
        }

        private fun shriftXml(s: XShrift) = "<font>${if (s.qalin) "<b/>" else ""}${if (s.kursiv) "<i/>" else ""}<sz val=\"${s.olcham}\"/>${s.rang?.let { "<color rgb=\"FF${it.uppercase()}\"/>" } ?: ""}<name val=\"${esc(s.nom)}\"/><family val=\"1\"/><charset val=\"204\"/></font>"

        private fun chegaraXml(c: XChegara): String {
            fun yon(tag: String, st: String?) = if (st != null) "<$tag style=\"$st\"><color auto=\"1\"/></$tag>" else "<$tag/>"
            return "<border>${yon("left", c.chap)}${yon("right", c.ong)}${yon("top", c.yuqori)}${yon("bottom", c.past)}<diagonal/></border>"
        }

        fun xml(): String {
            val fonts = shriftlar.keys.joinToString("") { shriftXml(it) }
            val fills = "<fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill>" +
                fonlar.keys.joinToString("") { "<fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF$it\"/><bgColor indexed=\"64\"/></patternFill></fill>" }
            val borders = chegaralar.keys.joinToString("") { chegaraXml(it) }
            val numFmts = if (formatlar.isEmpty()) "" else "<numFmts count=\"${formatlar.size}\">${formatlar.entries.joinToString("") { "<numFmt numFmtId=\"${it.value}\" formatCode=\"${esc(it.key)}\"/>" }}</numFmts>"
            return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" +
                "<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">" + numFmts +
                "<fonts count=\"${shriftlar.size}\">$fonts</fonts>" +
                "<fills count=\"${2 + fonlar.size}\">$fills</fills>" +
                "<borders count=\"${chegaralar.size}\">$borders</borders>" +
                "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs>" +
                "<cellXfs count=\"${xfXml.size}\">${xfXml.joinToString("")}</cellXfs>" +
                "<cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles></styleSheet>"
        }

        private companion object {
            val BUILTIN = mapOf("0" to 1, "0.00" to 2, "#,##0" to 3, "#,##0.00" to 4)
        }
    }
}
