package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.Workplace

class QobiqKompaniyaTest {
    private val boss = Workplace(1, "A", "tashkilot", "direktor", 0, 0)
    private val pto = Workplace(1, "A", "tashkilot", "pto", 0, 0)
    private val shaxsiy = Workplace(2, "Men", "shaxsiy", "boss", 0, 0)

    @Test fun reestrdagi_yetti_bolim_tartibi_saytdagidek() {
        assertEquals(listOf("rekvizit", "azolar", "rollar", "hujjatlar", "audit", "integratsiya", "korzinka"), QobiqIlova.reestr.sozlamaBolimlari("kompaniya").map { it.kod })
        assertEquals(QobiqIlova.reestr.sozlamaBolimlari("kompaniya").map { it.kod }, QobiqKompaniya.bolimlar(boss, null).map { it.kod })
    }

    @Test fun rahbar_va_shaxsiy_hammasini_boshqa_rol_faqat_capability_borini_koradi() {
        assertEquals(7, QobiqKompaniya.bolimlar(boss, emptySet()).size)
        assertEquals(7, QobiqKompaniya.bolimlar(shaxsiy, emptySet()).size)
        assertTrue(QobiqKompaniya.bolimlar(pto, emptySet()).isEmpty())
        assertEquals(listOf("rekvizit", "hujjatlar"), QobiqKompaniya.bolimlar(pto, setOf("company.profile.update")).map { it.kod })
        // Noma'lum ruxsat (oflayn) — ko'rinadi, server baribir hal qiladi; ish joyi yo'q — hech narsa.
        assertEquals(7, QobiqKompaniya.bolimlar(pto, null).size)
        assertTrue(QobiqKompaniya.bolimlar(null, null).isEmpty())
    }

    @Test fun reestrdagi_hamma_bolim_nativ_yangi_bolim_vebda_ochiladi() {
        val kodlar = QobiqIlova.reestr.sozlamaBolimlari("kompaniya").map { it.kod }
        assertTrue(QobiqKompaniya.NATIV.all { it in kodlar })
        assertTrue(kodlar.all { QobiqKompaniya.yol(it) == QobiqKompaniya.Yol.NATIV })
        // Reestrga keyin qo'shilgan bo'lim ilova ekrani chiqquncha jim yo'qolmaydi: saytda ochiladi.
        assertEquals(QobiqKompaniya.Yol.VEB, QobiqKompaniya.yol("yangi-bolim"))
        assertEquals("/q/kompaniya/yangi-bolim", QobiqKompaniya.vebYol("yangi-bolim"))
        assertTrue(QobiqKompaniya.BILET_YOL.startsWith("/admin/"))
    }

    @Test fun tahrir_va_butunlay_ochirish_huquqi_saytdagi_qoida() {
        assertTrue(QobiqKompaniya.direktor(boss)); assertTrue(QobiqKompaniya.direktor(shaxsiy))
        assertTrue(!QobiqKompaniya.direktor(pto)); assertTrue(!QobiqKompaniya.direktor(null))
        assertTrue(QobiqKompaniya.admin(Workplace(1, "A", "tashkilot", "Admin", 0, 0)))
        assertTrue(!QobiqKompaniya.admin(boss)); assertTrue(!QobiqKompaniya.admin(null))
    }
}
