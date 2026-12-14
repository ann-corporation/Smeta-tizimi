package uz.anncorp.smeta.core.suhbat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

/** Sof ro'yxat holati: saytdagi holat.ts / bosh.ts bilan bir xil qoidalar (tartib, birlashtirish, o'qilmagan, sarlavha, qidiruv, aralash ro'yxat). */
class SuhbatRoyxatTest {
    private val z = ZoneId.of("Asia/Tashkent")
    private fun ms(y: Int, m: Int, d: Int, h: Int = 12, min: Int = 0) = LocalDateTime.of(y, m, d, h, min).atZone(z).toInstant().toEpochMilli()

    private fun el(id: String, vaqt: Long, seq: Long = 1, oqilgan: Long = 0, oqilmagan: Int = 0, turi: String = if (id.startsWith("g-")) "guruh" else "dm",
                   nom: String? = null, hamroh: Long? = null, muallif: Long? = null, korinish: String? = null) =
        RoyxatElement(id, turi, nom, null, hamroh, seq, vaqt, muallif, korinish, oqilgan, oqilmagan)

    private val g1 = "g-0f8fad5b-d9cb-469f-a165-70867728950e"
    private val g2 = "g-1f8fad5b-d9cb-469f-a165-70867728950e"

    @Test fun tartib_oxirgi_faollik_boyicha_teng_bolsa_id() {
        val r = SuhbatRoyxat.tartibla(listOf(el("dm-1-2", 10), el("dm-1-3", 30), el("dm-1-4", 30), el(g1, 20)))
        assertEquals(listOf("dm-1-3", "dm-1-4", g1, "dm-1-2"), r.map { it.suhbat })
    }

    @Test fun keldi_yaroqsiz_idni_tashlaydi_va_profillarni_qoshadi() {
        val h0 = SuhbatRoyxatHolat(profillar = mapOf("9" to SuhbatProfil(9, "Eski")))
        val h = SuhbatRoyxat.keldi(h0, RoyxatJavob(3, listOf(el("dm-1-2", 1), el("dm-1-2&x", 2), el("dm-1-2", 1)), mapOf("2" to SuhbatProfil(2, "Vali"))))
        assertEquals(listOf("dm-1-2"), h.royxat.map { it.suhbat })
        assertEquals(setOf("9", "2"), h.profillar.keys)
        assertEquals(3L, h.men)
    }

    @Test fun eski_freym_yangisini_bosib_ketmaydi() {
        val h = SuhbatRoyxatHolat(royxat = listOf(el("dm-1-2", 50, seq = 5, oqilgan = 4, oqilmagan = 1), el("dm-1-3", 40)))
        assertSame(h, SuhbatRoyxat.elementQosh(h, el("dm-1-2", 60, seq = 4)))
        assertSame(h, SuhbatRoyxat.elementQosh(h, el("dm-1-2", 60, seq = 5, oqilgan = 3)))
        val yangi = SuhbatRoyxat.elementQosh(h, el("dm-1-3", 70, seq = 2, oqilmagan = 3))
        assertEquals(listOf("dm-1-3", "dm-1-2"), yangi.royxat.map { it.suhbat })
        assertEquals(4, SuhbatRoyxat.jamiOqilmagan(yangi))
        val oqildi = SuhbatRoyxat.elementQosh(yangi, el("dm-1-2", 50, seq = 5, oqilgan = 5, oqilmagan = 0))
        assertEquals(3, SuhbatRoyxat.jamiOqilmagan(oqildi))
        assertSame(oqildi, SuhbatRoyxat.elementQosh(oqildi, el("bad id", 99)))
    }

    @Test fun sarlavha_guruh_nomi_yoki_hamroh_ismi() {
        val h = SuhbatRoyxatHolat(profillar = mapOf("17" to SuhbatProfil(17, "Ali")))
        assertEquals("Obyekt-7", SuhbatRoyxat.nomi(h, el(g1, 1, nom = "Obyekt-7"), "Suhbat"))
        assertEquals("Suhbat", SuhbatRoyxat.nomi(h, el(g1, 1, nom = " "), "Suhbat"))
        assertEquals("Ali", SuhbatRoyxat.nomi(h, el("dm-3-17", 1, hamroh = 17), "Suhbat"))
        assertEquals("Suhbat", SuhbatRoyxat.nomi(h, el("dm-3-18", 1, hamroh = 18), "Suhbat"))
    }

    @Test fun qidiruv_lotin_kirill_farqisiz() {
        val h = SuhbatRoyxatHolat(
            royxat = listOf(el(g1, 2, nom = "Цемент омбори"), el("dm-3-17", 1, hamroh = 17, korinish = "Beton keldi")),
            profillar = mapOf("17" to SuhbatProfil(17, "Ali")),
        )
        assertEquals(listOf(g1), SuhbatRoyxat.filtr(h, "sement", "Suhbat").map { it.suhbat })
        assertEquals(listOf("dm-3-17"), SuhbatRoyxat.filtr(h, "БЕТОН", "Suhbat").map { it.suhbat })
        assertEquals(listOf("dm-3-17"), SuhbatRoyxat.filtr(h, "ali", "Suhbat").map { it.suhbat })
        assertEquals(2, SuhbatRoyxat.filtr(h, "  ", "Suhbat").size)
    }

    @Test fun qatorlar_meniki_va_vaqt_yorligi() {
        val hozir = ms(2026, 12, 14, 18)
        val h = SuhbatRoyxatHolat(
            men = 3,
            royxat = listOf(
                el("dm-3-17", ms(2026, 12, 14, 9, 5), hamroh = 17, muallif = 3, korinish = "Salom", oqilmagan = 0),
                el(g1, ms(2026, 12, 13, 23, 59), nom = "G", muallif = 5, korinish = "Ok", oqilmagan = 2),
                el(g2, ms(2026, 3, 1), nom = "H", muallif = 3, korinish = null),
                el("dm-3-18", ms(2025, 3, 1), hamroh = 18),
            ),
        )
        val q = SuhbatRoyxat.qatorlar(h, "", "Suhbat", hozir, z)
        assertEquals(listOf("dm-3-17", g1, g2, "dm-3-18"), q.map { it.id })
        assertTrue(q[0].meniki)
        assertEquals(VaqtBelgi.Soat("09:05"), q[0].vaqt)
        assertFalse(q[1].meniki)
        assertEquals(VaqtBelgi.Kecha, q[1].vaqt)
        assertTrue(q[1].guruh)
        assertFalse("bo'sh ko'rinishda «Siz:» yo'q", q[2].meniki)
        assertEquals(VaqtBelgi.Sana("01.03"), q[2].vaqt)
        assertEquals(VaqtBelgi.Sana("01.03.25"), q[3].vaqt)
        assertNull(SuhbatRoyxat.vaqtBelgi(0, hozir, z))
    }

    @Test fun aralash_royxat_faollik_boyicha_sinov_yashirin() {
        val chat = SuhbatQator("dm-3-17", "Ali", "Salom", false, 300, null, 1, false)
        val obyektlar = listOf(BoshObyekt(1, "Maktab", 500), BoshObyekt(2, "SINOV obyekt", 900), BoshObyekt(3, "Bog'cha", 0), BoshObyekt(4, "Avtoyo'l", 0), BoshObyekt(5, "Testlash markazi", 100))
        val r = SuhbatRoyxat.aralash(listOf(chat), obyektlar)
        assertEquals(listOf("o:1", "c:dm-3-17", "o:5", "o:4", "o:3"), r.map { it.kalit })
        assertEquals(listOf("o:1"), SuhbatRoyxat.aralash(listOf(chat), obyektlar, "МАКТАБ").filterIsInstance<BoshQator.Obyekt>().map { it.kalit })
        assertTrue(SuhbatRoyxat.sinovNomiMi("Тест-2"))
        assertTrue(SuhbatRoyxat.sinovNomiMi("obyekt (sinov)"))
        assertFalse(SuhbatRoyxat.sinovNomiMi("Testlash markazi"))
    }

    @Test fun obyekt_holati_va_iso_vaqt() {
        assertEquals(ObyektHolat.Narxsiz(4), BoshObyekt(1, "a", narxsiz = 4, qatorSoni = 10).holat)
        assertEquals(ObyektHolat.Qator(10), BoshObyekt(1, "a", narxsiz = 0, qatorSoni = 10).holat)
        assertEquals(ObyektHolat.Bosh, BoshObyekt(1, "a").holat)
        assertEquals(1765706400000L, SuhbatRoyxat.isoMs("2025-12-14T10:00:00+00:00"))
        assertEquals(1765706400000L, SuhbatRoyxat.isoMs("2025-12-14T10:00:00Z"))
        assertEquals(0L, SuhbatRoyxat.isoMs(null))
        assertEquals(0L, SuhbatRoyxat.isoMs("eski"))
    }

    @Test fun korinish_chat_va_obyekt_matni() {
        val m = BoshMatn(kecha = "kecha", siz = "Siz:", narxsiz = { "$it qator narxsiz" }, qator = { "Smeta: $it qator" }, smetaYoq = "Smeta yo'q")
        val bugun = ms(2026, 12, 14, 15)
        val h = SuhbatRoyxatHolat(men = 3, royxat = listOf(
            el("dm-3-17", ms(2026, 12, 14, 9, 5), hamroh = 17, muallif = 3, korinish = "Salom", oqilmagan = 2),
            el(g1, ms(2026, 12, 13), nom = "Brigada", muallif = 17, korinish = "Ertaga"),
        ), profillar = mapOf("17" to SuhbatProfil(17, "Ali")))
        val q = SuhbatRoyxat.qatorlar(h, "", "Suhbat", bugun, z)
        val x = SuhbatRoyxat.aralash(q, listOf(BoshObyekt(5, "Maktab", 0, narxsiz = 4), BoshObyekt(6, "Bog'cha", 0, qatorSoni = 12), BoshObyekt(7, "Yangi", 0)))
            .map { SuhbatRoyxat.korinish(it, m) }
        assertEquals(listOf("c:dm-3-17", "c:$g1", "o:6", "o:5", "o:7"), x.map { it.kalit })
        assertEquals(BoshKorinish("c:dm-3-17", "Ali", "Siz: Salom", "09:05", 2, false, false), x[0])
        assertEquals("kecha", x[1].vaqt); assertEquals("Ertaga", x[1].korinish); assertTrue(x[1].guruh)
        assertEquals("Smeta: 12 qator", x[2].korinish); assertTrue(x[2].obyekt)
        assertEquals("4 qator narxsiz", x[3].korinish)
        assertEquals("Smeta yo'q", x[4].korinish); assertNull(x[4].vaqt)
    }
}
