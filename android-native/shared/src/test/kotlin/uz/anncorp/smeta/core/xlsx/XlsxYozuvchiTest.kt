package uz.anncorp.smeta.core.xlsx

import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream
import javax.xml.parsers.DocumentBuilderFactory
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.w3c.dom.Element

class XlsxYozuvchiTest {
    private fun fayllar(b: ByteArray): Map<String, String> {
        val m = LinkedHashMap<String, String>()
        ZipInputStream(ByteArrayInputStream(b)).use { z ->
            while (true) { val e = z.nextEntry ?: break; m[e.name] = String(z.readBytes(), Charsets.UTF_8) }
        }
        return m
    }

    private fun dom(xml: String) = DocumentBuilderFactory.newInstance().apply { isNamespaceAware = true }.newDocumentBuilder().parse(xml.byteInputStream()).documentElement

    private val baza = XShrift("Arial", 10)
    private val qalin = XUslub(baza.copy(qalin = true), fon = "D9D9D9", chegara = XChegara("thin", "thin", "thin", "thin"), tekislash = XTekislash("center", "center", true))
    private val pul = XUslub(baza, chegara = XChegara("thin", "thin", "thin", "thin"), tekislash = XTekislash("right", "top"), format = "#,##0.00")

    private fun kichik(): ByteArray = Xlsx.yoz(XKitob(listOf(XVaraq(
        nom = "Ведомость", ustunlar = listOf(XUstun(10.0), XUstun(20.0, yashirin = true), XUstun(14.0)),
        qatorlar = listOf(
            XQator(listOf(XKatak(0, XQiymat.Matn("A & <B>"), qalin)), balandlik = 30.0),
            XQator(listOf(XKatak(0, XQiymat.Son(1.0), pul), XKatak(2, XQiymat.Son(1234.5), pul))),
            XQator(listOf(XKatak(2, XQiymat.Formula("SUM(C2:C2)", son = 1234.5), pul))),
        ),
        birlashmalar = listOf("A1:C1"), takrorQatorlar = 1..1, muzlatQator = 1, kolontitul = "x",
    )), baza, "Sarlavha"))

    @Test fun zipTarkibiVaXmlTozaligi() {
        val f = fayllar(kichik())
        for (n in listOf("[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml")) assertTrue(n, n in f)
        for ((n, x) in f) assertNotNull(n, dom(x))
    }

    @Test fun katakQiymatlariVaFormula() {
        val s = fayllar(kichik()).getValue("xl/worksheets/sheet1.xml")
        assertTrue(s.contains("<t xml:space=\"preserve\">A &amp; &lt;B&gt;</t>"))
        assertTrue(s.contains("<v>1234.5</v>"))
        assertTrue(s.contains("<f>SUM(C2:C2)</f><v>1234.5</v>"))
        assertTrue(s.contains("<c r=\"A2\""))
        assertTrue(s.contains("ht=\"30\" customHeight=\"1\""))
    }

    @Test fun birlashmaUstunVaSahifaSozlamasi() {
        val s = fayllar(kichik()).getValue("xl/worksheets/sheet1.xml")
        assertTrue(s.contains("<mergeCell ref=\"A1:C1\"/>"))
        assertTrue(s.contains("hidden=\"1\""))
        assertTrue(s.contains("orientation=\"landscape\""))
        assertTrue(s.contains("ySplit=\"1\""))
        assertTrue(s.contains("fitToHeight=\"0\""))
        val w = fayllar(kichik()).getValue("xl/workbook.xml")
        assertTrue(w.contains("_xlnm.Print_Titles"))
        assertTrue(w.contains("\$1:\$1"))
        assertTrue(w.contains("_xlnm.Print_Area"))
    }

    @Test fun uslubIndekslariStylesdaMavjud() {
        val f = fayllar(kichik())
        val st = dom(f.getValue("xl/styles.xml"))
        val xfs = (st.getElementsByTagName("cellXfs").item(0) as Element).getElementsByTagName("xf")
        val fonts = (st.getElementsByTagName("fonts").item(0) as Element).getElementsByTagName("font").length
        val fills = (st.getElementsByTagName("fills").item(0) as Element).getElementsByTagName("fill").length
        val borders = (st.getElementsByTagName("borders").item(0) as Element).getElementsByTagName("border").length
        for (i in 0 until xfs.length) {
            val x = xfs.item(i) as Element
            assertTrue(x.getAttribute("fontId").toInt() < fonts)
            assertTrue(x.getAttribute("fillId").toInt() < fills)
            assertTrue(x.getAttribute("borderId").toInt() < borders)
        }
        val sh = dom(f.getValue("xl/worksheets/sheet1.xml"))
        val cs = sh.getElementsByTagName("c")
        for (i in 0 until cs.length) assertTrue((cs.item(i) as Element).getAttribute("s").toInt() < xfs.length)
        assertTrue(f.getValue("xl/styles.xml").contains("formatCode=\"#,##0.00\"") || f.getValue("xl/styles.xml").contains("numFmtId=\"4\""))
        assertTrue(f.getValue("xl/styles.xml").contains("FFD9D9D9"))
        assertTrue(f.getValue("xl/styles.xml").contains("<b/>"))
    }

    @Test fun bitaUslubBittaXf() {
        val a = XlsxYozuvchiTestHelper.xfSoni(pul, pul, pul)
        assertEquals(2, a) // sukut + pul
    }

    @Test fun deterministik() {
        assertTrue(kichik().contentEquals(kichik()))
    }

    @Test fun yacheykaVaXesh() {
        val b = kichik()
        assertEquals(1, XlsxHisob.yacheykaSoni(b))
        val h = XlsxHisob.mazmunXeshi(b)
        assertEquals(32, h.length)
        assertEquals(h, XlsxHisob.mazmunXeshi(kichik()))
    }

    private fun tavsif(jami: Double): JsonObject = Json.parseToJsonElement("""
      {"varaqlar":[{"nom":"T","sarlavha":"S","kattaHarf":false,
        "ustunlar":[{"sarlavha":"№","kenglik":5,"tur":"tartib"},{"sarlavha":"Nom","kenglik":20,"tur":"matn"},{"sarlavha":"Sum","kenglik":14,"tur":"pul"}],
        "amallar":[
          {"op":"qator","tur":"oddiy","jamiga":true,"q":[1,"a",100.5]},
          {"op":"qator","tur":"oddiy","jamiga":true,"q":[2,"b",{"f":"C{r}*1","v":50}]},
          {"op":"qator","tur":"jami","q":["","ITOGO",{"jamiSum":2,"v":$jami}]}
        ]}]}""").jsonObject

    @Test fun tavsifdanXlsx() {
        val n = RasmiyTavsif.yoz(tavsif(150.5))
        val f = fayllar(n.bytes)
        val s = f.getValue("xl/worksheets/sheet1.xml")
        assertTrue(s.contains("<f>C8*1</f>") || Regex("<f>C\\d+\\*1</f>").containsMatchIn(s))
        assertTrue(Regex("<f>SUM\\(C\\d+:C\\d+\\)</f><v>150.5</v>").containsMatchIn(s))
        assertEquals(2, n.yacheykalar)
        assertFalse(n.xesh.isEmpty())
        assertTrue(f.getValue("xl/workbook.xml").contains("Print_Titles"))
    }

    @Test fun xeshMazmunGaBogliq() {
        assertFalse(RasmiyTavsif.yoz(tavsif(150.5)).xesh == RasmiyTavsif.yoz(tavsif(151.0)).xesh)
        assertEquals(RasmiyTavsif.yoz(tavsif(150.5)).xesh, RasmiyTavsif.yoz(tavsif(150.5)).xesh)
    }

    @Test fun dizaynTozalash() {
        val d = HujjatDizayn.tozala(Json.parseToJsonElement("""{"preset":"klassik","shrift":{"nom":"Comic","olcham":99},"xonaPul":9}""").jsonObject)
        assertEquals("Times New Roman", d.shriftNom)
        assertEquals(14, d.shriftOlcham)
        assertEquals(4, d.xonaPul)
        assertEquals(HujjatDizayn.SUKUT, HujjatDizayn.tozala(null))
    }

    @Test fun sumRefsOraliq() {
        assertEquals("SUM(C5:C7,C9)", RasmiyTavsif.sumRefs("C", listOf(5, 6, 7, 9)))
        assertEquals("0", RasmiyTavsif.sumRefs("C", emptyList()))
    }
}

private object XlsxYozuvchiTestHelper {
    fun xfSoni(vararg u: XUslub): Int {
        val b = Xlsx.yoz(XKitob(listOf(XVaraq("a", listOf(XUstun(5.0)), listOf(XQator(u.mapIndexed { i, x -> XKatak(0, XQiymat.Son(i.toDouble()), x) }.take(1) ), XQator(u.drop(1).map { XKatak(0, XQiymat.Son(1.0), it) })))), XShrift("Arial", 10)))
        val z = ZipInputStream(ByteArrayInputStream(b))
        var st = ""
        while (true) { val e = z.nextEntry ?: break; if (e.name == "xl/styles.xml") st = String(z.readBytes()) }
        return Regex("<xf numFmtId=\"\\d+\" fontId=\"\\d+\" fillId=\"\\d+\" borderId=\"\\d+\" xfId=\"0\"").findAll(st.substringAfter("<cellXfs")).count()
    }
}
