package uz.anncorp.smeta.feature.web

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.FileProvider
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONObject
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QSahifaSarlavha
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.ConnectivityMonitor
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqVeb
import uz.anncorp.smeta.core.ui.CenterMessage
import uz.anncorp.smeta.feature.docs.DocFiles
import java.io.File
import java.util.UUID
import javax.inject.Inject

/**
 * Sayt sahifasini QOBIQ ICHIDA ochish: [yol] — `/admin/...` (bir martalik bilet shu yo'lga so'raladi), [nom] — tepa paneldagi sarlavha.
 * Ilovaning hamma joyi (asboblar, qidiruv, Kutilmoqda, Men, suhbat qatori) sayt sahifasini shu orqali ochadi; tashqi brauzer ishlatilmaydi.
 */
val LocalVebOch = staticCompositionLocalOf<(yol: String, nom: String) -> Unit> { { _, _ -> } }

private val ASOS = BuildConfig.API_BASE_URL
/** Aniq yoki taxminiy joylashuvga ruxsat berilganmi. */
private fun joyBor(ctx: Context): Boolean = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION).any { ctx.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }
private val ZAXIRA: List<String> = BuildConfig.API_FALLBACK_URLS.split(",").mapNotNull { it.trim().toHttpUrlOrNull()?.host }
private fun ozXost(url: String) = QobiqVeb.ozXost(url, ASOS, ZAXIRA)

sealed interface VebHolat {
    data object Yuklanmoqda : VebHolat
    data class Tayyor(val url: String) : VebHolat
    /** Server bilet bermadi yoki tarmoq yo'q. */
    data class Ochilmadi(val oflayn: Boolean) : VebHolat
}

/**
 * Sahifa allaqachon kirgan holda ochiladi: ilova serverdan bir martalik bilet so'raydi (`/api/mobil/web-bilet`, qurilmaga bog'langan, 30 soniya) va WebView
 * uni qisqa veb sessiyaga almashtiradi (`/api/mobil/web-kirish`) — ikkinchi kirish yo'q. Bilet havolasi hech qayerga yozilmaydi (faqat xotirada, bir marta yuklanadi).
 * Sayt ilova ichida ekanini biladi (User-Agent `QURAIApp/` + `app=android`) va o'z yon menyusi / tepa panelini yashiradi; mavzu va ish joyi ilovadagidek.
 */
@HiltViewModel
class VebSahifaViewModel @Inject constructor(
    private val api: ApiClient, private val work: WorkContext, connectivity: ConnectivityMonitor, handle: SavedStateHandle,
) : ViewModel() {
    val yol: String = handle.get<String>("yol").orEmpty()
    val nom: String = handle.get<String>("nom").orEmpty()
    private val _holat = MutableStateFlow<VebHolat>(VebHolat.Yuklanmoqda)
    val holat: StateFlow<VebHolat> = _holat.asStateFlow()
    val onlayn: StateFlow<Boolean> = connectivity.online.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), true)
    private var tun = false
    private var boshlandi = false
    private var oxirgiOflayn = false

    /** WebView bir martalik biletni ishlatib bo'ldi: qayta yaratilgan ko'rinish (ekran burilishi) eskisini takrorlamaydi, yangisini so'raydi. */
    @Volatile var biletIshlatildi = false
    @Volatile var oxirgiUrl: String? = null

    private val kompaniyaId: Long? get() = work.current.value?.companyId
    private fun boshYol() = QobiqVeb.embedYol(yol, kompaniyaId, tun)

    fun boshla(tun: Boolean) { if (boshlandi) return; boshlandi = true; this.tun = tun; yukla() }

    fun yukla() {
        _holat.value = VebHolat.Yuklanmoqda
        viewModelScope.launch {
            val url = bilet(boshYol())
            _holat.value = if (url != null) VebHolat.Tayyor(url) else VebHolat.Ochilmadi(oxirgiOflayn)
        }
    }

    private suspend fun bilet(vebYol: String): String? {
        if (!QobiqNav.biletYolYaroqli(vebYol)) { oxirgiOflayn = false; return null }
        val r = api.webTicket(vebYol)
        oxirgiOflayn = r.networkError
        val url = ((r.body as? JsonObject)?.get("url"))?.jsonPrimitive?.content
        return url?.takeIf { r.ok && ozXost(it) }
    }

    /** Foydalanuvchi turgan sahifa uchun yangi bir martalik havola (veb sessiya tugaganda jim qayta kirish); server/tarmoq rad etsa null. */
    suspend fun yangiUrl(joriy: String?): String? = bilet(QobiqVeb.qaytaBiletYol(joriy ?: oxirgiUrl, boshYol(), kompaniyaId, tun, ASOS, ZAXIRA))
}

/**
 * Embedded pages on screen now. All of them share ONE cookie jar: moving from one page to the next composes the new page before the old one
 * is disposed, so the old page must not wipe the cookie the new one has just received (its images and data would then fail with 401).
 */
private val ochiqSahifalar = java.util.concurrent.atomic.AtomicInteger(0)

private const val MAX_BLOB = 25L * 1024 * 1024
/** Sahifa dasturiy `<a download>` bosishida bergan nomni eslab qoladi (blob havolada nom yo'q). */
private const val HOOK_JS = "(function(){if(window.__qHook)return;window.__qHook=1;var c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){try{if(this.download)window.__qName=this.download}catch(e){}return c.apply(this,arguments)}})()"

private fun blobSkript(url: String): String =
    "(function(u){var n=window.__qName||'';window.__qName='';fetch(u).then(function(r){return r.blob()}).then(function(b){if(b.size>$MAX_BLOB){QuraiBridge.fail();return}" +
        "var f=new FileReader();f.onloadend=function(){var s=String(f.result);QuraiBridge.save(n,b.type||'',s.substring(s.indexOf(',')+1))};f.readAsDataURL(b)}).catch(function(){QuraiBridge.fail()})})(${JSONObject.quote(url)})"

/** Sahifa brauzerda yasagan fayllar (eksport, hujjat) ilovaga shu bitta tor ko'prik orqali keladi; faqat o'z xostimiz sahifasi ishlata oladi. */
private class QuraiBridge(private val context: Context, private val ozSahifa: () -> Boolean) {
    private val main = Handler(Looper.getMainLooper())
    private fun xabar() { main.post { Toast.makeText(context, R.string.web_download_failed, Toast.LENGTH_SHORT).show() } }

    @JavascriptInterface fun fail() { if (ozSahifa()) xabar() }

    @JavascriptInterface fun save(name: String?, mime: String?, b64: String?) {
        if (!ozSahifa() || b64.isNullOrEmpty()) { xabar(); return }
        val bytes = runCatching { Base64.decode(b64, Base64.DEFAULT) }.getOrNull()
        if (bytes == null || bytes.size > MAX_BLOB) { xabar(); return }
        val m = mime.orEmpty()
        val n = QobiqVeb.faylNomi(name, m)
        main.post { runCatching { DocFiles.share(context, n, m, bytes) }.onFailure { xabar() } }
    }
}

/** Yuklab olish: o'z xostimiz https — tizim DownloadManager'i (veb cookie uzatiladi); blob — ko'prik orqali; boshqa sayt — ilova ichidagi ko'rgich. */
private fun yuklabOl(context: Context, web: WebView, url: String, userAgent: String?, contentDisposition: String?, mime: String?, onBegona: (String) -> Unit) {
    when {
        url.startsWith("blob:") -> web.evaluateJavascript(blobSkript(url), null)
        ozXost(url) -> runCatching {
            val name = URLUtil.guessFileName(url, contentDisposition, mime)
            val req = DownloadManager.Request(Uri.parse(url)).setTitle(name).setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            mime?.takeIf { it.isNotBlank() }?.let { req.setMimeType(it) }
            CookieManager.getInstance().getCookie(url)?.let { req.addRequestHeader("Cookie", it) }
            userAgent?.let { req.addRequestHeader("User-Agent", it) }
            context.getSystemService(DownloadManager::class.java).enqueue(req)
            Toast.makeText(context, R.string.web_download_started, Toast.LENGTH_SHORT).show()
        }.onFailure { Toast.makeText(context, R.string.web_download_failed, Toast.LENGTH_SHORT).show() }
        QobiqVeb.navAmal(url, ASOS, ZAXIRA) == QobiqVeb.Amal.TASHQI -> foreignWebUrl(url)?.let(onBegona)
    }
}

private class TanlashHolat {
    var callback: ValueCallback<Array<Uri>>? = null
    var params: WebChromeClient.FileChooserParams? = null
    var kameraUri: Uri? = null
    var kameraFayl: File? = null
}

private fun tanlashNatija(code: Int, data: Intent?, kameraFayl: File?, kameraUri: Uri?): Array<Uri>? {
    if (code != Activity.RESULT_OK) return null
    // Bir nechta tanlangan rasm `clipData` da keladi (tizimning `parseResult` i uni o'qimasligi mumkin), bittasi `data` da, kamera esa bizning faylga yozadi.
    val klip = data?.clipData?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } }.orEmpty()
    return VebFayl.natija(klip, data?.data, kameraUri.takeIf { kameraFayl != null && kameraFayl.length() > 0 }).takeIf { it.isNotEmpty() }?.toTypedArray()
}

private fun jsOyna(context: Context, message: String?, result: JsResult, bekor: Boolean) {
    val b = AlertDialog.Builder(context).setMessage(message).setCancelable(true)
        .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
        .setOnCancelListener { result.cancel() }
    if (bekor) b.setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
    b.show()
}

@OptIn(ExperimentalMaterial3Api::class)
@SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
@Composable
fun VebSahifaScreen(onBack: () -> Unit, vm: VebSahifaViewModel = hiltViewModel()) {
    val holat by vm.holat.collectAsStateWithLifecycle()
    val onlayn by vm.onlayn.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val tun = Q.colors.dark
    val fon = Q.colors.bg.toArgb()
    LaunchedEffect(Unit) { vm.boshla(tun) }

    var web by remember { mutableStateOf<WebView?>(null) }
    var progress by remember { mutableIntStateOf(0) }
    var yangilanmoqda by remember { mutableStateOf(false) }
    var orqagaBor by remember { mutableStateOf(false) }
    var sahifaXato by remember { mutableStateOf(false) }
    var sessiya by remember { mutableStateOf(false) }
    var begona by remember { mutableStateOf<String?>(null) }
    var oxirgiYangi by remember { mutableLongStateOf(0L) }
    val ozSahifa = remember { java.util.concurrent.atomic.AtomicBoolean(false) }
    val tanlash = remember { TanlashHolat() }

    // Veb sessiya tugadi (sahifaning API so'roviga 401): turgan sahifa uchun bitta yangi bilet, jim.
    val qaytaKir: (String?) -> Unit = { joriy ->
        val hozir = SystemClock.elapsedRealtime()
        if (QobiqVeb.yangilashMumkin(oxirgiYangi, hozir)) {
            oxirgiYangi = hozir; sessiya = true
            scope.launch { vm.yangiUrl(joriy)?.let { web?.loadUrl(it) }; sessiya = false }
        }
    }

    val tanlashLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cb = tanlash.callback; tanlash.callback = null
        cb?.onReceiveValue(tanlashNatija(res.resultCode, res.data, tanlash.kameraFayl, tanlash.kameraUri))
        tanlash.kameraUri = null; tanlash.kameraFayl = null
    }
    /** Sahifa javobsiz qolmasin (aks holda keyingi bosishda tanlash oynasi umuman ochilmaydi); sababi bo'lsa odamga aytiladi. */
    fun tanlashBekor(sabab: Int?) {
        tanlash.callback?.onReceiveValue(null); tanlash.callback = null
        tanlash.kameraUri = null; tanlash.kameraFayl = null
        sabab?.let { Toast.makeText(context, it, Toast.LENGTH_LONG).show() }
    }
    fun tanlashOch(params: WebChromeClient.FileChooserParams, manba: VebManba) {
        tanlash.kameraUri = null; tanlash.kameraFayl = null
        val kopi = params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE
        val intent = when (manba) {
            VebManba.KAMERA -> {
                val f = File(File(context.cacheDir, "webup").apply { mkdirs() }, UUID.randomUUID().toString().take(8) + ".jpg")
                val uri = FileProvider.getUriForFile(context, context.packageName + ".files", f)
                tanlash.kameraUri = uri; tanlash.kameraFayl = f
                Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri).apply { clipData = ClipData.newRawUri("", uri) }
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            VebManba.GALEREYA -> {
                val req = PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                if (kopi) ActivityResultContracts.PickMultipleVisualMedia().createIntent(context, req) else ActivityResultContracts.PickVisualMedia().createIntent(context, req)
            }
            VebManba.FAYL -> {
                val turlar = VebFayl.mimeTurlari(params.acceptTypes.toList())
                val i = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(turlar.singleOrNull() ?: "*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, kopi)
                if (turlar.size > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, turlar.toTypedArray())
                Intent.createChooser(i, context.getString(R.string.web_upload_choose))
            }
        }
        runCatching { tanlashLauncher.launch(intent) }.onFailure { tanlashBekor(if (manba == VebManba.KAMERA) R.string.foto_kamera_yoq else R.string.web_upload_ilova_yoq) }
    }
    val joySorov = remember { mutableStateOf<Pair<String, GeolocationPermissions.Callback>?>(null) }
    val joyRuxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { natija ->
        joySorov.value?.let { (origin, cb) -> cb.invoke(origin, natija.values.any { it }, false) }
        joySorov.value = null
    }
    val kameraRuxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { berildi ->
        val p = tanlash.params
        if (p != null && tanlash.callback != null) { if (berildi) tanlashOch(p, VebManba.KAMERA) else tanlashBekor(R.string.foto_kamera_ruxsat) }
    }
    /** Sahifa fayl so'radi: rasm bo'lsa har doim «Kamera / Galereya» tanlovi (saytdagi `capture` faqat kamerani majburlamaydi). */
    fun tanlashSora(params: WebChromeClient.FileChooserParams) {
        fun och(m: VebManba) {
            if (m == VebManba.KAMERA && context.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) kameraRuxsat.launch(Manifest.permission.CAMERA)
            else tanlashOch(params, m)
        }
        val manbalar = VebFayl.manbalar(params.acceptTypes.toList(), params.isCaptureEnabled)
        if (manbalar.size == 1) { och(manbalar[0]); return }
        val nomlar = manbalar.map { context.getString(when (it) { VebManba.KAMERA -> R.string.qa4_disk_camera; VebManba.GALEREYA -> R.string.qa4_disk_gallery; VebManba.FAYL -> R.string.qa4_disk_file }) }
        AlertDialog.Builder(context).setTitle(if (VebManba.FAYL in manbalar) R.string.web_upload_choose else R.string.qa2_add_photo)
            .setItems(nomlar.toTypedArray()) { _, i -> och(manbalar[i]) }
            .setNegativeButton(R.string.qa4_disk_cancel) { _, _ -> tanlashBekor(null) }
            .setOnCancelListener { tanlashBekor(null) }.show()
    }

    // Veb sessiya cookie'si faqat sayt sahifasi ochiq turganda yashaydi: OXIRGISI yopilganda hammasi tozalanadi.
    DisposableEffect(Unit) {
        ochiqSahifalar.incrementAndGet()
        onDispose {
            val oxirgisi = ochiqSahifalar.decrementAndGet() <= 0
            tanlash.callback?.onReceiveValue(null); tanlash.callback = null
            File(context.cacheDir, "webup").deleteRecursively()
            web?.apply { stopLoading(); clearHistory(); if (oxirgisi) clearCache(true); removeJavascriptInterface("QuraiBridge"); destroy() }
            if (oxirgisi) {
                CookieManager.getInstance().removeAllCookies(null)
                CookieManager.getInstance().flush()
                WebStorage.getInstance().deleteAllData()
            }
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_PAUSE) { web?.onPause() }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { web?.onResume() }
    BackHandler(enabled = orqagaBor && holat is VebHolat.Tayyor) { web?.goBack() }

    Surface(Modifier.fillMaxSize(), color = Q.colors.bg) {
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            // Qobiqning o'z sarlavhasi: orqaga + sahifa nomi (native ekranlar bilan bir xil); saytning yon menyusi va tepa paneli embed rejimida yashirin.
            QSahifaSarlavha(vm.nom.ifBlank { stringResource(R.string.hub_web_title) }, onBack, orqagaMatn = stringResource(R.string.p1_back))
            if (holat is VebHolat.Tayyor && (progress in 1..99 || sessiya)) {
                if (sessiya) LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) else LinearProgressIndicator(progress = { progress / 100f }, modifier = Modifier.fillMaxWidth())
            }
            if (sessiya) Text(stringResource(R.string.web_renewing), style = MaterialTheme.typography.labelSmall, color = Q.colors.accentText, modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp))
            if (!onlayn && holat is VebHolat.Tayyor) {
                Surface(color = Q.colors.surface2, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.web_offline_banner), style = MaterialTheme.typography.bodySmall, color = Q.colors.warn, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
                }
            }
            when (val s = holat) {
                VebHolat.Yuklanmoqda -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                is VebHolat.Ochilmadi -> CenterMessage(
                    QIcons.TriangleAlert,
                    stringResource(if (s.oflayn) R.string.p1_objects_offline_empty else R.string.hub_web_soon),
                    stringResource(if (s.oflayn) R.string.err_network else R.string.qn_veb_ochilmadi),
                    stringResource(R.string.retry),
                ) { vm.yukla() }
                is VebHolat.Tayyor -> PullToRefreshBox(isRefreshing = yangilanmoqda, onRefresh = { yangilanmoqda = true; web?.reload() }, modifier = Modifier.fillMaxSize()) {
                    AndroidView(
                        modifier = Modifier.fillMaxSize(),
                        factory = { ctx ->
                            WebView(ctx).also { w ->
                                w.setBackgroundColor(fon)
                                if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
                                CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(w, false) }
                                w.settings.apply {
                                    javaScriptEnabled = true; domStorageEnabled = true
                                    allowFileAccess = false; allowContentAccess = false
                                    mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                                    setSupportMultipleWindows(false); javaScriptCanOpenWindowsAutomatically = false
                                    builtInZoomControls = true; displayZoomControls = false
                                    // Sayt konteynerni shu belgidan taniydi (lib/app-embed.ts) va o'z yon menyusi / tepa panelini yashiradi.
                                    userAgentString = userAgentString + " " + QobiqVeb.UA_BELGI + BuildConfig.VERSION_NAME
                                    @Suppress("DEPRECATION") run { allowFileAccessFromFileURLs = false; allowUniversalAccessFromFileURLs = false }
                                }
                                w.addJavascriptInterface(QuraiBridge(ctx) { ozSahifa.get() }, "QuraiBridge")
                                w.setDownloadListener { url, ua, cd, mime, _ -> yuklabOl(ctx, w, url, ua, cd, mime) { begona = it } }
                                w.webChromeClient = object : WebChromeClient() {
                                    // «Hozir turgan joyim» (yuk topish, reys): faqat o'z saytimiz va faqat telefon ruxsati bilan; eslab qolinmaydi (retain = false).
                                    override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback) {
                                        if (origin == null || !ozXost(origin)) { callback.invoke(origin, false, false); return }
                                        if (joyBor(ctx)) { callback.invoke(origin, true, false); return }
                                        joySorov.value?.let { (o, c) -> c.invoke(o, false, false) }
                                        joySorov.value = origin to callback
                                        joyRuxsat.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                                    }
                                    override fun onGeolocationPermissionsHidePrompt() { joySorov.value = null }
                                    override fun onProgressChanged(view: WebView, newProgress: Int) { progress = newProgress }
                                    override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                                        tanlash.callback?.onReceiveValue(null)
                                        tanlash.callback = cb; tanlash.params = params
                                        tanlashSora(params)
                                        return true
                                    }
                                    // Sayt confirm()/alert() ishlatadi (masalan o'chirish tasdig'i): bularsiz WebView jim «bekor» deb javob beradi.
                                    override fun onJsAlert(view: WebView, url: String?, message: String?, result: JsResult): Boolean {
                                        if (url == null || !ozXost(url)) { result.cancel(); return true }
                                        jsOyna(ctx, message, result, bekor = false); return true
                                    }
                                    override fun onJsConfirm(view: WebView, url: String?, message: String?, result: JsResult): Boolean {
                                        if (url == null || !ozXost(url)) { result.cancel(); return true }
                                        jsOyna(ctx, message, result, bekor = true); return true
                                    }
                                }
                                w.webViewClient = object : WebViewClient() {
                                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                                        val url = request.url.toString()
                                        when (QobiqVeb.navAmal(url, ASOS, ZAXIRA)) {
                                            QobiqVeb.Amal.QOL -> return false
                                            QobiqVeb.Amal.TASHQI -> {
                                                // Boshqa sayt — ilova ichidagi ko'rgichda; faqat pochta / telefon havolasi tizimga beriladi.
                                                val veb = foreignWebUrl(url)
                                                if (veb != null) begona = veb
                                                else runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, request.url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                                            }
                                            QobiqVeb.Amal.RAD -> Unit
                                        }
                                        return true
                                    }
                                    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                                        progress = 10; sahifaXato = false; vm.biletIshlatildi = true
                                        ozSahifa.set(url != null && ozXost(url))
                                    }
                                    override fun onPageFinished(view: WebView, url: String?) {
                                        progress = 100; yangilanmoqda = false; orqagaBor = view.canGoBack()
                                        // Bilet almashtirish manzili (`web-kirish?b=`) hech qachon eslab qolinmaydi: faqat sahifaning o'z manzili.
                                        url?.takeIf { ozXost(it) && !it.contains("/api/mobil/") }?.let { vm.oxirgiUrl = it }
                                        view.evaluateJavascript(HOOK_JS, null)
                                    }
                                    override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                                        orqagaBor = view.canGoBack(); url?.takeIf { ozXost(it) && !it.contains("/api/mobil/") }?.let { vm.oxirgiUrl = it }
                                    }
                                    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                                        if (request.isForMainFrame) { sahifaXato = true; yangilanmoqda = false }
                                    }
                                    override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
                                        if (QobiqVeb.sessiyaTugadi(errorResponse.statusCode, request.url.toString(), ASOS, ZAXIRA)) qaytaKir(view.url)
                                    }
                                }
                                web = w
                                if (vm.biletIshlatildi) scope.launch { vm.yangiUrl(vm.oxirgiUrl)?.let { w.loadUrl(it) } } else w.loadUrl(s.url)
                            }
                        },
                    )
                    if (sahifaXato) Surface(color = Q.colors.bg, modifier = Modifier.fillMaxSize()) {
                        CenterMessage(QIcons.TriangleAlert, stringResource(R.string.p1_objects_offline_empty), stringResource(R.string.err_network), stringResource(R.string.retry)) {
                            scope.launch { vm.yangiUrl(web?.url)?.let { sahifaXato = false; web?.loadUrl(it) } }
                        }
                    }
                }
            }
        }
    }
    begona?.let { InAppBrowserDialog(it) { begona = null } }
}
