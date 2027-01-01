package uz.anncorp.qurai.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KabinetEkran
import uz.anncorp.qurai.ui.kabinet.KbContext
import uz.anncorp.qurai.ui.kabinet.ZakazchikHajmApi
import uz.anncorp.qurai.ui.kabinet.ZkAkt
import uz.anncorp.qurai.ui.kabinet.ZkObyekt
import uz.anncorp.qurai.ui.kabinet.ZkObyektli
import uz.anncorp.qurai.ui.kabinet.zkJami
import uz.anncorp.qurai.ui.kabinet.zkQabulJami
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import java.util.Collections
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Customer: row volumes without prices and the akt-sverka; paths pinned to the server sources, a closed column stays unknown, both sections drawn. */
class ZakazchikHajmTest {
    private fun repo(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    private val calls = Collections.synchronizedList(mutableListOf<String>())
    private val tr = KTransport { path, _, _ -> calls += path; KRes(200, Json.parseToJsonElement(namuna(path))) }

    private fun namuna(path: String): String = when {
        "bolim=bugun" in path -> """{"ok":true,"obyektlar":[
            {"aloqa_id":1,"obyekt_id":3,"obyekt_nom":"Sinov obyekti","qarshi_nom":"Sinov MChJ","shartnoma_raqam":"12","qarz":-50,"tolangan":{"soni":1,"summa":150},"f2":{"soni":1,"qqs_bilan":100,"qabul_qqs":100},"kutayotgan_taqdim":0,"ochiq_murojaat":0},
            {"aloqa_id":2,"obyekt_id":4,"obyekt_nom":"Ikkinchi obyekt","qarshi_nom":"Sinov MChJ","shartnoma_raqam":null,"qarz":null,"tolangan":null,"f2":null,"kutayotgan_taqdim":0,"ochiq_murojaat":0}],
            "kutayotgan":{"taqdim":{}},"sana":"2026-12-28"}"""
        "bolim=hajm" in path -> """{"ok":true,"ruxsat":{"smeta":false,"f2":true,"fakt":true},"xulosa":{"jami":2,"boshlangan":1,"tugagan":null},"joriy_akt":{"akt_id":30,"raqam":"5","oy":"2026-11-01"},"akt_soni":2,
            "qatorlar":[{"qator_id":11,"tartib":1,"kod":"E6-1","nom":"Beton quyish","birlik":"m3","bolim":"Poydevor","smeta_hajm":null,"fakt_hajm":12,"oldingi_hajm":4,"joriy_hajm":0,"aosr":[7,8],"murojaat":[{"id":1,"turi":"predpisaniya","meniki":true}]}],"offset":0,"limit":200}"""
        "bolim=sverka" in path -> """{"ok":true,"aktlar":[{"akt_id":30,"raqam":"5","oy":"2026-11-01","obyekt_nom":"Sinov obyekti","qqs_bilan":100,"taqdim_holat":"qabul"},{"akt_id":31,"raqam":null,"oy":null,"obyekt_nom":"Sinov obyekti","qqs_bilan":null,"taqdim_holat":"yuborilgan"}],
            "tolovlar":[{"sana":"2026-12-01","summa":150,"tur":"avans","raqam":"44"}],"forma3":null,"obyekt_soni":1,"shartnoma":{"raqam":"12","sana":"2026-01-01"},"pudratchi":{"nom":"Sinov MChJ","inn":"000000000"},"buyurtmachi":{"nom":"Sinov buyurtmachi","inn":null}}"""
        else -> """{"ok":true,"natija":[]}"""
    }

    private val obyekt = ZkObyekt(1, 3, "Sinov obyekti", "Sinov MChJ", "12", -50.0, 150.0, true)

    @Test fun paths_are_allowed_and_match_the_server() = runBlocking<Unit> {
        val a = ZakazchikHajmApi(tr, 7)
        assertEquals(obyekt, (a.obyektlar() as KOut.Ok).v.first())
        a.hajm(obyekt, 200); a.sverka(obyekt)
        assertEquals(
            listOf("/api/tomon?bolim=bugun&kompaniya_id=7", "/api/tomon?bolim=hajm&kompaniya_id=7&aloqa_id=1&obyekt_id=3&limit=200&offset=200", "/api/tomon?bolim=sverka&kompaniya_id=7&aloqa_id=1&obyekt_id=3"),
            calls.toList(),
        )
        val bff = repo("frontend/functions/api/mobil/bff.ts").substringAfter("MOBIL_TOMON_OQISH").substringBefore("]);")
        listOf("'bugun'", "'hajm'", "'sverka'").forEach { assertTrue(it in bff, it) }
        val server = repo("frontend/functions/api/tomon.ts").substringAfter("case 'hajm': case 'nazorat_qabul': case 'sverka': {").substringBefore("case 'ulashlar'")
        listOf("aloqa_id", "obyekt_id", "limit", "offset").forEach { assertTrue("q.get('$it')" in server, it) }
    }

    @Test fun a_closed_column_stays_unknown() = runBlocking<Unit> {
        val a = ZakazchikHajmApi(tr, 7)
        val h = (a.hajm(obyekt, 0) as KOut.Ok).v
        assertEquals(false, h.smetaOchiq); assertNull(h.tugagan); assertNull(h.qatorlar.single().smeta); assertEquals(0.0, h.qatorlar.single().joriy); assertEquals(2, h.qatorlar.single().aosr)
        val s = (a.sverka(obyekt) as KOut.Ok).v
        assertNull(s.forma3); assertNull(s.aktlar!![1].qqsBilan)
        assertEquals(100.0, obyekt.asos); assertNull((a.obyektlar() as KOut.Ok).v[1].asos)
        assertNull(zkJami(listOf(null, null))); assertEquals(100.0, zkJami(listOf(100.0, null)))
        val akt = ZkAkt(1, "1", null, "x", null, "qabul")
        assertNull(zkQabulJami(listOf(akt))); assertEquals(0.0, zkQabulJami(listOf(akt.copy(holat = "yuborilgan"))))
    }

    /** The customer sees volumes only: neither the server answer nor the row model has a price or a sum. */
    @Test fun volumes_have_no_prices() {
        val sql = repo("supabase/migrations/20270302150000_t2_zakazchik_hajm_sverka_v1.sql").substringAfter("function public.t2_zakazchik_hajm_v1").substringBefore("function public.t2_zakazchik_sverka_v1")
        listOf("smeta_hajm", "oldingi_hajm", "joriy_hajm", "fakt_hajm", "aosr", "murojaat", "xulosa", "joriy_akt").forEach { assertTrue("'$it'" in sql, it) }
        val model = repo("android-native/ui-common/src/commonMain/kotlin/uz/anncorp/qurai/ui/kabinet/ZakazchikHajm.kt").substringAfter("data class ZkHajmQator(").substringBefore("data class ZkAkt(")
        listOf("narx", "summa", "qqs").forEach { assertTrue(it !in model.lowercase(), it) }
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

    /** The cabinet scrolls in the host, as on both platforms. */
    @Composable
    private fun chiz(tun: Boolean, ekran: @Composable () -> Unit) = QuraiTheme(tun, variantA = true) {
        androidx.compose.material3.Surface(color = uz.anncorp.qurai.ui.theme.Q.colors.bg) { Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp)) { ekran() } }
    }

    @Test fun sections_are_drawn() {
        val api = KabinetApi(tr, 7) { "op" }
        val ctx = KbContext(api, { it }, { "2026-12-28" }, tr = tr)
        for (keng in listOf(false, true)) {
            rasm("zakazchik-kabinet", keng) { KabinetEkran("zakazchik", ctx) }
            rasm("zakazchik-hajm", keng) { ZkObyektli(ctx, ZakazchikHajmApi(tr, 7), hajm = true) }
            rasm("zakazchik-sverka", keng) { ZkObyektli(ctx, ZakazchikHajmApi(tr, 7), hajm = false) }
        }
        assertTrue(calls.any { "bolim=hajm" in it } && calls.any { "bolim=sverka" in it })
    }
}
