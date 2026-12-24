package uz.anncorp.qurai.desktop

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqBolimKorinish
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqKontekst

/** Windows qobig'i reestrdan quriladi: ikonkalar, o'z ekranlari va ranglar manbasi. */
class QobiqParitetTest {
    @Test fun reestrdagi_har_ikonka_QIcons_da_bor() {
        val r = QobiqIlova.reestr
        val nomlar = r.bolimlar.map { it.belgi } + r.asbobKatalog.guruhlar.map { it.ikon } + r.asbobKatalog.asboblar.map { it.ikon }
        val yoq = nomlar.filter { it.isBlank() || it !in QIcons.byName }.toSet()
        assertTrue("QIcons.byName da yo'q lucide nomlari (android-native/tools/gen-lucide.cjs ga qo'shing): $yoq", yoq.isEmpty())
    }

    /** Ilova id lari umumiy navigatsiyada (QNav) bor; Windows'da o'z ekrani (Mod) borlari NATIV, qolganlari eskidek veb zaxira yo'li bilan ochiladi. */
    @Test fun nativ_asbob_ilova_idlari_navigatsiyada_bor() {
        val navIds = uz.anncorp.qurai.ui.nav.QNav.sections.flatMap { s -> s.items.map { it.id } }.toSet()
        val ids = AsbobKatalog.NATIV.values.mapNotNull { it.ilovaId }.toSet()
        assertTrue("QNav/Mod da yo'q ilova id lari: ${ids - navIds - Mod.ids}", (ids - navIds - Mod.ids).isEmpty())
        val vebdaQoladi = AsbobKatalog.asboblar.filter { it.ilovaId != null && it.ilovaId !in Mod.ids }.map { it.id }
        assertEquals("Windows'da o'z ekrani yo'q, vebda ochiladigan NATIV asboblar o'zgardi", emptyList<String>(), vebdaQoladi)
        vebdaQoladi.forEach { id -> assertEquals(id, AsbobKatalog.Yol.VEB, AsbobKatalog.yol(AsbobKatalog.asboblar.first { it.id == id }, Mod.ids)) }
    }

    /** Hech bir asbob jim yo'qolmaydi: har biri Windows'da o'z ekrani, veb sahifa yoki AI orqali ochiladi; «Keyin» faqat reestrning o'zi shunday belgilaganlari. */
    @Test fun har_asbob_windowsda_ochiladi_yoki_reestrda_keyin() {
        val keyin = AsbobKatalog.asboblar.filter { AsbobKatalog.yol(it, Mod.ids) == AsbobKatalog.Yol.KEYIN }.map { it.id }
        val reestrKeyin = QobiqIlova.reestr.asbobKatalog.asboblar.filter { it.keyin || it.sahifalar.isEmpty() }.map { it.kod }
        assertEquals("Windows'da jim yo'qolgan asbob bor", reestrKeyin, keyin)
        val yollar = AsbobKatalog.asboblar.groupBy { AsbobKatalog.yol(it, Mod.ids) }
        assertEquals(setOf(AsbobKatalog.Yol.NATIV, AsbobKatalog.Yol.VEB, AsbobKatalog.Yol.AI, AsbobKatalog.Yol.KEYIN), yollar.keys)
        // Veb yo'lidagi har asbobning sayt sahifasi bor (bosilganda openWebSigned ochadi).
        yollar[AsbobKatalog.Yol.VEB].orEmpty().forEach { assertTrue("${it.id}: sayt sahifasi yo'q", it.veb != null) }
    }

    @Test fun yangi_qobiq_standart_faqat_aniq_off_eski_menyu() {
        assertTrue(qobiqBoshlangich(null))
        assertTrue(qobiqBoshlangich("on"))
        assertTrue(qobiqBoshlangich(""))
        assertTrue(!qobiqBoshlangich("off\n"))
    }

    /** Rail reestrdan: Windows'da Pult yo'q, Kompaniya faqat ruxsatliga, qolganlari hammaga. */
    @Test fun rail_reestrdan_pultsiz() {
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "men"), QobiqBolimKorinish.rail("windows", QobiqKontekst()).map { it.kod })
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "kompaniya", "men"),QobiqBolimKorinish.rail("windows", QobiqKontekst(rahbar = true, superadmin = true)).map { it.kod })
    }

    /** Qobiq/Shell fayllarida qo'lda yozilgan rang yo'q: hamma rang `Q.colors` (generatsiya qilingan tokenlar) dan. */
    @Test fun qobiq_fayllarida_qattiq_rang_yoq() {
        val fayllar = listOf(
            "src/main/kotlin/uz/anncorp/qurai/desktop/Shell.kt",
            "src/main/kotlin/uz/anncorp/qurai/desktop/QobiqBosh.kt",
            "../ui-common/src/commonMain/kotlin/uz/anncorp/qurai/ui/nav/QobiqShell.kt",
            "../ui-common/src/commonMain/kotlin/uz/anncorp/qurai/ui/nav/QobiqTop.kt",
            "../app/src/main/java/uz/anncorp/smeta/feature/home/QobiqUst.kt",
            "../app/src/main/java/uz/anncorp/smeta/feature/home/HomeScreen.kt",
            "../app/src/main/java/uz/anncorp/smeta/feature/hub/QobiqAsboblar.kt",
        ).map { File(it) }
        assertTrue("fayl topilmadi: ${fayllar.filterNot { it.isFile }}", fayllar.all { it.isFile })
        val rang = Regex("""Color\(\s*0x|Color\.(Red|Green|Blue|Black|White|Gray|Yellow|Cyan|Magenta)\b|#[0-9A-Fa-f]{6}\b""")
        fayllar.forEach { f ->
            val topildi = f.readLines().withIndex().filter { (_, s) -> !s.trimStart().startsWith("//") && !s.trimStart().startsWith("*") && rang.containsMatchIn(s) }
            assertTrue("${f.name}: qattiq rang (token ishlating): ${topildi.map { it.index + 1 }}", topildi.isEmpty())
        }
    }
}
