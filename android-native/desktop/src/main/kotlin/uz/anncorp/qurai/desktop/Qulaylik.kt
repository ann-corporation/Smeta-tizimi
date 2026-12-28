package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import uz.anncorp.qurai.ui.menyu.QMenyuli
import uz.anncorp.qurai.ui.menyu.qNusxalovchi
import uz.anncorp.qurai.ui.theme.Q
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import uz.anncorp.qurai.ui.menyu.QBand

/** Ctrl+S saves the form that holds the focus; while saving is not possible the key does nothing. */
fun Modifier.ctrlS(mumkin: Boolean, saqla: () -> Unit): Modifier = onPreviewKeyEvent { e ->
    if (e.type == KeyEventType.KeyDown && e.isCtrlPressed && e.key == Key.S) { if (mumkin) saqla(); true } else false
}

/** Esc empties a filled search field; an empty one leaves the key to the screen. */
fun Modifier.escTozala(soz: String, tozala: () -> Unit): Modifier = onPreviewKeyEvent { e ->
    if (e.type == KeyEventType.KeyDown && e.key == Key.Escape && soz.isNotEmpty()) { tozala(); true } else false
}

/** Right click on an empty place of a page: what the shell itself can do there ([orqaga] = null when there is nothing to go back to). */
fun sahifaBandlari(yangila: () -> Unit, orqaga: (() -> Unit)?, qidir: () -> Unit, yangiSuhbat: () -> Unit): List<QBand> = listOfNotNull(
    orqaga?.let { QBand(wt("Orqaga") + " (Alt+←)", ishlat = it) },
    QBand(wt("Yangilash") + " (F5)", ishlat = yangila),
    QBand(wt("Qidirish") + " (Ctrl+K)", ishlat = qidir),
    QBand(wt("Yangi suhbat") + " (Ctrl+N)", ishlat = yangiSuhbat),
)

/** Windows-only texts the site dictionary does not have (resources/desktop-i18n); anything else goes to the shared [st]. */
object DesktopMatn {
    private val jadval: Map<String, Map<String, String>> by lazy { listOf("ru", "en").associateWith(::yukla) }
    private fun yukla(til: String): Map<String, String> =
        DesktopMatn::class.java.getResourceAsStream("/desktop-i18n/$til.json")?.bufferedReader(Charsets.UTF_8)?.use { r ->
            Json.parseToJsonElement(r.readText()).jsonObject.mapValues { it.value.jsonPrimitive.content }
        }.orEmpty()
    fun kalitlar(til: String): Set<String> = jadval[til]?.keys.orEmpty()
    fun matn(uz: String, til: String): String? = jadval[til]?.get(uz)
}

fun wt(uz: String): String = DesktopMatn.matn(uz, I18n.lang) ?: st(uz)

/**
 * A list row that behaves like a desktop row: click or Tab focuses it, up / down moves to the neighbour row, Enter runs [onEnter],
 * right click or the Menu key (Shift+F10) opens [bandlar].
 */
@Composable
fun QatorMenyu(bandlar: () -> List<QBand>, modifier: Modifier = Modifier, onEnter: () -> Unit = {}, content: @Composable () -> Unit) {
    val fokus = remember { FocusRequester() }
    val surish = LocalFocusManager.current
    var faol by remember { mutableStateOf(false) }
    QMenyuli(bandlar, modifier.fillMaxWidth()) {
        Box(
            Modifier.fillMaxWidth()
                .onKeyEvent { e ->
                    if (e.type != KeyEventType.KeyDown) return@onKeyEvent false
                    when (e.key) {
                        Key.DirectionDown -> surish.moveFocus(FocusDirection.Down)
                        Key.DirectionUp -> surish.moveFocus(FocusDirection.Up)
                        Key.Enter, Key.NumPadEnter -> { onEnter(); true }
                        else -> false
                    }
                }
                .pointerInput(Unit) {
                    awaitPointerEventScope { while (true) if (awaitPointerEvent(PointerEventPass.Initial).type == PointerEventType.Press) runCatching { fokus.requestFocus() } }
                }
                .focusRequester(fokus).onFocusChanged { faol = it.isFocused }.focusable()
                .background(if (faol) Q.colors.accentSoft else Color.Transparent),
        ) { content() }
    }
}

/** A row with a check box: Enter toggles it, the menu also checks / unchecks the whole list and copies the row. */
@Composable
fun BelgiQator(belgili: Boolean, mumkin: Boolean, matn: String, onAlmash: () -> Unit, hammasi: (() -> Unit)? = null, hech: (() -> Unit)? = null, content: @Composable () -> Unit) {
    val nusxa = qNusxalovchi()
    QatorMenyu({ belgiBandlari(belgili, mumkin, onAlmash, hammasi, hech) { nusxa(matn) } }, onEnter = { if (mumkin) onAlmash() }, content = content)
}

fun belgiBandlari(belgili: Boolean, mumkin: Boolean, onAlmash: () -> Unit, hammasi: (() -> Unit)?, hech: (() -> Unit)?, nusxa: () -> Unit): List<QBand> = listOfNotNull(
    QBand(wt(if (belgili) "Belgini olib tashlash" else "Belgilash"), yoqilgan = mumkin, ishlat = onAlmash),
    hammasi?.let { QBand(wt("Hammasini belgilash"), yoqilgan = mumkin, ishlat = it) },
    hech?.let { QBand(wt("Belgilarni olib tashlash"), yoqilgan = mumkin, ishlat = it) },
    QBand(wt("Nusxalash"), ishlat = nusxa),
)

/** Catalogue tools whose site page has a native Windows cabinet (the same screen the Bitim tab opens): page path -> `Mod.id`. `/admin/subpudrat` stays a site page: the split-work tool is only there. */
private val VEB_NATIV: Map<String, String> = listOf("laboratoriya", "nazorat", "zakazchik", "yetkazuvchi").associateBy { "/admin/$it" }

/** The own screen for a site page path, or null when the page stays a site page (a deep link with `?id=` also stays). */
fun vebNativ(biletYol: String): String? = VEB_NATIV[biletYol]
