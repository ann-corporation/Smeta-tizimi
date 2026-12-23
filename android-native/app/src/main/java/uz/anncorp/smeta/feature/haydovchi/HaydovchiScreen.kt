package uz.anncorp.smeta.feature.haydovchi

import android.Manifest
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.IntSize
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import uz.anncorp.smeta.core.media.PhotoProcessor
import java.io.ByteArrayOutputStream
import java.io.File
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import uz.anncorp.qurai.ui.logistika.BekatRoyxati
import uz.anncorp.qurai.ui.logistika.KattaTugma
import uz.anncorp.qurai.ui.logistika.ManzilBlok
import uz.anncorp.qurai.ui.logistika.NavigatorTugma
import uz.anncorp.qurai.ui.logistika.QadamYoli
import uz.anncorp.qurai.ui.logistika.RuxsatKarta
import uz.anncorp.qurai.ui.logistika.YuborilmadiBlok
import uz.anncorp.smeta.feature.logistika.Bekat
import uz.anncorp.smeta.feature.logistika.HaydovchiAmal
import uz.anncorp.qurai.ui.logistika.DaromadBlok
import uz.anncorp.qurai.ui.logistika.LiniyaKarta
import uz.anncorp.qurai.ui.logistika.TaklifKarta
import uz.anncorp.qurai.ui.logistika.BoshXabar
import uz.anncorp.qurai.ui.logistika.YaqinKarta
import uz.anncorp.smeta.core.qobiq.TorTab
import uz.anncorp.smeta.feature.logistika.YaqinYuk
import uz.anncorp.smeta.feature.logistika.parseYaqin
import uz.anncorp.smeta.feature.logistika.yaqinBody
import uz.anncorp.smeta.feature.logistika.yukQabulBody
import uz.anncorp.smeta.feature.logistika.Taklif
import uz.anncorp.smeta.feature.logistika.bajarildi
import uz.anncorp.smeta.feature.logistika.daromad
import uz.anncorp.smeta.feature.logistika.holatBody
import uz.anncorp.smeta.feature.logistika.navbatJavobBody
import uz.anncorp.smeta.feature.logistika.parseOnlayn
import uz.anncorp.smeta.feature.logistika.parseTakliflar
import uz.anncorp.smeta.feature.logistika.takliflarBody
import uz.anncorp.smeta.feature.logistika.bekatBelgiBody
import uz.anncorp.smeta.feature.logistika.bekatOlBody
import uz.anncorp.smeta.feature.logistika.bekatOperationId
import uz.anncorp.smeta.feature.logistika.haydovchiAmal
import uz.anncorp.smeta.feature.logistika.haydovchiTugmaMatni
import uz.anncorp.smeta.feature.logistika.joyMasofasi
import uz.anncorp.smeta.feature.logistika.joyXabari
import uz.anncorp.smeta.feature.logistika.keyingiManzil
import uz.anncorp.smeta.feature.logistika.korinadiganBekatlar
import uz.anncorp.smeta.feature.logistika.navigatorHavolalar
import uz.anncorp.smeta.feature.logistika.parseBekatlar
import uz.anncorp.smeta.feature.logistika.qadamJoyBody
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.suhbat.SuhbatYol
import uz.anncorp.smeta.core.ui.CenterMessage
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.hub.uiLang
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

/*
 * Driver workplace (site: /admin/haydovchi). Reads `profil` + `reys` and writes `qadam` / `bekor` through /api/yuk-tashish with the same
 * operation ids discipline as the site. Every write goes through the app's durable outbox first (Room + WorkManager), so a step pressed without
 * network stays on the phone, is marked «yuborilmagan» and is sent when the network is back, once (deterministic operation id).
 * Proof photos and the receiver's signature are uploaded online through /api/mobil/yuk-dalil and linked with `dalil`; delivery (`yetkazdi`: photo +
 * receiver name, signature optional — same rule as the site) is sent from the phone. Odometer / fuel do not exist on the site and are not invented here.
 */

private val DRIVER_BUTTON = 64.dp
private val YT_VAQT_NOMI = mapOf("qabul" to "Qabul qilindi", "keldi" to "Keldi", "yuklandi" to "Yuklandi", "yetkazildi" to "Yetkazildi")

data class HaydovchiUi(
    val profil: YtProfilJavob? = null, val reyslar: List<YtReys>? = null, val navbat: List<YtNavbat> = emptyList(),
    val syncing: Boolean = true, val failed: Boolean = false, val offline: Boolean = false,
    /** Proof photos per trip and kind ("yuklash" / "yetkazish"): stored on the server and linked to the trip in this session. */
    val dalil: Map<Pair<Long, String>, YtFayl> = emptyMap(),
    /** Upload in progress (trip id), and the last upload error per trip (server code; NETWORK = no connection). */
    val yuklanmoqda: Long? = null, val dalilXato: Map<Long, String> = emptyMap(),
    /** Server step times and photo counts of the active trips; empty when the server does not give them. */
    val yakun: Map<Long, YtYakun> = emptyMap(),
    /** Unloading stops per load id; empty when the server does not give them. */
    val bekatlar: Map<Long, List<Bekat>> = emptyMap(),
    /** Trip whose position is being read for a stop button. */
    val joylashmoqda: Long? = null,
    /** After a step: «confirmed at the place» / «N km away». */
    val joyXabar: Pair<String, String?>? = null,
    /** «On the line» as the server says; null = unknown (no switch). Offers of the dispatch queue while online. */
    val onlayn: Boolean? = null, val takliflar: List<Taklif> = emptyList(), val liniyaBand: Boolean = false, val liniyaXato: String? = null,
    /** Free loads nearby, read on a press; null = not asked yet. */
    val yaqin: List<YaqinYuk>? = null,
) {
    /** Linked in this session, or already on the server. */
    fun fotoBor(bronId: Long, tur: String): Boolean = dalil.containsKey(bronId to tur) || (yakun[bronId]?.fotoSoni?.get(tur) ?: 0) > 0
}

/** A processed photo that has not reached the server yet: kept so «retry» sends the same bytes with the same upload id (no retake). */
private class KutilayotganFoto(val bytes: ByteArray, val mime: String, val opId: String)

@HiltViewModel
class HaydovchiViewModel @Inject constructor(
    private val api: BffApi, private val db: AppDb, private val outbox: OutboxRepository, private val processor: OutboxProcessor, private val json: Json,
    private val photos: PhotoProcessor,
) : ViewModel() {
    private val st = MutableStateFlow(HaydovchiUi())
    private val kutilayotgan = mutableMapOf<Pair<Long, String>, KutilayotganFoto>()
    private val navbatFlow = outbox.active.map { l -> l.mapNotNull { navbatdan(it.id, it.kind, it.payloadJson, it.state, it.lastError) } }
    val state: StateFlow<HaydovchiUi> = combine(st, navbatFlow) { s, n -> s.copy(navbat = n) }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), HaydovchiUi())
    val bff: BffApi get() = api

    init { refresh() }

    /** Free loads near the place of this press (the driver's consent is checked by the caller). */
    internal fun yaqinOl(joy: (suspend () -> Fix?)) {
        if (st.value.liniyaBand) return
        st.value = st.value.copy(liniyaBand = true, liniyaXato = null)
        viewModelScope.launch {
            try {
                val r = yukNatijasi(api.bff(YT_PATH, "POST", yaqinBody(joy()?.nuqta)))
                val l = if (r.ok) parseYaqin(r.body) else null
                if (l != null) st.value = st.value.copy(yaqin = l)
                else st.value = st.value.copy(liniyaXato = if (r.networkError) "NETWORK" else r.code ?: "XATO")
            } finally { st.value = st.value.copy(liniyaBand = false) }
        }
    }

    fun yukOl(x: YaqinYuk, narx: Double?) {
        if (st.value.liniyaBand || (!x.qatiy && narx == null)) return
        st.value = st.value.copy(liniyaBand = true, liniyaXato = null)
        viewModelScope.launch {
            try {
                val r = yukNatijasi(api.bff(YT_PATH, "POST", yukQabulBody(x.id, x.qatiy, narx)))
                if (r.ok && bajarildi(r.body)) { st.value = st.value.copy(yaqin = st.value.yaqin?.filter { it.id != x.id }); refresh() }
                else st.value = st.value.copy(liniyaXato = if (r.networkError) "NETWORK" else r.code ?: "XATO")
            } finally { st.value = st.value.copy(liniyaBand = false) }
        }
    }

    fun refresh() {
        viewModelScope.launch {
            st.value = st.value.copy(syncing = true)
            val p = api.bff(YT_PATH, "POST", profilBody())
            val r = api.bff(YT_PATH, "POST", reysBody())
            if (p.networkError || r.networkError) {
                // No network: show what the phone saw last (marked offline); queued steps are overlaid from the outbox.
                val cp = db.meta().get(KEY_PROFIL)?.let { parseProfil(json.parseToJsonElement(it)) }
                val cr = db.meta().get(KEY_REYS)?.let { parseReys(json.parseToJsonElement(it)) }
                val cb = db.meta().get(KEY_BEKAT)?.let { parseBekatlar(json.parseToJsonElement(it)) }
                st.value = st.value.copy(profil = cp, reyslar = cr, bekatlar = cb.orEmpty().groupBy { it.yukId }, syncing = false, failed = cp == null || cr == null, offline = true)
                return@launch
            }
            val pp = if (p.ok) parseProfil(p.body) else null
            val rr = if (r.ok) parseReys(r.body) else null
            if (pp == null || (pp.profil != null && rr == null)) { st.value = st.value.copy(syncing = false, failed = true, offline = false); return@launch }
            db.meta().put(MetaEntity(KEY_PROFIL, p.body.toString()))
            if (r.ok && rr != null) db.meta().put(MetaEntity(KEY_REYS, r.body.toString()))
            st.value = st.value.copy(profil = pp, reyslar = rr ?: emptyList(), syncing = false, failed = false, offline = false, onlayn = parseOnlayn(p.body))
            takliflarOl()
            bekatOl(rr.orEmpty().filter { it.faol })
            yakunOl(rr.orEmpty().filter { it.faol }.take(3))
        }
    }

    /** Offers are read while online and without an active trip; no position is sent here. */
    suspend fun takliflarOl() {
        val s = st.value
        if (s.onlayn != true || s.reyslar.orEmpty().any { it.faol }) { if (s.takliflar.isNotEmpty()) st.value = s.copy(takliflar = emptyList()); return }
        val r = api.bff(YT_PATH, "POST", takliflarBody())
        val l = if (r.ok) parseTakliflar(r.body) else null
        st.value = st.value.copy(takliflar = l.orEmpty())
    }

    /** Online-only writes: the answer is shown at once, nothing is queued. */
    internal fun liniya(joy: (suspend () -> Fix?)?) {
        val yangi = st.value.onlayn != true
        if (st.value.liniyaBand) return
        st.value = st.value.copy(liniyaBand = true, liniyaXato = null)
        viewModelScope.launch {
            try {
                val fix = if (yangi) joy?.invoke() else null
                val r = yukNatijasi(api.bff(YT_PATH, "POST", holatBody(yangi, fix?.nuqta)))
                if (r.ok && bajarildi(r.body)) { st.value = st.value.copy(onlayn = yangi); takliflarOl() }
                else st.value = st.value.copy(liniyaXato = if (r.networkError) "NETWORK" else r.code ?: "XATO")
            } finally { st.value = st.value.copy(liniyaBand = false) }
        }
    }

    fun javob(yukId: Long, qabul: Boolean) {
        if (st.value.liniyaBand) return
        st.value = st.value.copy(liniyaBand = true, liniyaXato = null)
        viewModelScope.launch {
            try {
                val r = yukNatijasi(api.bff(YT_PATH, "POST", navbatJavobBody(yukId, qabul)))
                if (r.ok && bajarildi(r.body)) { st.value = st.value.copy(takliflar = st.value.takliflar.filter { it.yukId != yukId }); refresh() }
                else st.value = st.value.copy(liniyaXato = if (r.networkError) "NETWORK" else r.code ?: "XATO")
            } finally { st.value = st.value.copy(liniyaBand = false) }
        }
    }

    private suspend fun bekatOl(faol: List<YtReys>) {
        if (faol.isEmpty()) return
        val r = api.bff(YT_PATH, "POST", bekatOlBody(faol.map { it.yukId }))
        val list = (if (r.ok) parseBekatlar(r.body) else null) ?: return // older server: the card works without stops
        db.meta().put(MetaEntity(KEY_BEKAT, r.body.toString()))
        st.value = st.value.copy(bekatlar = list.groupBy { it.yukId })
    }

    private suspend fun yakunOl(reyslar: List<YtReys>) {
        for (reys in reyslar) {
            val r = api.bff(YT_PATH, "POST", yakunBody(reys.id))
            val y = (if (r.ok) parseYakun(r.body) else null) ?: return // not enabled yet: ask no further
            st.value = st.value.copy(yakun = st.value.yakun + (reys.id to y))
        }
    }

    private fun enqueue(id: String, body: kotlinx.serialization.json.JsonObject) {
        viewModelScope.launch {
            // Same id = same write: a second press / restart is ignored by the outbox (insertIgnore) and recognised by the server.
            outbox.enqueue(OutboxEntity(id, KIND_YT, body.toString(), 0L, "", 1, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
            runCatching { processor.drain() }
            refresh()
        }
    }

    /**
     * One press on the big button: validated by the pure rules first (order, duplicates, web-only delivery). With consent ([joy] reads the
     * position) the place of the press is sent once, only after the server has taken the step; offline it is simply not sent.
     */
    internal fun qadam(reys: YtReys, joy: (suspend () -> Fix?)?) {
        val (keyingi, rad) = qadamTekshir(reys, state.value.navbat)
        if (keyingi == null || rad != null) return
        val id = qadamOperationId(reys.id, keyingi)
        viewModelScope.launch {
            st.value = st.value.copy(joyXabar = null)
            outbox.enqueue(OutboxEntity(id, KIND_YT, qadamBody(reys.id, keyingi).toString(), 0L, "", 1, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
            val fix = joy?.invoke()
            runCatching { processor.drain() }
            if (fix != null && keyingi != "yolda" && outbox.active.first().none { it.id == id }) {
                val r = api.bff(YT_PATH, "POST", qadamJoyBody(reys.id, keyingi, fix.nuqta, fix.aniqlikM))
                if (r.ok) joyMasofasi(r.body)?.let { st.value = st.value.copy(joyXabar = joyXabari(it)) }
            }
            refresh()
        }
    }

    /** «Arrived at the stop» / «unloaded»: queued like a step; the position (with consent) travels inside the same write. */
    internal fun bekat(reys: YtReys, b: Bekat, belgi: String, joy: (suspend () -> Fix?)?) {
        if (st.value.joylashmoqda != null) return
        st.value = st.value.copy(joylashmoqda = reys.id, joyXabar = null)
        viewModelScope.launch {
            val fix = try { joy?.invoke() } finally { st.value = st.value.copy(joylashmoqda = null) }
            enqueue(bekatOperationId(b.id, belgi), bekatBelgiBody(reys.id, b.id, belgi, fix?.nuqta))
        }
    }

    /** Sends what still waits in the queue. */
    fun yuborQayta() { viewModelScope.launch { runCatching { processor.drain() }; refresh() } }

    fun bekor(reys: YtReys, sabab: String) {
        if (!bekorMumkin(reys, state.value.navbat) || !bekorTekshir(sabab)) return
        enqueue(bekorOperationId(reys.id), bekorBody(reys.id, sabab))
    }

    /** Uploads one file (online only) and returns the stored key, or sets the trip's error code. */
    private suspend fun faylYubor(bronId: Long, f: KutilayotganFoto): YtFayl? {
        val body = yukDalilMultipart(f.bytes, f.mime, f.opId) ?: run { xato(bronId, "FAYL_KATTA"); return null }
        val r = api.yukDalilUpload(body)
        val fayl = if (r.ok) parseYukDalil(r.body) else null
        if (fayl == null) xato(bronId, if (r.ok) "JAVOB_NOTOGRI" else yukDalilRadKodi(r))
        return fayl
    }

    private fun xato(bronId: Long, kod: String?) {
        st.value = st.value.copy(dalilXato = if (kod == null) st.value.dalilXato - bronId else st.value.dalilXato + (bronId to kod))
    }

    /** Photo -> /api/mobil/yuk-dalil -> `dalil` write (direct, online). No network: the processed photo stays here for «retry». */
    fun foto(reys: YtReys, tur: String, uri: Uri?) {
        if (uri == null || tur !in YT_DALIL_TURLAR) return
        viewModelScope.launch {
            st.value = st.value.copy(yuklanmoqda = reys.id); xato(reys.id, null)
            val p = photos.process(uri, YT_DALIL_MAX_BYTES)
            if (p == null) { xato(reys.id, "FAYL_OQILMADI"); st.value = st.value.copy(yuklanmoqda = null); return@launch }
            kutilayotgan[reys.id to tur] = KutilayotganFoto(p.jpeg, "image/jpeg", faylOperationId())
            yuborFoto(reys.id, tur)
        }
    }

    fun fotoQayta(reys: YtReys, tur: String) { viewModelScope.launch { st.value = st.value.copy(yuklanmoqda = reys.id); xato(reys.id, null); yuborFoto(reys.id, tur) } }

    fun kutilayotganBor(reys: YtReys, tur: String): Boolean = kutilayotgan.containsKey(reys.id to tur)

    private suspend fun yuborFoto(bronId: Long, tur: String) {
        val f = kutilayotgan[bronId to tur] ?: run { st.value = st.value.copy(yuklanmoqda = null); return }
        val fayl = faylYubor(bronId, f)
        if (fayl != null) {
            val d = yukNatijasi(api.bff(YT_PATH, "POST", dalilBody(bronId, tur, fayl)))
            if (d.ok) { kutilayotgan.remove(bronId to tur); st.value = st.value.copy(dalil = st.value.dalil + ((bronId to tur) to fayl)) }
            else xato(bronId, if (d.networkError) "NETWORK" else d.code)
        }
        st.value = st.value.copy(yuklanmoqda = null)
    }

    /** Delivery: optional signature upload (online), then `yetkazdi` through the outbox with the trip's deterministic id. */
    fun yetkaz(reys: YtReys, qabulNom: String, imzoPng: ByteArray?) {
        val fotoBor = st.value.fotoBor(reys.id, "yetkazish")
        if (yetkazishTekshir(reys, state.value.navbat, fotoBor, qabulNom) != null) return
        viewModelScope.launch {
            var imzo: String? = null
            if (imzoPng != null && imzoPng.isNotEmpty()) {
                st.value = st.value.copy(yuklanmoqda = reys.id); xato(reys.id, null)
                val key = reys.id to "imzo"
                val f = kutilayotgan[key]?.takeIf { it.bytes.contentEquals(imzoPng) } ?: KutilayotganFoto(imzoPng, "image/png", faylOperationId()).also { kutilayotgan[key] = it }
                imzo = faylYubor(reys.id, f)?.r2Kalit
                st.value = st.value.copy(yuklanmoqda = null)
                if (imzo == null) return@launch // the error is shown; name, photo and drawing stay on the screen
                kutilayotgan.remove(key)
            }
            enqueue(qadamOperationId(reys.id, "yetkazdi"), yetkazdiBody(reys.id, qabulNom, imzo))
        }
    }

    fun qayta(id: String) { viewModelScope.launch { outbox.retry(id); runCatching { processor.drain() }; refresh() } }
    fun ochir(id: String) { viewModelScope.launch { outbox.delete(id); refresh() } }

    private companion object { const val KEY_PROFIL = "yt_profil"; const val KEY_REYS = "yt_reys"; const val KEY_BEKAT = "yt_bekat" }
}

/** The location consent, asked once: null = not asked yet. */
private fun rozilikOl(c: android.content.Context): Boolean? = c.getSharedPreferences("yt", 0).let { if (it.contains("joy")) it.getBoolean("joy", false) else null }
private fun rozilikSaqla(c: android.content.Context, v: Boolean) { c.getSharedPreferences("yt", 0).edit().putBoolean("joy", v).apply() }

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun HaydovchiScreen(onBack: () -> Unit, vm: HaydovchiViewModel = hiltViewModel(), bolim: TorTab? = null, onBolim: (TorTab) -> Unit = {}) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val ctx = LocalContext.current
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val lang = remember { Lang.entries.firstOrNull { it.code == uiLang() } ?: Lang.Uz }
    val bugun = remember { LocalDate.now(ZoneId.of("Asia/Tashkent")).toString() }
    // Sayt sahifasi qobiq ichida ochiladi (tashqi brauzer emas): bilet `VebSahifa`ning o'zida so'raladi.
    val vebOch = uz.anncorp.smeta.feature.web.LocalVebOch.current
    val sarlavha = stringResource(R.string.mod_haydovchi)
    val openWeb: () -> Unit = { vebOch(QobiqIlova.biletYol("haydovchi"), sarlavha) }
    var rozilik by remember { mutableStateOf(rozilikOl(ctx)) }
    val qoyRozilik = { v: Boolean -> rozilikSaqla(ctx, v); rozilik = v }
    val ruxsatSora = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r -> qoyRozilik(r.values.any { it }) }
    val roziBoldi: () -> Unit = { if (joyRuxsatiBor(ctx)) qoyRozilik(true) else ruxsatSora.launch(JOY_RUXSATLARI) }
    val joy: (suspend () -> Fix?)? = if (rozilik == true) ({ joriyJoy(ctx.applicationContext) }) else null
    // While the screen is open and the driver is online, look for new offers (reads only, no position).
    androidx.compose.runtime.LaunchedEffect(ui.onlayn) { while (ui.onlayn == true) { kotlinx.coroutines.delay(20_000); vm.takliflarOl() } }
    // Inside the narrow shell ([bolim] != null) the shell draws the title and the bar; here is only the tab's content.
    Column(if (bolim == null) Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding() else Modifier.fillMaxSize()) {
        if (bolim == null) WorkTopBar(stringResource(R.string.mod_haydovchi), onBack)
        fun bor(b: TorTab) = bolim == null || bolim == b
        val reyslar = ui.reyslar
        when {
            reyslar == null && ui.syncing -> SkeletonList(3)
            ui.failed || (reyslar == null && ui.profil == null) -> EmptyState(Icons.Filled.Warning, stringResource(R.string.err_server), stringResource(R.string.err_network), stringResource(R.string.retry)) { vm.refresh() }
            ui.profil?.profil == null -> CenterMessage(null, stringResource(R.string.hd_no_profile), null, stringResource(R.string.hd_open_web)) { openWeb() }
            else -> {
                val today = bugungiReyslar(reyslar.orEmpty(), bugun)
                PullToRefreshBox(isRefreshing = ui.syncing, onRefresh = vm::refresh, modifier = Modifier.fillMaxSize()) {
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        val faolBor = today.any { it.faol }
                        if (bor(TorTab.YUKLAR)) {
                            if (bolim != null && faolBor) item { BoshXabar("Avval joriy reysni yakunlang.", lang, tugma = "Reys", onTugma = { onBolim(TorTab.REYS) }) }
                            ui.onlayn?.let { on -> if (!faolBor) item { LiniyaKarta(on, ui.liniyaBand, lang, { vm.liniya(joy) }) } }
                        }
                        ui.liniyaXato?.let { kod -> if (bor(TorTab.YUKLAR)) item { Text(SiteI18n.t(ytXatoKaliti(kod), lang), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) } }
                        if (bor(TorTab.YUKLAR)) items(ui.takliflar, key = { "t" + it.yukId }) { x -> TaklifKarta(x, lang, ui.liniyaBand, { vm.javob(x.yukId, true) }, { vm.javob(x.yukId, false) }) }
                        if (bolim == TorTab.YUKLAR && !faolBor) {
                            // The position goes only with this press, and only after consent.
                            if (rozilik != true) item { RuxsatKarta(lang, roziBoldi, { qoyRozilik(false) }) }
                            joy?.let { j -> item { uz.anncorp.qurai.ui.components.QButton(SiteI18n.t("Yaqin yuklarni ko‘rsatish", lang), { vm.yaqinOl(j) }, Modifier.fillMaxWidth().heightIn(min = 56.dp), fill = true, enabled = !ui.liniyaBand) } }
                            if (ui.yaqin?.isEmpty() == true) item { BoshXabar("Yaqin atrofda bo‘sh yuk yo‘q.", lang) }
                            items(ui.yaqin.orEmpty(), key = { "y" + it.id }) { x -> YaqinKarta(x, lang, ui.liniyaBand, { narx -> vm.yukOl(x, narx) }) }
                        }
                        if (bor(TorTab.DAROMAD)) {
                            item {
                                val kun = LocalDate.parse(bugun)
                                DaromadBlok(daromad(reyslar.orEmpty(), kun, kun), daromad(reyslar.orEmpty(), kun.minusDays(6), kun), lang)
                            }
                        }
                        if (ui.offline) item { Text(stringResource(R.string.err_network), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                        if (bor(TorTab.REYS)) {
                            if (today.isNotEmpty()) item { Text(stringResource(R.string.hd_today) + " (${today.size})", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface) }
                            else item { BoshXabar("Hozir reys yo‘q.", lang, tugma = if (bolim == null) null else "Yuklar", onTugma = { onBolim(TorTab.YUKLAR) }) }
                            if (faolBor) {
                                if (rozilik == null) item { RuxsatKarta(lang, roziBoldi, { qoyRozilik(false) }) }
                                if (rozilik == false) item { TextButton(onClick = roziBoldi, modifier = Modifier.heightIn(min = 48.dp)) { Text(SiteI18n.t("Joylashuv o‘chiq. Yoqish", lang)) } }
                            }
                            ui.joyXabar?.let { (m, km) -> item { Text(SiteI18n.t(m, lang).replace("{n}", km.orEmpty()), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary) } }
                            items(today, key = { it.id }) { r -> ReysCard(r, ui.navbat, ui, lang, vm, openWeb, joy) }
                        }
                        // Earlier delivered trips the server listed (in the full list today's are already above).
                        val tarix = if (!bor(TorTab.DAROMAD)) emptyList() else reyslar.orEmpty().filter { r ->
                            r.mening && (r.holat == "yetkazildi" || r.holat == "yopildi") && (bolim == TorTab.DAROMAD || today.none { it.id == r.id })
                        }.take(20)
                        if (tarix.isNotEmpty()) item { Text(SiteI18n.t("Reyslar tarixi", lang), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface) }
                        else if (bolim == TorTab.DAROMAD) item { BoshXabar("Hali yetkazilgan reys yo‘q. Birinchi yetkazishdan keyin daromad shu yerda ko‘rinadi.", lang) }
                        items(tarix, key = { "h" + it.id }) { r ->
                            WorkCard {
                                Column(Modifier.fillMaxWidth().padding(12.dp)) {
                                    Text((r.aNom ?: "—") + " → " + (r.bNom ?: "—"), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
                                    Text(listOfNotNull(toshkentSana(r.yetkazildiVaqt), r.yuk, r.narx?.let { uz.anncorp.smeta.core.data.formatMoney(it) + " " + SiteI18n.t("so‘m", lang) }).joinToString(" · "),
                                        style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReysCard(r: YtReys, navbat: List<YtNavbat>, ui: HaydovchiUi, lang: Lang, vm: HaydovchiViewModel, openWeb: () -> Unit, joy: (suspend () -> Fix?)?) {
    val ctx = LocalContext.current
    val own = navbat.filter { it.bronId == r.id }
    val joriy = korinadiganQadam(r, navbat)
    val (keyingi, rad) = qadamTekshir(r, navbat)
    var sabab by rememberSaveable(r.id) { mutableStateOf<String?>(null) }
    var naviYoq by remember(r.id) { mutableStateOf(false) }
    val kutilayotganBekat = own.filter { it.amal == "bekat_belgi" && it.yuborilmagan() }.mapNotNull { n -> n.bekatId?.let { id -> n.belgi?.let { id to it } } }
    val bekatlar = korinadiganBekatlar(ui.bekatlar[r.yukId].orEmpty(), kutilayotganBekat)
    val amal = if (rad == null || rad == QadamRad.SaytdaYakunlash) haydovchiAmal(joriy, keyingi, bekatlar) else null
    WorkCard {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(r.yuk, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
            // Price as the server gave it (excl. VAT); unknown stays unknown, never 0.
            Text(r.narx?.let { stringResource(R.string.hd_price, uz.anncorp.smeta.core.data.formatMoney(it)) } ?: stringResource(R.string.hd_price_unknown), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (r.faol) {
                QadamYoli(joriy, lang)
                val manzil = keyingiManzil(joriy, r.aNom, r.a, r.bNom, r.b, bekatlar)
                ManzilBlok(manzil, lang)
                BekatRoyxati(bekatlar, lang)
                // Hidden where there is nowhere to drive (same as the site) or the place has no point.
                if (joriy != "keldi" && joriy != "yetkazdi" && manzil.yol.isNotEmpty()) NavigatorTugma(lang, { naviYoq = !navigatorOch(ctx, navigatorHavolalar(manzil.yol)) })
                if (naviYoq) Text(SiteI18n.t("Telefonda xarita ilovasi topilmadi.", lang), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            } else {
                Text((r.aNom ?: "—") + " → " + (r.bNom ?: "—"), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
            }
            ui.yakun[r.id]?.vaqtlar?.let { v ->
                val qator = YT_VAQT_QADAMLARI.mapNotNull { k -> v[k]?.let { yakunVaqti(it) }?.let { SiteI18n.t(YT_VAQT_NOMI.getValue(k), lang) + " " + it } }
                if (qator.isNotEmpty()) Text(qator.joinToString(" · "), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (!r.faol) Text(stringResource(R.string.hd_delivered), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
            if (own.any { it.yuborilmagan() }) YuborilmadiBlok(lang, vm::yuborQayta)
            if (bekorKutilmoqda(r, navbat)) Text(stringResource(R.string.hd_cancelling), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.error)
            own.filter { it.radEtilgan() }.forEach { n ->
                Text(stringResource(R.string.hd_rejected, SiteI18n.t(ytXatoKaliti(n.xato), lang)), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { vm.qayta(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_retry)) }
                    TextButton(onClick = { vm.ochir(n.id) }, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_discard), color = MaterialTheme.colorScheme.error) }
                }
            }
            val band = ui.yuklanmoqda == r.id
            ui.dalilXato[r.id]?.let { kod ->
                Text(if (kod == "NETWORK") stringResource(R.string.hd_upload_offline) else stringResource(R.string.hd_upload_failed, SiteI18n.t(ytXatoKaliti(kod), lang)),
                    style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            }
            if (band) Text(stringResource(R.string.hd_uploading), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            // The server refuses `yuklandi` / `yolda` without a loading photo: offered here so the step is not rejected.
            if (yuklashFotoKerak(r, navbat)) FotoQator(r, "yuklash", R.string.hd_photo_load, ui, vm, band)
            val joylashmoqda = ui.joylashmoqda == r.id
            if (joylashmoqda) Text(SiteI18n.t("Joylashuv aniqlanmoqda…", lang), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            when (amal) {
                is HaydovchiAmal.Qadam -> KattaTugma(SiteI18n.t(haydovchiTugmaMatni(amal), lang), { vm.qadam(r, joy) })
                is HaydovchiAmal.BekatKeldi -> KattaTugma(SiteI18n.t(haydovchiTugmaMatni(amal), lang), { vm.bekat(r, amal.bekat, "keldi", joy) }, enabled = !joylashmoqda)
                is HaydovchiAmal.BekatTushirdim -> KattaTugma(SiteI18n.t(haydovchiTugmaMatni(amal), lang), { vm.bekat(r, amal.bekat, "tushirildi", joy) }, enabled = !joylashmoqda)
                HaydovchiAmal.Yetkazish -> {
                    YetkazishForma(r, navbat, ui, vm, band)
                    TextButton(onClick = openWeb, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_finish_web)) }
                }
                null -> Unit
            }
            if (bekorMumkin(r, navbat)) {
                Text(stringResource(R.string.hd_cancel_reason), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                uz.anncorp.smeta.core.ui.ChipRow { YT_BEKOR_SABAB.forEach { s -> FilterChip(selected = sabab == s, onClick = { sabab = s }, label = { Text(SiteI18n.t(s, lang)) }) } }
                OutlinedButton(onClick = { sabab?.let { vm.bekor(r, it) } }, enabled = sabab != null, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_cancel)) }
            }
        }
    }
}

/** Camera first (CAMERA permission asked when pressed); denied or no camera -> gallery picker. The file goes to the app cache only. */
@Composable
private fun rememberFotoOl(onUri: (Uri?) -> Unit): () -> Unit {
    val ctx = LocalContext.current
    val fayl = remember { arrayOfNulls<File>(1) }
    val galereya = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> onUri(uri) }
    val kamera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val f = fayl[0]
        onUri(if (ok && f != null) FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f) else null)
    }
    val galereyaOch = { galereya.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
    val kameraOch = {
        val dir = File(ctx.cacheDir, "webup").also { it.mkdirs() }
        val f = File(dir, "yuk-" + System.currentTimeMillis() + ".jpg")
        fayl[0] = f
        runCatching { kamera.launch(FileProvider.getUriForFile(ctx, ctx.packageName + ".files", f)) }.onFailure { galereyaOch() }
        Unit
    }
    val ruxsat = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) kameraOch() else galereyaOch() }
    return {
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) kameraOch()
        else ruxsat.launch(Manifest.permission.CAMERA)
    }
}

@Composable
private fun FotoQator(r: YtReys, tur: String, yorliq: Int, ui: HaydovchiUi, vm: HaydovchiViewModel, band: Boolean) {
    val ol = rememberFotoOl { uri -> vm.foto(r, tur, uri) }
    val saqlangan = ui.fotoBor(r.id, tur)
    if (saqlangan) Text(stringResource(R.string.hd_photo_saved), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = ol, enabled = !band, modifier = Modifier.weight(1f).heightIn(min = 56.dp)) {
            Text(stringResource(if (saqlangan) R.string.hd_photo_retake else yorliq))
        }
        if (!saqlangan && ui.dalilXato[r.id] != null && vm.kutilayotganBor(r, tur)) {
            OutlinedButton(onClick = { vm.fotoQayta(r, tur) }, enabled = !band, modifier = Modifier.heightIn(min = 56.dp)) { Text(stringResource(R.string.hd_retry)) }
        }
    }
}

/** Delivery on the phone (same rule as the web): delivery photo + receiver name required, signature optional. */
@Composable
private fun YetkazishForma(r: YtReys, navbat: List<YtNavbat>, ui: HaydovchiUi, vm: HaydovchiViewModel, band: Boolean) {
    var qabulNom by rememberSaveable(r.id) { mutableStateOf("") }
    val chiziqlar = remember(r.id) { mutableStateListOf<List<Offset>>() }
    val joriyChiziq = remember(r.id) { mutableStateListOf<Offset>() }
    var olcham by remember(r.id) { mutableStateOf(IntSize.Zero) }
    val fotoBor = ui.fotoBor(r.id, "yetkazish")
    val rad = yetkazishTekshir(r, navbat, fotoBor, qabulNom)
    FotoQator(r, "yetkazish", R.string.hd_photo_deliver, ui, vm, band)
    OutlinedTextField(
        value = qabulNom, onValueChange = { qabulNom = it.take(YT_QABUL_NOM_MAX) }, singleLine = true,
        label = { Text(stringResource(R.string.hd_receiver)) }, modifier = Modifier.fillMaxWidth(),
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
    )
    Text(stringResource(R.string.hd_signature), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    val rang = MaterialTheme.colorScheme.onSurface
    Canvas(
        Modifier.fillMaxWidth().height(160.dp).border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(8.dp))
            .onSizeChanged { olcham = it }
            .pointerInput(r.id) {
                detectDragGestures(
                    onDragStart = { joriyChiziq.clear(); joriyChiziq.add(it) },
                    onDrag = { ch, _ -> joriyChiziq.add(ch.position) },
                    onDragEnd = { if (joriyChiziq.size > 1) chiziqlar.add(joriyChiziq.toList()); joriyChiziq.clear() },
                )
            }
            .semantics { contentDescription = "imzo" },
    ) {
        (chiziqlar + listOf(joriyChiziq.toList())).forEach { c -> for (i in 1 until c.size) drawLine(rang, c[i - 1], c[i], strokeWidth = 4f, cap = StrokeCap.Round) }
    }
    if (chiziqlar.isNotEmpty()) TextButton(onClick = { chiziqlar.clear() }, modifier = Modifier.heightIn(min = 48.dp)) { Text(stringResource(R.string.hd_signature_clear)) }
    when (rad) {
        YetkazishRad.FotoKerak -> Text(stringResource(R.string.hd_need_photo), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        YetkazishRad.QabulNomKerak -> Text(stringResource(R.string.hd_need_receiver), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        else -> Unit
    }
    Button(
        onClick = { vm.yetkaz(r, qabulNom, imzoPng(chiziqlar.toList(), olcham)) }, enabled = rad == null && !band,
        modifier = Modifier.fillMaxWidth().heightIn(min = DRIVER_BUTTON),
    ) { Text(stringResource(R.string.hd_deliver), style = MaterialTheme.typography.titleMedium) }
}

/** Signature strokes -> PNG (black on white). Nothing drawn -> null (the signature is optional). */
private fun imzoPng(chiziqlar: List<List<Offset>>, olcham: IntSize): ByteArray? {
    if (chiziqlar.isEmpty() || olcham.width <= 0 || olcham.height <= 0) return null
    val bmp = android.graphics.Bitmap.createBitmap(olcham.width, olcham.height, android.graphics.Bitmap.Config.ARGB_8888)
    val c = android.graphics.Canvas(bmp)
    c.drawColor(android.graphics.Color.WHITE)
    val p = android.graphics.Paint().apply { color = android.graphics.Color.BLACK; strokeWidth = 4f; style = android.graphics.Paint.Style.STROKE; strokeCap = android.graphics.Paint.Cap.ROUND; isAntiAlias = true }
    chiziqlar.forEach { s -> for (i in 1 until s.size) c.drawLine(s[i - 1].x, s[i - 1].y, s[i].x, s[i].y, p) }
    val out = ByteArrayOutputStream().also { bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
    bmp.recycle()
    return out
}
