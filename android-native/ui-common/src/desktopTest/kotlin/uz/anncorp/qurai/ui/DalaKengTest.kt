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
import uz.anncorp.qurai.ui.dala.DTaqdim
import uz.anncorp.qurai.ui.dala.DTomon
import uz.anncorp.qurai.ui.dala.DalaApi
import uz.anncorp.qurai.ui.dala.F2IzohEkran
import uz.anncorp.qurai.ui.dala.KassaEkran
import uz.anncorp.qurai.ui.dala.KeyingiQadamKarta
import uz.anncorp.qurai.ui.dala.SverkaEkran
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import java.util.Collections
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Resolving an F-2 remark (request pinned to the server) and the wide layout of the five `dala` screens. */
class DalaKengTest {
    private fun repo(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    private val calls = Collections.synchronizedList(mutableListOf<Triple<String, String, JsonObject?>>())
    private fun api(extra: ((JsonObject?) -> KRes?)? = null) = DalaApi(KTransport { path, method, body ->
        calls += Triple(path, method, body)
        extra?.invoke(body) ?: KRes(200, Json.parseToJsonElement(namuna(path, body.toString())))
    }, 7) { "op-1" }

    private val taqdim = DTaqdim(3, 30, "5", "Sinov obyekti", "yuborilgan", "Sinov MChJ", 9)

    private fun namuna(path: String, body: String): String = when {
        "bolim=taqdimlar" in path -> """{"ok":true,"natija":[{"id":3,"manba_id":30,"manba_jadval":"t2_akt","raqam":"5","obyekt_nom":"Sinov obyekti","holat":"yuborilgan","qarshi_nom":"Sinov MChJ","aloqa_id":9}]}"""
        "bolim=taqdim" in path -> """{"ok":true,"natija":{"qatorlar":[{"akt_qator_id":11,"nom":"Beton quyish","birlik":"m3","hajm":12,"izoh_ochiq":1},{"akt_qator_id":12,"nom":"Armatura","birlik":"t","hajm":null,"izoh_ochiq":0}]}}"""
        "bolim=izohlar" in path -> """{"ok":true,"izohlar":[{"id":1,"manba_id":11,"matn":"Hajmni tekshiring","holat":"faol","versiya":2,"meniki":false,"kompaniya_nom":"Sinov MChJ"},{"id":2,"manba_id":11,"ota_izoh_id":1,"matn":"Tekshirildi","holat":"faol","meniki":true}]}"""
        "sverka_tomonlar" in body -> """{"ok":true,"natija":{"tomonlar":[{"kompaniya_id":12,"nom":"Sinov MChJ"}]}}"""
        "bux_sverka_v1" in body -> """{"ok":true,"natija":{"holat":"farq","yopilish_men":100,"yopilish_ular":80,"farq":20,"ogohlantirish":[],"qatorlar":[{"holat":"mos","hujjat":"6","a_sana":"2026-01-15","a_summa":80,"b_summa":80,"farq":0},{"holat":"faqat_men","hujjat":"7","a_sana":"2026-02-01","a_summa":20,"farq":20}]}}"""
        "kompaniya-sozlama" in path -> """{"ok":true,"sozlamalar":{"taminot.narx_chegara":{"qiymat":{"narx_foiz":10}}}}"""
        path == "/api/ai-savol" -> """{"ok":true,"javob":"2 ta ochiq zayavka."}"""
        "kassa_kitob" in body -> """{"ok":true,"natija":{"kassa_hisob":"5010","yopilish":1500000,"orderlar":[{"id":1,"tur":"kirim","raqam":1,"sana":"2026-12-28","summa":500000,"qarshi_hisob":"4010","asos":"Sinov asos","kontragent":"Sinov MChJ","holat":"faol"}]}}"""
        "bux_kontragent" in body -> """{"ok":true,"natija":{"qatorlar":[{"kontragent_id":4,"kontragent":"Sinov MChJ","kod":"4010","yopilish":750000}]}}"""
        else -> """{"ok":true,"versiya":3}"""
    }

    @Test fun resolving_matches_the_server() = runBlocking<Unit> {
        val a = api()
        val i = (a.izohlar(taqdim) as KOut.Ok).v
        assertEquals(2L, i[0].versiya); assertNull(i[1].versiya)
        assertTrue(a.izohHal(1, 2, true) is KOut.Ok)
        assertEquals("/api/tomon" to "POST", calls.last().let { it.first to it.second })
        assertEquals("""{"amal":"qator_izoh_hal","kompaniya_id":7,"izoh_id":1,"versiya":2,"hal":true,"operation_id":"op-1"}""", calls.last().third.toString())
        assertTrue("'qator_izoh_hal'" in repo("frontend/functions/api/mobil/bff.ts").substringAfter("MOBIL_TOMON_YOZISH").substringBefore("]);"))
        val server = repo("frontend/functions/api/tomon.ts").substringAfter("case 'qator_izoh_hal':").substringBefore("case 'imzochi_saqla'")
        listOf("so.izoh_id", "so.versiya", "so.hal", "so.operation_id").forEach { assertTrue(it in server, it) }
        val eski = api { KRes(200, Json.parseToJsonElement("""{"ok":false,"code":"VERSIYA_ESKI"}""")) }.izohHal(1, 1, true)
        assertEquals("VERSIYA_ESKI", (eski as KOut.Fail).code)
    }

    private fun rasm(nom: String, ekran: @Composable () -> Unit) {
        val papka = File("build/asbob-ekran").apply { mkdirs() }
        for (tun in listOf(true, false)) {
            val sahna = ImageComposeScene(1280, 800, Density(1f)) { QuraiTheme(tun, variantA = true) { androidx.compose.material3.Surface(color = uz.anncorp.qurai.ui.theme.Q.colors.bg) { ekran() } } }
            try {
                repeat(8) { sahna.render(it * 200_000_000L); Thread.sleep(40) }
                val bayt = requireNotNull(sahna.render(3_000_000_000L).encodeToData(EncodedImageFormat.PNG)).bytes
                File(papka, "$nom-keng-${if (tun) "tungi" else "yorug"}.png").writeBytes(bayt)
                assertTrue(bayt.size > 5_000, "$nom bo‘sh chizildi")
            } finally { sahna.close() }
        }
    }

    @Test fun wide_screens_are_drawn() {
        val t: (String) -> String = { it }
        rasm("dala-f2-izoh") { F2IzohEkran(api(), t, taqdim, keng = true) }
        rasm("dala-f2-bosh") { F2IzohEkran(api(), t, keng = true) }
        rasm("dala-kassa") { KassaEkran(api(), "2026-12-28", t, keng = true) { "op" } }
        rasm("dala-chegara") { ChegaraEkran(api(), t, keng = true) }
        rasm("dala-sverka") { SverkaEkran(api(), "2026-12-28", t, DTomon(12, "Sinov MChJ"), keng = true) }
        rasm("dala-keyingi-qadam") { KeyingiQadamKarta(api(), "prorab", "uz", t, keng = true) }
    }
}
