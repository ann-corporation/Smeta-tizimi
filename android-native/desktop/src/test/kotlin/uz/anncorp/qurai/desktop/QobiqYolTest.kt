package uz.anncorp.qurai.desktop

import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqKontekst
import uz.anncorp.smeta.core.qobiq.QobiqMen
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.core.qobiq.QobiqPlatforma
import uz.anncorp.smeta.core.qobiq.QobiqQidiruvHamma
import uz.anncorp.smeta.core.qobiq.QobiqVeb

/**
 * The navigation of the Windows shell equals the WEB registry (`frontend/src/qobiq/qobiq-reestr.json`, read here as plain JSON, not through the
 * app's own parser): sections per role, home, page keys, tools, search, settings parts. Since the shells were unified there is no Windows resolver:
 * every assertion goes through the SHARED `QobiqNav` with [QobiqPlatforma.WINDOWS] and the Windows screens ([Mod.ids]) — the code `MainScreen` calls.
 */
class QobiqYolTest {
    private val win = QobiqPlatforma.WINDOWS
    private val veb: JsonObject = Json.parseToJsonElement(File("../../frontend/src/qobiq/qobiq-reestr.json").readText()).jsonObject
    private fun JsonObject.s(k: String): String? = this[k]?.jsonPrimitive?.content
    private fun JsonObject.royxat(k: String): List<JsonObject> = this[k]?.jsonArray?.map { it.jsonObject }.orEmpty()

    private val rollar = listOf(
        "oddiy" to QobiqKontekst(), "rahbar" to QobiqKontekst(rahbar = true), "shaxsiy" to QobiqKontekst(shaxsiy = true),
        "superadmin" to QobiqKontekst(superadmin = true), "rahbar+superadmin" to QobiqKontekst(rahbar = true, superadmin = true),
    )
    /** The site's rule (`frontend/src/qobiq/bolimKorinish.ts`), as before. */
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
            val rels = QobiqNav.rels(k, win)
            assertEquals("$rol: bo'limlar va tartib", kutilgan.map { it.s("kod") }, rels.map { it.kod })
            assertEquals("$rol: nomlar", kutilgan.map { it.s("nom") }, rels.map { it.nom })
            assertEquals("$rol: belgilar", kutilgan.map { it.s("belgi") }, rels.map { it.belgi })
            assertFalse("$rol: Pult faqat saytda", rels.any { it.kod == "pult" })
        }
        assertFalse(QobiqNav.rels(QobiqKontekst(), win).any { it.kod == "kompaniya" })
        assertTrue(QobiqNav.rels(QobiqKontekst(rahbar = true), win).any { it.kod == "kompaniya" })
    }

    @Test fun birinchi_ekran_har_rolda_reestrning_uy_bolimi() {
        val uy = veb.royxat("bolimlar").first { it["uy"]?.jsonPrimitive?.content == "true" }.s("kod")
        rollar.forEach { (rol, k) -> assertEquals(rol, uy, QobiqNav.uy(k, win)) }
        assertEquals(uy, QobiqNav.bolim("kompaniya", QobiqKontekst(), win))
        assertEquals("kompaniya", QobiqNav.bolim("kompaniya", QobiqKontekst(rahbar = true), win))
        assertEquals(uy, QobiqNav.bolim("pult", QobiqKontekst(superadmin = true), win))
        assertEquals(uy, QobiqNav.bolim(null, QobiqKontekst(), win))
    }

    /**
     * CHANGED (unification): Windows used to send EVERY page of a native tool to that tool's screen («broad rule», e.g. `mindmap` -> the Smeta
     * screen). It now uses the one shared rule Android has: the shared table or the tool's FIRST page; any other page is that exact site page.
     */
    @Test fun sahifa_kaliti_oz_ekranida_yoki_qobiq_ichidagi_sayt_sahifasida_ochiladi() {
        fun hal(k: String) = QobiqNav.hal(k, Mod.ids, p = win)
        assertEquals(QobiqNishon.Modul("fakt"), hal("fakt"))
        assertEquals(QobiqNishon.Modul("f2"), hal("f2-tayyorlash"))
        // smeta-studio has no own screen: the site page inside the shell, ticket path under /admin (the only paths the ticket endpoint signs).
        assertEquals("/admin/smeta-studio", (hal("smeta-studio") as QobiqNishon.Veb).biletYol)
        assertEquals("/q/a/smeta-studio", QobiqVeb.saytYol("/admin/smeta-studio"))
        QobiqIlova.barchaKalitlar().forEach { k ->
            when (val n = hal(k)) {
                is QobiqNishon.Modul -> assertTrue("$k -> ${n.kod}: bunday ekran yo'q", n.kod in Mod.ids)
                is QobiqNishon.Veb -> assertEquals(k, "/admin/$k", n.biletYol)
                is QobiqNishon.Bitim, is QobiqNishon.Bolim, is QobiqNishon.Sozlama, QobiqNishon.Ai -> Unit
                else -> error("$k: sahifa yo'qoldi ($n)")
            }
        }
        // A secondary page of a native tool is the exact site page (Android does the same), not the tool's screen.
        val ikkinchi = AsbobKatalog.asboblar.filter { it.ilovaId != null && !it.keyin && !it.ai }.flatMap { a -> a.sahifalar.drop(1).map { a to it } }
            .firstOrNull { (_, s) -> QobiqIlova.ILOVA_ID[s] == null && QobiqIlova.BITIM_KABINET_IDLARI.none { it == s } }
        if (ikkinchi != null) assertTrue("${ikkinchi.second}", hal(ikkinchi.second) is QobiqNishon.Veb)
    }

    @Test fun har_asbob_ochiladi_keyin_faqat_reestr_aytgani() {
        val vebAsboblar = veb["asbobKatalog"]!!.jsonObject.royxat("asboblar")
        assertEquals(vebAsboblar.map { it.s("kod") }, AsbobKatalog.asboblar.map { it.id })
        assertEquals(vebAsboblar.size, QobiqIlova.reestr.asbobKatalog.asboblar.size)
        AsbobKatalog.asboblar.forEach { a ->
            val v = vebAsboblar.first { it.s("kod") == a.id }
            val keyin = v["keyin"]?.jsonPrimitive?.content == "true" || v["sahifalar"]?.jsonArray.isNullOrEmpty()
            when (val n = QobiqNav.asbobNishoni(a, Mod.ids, win)) {
                QobiqNishon.Yoq -> assertTrue("${a.id}: jim «Keyin» bo'lib qolgan", keyin)
                QobiqNishon.Ai -> assertEquals("${a.id}: AI guruhi", "ai", v.s("guruh"))
                is QobiqNishon.Modul -> { assertFalse(a.id, keyin); assertTrue("${a.id} -> ${n.kod}", n.kod in Mod.ids); assertEquals(a.ilovaId, n.kod) }
                is QobiqNishon.Veb -> { assertFalse(a.id, keyin); assertTrue(a.id, n.biletYol.startsWith("/admin/")) }
                else -> error("${a.id}: $n")
            }
        }
    }

    @Test fun asboblar_sahifasi_guruh_chipi_va_qidiruv() {
        val vebGuruhlar = veb["asbobKatalog"]!!.jsonObject.royxat("guruhlar")
        val hammasi = QobiqNav.katalog(AsbobKatalog.asboblar, QobiqNav.HAMMASI, "")
        assertEquals(vebGuruhlar.map { it.s("kod") }, hammasi.map { it.first.id })
        assertEquals(vebGuruhlar.map { it.s("nom") }, hammasi.map { it.first.nom })
        assertEquals(QobiqIlova.reestr.asbobKatalog.asboblar.size, hammasi.sumOf { it.second.size })
        val birinchi = vebGuruhlar.first().s("kod")!!
        val bitta = QobiqNav.katalog(AsbobKatalog.asboblar, birinchi, "")
        assertEquals(listOf(birinchi), bitta.map { it.first.id })
        assertTrue(bitta.single().second.all { it.guruh == birinchi })
        val a = AsbobKatalog.asboblar.first()
        assertTrue(QobiqNav.katalog(AsbobKatalog.asboblar, QobiqNav.HAMMASI, a.nom.uppercase()).flatMap { it.second }.any { it.id == a.id })
        assertTrue(QobiqNav.katalog(AsbobKatalog.asboblar, QobiqNav.HAMMASI, "zzzz-yoq-bunday").isEmpty())
    }

    /** «Boshqa» on Windows is the shared derived rule; every Windows screen is reachable from a tool or from the shell itself, so it is empty today. */
    @Test fun boshqa_guruhi_umumiy_qoida() {
        val boshqa = QobiqNav.boshqa(Mod.entries.map { it.id }, win)
        boshqa.forEach { assertTrue(it, it in Mod.ids) }
        val asbobda = AsbobKatalog.asboblar.mapNotNull { it.ilovaId }.toSet()
        assertEquals(Mod.entries.map { it.id }.filter { it !in asbobda && it !in win.qobiqJoylari }, boshqa)
    }

    /** CHANGED (unification): the header search is the shared one Android uses; sections are now found too, settings come as `QobiqSozlamaBolim`. */
    @Test fun qidiruv_obyekt_asbob_bitim_sozlama() {
        val obyektlar = listOf(1L to "Navoiy bog'i", 2L to "Sinov obyekt", 3L to "Maktab 12")
        val rahbar = Workplace(7, "Qurilish MChJ", "kompaniya", "direktor", 0, 0)
        val oddiy = Workplace(7, "Qurilish MChJ", "kompaniya", "prorab", 0, 0)
        fun q(s: String, w: Workplace) = QobiqQidiruvHamma.qobiqda(s, obyektlar, AsbobKatalog.asboblar, w, win, cheklov = 5)
        assertTrue("bo'sh so'z hech narsa topmaydi", q("  ", rahbar).bosh)
        assertEquals(listOf(1L), q("navoiy", oddiy).obyektlar.map { it.first })
        assertTrue("SINOV obyekt qidiruvda ko'rinmaydi", q("sinov", oddiy).obyektlar.isEmpty())
        val asbob = AsbobKatalog.asboblar.first()
        assertTrue(q(asbob.nom, oddiy).asboblar.any { it.id == asbob.id })
        assertTrue(q("profil", oddiy).sozlamalar.any { it.qatlam == "men" && it.kod == "profil" })
        assertTrue(q("rekvizit", oddiy).sozlamalar.none { it.qatlam == "kompaniya" })
        assertTrue(q("rekvizit", rahbar).sozlamalar.any { it.qatlam == "kompaniya" && it.kod == "rekvizit" })
        assertTrue(q("zzzz-yoq-bunday", rahbar).bosh)
    }

    /**
     * CHANGED (unification): a Men part without an own Windows screen used to open `/admin/akkaunt` (web `/q/men/<kod>`); it now opens the SAME
     * ticket path Android opens ([QobiqNav.menVebYol]: e.g. `/admin/akkaunt?bolim=kirish`, `/admin/tokenlar`), shown via [QobiqNav.saytYol].
     */
    @Test fun men_bolimlari_reestrdan_nativ_yoki_qobiq_ichida_sayt() {
        val vebMen = veb["sozlama"]!!.jsonObject.royxat("bolimlar").filter { it.s("qatlam") == "men" }
        assertEquals(vebMen.map { it.s("kod") }, QobiqNav.menBolimlari().map { it.kod })
        assertEquals(vebMen.map { it.s("nom") }, QobiqNav.menBolimlari().map { it.nom })
        assertTrue("o'z ekrani bor deb aytilgan bo'lim reestrda yo'q", win.menNativ.all { k -> vebMen.any { it.s("kod") == k } })
        QobiqNav.menBolimlari().forEach { b ->
            val n = QobiqNav.menAmal(b.kod, win)
            if (b.kod in win.menNativ) assertFalse(b.kod, n is QobiqNav.MenAmal.Veb)
            else assertEquals(QobiqNav.MenAmal.Veb(QobiqNav.menVebYol(b.kod)), n)
        }
        assertEquals("/q/men/kirish", QobiqVeb.saytYol(QobiqNav.menVebYol("kirish")))
        // Profile menu = the shared Men list: the settings layers of the registry on Windows this user may open (Pult is web only) + sign out.
        fun menyu(k: QobiqKontekst) = QobiqMen.profilMenyu(k, win).map { if (it is QobiqMen.Band.Qatlam) it.bolim.kod else "chiqish" }
        assertEquals(listOf("men", "chiqish"), menyu(QobiqKontekst()))
        assertEquals(listOf("kompaniya", "men", "chiqish"), menyu(QobiqKontekst(rahbar = true, superadmin = true)))
    }

    @Test fun bosh_chiplar_qoshish_va_obyekt_tablari_reestrdan() {
        assertEquals(veb.royxat("boshChiplari").map { it.s("kod") to it.s("nom") }, QobiqIlova.reestr.boshChiplari.map { it.kod to it.nom })
        val qosh = QobiqNav.qoshish(Mod.ids, p = win)
        assertEquals(veb.royxat("qoshish").map { it.s("kod") to it.s("nom") }, qosh.map { it.kod to it.nom })
        qosh.forEach { assertNotEquals(it.kod, QobiqNishon.Yoq, it.nishon) }
        val tablar = QobiqIlova.obyektTablariIlovada(Mod.ids)
        assertTrue(tablar.isNotEmpty())
        tablar.forEach { t -> assertTrue("${t.kod}: o'z ekrani yo'q", t.sahifa.ilovaId in Mod.ids) }
        QobiqBoshTarkib.TEZ_AMALLAR.forEach { k -> assertTrue("$k reestrda yo'q", k in QobiqIlova.barchaKalitlar()) }
        assertEquals(QobiqBoshTarkib.TEZ_AMALLAR, QobiqBoshTarkib.tezAmallar(Mod.ids, win).map { it.kalit })
    }

    @Test fun tezkor_tugmalar_saytdagidek() {
        assertEquals(QobiqTugma.Tugma.QIDIRUV, QobiqTugma.tugma(true, "K"))
        assertEquals(QobiqTugma.Tugma.QIDIRUV, QobiqTugma.tugma(true, "k"))
        assertEquals(null, QobiqTugma.tugma(false, "K"))
        assertEquals(QobiqTugma.Tugma.YANGILASH, QobiqTugma.tugma(false, "F5"))
        assertEquals(null, QobiqTugma.tugma(true, "1"))
    }

    /** Same assertions as before; the rules moved to shared QobiqBoshTarkib (Android uses them too). */
    @Test fun qadash_va_oxirgi_ochilganlar() {
        val t = QobiqBoshTarkib
        assertEquals(listOf("o:1", "c:x"), t.pinAlmashtirish(listOf("o:1"), "c:x"))
        assertEquals(listOf("c:x"), t.pinAlmashtirish(listOf("o:1", "c:x"), "o:1"))
        val a = QobiqBoshTarkib.Oxirgi(t.ASBOB, "fakt", "Fakt"); val o = QobiqBoshTarkib.Oxirgi(t.OBYEKT, "5", "Maktab; 12 = «A»")
        val r = t.oxirgiQosh(t.oxirgiQosh(t.oxirgiQosh(emptyList(), a), o), a)
        assertEquals(listOf(a, o), r)
        assertEquals(r, t.och(t.kodla(r)))
        assertEquals(t.OXIRGI_MAX, (1..20).fold(emptyList<QobiqBoshTarkib.Oxirgi>()) { l, i -> t.oxirgiQosh(l, QobiqBoshTarkib.Oxirgi(t.ASBOB, "k$i", "n")) }.size)
        assertTrue(t.och(null).isEmpty())
        assertEquals(listOf("o:1", "c:x"), t.pinOch(t.pinKodla(listOf("o:1", "c:x"))))
    }
}
