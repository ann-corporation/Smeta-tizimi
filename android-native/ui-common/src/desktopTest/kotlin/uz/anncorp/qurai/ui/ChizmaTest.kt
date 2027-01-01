package uz.anncorp.qurai.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.asbob.CH_CHEGARA
import uz.anncorp.qurai.ui.asbob.ChFiltr
import uz.anncorp.qurai.ui.asbob.ChKorinish
import uz.anncorp.qurai.ui.asbob.ChizmaApi
import uz.anncorp.qurai.ui.asbob.ChizmaEkran
import uz.anncorp.qurai.ui.asbob.chFiltrla
import uz.anncorp.qurai.ui.asbob.chJoriy
import uz.anncorp.qurai.ui.asbob.chKorinish
import uz.anncorp.qurai.ui.asbob.chSizdan
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** «Chizmalar»: read paths pinned against the server sources, the «in force» rule, and the screen drawn on a phone and in a wide window. */
class ChizmaTest {
    private fun repo(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    private val calls = mutableListOf<String>()
    private fun tr(xato: String? = null) = KTransport { path, method, _ ->
        calls += "$method $path"
        if (xato != null && xato in path) KRes(500, null) else KRes(200, Json.parseToJsonElement(sample(path)))
    }

    private fun sample(path: String): String = when {
        "bolim=royxat" in path -> """{"ok":true,"toplamlar":[
            {"id":1,"bosqich":"RD","marka":"КЖ","varaq":"12","nom":"Poydevor","obyekt_id":5,"obyekt_nom":"Sinov obyekti","egasi":false,"egasi_nom":"Sinov MChJ","revizyalar":[
              {"id":10,"revizya":0,"holat":"ruxsat","fayl":"kj-12.pdf","document_id":90,"ruxsat_vaqti":"2026-11-02T08:00:00+00:00","taqdim_holat":"qabul","ruxsat_kerak":true,"ishga_ruxsat":{"kompaniya_nom":"Buyurtmachi","vaqt":"2026-11-03T08:00:00+00:00"},"taklif_soni":0,"taklif_yangi":0},
              {"id":11,"revizya":1,"holat":"ruxsat","ozgarish_izohi":"O‘lcham o‘zgardi","taqdim_holat":"qabul","ruxsat_kerak":false,"taklif_soni":1,"taklif_yangi":1},
              {"id":12,"revizya":2,"holat":"ruxsat","taqdim_holat":"yuborilgan","ruxsat_kerak":true,"taklif_soni":0,"taklif_yangi":0}]},
            {"id":2,"bosqich":"RD","marka":"АР","varaq":"3","nom":null,"obyekt_id":6,"obyekt_nom":null,"egasi":true,"egasi_nom":"Biz","revizyalar":[
              {"id":20,"revizya":0,"holat":"ruxsat","zanjir":{"buyurtmachi_nom":"Buyurtmachi","holat":"yuborilgan","pudratchilar":[{"nom":"Sinov MChJ","holat":null}]}},
              {"id":21,"revizya":1,"holat":"qoralama"}]}]}"""
        "bolim=taasir" in path -> """{"ok":true,"boglanishlar":[{"id":1,"toplam_id":1,"ishlatilgan":0,"joriy":1,"qator_kod":"Е01","qator_nom":"Beton quyish"}]}"""
        else -> """{"ok":true,"egasi":false,"takliflar":[{"id":7,"tur":"hajm","nom":"Beton quyish","birlik":"m3","hajm":null,"holat":"yangi"}]}"""
    }

    @Test fun every_path_matches_the_server() = runBlocking {
        val a = ChizmaApi(tr(), 7)
        a.reestr(null); a.reestr(5); val k = (a.takliflar(11) as KOut.Ok).v.single()
        assertEquals(
            listOf(
                "GET /api/loyihachi?bolim=royxat&kompaniya_id=7", "GET /api/loyihachi?bolim=taasir&kompaniya_id=7",
                "GET /api/loyihachi?bolim=royxat&kompaniya_id=7&obyekt_id=5", "GET /api/loyihachi?bolim=taasir&kompaniya_id=7&obyekt_id=5",
                "GET /api/loyihachi?bolim=takliflar&kompaniya_id=7&revizya_id=11",
            ),
            calls,
        )
        assertNull(k.hajm)
        val oqish = repo("frontend/functions/api/mobil/bff.ts").substringAfter("MOBIL_LOYIHACHI_OQISH: ReadonlySet<string> = new Set([").substringBefore("])")
        val server = repo("frontend/functions/api/loyihachi.ts")
        listOf("royxat", "taasir", "takliflar").forEach { assertTrue("'$it'" in oqish, it); assertTrue("$it: 't2_chizma_" in server, it) }
        listOf("q.get('obyekt_id')", "q.get('revizya_id')").forEach { assertTrue(it in server, it) }
        val sql = repo("supabase/migrations/20270221100000_t2_chizma_ishga_ruxsat_v1.sql").substringAfter("function public.t2_chizma_royxat_v1").substringBefore("end $$;")
        listOf("'toplamlar'", "'egasi_nom'", "'ishga_ruxsat'", "'ruxsat_kerak'", "'zanjir'", "'pudratchilar'", "'taqdim_holat'", "limit $CH_CHEGARA").forEach { assertTrue(it in sql, it) }
    }

    @Test fun a_revision_waiting_for_approval_is_not_in_force() = runBlocking {
        val r = (ChizmaApi(tr(), 7).reestr(null) as KOut.Ok).v
        val (kj, ar) = r.varaqlar
        assertEquals(1L, chJoriy(kj)?.raqam)
        assertEquals(listOf(ChKorinish.ESKIRGAN, ChKorinish.JORIY, ChKorinish.RUXSATSIZ), kj.revizyalar.map { chKorinish(kj, it) })
        assertTrue(chSizdan(kj)); assertNull(chJoriy(ar)); assertNull(ar.nom); assertNull(ar.obyektNom)
        val boglar = r.boglar.orEmpty()
        assertEquals(listOf(1L), chFiltrla(r.varaqlar, ChFiltr.ESKIRGAN, boglar).map { it.id })
        assertEquals(listOf(2L), chFiltrla(r.varaqlar, ChFiltr.QORALAMA, boglar).map { it.id })
        assertEquals(listOf(1L), chFiltrla(r.varaqlar, ChFiltr.KELGAN, boglar).map { it.id })
        assertEquals(listOf(1L), chFiltrla(r.varaqlar, ChFiltr.TAKLIF, boglar).map { it.id })
    }

    @Test fun unread_links_stay_unknown() = runBlocking {
        assertNull((ChizmaApi(tr("taasir"), 7).reestr(null) as KOut.Ok).v.boglar)
        assertTrue(ChizmaApi(tr("royxat"), 7).reestr(null) is KOut.Fail)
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
        for (keng in listOf(false, true)) rasm("chizma", keng) {
            ChizmaEkran(AsbobCtx(tr(), 7, { it }, { "2026-12-30" }, { "op-1" }, listOf(AObyekt(5, "Sinov obyekti")), null, keng, openWeb = {}))
        }
    }
}
