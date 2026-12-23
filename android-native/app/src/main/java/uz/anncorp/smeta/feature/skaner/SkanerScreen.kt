package uz.anncorp.smeta.feature.skaner

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.skaner.QrAmal
import uz.anncorp.smeta.core.skaner.QrXulosa
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanTaklif
import uz.anncorp.smeta.core.ui.TouchTarget
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.docs.DocFiles
import uz.anncorp.smeta.feature.ombor.ScanDialog
import java.io.File
import java.util.UUID

private tailrec fun Context.activity(): Activity? = this as? Activity ?: (this as? ContextWrapper)?.baseContext?.activity()

/**
 * Scanner: opened by the round button in the middle of the bottom bar. The document scanner starts at once; after it the
 * «Nima qilamiz?» page offers where the scan goes. [onVeb] opens a page of our own server (verification).
 */
@Composable
fun SkanerScreen(onBack: () -> Unit, onOutbox: () -> Unit, onVeb: (String) -> Unit, vm: SkanViewModel = hiltViewModel()) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var qrKamera by rememberSaveable { mutableStateOf(false) }
    var avtoOchildi by rememberSaveable { mutableStateOf(false) }
    // The camera app writes into this file; kept across process death together with the continuation flag.
    var kameraFayl by rememberSaveable { mutableStateOf<String?>(null) }
    var davom by rememberSaveable { mutableStateOf(false) }
    val nom = stringResource(R.string.skan_hujjat) + " " + remember { java.time.LocalDate.now().toString() }

    fun keldi(uris: List<Uri>) { vm.betlarKeldi(uris, nom, ui.ochiq.takeIf { davom }) }

    val surat = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val f = kameraFayl?.let(::File)
        kameraFayl = null
        if (ok && f != null) keldi(listOf(Uri.fromFile(f)))
    }
    fun suratgaOl() {
        val f = File(context.cacheDir, "shared").apply { mkdirs() }.resolve("skan-${UUID.randomUUID().toString().take(8)}.jpg")
        kameraFayl = f.absolutePath
        runCatching { surat.launch(androidx.core.content.FileProvider.getUriForFile(context, context.packageName + ".files", f)) }
    }
    val ruxsatKerak = stringResource(R.string.skan_kamera_ruxsat)
    val ruxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ha ->
        if (ha) suratgaOl() else Toast.makeText(context, ruxsatKerak, Toast.LENGTH_LONG).show()
    }
    fun kamera() {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) suratgaOl()
        else ruxsat.launch(Manifest.permission.CAMERA)
    }

    val skaner = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK) {
            val uris = GmsDocumentScanningResult.fromActivityResultIntent(r.data)?.pages?.map { it.imageUri }.orEmpty()
            if (uris.isNotEmpty()) keldi(uris)
        }
    }
    /** ML Kit document scanner (edges, crop, perspective, filters; needs no camera permission); without Play services the plain camera. */
    fun skanerla(davomi: Boolean = false) {
        davom = davomi
        val activity = context.activity() ?: return kamera()
        val opts = GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(true).setPageLimit(SKAN_BET_MAX)
            .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL).build()
        runCatching {
            GmsDocumentScanning.getClient(opts).getStartScanIntent(activity)
                .addOnSuccessListener { skaner.launch(IntentSenderRequest.Builder(it).build()) }
                .addOnFailureListener { kamera() }
        }.onFailure { kamera() }
    }

    LaunchedEffect(ui.companyId) {
        if (ui.companyId != null && !avtoOchildi) { avtoOchildi = true; skanerla() }
    }
    val navbatda = stringResource(R.string.skan_navbatda)
    val xato = stringResource(R.string.skan_xato)
    LaunchedEffect(ui.xabar) {
        ui.xabar?.let { Toast.makeText(context, if (it == SkanXabar.NAVBATDA) navbatda else xato, Toast.LENGTH_SHORT).show(); vm.xabarKorildi() }
    }

    if (qrKamera) ScanDialog({ qrKamera = false; vm.qrOqildi(it) }, { qrKamera = false }, R.string.skan_qr_title, R.string.skan_qr_hint, toliq = true)

    val qr = ui.qr
    val ochiq = ui.ochiq
    BackHandler(qr != null || ochiq != null) { if (qr != null) vm.qrYop() else vm.yop() }
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            WorkTopBar(
                stringResource(if (qr != null) R.string.skan_qr_title else if (ochiq != null) R.string.skan_nima else R.string.skan_title),
                { if (qr != null) vm.qrYop() else if (ochiq != null) vm.yop() else onBack() },
            )
        },
    ) { pad ->
        Column(Modifier.padding(pad).fillMaxSize()) {
            if (ui.band) LinearProgressIndicator(Modifier.fillMaxWidth())
            when {
                qr != null -> QrEkran(qr, onVeb, { vm.qrOqildi(it) })
                ochiq != null -> NimaQilamiz(ui, ochiq, vm, { skanerla(davomi = true) })
                else -> Bosh(ui, vm, { skanerla() }, { davom = false; kamera() }, { qrKamera = true }, onOutbox)
            }
        }
    }
}

@Composable
private fun Keng(matn: String, asosiy: Boolean = false, onClick: () -> Unit) {
    val m = Modifier.fillMaxWidth().heightIn(min = TouchTarget)
    if (asosiy) Button(onClick, m) { Text(matn) } else OutlinedButton(onClick, m) { Text(matn) }
}

@Composable
private fun ObyektTanlash(ui: SkanUi, vm: SkanViewModel) {
    var ochiq by remember { mutableStateOf(false) }
    Column {
        TextButton({ ochiq = true }, Modifier.heightIn(min = TouchTarget), enabled = ui.obyektlar.isNotEmpty()) {
            Text(ui.obyekt?.let { stringResource(R.string.skan_obyekt, it.nom) } ?: stringResource(R.string.skan_obyekt_yoq))
        }
        DropdownMenu(ochiq, { ochiq = false }) {
            ui.obyektlar.forEach { o -> DropdownMenuItem({ Text(o.nom) }, { ochiq = false; vm.obyektTanla(o) }) }
        }
    }
}

@Composable
private fun Bosh(ui: SkanUi, vm: SkanViewModel, onSkan: () -> Unit, onKamera: () -> Unit, onQr: () -> Unit, onOutbox: () -> Unit) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Keng(stringResource(R.string.skan_boshlash), asosiy = true, onSkan) }
        item { Keng(stringResource(R.string.skan_qr), onClick = onQr) }
        item { Keng(stringResource(R.string.skan_kamera), onClick = onKamera) }
        item { Text(stringResource(R.string.skan_tray), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        if (ui.qoralamalar.isEmpty()) item { Text(stringResource(R.string.skan_tray_bosh), color = MaterialTheme.colorScheme.onSurfaceVariant) }
        items(ui.qoralamalar, key = { it.id }) { q ->
            WorkCard(onClick = { vm.och(q) }) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    q.betlar.firstOrNull()?.let { Rasm(vm.store.bet(q, it), Modifier.size(56.dp)) }
                    Column {
                        Text(q.nom, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
                        Text(stringResource(R.string.skan_bet, q.betlar.size), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
        item { TextButton(onOutbox, Modifier.heightIn(min = TouchTarget)) { Text(stringResource(R.string.skan_navbat)) } }
    }
}

@Composable
private fun rememberRasm(f: File, tomon: Int): Bitmap? {
    var rasm by remember(f.absolutePath, tomon) { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(f.absolutePath, tomon) {
        rasm = withContext(Dispatchers.IO) {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(f.absolutePath, o)
            var s = 1
            while (maxOf(o.outWidth, o.outHeight) / (s * 2) >= tomon) s *= 2
            BitmapFactory.decodeFile(f.absolutePath, BitmapFactory.Options().apply { inSampleSize = s })
        }
    }
    return rasm
}

@Composable
private fun Rasm(f: File, modifier: Modifier) {
    rememberRasm(f, 320)?.let { Image(it.asImageBitmap(), null, modifier, contentScale = ContentScale.Fit) }
}

private class Tasdiq(val sarlavha: String, val nom: String, val amal: () -> Unit)

@Composable
private fun NimaQilamiz(ui: SkanUi, q: SkanQoralama, vm: SkanViewModel, onBetQosh: () -> Unit) {
    val context = LocalContext.current
    val qamrov = androidx.compose.runtime.rememberCoroutineScope()
    var tasdiq by remember { mutableStateOf<Tasdiq?>(null) }
    var bet by rememberSaveable(q.id) { mutableStateOf(-1) }
    var chat by rememberSaveable(q.id) { mutableStateOf(false) }
    var ochirish by rememberSaveable(q.id) { mutableStateOf(false) }
    var nom by rememberSaveable(q.id) { mutableStateOf(q.nom) }
    if (bet in q.betlar.indices) { BetTahrir(q, bet, vm) { bet = -1 }; return }

    val sFayl = stringResource(R.string.skan_fayl)
    val sChat = stringResource(R.string.skan_chat)
    val obyektNom = ui.obyekt?.nom.orEmpty()
    val xabar = stringResource(R.string.skan_chat_xabar, q.nom, obyektNom)
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                itemsIndexed(q.betlar, key = { _, n -> n }) { i, n -> Rasm(vm.store.bet(q, n), Modifier.size(96.dp).clickable { bet = i }) }
                item { TextButton(onBetQosh, Modifier.height(96.dp)) { Text(stringResource(R.string.skan_bet_qosh)) } }
            }
        }
        item { OutlinedTextField(nom, { nom = it.take(80); vm.nomOzgartir(nom) }, Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.skan_nom)) }, singleLine = true) }
        item { Text(stringResource(R.string.skan_bet, q.betlar.size) + (ui.hajm?.let { " · ≈ " + hajmMatni(it) } ?: ""), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        val oqilgan = listOfNotNull(q.raqam?.let { "№ $it" }, q.sana, q.yetkazuvchi).joinToString(" · ")
        if (oqilgan.isNotEmpty()) item { Text(stringResource(R.string.skan_oqildi, oqilgan), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        q.qr?.let { havola ->
            item { Text(stringResource(R.string.skan_qr_bor), color = MaterialTheme.colorScheme.primary) }
            item { Keng(stringResource(R.string.skan_qr)) { vm.qrOqildi(havola) } }
        }
        item { ObyektTanlash(ui, vm) }
        items(ui.takliflar, key = { "${it.nomzod.manzil}:${it.nomzod.id}" }) { t ->
            Taklif(t) { sarlavha ->
                tasdiq = Tasdiq(sarlavha, t.nomzod.nom) { vm.yubor(t.nomzod.manzil, t.nomzod.id, izoh = t.nomzod.nom.takeIf { t.nomzod.manzil == SkanManzil.KIRIM }) }
            }
        }
        if (ui.obyekt != null) {
            item { Keng(sFayl) { tasdiq = Tasdiq(sFayl, obyektNom) { vm.yubor(SkanManzil.FAYL) } } }
            item { Keng(sChat) { chat = !chat; if (chat) vm.suhbatlarniYukla() } }
            if (chat) {
                item { Text(stringResource(R.string.skan_chat_izoh), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                items(ui.suhbatlar, key = { "c:" + it.id }) { s ->
                    TextButton({ tasdiq = Tasdiq(sChat, s.nom) { vm.yubor(SkanManzil.CHAT, suhbat = s.id, izoh = xabar) } }, Modifier.fillMaxWidth().heightIn(min = TouchTarget)) { Text(s.nom) }
                }
            }
        }
        item {
            Keng(stringResource(R.string.skan_ulash)) {
                qamrov.launch { vm.store.pdf(q)?.let { DocFiles.share(context, q.nom + ".pdf", "application/pdf", it) } }
            }
        }
        item { Keng(stringResource(R.string.skan_keyin), onClick = vm::yop) }
        item { TextButton({ ochirish = true }, Modifier.heightIn(min = TouchTarget)) { Text(stringResource(R.string.skan_ochir), color = MaterialTheme.colorScheme.error) } }
    }
    tasdiq?.let { t ->
        AlertDialog(
            onDismissRequest = { tasdiq = null },
            text = {
                Column {
                    Text(stringResource(R.string.skan_tasdiq, t.sarlavha, t.nom))
                    // What will be uploaded: page count and size.
                    Text(stringResource(R.string.skan_bet, q.betlar.size) + (ui.hajm?.let { " · ≈ " + hajmMatni(it) } ?: ""), style = MaterialTheme.typography.labelMedium)
                }
            },
            confirmButton = { TextButton({ tasdiq = null; t.amal() }, enabled = !ui.band) { Text(stringResource(R.string.skan_yuborish)) } },
            dismissButton = { TextButton({ tasdiq = null }) { Text(stringResource(R.string.skan_bekor)) } },
        )
    }
    if (ochirish) AlertDialog(
        onDismissRequest = { ochirish = false },
        text = { Text(stringResource(R.string.skan_ochir_tasdiq)) },
        confirmButton = { TextButton({ ochirish = false; vm.ochir(q) }) { Text(stringResource(R.string.skan_ochir)) } },
        dismissButton = { TextButton({ ochirish = false }) { Text(stringResource(R.string.skan_bekor)) } },
    )
}

@Composable
private fun Taklif(t: SkanTaklif, onClick: (String) -> Unit) {
    val sarlavha = stringResource(
        when (t.nomzod.manzil) {
            SkanManzil.AOSR -> R.string.skan_t_aosr
            SkanManzil.F2 -> R.string.skan_t_f2
            SkanManzil.KIRIM -> R.string.skan_t_kirim
            SkanManzil.SHARTNOMA -> R.string.skan_t_shartnoma
            SkanManzil.CHAT -> R.string.skan_chat
            SkanManzil.FAYL -> R.string.skan_fayl
        },
    )
    WorkCard(onClick = { onClick(sarlavha) }) {
        Column(Modifier.fillMaxWidth().padding(12.dp)) {
            Text(sarlavha + if (t.raqamMos) " · " + stringResource(R.string.skan_raqam_mos) else "", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            Text(t.nomzod.nom, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
            if (t.nomzod.izoh.isNotBlank()) Text(t.nomzod.izoh, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        }
    }
}

/** One page: move, delete, enhance, or drag the four corners and straighten. */
@Composable
private fun BetTahrir(q: SkanQoralama, i: Int, vm: SkanViewModel, onYop: () -> Unit) {
    val bm = rememberRasm(vm.store.bet(q, q.betlar[i]), 1600)
    var qirqish by rememberSaveable { mutableStateOf(false) }
    BackHandler { if (qirqish) qirqish = false else onYop() }
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (bm == null) { Spacer(Modifier.weight(1f)); return@Column }
        if (qirqish) {
            Text(stringResource(R.string.skan_qirqish_izoh), style = MaterialTheme.typography.bodySmall)
            Qirqish(bm, Modifier.weight(1f)) { vm.betAlmashtir(i, perspektiva(bm, it)); qirqish = false }
        } else {
            Image(bm.asImageBitmap(), null, Modifier.weight(1f).fillMaxWidth(), contentScale = ContentScale.Fit)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton({ qirqish = true }, Modifier.weight(1f).heightIn(min = TouchTarget)) { Text(stringResource(R.string.skan_tahrir)) }
                OutlinedButton({ vm.betAlmashtir(i, tiniq(bm)) }, Modifier.weight(1f).heightIn(min = TouchTarget)) { Text(stringResource(R.string.skan_tiniq)) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton({ vm.betSur(i, -1); onYop() }, Modifier.weight(1f).heightIn(min = TouchTarget), enabled = i > 0) { Text(stringResource(R.string.skan_chapga)) }
                OutlinedButton({ vm.betSur(i, 1); onYop() }, Modifier.weight(1f).heightIn(min = TouchTarget), enabled = i < q.betlar.lastIndex) { Text(stringResource(R.string.skan_ongga)) }
            }
            TextButton({ vm.betOchir(i); onYop() }, Modifier.heightIn(min = TouchTarget)) { Text(stringResource(R.string.skan_bet_ochir), color = MaterialTheme.colorScheme.error) }
        }
    }
}

private fun xulosaMatni(x: QrXulosa): Int = when (x) {
    QrXulosa.HAQIQIY -> R.string.skan_x_haqiqiy
    QrXulosa.IMZOSIZ -> R.string.skan_x_imzosiz
    QrXulosa.ESKIRGAN -> R.string.skan_x_eskirgan
    QrXulosa.OZGARGAN -> R.string.skan_x_ozgargan
    QrXulosa.BEKOR -> R.string.skan_x_bekor
    QrXulosa.NOTOGRI -> R.string.skan_x_notogri
    QrXulosa.TOPILMADI -> R.string.skan_x_topilmadi
    QrXulosa.ANIQLANMADI -> R.string.skan_x_aniqlanmadi
}

@Composable
private fun xulosaRangi(x: QrXulosa) = when (x) {
    QrXulosa.HAQIQIY -> MaterialTheme.colorScheme.secondary
    QrXulosa.IMZOSIZ, QrXulosa.ESKIRGAN, QrXulosa.ANIQLANMADI -> MaterialTheme.colorScheme.tertiary
    QrXulosa.OZGARGAN, QrXulosa.BEKOR, QrXulosa.NOTOGRI, QrXulosa.TOPILMADI -> MaterialTheme.colorScheme.error
}

/** Verdict first, then the document, its signatures, linked documents and one primary action. */
@Composable
private fun QrEkran(qr: SkanQr, onVeb: (String) -> Unit, onQayta: (String) -> Unit) {
    val n = qr.natija
    val til = java.util.Locale.getDefault().language
    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (qr.begona) item { Text(stringResource(R.string.skan_qr_begona), color = MaterialTheme.colorScheme.error) }
        else if (n == null) item { Text(stringResource(R.string.skan_qr_tekshirilmoqda)) }
        else {
            item { Text(n.sarlavha?.let { SiteI18n.t(it, til) } ?: stringResource(xulosaMatni(n.xulosa)), style = MaterialTheme.typography.headlineSmall, color = xulosaRangi(n.xulosa)) }
            n.izoh?.let { item { Text(SiteI18n.t(it, til)) } }
            if (n.ozgargan.isNotEmpty()) item { Text(n.ozgargan.joinToString(", ") { SiteI18n.t(it, til) }, color = MaterialTheme.colorScheme.error) }
            val hujjat = listOfNotNull(n.turi?.let { SiteI18n.t(it, til) }, n.tahrir, n.kompaniya, n.sana?.take(10)).joinToString(" · ")
            if (hujjat.isNotEmpty()) item { Text(hujjat) }
            if (n.imzolar.isNotEmpty()) item { Text(stringResource(R.string.skan_qr_imzolar), style = MaterialTheme.typography.titleSmall) }
            items(n.imzolar) { s ->
                Column {
                    Text(listOf(s.kim, s.rol).filter { it.isNotBlank() }.joinToString(" · "))
                    Text(listOf(s.kompaniya, s.vaqt.take(10)).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(stringResource(xulosaMatni(s.holat)), style = MaterialTheme.typography.labelMedium, color = xulosaRangi(s.holat))
                }
            }
            if (n.bogliq.isNotEmpty()) item { Text(stringResource(R.string.skan_qr_bogliq), style = MaterialTheme.typography.titleSmall) }
            items(n.bogliq) { b -> TextButton({ onVeb(b.havola) }, Modifier.heightIn(min = TouchTarget)) { Text(b.nom) } }
            n.korishIzoh?.let { item { Text(SiteI18n.t(it, til), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) } }
            item {
                n.amal.izoh?.let { Text(SiteI18n.t(it, til), Modifier.padding(bottom = 6.dp)) }
                val matn = n.amal.nom?.let { SiteI18n.t(it, til) } ?: stringResource(
                    when (n.amal.tur) {
                        QrAmal.Tur.JORIY_NUSXA -> R.string.skan_qr_joriy
                        QrAmal.Tur.SAYTDA, QrAmal.Tur.SERVER -> R.string.skan_qr_saytda
                        QrAmal.Tur.QAYTA -> R.string.skan_qr_qayta
                    },
                )
                Keng(matn, asosiy = true) { if (n.amal.tur == QrAmal.Tur.QAYTA) onQayta(n.amal.havola) else onVeb(n.amal.havola) }
            }
        }
    }
}
