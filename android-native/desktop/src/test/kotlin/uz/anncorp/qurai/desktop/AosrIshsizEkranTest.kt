package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.text.AnnotatedString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import uz.anncorp.qurai.ui.aosr.AosrApi
import uz.anncorp.qurai.ui.aosr.AosrBolimi
import uz.anncorp.qurai.ui.aosr.AosrContext
import uz.anncorp.qurai.ui.aosr.AosrObyekt
import uz.anncorp.qurai.ui.aosr.AosrUploader
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport

/** The AOSR screen shared by Windows and Android, clicked on synthetic answers: an act without an estimate work is asked for one before anything is written. */
class AosrIshsizEkranTest {
    @get:Rule val ui = createComposeRule()
    private val yozuvlar = java.util.concurrent.CopyOnWriteArrayList<JsonObject>()
    @Volatile private var tarmoq = true

    private fun JsonObject.s(k: String) = (this[k] as? JsonPrimitive)?.content
    private fun amallar() = yozuvlar.map { it.s("amal") }

    private fun och(aktlar: String = "") {
        val tr = KTransport { path, _, b ->
            val javob = when {
                path == "/api/sb-yoz" && !tarmoq -> null
                path == "/api/sb-yoz" -> { yozuvlar += b!!; """{"ok":true,"id":80,"versiya":1,"takror":false}""" }
                b?.s("jadval") == "t2_aosr_reestr_v2" -> """{"ok":true,"qatorlar":[$aktlar]}"""
                b?.s("jadval") == "t2_aosr_coverage" -> """{"ok":true,"qatorlar":[{"qator_id":1,"kod":"E1","nom":"Sinov kolonna montaji","birlik":"m3","fakt_hajm":7,"yashirin":true,"akt_bor":false}]}"""
                else -> """{"ok":true,"qatorlar":[]}"""
            }
            if (javob == null) KRes(0, null) else KRes(200, Json.parseToJsonElement(javob))
        }
        val c = AosrContext(
            api = AosrApi(tr, 1) { java.util.UUID.randomUUID().toString() }, obyektlar = listOf(AosrObyekt(101, "Sinov obyekt")), obyektBoshlang = 101, role = "boss",
            t = { it }, nowMillis = { 1_797_753_600_000L }, uploader = AosrUploader { _, _, _, _ -> KOut.Ok(1L) }, pickFile = { null },
        )
        ui.mainClock.autoAdvance = false
        ui.setContent { QobiqATheme(false) { Column(Modifier.verticalScroll(rememberScrollState())) { AosrBolimi(c) } } }
    }

    private fun yur() { repeat(10) { ui.mainClock.advanceTimeBy(100); Thread.sleep(10) } }
    private fun bor(matn: String) = ui.onAllNodesWithText(matn, substring = true, useUnmergedTree = true).fetchSemanticsNodes().isNotEmpty()
    private fun kut(matn: String) { repeat(100) { if (bor(matn)) return; yur() }; throw AssertionError("ekranda yo'q: $matn") }
    // Semantics actions, not pointer input: the form is longer than the test window, and performScrollTo never returns while the clock is stepped by hand.
    private fun bos(matn: String) {
        kut(matn)
        ui.onAllNodes(hasText(matn) and hasClickAction()).onFirst().performSemanticsAction(SemanticsActions.OnClick); yur()
    }
    private fun belgila() { kut("Sinov kolonna montaji"); ui.onAllNodes(isToggleable()).onFirst().performSemanticsAction(SemanticsActions.OnClick); yur() }
    /** The second text field of the form is the title. */
    private fun nomYoz() { ui.onAllNodes(hasSetTextAction())[1].performSemanticsAction(SemanticsActions.SetText) { it(AnnotatedString("Sinov akti")) }; yur() }

    @Test fun new_act_asks_for_the_work_then_links_it() {
        och(); bos("Yangi akt"); kut("Akt qaysi ishni yopishini tanlang."); nomYoz(); bos("Saqlash")
        kut("Akt saqlanmadi: qaysi smeta ishiga"); assertTrue(yozuvlar.isEmpty())
        belgila(); assertTrue(!bor("Akt saqlanmadi"))
        // The network drops: nothing is written, the ticked work stays, the next press saves and links.
        tarmoq = false; bos("Saqlash"); yur(); assertTrue(yozuvlar.isEmpty()); assertTrue(bor("Sinov kolonna montaji"))
        tarmoq = true; bos("Saqlash"); kut("✓ Akt saqlandi")
        assertEquals(listOf("aosr_yoz_v2", "aosr_bog_saqla"), amallar()); assertEquals("[1]", yozuvlar[1]["qator_ids"].toString())
    }

    @Test fun unlinked_only_after_a_separate_confirm() {
        och(); bos("Yangi akt"); nomYoz(); bos("Saqlash"); bos("Ishga bog‘lamasdan saqlash"); assertTrue(yozuvlar.isEmpty())
        bos("Bog‘lamasdan saqlash"); kut("saqlandi, lekin smeta ishiga bog‘lanmagan"); assertEquals(listOf("aosr_yoz_v2"), amallar())
    }

    @Test fun an_old_unlinked_act_is_marked_and_saved_without_a_question() {
        och("""{"id":71,"raqam":"71","ish_nomi":"Eski akt","holat":"yangi","sana":"2026-12-10","versiya":3,"boglangan_ish_soni":0}""")
        kut("Smeta ishiga bog‘lanmagan"); bos("№ 71 · Eski akt"); bos("Saqlash"); kut("✓ Akt saqlandi")
        assertEquals(listOf("aosr_yoz_v2"), amallar()); assertEquals("71", yozuvlar[0].s("id"))
    }
}
