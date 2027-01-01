package uz.anncorp.qurai.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.AJ_BAND_CHEGARA
import uz.anncorp.qurai.ui.asbob.AJ_QATOR_CHEGARA
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.AjKirQator
import uz.anncorp.qurai.ui.asbob.AjKirim
import uz.anncorp.qurai.ui.asbob.AjTomon
import uz.anncorp.qurai.ui.asbob.AjYozildi
import uz.anncorp.qurai.ui.asbob.AjratishApi
import uz.anncorp.qurai.ui.asbob.AjratishEkran
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.asbob.ajKalit
import uz.anncorp.qurai.ui.asbob.ajRaqam
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** «Ishlarni ajratish»: requests pinned against the server sources, the tree rule, and the screen drawn on a phone and in a wide window. */
class AjratishTest {
    private fun repo(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    private val calls = mutableListOf<Triple<String, String, JsonObject?>>()
    private fun j(s: String) = Json.parseToJsonElement(s)
    private fun tr(extra: ((String, JsonObject?) -> KRes?)? = null) = KTransport { path, method, body ->
        calls += Triple(path, method, body)
        extra?.invoke(path, body) ?: KRes(200, j(sample(path, body)))
    }

    /** 1 section -> work 2 (resources 3, 4) and material 5; 6 section -> work 7 with a material 8 inside it; 9 = a resource without a price under work 7. */
    private val qatorlar = listOf(
        """{"id":1,"ota_id":null,"tur":"rz","nom":"1-bo‘lim","tartib":1}""",
        """{"id":2,"ota_id":1,"tur":"bl","kod":"Е01","nom":"Бетон ётқизиш","birlik":"m3","hajm":10,"tartib":2}""",
        """{"id":3,"ota_id":2,"tur":"rs","nom":"Beton","hajm":10,"summa":1000,"tartib":3}""",
        """{"id":4,"ota_id":2,"tur":"rs","nom":"Mehnat","hajm":5,"summa":500,"tartib":4}""",
        """{"id":5,"ota_id":1,"tur":"mat","nom":"G‘isht","birlik":"dona","hajm":4,"summa":80,"tartib":5}""",
        """{"id":6,"ota_id":null,"tur":"rz","nom":"2-bo‘lim","tartib":6}""",
        """{"id":7,"ota_id":6,"tur":"bl","nom":"Armatura ishlari","birlik":"t","hajm":2,"tartib":7}""",
        """{"id":8,"ota_id":7,"tur":"mat","nom":"Armatura","hajm":2,"summa":300,"tartib":8}""",
        """{"id":9,"ota_id":7,"tur":"rs","nom":"Elektrod","hajm":1,"tartib":9}""",
    )

    private fun sample(path: String, body: JsonObject?): String = when {
        "bolim=aloqalar" in path -> """{"ok":true,"natija":[{"id":2,"qarshi_rol":"Subpudratchi","holat":"faol","qarshi_nom":"Sinov MChJ"},{"id":3,"qarshi_rol":"subpudratchi","holat":"taklif","qarshi_nom":"Kutayotgan"},{"id":4,"qarshi_rol":"buyurtmachi","holat":"faol","qarshi_nom":"Boshqa"}]}"""
        "bolim=sub_boshqaruv" in path -> """{"ok":true,"topshiriqlar":[{"id":50,"qator_id":5,"sub_nom":"Sinov MChJ","hajm":4,"narx":null}]}"""
        "t2_shartnoma" in body.toString() -> """{"ok":true,"qatorlar":[{"id":20,"raqam":"S-1","nom":"Sinov shartnoma"},{"id":21,"raqam":"A-1","asosiy":true}]}"""
        "t2_daraxt" in body.toString() -> """{"ok":true,"toliq":true,"jamiServerda":9,"qatorlar":[${qatorlar.joinToString(",")}]}"""
        else -> """{"ok":true,"yangi":2,"yangilandi":0,"grant_yaratildi":true}"""
    }

    @Test fun every_argument_matches_the_server() = runBlocking {
        val a = AjratishApi(tr(), 7)
        a.asos(5); a.bandlar(5)
        assertEquals("/api/tomon?bolim=aloqalar&kompaniya_id=7" to "GET", calls[0].first to calls[0].second)
        assertEquals("""{"jadval":"t2_daraxt","filtr":"obyekt_id=eq.5","ustunlar":"id,ota_id,tur,kod,nom,birlik,hajm,summa,tartib","tartib":"id.asc","limit":200000}""", calls[1].third.toString())
        assertEquals("""{"jadval":"t2_shartnoma","filtr":"kompaniya_id=eq.7&holat=eq.faol","tartib":"raqam.asc","limit":5000}""", calls[2].third.toString())
        assertEquals("/api/tomon?bolim=sub_boshqaruv&kompaniya_id=7&obyekt_id=5", calls[3].first)
        val bff = repo("frontend/functions/api/mobil/bff.ts")
        listOf("'aloqalar'", "'sub_boshqaruv'", "'sub_topshir'").forEach { assertTrue(it in bff, it) }
        val sb = repo("frontend/functions/api/sb.ts")
        listOf("'t2_daraxt'", "'t2_shartnoma'").forEach { assertTrue(it in sb, it) }
        // The same columns exist in the site's own list for this view.
        val sayt = repo("frontend/src/admin/subpudrat/daraxt.ts").substringAfter("DARAXT_USTUNLAR = '").substringBefore("'").split(",")
        "id,ota_id,tur,kod,nom,birlik,hajm,summa,tartib".split(",").forEach { assertTrue(it in sayt, it) }
    }

    @Test fun the_write_body_is_the_one_the_server_reads() = runBlocking {
        val a = AjratishApi(tr(), 7)
        val k = AjKirim(2, 5, listOf(AjKirQator(2, 1.5, 120.0), AjKirQator(7, null, null)), null, 20, 12.0, null)
        assertEquals(
            """{"amal":"sub_topshir","kompaniya_id":7,"aloqa_id":2,"obyekt_id":5,"qatorlar":[{"qator_id":2,"hajm":1.5,"narx":120.0},{"qator_id":7}],"bolim_id":null,"shartnoma_id":20,"qqs_foiz":12.0,"umumiy_summa":null}""",
            a.topshirBody(k).toString(),
        )
        assertEquals(
            """{"amal":"sub_topshir","kompaniya_id":7,"aloqa_id":2,"obyekt_id":5,"qatorlar":[],"bolim_id":1,"shartnoma_id":null,"qqs_foiz":0.0,"umumiy_summa":900.0}""",
            a.topshirBody(AjKirim(2, 5, emptyList(), 1, null, 0.0, 900.0)).toString(),
        )
        val tomon = repo("frontend/functions/api/tomon.ts")
        val server = tomon.substringAfter("case 'sub_topshir': {").substringBefore("case 'sub_topshiriq_bekor'")
        (a.topshirBody(k).keys - setOf("amal", "kompaniya_id")).forEach { assertTrue("so.$it" in server, it) }
        listOf("e.qator_id", "e.hajm", "'narx' in e", "qs.length > $AJ_QATOR_CHEGARA").forEach { assertTrue(it in server, it) }
        val sql = repo("supabase/migrations/20261216300000_t2_subpudratchi_v1.sql")
        assertTrue("limit $AJ_BAND_CHEGARA" in sql.substringAfter("function public.t2_sub_boshqaruv_v1").substringBefore("comment on function"))
        val javob = a.topshir(k)
        assertEquals("/api/tomon" to "POST", calls.last().first to calls.last().second)
        assertEquals(KOut.Ok(AjYozildi(2, 0)), javob.natija); assertTrue(javob.sabablar.isEmpty())
    }

    @Test fun a_refusal_keeps_the_reason_of_each_row() = runBlocking {
        val rad = AjratishApi(tr { _, _ -> KRes(200, j("""{"ok":false,"code":"QATOR_NOTOGRI","error":"Rad","qatorlar":[{"qator_id":2,"sabab":"QATOR_BAND"}]}""")) }, 7)
            .topshir(AjKirim(2, 5, listOf(AjKirQator(2, null, null)), null, null, 12.0, null))
        assertEquals("QATOR_NOTOGRI", (rad.natija as KOut.Fail).code)
        assertEquals(mapOf(2L to "QATOR_BAND"), rad.sabablar)
    }

    @Test fun the_tree_offers_the_same_works_as_the_site() = runBlocking {
        val asos = (AjratishApi(tr(), 7).asos(5) as KOut.Ok).v
        val d = asos.daraxt
        assertEquals(listOf(AjTomon(2, "Sinov MChJ")), asos.tomonlar)
        assertEquals(listOf(20L), asos.shartnomalar?.map { it.id })
        assertEquals(listOf(2L, 5L, 7L), d.ishlar.map { it.id })
        assertEquals(listOf(2, 1), d.razdellar.map { it.ishlar.size })
        // Section 6: the server would also take the material inside work 7, so the whole section is not offered there.
        assertEquals(listOf(2, 2), d.razdellar.map { it.serverSoni })
        assertEquals(listOf(1L, 6L), d.satrlar(emptySet(), null).map { it.q.id })
        assertEquals(listOf(1L, 2L, 5L, 6L), d.satrlar(setOf(1L), null).map { it.q.id })
        assertEquals(listOf(2L, 5L), d.satrlar(emptySet(), 1).map { it.q.id })
        assertEquals("1-bo‘lim", d.bolimNomi(2))
        // Unit price from the resources; a resource without a price makes it unknown, not cheaper.
        assertEquals(150.0, d.smetaNarxi(d.ishlar[0])); assertNull(d.smetaNarxi(d.ishlar[2]))
    }

    @Test fun a_partly_loaded_smeta_is_continued_or_refused() = runBlocking {
        val bolak = AjratishApi(tr { _, body ->
            val davom = "id=gt.4" in body.toString()
            KRes(200, j("""{"ok":true,"toliq":$davom,"jamiServerda":${if (davom) 5 else 9},"qatorlar":[${(if (davom) qatorlar.drop(4) else qatorlar.take(4)).joinToString(",")}]}"""))
        }, 7)
        assertEquals(3, (bolak.daraxt(5) as KOut.Ok).v.ishlar.size)
        val kam = AjratishApi(tr { _, _ -> KRes(200, j("""{"ok":true,"toliq":true,"jamiServerda":9,"qatorlar":[${qatorlar.take(3).joinToString(",")}]}""")) }, 7)
        assertEquals("TOLIQ_EMAS", (kam.daraxt(5) as KOut.Fail).code)
    }

    @Test fun typed_numbers_and_search() {
        assertEquals(1250.5, ajRaqam("1 250,5")); assertNull(ajRaqam("-3")); assertNull(ajRaqam("abc")); assertNull(ajRaqam(""))
        assertEquals("—", kbHajm(null)); assertEquals("1 234,0005", kbHajm(1234.0005)); assertEquals("0", kbHajm(0.0))
        assertTrue(ajKalit("beton") in ajKalit("Бетон ётқизиш")); assertTrue(ajKalit("g'isht") in ajKalit("G‘ISHT terish"))
    }

    private fun rasm(nom: String, keng: Boolean, ekran: @Composable () -> Unit) {
        val papka = File("build/asbob-ekran").apply { mkdirs() }
        for (tun in listOf(true, false)) {
            val sahna = ImageComposeScene(if (keng) 2560 else 780, if (keng) 1600 else 1688, Density(2f)) {
                QuraiTheme(tun, variantA = true) { androidx.compose.material3.Surface(color = uz.anncorp.qurai.ui.theme.Q.colors.bg) { ekran() } }
            }
            try {
                repeat(8) { sahna.render(it * 200_000_000L); Thread.sleep(40) }
                val bayt = requireNotNull(sahna.render(3_000_000_000L).encodeToData(EncodedImageFormat.PNG)).bytes
                File(papka, "$nom-${if (keng) "keng" else "telefon"}-${if (tun) "tungi" else "yorug"}.png").writeBytes(bayt)
                assertTrue(bayt.size > 5_000, "$nom bo‘sh chizildi")
            } finally { sahna.close() }
        }
    }

    @Test fun screen_is_drawn() {
        for (keng in listOf(false, true)) rasm("ajratish", keng) {
            AjratishEkran(AsbobCtx(tr(), 7, { it }, { "2026-12-30" }, { "op-1" }, listOf(AObyekt(5, "Sinov obyekti")), 5, keng, openWeb = {}))
        }
    }
}
