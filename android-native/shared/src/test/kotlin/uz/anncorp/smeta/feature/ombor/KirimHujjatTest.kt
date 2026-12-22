package uz.anncorp.smeta.feature.ombor

import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class KirimHujjatTest {
    private val f = KirimHujjatForma("Sement ", "t", "2,5", "100", QqsHolat.SIZ, "2026-05-10", "Demo MChJ", "17", "2026-05-08")

    @Test fun unitAndTotalFromEachOther() {
        assertEquals("400", birlikNarxi("1 000", "2,5"))
        assertEquals("333.333333", birlikNarxi("1000", "3"))
        assertEquals("250", jamiNarx("100", "2,5"))
        assertNull(birlikNarxi("1000", "0"))
        assertNull(jamiNarx("", "2"))
    }

    @Test fun vatIsSentNotCalculated() {
        fun s(q: QqsHolat, k: String) = kirimHujjatBody(1, 2, f.copy(qqs = q), "op")[k]?.jsonPrimitive?.content
        assertEquals("nds_siz", s(QqsHolat.SIZ, "nds_holati"))
        assertEquals("nomalum", s(QqsHolat.NOMALUM, "nds_holati"))
        assertEquals("bilan", s(QqsHolat.BILAN, "narx_rejim"))
        assertNull(s(QqsHolat.BILAN, "nds_holati"))
        assertEquals("100", s(QqsHolat.BILAN, "narx"))
        assertEquals("17", s(QqsHolat.SIZ, "sf"))
        assertEquals("Hujjat sanasi: 2026-05-08", s(QqsHolat.SIZ, "izoh"))
        assertEquals("2.5", s(QqsHolat.SIZ, "miqdor"))
    }

    @Test fun noPriceNoVatFields() {
        val b = kirimHujjatBody(1, 2, f.copy(narxBirlik = "", hujjatRaqami = "", hujjatSanasi = ""), "op")
        listOf("narx", "nds_holati", "narx_rejim", "sf", "izoh").forEach { assertNull(b[it]) }
    }
}
