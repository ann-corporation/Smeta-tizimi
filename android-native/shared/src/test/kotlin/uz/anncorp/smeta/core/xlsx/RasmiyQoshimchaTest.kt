package uz.anncorp.smeta.core.xlsx

import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream
import javax.xml.parsers.DocumentBuilderFactory
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.w3c.dom.Element

/** Generator gaps ported from the site: titulSumma, ikkiTomonRekvizit, oldBloklar, maxsusSarlavha (Forma-3) and the `{a}`/`{z}` group placeholders. */
class RasmiyQoshimchaTest {
    private fun sheet(json: String): Pair<Element, List<Pair<String, String>>> {
        val n = RasmiyTavsif.yoz(Json.parseToJsonElement(json).jsonObject)
        val f = LinkedHashMap<String, ByteArray>()
        ZipInputStream(ByteArrayInputStream(n.bytes)).use { z -> while (true) { val e = z.nextEntry ?: break; f[e.name] = z.readBytes() } }
        val root = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(ByteArrayInputStream(f.getValue("xl/worksheets/sheet1.xml"))).documentElement
        val cells = mutableListOf<Pair<String, String>>()
        val cs = root.getElementsByTagName("c")
        for (i in 0 until cs.length) {
            val c = cs.item(i) as Element
            val t = c.getElementsByTagName("t").let { if (it.length > 0) it.item(0).textContent else null }
            val fm = c.getElementsByTagName("f").let { if (it.length > 0) "=" + it.item(0).textContent else null }
            val v = c.getElementsByTagName("v").let { if (it.length > 0) it.item(0).textContent else null }
            val txt = t ?: fm ?: v ?: continue
            cells.add(c.getAttribute("r") to txt)
        }
        return root to cells
    }

    private fun merges(root: Element): List<String> = (0 until root.getElementsByTagName("mergeCell").length).map { (root.getElementsByTagName("mergeCell").item(it) as Element).getAttribute("ref") }

    private val ustunlar = """[{"sarlavha":"№","kenglik":6,"tur":"tartib"},{"sarlavha":"Nom","kenglik":30,"tur":"matn"},{"sarlavha":"Summa","kenglik":14,"tur":"pul"}]"""
    private fun doc(varaqExtra: String, amallar: String = "[]", titul: String = "[]") =
        """{"versiya":1,"mavzu":"kulrang","dizayn":null,"varaqlar":[{"nom":"T","sarlavha":"SARLAVHA","kattaHarf":false,"ostSarlavha":[],"titul":$titul,$varaqExtra"ustunlar":$ustunlar,"amallar":$amallar}]}"""

    @Test fun titulSummaIkkiTomonVaOldBlok() {
        val (root, cells) = sheet(doc(
            """"titulSumma":{"yorliq":"Сумма договора","qiymat":1234.5,"birlik":"сум"},
               "ikkiTomonRekvizit":[["Заказчик","A MChJ","Подрядчик","B MChJ"],["ИНН","123",null,null],[null,null,null,null]],
               "oldBloklar":[[{"c1":0,"c2":1,"matn":"Старый блок","tur":"qalin"},{"c1":2,"matn":7,"tur":"qiymat"}]],""",
            titul = """[["Объект","Navoiy"]]""",
        ))
        val texts = cells.map { it.second }
        for (s in listOf("Сумма договора", "сум", "Заказчик", "A MChJ", "Подрядчик", "B MChJ", "ИНН", "123", "Старый блок")) assertTrue("$s yo'q: $texts", s in texts)
        assertTrue("1234.5" in texts)
        assertTrue("7" in texts)
        assertTrue("old blok c1..c2 birlashadi", merges(root).any { it.startsWith("A") && it.contains(":B") })
        // yorliqlar tartibi: oldBlok rekvizitdan oldin, rekvizit titulSummadan oldin (saytdagi tartib)
        val r = cells.associate { it.second to it.first.filter(Char::isDigit).toInt() }
        assertTrue(r.getValue("Старый блок") < r.getValue("Заказчик")); assertTrue(r.getValue("Заказчик") < r.getValue("Сумма договора"))
        assertTrue("faqat bo'sh rekvizit qatori tashlanadi", cells.none { it.second == "null" })
    }

    @Test fun maxsusSarlavhaForma3() {
        val (root, cells) = sheet(doc(
            """"maxsusSarlavha":{"qatorSoni":2,"kataklar":[{"c1":0,"qator":0,"matn":"№ п/п","qatorlar":2},{"c1":1,"qator":0,"matn":"Наименование","qatorlar":2},{"c1":2,"qator":0,"matn":"Сумма"}],"balandliklar":[20,30]},""",
            """[{"op":"qator","tur":"oddiy","q":[1,"Работа",10.5]}]""",
        ))
        val texts = cells.map { it.second }
        assertTrue("№ п/п" in texts && "Наименование" in texts && "Сумма" in texts)
        assertTrue("Работа" in texts)
        assertTrue("vertikal birlashma", merges(root).any { it == "A${cells.first { c -> c.second == "№ п/п" }.first.filter(Char::isDigit)}:A${cells.first { c -> c.second == "№ п/п" }.first.filter(Char::isDigit).toInt() + 1}" })
        // raqam qatori (1,2,3) sarlavhadan keyin
        val rn = cells.filter { it.second == "1" || it.second == "2" || it.second == "3" }
        assertTrue(rn.size >= 3)
    }

    @Test fun guruhBoshiVaOxiriPlaceholderlari() {
        val (_, cells) = sheet(doc("", """[
            {"op":"qator","tur":"oddiy","q":[1,"A",10],"jamiga":true},
            {"op":"qator","tur":"oddiy","q":[2,"B",20],"jamiga":true},
            {"op":"qator","tur":"jami","q":["","J",{"f":"SUM(C{a}:C{z})","v":30}]}]"""))
        val f = cells.first { it.second.startsWith("=") }
        val (a, z) = Regex("SUM\\(C(\\d+):C(\\d+)\\)").find(f.second)!!.destructured
        assertEquals(1, z.toInt() - a.toInt())            // ikki qator
        assertEquals(a.toInt(), cells.first { it.second == "A" }.first.filter(Char::isDigit).toInt())
        assertEquals(z.toInt(), cells.first { it.second == "B" }.first.filter(Char::isDigit).toInt())
    }

    @Test fun bushGuruhdaPlaceholderXato() {
        try {
            sheet(doc("", """[{"op":"qator","tur":"jami","q":["","J",{"f":"SUM(C{a}:C{z})","v":0}]}]"""))
            fail("{a} bo'sh guruhda xato berishi kerak")
        } catch (e: Exception) {
            assertTrue(e.message.orEmpty(), e.message.orEmpty().contains("jamiga"))
        }
    }
}
