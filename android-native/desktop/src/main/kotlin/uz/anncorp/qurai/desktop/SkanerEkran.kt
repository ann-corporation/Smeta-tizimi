package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.UPLOAD_MAX_BYTES
import uz.anncorp.smeta.core.data.sha256Hex
import uz.anncorp.smeta.core.skaner.OchiqQrManba
import uz.anncorp.smeta.core.skaner.QrAmal
import uz.anncorp.smeta.core.skaner.QrNatija
import uz.anncorp.smeta.core.skaner.QrXulosa
import uz.anncorp.smeta.core.skaner.ShlyuzQrManba
import uz.anncorp.smeta.core.skaner.SkanBet
import uz.anncorp.smeta.core.skaner.SkanFayl
import uz.anncorp.smeta.core.skaner.SkanIsh
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanMaydon
import uz.anncorp.smeta.core.skaner.SkanTaklif
import uz.anncorp.smeta.core.skaner.SkanYuboruvchi
import uz.anncorp.smeta.core.skaner.quraiQrHavola
import uz.anncorp.smeta.core.skaner.skanPdf
import uz.anncorp.smeta.core.skaner.skanTakliflari
import uz.anncorp.smeta.feature.skaner.qrKiritma
import uz.anncorp.smeta.feature.skaner.skanNomzodlari
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.File
import java.time.LocalDate
import java.util.UUID
import javax.imageio.ImageIO

/*
 * Windows «Skaner / QR»: a QURAI verification link or document code is checked on the public endpoints; a paper copy that already
 * is a file (PDF or photo) gets the same «Nima qilamiz?» destinations as on the phone. There is no camera and no image QR decoder.
 */

/** A picked file prepared for upload: [pdf] is what goes up, [jpeg] is set only when the source was a picture. */
class SkanHujjat(val nom: String, val pdf: ByteArray, val jpeg: ByteArray?)

private const val RASM_MAX = 2400

/** PDF as is; a picture becomes a one-page PDF (downscaled, metadata dropped). null = unreadable or too large. */
fun skanHujjat(fayl: String, bytes: ByteArray): SkanHujjat? {
    val nom = fayl.substringBeforeLast('.').take(80).ifBlank { "Hujjat" }
    if (fayl.lowercase().endsWith(".pdf")) {
        val pdfmi = bytes.size > 4 && String(bytes, 0, 4, Charsets.US_ASCII) == "%PDF"
        return if (pdfmi && bytes.size <= UPLOAD_MAX_BYTES) SkanHujjat(nom, bytes, null) else null
    }
    val src = runCatching { ImageIO.read(bytes.inputStream()) }.getOrNull() ?: return null
    val k = minOf(1.0, RASM_MAX.toDouble() / maxOf(src.width, src.height))
    val w = (src.width * k).toInt().coerceAtLeast(1)
    val h = (src.height * k).toInt().coerceAtLeast(1)
    val rgb = BufferedImage(w, h, BufferedImage.TYPE_INT_RGB)
    rgb.createGraphics().apply {
        color = java.awt.Color.WHITE; fillRect(0, 0, w, h)
        drawImage(src.getScaledInstance(w, h, java.awt.Image.SCALE_SMOOTH), 0, 0, null); dispose()
    }
    val jpeg = ByteArrayOutputStream().also { ImageIO.write(rgb, "jpg", it) }.toByteArray()
    val pdf = skanPdf(listOf(SkanBet(jpeg, w, h)))
    return if (pdf.size <= UPLOAD_MAX_BYTES) SkanHujjat(nom, pdf, jpeg) else null
}

private fun qrXulosaMatni(x: QrXulosa) = when (x) {
    QrXulosa.HAQIQIY -> "Haqiqiy: imzolangan va o'zgarmagan"
    QrXulosa.IMZOSIZ -> "Tizimda bor, lekin hali imzolanmagan"
    QrXulosa.ESKIRGAN -> "Eskirgan nusxa: hujjatning yangiroq nashri bor"
    QrXulosa.OZGARGAN -> "Imzodan keyin hujjat o'zgargan"
    QrXulosa.BEKOR -> "Bekor qilingan: hujjat o'chirilgan"
    QrXulosa.NOTOGRI -> "Imzo tekshiruvidan o'tmadi. Ishonmang."
    QrXulosa.TOPILMADI -> "Topilmadi: tizimda bunday hujjat yo'q"
    QrXulosa.ANIQLANMADI -> "Tekshirib bo'lmadi. Bu hujjat haqida xulosa yo'q."
}

private fun manzilMatni(m: SkanManzil) = when (m) {
    SkanManzil.AOSR -> "AOSR ga qog'oz skan"; SkanManzil.F2 -> "F-2 aktiga qog'oz skan"; SkanManzil.KIRIM -> "Ombor kirimiga nakladnoy"
    SkanManzil.SHARTNOMA -> "Shartnomaga biriktirish"; SkanManzil.CHAT -> "Suhbatga xabar yozish"; SkanManzil.FAYL -> "Obyekt fayllariga saqlash"
}

/** The job of one confirmed send: its id is the idempotency key, so «Qayta yuborish» never creates a second document. */
private class SkanYuborish(val id: String, val papka: File, var payload: String, val sarlavha: String)

private fun tayyorla(c: Ctx, obyektId: Long?, h: SkanHujjat, nom: String, manzil: SkanManzil, manzilId: Long?, izoh: String?, sarlavha: String): SkanYuborish {
    val id = UUID.randomUUID().toString()
    val d = File(AppPaths.root, "skaner/$id").apply { mkdirs() }
    fun yoz(n: String, b: ByteArray) = SkanFayl(File(d, n).apply { writeBytes(b) }.absolutePath, sha256Hex(b))
    val pdf = yoz("skan.pdf", h.pdf)
    val betlar = if (manzil == SkanManzil.KIRIM) listOfNotNull(h.jpeg?.let { yoz("bet-0.jpg", it) }) else emptyList()
    val ish = SkanIsh(c.place.companyId, obyektId, manzil, manzilId, null, nom, pdf, betlar, LocalDate.now().toString(), izoh)
    return SkanYuborish(id, d, ish.json(), sarlavha)
}

private fun xatoMatni(r: ApiResult): String =
    if (r.status == 0) "Internet yo'q: fayl yuborilmadi. Aloqa qaytganda «Qayta yuborish» ni bosing."
    else ((r.body as? JsonObject)?.get("error") as? JsonPrimitive)?.content ?: "Yuborilmadi (${r.status})"

/** Server texts of the QR verdict are keys of the site dictionary. */
private fun saytMatni(k: String): String = uz.anncorp.smeta.core.i18n.SiteI18n.t(k, DesktopPrefs.lang)

@Composable
fun SkanerEkran(c: Ctx) {
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        // ---- QR / code
        var kiritma by remember { mutableStateOf("") }
        var natija by remember { mutableStateOf<QrNatija?>(null) }
        var begona by remember { mutableStateOf(false) }
        var tekshirilmoqda by remember { mutableStateOf(false) }
        val manba = remember { ShlyuzQrManba(c.sv.api, OchiqQrManba(OkHttpClient(), BuildInfo.API_BASE.toHttpUrl())) }
        fun tekshir(qiymat: String) {
            if (tekshirilmoqda || qiymat.isBlank()) return
            natija = null
            val havola = quraiQrHavola(qrKiritma(qiymat, BuildInfo.API_BASE), BuildInfo.API_BASE)
            begona = havola == null
            if (havola == null) return
            tekshirilmoqda = true
            scope.launch { natija = manba.holat(havola); tekshirilmoqda = false }
        }
        QSectionLabel(T("QR tekshirish"))
        QInput(kiritma, { kiritma = it }, Modifier.fillMaxWidth(), placeholder = T("Hujjat havolasi yoki kodi"))
        QButton(T("Tekshirish"), { tekshir(kiritma) }, kind = QButtonKind.Primary, loading = tekshirilmoqda, enabled = !c.sv.demo && kiritma.isNotBlank())
        if (begona) QNote(T("Bu QURAI hujjat QR kodi emas. Havola ochilmaydi."), tone = QTone.Danger)
        natija?.let { n ->
            QNote(n.sarlavha?.let(::saytMatni) ?: T(qrXulosaMatni(n.xulosa)), tone = when (n.xulosa) { QrXulosa.HAQIQIY -> QTone.Ok; QrXulosa.NOTOGRI, QrXulosa.BEKOR, QrXulosa.OZGARGAN -> QTone.Danger; else -> QTone.Warn })
            n.izoh?.let { QHint(saytMatni(it)) }
            if (n.ozgargan.isNotEmpty()) QHint(n.ozgargan.joinToString(", ") { saytMatni(it) })
            val hujjat = listOfNotNull(n.turi?.let(::saytMatni), n.tahrir, n.kompaniya, n.sana?.take(10)).joinToString(" · ")
            if (hujjat.isNotEmpty()) Text(hujjat, style = Q.type.bodySmall, color = Q.colors.text)
            n.imzolar.forEach { i -> QListRow(listOf(i.kim, i.rol).filter { it.isNotBlank() }.joinToString(" · "), sub = listOf(i.kompaniya, i.vaqt.take(10), T(qrXulosaMatni(i.holat))).filter { it.isNotBlank() }.joinToString(" · ")) }
            if (n.bogliq.isNotEmpty()) QHint(n.bogliq.joinToString(" · ") { it.nom })
            n.korishIzoh?.let { QHint(saytMatni(it)) }
            n.amal.izoh?.let { QHint(saytMatni(it)) }
            QButton(
                n.amal.nom?.let(::saytMatni) ?: T(when (n.amal.tur) { QrAmal.Tur.JORIY_NUSXA -> "Joriy nusxani ko'rish"; QrAmal.Tur.SAYTDA, QrAmal.Tur.SERVER -> "Tekshiruv sahifasini ochish"; QrAmal.Tur.QAYTA -> "Qayta tekshirish" }),
                { if (n.amal.tur == QrAmal.Tur.QAYTA) tekshir(n.amal.havola) else runCatching { java.awt.Desktop.getDesktop().browse(java.net.URI(n.amal.havola)) } },
            )
        }

        // ---- a paper copy that is already a file
        QSectionLabel(T("Skan fayli: Nima qilamiz?"))
        if (c.sv.demo) { QHint(T("Demo rejimida fayl yuborilmaydi")); return@Column }
        var hujjat by remember(c.place.companyId) { mutableStateOf<SkanHujjat?>(null) }
        var nom by remember(hujjat) { mutableStateOf(hujjat?.nom.orEmpty()) }
        var obyekt by remember(c.place.companyId) { mutableStateOf(c.obj) }
        var takliflar by remember(hujjat, obyekt) { mutableStateOf<List<SkanTaklif>?>(null) }
        var tasdiq by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }
        var navbat by remember(c.place.companyId) { mutableStateOf<SkanYuborish?>(null) }
        var band by remember { mutableStateOf(false) }
        var xabar by remember { mutableStateOf<Pair<Boolean, String>?>(null) }

        fun yubor(job: SkanYuborish) {
            if (band) return
            band = true; xabar = null; navbat = job
            scope.launch {
                val r = withContext(Dispatchers.IO) {
                    SkanYuboruvchi(c.sv.api, { runCatching { File(it).readBytes() }.getOrNull() }, { _, p -> job.payload = p },
                        { _, _, _ -> ApiResult(422, JsonObject(emptyMap()), "BAD_PAYLOAD") }).yubor(job.id, job.payload)
                }
                band = false
                if (r.ok) { xabar = true to "✓ ${job.sarlavha}"; job.papka.deleteRecursively(); navbat = null; hujjat = null }
                else xabar = false to xatoMatni(r)
            }
        }

        QButton(T("PDF yoki rasm tanlash"), {
            val f = pickFile(T("Skan faylini tanlang")) ?: return@QButton
            xabar = null; navbat = null; band = true
            scope.launch {
                val h = withContext(Dispatchers.IO) { runCatching { if (f.length() > 4L * UPLOAD_MAX_BYTES) null else skanHujjat(f.name, f.readBytes()) }.getOrNull() }
                band = false
                if (h == null) xabar = false to T("Faylni o'qib bo'lmadi yoki 12 MB dan katta (PDF yoki rasm).") else hujjat = h
            }
        }, enabled = !band)
        xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
        navbat?.let { job -> if (!band && xabar?.first == false) QButton(T("Qayta yuborish"), { yubor(job) }, kind = QButtonKind.Primary) }

        val h = hujjat ?: return@Column
        QHint("1 " + T("bet") + " · ≈ " + skanHajm(h.pdf.size.toLong()))
        QInput(nom, { nom = it.take(80) }, Modifier.fillMaxWidth(), label = T("Hujjat nomi"))
        QSelect(obyekt, c.objects, { it.nom }, { obyekt = it }, title = T("Obyekt"), fill = true)
        androidx.compose.runtime.LaunchedEffect(h, obyekt) {
            val n = runCatching { skanNomzodlari(c.sv.api, c.place.companyId, obyekt?.id, LocalDate.now()) }.getOrDefault(emptyList())
            takliflar = skanTakliflari(n, "", SkanMaydon(), LocalDate.now().toString())
                // A receipt links page pictures as evidence, so it needs a picture, not a ready PDF.
                .filter { it.nomzod.manzil != SkanManzil.KIRIM || h.jpeg != null }.take(12)
        }
        fun soraladi(sarlavha: String, nishon: String, manzil: SkanManzil, id: Long?, izoh: String?) {
            val o = obyekt
            tasdiq = "$sarlavha: $nishon" to { yubor(tayyorla(c, o?.id, h, nom.ifBlank { h.nom }, manzil, id, izoh, sarlavha)) }
        }
        val t = takliflar
        if (t == null) QLoading() else t.forEach { x ->
            val s = T(manzilMatni(x.nomzod.manzil))
            QListRow(x.nomzod.nom, sub = listOf(s, x.nomzod.izoh).filter { it.isNotBlank() }.joinToString(" · "),
                onClick = { if (obyekt != null || x.nomzod.manzil == SkanManzil.SHARTNOMA) soraladi(s, x.nomzod.nom, x.nomzod.manzil, x.nomzod.id, x.nomzod.nom.takeIf { x.nomzod.manzil == SkanManzil.KIRIM }) })
        }
        obyekt?.let { o ->
            val s = T(manzilMatni(SkanManzil.FAYL))
            QButton(s, { soraladi(s, o.nom, SkanManzil.FAYL, null, null) }, enabled = !band)
        }
        tasdiq?.let { (matn, amal) ->
            QDialog(T("Yuborish"), { tasdiq = null }, confirm = T("Yuborish"), confirmEnabled = !band, onConfirm = { tasdiq = null; amal() }) {
                Text(matn, style = Q.type.bodySmall, color = Q.colors.text)
                QHint("1 " + T("bet") + " · ≈ " + skanHajm(h.pdf.size.toLong()))
                QHint(T("Bu qog'oz hujjatning nusxasi, elektron imzo emas."))
            }
        }
    }
}

fun skanHajm(bayt: Long): String =
    if (bayt < 1024 * 1024) "${(bayt + 1023) / 1024} KB" else String.format(java.util.Locale.ROOT, "%.1f MB", bayt / 1048576.0)
