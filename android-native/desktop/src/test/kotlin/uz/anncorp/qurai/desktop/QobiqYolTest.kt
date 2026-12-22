package uz.anncorp.qurai.desktop

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqKontekst

/**
 * The navigation of the Windows shell equals the WEB registry (`frontend/src/qobiq/qobiq-reestr.json`, read here as plain JSON, not through the
 * app's own parser): sections per role, home, page keys, tools, search, settings parts. Nothing of the menu is written in Kotlin.
 */
class QobiqYolTest {
    private val veb: JsonObject = Json.parseToJsonElement(File("../../frontend/src/qobiq/qobiq-reestr.json").readText()).jsonObject
    private fun JsonObject.s(k: String): String? = this[k]?.jsonPrimitive?.content
    private fun JsonObject.royxat(k: String): List<JsonObject> = this[k]?.jsonArray?.map { it.jsonObject }.orEmpty()

    private val rollar = listOf(
        "oddiy" to QobiqKontekst(), "rahbar" to QobiqKontekst(rahbar = true), "shaxsiy" to QobiqKontekst(shaxsiy = true),
        "superadmin" to QobiqKontekst(superadmin = true), "rahbar+superadmin" to QobiqKontekst(rahbar = true, superadmin = true),
    )
    /**
     * The site's rule (`frontend/src/qobiq/bolimKorinish.ts`): hamma -> everyone; superadmin -> platform owner; ruxsatli -> whoever may open at
     * least one part of that settings layer. The apps know the role, not every capability, so «may open a part» is manager / personal workplace /
     * superadmin here (the shared `QobiqBolimKorinish`); the server checks the right on every request anyway.
     */
    private fun vebdaKorinadi(b: JsonObject, k: QobiqKontekst): Boolean = when (b.s("kim") ?: "hamma") {
        "hamma" -> true; "ruxsatli" -> k.rahbar || k.shaxsiy || k.superadmin; "superadmin" -> k.superadmin; else -> false
    }
    private fun vebRels(k: QobiqKontekst) = veb.royxat("bolimlar").filter { b -> b["platforma"]!!.jsonArray.any { it.jsonPrimitive.content == "windows" } && vebdaKorinadi(b, k) }

    @Test fun ilovadagi_reestr_nusxasi_sayt_reestri_bilan_bir_xil() {
        assertEquals(QobiqIlova.parse(File("../../frontend/src/qobiq/qobiq-reestr.json").readText()), QobiqIlova.reestr)
    }

    @Test fun rels_har_rolda_sayt_reestridagi_bolimlar_tartib_nom_belgi() {
        rollar.forEach { (rol, k) ->
            val kutilgan = vebRels(k)
            val rels = QobiqYol.rels(k)
            assertEquals("$rol: bo'limlar va tartib", kutilgan.map { it.s("kod") }, rels.map { it.kod })
            assertEquals("$rol: nomlar", kutilgan.map { it.s("nom") }, rels.map { it.nom })
            assertEquals("$rol: belgilar", kutilgan.map { it.s("belgi") }, rels.map { it.belgi })
            assertFalse("$rol: Pult faqat saytda", rels.any { it.kod == "pult" })
        }
        assertFalse(QobiqYol.rels(QobiqKontekst()).any { it.kod == "kompaniya" })
        assertTrue(QobiqYol.rels(QobiqKontekst(rahbar = true)).any { it.kod == "kompaniya" })
    }

    @Test fun birinchi_ekran_har_rolda_reestrning_uy_bolimi() {
        val uy = veb.royxat("bolimlar").first { it["uy"]?.jsonPrimitive?.content == "true" }.s("kod")
        rollar.forEach { (rol, k) -> assertEquals(rol, uy, QobiqYol.uy(k)) }
        // A section this user does not see is never opened by its code; an unknown code falls back to home.
        assertEquals(uy, QobiqYol.bolim("kompaniya", QobiqKontekst()))
        assertEquals("kompaniya", QobiqYol.bolim("kompaniya", QobiqKontekst(rahbar = true)))
        assertEquals(uy, QobiqYol.bolim("pult", QobiqKontekst(superadmin = true)))
        assertEquals(uy, QobiqYol.bolim(null, QobiqKontekst()))
    }

    @Test fun sahifa_kaliti_oz_ekranida_yoki_qobiq_ichidagi_sayt_sahifasida_ochiladi() {
        assertEquals(QobiqYol.Nishon.Nativ("fakt"), QobiqYol.sahifa("fakt"))
        assertEquals(QobiqYol.Nishon.Nativ("f2"), QobiqYol.sahifa("f2-tayyorlash"))
        // smeta-studio has no own screen: the site page inside the shell, ticket path under /admin (the only paths the ticket endpoint signs).
        assertEquals(QobiqYol.Nishon.Veb("/admin/smeta-studio", "/q/a/smeta-studio"), QobiqYol.sahifa("smeta-studio"))
        QobiqIlova.barchaKalitlar().forEach { k ->
            when (val n = QobiqYol.sahifa(k)) {
                is QobiqYol.Nishon.Nativ -> assertTrue("$k -> ${n.mod}: bunday ekran yo'q", n.mod in Mod.ids)
                is QobiqYol.Nishon.Veb -> { assertEquals("/admin/$k", n.bilet); assertEquals("/q/a/$k", n.veb) }
                else -> error("$k: sahifa yo'qoldi")
            }
        }
        // Derived, not listed: every native tool's pages lead to that tool's screen unless the shared table already names another one.
        val modlar = QobiqYol.sahifaModlari()
        AsbobKatalog.asboblar.filter { it.ilovaId != null && !it.keyin && !it.ai }.forEach { a -> a.sahifalar.forEach { s -> assertTrue("${a.id}/$s", modlar[s] in Mod.ids) } }
    }

    @Test fun har_asbob_ochiladi_keyin_faqat_reestr_aytgani() {
        val vebAsboblar = veb["asbobKatalog"]!!.jsonObject.royxat("asboblar")
        assertEquals(vebAsboblar.map { it.s("kod") }, AsbobKatalog.asboblar.map { it.id })
        assertEquals(vebAsboblar.size, QobiqYol.asbobSoni())
        AsbobKatalog.asboblar.forEach { a ->
            val v = vebAsboblar.first { it.s("kod") == a.id }
            val keyin = v["keyin"]?.jsonPrimitive?.content == "true" || v["sahifalar"]?.jsonArray.isNullOrEmpty()
            when (val n = QobiqYol.asbob(a)) {
                QobiqYol.Nishon.Keyin -> assertTrue("${a.id}: jim «Keyin» bo'lib qolgan", keyin)
                QobiqYol.Nishon.Ai -> assertEquals("${a.id}: AI guruhi", "ai", v.s("guruh"))
                is QobiqYol.Nishon.Nativ -> { assertFalse(a.id, keyin); assertTrue("${a.id} -> ${n.mod}", n.mod in Mod.ids) }
                is QobiqYol.Nishon.Veb -> { assertFalse(a.id, keyin); assertTrue(a.id, n.bilet.startsWith("/admin/") && n.veb.startsWith("/q/a/")) }
            }
        }
    }

    @Test fun asboblar_sahifasi_guruh_chipi_va_qidiruv() {
        val vebGuruhlar = veb["asbobKatalog"]!!.jsonObject.royxat("guruhlar")
        val hammasi = QobiqYol.katalog(QobiqYol.HAMMASI, "", "uz")
        assertEquals(vebGuruhlar.map { it.s("kod") }, hammasi.map { it.first.id })
        assertEquals(vebGuruhlar.map { it.s("nom") }, hammasi.map { it.first.nom })
        assertEquals(QobiqYol.asbobSoni(), hammasi.sumOf { it.second.size })
        val birinchi = vebGuruhlar.first().s("kod")!!
        val bitta = QobiqYol.katalog(birinchi, "", "uz")
        assertEquals(listOf(birinchi), bitta.map { it.first.id })
        assertTrue(bitta.single().second.all { it.guruh == birinchi })
        val a = AsbobKatalog.asboblar.first()
        val topildi = QobiqYol.katalog(QobiqYol.HAMMASI, a.nom.uppercase(), "uz")
        assertTrue(topildi.flatMap { it.second }.any { it.id == a.id })
        assertTrue(QobiqYol.katalog(QobiqYol.HAMMASI, "zzzz-yoq-bunday", "uz").isEmpty())
    }

    @Test fun qidiruv_obyekt_asbob_bitim_sozlama() {
        val obyektlar = listOf(1L to "Navoiy bog'i", 2L to "Sinov obyekt", 3L to "Maktab 12")
        val rahbar = Workplace(7, "Qurilish MChJ", "kompaniya", "direktor", 0, 0)
        val oddiy = Workplace(7, "Qurilish MChJ", "kompaniya", "prorab", 0, 0)
        assertTrue("bo'sh so'z hech narsa topmaydi", QobiqYol.qidir("  ", obyektlar, rahbar, null, "uz").bosh)
        assertEquals(listOf(1L), QobiqYol.qidir("navoiy", obyektlar, oddiy, null, "uz").obyektlar.map { it.first })
        assertTrue("SINOV obyekt qidiruvda ko'rinmaydi", QobiqYol.qidir("sinov", obyektlar, oddiy, null, "uz").obyektlar.isEmpty())
        val asbob = AsbobKatalog.asboblar.first()
        assertTrue(QobiqYol.qidir(asbob.nom, obyektlar, oddiy, null, "uz").asboblar.any { it.id == asbob.id })
        val profil = QobiqYol.qidir("profil", obyektlar, oddiy, null, "uz").sozlamalar
        assertTrue(profil.any { it.qatlam == QobiqYol.MEN && it.bolim.kod == "profil" })
        // Kompaniya settings only for those who see the Kompaniya section.
        assertTrue(QobiqYol.qidir("rekvizit", obyektlar, oddiy, null, "uz").sozlamalar.none { it.qatlam == "kompaniya" })
        assertTrue(QobiqYol.qidir("rekvizit", obyektlar, rahbar, null, "uz").sozlamalar.any { it.qatlam == "kompaniya" && it.bolim.kod == "rekvizit" })
        assertTrue(QobiqYol.qidir("zzzz-yoq-bunday", obyektlar, rahbar, null, "uz").bosh)
    }

    @Test fun men_bolimlari_reestrdan_nativ_yoki_qobiq_ichida_sayt() {
        val vebMen = veb["sozlama"]!!.jsonObject.royxat("bolimlar").filter { it.s("qatlam") == "men" }
        assertEquals(vebMen.map { it.s("kod") }, QobiqYol.menBolimlari().map { it.kod })
        assertEquals(vebMen.map { it.s("nom") }, QobiqYol.menBolimlari().map { it.nom })
        assertTrue("o'z ekrani bor deb aytilgan bo'lim reestrda yo'q", QobiqYol.MEN_NATIV.all { k -> vebMen.any { it.s("kod") == k } })
        QobiqYol.menBolimlari().forEach { b ->
            val n = QobiqYol.menNishon(b.kod)
            if (b.kod in QobiqYol.MEN_NATIV) assertEquals(QobiqYol.Nishon.Nativ(b.kod), n)
            else assertEquals(QobiqYol.Nishon.Veb("/admin/akkaunt", "/q/men/${b.kod}"), n)
        }
        // Profile menu = the settings layers of the registry on Windows this user may open (Pult is web only).
        assertEquals(listOf("men"), QobiqYol.profilMenyu(QobiqKontekst()).map { it.kod })
        assertEquals(listOf("kompaniya", "men"), QobiqYol.profilMenyu(QobiqKontekst(rahbar = true, superadmin = true)).map { it.kod })
    }

    @Test fun bosh_chiplar_qoshish_va_obyekt_tablari_reestrdan() {
        assertEquals(veb.royxat("boshChiplari").map { it.s("kod") to it.s("nom") }, QobiqYol.boshChiplari().map { it.kod to it.nom })
        assertEquals(veb.royxat("qoshish").map { it.s("kod") to it.s("nom") }, QobiqYol.qoshish().map { it.kod to it.nom })
        val tablar = QobiqYol.obyektTablari()
        assertTrue(tablar.isNotEmpty())
        tablar.forEach { t -> assertTrue("${t.kod}: o'z ekrani yo'q", t.sahifa.ilovaId in Mod.ids) }
        QobiqYol.TEZ_AMALLAR.forEach { k -> assertTrue("$k reestrda yo'q", k in QobiqIlova.barchaKalitlar()) }
    }

    @Test fun tezkor_tugmalar_saytdagidek() {
        assertEquals(QobiqYol.Tugma.QIDIRUV, QobiqYol.tugma(true, "K"))
        assertEquals(QobiqYol.Tugma.QIDIRUV, QobiqYol.tugma(true, "k"))
        assertEquals(null, QobiqYol.tugma(false, "K"))
        assertEquals(QobiqYol.Tugma.YANGILASH, QobiqYol.tugma(false, "F5"))
        assertEquals(null, QobiqYol.tugma(true, "1"))
    }

    @Test fun qadash_va_oxirgi_ochilganlar() {
        assertEquals(listOf("o:1", "c:x"), QobiqXotira.pinAlmashtirish(listOf("o:1"), "c:x"))
        assertEquals(listOf("c:x"), QobiqXotira.pinAlmashtirish(listOf("o:1", "c:x"), "o:1"))
        val a = QobiqXotira.Oxirgi(QobiqXotira.ASBOB, "fakt", "Fakt"); val o = QobiqXotira.Oxirgi(QobiqXotira.OBYEKT, "5", "Maktab; 12 = «A»")
        val r = QobiqXotira.oxirgiQosh(QobiqXotira.oxirgiQosh(QobiqXotira.oxirgiQosh(emptyList(), a), o), a)
        assertEquals(listOf(a, o), r)
        assertEquals(r, QobiqXotira.och(QobiqXotira.kodla(r)))
        assertEquals(QobiqXotira.OXIRGI_MAX, (1..20).fold(emptyList<QobiqXotira.Oxirgi>()) { l, i -> QobiqXotira.oxirgiQosh(l, QobiqXotira.Oxirgi(QobiqXotira.ASBOB, "k$i", "n")) }.size)
        assertTrue(QobiqXotira.och(null).isEmpty())
    }
}
