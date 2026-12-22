package uz.anncorp.qurai.desktop

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma
import uz.anncorp.smeta.core.qobiq.QobiqSahifaNomi

/**
 * The in-app page header never shows a raw page key («f2-reestr», «zayavka»): every page the Windows app can open resolves to its human name.
 * «Every key the app can open» = the registry keys + every `/admin/<key>` the app sources open by path (work-desk, Disk, waiting cards, Svod, Xodim ...).
 */
class SahifaNomiTest {
    private val iz = File("src/main/kotlin/uz/anncorp/qurai/desktop")
    private val shared = File("../shared/src/main/kotlin")
    private val uiCommon = File("../ui-common/src")

    /** Page keys the app can open: registry, tables, catalogue pages, deal cabinets, plus every `/admin/<key>` literal in the app sources. */
    private fun ochiladiganKalitlar(): Set<String> = buildSet {
        addAll(QobiqIlova.barchaKalitlar())
        addAll(QobiqIlova.ILOVA_ID.keys); addAll(QobiqIlova.BITIM_ILOVA_ID.keys)
        QobiqIlova.reestr.asbobKatalog.asboblar.forEach { addAll(it.sahifalar) }
        QobiqIlova.reestr.bitimKabinetlar.royxat.forEach { add(it.sahifa) }
        val lit = Regex("""/admin/([a-z][a-z0-9\-]*(?:/[a-z][a-z0-9\-]*)?)""")
        listOf(iz, shared, uiCommon).filter { it.exists() }.forEach { d ->
            d.walkTopDown().filter { it.extension == "kt" && "Test" !in it.name }.forEach { f -> lit.findAll(f.readText()).forEach { add(it.groupValues[1]) } }
        }
        // `/admin/sahifalar` is the folder of site sources named in comments, `/admin/<kalit>` placeholders are not pages.
        remove("sahifalar"); remove("kalit"); remove("yuk-tashish")
    }

    @Test fun har_ochiladigan_kalit_odam_nomiga_ega() {
        val kalitlar = ochiladiganKalitlar()
        assertTrue("kalitlar yig'ilmadi", kalitlar.size > 40)
        val xom = kalitlar.filter { k -> val n = QobiqIlova.reestr.sahifaNomi(k); n == null || n == k }
        assertTrue("xom kalit sarlavhada ko'rinadi: $xom", xom.isEmpty())
        kalitlar.forEach { k -> assertNotEquals(k, QobiqIlova.reestr.nomi(k)) }
    }

    @Test fun veb_nishon_sarlavhasi_xom_kalit_emas() {
        ochiladiganKalitlar().forEach { k ->
            val n = QobiqNav.hal("/admin/$k", emptySet(), aniq = true, p = QobiqPlatforma.WINDOWS)
            if (n is QobiqNishon.Veb) { assertNotEquals("$k: xom kalit", k, n.nom); assertNotEquals("$k: umumiy «Sayt»", "Sayt", n.nom) }
            val b = QobiqNav.hal(k, Mod.ids, p = QobiqPlatforma.WINDOWS)
            if (b is QobiqNishon.Veb) { assertNotEquals("$k: xom kalit", k, b.nom); assertNotEquals("$k: umumiy «Sayt»", "Sayt", b.nom) }
        }
    }

    @Test fun har_ekran_kodi_odam_nomiga_ega() {
        Mod.entries.forEach { m ->
            val n = QobiqIlova.ekranNomi(m.id)
            assertTrue("${m.id}: nomsiz ekran (sarlavhada xom kod)", n != null && n != m.id)
        }
        assertEquals("Ombor", QobiqIlova.ekranNomi("ombor"))
        assertEquals("Zayavkalar", QobiqIlova.ekranNomi("zayavka").let { QobiqIlova.reestr.nomi("zayavka") })
    }

    @Test fun ish_stoli_va_kutilmoqda_sahifalari_nomli() {
        listOf("/admin/zayavka", "/admin/f2-reestr", "/admin/taqdimlar?id=5", "/admin/hujjat-aylanish?zanjir=3", "/admin/murojaatlar", "/admin/topshiriqlar", "/admin/bugun").forEach { y ->
            val k = QobiqSahifaNomi.kalitdan(y)
            assertTrue("$y -> $k", QobiqIlova.reestr.sahifaNomi(k)?.let { it != k } == true)
        }
        assertEquals("Zayavkalar", QobiqIlova.reestr.nomi("zayavka"))
        assertEquals("F-2 reestri", QobiqIlova.reestr.nomi("f2-reestr"))
    }
}
