package uz.anncorp.smeta.core.qobiq

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.Workplace
import java.io.File

/**
 * Android qobig'i saytning `/q` qobig'i bilan bir muhit: bo'limlar, birinchi ekran, qidiruv, chuqur havola va «≤3 bosish» —
 * hammasi BITTA reestrdan. Kutilgan qiymatlar saytning o'z faylidan (`frontend/src/qobiq/qobiq-reestr.json`) hisoblanadi, Kotlin'dagi ro'yxatdan emas.
 */
class QobiqNavTest {
    private fun w(rol: String, turi: String = "tashkilot") = Workplace(7, "K", turi, rol)

    /** Saytning o'z reestr fayli (ilova ichidagi nusxa emas). Gradle testni modul papkasidan yurgizadi: `android-native/shared`. */
    private val vebFayl = File("../../frontend/src/qobiq/qobiq-reestr.json")
    private val veb by lazy { Json.parseToJsonElement(vebFayl.readText(Charsets.UTF_8)).jsonObject }

    private fun vebBolimlar(rahbar: Boolean): List<String> = veb.getValue("bolimlar").jsonArray.map { it.jsonObject }
        .filter { b -> b.getValue("platforma").jsonArray.any { it.jsonPrimitive.content == "android" } }
        .filter { b -> when (b["kim"]?.jsonPrimitive?.content) { "superadmin" -> false; "ruxsatli" -> rahbar; else -> true } }
        .map { it.getValue("kod").jsonPrimitive.content }

    private fun vebTabbar(rahbar: Boolean): List<String> {
        val yoq = veb.getValue("bolimlar").jsonArray.map { it.jsonObject }.filter { it["tabbar"]?.jsonPrimitive?.content == "false" }.map { it.getValue("kod").jsonPrimitive.content }
        return vebBolimlar(rahbar).filter { it !in yoq }
    }

    private val ROLLAR = listOf("prorab", "pto", "bugalter", "usta", "omborchi", "nazoratchi", "boss", "direktor", "admin")
    private val HAMMA_MODUL = setOf(
        "obyektlar", "fakt", "foto", "tasdiq", "bugun", "ombor", "jarvis", "rahbar", "qarzdor", "qabul", "nazorat", "resurs", "smeta", "narx", "f2", "f2reestr",
        "nakop", "moliya", "buxgalteriya", "hujjat", "m29", "naryad", "aosr", "tender", "logistika", "hr", "svod", "xodim", "sotuv", "kompaniya",
    )

    @Test fun sayt_reestr_fayli_bor() { assertTrue("sayt reestri topilmadi: ${vebFayl.absolutePath}", vebFayl.isFile) }

    @Test fun har_rol_birinchi_ekrani_va_bolimlari_sayt_reestridagidek() {
        val uy = veb.getValue("bolimlar").jsonArray.map { it.jsonObject }.first { it["uy"]?.jsonPrimitive?.content == "true" }.getValue("kod").jsonPrimitive.content
        for (rol in ROLLAR) {
            val joy = w(rol)
            val rahbar = QobiqBolimKorinish.kontekst(joy).rahbar
            assertEquals("$rol: birinchi ekran", uy, QobiqNav.birinchiEkran())
            assertEquals("$rol: rels", vebBolimlar(rahbar), QobiqNav.rels(joy).map { it.kod })
            assertEquals("$rol: tabbar", vebTabbar(rahbar), QobiqNav.tabbar(joy).map { it.kod })
            assertFalse("$rol: Pult ilovada yo'q", QobiqNav.rels(joy).any { it.kod == "pult" })
        }
        // Shaxsiy ish joyi egasi Kompaniyani ko'radi (sayt: turi 'shaxsiy').
        assertEquals(vebBolimlar(true), QobiqNav.rels(w("pto", "shaxsiy")).map { it.kod })
        assertEquals(vebBolimlar(false), QobiqNav.rels(null).map { it.kod })
    }

    @Test fun nomlar_va_tartib_sayt_reestridan() {
        val vebNom = veb.getValue("bolimlar").jsonArray.map { it.jsonObject }.associate { it.getValue("kod").jsonPrimitive.content to it.getValue("nom").jsonPrimitive.content }
        QobiqNav.rels(w("boss")).forEach { assertEquals(vebNom[it.kod], it.nom) }
        val vebGuruh = veb.getValue("asbobKatalog").jsonObject.getValue("guruhlar").jsonArray.map { it.jsonObject.getValue("nom").jsonPrimitive.content }
        assertEquals(vebGuruh, AsbobKatalog.guruhlar.map { it.nom })
        val vebAsbob = veb.getValue("asbobKatalog").jsonObject.getValue("asboblar").jsonArray.map { it.jsonObject.getValue("kod").jsonPrimitive.content to it.jsonObject.getValue("nom").jsonPrimitive.content }
        assertEquals(vebAsbob, AsbobKatalog.asboblar.map { it.id to it.nom })
        val vebMen = veb.getValue("sozlama").jsonObject.getValue("bolimlar").jsonArray.map { it.jsonObject }.filter { it.getValue("qatlam").jsonPrimitive.content == "men" }.map { it.getValue("nom").jsonPrimitive.content }
        assertEquals(vebMen, QobiqNav.menBolimlari().map { it.nom })
    }

    @Test fun men_bolimlari_ochiladi_nativ_yoki_qobiq_ichidagi_veb() {
        QobiqNav.menBolimlari().forEach { b ->
            val a = QobiqNav.menAmal(b.kod)
            if (a is QobiqNav.MenAmal.Veb) assertTrue(b.kod, QobiqNav.biletYolYaroqli(QobiqVeb.embedYol(a.biletYol, 7, false)))
        }
        assertEquals(QobiqNav.MenAmal.Sozlamalar, QobiqNav.menAmal("pin"))
        assertEquals(QobiqNav.MenAmal.Bildirishnoma, QobiqNav.menAmal("bildirish"))
        assertEquals(QobiqNav.MenAmal.IshJoyi, QobiqNav.menAmal("kompaniyalarim"))
        assertEquals(QobiqNav.MenAmal.Veb("/admin/tokenlar"), QobiqNav.menAmal("token"))
        assertEquals(QobiqNav.MenAmal.Veb("/admin/akkaunt?bolim=kirish"), QobiqNav.menAmal("kirish"))
    }

    @Test fun kompaniya_telefonda_men_orqali() {
        assertEquals(listOf("logistika", "kompaniya"), QobiqNav.menOrqali(w("boss")).map { it.kod })
        assertEquals(listOf("logistika"), QobiqNav.menOrqali(w("prorab")).map { it.kod })
    }

    @Test fun chuqur_havola_sahifa_kalitidan() {
        val m = HAMMA_MODUL
        assertEquals(QobiqNishon.Modul("f2"), QobiqNav.hal("f2-tayyorlash", m))
        assertEquals(QobiqNishon.Modul("f2"), QobiqNav.hal("/admin/f2-tayyorlash", m))
        assertEquals(QobiqNishon.Modul("f2", 42), QobiqNav.hal("/q/a/f2-tayyorlash?obyekt=42", m))
        assertEquals(QobiqNishon.Modul("smeta"), QobiqNav.hal("holat", m))
        assertEquals(QobiqNishon.Modul("f2reestr"), QobiqNav.hal("f2-reestr", m))
        assertEquals(QobiqNishon.Modul("hujjat"), QobiqNav.hal("https://qurai.uz/q/a/documents", m))
        assertEquals(QobiqNishon.Modul("rahbar"), QobiqNav.hal("dashboard", m))
        assertEquals(QobiqNishon.Modul("xodim"), QobiqNav.hal("hr", m))
        assertEquals(QobiqNishon.Modul("buxgalteriya"), QobiqNav.hal("buxgalteriya", m))
        assertEquals(QobiqNishon.Ai, QobiqNav.hal("ai-agentlar", m))
    }

    @Test fun chuqur_havola_qobiq_yollari() {
        val m = HAMMA_MODUL
        assertEquals(QobiqNishon.Bolim("bosh"), QobiqNav.hal("/q", m))
        assertEquals(QobiqNishon.Bolim("asboblar"), QobiqNav.hal("/q/asboblar", m))
        assertEquals(QobiqNishon.Bolim("suhbat"), QobiqNav.hal("/q/suhbatlar", m))
        assertEquals(QobiqNishon.Bolim("men"), QobiqNav.hal("/q/men", m))
        assertEquals(QobiqNishon.Sozlama("men", "pin"), QobiqNav.hal("/q/men/pin", m))
        assertEquals(QobiqNishon.Sozlama("kompaniya", null), QobiqNav.hal("/q/kompaniya", m))
        assertEquals(QobiqNishon.Sozlama("kompaniya", "azolar"), QobiqNav.hal("/q/kompaniya/azolar", m))
        assertEquals(QobiqNishon.Sozlama("kompaniya", null), QobiqNav.hal("/admin/kompaniya", m))
        assertEquals(QobiqNishon.Obyekt(15), QobiqNav.hal("/q/bosh?o=15", m))
        assertEquals(QobiqNishon.Obyekt(15), QobiqNav.hal("/q/obyektlar/15", m))
        assertEquals(QobiqNishon.Bitim(null), QobiqNav.hal("/q/bitim", m))
        assertEquals(QobiqNishon.Bitim("tender"), QobiqNav.hal("/q/bitim?s=tender", m))
        assertEquals(QobiqNishon.Bitim("nazorat-jurnal"), QobiqNav.hal("/admin/nazorat/jurnal", m))
        assertEquals("Pult ilovada yo'q", QobiqNishon.Yoq, QobiqNav.hal("/q/pult", m))
        assertEquals(QobiqNishon.Bolim("bosh"), QobiqNav.hal("/admin/bugun", m))
    }

    @Test fun aniq_hujjat_va_ruxsatsiz_modul_qobiq_ichidagi_sayt_sahifasi() {
        // «Kutilmoqda» kartasi bitta taqdim/xatni ko'rsatadi: ro'yxat ekrani emas, aynan shu sahifa.
        assertEquals(QobiqNishon.Veb("/admin/taqdimlar?id=9", "Taqdim etilgan hujjatlar"), QobiqNav.hal("/admin/taqdimlar?id=9", HAMMA_MODUL))
        assertEquals(QobiqNishon.Veb("/admin/hujjat-aylanish?zanjir=3", "Hujjat aylanishi"), QobiqNav.hal("/admin/hujjat-aylanish?zanjir=3", HAMMA_MODUL))
        // Modul rolga yopiq (yoki ilovada ekrani yo'q): tashqi brauzer emas, qobiq ichidagi sayt sahifasi; ruxsatni server hal qiladi.
        assertEquals(QobiqNishon.Veb("/admin/f2-tayyorlash", "F-2"), QobiqNav.hal("f2-tayyorlash", emptySet()))
        assertEquals(QobiqNishon.Veb("/admin/smeta-studio", "Smeta studiyasi"), QobiqNav.hal("smeta-studio", HAMMA_MODUL))
        assertEquals(QobiqNishon.Veb("/admin/solishtiruv", "Solishtiruv"), QobiqNav.hal("/q/a/solishtiruv", HAMMA_MODUL))
    }

    @Test fun yaroqsiz_yol_ochilmaydi() {
        for (y in listOf("/admin/../etc", "/admin/a b", "/boshqa/joy", "/admin/x?a=<script>", "/q/a/" + "x".repeat(250))) {
            assertEquals(y, QobiqNishon.Yoq, QobiqNav.hal(y, HAMMA_MODUL))
        }
        assertFalse(QobiqNav.biletYolYaroqli("/q/a/holat"))
        assertTrue(QobiqNav.biletYolYaroqli("/admin/nazorat/tekshiruv?app=android&k=7&tema=dark"))
    }

    @Test fun har_asbob_nativ_ai_yoki_qobiq_ichidagi_veb() {
        for (mavjud in listOf(HAMMA_MODUL, emptySet(), setOf("fakt", "foto"))) {
            AsbobKatalog.asboblar.forEach { a ->
                val n = QobiqNav.asbobNishoni(a, mavjud)
                if (a.keyin) assertEquals(a.id, QobiqNishon.Yoq, n)
                else {
                    assertTrue("${a.id}: $n", n is QobiqNishon.Modul || n is QobiqNishon.Veb || n == QobiqNishon.Ai)
                    if (n is QobiqNishon.Veb) {
                        assertTrue(a.id, QobiqNav.biletYolYaroqli(n.biletYol))
                        assertTrue(a.id, QobiqNav.biletYolYaroqli(QobiqVeb.embedYol(n.biletYol, 7, true)))
                        assertEquals(a.nom, n.nom)
                    }
                    if (n is QobiqNishon.Modul) assertTrue(a.id, n.kod in mavjud)
                }
            }
        }
        // Ilovada o'z ekrani bor asboblar soni kamaymasin (reestrdagi 36 tadan).
        assertTrue(AsbobKatalog.asboblar.count { QobiqNav.asbobNishoni(it, HAMMA_MODUL) is QobiqNishon.Modul } >= 22)
    }

    @Test fun qoshish_bandlari_reestrdan() {
        val q = QobiqNav.qoshish(HAMMA_MODUL)
        assertEquals(veb.getValue("qoshish").jsonArray.map { it.jsonObject.getValue("kod").jsonPrimitive.content }, q.map { it.kod })
        assertEquals(QobiqNishon.Veb("/admin/obyektlar?yangi=1", "Yangi obyekt"), q.first { it.kod == "obyekt" }.nishon)
        assertEquals(QobiqNishon.Veb(QobiqNav.YANGI_SUHBAT, "Yangi chat"), q.first { it.kod == "chat" }.nishon)
    }

    @Test fun uch_bosish_qoidasi_butun_reestr_uchun() {
        val obyektli = setOf("smeta", "f2", "fakt", "foto", "nakop", "resurs")   // obyekt tanlanadigan ekranlar (MainActivity PICK_* marshrutlari)
        for (rol in ROLLAR) {
            val joy = w(rol)
            val tab = QobiqNav.tabbar(joy).map { it.kod }.toSet()
            val nishonlar = buildList {
                QobiqNav.rels(joy).forEach { add(QobiqNishon.Bolim(it.kod) to false) }
                AsbobKatalog.asboblar.filter { !it.keyin }.forEach { a -> val n = QobiqNav.asbobNishoni(a, HAMMA_MODUL); add(n to (n is QobiqNishon.Modul && n.kod in obyektli)) }
                QobiqBitim.kabinetlar().forEach { add(QobiqNishon.Bitim(it.kod) to false) }
                QobiqNav.menBolimlari().forEach { add(QobiqNishon.Sozlama("men", it.kod) to false) }
                QobiqIlova.reestr.sozlamaBolimlari("kompaniya").forEach { add(QobiqNishon.Sozlama("kompaniya", it.kod) to false) }
                add(QobiqNishon.Ai to false); add(QobiqNishon.Obyekt(1) to false)
            }
            assertTrue(nishonlar.size > 60)
            nishonlar.forEach { (n, ob) ->
                val b = QobiqNav.bosishlar(n, tab, ob)
                assertTrue("$rol: $n = $b bosish", b in 1..QobiqNav.ENG_KOP_BOSISH)
            }
        }
    }

    @Test fun chiplar_reestrdan_va_faqat_ichida_narsa_bolsa() {
        assertEquals(listOf("hammasi" to 5, "obyektlar" to 3, "odamlar" to 2), QobiqChiplar.bosh(3, 2).map { it.kod to it.soni })
        assertEquals(listOf("hammasi", "obyektlar"), QobiqChiplar.bosh(3, 0).map { it.kod })
        assertTrue(QobiqChiplar.bosh(0, 0).isEmpty())
        assertEquals(veb.getValue("boshChiplari").jsonArray.map { it.jsonObject.getValue("nom").jsonPrimitive.content }, QobiqChiplar.bosh(1, 1).map { it.nom })
        assertEquals(listOf("hammasi", "shaxsiy"), QobiqChiplar.suhbat(4, 2).map { it.kod })
        val qator = listOf("o:1", "c:a", "o:2")
        assertEquals(listOf("o:1", "o:2"), QobiqChiplar.boshFiltr(qator, "obyektlar") { it.startsWith("o:") })
        assertEquals(listOf("c:a"), QobiqChiplar.boshFiltr(qator, "odamlar") { it.startsWith("o:") })
        assertEquals(qator, QobiqChiplar.boshFiltr(qator, "hammasi") { it.startsWith("o:") })
    }

    @Test fun qidiruv_butun_reestr_boyicha() {
        val joy = w("boss")
        val obyektlar = listOf(1L to "Navoiy bog'i", 2L to "SINOV obyekt", 3L to "Maktab 12")
        fun q(s: String, tr: (String) -> String = { it }) = QobiqQidiruvHamma.qidir(
            s, obyektlar, AsbobKatalog.asboblar, QobiqBitim.kabinetlar(), QobiqNav.rels(joy),
            QobiqNav.menBolimlari() + QobiqKompaniya.bolimlar(joy, null), tr,
        )
        assertTrue(q("").bosh)
        assertEquals(listOf(1L), q("navoiy").obyektlar.map { it.first })
        assertTrue("SINOV yashirin", q("sinov").obyektlar.isEmpty())
        assertTrue(q("f-2").asboblar.any { it.id == "f2" })
        assertTrue("sahifa kaliti bo'yicha ham", q("solishtiruv").asboblar.any { it.id == "sverka" })
        assertFalse("`keyin` asbob topilmaydi", q("normativ").asboblar.any { it.id == "normativ" })
        assertEquals(listOf("asboblar"), q("asbob").bolimlar.map { it.kod })
        assertTrue(q("kompaniya").bolimlar.any { it.kod == "kompaniya" })
        assertTrue(q("pin").sozlamalar.any { it.qatlam == "men" && it.kod == "pin" })
        assertTrue(q("rekvizit").sozlamalar.any { it.qatlam == "kompaniya" && it.kod == "rekvizit" })
        assertTrue(q("tender").bitimlar.any { it.kod == "tender" })
        // Tarjima bo'yicha: ruscha nom bilan ham topiladi.
        assertTrue(q("инструменты") { if (it == "Asboblar") "Инструменты" else it }.bolimlar.any { it.kod == "asboblar" })
        assertTrue(q("zzzz").bosh)
    }

    @Test fun veb_sahifa_qobiq_ichida_embed_va_xavfsizlik() {
        val asos = "https://qurai.uz"
        assertEquals("/admin/holat?app=android&k=7&tema=dark", QobiqVeb.embedYol("/admin/holat", 7, true))
        assertEquals("/admin/taqdimlar?id=9&app=android&tema=light", QobiqVeb.embedYol("/admin/taqdimlar?id=9", null, false))
        assertEquals("takrorlanmaydi", "/admin/x?app=android&k=1&tema=dark", QobiqVeb.embedYol("/admin/x?app=android&k=1&tema=dark", 2, false))
        assertTrue(QobiqVeb.ozXost("https://qurai.uz/admin/holat", asos))
        assertTrue(QobiqVeb.ozXost("https://zaxira.uz/admin", asos, listOf("zaxira.uz")))
        assertFalse(QobiqVeb.ozXost("http://qurai.uz/admin", asos))
        assertFalse(QobiqVeb.ozXost("https://qurai.uz.evil.com/admin", asos))
        assertEquals(QobiqVeb.Amal.QOL, QobiqVeb.navAmal("https://qurai.uz/admin/f2", asos))
        assertEquals(QobiqVeb.Amal.TASHQI, QobiqVeb.navAmal("https://boshqa.uz/", asos))
        assertEquals(QobiqVeb.Amal.TASHQI, QobiqVeb.navAmal("tel:+998901234567", asos))
        assertEquals(QobiqVeb.Amal.RAD, QobiqVeb.navAmal("intent://x#Intent;end", asos))
        assertEquals(QobiqVeb.Amal.RAD, QobiqVeb.navAmal("javascript:alert(1)", asos))
        assertEquals("/admin/f2-reestr?obyekt=4&app=android&k=7&tema=dark", QobiqVeb.qaytaBiletYol("https://qurai.uz/admin/f2-reestr?obyekt=4", "/admin/holat", 7, true, asos))
        assertEquals("/admin/holat", QobiqVeb.qaytaBiletYol("https://boshqa.uz/admin/f2", "/admin/holat", 7, true, asos))
        assertEquals("/admin/holat", QobiqVeb.qaytaBiletYol("https://qurai.uz/q/bosh", "/admin/holat", 7, true, asos))
        assertTrue(QobiqVeb.sessiyaTugadi(401, "https://qurai.uz/api/sb", asos))
        assertFalse(QobiqVeb.sessiyaTugadi(401, "https://qurai.uz/api/mobil/bff", asos))
        assertFalse(QobiqVeb.sessiyaTugadi(403, "https://qurai.uz/api/sb", asos))
        assertTrue(QobiqVeb.yangilashMumkin(0, 5)); assertFalse(QobiqVeb.yangilashMumkin(1_000, 5_000)); assertTrue(QobiqVeb.yangilashMumkin(1_000, 30_000))
        assertEquals("akt.xlsx", QobiqVeb.faylNomi("C:\\x\\akt.xlsx", "application/pdf"))
        assertEquals("hujjat.pdf", QobiqVeb.faylNomi(null, "application/pdf"))
        assertNotNull(QobiqVeb.UA_BELGI)
        assertEquals("/admin/tokenlar", QobiqVeb.biletYolga("/admin/tokenlar"))
        assertEquals("/admin/f2-reestr?obyekt=4", QobiqVeb.biletYolga("/q/a/f2-reestr?obyekt=4"))
        assertEquals(null, QobiqVeb.biletYolga("/q/tarmoq"))
        assertEquals(null, QobiqVeb.biletYolga("https://boshqa.uz/admin/x"))
    }
}
