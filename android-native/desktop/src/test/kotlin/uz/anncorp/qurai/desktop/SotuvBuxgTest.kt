@file:OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)

package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.isFocused
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.withKeyDown
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import java.io.File
import java.time.LocalDate
import java.util.Collections
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import uz.anncorp.qurai.ui.svod.SvodDsForma
import uz.anncorp.qurai.ui.svod.SvodYozCtx
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.common.Obj

/** «Uy sotish» and «Buxgalteriya»: requests pinned to the server sources, unknown stays unknown, the site's own totals, and every tab drawn over synthetic answers. */
class SotuvBuxgTest {
    @get:Rule val ui = createComposeRule()

    private fun repo(path: String): String = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()
    private fun o(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    // ---------------- requests

    @Test fun sorovlar_serverga_mos() {
        val d = Davr("2026-12-01", "2026-12-30")
        val hammasi = mapOf(
            sotuvBody("sotuv_panel_v1", 7) to """{"soro":"sotuv_panel_v1","kompaniya_id":7}""",
            sotuvBody("sotuv_shaxmatka_v1", 7, "obyekt_id" to 5L) to """{"soro":"sotuv_shaxmatka_v1","kompaniya_id":7,"obyekt_id":5}""",
            sotuvBody("sotuv_bitim_v1", 7, "bitim_id" to 9L) to """{"soro":"sotuv_bitim_v1","kompaniya_id":7,"bitim_id":9}""",
            bitimlarBody(7, "", false) to """{"soro":"sotuv_bitimlar_v1","kompaniya_id":7,"filtr":{}}""",
            bitimlarBody(7, " 90 ", true) to """{"soro":"sotuv_bitimlar_v1","kompaniya_id":7,"filtr":{"qidiruv":"90","yopilganlar":true}}""",
            mijozlarBody(7, "") to """{"soro":"sotuv_mijozlar_v1","kompaniya_id":7}""",
            mijozlarBody(7, "Sinov") to """{"soro":"sotuv_mijozlar_v1","kompaniya_id":7,"qidiruv":"Sinov"}""",
            buxBody("bux_holat_v1", 7) to """{"soro":"bux_holat_v1","kompaniya_id":7}""",
            buxBody("bux_osv_v1", 7, d) to """{"soro":"bux_osv_v1","kompaniya_id":7,"dan":"2026-12-01","gacha":"2026-12-30"}""",
            buxBody("bux_jurnal_v1", 7, d, hisob = "5110", limit = 500) to """{"soro":"bux_jurnal_v1","kompaniya_id":7,"dan":"2026-12-01","gacha":"2026-12-30","hisob":"5110","limit":500}""",
            buxBody("bux_kontragent_v1", 7, d, kontragentId = 4) to """{"soro":"bux_kontragent_v1","kompaniya_id":7,"dan":"2026-12-01","gacha":"2026-12-30","kontragent_id":4}""",
        )
        hammasi.forEach { (b, s) -> assertEquals(s, b.toString()) }
        val sb = repo("frontend/functions/api/sb.ts")
        val nomlar = hammasi.keys.map { it.getValue("soro").jsonPrimitive.content }.toSet() + setOf("bux_kassa_kitob_v1", "bux_sverka_v1", "bux_sverka_tomonlar_v1")
        nomlar.forEach { assertTrue(it, "$it: 'kompaniya_actor'" in sb) }
        listOf("['dan', 'p_dan']", "['gacha', 'p_gacha']", "['kontragent_id', 'p_kontragent_id']", "q.set('p_hisob', hisob)", "n > 2000", "sx.qidiruv", "['bosqich', 'qidiruv']", ".yopilganlar === true", "'obyekt_id' : 'bitim_id'")
            .forEach { assertTrue(it, it in sb) }
        assertTrue("'/api/sb': { POST: sbPost }" in repo("frontend/functions/api/mobil/bff.ts"))
    }

    @Test fun rad_javobi_bosh_royxat_emas() {
        fun j(s: String) = sbJavob(ApiResult(200, Json.parseToJsonElement(s)))
        assertEquals(200, j("""{"ok":true,"natija":{"ok":true,"bitimlar":[]}}""").status)
        assertEquals(422 to "OBYEKT_NOT_FOUND", j("""{"ok":true,"natija":{"ok":false,"code":"OBYEKT_NOT_FOUND"}}""").let { it.status to it.code })
        assertEquals(403, j("""{"ok":false,"code":"PERMISSION_DENIED"}""").status)
        assertEquals("So'rov bajarilmadi (400)", j("""{"ok":false,"error":"So'rov bajarilmadi (400)"}""").code)
        assertEquals(0, sbJavob(ApiResult(0, null, "NETWORK")).status)
    }

    // ---------------- parsing and the site's own totals

    @Test fun nomalum_nol_emas() {
        val sh = uyShaxmatka(o("""{"birliklar":[{"id":1,"raqam":"1","holat":"bosh","narx_m2":null,"narx_jami":null}],"hisob":{"jami":1,"qiymat_bosh":null}}"""))!!
        assertNull(sh.birliklar.single().narxJami); assertNull(sh.birliklar.single().maydon); assertNull(sh.birliklar.single().bitimId)
        assertEquals(Tx.dash, ixcham(null)); assertEquals("0", ixcham(0.0))
        assertNull(uyShaxmatka(o("""{"hisob":{}}"""))); assertNull(uyKarta(o("""{"bitim":{"id":1}}"""))); assertNull(uyPanel(o("{}")))
        assertNull(buxHolat(o("{}"))); assertNull(buxOsv(o("{}"))); assertNull(buxJurnal(o("{}"))); assertNull(buxKassa(o("""{"kunlar":[]}""")))
        assertNull(pulQoldigi(buxOsv(o("""{"qatorlar":[{"kod":"4010","yopilish":5}]}"""))!!))
        val q = buxQarzlar(buxKontragent(o("""{"qatorlar":[{"kontragent_id":1,"kod":"4310","yopilish":3}]}"""))!!.qatorlar)
        assertNull(q.debitor); assertNull(q.yetkazuvchi); assertEquals(0.0, q.kreditor!!, 0.0); assertEquals(3.0, q.boshqaDebet.single().second, 0.0)
    }

    /** `lib/raqam-manba/tort-raqam.ts` (pulQoldigi, yetkazuvchiQarzi) and `HisobKitob.tsx`: debit and credit balances are never netted. */
    @Test fun jamilar_sayt_bilan_bir_xil() {
        assertEquals(1_250_000.1, pulQoldigi(buxOsv(o(NATIJA.getValue("bux_osv_v1")))!!)!!, 0.0)
        val k = buxKontragent(o(NATIJA.getValue("bux_kontragent_v1")))!!.qatorlar
        val q = buxQarzlar(k)
        assertEquals(750_000.0, q.debitor!!, 0.0); assertEquals(400_000.0, q.yetkazuvchi!!, 0.0); assertEquals(450_000.0, q.kreditor!!, 0.0)
        assertEquals(listOf("4310" to 20_000.0), q.boshqaDebet.map { it.first.kod to it.second })
        val g = buxGuruhla(k)
        assertEquals(listOf(5L, 4L, null), g.map { it.id })
        assertEquals(750_000.0 to 50_000.0, g[1].let { it.debitor to it.kreditor })
        assertEquals(listOf(4L), buxGuruhla(k, " 301 ").map { it.id })
        val h = listOf(BuxHujjat("2026-12-02", "4010", "forma3", "1", null, 100.1, 0.0), BuxHujjat("2026-12-03", "4010", "tolov", "2", null, 0.0, 100.3), BuxHujjat("2026-12-04", "4010", "tolov", "3", null, null, 1.0))
        assertEquals(listOf(110.1, 9.8, null), yurmaSaldo(10.0, h).map { it.second })
        assertEquals(listOf(null, null, null), yurmaSaldo(null, h).map { it.second })
        val sayt = repo("frontend/src/lib/raqam-manba/tort-raqam.ts")
        assertTrue("const PUL = /^5[012]/;" in sayt && "x.kod === '6010'" in sayt)
        assertTrue("q.kod === '4010' && q.yopilish > 0" in repo("frontend/src/admin/buxgalteriya/HisobKitob.tsx"))
    }

    @Test fun shaxmatka_va_filtr() {
        val b = uyShaxmatka(o(NATIJA.getValue("sotuv_shaxmatka_v1")))!!.birliklar
        val (qavat, podyezd) = shaxmatkaTuz(b)
        assertEquals(listOf(2, 1), qavat); assertEquals(listOf(1, 2), podyezd.map { it.raqam }); assertEquals(3, podyezd[0].ustunlar)
        assertEquals(listOf("2", "3", "10"), podyezd[0].qavatlar.getValue(1).map { it.raqam })
        assertEquals(listOf("1-02-3", "1-10-1", "2"), listOf("2", "1-10-1", "1-02-3").sortedBy { RaqamKalit(it) })
        assertEquals(listOf(4L), b.filter(UyFiltr(xonalar = setOf(4))::mos).map { it.id })                         // 5 rooms = «4+»
        assertEquals(listOf(1L, 5L), b.filter(UyFiltr(holatlar = setOf("bosh"))::mos).map { it.id })
        assertEquals(listOf(1L), b.filter(UyFiltr(holatlar = setOf("bosh"), narxDan = 1.0)::mos).map { it.id })    // unit 5 has no price: not in a price range
        assertEquals("1.25 mlrd", ixcham(1_250_000_000.0)); assertEquals("640 mln", ixcham(640_000_000.0)); assertEquals("5.2 mln", ixcham(5_150_000.0))
        val g = uyKarta(o(NATIJA.getValue("sotuv_bitim_v1")))!!
        assertEquals(listOf(3, 2, 1, 4), grafikTartib(g.grafik).map { it.n })
        assertEquals("77", g.tolovlar.first().hujjat); assertTrue(g.tolovlar.last().bekor)
    }

    @Test fun csv_ustun_va_qatorlar() {
        val s = csvMatn(listOf("a;b" to 1.5), listOf(uz.anncorp.qurai.ui.components.QCol("Nomi", 10.dp) { it.first }, uz.anncorp.qurai.ui.components.QCol("Summa", 10.dp, true) { it.second.toString() }))
        assertEquals("\uFEFFNomi;Summa\r\n\"a;b\";1.5", s)
    }

    // ---------------- screens

    private val sorovlar: MutableList<JsonObject> = Collections.synchronizedList(mutableListOf())
    private val oqi: SbOqi = { b ->
        sorovlar += b
        val n = NATIJA[b.getValue("soro").jsonPrimitive.content]
        if (n == null) ApiResult(200, Json.parseToJsonElement("""{"ok":false,"error":"ochiq emas"}""")) else ApiResult(200, Json.parseToJsonElement("""{"ok":true,"natija":$n}"""))
    }

    private fun ctx(): Ctx {
        val sv = Services("http://127.0.0.1:9").also { it.enterDemo() }
        val ob = Obj(5, "Sinov korpus A", null, null, null, null)
        return Ctx(sv, Repo(sv), SessionUser(1L, "demo@example.test", "admin", offline = false), Workplace(7L, "Sinov MChJ", "pudratchi", "boss"), listOf(ob), null, 0)
    }

    private fun kut(matn: String) {
        repeat(100) {
            ui.mainClock.advanceTimeBy(100)
            if (bor(matn)) return
            Thread.sleep(20)
        }
        throw AssertionError("ekranda yo'q: $matn")
    }
    private fun bor(matn: String): Boolean = ui.onAllNodesWithText(matn, substring = true, useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()
    private fun bos(matn: String) { kut(matn); ui.onAllNodesWithText(matn, substring = true, useUnmergedTree = true).onFirst().performClick() }

    private fun korsat(ekran: @Composable () -> Unit) {
        ui.mainClock.autoAdvance = false
        ui.setContent { QuraiTheme(false, variantA = true) { ekran() } }
    }

    @Test fun birlik_kartasidan_bitim_ochiladi_va_pasport_korinmaydi() {
        val c = ctx()
        korsat { SotuvEkran(c, oqi) }
        kut("Podyezd 2")
        bos("5.2 mln")
        kut("Birlik 3")
        bos("Bitimni ochish")
        kut("Bitim №9"); kut("Sinov Mijoz")
        assertTrue(sorovlar.any { it.toString() == """{"soro":"sotuv_bitim_v1","kompaniya_id":7,"bitim_id":9}""" })
        assertTrue("pasport ekranda", !bor("AA0000000"))
    }

    @Test fun jurnal_tanlangan_davr_bilan_oqiladi() {
        val c = ctx()
        korsat { BuxgEkran(c, oqi, bugun = LocalDate.of(2026, 12, 30)) }
        kut("Kassa va bank qoldig‘i")
        bos("Provodkalar jurnali")
        kut("Sinov asos")
        assertTrue(sorovlar.any { it.toString() == """{"soro":"bux_jurnal_v1","kompaniya_id":7,"dan":"2026-12-01","gacha":"2026-12-30","limit":500}""" })
        assertTrue(sorovlar.none { it.getValue("kompaniya_id").jsonPrimitive.content != "7" })
    }

    @Test fun buxgalteriya_boshlanmagan() {
        val c = ctx()
        korsat { BuxgEkran(c, { ApiResult(200, Json.parseToJsonElement("""{"ok":true,"natija":{"ok":true,"boshlangan":false,"hisoblar":[]}}""")) }) }
        kut("Buxgalteriya hali yoqilmagan")
        assertTrue(!bor("Davr: dan"))
    }

    private fun rasm(nom: String, ekran: @Composable () -> Unit) {
        val papka = File("build/sotuv-buxg-ekran").apply { mkdirs() }
        for (tun in listOf(true, false)) {
            val sahna = ImageComposeScene(1280, 800, Density(1f)) { QuraiTheme(tun, variantA = true) { Box(Modifier.fillMaxSize().padding(12.dp)) { ekran() } } }
            try {
                repeat(10) { sahna.render(it * 200_000_000L); Thread.sleep(40) }
                val bayt = requireNotNull(sahna.render(3_000_000_000L).encodeToData(EncodedImageFormat.PNG)).bytes
                File(papka, "$nom-${if (tun) "tungi" else "yorug"}.png").writeBytes(bayt)
                assertTrue("$nom bo'sh chizildi", bayt.size > 5_000)
            } finally { sahna.close() }
        }
    }

    @Test fun hamma_bolim_chiziladi() {
        val c = ctx()
        SotuvTab.entries.forEach { t -> rasm("sotuv-${t.name.lowercase()}") { SotuvEkran(c, oqi, t) } }
        rasm("sotuv-bitim-karta") { SotuvEkran(c, oqi, SotuvTab.Tolov, boshBitim = 9L) }
        BuxTab.entries.forEach { t -> rasm("bux-${t.name.lowercase()}") { BuxgEkran(c, oqi, t, LocalDate.of(2026, 12, 30)) } }
        val bor = sorovlar.map { it.getValue("soro").jsonPrimitive.content }.toSet()
        assertEquals(NATIJA.keys, bor.intersect(NATIJA.keys))
    }

    // ---------------- Ctrl+S on the contract forms

    private fun dsForma(xato: String?, saqla: () -> Unit) {
        val x = SvodYozCtx({ it }, emptyList(), emptyList(), { emptyList() }, { _, _ -> true }, { null }, { xato }, { saqla(); null })
        ui.setContent { QuraiTheme(false, variantA = true) { SvodDsForma("№ 1", x, {}, {}) } }
        ui.onAllNodes(hasSetTextAction()).onFirst().performClick()
        ui.waitForIdle()
        ui.onNode(isFocused()).performKeyInput { withKeyDown(Key.CtrlLeft) { pressKey(Key.S) } }
        ui.waitForIdle()
    }

    @Test fun svod_ctrl_s_saqlaydi() { var n = 0; dsForma(null) { n++ }; assertEquals(1, n) }

    @Test fun svod_ctrl_s_xato_bolsa_saqlamaydi() { var n = 0; dsForma("Sana kerak") { n++ }; assertEquals(0, n) }

    // ---------------- texts

    @Test fun matnlar_tarjima_qilingan() {
        val kod = File("src/main/kotlin/uz/anncorp/qurai/desktop/SotuvBuxg.kt").readText()
        val kalit = (
            Regex("""\bst\("([^"$]+)"""").findAll(kod).map { it.groupValues[1] } +
                Regex("""\bst\(if \([^)]*\) "([^"]+)" else "([^"]+)"""").findAll(kod).flatMap { it.groupValues.drop(1) } +
                Regex("""(?:_NOM|_TURI|_TUR|_MANBA) = (?:linkedM|m)apOf\(([^)]*(?:\([^)]*\)[^)]*)*)\)\n""").findAll(kod).flatMap { m -> Regex("""to "([^"]+)"""").findAll(m.groupValues[1]).map { it.groupValues[1] } } +
                SotuvTab.entries.map { it.nom } + BuxTab.entries.map { it.nom }
            ).toSet()
        assertTrue("${kalit.size}", kalit.size > 150 && "Amortizatsiya" in kalit && "Yo‘q" in kalit)
        for (l in listOf(Lang.Ru, Lang.En)) assertEquals(l.code, emptyList<String>(), kalit.filterNot { SiteI18n.has(it, l) })
    }

    private companion object {
        /** One synthetic answer per named read. */
        val NATIJA = mapOf(
            "sotuv_panel_v1" to """{"ok":true,"zaxira":{"jami":6,"bosh":2,"bron":1,"sotilgan":1,"qiymat_bosh":640000000},"sotuv":{"soni":1,"summa":5150000},"tushum":1000000,
              "qarz":{"muddati_otgan":300000,"k0_30":100000,"k31_90":200000,"k90":0,"kelajak":3850000},"kechikkanlar":[{"bitim_id":9,"mijoz":"Sinov Mijoz","telefon":"998900000000","qarz":300000,"kun":45}],
              "prognoz":[{"oy":"2027-01","summa":500000}],"binolar":[{"obyekt_id":5,"nom":"Sinov korpus A","jami":6}]}""",
            "sotuv_shaxmatka_v1" to """{"ok":true,"hisob":{"jami":6,"bosh":2,"bron":1,"sotilgan":1,"zaxira":1,"sotuvda_emas":1,"maydon_bosh":114.5,"qiymat_bosh":640000000,"narxsiz_soni":1},"birliklar":[
              {"id":1,"podyezd":1,"qavat":1,"raqam":"10","xona_soni":2,"maydon":60.2,"narx_m2":10000000,"narx_jami":640000000,"valyuta":"UZS","holat":"bosh"},
              {"id":2,"podyezd":1,"qavat":1,"raqam":"2","xona_soni":1,"maydon":40,"narx_jami":5000000,"valyuta":"UZS","holat":"bron","bron_tugaydi":"2026-12-31T10:00:00+00:00"},
              {"id":3,"podyezd":1,"qavat":1,"raqam":"3","xona_soni":3,"maydon":70,"narx_jami":5150000,"valyuta":"UZS","holat":"sotilgan","bitim_id":9,"mijoz":"Sinov Mijoz"},
              {"id":4,"podyezd":2,"qavat":2,"raqam":"15","xona_soni":5,"maydon":120,"holat":"zaxira"},
              {"id":5,"podyezd":2,"qavat":1,"raqam":"11","xona_soni":2,"maydon":54.3,"narx_jami":null,"holat":"bosh"},
              {"id":6,"podyezd":2,"qavat":1,"raqam":"12","holat":"sotuvda_emas"}]}""",
            "sotuv_bitimlar_v1" to """{"ok":true,"bitimlar":[{"id":9,"bosqich":"shartnoma","mijoz":"Sinov Mijoz","telefon":"998900000000","manba":"telegram","birlik":{"raqam":"3","xona_soni":3,"maydon":70},"summa":5150000,
              "valyuta":"UZS","tolov_turi":"muddatli","keyingi_aloqa":"2026-01-05T09:00:00+00:00","yangilandi":"2026-12-20T09:00:00+00:00"},{"id":10,"bosqich":"lid","mijoz":"Ikkinchi Sinov","telefon":"","summa":null,"valyuta":"UZS"}]}""",
            "sotuv_mijozlar_v1" to """{"ok":true,"mijozlar":[{"id":1,"fio":"Sinov Mijoz","telefon":"998900000000","manba":"olx","bitim_soni":1,"rozilik":true,"yaratildi":"2026-12-01T09:00:00+00:00"}]}""",
            "sotuv_bitim_v1" to """{"ok":true,"bitim":{"id":9,"bosqich":"shartnoma","valyuta":"UZS","tolov_turi":"muddatli","shartnoma_raqam":"S-1","shartnoma_sana":"2026-10-01","manba":"telegram"},
              "mijoz":{"id":1,"fio":"Sinov Mijoz","telefon":"998900000000","pasport":"AA0000000"},"birlik":{"id":3,"raqam":"3","qavat":1,"xona_soni":3,"maydon":70,"narx_jami":5150000,"valyuta":"UZS"},
              "grafik":[{"id":1,"n":1,"sana":"2026-10-01","summa":1000000,"tolangan":1000000,"qoldiq":0},{"id":2,"n":2,"sana":"2026-12-01","summa":100000,"tolangan":0,"qoldiq":100000,"kechikkan_kun":15},
              {"id":3,"n":3,"sana":"2026-11-15","summa":200000,"tolangan":0,"qoldiq":200000,"kechikkan_kun":45},{"id":4,"n":4,"sana":"2027-02-01","summa":3850000,"tolangan":0,"qoldiq":3850000}],
              "tolovlar":[{"id":1,"sana":"2026-10-01","summa":1000000,"tur":"tolov","usul":"bank","hujjat_raqam":"77","holat":"faol"},{"id":2,"sana":"2026-10-02","summa":5000,"tur":"qaytarim","usul":"naqd","holat":"bekor"}],
              "jami":{"summa":5150000,"tolandi":1000000,"qoldiq":4150000,"muddati_otgan":300000}}""",
            "bux_holat_v1" to """{"ok":true,"boshlangan":true,"hisoblar":[{"kod":"4010","nom_uz":"Buyurtmachilar qarzi","nom_ru":"Счета к получению"},{"kod":"5110","nom_uz":"Hisob raqam","nom_ru":"Расчётный счёт"}]}""",
            "bux_osv_v1" to """{"ok":true,"jami_dt":900000,"jami_kt":900000,"qatorlar":[{"kod":"4010","nom_uz":"Buyurtmachilar qarzi","ochilish":100,"dt":900000,"kt":0,"yopilish":900100},
              {"kod":"5010","nom_uz":"Kassa","ochilish":0,"dt":0,"kt":0,"yopilish":250000.1},{"kod":"5110","nom_uz":"Hisob raqam","ochilish":0,"dt":0,"kt":0,"yopilish":1000000},{"kod":"6010","nom_uz":"Yetkazuvchilar","ochilish":-1,"dt":0,"kt":900000,"yopilish":-900001}]}""",
            "bux_jurnal_v1" to """{"ok":true,"jami":900,"limit":500,"qatorlar":[{"id":2,"sana":"2026-12-10","dt":"5110","kt":"4010","summa":500000,"kontragent":"Sinov MChJ","shartnoma_raqam":"S-1","manba_tur":"tolov","tur":"avto","izoh":"Sinov asos"},
              {"id":1,"sana":"2026-12-01","dt":"2010","kt":"6010","summa":1000,"manba_tur":"qolda","tur":"qolda"},{"id":3,"sana":"2026-12-11","dt":"6010","kt":"2010","summa":1000,"manba_tur":"qolda","tur":"storno","storno_id":1}]}""",
            "bux_kontragent_v1" to """{"ok":true,"qatorlar":[{"kontragent_id":4,"kontragent":"Sinov MChJ","inn":"301000000","kod":"4010","nom_uz":"Buyurtmachilar qarzi","ochilish":100,"dt":900000,"kt":150100,"yopilish":750000},
              {"kontragent_id":4,"kontragent":"Sinov MChJ","inn":"301000000","kod":"6310","nom_uz":"Olingan avans","ochilish":0,"dt":0,"kt":50000,"yopilish":-50000},
              {"kontragent_id":5,"kontragent":"Boshqa Sinov MChJ","inn":"302000000","kod":"6010","nom_uz":"Yetkazuvchilar","ochilish":0,"dt":0,"kt":400000,"yopilish":-400000},
              {"kontragent_id":null,"kontragent":null,"kod":"4310","nom_uz":"Berilgan avans","ochilish":0,"dt":20000,"kt":0,"yopilish":20000}],
              "hujjatlar":[{"sana":"2026-12-10","hisob":"4010","manba_tur":"forma3","hujjat":"F-3 №1","dt":900000,"kt":0}]}""",
            "bux_kassa_kitob_v1" to """{"ok":true,"kassa_hisob":"5010","ochilish":0,"yopilish":250000.1,"kunlar":[{"sana":"2026-12-28","kirim":250000.1,"chiqim":0,"qoldiq":250000.1}],
              "orderlar":[{"id":1,"tur":"kirim","yil":2026,"raqam":1,"sana":"2026-12-28","summa":250000.1,"qarshi_hisob":"4010","asos":"Sinov asos","kontragent":"Sinov MChJ","holat":"faol"}]}""",
            "bux_sverka_tomonlar_v1" to """{"ok":true,"tomonlar":[{"kompaniya_id":12,"nom":"Sinov MChJ"}]}""",
        )
    }
}
