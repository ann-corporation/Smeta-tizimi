package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Bitimga ko'chgan 13 sahifa Windows/Android'da ham yo'qolmaydi: har biri Asboblar'dagi «Bitimlar» guruhida alohida kirish, veb yo'li bilan ochiladi. */
class QobiqBitimTest {
    private val r = QobiqIlova.yukla()

    /** Sayt `sahifa-joyi.json` dagi `tur: bitim` sahifalari (sahifaJoyi.test.ts shu ro'yxatni tekshiradi). */
    private val bitimSahifalari = listOf(
        "laboratoriya", "loyihachi", "murojaatlar", "nazorat", "nazorat/jurnal", "nazorat/tekshiruv", "subpudrat", "subpudratchi",
        "taqdimlar", "tender", "tender-ochiq", "yetkazuvchi", "zakazchik",
    )

    @Test fun har_bitim_sahifasi_nativeda_kirishga_ega() {
        val kabinetlar = QobiqBitim.kabinetlar(r)
        assertEquals(bitimSahifalari, kabinetlar.map { it.sahifa }.sorted())
        assertEquals(kabinetlar.map { it.kod }.distinct(), kabinetlar.map { it.kod })
    }

    @Test fun kirish_asbob_kalitidan_topiladi_va_yol_yaroqli() {
        // Server mobil-bilet.ts BILET_YOL bilan bir xil shakl: faqat /admin/..., so'rov qismi bilan.
        val server = Regex("^/admin(?:/[A-Za-z0-9_.~-]+)*(?:\\?[A-Za-z0-9_=&.%-]*)?$")
        QobiqBitim.kabinetlar(r).forEach { k ->
            assertEquals(k, QobiqBitim.kabinet(QobiqBitim.asbobKaliti(k.kod), r))
            val bilet = QobiqBitim.biletYol(k)
            assertTrue("$bilet bilet yo'li serverda rad etiladi", server.matches(bilet) && bilet.length <= 200 && !bilet.contains(".."))
            assertEquals("/q/bitim?s=${k.kod}", QobiqBitim.vebYol(k))
        }
        assertNull(QobiqBitim.kabinet("f2", r))
        assertNull(QobiqBitim.kabinet("bitim:yoq", r))
    }

    @Test fun asbob_kalitlari_reestr_asboblari_bilan_toqnashmaydi() {
        val asbob = r.asbobKatalog.asboblar.map { it.kod }.toSet()
        QobiqBitim.kabinetlar(r).forEach { assertTrue(it.kod, QobiqBitim.asbobKaliti(it.kod) !in asbob) }
        assertNotNull(QobiqBitim.kabinetlar(r).firstOrNull())
    }
}
