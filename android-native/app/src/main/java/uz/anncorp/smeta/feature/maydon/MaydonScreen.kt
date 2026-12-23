package uz.anncorp.smeta.feature.maydon

import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.db.ObyektEntity
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.ui.ChipRow
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.web.LocalVebOch
import java.security.MessageDigest
import java.time.LocalDate
import java.time.ZoneId
import javax.inject.Inject

/*
 * «Qurilish maydoni» on the phone: the site's builder views (prorab «Bugun», week plan, brigade report, remarks with deadlines, the work journal)
 * as native tabs over the SAME readers (shared MaydonManba). Read-only — every number is the server's (volumes per unit; no money is shown or
 * formed). Cold start shows the last answer the phone saw (cache first), then the live one; offline it stays on the cache with «Oflayn».
 * The daily note is kept ON THE PHONE ONLY: the server has no writer for a journal note (stated on screen), so nothing is pretended to be sent.
 */

enum class MaydonTab(val kalit: String) { BUGUN("Bugun"), HAFTA("Hafta rejasi"), BRIGADA("Brigadalar"), ESLATMA("Remarklar"), JURNAL("Ish jurnali") }

/** Remembers every raw answer of the maydon readers in `db.meta` and replays it when the network is gone (or when [faqatKesh], for the first paint). */
class MaydonKeshApi(private val api: BffApi, private val db: AppDb, private val faqatKesh: Boolean) : BffApi {
    @Volatile var tarmoqYoq = false; private set
    @Volatile var keshdan = false; private set
    private fun kalit(path: String, method: String, body: JsonElement?): String {
        val h = MessageDigest.getInstance("SHA-256").digest("$method $path ${body ?: ""}".toByteArray()).joinToString("") { "%02x".format(it) }.take(32)
        return "maydon_kesh:$h"
    }
    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
        val k = kalit(path, method, body)
        suspend fun kesh(): ApiResult? = db.meta().get(k)?.let { s -> runCatching { ApiResult(200, Json.parseToJsonElement(s)) }.getOrNull() }?.also { keshdan = true }
        if (faqatKesh) return kesh() ?: ApiResult(0, null)
        val r = api.bff(path, method, body, etag)
        if (r.networkError) { tarmoqYoq = true; return kesh() ?: r }
        if (r.ok && r.body != null) db.meta().put(MetaEntity(k, r.body.toString()))
        return r
    }
    override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(0, null)
}

data class MaydonUi(
    val cid: Long? = null,
    val obyektlar: List<ObyektEntity> = emptyList(),
    val obyektId: Long? = null,
    val tab: MaydonTab = MaydonTab.BUGUN,
    val bugun: String = LocalDate.now(ZoneId.of("Asia/Tashkent")).toString(),
    val brigadaSana: String = LocalDate.now(ZoneId.of("Asia/Tashkent")).toString(),
    val haftaDan: String = haftaOraligi(LocalDate.now(ZoneId.of("Asia/Tashkent")).toString()).first,
    val yuklanmoqda: Boolean = false,
    val oflayn: Boolean = false,
    val keshdan: Boolean = false,
    val xato: String? = null,
    val taxta: BugunTaxta? = null,
    val hafta: Manba<RejaIsh>? = null,
    val haftaBosh: String? = null,
    val brigada: Manba<BrigadaHisobot>? = null,
    val kuzatuv: Manba<Kuzatuv>? = null,
    val jurnal: JurnalModeli? = null,
    val sahifa: Int = 1,
    val izoh: String = "",
)

@HiltViewModel
class MaydonViewModel @Inject constructor(
    val api: BffApi, private val db: AppDb, private val ctx: WorkContext, saved: SavedStateHandle,
) : ViewModel() {
    private val st = MutableStateFlow(MaydonUi(tab = MaydonTab.entries.firstOrNull { it.name.equals(saved.get<String>("tab"), true) } ?: MaydonTab.BUGUN))
    val state: StateFlow<MaydonUi> = st.asStateFlow()
    private var ish: Job? = null

    init {
        viewModelScope.launch {
            // Opened from a reminder the workplace may arrive a moment after the screen.
            val cid = ctx.current.value?.companyId ?: kotlinx.coroutines.withTimeoutOrNull(3000) { ctx.current.first { it != null } }?.companyId
            if (cid == null) { st.value = st.value.copy(xato = "Avval obyektni tanlang."); return@launch }
            val obs = db.obyekt().observe(cid).first()
            val oxirgi = db.meta().get("maydon_obyekt_$cid")?.toLongOrNull()?.takeIf { id -> obs.any { it.id == id } } ?: obs.singleOrNull()?.id
            st.value = st.value.copy(cid = cid, obyektlar = obs, obyektId = oxirgi)
            izohOqi(); load()
        }
    }

    private fun izohKalit(s: MaydonUi) = "maydon_izoh_${s.cid}_${s.obyektId}_${s.bugun}"
    private suspend fun izohOqi() { val s = st.value; if (s.obyektId != null) st.value = s.copy(izoh = db.meta().get(izohKalit(s)).orEmpty()) }

    fun obyekt(id: Long) {
        val cid = st.value.cid ?: return
        st.value = st.value.copy(obyektId = id, taxta = null, hafta = null, brigada = null, kuzatuv = null, jurnal = null, sahifa = 1)
        viewModelScope.launch { db.meta().put(MetaEntity("maydon_obyekt_$cid", id.toString())); izohOqi() }
        load()
    }
    fun tab(t: MaydonTab) { st.value = st.value.copy(tab = t, sahifa = 1); load() }
    fun brigadaKun(n: Int) { st.value = st.value.copy(brigadaSana = kunQosh(st.value.brigadaSana, n), brigada = null); load() }
    fun hafta(n: Int) { st.value = st.value.copy(haftaDan = kunQosh(st.value.haftaDan, 7 * n), hafta = null, jurnal = null, sahifa = 1); load() }
    fun yana() { st.value = st.value.copy(sahifa = st.value.sahifa + 1) }

    /** The note is written to the phone on every change (nothing typed is lost); it is never sent — there is no server writer. */
    fun izoh(v: String) {
        val s = st.value.copy(izoh = v.take(4000)); st.value = s
        viewModelScope.launch { db.meta().put(MetaEntity(izohKalit(s), s.izoh)) }
    }

    fun load() {
        val s0 = st.value
        val cid = s0.cid ?: return
        val oid = s0.obyektId ?: return
        val nom = s0.obyektlar.firstOrNull { it.id == oid }?.nom.orEmpty()
        ish?.cancel()
        ish = viewModelScope.launch {
            st.value = st.value.copy(yuklanmoqda = true, xato = null)
            // 1) cache first: the last answer the phone saw, painted at once (no network wait on a cold start).
            val kesh = MaydonKeshApi(api, db, faqatKesh = true)
            runCatching { hisobla(MaydonManba(kesh), cid, oid, nom, s0) }.getOrNull()?.let { u -> if (kesh.keshdan) st.value = u(st.value).copy(keshdan = true) }
            // 2) live.
            val jonli = MaydonKeshApi(api, db, faqatKesh = false)
            val u = runCatching { hisobla(MaydonManba(jonli), cid, oid, nom, s0) }.getOrNull()
            st.value = (u?.invoke(st.value) ?: st.value).copy(yuklanmoqda = false, oflayn = jonli.tarmoqYoq, keshdan = jonli.tarmoqYoq && jonli.keshdan,
                xato = if (u == null) "Ma’lumot o‘qilmadi" else null)
        }
    }

    private suspend fun hisobla(m: MaydonManba, cid: Long, oid: Long, nom: String, s: MaydonUi): (MaydonUi) -> MaydonUi = when (s.tab) {
        MaydonTab.BUGUN -> {
            val g = m.grafik(cid, oid)
            val t = bugunTaxta(s.bugun, g, m.zayavka(cid, oid), m.bugungiOdamlar(cid, oid, s.bugun), MaydonManba.aosrBugun(m.aosr(cid, oid)), m.lab(cid, oid))
                .copy(qabul = m.qabulKutayotgan(cid, oid), kutish = m.texnikaKutishi(cid, oid, s.bugun))
            ({ it.copy(taxta = t) })
        }
        MaydonTab.HAFTA -> {
            val g = m.grafik(cid, oid)
            val gacha = kunQosh(s.haftaDan, 6)
            val h: Manba<RejaIsh> = when (g) { is Manba.Bor -> Manba.Bor(g.qatorlar.flatMap { haftaRejasi(it, s.haftaDan, gacha) }); is Manba.Yoq -> g }
            val bosh = (g as? Manba.Bor)?.qatorlar?.firstOrNull()?.let { j -> j.boshSana?.let { b -> b + " · " + (j.boshManba ?: "") } }
            ({ it.copy(hafta = h, haftaBosh = bosh) })
        }
        MaydonTab.BRIGADA -> {
            val d = s.brigadaSana
            val f = m.fakt(oid, d, d); val o = m.odam(cid, oid, d, d); val n = m.naryad(cid, oid, tafsilot = true, dan = d, gacha = d)
            val b: Manba<BrigadaHisobot> = when {
                f is Manba.Yoq -> f; n is Manba.Yoq -> n
                else -> Manba.Bor(listOf(brigadaHisoboti(d, f.qatorlarYoki.orEmpty(), o.qatorlarYoki.orEmpty(), n.qatorlarYoki.orEmpty())), toliqEmas = o is Manba.Yoq || (n as Manba.Bor).toliqEmas)
            }
            ({ it.copy(brigada = b) })
        }
        MaydonTab.ESLATMA -> {
            val e = m.eslatmalar(cid, oid)
            val k: Manba<Kuzatuv> = when (e) { is Manba.Bor -> Manba.Bor(listOf(kuzatuv(s.bugun, e.qatorlar, null)), e.toliqEmas); is Manba.Yoq -> e }
            ({ it.copy(kuzatuv = k) })
        }
        MaydonTab.JURNAL -> {
            val gacha = kunQosh(s.haftaDan, 6)
            val j = jurnalYigish(m.jurnal(cid, oid, nom, s.haftaDan, gacha), s.haftaDan, gacha)
            ({ it.copy(jurnal = j) })
        }
    }
}

private fun sanaKor(s: String?): String = s?.take(10)?.split('-')?.reversed()?.joinToString(".") ?: "—"
private fun hajmKor(x: Double?): String = x?.let { java.math.BigDecimal(it).setScale(3, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString() } ?: "—"
private fun jamiKor(l: List<BirlikJami>): String = if (l.isEmpty()) "—" else l.joinToString(" · ") { hajmKor(it.hajm) + " " + it.birlik.ifEmpty { "—" } }

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun MaydonScreen(onBack: () -> Unit, onNaryad: () -> Unit = {}, vm: MaydonViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    val til = LocalConfiguration.current.locales[0].language
    val t: (String) -> String = { SiteI18n.t(it, til) }
    val veb = LocalVebOch.current
    var hisobot by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf(false) }
    val hisobotCid = ui.cid
    val hisobotOid = ui.obyektId
    if (hisobot && hisobotCid != null && hisobotOid != null) {
        androidx.activity.compose.BackHandler { hisobot = false }
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            WorkTopBar(t("Kunlik hisobot"), { hisobot = false })
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp, 4.dp, 16.dp, 28.dp)) {
                val hisobotTil = uz.anncorp.smeta.core.i18n.Lang.entries.firstOrNull { it.code == til } ?: uz.anncorp.smeta.core.i18n.Lang.Uz
                var yangilangan by androidx.compose.runtime.remember { androidx.compose.runtime.mutableStateOf(0) }
                KunlikYozuvBolimi(hisobotCid, hisobotOid, ui.obyektlar.firstOrNull { it.id == hisobotOid }?.nom.orEmpty(), hisobotTil, { yangilangan++ })
                androidx.compose.foundation.layout.Spacer(Modifier.padding(top = 12.dp))
                uz.anncorp.qurai.ui.nazorat.KunlikHisobotEkrani(vm.api, hisobotCid, hisobotOid, hisobotTil, { y -> veb(y, t("Kunlik hisobot")) }, tick = yangilangan)
            }
        }
        return
    }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()) {
        WorkTopBar(t("Qurilish maydoni"), onBack)
        if (hisobotOid != null) uz.anncorp.qurai.ui.components.QListRow(t("Kunlik hisobot"), onClick = { hisobot = true })
        when {
            ui.cid == null -> EmptyState(Icons.Filled.Warning, t(ui.xato ?: "Avval obyektni tanlang."))
            ui.obyektlar.isEmpty() -> EmptyState(Icons.Filled.Warning, t("Obyektlar ro‘yxati telefonda yo‘q. Bosh sahifani internetda bir marta yangilang."))
            else -> PullToRefreshBox(isRefreshing = ui.yuklanmoqda, onRefresh = vm::load, modifier = Modifier.weight(1f)) {
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    item {
                        ChipRow { ui.obyektlar.forEach { o -> FilterChip(selected = o.id == ui.obyektId, onClick = { vm.obyekt(o.id) }, label = { Text(o.nom, maxLines = 1) }, modifier = Modifier.heightIn(min = 48.dp)) } }
                    }
                    item {
                        ChipRow { MaydonTab.entries.forEach { k -> FilterChip(selected = ui.tab == k, onClick = { vm.tab(k) }, label = { Text(t(k.kalit)) }, modifier = Modifier.heightIn(min = 48.dp)) } }
                    }
                    if (ui.oflayn || ui.keshdan) item {
                        Text(t(if (ui.oflayn) "Oflayn" else "Saqlangan ma’lumot") + (if (ui.keshdan) " · " + t("oxirgi ko‘rilgan javob ko‘rsatilmoqda") else ""),
                            style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary)
                    }
                    ui.xato?.let { x -> item { Text(t(x), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) } }
                    if (ui.obyektId == null) item { Text(t("Obyektni tanlang"), style = MaterialTheme.typography.bodyMedium) }
                    else when (ui.tab) {
                        MaydonTab.BUGUN -> bugunBolim(ui, t, vm::izoh, onNaryad)
                        MaydonTab.HAFTA -> haftaBolim(ui, t, vm::hafta) { veb("/admin/grafik", t("Ish grafigi")) }
                        MaydonTab.BRIGADA -> brigadaBolim(ui, t, vm::brigadaKun)
                        MaydonTab.ESLATMA -> {
                            item { EslatmaYoqish(t) }
                            eslatmaBolim(ui, t, vm::yana) { y -> veb(y, t("Remarklar")) }
                        }
                        MaydonTab.JURNAL -> jurnalBolim(ui, t, vm::hafta, vm::yana)
                    }
                }
            }
        }
    }
}

@Composable private fun Sarlavha(s: String) = Text(s, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface)
@Composable private fun Izoh(s: String) = Text(s, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
@Composable private fun Yoq(t: (String) -> String, sabab: String) = Text(t("Ma’lumot yo‘q") + " (" + t(sabab) + ")", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)

@Composable
private fun Karta(content: @Composable () -> Unit) = WorkCard(modifier = Modifier.fillMaxWidth()) { Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) { content() } }

private fun LazyListScope.kutish(ui: MaydonUi, bor: Boolean) { if (!bor && ui.yuklanmoqda) item { androidx.compose.material3.LinearProgressIndicator(Modifier.fillMaxWidth()) } }

private fun LazyListScope.bugunBolim(ui: MaydonUi, t: (String) -> String, onIzoh: (String) -> Unit, onNaryad: () -> Unit) {
    val b = ui.taxta
    kutish(ui, b != null)
    if (b != null) {
        b.qabul?.let { r ->
            item {
                Karta {
                    Sarlavha(t("Qabul kutayotgan naryadlar"))
                    when (r) {
                        is Manba.Yoq -> Yoq(t, r.sabab)
                        is Manba.Bor -> {
                            if (r.qatorlar.isEmpty()) Izoh(t("Qabul kutayotgan naryad yo‘q"))
                            r.qatorlar.take(5).forEach { n -> Text(n.raqam + " · " + n.usta + (n.brigada?.let { " · $it" } ?: ""), style = MaterialTheme.typography.bodyMedium) }
                            if (r.qatorlar.isNotEmpty()) OutlinedButton(onClick = onNaryad, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(t("Naryadlarni ochish") + " (" + r.qatorlar.size + ")") }
                        }
                    }
                }
            }
        }
        item {
            Karta {
                Sarlavha(t("Bugun rejada"))
                when (val r = b.reja) {
                    is Manba.Yoq -> Yoq(t, r.sabab)
                    is Manba.Bor -> if (r.qatorlar.isEmpty()) Izoh(t("Bugunga rejalangan ish yo‘q")) else r.qatorlar.forEach { x ->
                        Text(listOfNotNull(x.kod, x.nom).joinToString(" "), style = MaterialTheme.typography.bodyMedium)
                        Izoh(sanaKor(x.bosh) + " – " + sanaKor(x.tugash) + " · " + x.kun + " " + t("kun"))
                    }
                }
                Izoh(t("Reja sanalari mehnat bo‘yicha; bajarilish foizi va kechikish saytda."))
            }
        }
        item {
            Karta {
                Sarlavha(t("Material kutilmoqda"))
                when (val r = b.material) {
                    is Manba.Yoq -> Yoq(t, r.sabab)
                    is Manba.Bor -> if (r.qatorlar.isEmpty()) Izoh(t("2 kun ichida kerak material yo‘q")) else r.qatorlar.forEach { x ->
                        Text(x.nom + " · " + hajmKor(x.qoldi) + " " + (x.birlik ?: ""), style = MaterialTheme.typography.bodyMedium)
                        Text(sanaKor(x.kerak) + if (x.muddatOtgan) " · " + t("muddati o‘tgan") else "", style = MaterialTheme.typography.labelMedium,
                            color = if (x.muddatOtgan) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
        b.zayavkaOchiq?.let { r ->
            item {
                Karta {
                    Sarlavha(t("Kutilayotgan material zayavkalari"))
                    when (r) {
                        is Manba.Yoq -> Yoq(t, r.sabab)
                        is Manba.Bor -> {
                            if (r.qatorlar.isEmpty()) Izoh(t("Ochiq zayavka yo‘q")) else Izoh(t("Ochiq") + ": " + r.qatorlar.size)
                            r.qatorlar.take(5).forEach { x -> Text(x.nom + " · " + hajmKor(x.qoldi) + " " + (x.birlik ?: "") + (x.kerak?.let { " · " + sanaKor(it) } ?: ""), style = MaterialTheme.typography.bodyMedium) }
                        }
                    }
                }
            }
        }
        b.kutish?.let { r ->
            item {
                Karta {
                    Sarlavha(t("Texnika kutishi (bugungi reyslar)"))
                    when (r) {
                        is Manba.Yoq -> Yoq(t, r.sabab)
                        is Manba.Bor -> {
                            if (r.qatorlar.isEmpty()) Izoh(t("Reyslarda kutish yozilmagan"))
                            r.qatorlar.forEach { x -> Text(x.mashina + " — " + hajmKor(x.daqiqa) + " " + t("daqiqa"), style = MaterialTheme.typography.bodyMedium) }
                            if (r.toliqEmas) Izoh(t("Ro‘yxat chegarasiga yetdi — to‘liq ro‘yxat saytda"))
                        }
                    }
                    Izoh(t("Serverda obyekt prostoyi reyestri yo‘q: faqat reyslardagi kutish daqiqalari ko‘rsatiladi."))
                }
            }
        }
        item {
            Karta {
                Sarlavha(t("Odamlar"))
                when (val r = b.odam) {
                    is Manba.Yoq -> Yoq(t, r.sabab)
                    is Manba.Bor -> r.qatorlar.firstOrNull()?.let { o ->
                        Text(t("Keldi") + ": " + o.keldi + " · " + t("Belgilanmagan") + ": " + o.belgilanmagan, style = MaterialTheme.typography.bodyMedium)
                        o.kelmadi.forEach { y -> Izoh(y.ism + " — " + t(y.sabab)) }
                    }
                }
            }
        }
        item {
            Karta {
                Sarlavha(t("Imzo kutayotgan aktlar"))
                when (val r = b.aktlar) {
                    is Manba.Yoq -> Yoq(t, r.sabab)
                    is Manba.Bor -> {
                        if (r.qatorlar.isEmpty()) Izoh(t("Kutayotgan akt yo‘q"))
                        r.qatorlar.forEach { a -> Text((if (a.tur == "aosr") "АОСР" else t("Laboratoriya")) + " " + (a.raqam ?: "—") + " · " + (a.nom ?: "—") + " · " + sanaKor(a.sana), style = MaterialTheme.typography.bodyMedium) }
                        if (r.toliqEmas) Izoh(t("Bir manba o‘qilmadi — ro‘yxat to‘liq emas"))
                    }
                }
            }
        }
    }
    item {
        Karta {
            Sarlavha(t("Kunlik izoh"))
            OutlinedTextField(ui.izoh, onIzoh, placeholder = { Text(t("Bugun nima bo‘ldi: ob-havo, to‘xtash, ko‘rsatma…")) }, minLines = 3, modifier = Modifier.fillMaxWidth())
            Izoh(t("Faqat shu telefonda saqlanadi: serverda jurnal izohini yozuvchi funksiya hali yo‘q."))
        }
    }
}

private fun LazyListScope.haftaBolim(ui: MaydonUi, t: (String) -> String, onHafta: (Int) -> Unit, onSayt: () -> Unit) {
    item { HaftaTanlov(ui.haftaDan, t, onHafta) }
    val h = ui.hafta
    kutish(ui, h != null)
    when (h) {
        null -> {}
        is Manba.Yoq -> item { Yoq(t, h.sabab) }
        is Manba.Bor -> {
            if (h.qatorlar.isEmpty()) item { Izoh(t("Bu haftaga rejalangan ish yo‘q")) }
            items(h.qatorlar, key = { "r" + it.id }) { x ->
                Karta {
                    Text(listOfNotNull(x.kod, x.nom).joinToString(" "), style = MaterialTheme.typography.bodyMedium)
                    Izoh(t("Reja") + ": " + sanaKor(x.bosh) + " – " + sanaKor(x.tugash) + " · " + x.kun + " " + t("kun") + " · " + hajmKor(x.brigada) + "×" + hajmKor(x.smena))
                    Izoh(t("Fakt") + ": " + (if (x.faktBirinchi == null) "—" else sanaKor(x.faktBirinchi) + " – " + sanaKor(x.faktOxirgi)))
                }
            }
        }
    }
    item {
        Izoh(t("Reja sanalari mehnat bo‘yicha; bajarilish foizi va kechikish saytda."))
        OutlinedButton(onClick = onSayt, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(t("Saytda ochish")) }
    }
}

@Composable
private fun HaftaTanlov(dan: String, t: (String) -> String, onHafta: (Int) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(onClick = { onHafta(-1) }, modifier = Modifier.heightIn(min = 48.dp)) { Text("‹") }
        Text(sanaKor(dan) + " – " + sanaKor(kunQosh(dan, 6)), style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
        OutlinedButton(onClick = { onHafta(1) }, modifier = Modifier.heightIn(min = 48.dp)) { Text("›") }
    }
}

private fun LazyListScope.brigadaBolim(ui: MaydonUi, t: (String) -> String, onKun: (Int) -> Unit) {
    item {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { onKun(-1) }, modifier = Modifier.heightIn(min = 48.dp)) { Text("‹") }
            Text(sanaKor(ui.brigadaSana), style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
            OutlinedButton(onClick = { onKun(1) }, enabled = ui.brigadaSana < ui.bugun, modifier = Modifier.heightIn(min = 48.dp)) { Text("›") }
        }
    }
    val b = ui.brigada
    kutish(ui, b != null)
    when (b) {
        null -> {}
        is Manba.Yoq -> item { Yoq(t, b.sabab) }
        is Manba.Bor -> {
            val h = b.qatorlar.single()
            item { Izoh(t("Jami") + ": " + jamiKor(h.jami) + " · " + t("Odamlar") + ": " + h.odamlar.size) }
            if (b.toliqEmas) item { Izoh(t("Bir manba o‘qilmadi — ro‘yxat to‘liq emas")) }
            items(h.brigadalar, key = { "b" + it.raqam }) { k ->
                Karta {
                    Sarlavha(k.raqam + " · " + k.usta + (k.brigada?.let { " · $it" } ?: ""))
                    if (k.tafsilotYoq) Izoh(t("Naryad tafsiloti o‘qilmadi")) else if (k.ishlar.isEmpty()) Izoh(t("Bu kunga fakt yozilmagan"))
                    k.ishlar.forEach { i -> Text(listOfNotNull(i.kod, i.nom).joinToString(" ") + " — " + hajmKor(i.hajm) + " " + (i.birlik ?: ""), style = MaterialTheme.typography.bodyMedium) }
                }
            }
            if (h.ikkilangan.isNotEmpty()) item {
                Karta {
                    Sarlavha(t("Bir nechta naryadda"))
                    h.ikkilangan.forEach { i -> Text(i.ish.nom + " — " + hajmKor(i.ish.hajm) + " · " + i.naryadlar.joinToString(", "), style = MaterialTheme.typography.bodyMedium) }
                }
            }
            if (h.brigadasiz.isNotEmpty()) item {
                Karta {
                    Sarlavha(t("Naryadsiz ishlar"))
                    h.brigadasiz.forEach { i -> Text(listOfNotNull(i.kod, i.nom).joinToString(" ") + " — " + hajmKor(i.hajm) + " " + (i.birlik ?: ""), style = MaterialTheme.typography.bodyMedium) }
                }
            }
        }
    }
}

/** Asked in context: reminders for overdue remarks and «Sizdan kutilmoqda» need the notification grant (Android 13+); the screen works without it. */
@Composable
private fun EslatmaYoqish(t: (String) -> String) {
    val c = androidx.compose.ui.platform.LocalContext.current
    var bor by rememberSaveable { mutableStateOf(uz.anncorp.smeta.core.eslatma.Eslatmalar.ruxsatBor(c)) }
    val sora = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { ok ->
        bor = ok; if (ok) uz.anncorp.smeta.core.eslatma.Eslatmalar.hozir(c)
    }
    if (bor) return
    Karta {
        Izoh(t("Kechikkan remark va sizdan kutilayotgan ishlar haqida telefon eslatib tursinmi?"))
        OutlinedButton(onClick = { if (android.os.Build.VERSION.SDK_INT >= 33) sora.launch(android.Manifest.permission.POST_NOTIFICATIONS) },
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(t("Eslatmalarni yoqish")) }
    }
}

private fun LazyListScope.eslatmaBolim(ui: MaydonUi, t: (String) -> String, onYana: () -> Unit, onOch: (String) -> Unit) {
    val k = ui.kuzatuv
    kutish(ui, k != null)
    when (k) {
        null -> {}
        is Manba.Yoq -> item { Yoq(t, k.sabab) }
        is Manba.Bor -> {
            val z = k.qatorlar.single()
            item { Text(t("Ochiq") + ": " + z.son.ochiq + " · " + t("Kechikkan") + ": " + z.son.kechikkan + " · " + t("7 kun ichida") + ": " + z.son.yaqin7 + " · " + t("Tekshiruvda") + ": " + z.son.tekshiruvda, style = MaterialTheme.typography.bodyMedium) }
            if (k.toliqEmas) item { Izoh(t("Ro‘yxat chegarasiga yetdi — to‘liq ro‘yxat saytda")) }
            if (z.qatorlar.isEmpty()) item { Izoh(t("Ochiq remark yo‘q")) }
            items(sahifala(z.qatorlar, ui.sahifa), key = { it.kalit }) { q ->
                WorkCard(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { onOch(q.havola) }.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(q.sarlavha, style = MaterialTheme.typography.bodyMedium)
                        Izoh(t(KUZATUV_MANBA_NOMI[q.manba] ?: q.manba) + (q.joy?.let { " · $it" } ?: ""))
                        val m = when { q.muddat == null -> t("Muddatsiz"); q.kechikkan -> t("Kechikkan") + " · " + sanaKor(q.muddat) + " (" + (-(q.qolganKun ?: 0)) + " " + t("kun") + ")"
                            else -> t("Muddat") + ": " + sanaKor(q.muddat) + " (" + q.qolganKun + " " + t("kun") + ")" }
                        Text(m + if (q.tekshiruvda) " · " + t("Tekshiruvda") else "", style = MaterialTheme.typography.labelMedium,
                            color = if (q.kechikkan) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            if (yanaBormi(z.qatorlar, ui.sahifa)) item { TextButton(onClick = onYana, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(t("Yana")) } }
        }
    }
}

private fun LazyListScope.jurnalBolim(ui: MaydonUi, t: (String) -> String, onHafta: (Int) -> Unit, onYana: () -> Unit) {
    item { HaftaTanlov(ui.haftaDan, t, onHafta) }
    val j = ui.jurnal
    kutish(ui, j != null)
    if (j != null) {
        if (j.yoq.isNotEmpty()) item {
            Karta { Sarlavha(t("Ma’lumot yo‘q")); j.yoq.forEach { (k, s) -> Izoh(t(BOLIM_NOMI[k] ?: k) + " — " + t(s)) } }
        }
        item { Izoh(t("Jami bajarildi") + ": " + jamiKor(j.jami)) }
        val kunlar = j.kunlar.sortedByDescending { it.sana }
        if (kunlar.isEmpty()) item { Izoh(t("Bu haftada yozuv yo‘q")) }
        items(sahifala(kunlar, ui.sahifa, 7), key = { "k" + it.sana }) { k -> KunKarta(k, t) }
        if (yanaBormi(kunlar, ui.sahifa, 7)) item { TextButton(onClick = onYana, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(t("Yana")) } }
    }
}

@Composable
private fun KunKarta(k: KunYozuvi, t: (String) -> String) {
    var ochiq by rememberSaveable(k.sana) { mutableStateOf(false) }
    WorkCard(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { ochiq = !ochiq }.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Sarlavha(sanaKor(k.sana) + " · " + t("Ishlar") + ": " + k.ishlar.size + " · " + t("Odamlar") + ": " + k.odamlar.size + " · " + t("Foto") + ": " + (k.fotoSoni?.toString() ?: "—"))
            if (ochiq) {
                k.ishlar.forEach { i -> Text(listOfNotNull(i.kod, i.nom).joinToString(" ") + " — " + hajmKor(i.hajm) + " " + (i.birlik ?: ""), style = MaterialTheme.typography.bodyMedium) }
                if (k.brigadalar.isNotEmpty()) Izoh(t("Naryad (brigadalar)") + ": " + k.brigadalar.joinToString(", ") { it.usta + (it.brigada?.let { b -> " ($b)" } ?: "") })
                if (k.texnika.isNotEmpty()) Izoh(t("Texnika (reyslar)") + ": " + k.texnika.joinToString(", ") { it.nom + (it.raqam?.let { r -> " $r" } ?: "") })
                k.materiallar.forEach { m -> Izoh(t("Kelgan materiallar") + ": " + m.nomi + " " + hajmKor(m.hajm) + " " + (m.birlik ?: "") + (m.yetkazuvchi?.let { " · $it" } ?: "")) }
                k.aosr.forEach { a -> Izoh("АОСР " + (a.raqam ?: "—") + " · " + (a.nom ?: "—")) }
                k.lab.forEach { a -> Izoh(t("Laboratoriya natijalari") + ": " + a.raqam + " · " + a.tur + " · " + a.natija) }
                k.berilgan.forEach { m -> Izoh(t("Berildi") + ": " + m.sarlavha) }
                k.yopilgan.forEach { m -> Izoh(t("Yopildi") + ": " + m.sarlavha) }
                if (k.odamlar.isNotEmpty()) Izoh(k.odamlar.joinToString(", "))
            }
        }
    }
}

/** Every site key this screen shows (unit test: each has Russian and English in site-i18n). */
val MAYDON_EKRAN_KALITLARI: List<String> = MaydonTab.entries.map { it.kalit } + BOLIM_NOMI.values + KUZATUV_MANBA_NOMI.values + TABEL_NOMI.values + listOf(
    "Qurilish maydoni", "Obyektlar ro‘yxati telefonda yo‘q. Bosh sahifani internetda bir marta yangilang.", "Saqlangan ma’lumot", "oxirgi ko‘rilgan javob ko‘rsatilmoqda",
    "Ma’lumot o‘qilmadi", "Ma’lumot yo‘q", "Bugun rejada", "Bugunga rejalangan ish yo‘q", "kun", "Reja sanalari mehnat bo‘yicha; bajarilish foizi va kechikish saytda.",
    "Material kutilmoqda", "2 kun ichida kerak material yo‘q", "muddati o‘tgan", "Odamlar", "Belgilanmagan", "Imzo kutayotgan aktlar", "Laboratoriya",
    "Kutayotgan akt yo‘q", "Bir manba o‘qilmadi — ro‘yxat to‘liq emas", "Kunlik izoh", "Bugun nima bo‘ldi: ob-havo, to‘xtash, ko‘rsatma…",
    "Faqat shu telefonda saqlanadi: serverda jurnal izohini yozuvchi funksiya hali yo‘q.", "Bu haftaga rejalangan ish yo‘q", "Reja", "Fakt", "Saytda ochish",
    "Ish grafigi", "Jami", "Naryad tafsiloti o‘qilmadi", "Bu kunga fakt yozilmagan", "Bir nechta naryadda", "Naryadsiz ishlar", "Ochiq", "Kechikkan", "7 kun ichida",
    "Tekshiruvda", "Ro‘yxat chegarasiga yetdi — to‘liq ro‘yxat saytda", "Ochiq remark yo‘q", "Muddatsiz", "Muddat", "Yana", "Jami bajarildi", "Bu haftada yozuv yo‘q",
    "Ishlar", "Foto", "Berildi", "Yopildi",
    "Qabul kutayotgan naryadlar", "Qabul kutayotgan naryad yo‘q", "Naryadlarni ochish", "Kutilayotgan material zayavkalari", "Ochiq zayavka yo‘q",
    "Texnika kutishi (bugungi reyslar)", "Reyslarda kutish yozilmagan", "daqiqa", "Serverda obyekt prostoyi reyestri yo‘q: faqat reyslardagi kutish daqiqalari ko‘rsatiladi.",
    // reasons from the shared readers
    "Fakt hujjatlari o‘qilmadi", "Fakt qatorlari o‘qilmadi", "Smeta qator nomlari o‘qilmadi", "Xodimlar ro‘yxati o‘qilmadi (ruxsat yoki tarmoq)", "Tabel o‘qilmadi (ruxsat yoki tarmoq)",
    "Naryadlar o‘qilmadi", "Reyslar o‘qilmadi (ruxsat yoki tarmoq)", "Ombor ro‘yxati o‘qilmadi", "Ombor kirimi o‘qilmadi", "Ombor kirimi bir sahifaga sig‘madi — davrni qisqartiring",
    "АОСР reestri o‘qilmadi", "Laboratoriya protokollari o‘qilmadi", "Remark va predpisaniyalar o‘qilmadi", "Remarklar o‘qilmadi", "Foto hisobi o‘qilmadi",
    "Material zayavkalari o‘qilmadi", "Grafik o‘qilmadi", "Fakt o‘qilmadi", "Tabel o‘qilmadi", "Naryad o‘qilmadi", "Reyslar o‘qilmadi", "Ombor o‘qilmadi",
    "АОСР o‘qilmadi", "Laboratoriya o‘qilmadi", "Murojaatlar o‘qilmadi", "Foto o‘qilmadi",
).distinct()
