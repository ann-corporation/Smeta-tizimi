package uz.anncorp.qurai.desktop

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqKompaniya
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma

/**
 * Parity inventory of the web shell `/q` on Windows (docs/WINDOWS_PARITET.md is written from this): every rail section, object tab, document button,
 * catalogue tool, page key, deal cabinet, Men part, Kompaniya part and «+» item is classified as NATIV (own screen), VEB (the site page inside the
 * window, [IchkiVeb]) or YOQ. Only tools the registry itself marks «keyin» may be YOQ: nothing hidden, nothing dead.
 * The table is printed to `build/windows-paritet.txt` so the document can be regenerated.
 */
class WindowsParitetInventarTest {
    private val win = QobiqPlatforma.WINDOWS
    private val r = QobiqIlova.reestr

    private fun tur(n: QobiqNishon): String = when (n) {
        is QobiqNishon.Veb -> "VEB"
        QobiqNishon.Yoq -> "YOQ"
        else -> "NATIV"
    }

    private fun jadval(): List<Triple<String, String, String>> = buildList {
        r.bolimlar.forEach { b -> add(Triple("Bo'lim (rels)", b.kod, if ("windows" in b.platforma) "NATIV" else "YOQ (faqat veb: ${b.kim})")) }
        listOf("Bugun", "Kutilmoqda", "Barcha obyektlar", "Obyekt sahifasi").forEach { add(Triple("Bosh oynasi", it, "NATIV")) }
        // The chat window, the «Bitimlar» tab and the two «+» dialogs are drawn by the Windows shell itself (WinNativ = what Shell.kt renders).
        add(Triple("Bosh oynasi", "Suhbat (chat)", if (WinNativ.CHAT) "NATIV" else "VEB"))
        QobiqIlova.obyektSahifaTablari(Mod.ids).forEach { t -> add(Triple("Obyekt tabi", t.kod, if (t.sahifa.native || t.kod in WinNativ.OBYEKT_TAB) "NATIV" else t.sahifa.kalit.let { k -> QobiqNav.hal(k, Mod.ids, p = win).let(::tur) })) }
        r.obyektSahifa.hujjatTugmalari.forEach { b -> add(Triple("Hujjat tugmasi", b.kod, tur(QobiqNav.hal(b.sahifa, Mod.ids, p = win)))) }
        AsbobKatalog.asboblar.forEach { a -> add(Triple("Asbob", a.id, tur(QobiqNav.asbobNishoni(a, Mod.ids, win)))) }
        QobiqIlova.barchaKalitlar().sorted().forEach { k -> add(Triple("Sahifa kaliti", k, tur(QobiqNav.hal(k, Mod.ids, p = win)))) }
        QobiqBitim.kabinetlar().forEach { k -> add(Triple("Bitim kabineti", k.kod, if (k.kod in QobiqIlova.BITIM_NATIV_HAMMASI) "NATIV" else "VEB")) }
        QobiqNav.menBolimlari().forEach { b -> add(Triple("Men", b.kod, if (QobiqNav.menAmal(b.kod, win) is QobiqNav.MenAmal.Veb) "VEB" else "NATIV")) }
        r.sozlamaBolimlari(QobiqKompaniya.QATLAM).forEach { b -> add(Triple("Kompaniya", b.kod, if (QobiqKompaniya.yol(b.kod) == QobiqKompaniya.Yol.NATIV) "NATIV" else "VEB")) }
        QobiqNav.qoshish(Mod.ids, p = win).forEach { q -> add(Triple("«+»", q.kod, if (q.kod in WinNativ.QOSHISH) "NATIV" else tur(q.nishon))) }
    }

    /** What the table calls a native object tab is exactly what the shell shows as a tab (same [WinNativ.obyektTablari] list), and nothing more. */
    @Test fun nativ_obyekt_tablari_qobiqda_bor() {
        val qobiqda = WinNativ.obyektTablari(Mod.ids).map { it.kod }
        val jadvalda = jadval().filter { it.first == "Obyekt tabi" && it.third == "NATIV" }.map { it.second }
        assertEquals(jadvalda, qobiqda)
        // Every Windows-drawn tab / «+» item exists in the registry (no invented place).
        assertTrue(WinNativ.OBYEKT_TAB.all { k -> QobiqIlova.obyektSahifaTablari(Mod.ids).any { it.kod == k } })
        assertTrue(WinNativ.QOSHISH.all { k -> QobiqNav.qoshish(Mod.ids, p = win).any { it.kod == k } })
    }

    @Test fun inventar_yoziladi_va_hech_narsa_yoq_emas() {
        val j = jadval()
        val matn = buildString {
            j.groupBy { it.first }.forEach { (guruh, qatorlar) ->
                val son = qatorlar.groupingBy { it.third.substringBefore(' ') }.eachCount()
                appendLine("## $guruh  " + son.entries.joinToString(", ") { "${it.key}=${it.value}" })
                qatorlar.forEach { appendLine("${it.second}\t${it.third}") }
            }
            val jami = j.groupingBy { it.third.substringBefore(' ') }.eachCount()
            appendLine("## JAMI " + jami.entries.joinToString(", ") { "${it.key}=${it.value}" })
        }
        java.io.File("build").mkdirs()
        java.io.File("build/windows-paritet.txt").writeText(matn)
        println(matn)
        val keyin = AsbobKatalog.asboblar.filter { it.keyin }.map { it.id }.toSet()
        val yoq = j.filter { it.third.startsWith("YOQ") && !(it.first == "Asbob" && it.second in keyin) && it.first != "Bo'lim (rels)" }
        assertTrue("Windows'da ochilmaydigan joy: $yoq", yoq.isEmpty())
        // Only Pult (platform owner) is web-only among the rail sections.
        assertEquals(listOf("logistika", "pult"), j.filter { it.first == "Bo'lim (rels)" && it.third.startsWith("YOQ") }.map { it.second })
    }

    /** Every VEB target has a ticket path the server accepts, so the in-app page can sign in (no dead «open» button). */
    @Test fun har_veb_nishonning_bilet_yoli_yaroqli() {
        val nishonlar = AsbobKatalog.asboblar.map { QobiqNav.asbobNishoni(it, Mod.ids, win) } + QobiqIlova.barchaKalitlar().map { QobiqNav.hal(it, Mod.ids, p = win) }
        nishonlar.filterIsInstance<QobiqNishon.Veb>().forEach { assertTrue(it.biletYol, QobiqNav.biletYolYaroqli(it.biletYol)) }
        QobiqNav.menBolimlari().map { QobiqNav.menAmal(it.kod, win) }.filterIsInstance<QobiqNav.MenAmal.Veb>().forEach { assertTrue(it.biletYol, QobiqNav.biletYolYaroqli(it.biletYol)) }
    }
}
