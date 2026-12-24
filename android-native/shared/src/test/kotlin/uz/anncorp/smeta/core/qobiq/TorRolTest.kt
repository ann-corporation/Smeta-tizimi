package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

class TorRolTest {
    private val q = TorRollar.HAYDOVCHI
    private fun w(rol: String, turi: String = "tashkilot", obyektlar: Int = 0, azolar: Int = 5) = Workplace(1, "K", turi, rol, obyektlar, azolar)
    private val shaxsiyBosh = w("boss", "shaxsiy", 0, 1)

    @Test fun faqat_haydovchi_tor_qobiqqa_kiradi() {
        assertEquals(TorHolat.FAQAT, torHolat(q, "user", emptyList(), profilBor = true))
        assertEquals(TorHolat.FAQAT, torHolat(q, "user", listOf(shaxsiyBosh), profilBor = true))
        assertEquals(TorHolat.FAQAT, torHolat(q, "user", listOf(w("haydovchi"), shaxsiyBosh), profilBor = false))
        assertNotNull(torQobiqTanla(q, TorHolat.FAQAT, tanlov = false))
        assertEquals(listOf("yuklar", "reys", "daromad", "men"), q.tablar.map { it.kod })
    }

    @Test fun boshqa_ishi_bor_odam_oddiy_qobiqda_tugma_bilan() {
        assertEquals(TorHolat.ARALASH, torHolat(q, "user", listOf(w("prorab")), profilBor = true))
        assertEquals(TorHolat.ARALASH, torHolat(q, "user", listOf(w("haydovchi"), w("pto")), profilBor = false))
        assertEquals(TorHolat.ARALASH, torHolat(q, "user", listOf(w("boss", "shaxsiy", obyektlar = 2, azolar = 1)), profilBor = true))
        assertEquals(TorHolat.ARALASH, torHolat(q, "superadmin", emptyList(), profilBor = true))
        assertNull(torQobiqTanla(q, TorHolat.ARALASH, tanlov = false))
        assertNotNull(torQobiqTanla(q, TorHolat.ARALASH, tanlov = true))
    }

    @Test fun haydovchi_bolmagan_odamda_hech_narsa_ozgarmaydi() {
        assertEquals(TorHolat.YOQ, torHolat(q, "user", listOf(w("prorab")), profilBor = false))
        assertEquals(TorHolat.YOQ, torHolat(q, "user", emptyList(), profilBor = false))
        assertNull(torQobiqTanla(q, TorHolat.YOQ, tanlov = true))
    }

    @Test fun tor_rejimda_boshqa_bolim_yoq() {
        listOf("object/{id}", "smeta/{id}", "f2/{id}", "kompaniya", "jarvis?obyekt={obyekt}", "nazorat", "hujjat", "logistika", "modul/{code}", "suhbat?id={id}&nom={nom}&yangi={yangi}", "skaner", "notifications", "settings", "kabinet/nazorat")
            .forEach { assertFalse(it, torMarshrutMumkin(q, it)) }
        assertTrue(torMarshrutMumkin(q, "home")); assertTrue(torMarshrutMumkin(q, "haydovchi"))
        assertTrue(torMarshrutMumkin(q, "veb?yol={yol}&nom={nom}", QobiqIlova.biletYol("haydovchi")))
        assertFalse(torMarshrutMumkin(q, "veb?yol={yol}&nom={nom}", QobiqIlova.biletYol("moliya")))
        assertFalse(torMarshrutMumkin(q, "veb?yol={yol}&nom={nom}", null))
    }

    @Test fun tab_nomlari_tarjimada_bor_va_qurilish_sozi_yoq() {
        TorTab.entries.forEach { assertTrue(it.nom, SiteI18n.t(it.nom, Lang.Ru) != it.nom) }
        val taqiq = listOf("smeta", "f-2", "obyekt", "shartnoma", "loyiha")
        (TorTab.entries.map { it.nom } + q.nom).forEach { n -> assertFalse(n, taqiq.any { n.lowercase().contains(it) }) }
    }
}
