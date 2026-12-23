package uz.anncorp.smeta.feature.skaner

import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.skaner.QrAmal
import uz.anncorp.smeta.core.skaner.QrHolatManba
import uz.anncorp.smeta.core.skaner.QrNatija
import uz.anncorp.smeta.core.skaner.QrXulosa
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanNomzod
import java.time.LocalDate

/** The scanner screen's logic with in-memory files and queue (synthetic data). */
class SkanBoshqaruvTest {
    private class Ombor : SkanOmbor {
        val tray = LinkedHashMap<String, SkanQoralama>()
        val yuborildi = mutableListOf<Triple<SkanManzil, Long?, Long?>>()
        var navbatIshlaydi = true
        override suspend fun royxat(companyId: Long) = tray.values.filter { it.companyId == companyId }
        override suspend fun saqla(q: SkanQoralama) { tray[q.id] = q }
        override suspend fun ochir(q: SkanQoralama) { tray.remove(q.id) }
        override suspend fun betOchir(q: SkanQoralama, i: Int): SkanQoralama? {
            val qoldi = q.betlar.filterIndexed { k, _ -> k != i }
            if (qoldi.isEmpty()) { tray.remove(q.id); return null }
            return q.copy(betlar = qoldi).also { tray[it.id] = it }
        }
        override suspend fun hajm(q: SkanQoralama) = q.betlar.size * 1000L
        override suspend fun navbatga(q: SkanQoralama, obyektId: Long?, obyektNom: String, manzil: SkanManzil, manzilId: Long?, suhbat: String?, izoh: String?): Boolean {
            if (!navbatIshlaydi) return false
            yuborildi += Triple(manzil, obyektId, manzilId); tray.remove(q.id); return true
        }
    }

    private class Eslab(var oxirgi: Long = 0) : SkanEslab {
        override fun oxirgiObyekt(companyId: Long) = oxirgi
        override fun obyektSaqla(companyId: Long, obyektId: Long) { oxirgi = obyektId }
    }

    private val ombor = Ombor()
    private val eslab = Eslab(2)
    private var soralgan = mutableListOf<Long?>()
    private fun obyekt(id: Long) = ObyektEntity(id, 7, "Obyekt $id", null, null, null, null, null)
    private fun skan(id: String = "a", betlar: List<String> = listOf("1.jpg", "2.jpg")) = SkanQoralama(id, 7, 1, "Hujjat", betlar)

    private fun TestScope.boshqaruv() = SkanBoshqaruv(
        scope = this, ombor = ombor, eslab = eslab,
        nomzodlarOl = { _, o, _ -> soralgan += o; listOf(SkanNomzod(SkanManzil.AOSR, 5, "№ 1")) },
        qrManba = {
            object : QrHolatManba {
                override suspend fun holat(havola: String) = QrNatija(QrXulosa.HAQIQIY, amal = QrAmal(QrAmal.Tur.SAYTDA, havola))
            }
        },
        baza = "https://example.test/", bugun = { LocalDate.of(2026, 5, 2) },
    )

    private suspend fun TestScope.tayyor(): SkanBoshqaruv {
        ombor.saqla(skan())
        val b = boshqaruv()
        b.kompaniyaAlmashdi(7)
        b.obyektlarKeldi(listOf(obyekt(1), obyekt(2)))
        return b
    }

    @Test fun last_object_is_chosen_and_opening_a_scan_reads_candidates_and_size() = runTest {
        val b = tayyor()
        assertEquals(2L, b.ui.value.obyekt?.id)
        b.och(skan()); advanceUntilIdle()
        assertEquals(listOf<Long?>(2L), soralgan)
        assertEquals(5L, b.ui.value.takliflar.single().nomzod.id)
        assertEquals(2000L, b.ui.value.hajm)
        b.obyektTanla(obyekt(1)); advanceUntilIdle()
        assertEquals(1L, eslab.oxirgi)
        assertEquals(1L, soralgan.last())
    }

    @Test fun send_queues_once_closes_the_sheet_and_a_failure_keeps_it_open() = runTest {
        val b = tayyor()
        b.och(skan()); advanceUntilIdle()
        ombor.navbatIshlaydi = false
        b.yubor(SkanManzil.AOSR, 5); advanceUntilIdle()
        assertNotNull(b.ui.value.ochiq); assertEquals(SkanXabar.XATO, b.ui.value.xabar)
        ombor.navbatIshlaydi = true
        b.yubor(SkanManzil.AOSR, 5)
        b.yubor(SkanManzil.AOSR, 5)   // second tap while the first is being prepared
        advanceUntilIdle()
        assertEquals(listOf(Triple(SkanManzil.AOSR, 2L as Long?, 5L as Long?)), ombor.yuborildi)
        assertNull(b.ui.value.ochiq); assertTrue(b.ui.value.qoralamalar.isEmpty())
    }

    @Test fun pages_are_reordered_and_the_last_removed_page_removes_the_scan() = runTest {
        val b = tayyor()
        b.och(skan()); advanceUntilIdle()
        b.betSur(0, 1); b.betSur(1, 1); advanceUntilIdle()
        assertEquals(listOf("2.jpg", "1.jpg"), b.ui.value.ochiq?.betlar)
        b.betOchir(0); advanceUntilIdle()
        assertEquals(1000L, b.ui.value.hajm)
        b.betOchir(0); advanceUntilIdle()
        assertNull(b.ui.value.ochiq); assertTrue(ombor.tray.isEmpty())
    }

    @Test fun foreign_qr_is_never_asked_and_another_company_starts_clean() = runTest {
        val b = tayyor()
        b.qrOqildi("https://elsewhere.test/t/abcdefgh"); advanceUntilIdle()
        assertTrue(b.ui.value.qr!!.begona); assertNull(b.ui.value.qr!!.natija)
        b.qrOqildi("https://example.test/t/abcdefgh"); advanceUntilIdle()
        assertEquals(QrXulosa.HAQIQIY, b.ui.value.qr?.natija?.xulosa)
        b.kompaniyaAlmashdi(8)
        assertNull(b.ui.value.qr); assertTrue(b.ui.value.qoralamalar.isEmpty())
    }

    @Test fun size_text() {
        assertEquals("1 KB", hajmMatni(1)); assertEquals("820 KB", hajmMatni(820 * 1024L)); assertEquals("1.5 MB", hajmMatni(3 * 512 * 1024L))
    }
}
