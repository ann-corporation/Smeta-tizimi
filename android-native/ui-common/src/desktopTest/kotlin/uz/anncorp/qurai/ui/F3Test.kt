package uz.anncorp.qurai.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.AKesim
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.AUstama
import uz.anncorp.qurai.ui.asbob.AUstamali
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.asbob.F3Api
import uz.anncorp.qurai.ui.asbob.F3Ekran
import uz.anncorp.qurai.ui.asbob.F3Hisob
import uz.anncorp.qurai.ui.asbob.FQarz
import uz.anncorp.qurai.ui.asbob.FTolov
import uz.anncorp.qurai.ui.asbob.moliyaKalit
import uz.anncorp.qurai.ui.asbob.moliyaQoy
import uz.anncorp.qurai.ui.asbob.moliyaSana
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertTrue

// ---- shared by the tests of the four money screens (F3Test, VersiyaTest, KontragentTest, TaminotNazoratTest)

internal fun moliyaRepo(path: String): String = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

/** A device transport that answers from [javob] and remembers every call as «method path body». */
internal class MoliyaTr(val javob: (String, JsonObject?) -> String) : KTransport {
    val calls = mutableListOf<String>()
    override suspend fun call(path: String, method: String, body: JsonObject?): KRes {
        calls += "$method $path" + (body?.let { " $it" } ?: "")
        return KRes(200, Json.parseToJsonElement(javob(path, body)))
    }
}

internal fun moliyaCtx(tr: KTransport, keng: Boolean, ustama: ((AKesim) -> AUstamali)? = null) =
    AsbobCtx(tr, 7, { it }, { "2026-12-30" }, { "op-1" }, listOf(AObyekt(10, "Sinov obyekti")), 10, keng, openWeb = {}, ustama = ustama?.let { u -> AUstama { u } })

/** Phone (390x844) and wide window (1280x800), written to `build/asbob-ekran`. */
internal fun moliyaRasm(nom: String, ekran: @Composable (Boolean) -> Unit) {
    val papka = File("build/asbob-ekran").apply { mkdirs() }
    for (keng in listOf(false, true)) for (tun in listOf(true, false)) {
        val sahna = ImageComposeScene(if (keng) 1280 else 780, if (keng) 800 else 1688, Density(if (keng) 1f else 2f)) {
            QuraiTheme(tun, variantA = true) { androidx.compose.material3.Surface(color = Q.colors.bg) { ekran(keng) } }
        }
        try {
            repeat(8) { sahna.render(it * 200_000_000L); Thread.sleep(40) }
            val bayt = requireNotNull(sahna.render(3_000_000_000L).encodeToData(EncodedImageFormat.PNG)).bytes
            File(papka, "$nom-${if (keng) "keng" else "telefon"}-${if (tun) "tungi" else "yorug"}.png").writeBytes(bayt)
            assertTrue(bayt.size > 5_000, "$nom bo‘sh chizildi")
        } finally { sahna.close() }
    }
}

/** «F-3 sotuv»: calls pinned to the server list; the arithmetic repeats the site's own test numbers (nakopitelniy-svod.test.ts, sverka-1c.test.ts). */
class F3Test {
    private val svod = """{"ok":true,"natija":{"ok":true,"shartnomalar":[{"id":1,"raqam":"№ T-1","nom":"Sinov shartnomasi","asosiy":true,"holat":"faol","jami_nds_bilan":1000000,
        "obyektlar":[{"id":10,"nom":"Sinov obyekti"}],
        "ds":[{"id":2,"raqam":"2","sana":"2026-03-01","jami_nds_bilan":1500000},{"id":1,"raqam":"1","sana":"2026-02-01","jami_nds_bilan":1200000}],
        "f2":[{"akt_id":501,"obyekt_id":10,"oy":"2026-01-01","raqam":"F2-1","hujjat_jami":400000.10},{"akt_id":502,"obyekt_id":10,"oy":"2026-01-01","raqam":"F2-2","hujjat_jami":200000.20},
              {"akt_id":503,"obyekt_id":10,"oy":"2026-02-01","raqam":"F2-3","hujjat_jami":null}],
        "f3":[{"id":11,"manba":"sotuv","raqam":"1","sotuv_sana":"2025-12-20","sotuv_summa":300000.01,"nds_foiz":12,"holat":"imzolangan"},
              {"id":12,"manba":"sotuv","raqam":"1","sotuv_sana":"2026-02-10","sotuv_summa":1120000,"nds_foiz":12,"holat":"qoralama"},
              {"id":13,"manba":"sotuv","raqam":"2","sotuv_sana":"2026-02-10","sotuv_summa":0.99,"nds_foiz":null,"holat":"tayyor"},
              {"id":14,"manba":"f2","raqam":"F2-asosida","sotuv_sana":null,"sotuv_summa":null,"holat":"qoralama"}],
        "tolovlar":[{"id":21,"sana":"2025-12-01","summa":500000,"tur":"avans"},{"id":22,"sana":"2026-02-10","summa":700000.5,"tur":"tolov"},{"id":23,"sana":"2026-02-15","summa":100000,"tur":"qaytarim"}]}]}}"""
    private val moslash = """{"ok":true,"natija":{"ok":true,"shartnomalar":[{"id":1,"raqam":"7",
        "f2":[{"akt_id":1,"obyekt_id":10,"oy":"2025-02-01","raqam":"1","holat":"tasdiqlangan","hujjat_jami":100,"ustama":{"pryamye":100,"katsiz":10,"ustamali":130,"podval":{"itogo4":120,"nds":14.4,"vsego":134.4}}},
              {"akt_id":2,"obyekt_id":10,"oy":"2025-04-01","raqam":"2","holat":"tasdiqlangan","hujjat_jami":50,"ustama":null},
              {"akt_id":3,"obyekt_id":10,"oy":"2026-05-01","raqam":"3","holat":"qoralama","hujjat_jami":20,"ustama":null}],
        "f2_reestr":[{"id":9,"akt_id":2,"raqam":"2","obyekt_ish":"Bino A","davr":"04.2025","oy":null,"qqssiz":60,"qqs_bilan":67.2,"holat_matn":null,"forma3_id":null},
              {"id":10,"akt_id":null,"raqam":"37","obyekt_ish":"Sinov bino","davr":"01.05.2026 - 31.05.2026","oy":null,"qqssiz":100,"qqs_bilan":112,"holat_matn":null,"forma3_id":null}],
        "f3":[{"id":11,"raqam":"1","sotuv_sana":"2025-12-20","sotuv_summa":300000.01,"nds_foiz":12,"akt_ids":[1]},{"id":12,"raqam":"1","sotuv_sana":"2026-05-10","sotuv_summa":300,"nds_foiz":12,"akt_ids":[]}],
        "tolovlar":[]}]}}"""

    private fun tr(m: String = moslash) = MoliyaTr { _, b -> if ("sverka_moslash" in b.toString()) m else svod }
    private fun shartnoma() = runBlocking { (F3Api(tr(), 7).svod() as KOut.Ok).v.single() }
    private fun bog() = runBlocking { (F3Api(tr(), 7).moslash() as KOut.Ok).v.single() }

    @Test fun every_call_is_one_the_device_may_make() = runBlocking {
        val tr = tr()
        val a = F3Api(tr, 7)
        a.svod(); a.moslash()
        assertEquals(listOf("""POST /api/sb {"soro":"shartnoma_svod_v1","kompaniya_id":7}""", """POST /api/sb {"soro":"sverka_moslash_v1","kompaniya_id":7}"""), tr.calls)
        val sb = moliyaRepo("frontend/functions/api/sb.ts")
        listOf("shartnoma_svod_v1: 'kompaniya_actor'", "sverka_moslash_v1: 'kompaniya_actor'").forEach { assertTrue(it in sb, it) }
        assertTrue("'/api/sb': { POST: sbPost }" in moliyaRepo("frontend/functions/api/mobil/bff.ts"))
        assertTrue("NDS_SUKUT_FOIZ = 12" in moliyaRepo("frontend/src/lib/hisob-yadro/nds.ts"))
    }

    @Test fun totals_repeat_the_site_example() {
        val sh = shartnoma()
        val s = F3Hisob.svod(sh)
        assertEquals(150_000_000L, s.joriy)                       // the newest additional agreement
        assertEquals(142_000_100L, s.f3); assertEquals(110_000_050L, s.tolov); assertEquals(32_000_050L, s.qoldiq); assertEquals(60_000_030L, s.f2)
        assertEquals(1, s.f2Summasiz); assertEquals(2, s.imzosiz)
        assertEquals(listOf(60_000_030L, 60_000_030L), s.oylar.map { it.nakopitel })
        assertEquals(null, F3Hisob.svod(sh.copy(ds = emptyList(), jami = null)).joriy)
        val v = F3Hisob.sverka(sh)
        assertEquals(listOf("avans", "sotuv", "sotuv", "sotuv", "tolov", "qaytarim"), v.qatorlar.map { it.tur })
        assertEquals(32_000_050L, v.yakuniy); assertEquals(-10_000_000L, v.qatorlar.last().kredit)
    }

    @Test fun rounding_is_the_site_rounding() {
        assertEquals(30L, F3Hisob.tiyin(0.1 + 0.2)); assertEquals(101L, F3Hisob.tiyin(1.005)); assertEquals(-235L, F3Hisob.tiyin(-2.345)); assertEquals(0L, F3Hisob.tiyin(null))
        for (x in listOf(100L, 112L, 1L, 99_999_999L, 793_886_800L)) {
            val (siz, qqs) = F3Hisob.qqsAjrat(x, 12.0)
            assertEquals(x, siz + qqs); assertEquals(Math.round(x / 1.12), siz)
        }
        // A refund is subtracted whatever sign it was stored with.
        assertEquals(-3000L, F3Hisob.tolovTiyin(FTolov(1, "2026-01-01", 30.0, "qaytarim", null))); assertEquals(-3000L, F3Hisob.tolovTiyin(FTolov(1, "2026-01-01", -30.0, "qaytarim", null)))
        assertEquals("5", F3Hisob.raqam("№ №5"))
    }

    @Test fun f2_documents_repeat_the_site_example_and_unknown_stays_unknown() {
        val m = bog()
        val b = F3Hisob.birliklar(m).associateBy { it.kalit }
        assertEquals(14_560L, b.getValue("akt:1").asosiy)         // 134.4 + 10 + 10 x 0.12
        assertEquals(6_720L, b.getValue("akt:2").asosiy); assertEquals(6_000L, b.getValue("akt:2").ustamali); assertTrue(b.getValue("akt:2").reestrdan)
        assertEquals(null, b.getValue("akt:3").asosiy)
        assertEquals("2026-05", F3Hisob.davrOyi("01.05.2026 - 31.05.2026", null)); assertEquals("2025-04", b.getValue("akt:2").oy)
        assertEquals(11L, b.getValue("akt:1").forma3Id)
        val x = F3Hisob.boglanmaganlar(m).single()
        assertEquals(12L, x.f3.id)
        assertEquals(listOf("akt:2", "reestr:10"), x.nomzodlar.map { it.kalit })   // akt:3 is a draft, akt:1 is taken
        assertEquals(listOf("reestr:10"), x.taklif)
        assertEquals(listOf("1" to 2), F3Hisob.takrorlar(m))
    }

    /** The debt on the contract is the server's figure (`qarz_svod_v1`); a subcontract or an unknown figure is skipped, never 0. */
    @Test fun the_debt_comes_from_the_server() = runBlocking {
        val tr = MoliyaTr { _, _ -> """{"ok":true,"natija":{"ok":true,"qatorlar":[{"shartnoma_id":1,"yonalish":"debitor","f3_sotuv":1420001,"tolangan":1100000.5,"qarz":320000.5},
            {"shartnoma_id":2,"yonalish":"kreditor","f3_sotuv":null,"tolangan":10,"qarz":null}]}}""" }
        assertEquals(mapOf(1L to FQarz(1420001.0, 1100000.5, 320000.5)), (F3Api(tr, 7).qarzlar() as KOut.Ok).v)
        assertEquals(listOf("""POST /api/sb {"soro":"qarz_svod_v1","kompaniya_id":7}"""), tr.calls)
        assertTrue("qarz_svod_v1: 'kompaniya_actor'" in moliyaRepo("frontend/functions/api/sb.ts"))
    }

    @Test fun a_refused_or_broken_answer_is_never_an_empty_contract_list() = runBlocking {
        val rad = F3Api(KTransport { _, _, _ -> KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"TENANT_FORBIDDEN","error":"Ruxsat yo‘q"}""")) }, 7).svod()
        assertEquals(KFail.FORBIDDEN, (rad as KOut.Fail).kind)
        assertTrue(F3Api(MoliyaTr { _, _ -> """{"ok":true,"natija":{"ok":true}}""" }, 7).svod() is KOut.Fail)
    }

    @Test fun shared_text_helpers() {
        assertEquals("1 234,5", kbHajm(1234.5)); assertEquals("0,001", kbHajm(0.001)); assertEquals("—", kbHajm(null)); assertEquals("-2", kbHajm(-2.0)); assertEquals("12", kbHajm(12.4, 0))
        assertEquals("28.12.2026", moliyaSana("2026-12-28T10:00:00Z")); assertEquals("—", moliyaSana(null))
        assertEquals("3 ta: —", "{n} ta: {x}".moliyaQoy("n" to 3, "x" to null))
        // Site i18n/lotin-kirill.test.ts
        assertEquals(moliyaKalit("Ўзбекча"), moliyaKalit("O'zbekcha")); assertTrue(moliyaKalit("g'isht") in moliyaKalit("Ғишт териш ишлари")); assertTrue(moliyaKalit("ғишт") in moliyaKalit("G‘isht terish"))
    }

    @Test fun screen_is_drawn() {
        moliyaRasm("f3") { keng -> F3Ekran(moliyaCtx(tr(), keng)) }
    }
}
