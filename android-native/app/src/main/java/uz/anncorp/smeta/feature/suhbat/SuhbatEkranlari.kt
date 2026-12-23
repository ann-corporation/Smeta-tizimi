package uz.anncorp.smeta.feature.suhbat

import android.Manifest
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.nav.QSahifaSarlavha
import uz.anncorp.qurai.ui.nazorat.SuhbatOynaEkran
import uz.anncorp.qurai.ui.nazorat.SuhbatPlatforma
import uz.anncorp.qurai.ui.nazorat.SuhbatRoyxatEkran
import uz.anncorp.qurai.ui.nazorat.YangiSuhbatOynasi
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.KeystoreCipher
import uz.anncorp.smeta.core.data.TokenStore
import uz.anncorp.smeta.core.data.safeFileName
import uz.anncorp.smeta.core.demo.Demo
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.suhbat.KartaKorinish
import uz.anncorp.smeta.core.suhbat.PushUlanish
import uz.anncorp.smeta.core.suhbat.SUHBAT_FAYL_MAX
import uz.anncorp.smeta.core.suhbat.SuhbatFayl
import uz.anncorp.smeta.core.suhbat.SuhbatKarta
import uz.anncorp.smeta.core.suhbat.SuhbatMediaKlient
import uz.anncorp.smeta.core.suhbat.SuhbatMediaYol
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatNavbat
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import uz.anncorp.smeta.core.suhbat.suhbatIdYaroqli
import uz.anncorp.smeta.feature.home.til
import uz.anncorp.smeta.feature.photo.rasmOch
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/*
 * Ilovaning o'z suhbat ekranlari (avval sayt sahifasi edi): ro'yxat, suhbat oynasi, yangi suhbat. Chizma va mantiq Windows bilan bitta
 * (`nazorat-ui`); bu faylda faqat Android ishlari: fayl / rasm / kamera tanlash, rasmni ochish va faylni tizim dasturida ko'rsatish.
 */

@Module
@InstallIn(SingletonComponent::class)
object SuhbatModule {
    @Provides @Singleton
    fun klient(@ApplicationContext c: Context, api: ApiClient): SuhbatXabarKlient =
        if (Demo.enabled(c)) SuhbatXabarKlient({ SuhbatNatija.Tarmoq }) else SuhbatXabarKlient.http(api.http, BuildConfig.API_BASE_URL.toHttpUrl())

    @Provides @Singleton
    fun media(api: ApiClient): SuhbatMediaYol = SuhbatMediaKlient(api.http, BuildConfig.API_BASE_URL.toHttpUrl())

    @Provides @Singleton
    fun navbat(@ApplicationContext c: Context, klient: SuhbatXabarKlient, media: SuhbatMediaYol, tokens: TokenStore): SuhbatNavbat =
        SuhbatNavbat({ klient }, { media }, File(c.noBackupFilesDir, Demo.scoped(c, "suhbat_navbat")), KeystoreCipher("qurai_suhbat_key"), { if (Demo.enabled(c)) Demo.DEVICE_ID else tokens.load()?.deviceId })
}

@HiltViewModel
class SuhbatEkranViewModel @Inject constructor(
    @ApplicationContext app: Context,
    val api: BffApi,
    val klient: SuhbatXabarKlient,
    val media: SuhbatMediaYol,
    val navbat: SuhbatNavbat,
    val push: PushUlanish,
) : ViewModel() {
    val demo = Demo.enabled(app)
    fun pushBoshla(scope: CoroutineScope) { if (!demo) push.boshla(scope) }
    fun pushToxtat() = push.toxtat()
}

private fun lang(code: String?): Lang = Lang.entries.firstOrNull { it.code == code } ?: Lang.Uz

/**
 * Marshrut `suhbat?id=&nom=&yangi=`: [id] bo'sh — ro'yxat, aks holda suhbat oynasi. [onKarta] — hujjat kartasi (sayt yo'li yoki native ekran).
 */
@Composable
fun SuhbatScreen(
    id: String, nom: String, yangi: Boolean, onBack: () -> Unit, onChat: (String, String) -> Unit, onObyekt: (Long) -> Unit,
    onBitim: (() -> Unit)?, onKarta: (SuhbatKarta) -> Unit, onVeb: (yol: String, nom: String) -> Unit, vm: SuhbatEkranViewModel = hiltViewModel(), royxatVm: SuhbatRoyxatViewModel = hiltViewModel(),
) {
    val ctx = LocalContext.current
    val til = lang(ctx.til)
    val holat by royxatVm.holat.collectAsStateWithLifecycle()
    val natija by royxatVm.natija.collectAsStateWithLifecycle()
    val obyektlar by royxatVm.obyektlar.collectAsStateWithLifecycle()
    val cid by royxatVm.kompaniya.collectAsStateWithLifecycle()
    var yangiOchiq by rememberSaveable { mutableStateOf(yangi) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { royxatVm.yangila() }
    // Jonli ulanish: «Bosh» ekrani o'tishda uni yopadi, shuning uchun suhbat ochiq turganda qayta tiklanadi (`boshla` faol bo'lsa hech narsa qilmaydi,
    // serverga so'rov yo'q). Faqat ilova fonga o'tganda yopiladi — ilova ichida orqaga qaytishda emas. Ish Activity doirasida: ekran yopilsa uzilmaydi.
    val activity = remember(ctx) { generateSequence(ctx) { (it as? ContextWrapper)?.baseContext }.filterIsInstance<ComponentActivity>().firstOrNull() }
    val egasi = LocalLifecycleOwner.current
    LaunchedEffect(egasi, activity) {
        val a = activity ?: return@LaunchedEffect
        egasi.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { while (true) { vm.pushBoshla(a.lifecycleScope); delay(2_000) } }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { if (activity?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.STARTED) != true) vm.pushToxtat() }

    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        if (suhbatIdYaroqli(id)) {
            Oyna(id, nom, holat, til, vm, onBack, royxatVm::yangila, onKarta, onVeb)
        } else {
            QSahifaSarlavha(SiteI18n.t("Suhbatlar", til), onBack, orqagaMatn = SiteI18n.t("Orqaga", til))
            SuhbatRoyxatEkran(
                holat, natija, til, vm.navbat, vm.klient, natija != uz.anncorp.qurai.ui.screens.QSuhbatHolat.Oflayn, vm.api, cid, obyektlar,
                onChat, { o, _ -> onObyekt(o) }, royxatVm::yangila, Modifier.weight(1f), onBitim = onBitim, onYangi = { yangiOchiq = true },
            )
        }
    }
    if (yangiOchiq) YangiSuhbatOynasi(vm.klient, til, true, onOchildi = { i, n -> yangiOchiq = false; royxatVm.yangila(); onChat(i, n) }) { yangiOchiq = false }
}

@Composable
private fun Oyna(
    id: String, nomBerilgan: String, holat: uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat, til: Lang, vm: SuhbatEkranViewModel, onBack: () -> Unit,
    onYangila: () -> Unit, onKarta: (SuhbatKarta) -> Unit, onVeb: (yol: String, nom: String) -> Unit,
) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val element = holat.royxat.firstOrNull { it.suhbat == id }
    val nom = element?.let { SuhbatRoyxat.nomi(holat, it, nomBerilgan) }?.takeIf { it.isNotBlank() } ?: nomBerilgan.ifBlank { SiteI18n.t("Suhbat", til) }

    fun xabar(matn: Int) = android.widget.Toast.makeText(ctx, matn, android.widget.Toast.LENGTH_LONG).show()
    fun yubor(uri: Uri) {
        scope.launch {
            val f = withContext(Dispatchers.IO) { androidFayl(ctx, uri) } ?: return@launch xabar(uz.anncorp.smeta.R.string.qa4_disk_read_failed)
            vm.navbat.yubor(vm.navbat.qoshFayl(id, f, "", null))
        }
    }
    val rasm = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { it?.let(::yubor) }
    val fayl = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { it?.let(::yubor) }
    var suratUri by rememberSaveable { mutableStateOf<String?>(null) }
    val kamera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) suratUri?.let { yubor(Uri.parse(it)) } }
    fun kameraOch() {
        val f = File(File(ctx.cacheDir, "webup").apply { mkdirs() }, "suhbat-${UUID.randomUUID()}.jpg")
        val u = FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)
        suratUri = u.toString()
        runCatching { kamera.launch(u) }.onFailure { xabar(uz.anncorp.smeta.R.string.foto_kamera_yoq) }
    }
    val ruxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) kameraOch() else xabar(uz.anncorp.smeta.R.string.foto_kamera_ruxsat) }
    val biriktirish = listOf(
        SiteI18n.t("Rasm", til) to { rasm.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
        SiteI18n.t("Suratga olish", til) to {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) kameraOch() else ruxsat.launch(Manifest.permission.CAMERA)
        },
        SiteI18n.t("Fayl", til) to { fayl.launch("*/*") },
    )
    LaunchedEffect(id) { vm.navbat.yukla() }
    SuhbatOynaEkran(
        id, nom, holat, til, vm.klient, vm.media, vm.navbat, if (vm.demo) null else vm.push.hodisa, onlayn = true,
        platforma = remember { SuhbatPlatforma({ b, px -> runCatching { rasmOch(b, px)?.asImageBitmap() }.getOrNull() }, { n, m, b -> faylKorsat(ctx, n, m, b) }) },
        onOrqaga = onBack, onRoyxatYangila = onYangila, onKarta = onKarta, biriktirish = biriktirish,
        onVeb = { uz.anncorp.smeta.core.suhbat.SuhbatYol.bilet(id)?.let { onVeb(it, nom) } },
    )
}

/** Hujjat kartasi qayerga olib boradi: sayt yo'li (amal / taqdim) yoki ilovaning o'z ekrani (marshrut). */
fun suhbatKartaYoli(k: SuhbatKarta): Pair<String?, String?> {
    KartaKorinish.ochishYoli(k)?.let { return it to null }
    val o = k.obyektId
    return null to when (k.jadval) {
        "t2_akt" -> if (o != null) "f2/$o" else null
        "t2_aosr" -> "aosr"
        "t2_erp_taminot" -> "zayavka"
        else -> null
    }
}

private const val RASM_MAX_PX = 2048
private const val ESKIZ_PX = 160

/** Tanlangan fayl -> yuboriladigan: katta rasm 2048 px gacha kichraytiriladi (EXIF burilishi bilan), rasmga kichik eskiz qo'shiladi. */
private fun androidFayl(ctx: Context, uri: Uri): SuhbatFayl? = runCatching {
    val cr = ctx.contentResolver
    var nom = cr.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null } ?: uri.lastPathSegment ?: "fayl"
    var mime = cr.getType(uri) ?: "application/octet-stream"
    // Chegaradan katta fayl xotiraga to'liq o'qilmaydi: navbat uni «juda katta» deb ko'rsatadi.
    var bytes = cr.openInputStream(uri)?.use { s ->
        val out = ByteArrayOutputStream()
        val buf = ByteArray(65_536)
        while (out.size() <= SUHBAT_FAYL_MAX) { val n = s.read(buf); if (n < 0) break; out.write(buf, 0, n) }
        out.toByteArray()
    } ?: return@runCatching null
    var eskiz: String? = null
    if (mime.startsWith("image/") && mime != "image/gif" && bytes.size <= SUHBAT_FAYL_MAX) {
        val bmp = rasmOch(bytes, RASM_MAX_PX)
        if (bmp != null) {
            val burilgan = burish(bytes, bmp)
            val jpg = ByteArrayOutputStream().also { burilgan.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
            bytes = jpg; mime = "image/jpeg"; nom = nom.substringBeforeLast('.') + ".jpg"
            val k = maxOf(1f, maxOf(burilgan.width, burilgan.height) / ESKIZ_PX.toFloat())
            val kichik = Bitmap.createScaledBitmap(burilgan, maxOf(1, (burilgan.width / k).toInt()), maxOf(1, (burilgan.height / k).toInt()), true)
            val e = ByteArrayOutputStream().also { kichik.compress(Bitmap.CompressFormat.JPEG, 70, it) }.toByteArray()
            eskiz = "data:image/jpeg;base64," + java.util.Base64.getEncoder().encodeToString(e)
        }
    }
    SuhbatFayl(nom, mime, bytes, eskiz)
}.getOrNull()

private fun burish(asl: ByteArray, bmp: Bitmap): Bitmap {
    val o = runCatching { ExifInterface(asl.inputStream()).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) }.getOrDefault(ExifInterface.ORIENTATION_NORMAL)
    val daraja = when (o) { ExifInterface.ORIENTATION_ROTATE_90 -> 90f; ExifInterface.ORIENTATION_ROTATE_180 -> 180f; ExifInterface.ORIENTATION_ROTATE_270 -> 270f; else -> return bmp }
    return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(daraja) }, true)
}

/** Faylni ilova keshiga yozib, tizim dasturida ochadi (FileProvider `shared/`). */
private fun faylKorsat(ctx: Context, nom: String, mime: String, bytes: ByteArray): Boolean = runCatching {
    val f = File(File(ctx.cacheDir, "shared").apply { mkdirs() }, safeFileName(nom, "fayl"))
    f.writeBytes(bytes)
    val u = FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)
    ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
}.isSuccess
