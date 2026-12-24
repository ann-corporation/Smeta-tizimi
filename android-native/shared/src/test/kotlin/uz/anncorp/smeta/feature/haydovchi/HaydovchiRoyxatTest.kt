package uz.anncorp.smeta.feature.haydovchi

import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.TorHolat
import uz.anncorp.smeta.core.qobiq.TorRollar
import uz.anncorp.smeta.core.qobiq.torHolat
import uz.anncorp.smeta.core.qobiq.torQobiqTanla

class HaydovchiRoyxatTest {
    private val toliq = MashinaKirim("Ali", "90 123 45 67", "samosval", "1,5", "01 a 123 bc")

    @Test fun saqla_bir_xil_tekshiruv_bilan() {
        assertNull(royxatYetmaydi(toliq))
        val d = tashuvchiSaqlaBody(toliq, "op-1")!!
        assertEquals("saqla", d["amal"]!!.jsonPrimitive.content)
        val m = d["data"]!!.jsonObject
        assertEquals("+998901234567", m["telefon"]!!.jsonPrimitive.content)
        assertEquals("01A123BC", m["davlat_raqami"]!!.jsonPrimitive.content)
        assertEquals("1.5", m["yuk_t"]!!.jsonPrimitive.content)
    }

    @Test fun yetishmagan_maydon_yuborilmaydi() {
        assertEquals("Mashina turini tanlang.", royxatYetmaydi(toliq.copy(turi = null)))
        assertEquals("Sig‘imni tanlang.", royxatYetmaydi(toliq.copy(tonna = "0")))
        assertEquals("Davlat raqamini yozing.", royxatYetmaydi(toliq.copy(raqam = "ABCDE")))
        assertEquals("Telefon raqamingizni yozing.", royxatYetmaydi(toliq.copy(telefon = "12345")))
        assertNull(tashuvchiSaqlaBody(toliq.copy(ism = " "), "op-2"))
    }

    /** A brand-new account (no workplace, or only an empty personal one) goes straight into the driver shell once the vehicle is saved. */
    @Test fun yangi_hisob_mashinadan_keyin_haydovchi_qobigida() {
        val h = torHolat(TorRollar.HAYDOVCHI, "user", emptyList(), profilBor = true)
        assertEquals(TorHolat.FAQAT, h)
        assertEquals(TorRollar.HAYDOVCHI, torQobiqTanla(TorRollar.HAYDOVCHI, h, tanlov = false))
    }
}
