@file:OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)

package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.SemanticsNodeInteractionsProvider
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.test.rightClick
import androidx.compose.ui.test.withKeyDown
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import uz.anncorp.qurai.ui.menyu.QBand
import uz.anncorp.qurai.ui.menyu.QMenyuli
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.data.GenItem

/** The real composables, headless: every new menu is opened with the right mouse button and every shortcut is pressed. */
class QulaylikUiTest {
    @get:Rule val ui = createComposeRule()

    private fun korsat(content: @Composable () -> Unit) = ui.setContent { QuraiTheme(false, variantA = true) { content() } }

    private fun SemanticsNodeInteractionsProvider.ongTugma(tag: String) = onNodeWithTag(tag).performMouseInput { rightClick() }
    private fun bos(matn: String) = ui.onNodeWithText(matn).performClick()
    private fun tugma(tag: String, k: Key) = ui.onNodeWithTag(tag).performKeyInput { pressKey(k) }
    private fun ctrl(tag: String, k: Key) = ui.onNodeWithTag(tag).performKeyInput { withKeyDown(Key.CtrlLeft) { pressKey(k) } }

    @Composable
    private fun qator(tag: String) = Text(tag, Modifier.fillMaxWidth().height(32.dp).testTag(tag))

    @Test fun qator_ong_tugma_enter_va_strelkalar() {
        val hodisa = mutableListOf<String>()
        korsat {
            Column {
                listOf("bir", "ikki").forEach { n ->
                    QatorMenyu({ listOf(QBand("Amal $n") { hodisa += "menyu $n" }) }, Modifier.testTag("q-$n"), onEnter = { hodisa += "enter $n" }) { qator(n) }
                }
            }
        }
        ui.ongTugma("bir"); bos("Amal bir")
        ui.onNodeWithTag("bir", useUnmergedTree = true).performClick()
        ui.waitForIdle()
        ui.onNode(androidx.compose.ui.test.isFocused()).performKeyInput { pressKey(Key.Enter) }
        ui.onNode(androidx.compose.ui.test.isFocused()).performKeyInput { pressKey(Key.DirectionDown) }
        ui.onNode(androidx.compose.ui.test.isFocused()).performKeyInput { pressKey(Key.Enter) }
        ui.onNode(androidx.compose.ui.test.isFocused()).performKeyInput { pressKey(Key.DirectionUp) }
        ui.onNode(androidx.compose.ui.test.isFocused()).performKeyInput { pressKey(Key.Enter) }
        assertEquals(listOf("menyu bir", "enter bir", "enter ikki", "enter bir"), hodisa)
    }

    @Test fun belgi_qatori_menyusi() {
        var belgi = false; var hammasi = 0; var hech = 0
        korsat { BelgiQator(false, true, "matn", { belgi = true }, { hammasi++ }, { hech++ }) { qator("b") } }
        ui.ongTugma("b"); bos("Belgilash")
        ui.ongTugma("b"); bos("Hammasini belgilash")
        ui.ongTugma("b"); bos("Belgilarni olib tashlash")
        ui.ongTugma("b"); ui.onNodeWithText("Nusxalash").assertExistsAndClose()
        assertEquals(true, belgi); assertEquals(1, hammasi); assertEquals(1, hech)
    }

    private fun androidx.compose.ui.test.SemanticsNodeInteraction.assertExistsAndClose() { assertExists(); performClick() }

    @Test fun paket_xotira_savat_va_hujjat_bandlari_ochiladi() {
        val h = mutableListOf<String>()
        val item = GenItem(key = "k", type = "f2", title = "Akt", params = emptyMap(), state = "tayyor", amount = null, formats = listOf("xlsx"), previewable = true)
        korsat {
            Column {
                QMenyuli({ paketBandlari(false, true, { h += "tanla" }, { h += "faqat" }, { h += "hammasi" }, { h += "hech" }, {}) }) { qator("paket") }
                QMenyuli({ xotiraBandlari("Qo‘shish", { h += "qosh" }, {}) }) { qator("xotira") }
                QMenyuli({ savatBandlari({ h += "olib" }, {}) }) { qator("savat") }
                DocRow(item, false, { h += "korish" }) { h += "yasa $it" }
            }
        }
        for (band in listOf("Tanlash", "Faqat shuni tanlash", "Hammasini tanlash", "Tanlovni bekor qilish")) { ui.ongTugma("paket"); bos(band) }
        ui.ongTugma("xotira"); bos("Qo‘shish")
        ui.ongTugma("savat"); bos("Olib tashlash")
        ui.onNodeWithText("Akt").performMouseInput { rightClick() }; ui.onNodeWithText("Ko‘rish (bepul)", substring = false).assertExists()
        ui.onNodeWithText("Nusxalash").assertExists()
        assertEquals(listOf("tanla", "faqat", "hammasi", "hech", "qosh", "olib"), h)
    }

    @Test fun bosh_joy_menyusi() {
        val h = mutableListOf<String>()
        korsat { QMenyuli({ sahifaBandlari({ h += "yangila" }, { h += "orqaga" }, { h += "qidir" }, { h += "chat" }) }) { qator("sahifa") } }
        for (band in listOf("Orqaga (Alt+←)", "Yangilash (F5)", "Qidirish (Ctrl+K)", "Yangi suhbat (Ctrl+N)")) { ui.ongTugma("sahifa"); bos(band) }
        assertEquals(listOf("orqaga", "yangila", "qidir", "chat"), h)
    }

    @Test fun ctrl_s_va_esc() {
        var saqlandi = 0; var mumkin = false; var tozalandi = 0
        korsat {
            Column {
                androidx.compose.foundation.layout.Box(Modifier.ctrlS(mumkin) { saqlandi++ }) { uz.anncorp.qurai.ui.components.QInput("", {}, Modifier.testTag("forma")) }
                androidx.compose.foundation.layout.Box(Modifier.ctrlS(true) { saqlandi += 10 }) { uz.anncorp.qurai.ui.components.QInput("", {}, Modifier.testTag("tayyor")) }
                uz.anncorp.qurai.ui.components.QInput("abc", {}, Modifier.testTag("qidiruv").escTozala("abc") { tozalandi++ })
            }
        }
        ui.onNodeWithTag("forma").performClick(); ctrl("forma", Key.S)
        assertEquals(0, saqlandi)
        ui.onNodeWithTag("tayyor").performClick(); ctrl("tayyor", Key.S)
        assertEquals(10, saqlandi)
        ui.onNodeWithTag("qidiruv").performClick(); tugma("qidiruv", Key.Escape)
        assertEquals(1, tozalandi)
    }

    @Test fun veb_asbobning_oz_ekrani() {
        listOf("laboratoriya", "nazorat", "zakazchik", "yetkazuvchi").forEach { assertEquals(it, vebNativ("/admin/$it")); Mod.of(it) }
        assertNull(vebNativ("/admin/subpudrat"))
        assertNull(vebNativ("/admin/nazorat?id=5"))
        assertNull(vebNativ("/admin/buxgalteriya"))
        val asboblar = uz.anncorp.smeta.core.qobiq.AsbobKatalog.asboblar.filter { a ->
            val n = uz.anncorp.smeta.core.qobiq.QobiqNav.asbobNishoni(a, Mod.ids, uz.anncorp.smeta.core.qobiq.QobiqPlatforma.WINDOWS)
            n is uz.anncorp.smeta.core.qobiq.QobiqNishon.Veb && vebNativ(n.biletYol) != null
        }.map { it.id }.toSet()
        assertEquals(setOf("laboratoriya", "nazorat", "zakazchik", "yetkazuvchi"), asboblar)
    }

    /** Every Windows-only text used by the sources has ru and en; the two files hold the same keys. */
    @Test fun tarjimalar_toliq() {
        assertEquals(DesktopMatn.kalitlar("ru"), DesktopMatn.kalitlar("en"))
        val kod = java.io.File("src/main/kotlin").walkTopDown().filter { it.extension == "kt" }.joinToString("\n") { it.readText() }
        val ishlatilgan = Regex("wt\\(\"([^\"$]+)\"\\)").findAll(kod).map { it.groupValues[1] }.toMutableSet()
        ishlatilgan += ZIDDIYAT_MATNI
        ishlatilgan += listOf("Smeta", "F-2 aktlar", "Fakt", "Hujjatlar", "Tanlash", "Tanlovdan olib tashlash", "Belgilash", "Belgini olib tashlash")
        assertEquals(emptyList<String>(), ishlatilgan.filter { it !in DesktopMatn.kalitlar("ru") })
    }
}
