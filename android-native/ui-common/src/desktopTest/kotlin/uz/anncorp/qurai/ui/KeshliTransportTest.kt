package uz.anncorp.qurai.ui

import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.kompaniya.KESH_MAX_BELGI
import uz.anncorp.qurai.ui.kompaniya.KESH_MUDDATI_MS
import uz.anncorp.qurai.ui.kompaniya.KEskiQator
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.KXotira
import uz.anncorp.qurai.ui.kompaniya.KeshliTransport
import uz.anncorp.qurai.ui.kompaniya.eskiVaqtMatni
import uz.anncorp.qurai.ui.kompaniya.oflaynOqish
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Offline reading of the shared screens: what is kept, when a copy answers, and that a write or a refusal never comes from a copy. */
class KeshliTransportTest {
    private fun repo(path: String): String =
        generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, path) }.first { it.isFile }.readText()

    private fun j(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    private class Xotira : KXotira {
        val joy = linkedMapOf<String, Pair<Long, String>>()
        var buzuq = false
        override suspend fun ol(kalit: String): Pair<Long, String>? { check(!buzuq); return joy[kalit] }
        override suspend fun yoz(kalit: String, vaqt: Long, matn: String) { check(!buzuq); joy[kalit] = vaqt to matn }
        override suspend fun ochir(kalit: String) { check(!buzuq); joy.remove(kalit) }
    }

    private val x = Xotira()
    private var vaqt = 1_000L
    private var javob: KRes = KRes(200, null)
    private val eski = mutableListOf<Long?>()
    private fun tr(kalit: String = "u1:7") = KeshliTransport(KTransport { _, _, _ -> javob }, x, kalit, { vaqt }, { eski += it })

    private val oqish = j("""{"soro":"bux_kassa_kitob_v1","kompaniya_id":7}""")

    @Test fun a_copy_answers_only_without_a_network_and_says_how_old_it_is() = runBlocking {
        val t = tr()
        javob = KRes(200, j("""{"ok":true,"natija":[1]}"""))
        assertEquals(200, t.call("/api/sb", "POST", oqish).status)
        assertEquals(listOf<Long?>(null), eski)
        vaqt = 5_000; javob = KRes(0, null, "NETWORK")
        val r = t.call("/api/sb", "POST", oqish)
        assertEquals(200, r.status); assertEquals("""{"ok":true,"natija":[1]}""", r.body.toString())
        assertEquals(1_000L, eski.last())
        // A different question, another person or company: no copy, the original offline answer.
        val yoq = t.call("/api/sb", "POST", j("""{"soro":"bux_kontragent_v1","kompaniya_id":7}"""))
        assertEquals(0, yoq.status); assertEquals("NETWORK", yoq.code)
        assertEquals(0, tr("u2:7").call("/api/sb", "POST", oqish).status)
        assertEquals(0, tr("u1:8").call("/api/sb", "POST", oqish).status)
        // Back online: live again.
        javob = KRes(200, j("""{"ok":true,"natija":[2]}"""))
        t.call("/api/sb", "POST", oqish)
        assertNull(eski.last())
    }

    @Test fun the_oldest_copy_on_screen_is_reported() = runBlocking {
        val t = tr()
        javob = KRes(200, j("""{"ok":true}"""))
        vaqt = 1_000; t.call("/api/laboratoriya?bolim=turlar&kompaniya_id=7", "GET", null)
        vaqt = 2_000; t.call("/api/laboratoriya?bolim=stol&kompaniya_id=7", "GET", null)
        javob = KRes(0, null)
        t.call("/api/laboratoriya?bolim=turlar&kompaniya_id=7", "GET", null)
        t.call("/api/laboratoriya?bolim=stol&kompaniya_id=7", "GET", null)
        assertEquals(listOf<Long?>(1_000L, 1_000L), eski.takeLast(2))
    }

    @Test fun copies_expire_after_72_hours_and_a_broken_store_never_breaks_a_screen() = runBlocking {
        val t = tr()
        vaqt = 0; javob = KRes(200, j("""{"ok":true}""")); t.call("/api/sb", "POST", oqish)
        javob = KRes(0, null)
        vaqt = KESH_MUDDATI_MS; assertEquals(200, t.call("/api/sb", "POST", oqish).status)
        vaqt = KESH_MUDDATI_MS + 1; assertEquals(0, t.call("/api/sb", "POST", oqish).status)
        x.buzuq = true; assertEquals(0, t.call("/api/sb", "POST", oqish).status)
        javob = KRes(200, j("""{"ok":true}""")); assertEquals(200, t.call("/api/sb", "POST", oqish).status)
        x.buzuq = false; x.joy.keys.toList().forEach { x.joy[it] = vaqt to "buzilgan{" }
        javob = KRes(0, null); assertEquals(0, t.call("/api/sb", "POST", oqish).status)
    }

    /** Two lists on one screen: one answers live, the other is still a copy, so the line stays; a filter change of the same list does not leave it behind. */
    @Test fun a_live_list_does_not_clear_the_line_of_another_list() = runBlocking {
        val t = tr()
        val kitob = "/api/tomon?bolim=taqdimlar&kompaniya_id=7"
        javob = KRes(200, j("""{"ok":true}""")); t.call("/api/sb", "POST", oqish); vaqt = 2_000; t.call(kitob, "GET", null)
        javob = KRes(0, null); t.call("/api/sb", "POST", oqish); t.call(kitob, "GET", null)
        assertEquals(1_000L, eski.last())
        javob = KRes(200, j("""{"ok":true}""")); t.call("/api/sb", "POST", oqish)
        assertEquals(2_000L, eski.last())
        t.call("$kitob&holat=qabul", "GET", null)
        assertNull(eski.last())
    }

    @Test fun a_server_error_keeps_the_copy_and_a_huge_answer_is_not_kept() = runBlocking {
        val t = tr()
        javob = KRes(200, j("""{"ok":true,"natija":[1]}""")); t.call("/api/sb", "POST", oqish)
        val saqlangan = x.joy.toMap()
        for (xato in listOf(KRes(500, null), KRes(429, j("""{"ok":false}""")), KRes(503, null, "AUTHORITY_UNAVAILABLE"))) {
            javob = xato
            assertTrue(t.call("/api/sb", "POST", oqish) === xato)
            assertEquals(saqlangan, x.joy.toMap())
        }
        javob = KRes(200, j("""{"ok":true,"natija":"${"a".repeat(KESH_MAX_BELGI)}"}""")); t.call("/api/sb", "POST", oqish)
        assertEquals(saqlangan, x.joy.toMap())
    }

    /** Who lost the access must not see the old prices when the network drops. */
    @Test fun a_refusal_removes_the_copy() = runBlocking {
        for (rad in listOf(KRes(401, null), KRes(403, j("""{"ok":false}"""), "PERMISSION_DENIED"), KRes(200, j("""{"ok":false,"code":"RUXSAT_YOQ"}""")), KRes(200, j("""{"ok":true,"natija":{"ok":false}}""")))) {
            val t = tr()
            javob = KRes(200, j("""{"ok":true,"natija":[1]}""")); t.call("/api/sb", "POST", oqish)
            assertEquals(1, x.joy.size)
            javob = rad
            assertTrue(t.call("/api/sb", "POST", oqish) === rad)
            assertTrue(x.joy.isEmpty())
            javob = KRes(0, null, "NETWORK")
            assertEquals(0, t.call("/api/sb", "POST", oqish).status)
        }
    }

    @Test fun only_reads_are_kept() = runBlocking {
        fun amal(a: String) = j("""{"amal":"$a","kompaniya_id":7}""")
        assertTrue(oflaynOqish("/api/sb", "POST", oqish)); assertTrue(oflaynOqish("/api/sb", "POST", j("""{"jadval":"obyektlar"}""")))
        assertTrue(oflaynOqish("/api/tomon?bolim=taqdimlar&kompaniya_id=7", "GET", null))
        for (a in listOf("kontekst", "qoldiq", "royxat", "tarix", "kochirish_royxat")) assertTrue(oflaynOqish("/api/ombor-buyruq", "POST", amal(a)), a)
        for (a in listOf("yoz", "tasdiq", "tuzat", "taklif", "kochirish_yoz", "kochirish_bekor", "narx_qoy")) assertFalse(oflaynOqish("/api/ombor-buyruq", "POST", amal(a)), a)
        for (a in listOf("joylar_ol", "doska")) assertTrue(oflaynOqish("/api/logistika", "POST", amal(a)), a)
        assertFalse(oflaynOqish("/api/logistika", "POST", amal("joy_yoz")))
        for (p in listOf("/api/sb-yoz", "/api/tomon", "/api/ai-savol", "/api/laboratoriya", "/api/tender-p1")) assertFalse(oflaynOqish(p, "POST", amal("qoldiq")), p)
        for (p in listOf("/api/hujjat-ol?id=1", "/api/hujjat-maydoni-ol?id=1", "/api/sessiya", "/api/qulf", "/api/telegram")) assertFalse(oflaynOqish(p, "GET", null), p)
        // A write without a network keeps its own answer and does not touch the line.
        javob = KRes(0, null, "NETWORK")
        assertEquals(0, tr().call("/api/sb-yoz", "POST", amal("bux_kassa_yoz_v1")).status)
        assertTrue(eski.isEmpty() && x.joy.isEmpty())
        // The read actions exist on the server and the device gateway opens them.
        val bff = repo("frontend/functions/api/mobil/bff.ts")
        listOf("'kontekst'", "'qoldiq'", "'royxat'", "'tarix'", "'kochirish_royxat'", "new Set(['joylar_ol', 'doska'])").forEach { assertTrue(it in bff, it) }
    }

    @Test fun the_line_shows_tashkent_time_and_is_translated() {
        assertEquals("30.12.2026 14:05", eskiVaqtMatni(1_798_621_500_000L))
        assertEquals("01.01.1970 05:00", eskiVaqtMatni(0))
        assertTrue("\"Internet yo‘q. Ko‘rsatilgan ma’lumot\"" in repo("frontend/src/i18n/lugat/qism/ilova-oflayn.json"))
        val papka = File("build/asbob-ekran").apply { mkdirs() }
        val sahna = ImageComposeScene(780, 200, Density(2f)) { QuraiTheme(true, variantA = true) { KEskiQator(1_798_621_500_000L, { it }) } }
        try {
            val bayt = requireNotNull(sahna.render().encodeToData(EncodedImageFormat.PNG)).bytes
            File(papka, "oflayn-qator.png").writeBytes(bayt)
            assertTrue(bayt.size > 1_000, "bo‘sh chizildi")
        } finally { sahna.close() }
    }
}
