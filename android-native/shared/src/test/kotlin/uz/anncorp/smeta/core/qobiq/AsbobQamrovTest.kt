package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

/** Which catalogue tools still open the website in each app. The list is written out on purpose: a tool may leave it only when it gets its own screen. */
class AsbobQamrovTest {
    private val androidModullar = AsbobKatalog.NATIV.values.mapNotNull { it.androidModul }.toSet()
    /** Tools Windows opens natively through their page link (`vebNativ` in the desktop module). */
    private val windowsHavola = setOf("laboratoriya", "nazorat", "zakazchik", "yetkazuvchi")
    private val vebda = setOf("smeta-studiya", "darvoza", "yuk-dispetcher")
    private fun tirik() = AsbobKatalog.asboblar.filter { !it.keyin && !it.ai }

    private fun ochiladi(a: AsbobTavsif, modul: Set<String>) = AsbobKatalog.androidNishoni(a, QobiqNav.asbobNishoni(a, modul))

    @Test fun android_faqat_uch_asbobni_saytda_ochadi() {
        assertEquals(vebda, tirik().filter { !AsbobKatalog.androidNativmi(it, androidModullar) }.map { it.id }.toSet())
    }

    @Test fun windows_faqat_uch_asbobni_saytda_ochadi() {
        assertEquals(vebda, tirik().filter { it.ilovaId == null && it.id !in windowsHavola }.map { it.id }.toSet())
    }

    @Test fun android_marshrutlari_asbob_kodidan() {
        val kodlar = AsbobKatalog.asboblar.map { it.id }.toSet()
        AsbobKatalog.ANDROID_YOL.forEach { (kod, yol) ->
            assertTrue(kod, kod in kodlar)
            assertFalse("$kod: sayt manzili emas", yol.startsWith("/"))
            assertNull("$kod: ikki yo'l", AsbobKatalog.NATIV[kod]?.androidModul)
        }
        val sverka = AsbobKatalog.asboblar.first { it.id == "sverka" }
        assertEquals(QobiqNishon.Veb("dala/sverka", sverka.nom), ochiladi(sverka, emptySet()))
        assertEquals(QobiqNishon.Bitim(null), ochiladi(AsbobKatalog.asboblar.first { it.id == "bitimlar" }, emptySet()))
        val f2 = AsbobKatalog.asboblar.first { it.id == "f2" }
        assertEquals(QobiqNishon.Modul("f2"), ochiladi(f2, setOf("f2")))
        // A module closed for the role: the site page, not a native tile.
        assertFalse(AsbobKatalog.androidNativmi(f2, emptySet()))
    }

    @Test fun yangi_ekran_nomlari_uch_tilda() {
        listOf("kochirish", "f2-izoh", "kassa", "chegara").forEach { id ->
            val nom = QobiqIlova.ekranNomi(id)!!
            assertTrue("$id: $nom", SiteI18n.has(nom, Lang.Ru) && SiteI18n.has(nom, Lang.En))
        }
    }
}
