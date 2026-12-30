package uz.anncorp.qurai.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.asbob.KoNatija
import uz.anncorp.qurai.ui.asbob.KoQator
import uz.anncorp.qurai.ui.asbob.KoYozuv
import uz.anncorp.qurai.ui.asbob.KochirishApi
import uz.anncorp.qurai.ui.asbob.KochirishEkran
import uz.anncorp.qurai.ui.asbob.koMiqdor
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.asbob.koXatoMatni
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Object-to-object transfer: every request pinned against the server sources, refusals never look saved, the screen drawn for the phone and the wide window. */
class KochirishTest {
    private fun repo(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    private val calls = mutableListOf<Pair<String, JsonObject?>>()
    private fun transport(javob: ((JsonObject?) -> KRes?)? = null) = KTransport { path, _, body ->
        calls += path to body
        javob?.invoke(body) ?: KRes(200, Json.parseToJsonElement(namuna(body.toString())))
    }

    private fun namuna(body: String): String = when {
        "t2_sklad_qoldiq" in body -> """{"ok":true,"toliq":true,"qatorlar":[
            {"id":1,"obyekt_id":1,"nomi":"Sement M400","birligi":"t","qoldiq":12.5},{"id":2,"obyekt_id":1,"nomi":"Armatura 12","birligi":"t","qoldiq":0},
            {"id":3,"obyekt_id":1,"nomi":"Belgisiz","birligi":"dona","qoldiq":null},{"id":4,"obyekt_id":1,"nomi":"Gʻisht","birligi":null,"qoldiq":4000}]}"""
        "kochirish_royxat" in body -> """{"ok":true,"jami":2,"qatorlar":[
            {"id":5,"raqam":2,"sana":"2026-12-28","holat":"yozildi","sabab":"Ish boshlandi","bekor_sabab":null,"beruvchi_id":1,"beruvchi":"Sinov A","qabul_id":2,"qabul":"Sinov B","materiallar":[{"nomi":"Sement M400","birligi":"t","miqdor":2.5}]},
            {"id":4,"raqam":1,"sana":"2026-12-20","holat":"bekor","sabab":"Xato","bekor_sabab":"Boshqa obyekt","beruvchi_id":2,"beruvchi":"Sinov B","qabul_id":1,"qabul":"Sinov A","materiallar":[{"nomi":"Armatura 12","birligi":"t","miqdor":null}]}]}"""
        "kochirish_yoz" in body -> """{"ok":true,"takror":false,"kochirish_id":6,"raqam":3,"holat":"yozildi"}"""
        else -> """{"ok":true,"takror":false,"kochirish_id":5,"raqam":2,"holat":"bekor"}"""
    }

    private val yozuv = KoYozuv(1, 2, "2026-12-28", " Ish boshlandi ", listOf(KoQator("Sement M400", "t", "2.5"), KoQator("Gʻisht", null, "10")))

    @Test fun requests_are_the_site_ones_and_the_gateway_allows_them() = runBlocking<Unit> {
        val a = KochirishApi(transport(), 7) { "op-1" }
        assertEquals("""{"jadval":"t2_sklad_qoldiq","filtr":"kompaniya_id=eq.7","limit":5000}""", a.qoldiqBody().toString())
        assertEquals("""{"amal":"kochirish_royxat","kompaniya_id":7}""", a.royxatBody().toString())
        assertEquals(
            """{"amal":"kochirish_yoz","kompaniya_id":7,"beruvchi_obyekt_id":1,"qabul_obyekt_id":2,"sana":"2026-12-28","sabab":"Ish boshlandi",""" +
                """"qatorlar":[{"nomi":"Sement M400","birligi":"t","miqdor":"2.5"},{"nomi":"Gʻisht","birligi":null,"miqdor":"10"}],"operation_id":"op-2"}""",
            a.yozBody(yozuv, "op-2").toString(),
        )
        assertEquals("""{"amal":"kochirish_bekor","kompaniya_id":7,"kochirish_id":5,"sabab":"Xato"}""", a.bekorBody(5, " Xato ").toString())

        val bff = repo("frontend/functions/api/mobil/bff.ts").substringAfter("MOBIL_OMBOR_AMAL").substringBefore("]);")
        listOf("'kochirish_royxat'", "'kochirish_yoz'", "'kochirish_bekor'").forEach { assertTrue(it in bff, it) }
        val server = repo("frontend/functions/api/ombor-buyruq.ts").substringAfter("async function kochirish(").substringBefore("export const onRequestPost")
        (a.yozBody(yozuv, "x").keys + a.bekorBody(1, "x").keys - "amal").forEach { assertTrue("b.$it" in server, it) }
        assertTrue("jadval: 't2_sklad_qoldiq', filtr: 'kompaniya_id=eq.' + kompaniyaId, limit: 5000" in repo("frontend/src/api/supabase.ts"))
        assertTrue("'t2_sklad_qoldiq'" in repo("frontend/functions/api/sb.ts"))

        a.qoldiqlar(); a.royxat(); a.yoz(yozuv, "op-3"); a.bekor(5, "Xato")
        assertEquals(listOf("/api/sb", "/api/ombor-buyruq", "/api/ombor-buyruq", "/api/ombor-buyruq"), calls.map { it.first })
    }

    @Test fun unknown_balance_is_not_zero_and_not_offered() = runBlocking<Unit> {
        val a = KochirishApi(transport(), 7)
        val q = (a.qoldiqlar() as KOut.Ok).v
        assertEquals(listOf("Gʻisht", "Sement M400"), q.qatorlar.map { it.nom }.sorted()); assertTrue(q.toliq)
        assertNull(q.qatorlar.first { it.nom == "Gʻisht" }.birlik)
        val h = (a.royxat() as KOut.Ok).v
        assertEquals(listOf(false, true), h.map { it.bekor }); assertNull(h[1].materiallar.single().miqdor)
        assertEquals("—", kbHajm(null)); assertEquals("0", kbHajm(0.0)); assertEquals("1 234,567891", kbHajm(1234.567891))
        assertTrue(KochirishApi(transport { KRes(200, Json.parseToJsonElement("""{"ok":true}""")) }, 7).royxat() is KOut.Fail)
    }

    @Test fun quantity_text_is_never_silently_corrected() {
        assertEquals("2.5", koMiqdor(" 2,5 ")); assertEquals("0.000001", koMiqdor("0.000001"))
        listOf("", "0", "-1", "1.1234567", "1 000", "abc", "1.").forEach { assertNull(koMiqdor(it), it) }
    }

    @Test fun a_refusal_never_looks_written() = runBlocking<Unit> {
        suspend fun yoz(s: String, status: Int = 200) = KochirishApi(transport { KRes(status, Json.parseToJsonElement(s)) }, 7).yoz(yozuv, "op")
        assertEquals(KoNatija.Bajarildi(3), yoz("""{"ok":true,"raqam":3}"""))
        val kam = yoz("""{"ok":false,"code":"QOLDIQ_YETMAYDI","yetmaydi":[{"nomi":"Sement M400","kerak":20,"bor":12.5}]}""", 409) as KoNatija.Rad
        assertEquals("Beruvchi obyektda bu miqdor yo‘q. Sement M400: bor 12,5", koXatoMatni(kam) { it })
        assertEquals(KoNatija.Rad("SHAKL"), yoz("""{"ok":true}"""))
        assertEquals(KoNatija.Rad("HTTP_500"), yoz("""{}""", 500))
        assertEquals(KoNatija.Rad("NETWORK"), KochirishApi(transport { KRes(0, null) }, 7).yoz(yozuv, "op"))
        // Every refusal of the migration has its own text (only the generic one ends with «Birozdan keyin…»).
        val sql = repo("supabase/migrations/20270218140000_t2_bux_kuchli_v1.sql")
        listOf("QOLDIQ_YETMAYDI", "QAYTARIB_BOLMAYDI", "BIRLIK_MOS_EMAS", "DAVR_YOPIQ", "OBYEKT_BEGONA", "DATE_IN_FUTURE", "INVALID_INPUT", "QATORLAR_NOTOGRI", "OPERATION_ID_CONFLICT").forEach {
            assertTrue("'$it'" in sql, it); assertTrue("Birozdan keyin" !in koXatoMatni(KoNatija.Rad(it)) { m -> m }, it)
        }
    }

    private fun rasm(nom: String, keng: Boolean, ekran: @Composable () -> Unit) {
        val papka = File("build/asbob-ekran").apply { mkdirs() }
        for (tun in listOf(true, false)) {
            val sahna = if (keng) ImageComposeScene(1280, 800, Density(1f)) { chiz(tun, ekran) } else ImageComposeScene(780, 1688, Density(2f)) { chiz(tun, ekran) }
            try {
                repeat(8) { sahna.render(it * 200_000_000L); Thread.sleep(40) }
                val bayt = requireNotNull(sahna.render(3_000_000_000L).encodeToData(EncodedImageFormat.PNG)).bytes
                File(papka, "$nom-${if (keng) "keng" else "telefon"}-${if (tun) "tungi" else "yorug"}.png").writeBytes(bayt)
                assertTrue(bayt.size > 5_000, "$nom bo‘sh chizildi")
            } finally { sahna.close() }
        }
    }

    @Composable
    private fun chiz(tun: Boolean, ekran: @Composable () -> Unit) =
        QuraiTheme(tun, variantA = true) { androidx.compose.material3.Surface(color = uz.anncorp.qurai.ui.theme.Q.colors.bg) { ekran() } }

    @Test fun the_screen_is_drawn() {
        for (keng in listOf(false, true)) {
            val ctx = AsbobCtx(transport(), 7, { it }, { "2026-12-28" }, { "op" }, listOf(AObyekt(1, "Sinov A"), AObyekt(2, "Sinov B")), obyektId = 1, keng = keng)
            rasm("kochirish", keng) { KochirishEkran(ctx) }
        }
        assertTrue(calls.any { it.second.toString().contains("kochirish_royxat") })
    }
}
