package uz.anncorp.smeta.core.qobiq

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.Workplace

class QobiqTopTest {
    private fun w(id: Long, nom: String, turi: String) = Workplace(id, nom, turi, "direktor")

    @Test fun balans_soni_va_matni() {
        assertEquals(839782L, QobiqBalans.soni(JsonPrimitive("839782.00")))
        assertEquals(12L, QobiqBalans.soni(JsonPrimitive(12)))
        assertNull(QobiqBalans.soni(JsonPrimitive("")))
        assertNull(QobiqBalans.soni(null))
        assertEquals("839 782", QobiqBalans.matn(839782))
        assertEquals("0", QobiqBalans.matn(0))
        assertEquals("−1 000", QobiqBalans.matn(-1000))
        assertEquals("—", QobiqBalans.matn(null))
    }

    @Test fun tolovchi_joriy_ish_joyiga_bog_liq() {
        assertEquals(Tolovchi.MEN, QobiqBalans.tolaydi(w(1, "Men", "shaxsiy")))
        assertEquals(Tolovchi.KOMPANIYA, QobiqBalans.tolaydi(w(2, "NT", "tashkilot")))
        assertNull(QobiqBalans.tolaydi(null))
        assertNull(QobiqBalans.tashkilot(w(1, "Men", "shaxsiy")))
        assertEquals(2L, QobiqBalans.tashkilot(w(2, "NT", "tashkilot"))?.companyId)
    }

    @Test fun sinov_filtri_saytdagidek() {
        val joylar = listOf(w(1, "Shaxsiy A", "shaxsiy"), w(2, "SINOV kompaniya", "tashkilot"), w(3, "Qurilish MCHJ", "tashkilot"), w(4, "Shaxsiy B", "shaxsiy"), w(5, "test 2", "tashkilot"))
        val k = QobiqBalans.korinadigan(joylar, 3)
        assertEquals(listOf(1L, 3L), k.map { it.companyId })
        assertEquals(3, QobiqBalans.yashirinSoni(joylar, k))
        // joriy joy sinov bo'lsa ham yo'qolmaydi
        assertTrue(QobiqBalans.korinadigan(joylar, 2).any { it.companyId == 2L })
        // hammasi sinov bo'lsa filtr qo'llanmaydi
        val faqatSinov = listOf(w(7, "SINOV", "tashkilot"), w(8, "Test", "tashkilot"))
        assertEquals(2, QobiqBalans.korinadigan(faqatSinov, null).size)
        assertEquals(5, QobiqBalans.korinadigan(joylar, 3, hammasi = true).size)
    }

    @Test fun kutilmoqda_javobi_oqiladi() {
        val j = """{"ok":true,"jami":2,"oqilmagan":1,"qatorlar":[
            {"tur":"imzo","manba_jadval":"t2_hujjat_zanjir","manba_id":14,"obyekt_id":5,"sarlavha":"F-2 №12","kimdan":"Aziz","muddat":null,"amallar":["ochish","tasdiqlash","rad"],"kechikkan":true,"oqilmagan":true},
            {"tur":"javob","manba_jadval":"t2_xat","manba_id":0,"sarlavha":"Xat","amallar":["ochish"],"kechikkan":false,"oqilmagan":false},
            {"tur":"x"}]}"""
        val n = Kutilmoqda.parse(Json.parseToJsonElement(j)) as KutilmoqdaNatija.Tayyor
        assertEquals(2, n.javob.qatorlar.size)
        assertEquals(2, n.javob.jami)
        assertEquals(1, n.javob.oqilmagan)
        val a = n.javob.qatorlar[0]
        assertEquals("/admin/hujjat-aylanish?zanjir=14", a.sahifa)
        assertEquals("tasdiqlash", a.asosiyAmal)
        assertTrue(a.kechikkan && a.oqilmagan)
        assertEquals("/admin/hujjat-aylanish", n.javob.qatorlar[1].sahifa)
        assertEquals("ochish", n.javob.qatorlar[1].asosiyAmal)
        assertEquals(mapOf("imzo" to 1, "javob" to 1), Kutilmoqda.tur(n.javob.qatorlar))
    }

    /** 20270220130000: obyekt navbatlari qaror qilinadigan sahifani ochadi (avval noma'lum manba "/admin/bugun" ga tushardi). */
    @Test fun obyekt_navbatlari_qaror_sahifasini_ochadi() {
        val j = """{"ok":true,"jami":4,"oqilmagan":0,"qatorlar":[
            {"tur":"tasdiq","manba_jadval":"t2_usta_fakt_qoralama","manba_id":5,"sarlavha":"Hajm","amallar":["ochish"]},
            {"tur":"tasdiq","manba_jadval":"t2_naryad","manba_id":7,"sarlavha":"Naryad","amallar":["ochish"]},
            {"tur":"tasdiq","manba_jadval":"t2_erp_taminot","manba_id":8,"sarlavha":"Material","amallar":["ochish"]},
            {"tur":"tasdiq","manba_jadval":"t2_zayavka_xarid","manba_id":9,"sarlavha":"Yo'lda","amallar":["ochish"]}]}"""
        val n = Kutilmoqda.parse(Json.parseToJsonElement(j)) as KutilmoqdaNatija.Tayyor
        assertEquals(listOf("/admin/fakt?obyekt=5", "/admin/naryad?id=7", "/admin/xarid", "/admin/xarid"), n.javob.qatorlar.map { it.sahifa })
    }

    @Test fun kutilmoqda_xato_va_buzuq_javob() {
        assertTrue(Kutilmoqda.parse(null) is KutilmoqdaNatija.Xato)
        assertEquals("AZO_EMAS", (Kutilmoqda.parse(Json.parseToJsonElement("""{"ok":false,"code":"AZO_EMAS"}""")) as KutilmoqdaNatija.Xato).kod)
    }

    @Test fun qidiruv_sinovni_yashiradi_va_keyinni_otkazadi() {
        val ob = listOf(1L to "Anor residence", 2L to "SINOV obyekt anor", 3L to "Karting")
        val r = QobiqQidiruv.qidir("anor", ob, AsbobKatalog.asboblar)
        assertEquals(listOf(1L), r.obyektlar.map { it.first })
        assertTrue(QobiqQidiruv.qidir("kalkulyatsiya", ob, AsbobKatalog.asboblar).bosh)
        assertTrue(QobiqQidiruv.qidir("  ", ob, AsbobKatalog.asboblar).bosh)
        assertTrue(QobiqQidiruv.qidir("f-2", ob, AsbobKatalog.asboblar).asboblar.any { it.id == "f2" })
    }
}
