package uz.anncorp.smeta.feature.maydon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.KutilmoqdaKarta
import java.time.LocalDate

class MaydonEslatmaTest {
    private fun k(jadval: String, id: Long, tur: String = "tasdiq", kech: Boolean = false) =
        KutilmoqdaKarta(tur, jadval, id, 5, "S$id", "Kimdir", null, listOf("ochish"), kech, true)

    @Test fun firstRunOnlyRemembers() {
        val r = eslatishReja(listOf(k("t2_hujjat_zanjir", 1)), null, null, { true })
        assertTrue(r.yangi.isEmpty()); assertEquals(setOf("k:t2_hujjat_zanjir:1:tasdiq"), r.korilgan)
    }

    @Test fun onlyNewAndEnabledGroupsAreAnnounced() {
        val kartalar = listOf(k("t2_hujjat_zanjir", 1), k("t2_xat", 2, "javob"), k("t2_tomon_murojaat", 3, "javob"), k("t2_hujjat_zanjir", 4, "imzo"))
        val kuz = kuzatuv("2026-12-07", listOf(Eslatma(9, "remark", "Yoriq", "ochiq", "2026-12-01", 5, null, null, null, null, true, null)), null)
        val r = eslatishReja(kartalar, kuz, setOf("k:t2_hujjat_zanjir:1:tasdiq", "eski"), { it != EslatmaGuruh.XAT })
        assertEquals(listOf("k:t2_tomon_murojaat:3:javob", "k:t2_hujjat_zanjir:4:imzo", "e:murojaat:9:kech"), r.yangi.map { it.kalit })
        assertEquals(listOf(EslatmaGuruh.MUDDAT, EslatmaGuruh.TASDIQ, EslatmaGuruh.MUDDAT), r.yangi.map { it.guruh })
        assertEquals("/admin/hujjat-aylanish?zanjir=4", r.yangi[1].havola)
        assertEquals(ESLATMA_ROUTE, r.yangi[2].havola)
        // The muted letter is not marked seen (it comes when the group is on again); a vanished key is forgotten.
        assertTrue("k:t2_xat:2:javob" !in r.korilgan); assertTrue("eski" !in r.korilgan)
        // A card that became overdue is a new reminder.
        assertEquals(EslatmaGuruh.MUDDAT, kartaGuruhi(k("t2_hujjat_zanjir", 1, kech = true)))
        assertEquals(1, eslatishReja(listOf(k("t2_hujjat_zanjir", 1, kech = true)), null, r.korilgan, { true }).yangi.size)
    }

    @Test fun exifDateIsTheShotDayNeverFuture() {
        val bugun = LocalDate.parse("2026-12-07")
        assertEquals(LocalDate.parse("2026-12-05"), exifSana("2026:12:05 17:44:02", bugun))
        assertNull(exifSana("2026:12:08 08:00:00", bugun))
        assertNull(exifSana("0000:00:00 00:00:00", bugun))
        assertNull(exifSana(null, bugun)); assertNull(exifSana("2026:12", bugun))
        assertTrue(!FOTO_OMBOR_KIRIM_YOZUVCHI)
    }
}
