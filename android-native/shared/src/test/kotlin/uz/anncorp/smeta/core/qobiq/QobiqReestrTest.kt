package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class QobiqReestrTest {
    private val r = QobiqIlova.yukla()

    /** v3 (Variant A): 7 bo'lim saytdagi tartibda; Pult faqat veb va superadmin; Kompaniya ruxsatli; belgi — QIcons.kt dagi lucide nomi. */
    @Test fun bolimlar_v3_yetti_bolim() {
        assertEquals(3, r.versiya)
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "kompaniya", "pult", "men"), r.bolimlar.map { it.kod })
        assertEquals(listOf("House", "MessageSquare", "LayoutDashboard", "Truck", "Bot", "Building2", "Crown", "User"), r.bolimlar.map { it.belgi })
        assertEquals("bosh", r.uy.kod)
        val pult = r.bolimlar.single { it.kod == "pult" }
        assertEquals("superadmin", pult.kim)
        assertEquals(listOf("veb"), pult.platforma)
        assertEquals("ruxsatli", r.bolimlar.single { it.kod == "kompaniya" }.kim)
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "kompaniya", "men"), r.bolimlar("windows").map { it.kod })
        assertEquals(listOf("bosh", "suhbat", "asboblar", "logistika", "ai", "kompaniya", "men"), r.bolimlar("android").map { it.kod })
        assertEquals(r.bolimlar.map { it.kod }, r.bolimlar("veb").map { it.kod })
        assertEquals(listOf("logistika", "kompaniya", "pult"), r.bolimlar.filter { !it.tabbar }.map { it.kod })
    }
    @Test fun nusxa_oqiladi_va_uy_bolimi_bor() {
        assertTrue(r.versiya >= 3)
        assertTrue(r.bolimlar.isNotEmpty())
        assertEquals(r.bolimlar.single { it.uy }, r.uy)
        assertTrue(r.asboblar.isNotEmpty())
        assertTrue(r.obyektTablari.isNotEmpty())
    }

    /** F4 paritet: Men va Kompaniya — Windows va Android da; Pult faqat veb (saytda qoladi). */
    @Test fun sozlama_qatlamlari_paritet() {
        assertEquals(listOf("men", "kompaniya"), r.sozlamaQatlamlari("windows").map { it.kod })
        assertEquals(listOf("men", "kompaniya"), r.sozlamaQatlamlari("android").map { it.kod })
        assertEquals(listOf("men", "kompaniya", "pult"), r.sozlamaQatlamlari("veb").map { it.kod })
        assertEquals(12, r.sozlamaBolimlari("men").size)
        assertEquals(7, r.sozlamaBolimlari("kompaniya").size)
        assertEquals(7, r.sozlamaBolimlari("pult").size)
    }
    /** Repo ichida yurganda: nusxa saytdagi manba bilan bayt-bayt bir xil (sayt tomonida ham shu tekshiruv bor). */
    @Test fun nusxa_sayt_manbasi_bilan_bir_xil() {
        val manba = listOf("../../frontend/src/qobiq/qobiq-reestr.json", "../frontend/src/qobiq/qobiq-reestr.json").map(::File).firstOrNull { it.isFile }
            ?: return
        val nusxa = QobiqIlova::class.java.getResourceAsStream("/qobiq/qobiq-reestr.json")!!.use { it.readBytes() }
        assertTrue("qobiq-reestr nusxasi eskirgan: node frontend/scripts/qobiq-reestr-ilova.mjs", manba.readBytes().contentEquals(nusxa))
    }

    /** Saytga yangi asbob/tab qo'shilsa, ilovada qayerga borishi (yoki vebda ochilishi) aniq yozilishi shart. */
    @Test fun har_sahifa_kaliti_ilovada_hal_qilingan() {
        val yoq = QobiqIlova.barchaKalitlar(r) - QobiqIlova.ILOVA_ID.keys
        assertTrue("QobiqIlova.ILOVA_ID da yo'q sahifa kalitlari: $yoq", yoq.isEmpty())
    }

    @Test fun asboblar_saytdagi_tartib_va_nomda() {
        val mavjud = setOf("smeta", "fakt", "f2")
        val g = QobiqIlova.asboblar(mavjud, r)
        assertEquals(r.asboblar.map { it.guruh }, g.map { it.guruh })
        assertEquals(r.asboblar.flatMap { it.sahifalar }, g.flatMap { x -> x.sahifalar.map { it.kalit } })
        g.flatMap { it.sahifalar }.forEach { s ->
            assertEquals(r.asbobNomi(s.kalit), s.nom)
            assertEquals(s.ilovaId != null && s.ilovaId in mavjud, s.native)
        }
    }

    @Test fun ozekrani_yoq_sahifa_tushib_qolmaydi_vebga_ketadi() {
        val g = QobiqIlova.asboblar(emptySet(), r).flatMap { it.sahifalar }
        assertEquals(r.asboblar.sumOf { it.sahifalar.size }, g.size)
        assertTrue(g.none { it.native })
        val studio = QobiqIlova.sahifa("smeta-studio", "Smeta studiyasi", setOf("smeta"))
        assertFalse(studio.native)
        assertEquals(null, studio.ilovaId)
    }

    @Test fun obyekt_tablari_saytdagidek() {
        val t = QobiqIlova.obyektTablari(setOf("smeta", "fakt", "f2", "hujjat", "moliya", "ombor"), r)
        assertEquals(r.obyektTablari.map { it.kod to it.nom }, t.map { it.kod to it.nom })
        assertTrue(t.all { it.sahifa.native })
    }

    @Test fun f2_obyekt_sahifasi_saytdagidek() {
        val t = QobiqIlova.obyektSahifaTablari(setOf("smeta", "fakt", "hujjat", "f2", "moliya", "ombor"), r)
        assertEquals(listOf("holat", "fakt", "hujjatlar", "f2", "pul", "ombor", "bitimlar"), t.map { it.kod })
        assertEquals(listOf("f2-tayyorlash", "moliya", "logistika"), r.obyektSahifa.boshqaTugmalari.map { it.sahifa })
        assertTrue(t.filter { it.kod != "bitimlar" }.all { it.sahifa.native })
        assertFalse("Bitimlar ilovada o'z ekraniga ega emas — vebda", t.single { it.kod == "bitimlar" }.sahifa.native)
        assertEquals(listOf("bitimlar"), r.obyektSahifa.tablar.filter { it.faqatTomon }.map { it.kod })
        assertEquals(listOf("aosr", "hujjat-nazorat", "chizmalar", "f2-reestr", "nakopitelniy", "disk"), r.obyektSahifa.hujjatTugmalari.map { it.kod })
    }

    @Test fun nomalum_maydonlar_buzmaydi() {
        val x = QobiqIlova.parse("""{"versiya":9,"yangiMaydon":1,"bolimlar":[{"kod":"bosh","nom":"Bosh","boshqa":true}]}""")
        assertEquals("bosh", x.uy.kod)
        assertEquals("narxlar", x.asbobNomi("narxlar"))
    }
}
