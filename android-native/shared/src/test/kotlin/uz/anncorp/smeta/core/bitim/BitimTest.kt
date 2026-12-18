package uz.anncorp.smeta.core.bitim

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqBitimKabinet
import uz.anncorp.smeta.core.qobiq.QobiqIlova

/** Bitim ekranining sof mantig'i: javob shakli, holat chizig'i, karta qoidalari, tab tanlash (saytdagi `lib/bitim/bitim.ts` + `bitimTablar.ts` bilan bir xil). */
class BitimTest {
    private fun js(s: String) = Json.parseToJsonElement(s)
    private fun karta(id: Long, holat: String = "ochiq", kutilgan: String? = null, ota: Long? = null, qadam: String = "kelishuv", turi: String = "xabar") =
        Karta(id, qadam, turi, "s$id", null, "ijrochi", "Ali", kutilgan, ota, holat, null, null, "2026-12-17T09:05:00Z")

    @Test fun royxat_javobi_oqiladi_va_noma_lum_maydon_tushib_qoladi() {
        val q = Bitim.royxat(js("""{"ok":true,"bitimlar":[{"id":5,"turi":"pudrat","turi_nom":"Pudrat","nom":"Pudrat №1","mening_rolim":"buyurtmachi","holat":"faol","ota_bitim_id":null,
            "qarshi_tomon":"Ijrochi MChJ","obyektlar":[{"id":1,"nom":"Bog'"}],"holat_chizigi":{"joriy":"ijro","qadamlar":[{"kalit":"kelishuv","bajarildi":true}]},"yangi_maydon":1},{"nom":"idsiz"}]}"""))!!
        assertEquals(1, q.size)
        assertEquals(5L, q[0].id); assertEquals(listOf("Bog'"), q[0].obyektlar); assertEquals("ijro", q[0].holatChizigi.joriy)
        assertNull(Bitim.royxat(js("[]")))
        assertEquals(emptyList<BitimQator>(), Bitim.royxat(js("""{"ok":true}""")))
    }

    @Test fun summa_faqat_server_bersa_va_hisoblanmaydi() {
        val yoq = Bitim.tafsilot(js("""{"bitim":{"id":1,"turi":"pudrat","nom":"B","mening_rolim":"ijrochi","holat":"faol","tomonlar":[],"manba_jadval":"t2_shartnoma","manba_id":7}}"""))!!
        assertNull(yoq.summaQqsSiz)
        assertNull(BitimKorinish.summaMatn(yoq) { k, _ -> k })
        assertEquals("Shartnoma №7", BitimKorinish.shartnomaMatn(yoq) { k, p -> k.replace("{id}", p["id"].toString()) })
        val bor = Bitim.tafsilot(js("""{"bitim":{"id":1,"turi":"pudrat","nom":"B","mening_rolim":"ijrochi","holat":"faol","tomonlar":[],"summa_qqs_siz":1234567.5}}"""))!!
        assertEquals("Summa (QQS siz): 1 234 567,50", BitimKorinish.summaMatn(bor) { k, _ -> k })
        assertEquals("1 234 567", Bitim.summaMatn(1234567.0))
        assertEquals("−5", Bitim.summaMatn(-5.0))
        assertNull(Bitim.tafsilot(js("""{"ok":true}""")))
    }

    @Test fun holat_chizigi_tort_qadam_har_doim_shu_tartibda() {
        val h = HolatChizigi("ijro", listOf(HolatQadam("kelishuv", true), HolatQadam("tolov", false)))
        assertEquals(
            listOf("kelishuv" to QadamHolat.BAJARILDI, "ijro" to QadamHolat.JORIY, "topshirish" to QadamHolat.KUTILMOQDA, "tolov" to QadamHolat.KUTILMOQDA),
            Bitim.qadamHolati(h),
        )
        assertEquals("ijro", Bitim.joriyQadam(h))
        assertEquals(4, Bitim.qadamHolati(null).size)
        assertNull(Bitim.joriyQadam(null))
    }

    @Test fun karta_tugmasi_faqat_kutilgan_tomonga_vakil_buyurtmachi_tomonida() {
        val k = karta(1, kutilgan = "buyurtmachi")
        assertTrue(Bitim.menBajaraman(k, "buyurtmachi")); assertTrue(Bitim.menBajaraman(k, "vakil"))
        assertFalse(Bitim.menBajaraman(k, "ijrochi")); assertFalse(Bitim.menBajaraman(k, "nazoratchi"))
        assertFalse(Bitim.menBajaraman(karta(2, holat = "bajarildi", kutilgan = "buyurtmachi"), "buyurtmachi"))
        assertFalse(Bitim.menBajaraman(karta(3, kutilgan = null), "buyurtmachi"))
        assertTrue(Bitim.menBajaraman(karta(4, kutilgan = "ijrochi"), "ijrochi"))
    }

    @Test fun zanjir_javob_ota_karta_ostida_otasi_yoq_javob_alohida() {
        val d = Bitim.kartaDaraxti(listOf(karta(1), karta(2, ota = 1, turi = "javob"), karta(3), karta(4, ota = 99, turi = "javob")))
        assertEquals(listOf(1L, 3L, 4L), d.map { it.karta.id })
        assertEquals(listOf(2L), d[0].javoblar.map { it.id })
        assertTrue(d[1].javoblar.isEmpty())
    }

    @Test fun qadam_ajratgichi_qadam_almashganda_chiqadi() {
        val d = Bitim.kartaDaraxti(listOf(karta(1, qadam = "kelishuv"), karta(2, qadam = "kelishuv"), karta(3, qadam = "ijro"), karta(4, qadam = "kelishuv")))
        assertEquals(listOf(true, false, true, true), Bitim.qadamAjratgichlari(d))
    }

    @Test fun yozish_bosh_matn_yuborilmaydi_xabar_sarlavhasi_birinchi_satr() {
        assertNull(Bitim.yangiKarta("   \n ", "ijro", null))
        val x = Bitim.yangiKarta("Salom\nikkinchi satr", "ijro", null)!!
        assertEquals(YangiKarta("ijro", "xabar", "Salom", "Salom\nikkinchi satr", null), x)
        assertEquals("kelishuv", Bitim.yangiKarta("a", null, null)!!.qadam)
        assertEquals(200, Bitim.yangiKarta("x".repeat(500), "ijro", null)!!.sarlavha.length)
        val j = Bitim.yangiKarta("javob", "ijro", karta(7, qadam = "topshirish"))!!
        assertEquals(YangiKarta("topshirish", "javob", "Javob", "javob", 7L), j)
    }

    @Test fun tablar_tur_va_rol_bilan_tanlanadi_reestr_tartibida() {
        val r = QobiqIlova.reestr
        assertEquals(listOf("zakazchik", "nazorat", "nazorat-tekshiruv", "nazorat-jurnal", "taqdimlar", "murojaatlar"), BitimTab.tablari("pudrat", "buyurtmachi", false, r).map { it.kod })
        assertEquals(listOf("nazorat", "nazorat-tekshiruv", "nazorat-jurnal", "loyihachi", "taqdimlar", "murojaatlar"), BitimTab.tablari("pudrat", "nazoratchi", false, r).map { it.kod })
        assertEquals(listOf("murojaatlar", "yetkazuvchi"), BitimTab.tablari("yetkazib_berish", "ijrochi", false, r).map { it.kod })
        assertEquals(listOf("murojaatlar", "tender", "tender-ochiq"), BitimTab.tablari("yetkazib_berish", "buyurtmachi", false, r).map { it.kod })
        assertEquals(listOf("murojaatlar", "subpudratchi"), BitimTab.tablari("subpudrat", "ijrochi", false, r).map { it.kod })
        assertEquals(listOf("murojaatlar", "laboratoriya"), BitimTab.tablari("laboratoriya", "ijrochi", false, r).map { it.kod })
        assertEquals(listOf("murojaatlar"), BitimTab.tablari("uk_topshirish", "ijrochi", false, r).map { it.kod })
    }

    @Test fun superadmin_hamma_rolni_koradi_lekin_tur_mos_bolishi_kerak() {
        val r = QobiqIlova.reestr
        val kodlar = BitimTab.tablari("pudrat", "ijrochi", true, r).map { it.kod }
        assertTrue("zakazchik" in kodlar && "loyihachi" in kodlar)
        assertFalse("yetkazuvchi" in kodlar)
        assertFalse("zakazchik" in BitimTab.tablari("pudrat", "ijrochi", false, r).map { it.kod })
    }

    @Test fun reestrdagi_har_kabinetning_qoidasi_bor_hech_biri_jim_yoqolmaydi() {
        val kabinetlar = QobiqBitim.kabinetlar()
        assertEquals(kabinetlar.map { it.kod }.toSet(), BitimTab.QOIDALAR.keys)
        // Qoidasi yo'q yangi kabinet hamma bitimda ko'rinadi.
        assertTrue(BitimTab.mosmi(QobiqBitimKabinet("yangi", "Yangi", "yangi"), "pudrat", "ijrochi"))
    }

    @Test fun kabinet_filtri_ruyxatni_shu_tomonga_mos_bitimlar_bilan_cheklaydi() {
        fun q(id: Long, turi: String, rol: String) = BitimQator(id, turi, turi, "n$id", rol, "faol", null, emptyList(), HolatChizigi(null, emptyList()))
        val royxat = listOf(q(1, "pudrat", "buyurtmachi"), q(2, "yetkazib_berish", "ijrochi"), q(3, "yetkazib_berish", "buyurtmachi"), q(4, "subpudrat", "ijrochi"))
        val yetk = QobiqBitim.kabinetlar().first { it.kod == "yetkazuvchi" }
        assertEquals(listOf(2L), BitimTab.kabinetBitimlari(yetk, royxat).map { it.id })
        assertEquals(4, BitimTab.kabinetBitimlari(null, royxat).size)
        assertEquals(listOf(2L, 3L), Bitim.chipFiltr(royxat, "yetkazib_berish").map { it.id })
        assertEquals(4, Bitim.chipFiltr(royxat, "hammasi").size)
    }

    @Test fun tab_nishoni_native_yoq_bolsa_imzolangan_veb() {
        val k = QobiqBitim.kabinetlar().first { it.kod == "nazorat-jurnal" }
        val n = BitimTab.nishon(k, setOf("smeta", "fakt")) as BitimTab.Nishon.Veb
        assertEquals("/admin/nazorat/jurnal", n.biletYol); assertEquals("/q/bitim?s=nazorat-jurnal", n.vebYol)
        // Reestrda ilovaId'ga ega sahifa bo'lsa va platformada ekran bo'lsa native: 13 kabinetning hammasi native (10 tasi QobiqIlova.ILOVA_ID/BITIM_KABINET_IDLARI, 3 tasi BITIM_ILOVA_ID: taqdimlar / murojaatlar / loyihachi).
        val nativ = QobiqBitim.kabinetlar().filter { QobiqIlova.ilovaId(it.sahifa) != null }.map { it.sahifa }.toSet()
        assertEquals(setOf("nazorat", "nazorat/tekshiruv", "nazorat/jurnal", "zakazchik", "laboratoriya", "subpudratchi", "subpudrat", "yetkazuvchi", "tender", "tender-ochiq", "taqdimlar", "murojaatlar", "loyihachi"), nativ)
        // Android Bitim shu ro'yxat bilan chaqiradi: kabinet native; ekrani bo'lmagan (mavjud ro'yxatda yo'q) bo'lsa veb.
        assertEquals(BitimTab.Nishon.Nativ("nazorat-jurnal"), BitimTab.nishon(k, QobiqIlova.BITIM_NATIV_HAMMASI))
        QobiqBitim.kabinetlar().filter { it.sahifa !in nativ }.forEach { assertTrue(BitimTab.nishon(it, QobiqIlova.BITIM_NATIV_HAMMASI) is BitimTab.Nishon.Veb) }
        val t = QobiqBitim.kabinetlar().first { it.kod == "tender" }
        assertEquals(BitimTab.Nishon.Nativ("tender"), BitimTab.nishon(t, setOf("tender")))
        assertTrue(BitimTab.nishon(t, emptySet()) is BitimTab.Nishon.Veb) // ekrani yo'q platforma: imzolangan veb
    }

    @Test fun kirish_asbob_va_qidiruv_kalitlaridan() {
        assertEquals(QobiqBitim.Kirish.Royxat, QobiqBitim.kirish(QobiqBitim.HAMMASI))
        assertEquals(QobiqBitim.Kirish.Royxat, QobiqBitim.kirish(QobiqBitim.PALITRA_HAMMASI))
        val k = QobiqBitim.kabinetlar().first()
        assertEquals(QobiqBitim.Kirish.Kabinet(k), QobiqBitim.kirish(QobiqBitim.asbobKaliti(k.kod)))
        assertEquals(QobiqBitim.Kirish.Kabinet(k), QobiqBitim.kirish(QobiqBitim.PALITRA_PREFIKS + k.kod))
        assertNull(QobiqBitim.kirish("bitim:yoq")); assertNull(QobiqBitim.kirish("f2")); assertNull(QobiqBitim.kirish("b:yoq"))
    }

    @Test fun qidiruv_bitim_kabinetlarini_ham_topadi() {
        val kab = QobiqBitim.kabinetlar()
        val r = uz.anncorp.smeta.core.qobiq.QobiqQidiruv.qidir("yetkazuvchi", emptyList(), emptyList(), bitimKabinetlar = kab)
        assertEquals(listOf("yetkazuvchi"), r.bitimlar.map { it.kod })
        assertFalse(r.bosh)
        assertEquals(kab.size, uz.anncorp.smeta.core.qobiq.QobiqQidiruv.qidir("bitim", emptyList(), emptyList(), bitimKabinetlar = kab).bitimlar.size)
        assertTrue(uz.anncorp.smeta.core.qobiq.QobiqQidiruv.qidir("", emptyList(), emptyList(), bitimKabinetlar = kab).bosh)
        val q = QobiqBitim.palitraQatorlari(r.bitimlar) { it }
        assertEquals(QobiqBitim.PALITRA_HAMMASI, q.first().first)
        assertTrue(QobiqBitim.palitraQatorlari(emptyList()) { it }.isEmpty())
    }

    @Test fun vaqt_matni_oqib_bolmasa_xom_qaytadi() {
        assertEquals("2026-12-17 14:05", Bitim.vaqtMatn("2026-12-17T09:05:00Z", java.time.ZoneOffset.ofHours(5)))
        assertEquals("yaroqsiz", Bitim.vaqtMatn("yaroqsiz"))
    }
}
