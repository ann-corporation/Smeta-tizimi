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

    @Test fun har_bolim_nativ_yoki_vebda_ochiladi() {
        val kodlar = QobiqIlova.reestr.sozlamaBolimlari("kompaniya").map { it.kod }
        assertTrue(QobiqKompaniya.NATIV.all { it in kodlar })
        kodlar.forEach { k ->
            if (QobiqKompaniya.yol(k) == QobiqKompaniya.Yol.VEB) assertEquals("/q/kompaniya/$k", QobiqKompaniya.vebYol(k))
        }
        assertEquals(listOf("rollar", "hujjatlar", "audit", "integratsiya", "korzinka"), kodlar.filter { QobiqKompaniya.yol(it) == QobiqKompaniya.Yol.VEB })
        assertTrue(QobiqKompaniya.BILET_YOL.startsWith("/admin/"))
    }
}
