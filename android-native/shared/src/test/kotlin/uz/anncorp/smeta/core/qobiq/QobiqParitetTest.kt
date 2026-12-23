package uz.anncorp.smeta.core.qobiq

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

/**
 * Sayt reestri (`frontend/src/qobiq/qobiq-reestr.json`) va ilova reestri bir xil bo'lishi shart: ilova nusxasi bayt-bayt teng, ilova
 * ayriliq (bo'lim, katalog, rail, tabbar) saytdan chiqadi. Bu test sayt manbasini O'ZI o'qiydi (nusxani emas), shuning uchun nusxa
 * eskirsa yoki ilova mantig'i reestrdan chetga chiqsa qizaradi. Qizilni yashilga aylantirish yo'li: `node frontend/scripts/qobiq-reestr-ilova.mjs`.
 */
class QobiqParitetTest {
    private val json = Json { ignoreUnknownKeys = false }

    private fun veb(): File {
        // Gradle ishchi papkasi: android-native/shared (yoki repo ildizi). Repo ichidagi sayt manbasini topamiz.
        var d: File? = File("").absoluteFile
        while (d != null) {
            val f = File(d, "frontend/src/qobiq/qobiq-reestr.json")
            if (f.isFile) return f
            d = d.parentFile
        }
        error("Sayt reestri topilmadi (frontend/src/qobiq/qobiq-reestr.json): repo to'liq checkout qilinishi shart")
    }

    private val vebMatn: String by lazy { veb().readText(Charsets.UTF_8) }
    private val vebReestr: QobiqReestr by lazy { QobiqIlova.parse(vebMatn) }
    private val ilova: QobiqReestr get() = QobiqIlova.reestr

    @Test fun ilova_nusxasi_saytdagi_bilan_baytma_bayt_teng() {
        val nusxa = QobiqIlova::class.java.getResourceAsStream("/qobiq/qobiq-reestr.json")!!.readBytes()
        assertTrue("ilova nusxasi eskirgan: node frontend/scripts/qobiq-reestr-ilova.mjs", nusxa.contentEquals(veb().readBytes()))
    }

    /** Matn tengligidan tashqari: butun JSON daraxti teng, ilova modeli saytdan o'qiganini aynan saqlaydi (bo'lim va katalog kalitlari jim tushib qolmaydi). */
    @Test fun json_daraxti_teng_va_model_bir_xil() {
        val a: JsonObject = json.parseToJsonElement(vebMatn).jsonObject
        val nusxa = QobiqIlova::class.java.getResourceAsStream("/qobiq/qobiq-reestr.json")!!.bufferedReader(Charsets.UTF_8).use { it.readText() }
        assertEquals(a, json.parseToJsonElement(nusxa).jsonObject)
        assertEquals(vebReestr.bolimlar, ilova.bolimlar)
        assertEquals(vebReestr.asbobKatalog, ilova.asbobKatalog)
        assertTrue(ilova.asbobKatalog.asboblar.isNotEmpty() && ilova.bolimlar.isNotEmpty())
    }

    @Test fun rail_saytdagi_bolimlardan_pultsiz() {
        val sayt = vebReestr.bolimlar.map { it.kod }
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "kompaniya", "pult", "men"), sayt)
        val barcha = QobiqKontekst(rahbar = true, shaxsiy = true, superadmin = true)
        for (p in listOf("windows", "android")) {
            val rail = QobiqBolimKorinish.rail(p, barcha).map { it.kod }
            assertEquals("$p rail = sayt bo'limlari, faqat Pult va Logistika (veb) tashqari", sayt - setOf("pult", "logistika"), rail)
            assertFalse("Pult $p da bo'lmasligi kerak", "pult" in rail)
        }
        assertEquals(sayt, QobiqBolimKorinish.rail("veb", barcha).map { it.kod })
    }

    @Test fun tabbar_reestrdagi_tabbar_belgisidan() {
        val barcha = QobiqKontekst(rahbar = true, shaxsiy = true, superadmin = true)
        for (p in listOf("windows", "android")) {
            assertEquals(listOf("bosh", "suhbat", "asboblar", "ai", "men"), QobiqBolimKorinish.tabbar(p, barcha).map { it.kod })
        }
        assertEquals(vebReestr.bolimlar.filter { it.tabbar }.map { it.kod }.filter { it != "pult" }, QobiqBolimKorinish.tabbar("android", barcha).map { it.kod })
    }

    @Test fun kim_qoidasi_kompaniya_ruxsatli_pult_superadmin() {
        val oddiy = QobiqKontekst()
        assertEquals(listOf("bosh", "suhbat", "asboblar", "ai", "men"), QobiqBolimKorinish.rail("android", oddiy).map { it.kod })
        assertTrue("kompaniya" in QobiqBolimKorinish.rail("android", QobiqKontekst(rahbar = true)).map { it.kod })
        assertTrue("kompaniya" in QobiqBolimKorinish.rail("windows", QobiqKontekst(shaxsiy = true)).map { it.kod })
        // Superadmin bo'lsa ham Pult ilovada yo'q (reestr platformasi).
        assertFalse("pult" in QobiqBolimKorinish.rail("windows", QobiqKontekst(superadmin = true)).map { it.kod })
    }

    @Test fun bolim_nomlari_va_belgilar_i18n_va_ikonka_nomi() {
        val yoq = vebReestr.bolimlar.map { it.nom }.filter { !SiteI18n.has(it, Lang.Ru) || !SiteI18n.has(it, Lang.En) }
        assertTrue("bo'lim nomi ru/en tarjimasiz: $yoq", yoq.isEmpty())
        assertTrue(vebReestr.bolimlar.all { it.belgi.isNotBlank() })
    }

    @Test fun katalog_saytdagi_bilan_bir_xil() {
        val g = vebReestr.asbobKatalog
        assertEquals(g.guruhlar.map { it.kod }, AsbobKatalog.guruhlar.map { it.id })
        assertEquals(g.asboblar.map { it.kod to it.guruh }, AsbobKatalog.asboblar.map { it.id to it.guruh })
        assertEquals(g.asboblar.map { it.ikon }, AsbobKatalog.asboblar.map { it.ikon })
        assertEquals(g.guruhlar.map { it.ikon to it.rang }, AsbobKatalog.guruhlar.map { it.ikon to it.rang })
        // Reestrdagi har sahifa kaliti Asboblar panjarasida ham, katalogda ham yo'qolmaydi.
        val katalogSahifa = AsbobKatalog.asboblar.flatMap { it.sahifalar }.toSet()
        assertTrue(g.asboblar.flatMap { it.sahifalar }.all { it in katalogSahifa })
    }
}
