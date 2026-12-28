package uz.anncorp.qurai.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.dala.ChegaraEkran
import uz.anncorp.qurai.ui.dala.DTomon
import uz.anncorp.qurai.ui.dala.SverkaEkran
import uz.anncorp.qurai.ui.dala.DKassaNatija
import uz.anncorp.qurai.ui.dala.DKassaYozuv
import uz.anncorp.qurai.ui.dala.DTaqdim
import uz.anncorp.qurai.ui.dala.DalaApi
import uz.anncorp.qurai.ui.dala.F2IzohEkran
import uz.anncorp.qurai.ui.dala.KassaEkran
import uz.anncorp.qurai.ui.dala.KeyingiQadamKarta
import uz.anncorp.qurai.ui.dala.ROL_SAVOLLARI
import uz.anncorp.qurai.ui.dala.rolSavollari
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** New screens: every request argument pinned against the server sources, and each screen drawn (390x844) with sample data to `build/dala-ekran`. */
class DalaTest {
    private fun repo(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    private val calls = mutableListOf<Triple<String, String, JsonObject?>>()
    private fun j(s: String) = Json.parseToJsonElement(s)
    private fun api(extra: ((String, JsonObject?) -> KRes?)? = null) = DalaApi(KTransport { path, method, body ->
        calls += Triple(path, method, body)
        extra?.invoke(path, body) ?: KRes(200, j(sample(path, body)))
    }, 7) { "op-1" }

    private fun sample(path: String, body: JsonObject?): String = when {
        "bolim=taqdimlar" in path -> """{"ok":true,"natija":[{"id":3,"manba_id":30,"manba_jadval":"t2_akt","raqam":"5","obyekt_nom":"Sinov obyekti","holat":"yuborilgan","qarshi_nom":"Sinov MChJ","aloqa_id":9}]}"""
        "bolim=taqdim" in path -> """{"ok":true,"natija":{"qatorlar":[{"akt_qator_id":11,"nom":"Beton quyish","birlik":"m3","hajm":12,"izoh_ochiq":1}]}}"""
        "bolim=izohlar" in path -> """{"ok":true,"natija":{"izohlar":[{"id":1,"manba_id":11,"matn":"Hajmni tekshiring","holat":"faol","meniki":false,"kompaniya_nom":"Sinov MChJ"}]}}"""
        "sverka_tomonlar" in body.toString() -> """{"ok":true,"natija":{"tomonlar":[{"kompaniya_id":12,"nom":"Sinov MChJ"}]}}"""
        "bux_sverka_v1" in body.toString() -> """{"ok":true,"natija":{"holat":"farq","yopilish_men":100,"yopilish_ular":80,"farq":20,"ogohlantirish":[],"qatorlar":[{"holat":"faqat_men","hujjat":"7","a_sana":"2026-02-01","a_summa":20,"farq":20}]}}"""
        "kompaniya-sozlama" in path -> """{"ok":true,"sozlamalar":{"taminot.narx_chegara":{"qiymat":{"narx_foiz":10}}}}"""
        path == "/api/ai-savol" -> """{"ok":true,"javob":"**2** ta ochiq zayavka."}"""
        "kassa_kitob" in body.toString() -> """{"ok":true,"natija":{"ok":true,"kassa_hisob":"5010","yopilish":1500000,"orderlar":[{"id":1,"tur":"kirim","raqam":1,"sana":"2026-12-28","summa":500000,"qarshi_hisob":"4010","asos":"Sinov asos","kontragent":"Sinov MChJ","holat":"faol"}]}}"""
        "bux_kontragent" in body.toString() -> """{"ok":true,"natija":{"qatorlar":[{"kontragent_id":4,"kontragent":"Sinov MChJ","kod":"4010","yopilish":750000},{"kontragent_id":5,"kontragent":"Boshqa","kod":"6010","yopilish":-10}]}}"""
        else -> """{"ok":true,"id":8}"""
    }

    @Test fun every_argument_matches_the_server() = runBlocking {
        val a = api()
        val bff = repo("frontend/functions/api/mobil/bff.ts")
        listOf("'taqdimlar'", "'taqdim'", "'izohlar'", "'qator_izoh'", "ai-savol", "sb-yoz", "kompaniya-sozlama").forEach { assertTrue(it in bff, it) }
        val tq = (a.taqdimlar() as KOut.Ok).v.single()
        assertEquals(DTaqdim(3, 30, "5", "Sinov obyekti", "yuborilgan", "Sinov MChJ", 9), tq)
        a.qatorlar(3); a.izohlar(tq); a.izohYoz(9, 11, " Javob ", 1); a.chegara(); a.savol("x", "uz")
        assertEquals("/api/tomon?bolim=taqdim&kompaniya_id=7&taqdim_id=3", calls[1].first)
        assertEquals("/api/tomon?bolim=izohlar&kompaniya_id=7&akt_id=30&aloqa_id=9", calls[2].first)
        assertEquals("""{"amal":"qator_izoh","kompaniya_id":7,"aloqa_id":9,"manba_jadval":"t2_akt_qator","manba_id":11,"matn":"Javob","ota_izoh_id":1,"operation_id":"op-1"}""", calls[3].third.toString())
        assertEquals("""{"savol":"x","kompaniya_id":7,"til":"uz"}""", calls[5].third.toString())

        val y = DKassaYozuv(false, "2026-12-28", 100.0, "6010", 4, "asos")
        val body = a.kassaBody(y, true, "op-2")
        val server = repo("frontend/functions/api/sb-yoz.ts")
        val qism = server.substringAfter("} else if (amal === 'bux_kassa_yoz_v1') {").substringBefore("} else if")
        body.keys.filter { it !in setOf("amal", "kompaniya_id", "operation_id") }.forEach { assertTrue("so.$it" in qism, it) }
        val sb = repo("frontend/functions/api/sb.ts")
        (a.kitobBody("2026-12-01", "2026-12-28").keys - setOf("soro", "kompaniya_id")).forEach { assertTrue("['$it', 'p_$it']" in sb, it) }
        listOf("bux_kassa_kitob_v1", "bux_kontragent_v1").forEach { assertTrue(it in sb, it) }

        val t = (a.taraflar("2026-12-01", "2026-12-28", true, "4010") as KOut.Ok).v
        assertEquals(750000.0, t.first().qarz); assertEquals(null, t.last().qarz)
    }

    @Test fun reconciliation_arguments_match_the_server() = runBlocking {
        val a = api()
        val sb = repo("frontend/functions/api/sb.ts")
        listOf("bux_sverka_v1:", "bux_sverka_tomonlar_v1:", "qarshi_kompaniya_id", "p_dan", "p_gacha").forEach { assertTrue(it in sb, it) }
        assertEquals("""{"soro":"bux_sverka_v1","kompaniya_id":7,"qarshi_kompaniya_id":12,"dan":"2026-01-01","gacha":"2026-12-28"}""", a.sverkaBody(12, "2026-01-01", "2026-12-28").toString())
        assertEquals(12L, (a.sverkaTomonlar() as KOut.Ok).v.single().id)
        val s = (a.sverka(12, "2026-01-01", "2026-12-28") as KOut.Ok).v
        assertEquals("farq", s.holat); assertEquals(null, s.qatorlar.single().ularda)
    }

    @Test fun cash_answers_never_look_saved_unless_the_server_says_so() = runBlocking {
        val y = DKassaYozuv(true, "2026-12-28", 100.0, "4010", null, "asos")
        suspend fun javob(s: String, status: Int = 200) = api { _, _ -> KRes(status, j(s)) }.kassaYoz(y, false, "op")
        assertTrue(javob("""{"ok":false,"code":"DUBLIKAT_OGOH"}""") is DKassaNatija.Tasdiq)
        assertTrue(javob("""{"ok":false,"code":"KASSA_MANFIY"}""") is DKassaNatija.Rad)
        assertTrue(javob("""{"ok":true}""", 500) is DKassaNatija.Rad)
        assertTrue(javob("""{"ok":true,"id":8}""") is DKassaNatija.Yozildi)
    }

    /** A question the server does not recognise would go to the paid model: each one must be in the server's own free-question tests. */
    @Test fun every_role_question_is_a_free_one() {
        val manba = repo("frontend/functions/api/ai-savol.rol.test.ts") + repo("frontend/src/lib/raqam-manba/tez-savol-yadro.ts")
        (ROL_SAVOLLARI.values.flatten() + rolSavollari("nomalum")).forEach { assertTrue("'$it'" in manba, it) }
    }

    private fun rasm(nom: String, ekran: @Composable () -> Unit) {
        val papka = File("build/dala-ekran").apply { mkdirs() }
        for (tun in listOf(true, false)) {
            val sahna = ImageComposeScene(780, 1688, Density(2f)) { QuraiTheme(tun, variantA = true) { androidx.compose.material3.Surface(color = uz.anncorp.qurai.ui.theme.Q.colors.bg) { ekran() } } }
            try {
                repeat(8) { sahna.render(it * 200_000_000L); Thread.sleep(40) }
                val bayt = requireNotNull(sahna.render(3_000_000_000L).encodeToData(EncodedImageFormat.PNG)).bytes
                File(papka, "$nom-${if (tun) "tungi" else "yorug"}.png").writeBytes(bayt)
                assertTrue(bayt.size > 5_000, "$nom bo‘sh chizildi")
            } finally { sahna.close() }
        }
    }

    @Test fun screens_are_drawn() {
        val t: (String) -> String = { it }
        rasm("f2-royxat") { F2IzohEkran(api(), t) }
        rasm("kassa") { KassaEkran(api(), "2026-12-28", t) { "op" } }
        rasm("chegara") { ChegaraEkran(api(), t) }
        rasm("f2-qatorlar") { F2IzohEkran(api(), t, DTaqdim(3, 30, "5", "Sinov obyekti", "yuborilgan", "Sinov MChJ", 9)) }
        rasm("sverka") { SverkaEkran(api(), "2026-12-28", t, DTomon(12, "Sinov MChJ")) }
        rasm("keyingi-qadam") { KeyingiQadamKarta(api(), "prorab", "uz", t) }
    }
}