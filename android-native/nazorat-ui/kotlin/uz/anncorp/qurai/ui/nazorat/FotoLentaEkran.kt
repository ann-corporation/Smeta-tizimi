package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.feature.foto.FotoElement
import uz.anncorp.smeta.feature.foto.FotoNatija
import uz.anncorp.smeta.feature.foto.FotoRazdel
import uz.anncorp.smeta.feature.foto.FotoRoyxat
import uz.anncorp.smeta.feature.foto.FotoYuklagich
import uz.anncorp.smeta.feature.foto.fotoGuruhla
import uz.anncorp.smeta.feature.foto.fotoIzohi
import uz.anncorp.smeta.feature.foto.fotoPath
import uz.anncorp.smeta.feature.foto.manbaNomi
import uz.anncorp.smeta.feature.foto.oyOraligi
import uz.anncorp.smeta.feature.foto.parseFotoRoyxat
import java.time.YearMonth
import java.time.ZoneId

/*
 * The object's photo feed on the phone (site: FotoLenta): month and section filters, groups by date or section, tap = full screen.
 * Pictures come through FotoYuklagich, so each one either shows or says it did not load and offers a retry.
 */

private sealed interface LentaHolat {
    data object Yuklanmoqda : LentaHolat
    data class Tayyor(val r: FotoRoyxat) : LentaHolat
    data class Xato(val tarmoq: Boolean) : LentaHolat
}

private fun oyNomi(oy: String) = oy.takeLast(2) + "." + oy.take(4)

@Composable
fun FotoLentaEkran(api: BffApi, kompaniyaId: Long, obyektId: Long, lang: Lang, yuklagich: FotoYuklagich<ImageBitmap>, onSuratgaOlish: () -> Unit, modifier: Modifier = Modifier) {
    val t = remember(lang) { NMatn(lang) }
    var oy by remember(obyektId) { mutableStateOf<String?>(null) }
    var razdel by remember(obyektId) { mutableStateOf<FotoRazdel?>(null) }
    var rejimSana by remember(obyektId) { mutableStateOf(true) }
    var nonce by remember(obyektId) { mutableStateOf(0) }
    var holat by remember(obyektId) { mutableStateOf<LentaHolat>(LentaHolat.Yuklanmoqda) }
    var katta by remember(obyektId) { mutableStateOf<FotoElement?>(null) }
    LaunchedEffect(obyektId, oy, razdel?.razdelId, nonce) {
        holat = LentaHolat.Yuklanmoqda
        val o = oy?.let(::oyOraligi)
        val r = api.bff(fotoPath(kompaniyaId, obyektId, razdel?.razdelId, o?.first, o?.second))
        val d = if (r.ok) parseFotoRoyxat(r.body) else null
        holat = if (d != null) LentaHolat.Tayyor(d) else LentaHolat.Xato(r.networkError)
    }
    val oylar = remember { val b = YearMonth.now(ZoneId.of("Asia/Tashkent")); (0L..23L).map { b.minusMonths(it).toString() } }
    val royxat = (holat as? LentaHolat.Tayyor)?.r
    val guruhlar = remember(royxat, rejimSana) { royxat?.let { fotoGuruhla(it.fotolar, rejimSana) }.orEmpty() }

    LazyVerticalGrid(
        GridCells.Adaptive(108.dp), modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        item(key = "bosh", span = { GridItemSpan(maxLineSpan) }) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 4.dp)) {
                QButton(t("Suratga olish"), onSuratgaOlish, kind = QButtonKind.Primary, fill = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QSelect(oy ?: "", listOf("") + oylar, { if (it.isEmpty()) t("Barcha oylar") else oyNomi(it) }, { oy = it.ifEmpty { null } }, Modifier.weight(1f), minWidth = 100, fill = true)
                    val razdellar = royxat?.razdellar.orEmpty().filter { it.razdelId != null }
                    val tanlov = (listOf<FotoRazdel?>(null) + razdellar + listOfNotNull(razdel?.takeIf { r -> razdellar.none { it.razdelId == r.razdelId } }))
                    QSelect(razdel, tanlov, { r -> r?.let { "${it.nom ?: ""} (${it.soni})" } ?: t("Barcha razdellar") }, { razdel = it }, Modifier.weight(1f), placeholder = t("Barcha razdellar"), minWidth = 100, fill = true)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    QButton(t("Sana bo‘yicha"), { rejimSana = true }, kind = if (rejimSana) QButtonKind.Primary else QButtonKind.Secondary)
                    QButton(t("Razdel bo‘yicha"), { rejimSana = false }, kind = if (!rejimSana) QButtonKind.Primary else QButtonKind.Secondary)
                }
                if (royxat != null) {
                    val matn = if (royxat.jami > royxat.fotolar.size) t("Oxirgi {n} ta foto ko‘rsatildi, jami {j}. Qolganini oy bo‘yicha tanlang.", "n" to royxat.fotolar.size, "j" to royxat.jami) else t("Jami") + ": " + royxat.jami
                    Text(matn, style = Q.type.bodySmall, color = Q.colors.textDim)
                }
            }
        }
        when (val h = holat) {
            LentaHolat.Yuklanmoqda -> item(key = "yuk", span = { GridItemSpan(maxLineSpan) }) { QLoading() }
            is LentaHolat.Xato -> item(key = "xato", span = { GridItemSpan(maxLineSpan) }) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    QNote(t(if (h.tarmoq) "Internet yo‘q. Ulanganda qayta urining." else "Fotolar ro‘yxati ochilmadi."), tone = QTone.Warn)
                    QButton(t("Qayta urinish"), { nonce++ }, kind = QButtonKind.Secondary)
                }
            }
            is LentaHolat.Tayyor -> {
                if (guruhlar.isEmpty()) item(key = "bosh_royxat", span = { GridItemSpan(maxLineSpan) }) { QNote(t("Bu davrda foto yo‘q")) }
                guruhlar.forEach { g ->
                    item(key = "g" + g.kalit, span = { GridItemSpan(maxLineSpan) }) {
                        val sarlavha = if (rejimSana) formatDate(g.sarlavha) else if (g.kalit == "_yoq") t("Razdelsiz") else g.sarlavha
                        Text("$sarlavha (${g.fotolar.size})", style = Q.type.titleSmall, color = Q.colors.text, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
                    }
                    items(g.fotolar, key = { it.id }) { f -> FotoKatak(yuklagich, f.documentId, t, Modifier.fillMaxWidth().aspectRatio(1f), tavsif = fotoIzohi(f).ifEmpty { t(manbaNomi(f.manbaTuri)) }) { katta = f } }
                }
            }
        }
    }
    katta?.let { f -> FotoKatta(yuklagich, f, t) { katta = null } }
}

/** One picture: loading, the picture, or a visible reason with a retry on tap. */
@Composable
fun FotoKatak(yuklagich: FotoYuklagich<ImageBitmap>, documentId: Long, t: NMatn, modifier: Modifier = Modifier, tavsif: String? = null, onOch: (() -> Unit)? = null) {
    var nonce by remember(documentId) { mutableStateOf(0) }
    var n by remember(documentId) { mutableStateOf<FotoNatija<ImageBitmap>?>(yuklagich.keshdan(documentId)?.let { FotoNatija.Tayyor(it) }) }
    LaunchedEffect(documentId, nonce) { if (n !is FotoNatija.Tayyor) { n = null; n = yuklagich.kichik(documentId) } }
    val x = n as? FotoNatija.Xato
    val bosish = if (x != null) ({ if (x.qaytaBoladi) nonce++ }) else onOch
    Box(modifier.clip(Q.shape.small).background(Q.colors.surface3).let { if (bosish != null) it.clickable(onClick = bosish) else it }, contentAlignment = Alignment.Center) {
        when (val h = n) {
            null -> Icon(QIcons.Camera, null, Modifier.size(20.dp), tint = Q.colors.textMute)
            is FotoNatija.Tayyor -> Image(h.rasm, tavsif, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            is FotoNatija.Xato -> Column(Modifier.padding(6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Icon(QIcons.TriangleAlert, null, Modifier.size(18.dp), tint = Q.colors.warn)
                Text(t(if (h.qaytaBoladi) "Yuklanmadi. Qayta urinish uchun bosing" else "Rasm ochilmadi"), style = Q.type.labelSmall, color = Q.colors.textDim, textAlign = TextAlign.Center, maxLines = 3, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
private fun FotoKatta(yuklagich: FotoYuklagich<ImageBitmap>, f: FotoElement, t: NMatn, onYop: () -> Unit) {
    var nonce by remember(f.id) { mutableStateOf(0) }
    var n by remember(f.id) { mutableStateOf<FotoNatija<ImageBitmap>?>(null) }
    LaunchedEffect(f.id, nonce) { n = null; n = yuklagich.katta(f.documentId) }
    val h = n
    val x = h as? FotoNatija.Xato
    KattaRasm(
        sarlavha = formatDate(f.sana),
        izoh = listOfNotNull(f.razdelNom?.takeIf { it.isNotEmpty() }, t(manbaNomi(f.manbaTuri)), f.manbaNom?.takeIf { it.isNotEmpty() }).joinToString(" · "),
        tavsif = fotoIzohi(f).takeIf { it.isNotEmpty() }, rasm = (h as? FotoNatija.Tayyor)?.rasm, xato = x != null, t = t,
        onQayta = if (x?.qaytaBoladi == true) ({ nonce++ }) else null, onYop = onYop,
    )
}

/** To'liq ekran rasm (kattalashtirish bilan): foto lentasi va suhbat rasmi bitta ko'ruvchidan foydalanadi. */
@Composable
internal fun KattaRasm(sarlavha: String, izoh: String, tavsif: String?, rasm: ImageBitmap?, xato: Boolean, t: NMatn, onQayta: (() -> Unit)?, onYop: () -> Unit) {
    var kat by remember(sarlavha, izoh) { mutableStateOf(1f) }
    var dx by remember(sarlavha, izoh) { mutableStateOf(0f) }
    var dy by remember(sarlavha, izoh) { mutableStateOf(0f) }
    Dialog(onYop, DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxSize().background(Q.colors.bg).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(sarlavha, style = Q.type.titleSmall, color = Q.colors.text)
                    Text(izoh, style = Q.type.bodySmall, color = Q.colors.textDim, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                QButton(t("Yopish"), onYop, kind = QButtonKind.Secondary)
            }
            Box(
                Modifier.weight(1f).fillMaxWidth().clip(Q.shape.small).pointerInput(sarlavha, izoh) {
                    detectTransformGestures { _, pan, zoom, _ ->
                        kat = (kat * zoom).coerceIn(1f, 6f)
                        if (kat == 1f) { dx = 0f; dy = 0f } else { val mx = size.width * (kat - 1) / 2; val my = size.height * (kat - 1) / 2; dx = (dx + pan.x).coerceIn(-mx, mx); dy = (dy + pan.y).coerceIn(-my, my) }
                    }
                },
                contentAlignment = Alignment.Center,
            ) {
                when {
                    rasm != null -> Image(rasm, tavsif ?: t("Foto"), Modifier.fillMaxSize().graphicsLayer { scaleX = kat; scaleY = kat; translationX = dx; translationY = dy }, contentScale = ContentScale.Fit)
                    !xato -> QLoading()
                    else -> Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        QNote(t("Rasm ochilmadi"), tone = QTone.Warn)
                        if (onQayta != null) QButton(t("Qayta urinish"), onQayta, kind = QButtonKind.Secondary)
                    }
                }
            }
            tavsif?.let { Text(it, style = Q.type.bodyMedium, color = Q.colors.text) }
        }
    }
}
