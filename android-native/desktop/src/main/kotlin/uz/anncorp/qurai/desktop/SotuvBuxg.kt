@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package uz.anncorp.qurai.desktop

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.qurai.ui.dala.DalaApi
import uz.anncorp.qurai.ui.dala.KassaEkran
import uz.anncorp.qurai.ui.dala.SverkaEkran
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.menyu.QBand
import uz.anncorp.qurai.ui.menyu.QMenyuli
import uz.anncorp.qurai.ui.menyu.QYonSurgich
import uz.anncorp.qurai.ui.menyu.qNusxalovchi
import uz.anncorp.qurai.ui.menyu.qQol
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.Loaded
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.feedAnswerOk
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.formatIsoStamp
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.formatVolume
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.fakt.yaxlit2
import uz.anncorp.smeta.core.fakt.yigindi2
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

/*
 * «Uy sotish» and «Buxgalteriya» on Windows: the reads of the site pages `/admin/sotuv` and `/admin/buxgalteriya` (POST /api/sb, named reads
 * `sotuv_*_v1` and `bux_*_v1`). Sums are the server's; the few totals made here (cash balance, receivables, payables, running balance) repeat the site's
 * own client code: lib/raqam-manba/tort-raqam.ts, lib/buxgalteriya/hisob.ts, admin/buxgalteriya/HisobKitob.tsx. Unknown = a dash, never 0.
 * Sales writes, tax, month close and setup stay on the site; the only write here is the cash order (the same shared screen as on Android).
 */

// ============================ Reading ============================

/** One `POST /api/sb`; the screens take it as a parameter, so the tests answer it themselves. */
internal typealias SbOqi = suspend (JsonObject) -> ApiResult

private fun sbOqi(sv: Services): SbOqi = { body -> sv.api.bff("/api/sb", "POST", body) }

/** `/api/sb` answers a refusal with HTTP 200 `{ok:false}`: here it becomes an error, so it is never cached or shown as an empty list. */
internal fun sbJavob(r: ApiResult): ApiResult {
    if (!r.ok || feedAnswerOk(r.body)) return r
    val tashqi = r.body.obj()
    val kod = tashqi?.get("natija").obj()?.get("code").str() ?: tashqi?.get("code").str()
    return r.copy(status = if (kod == "PERMISSION_DENIED") 403 else 422, code = kod ?: tashqi?.get("error").str())
}

/** [kalit] = the key of the encrypted offline copy; null = never stored (passport data, search results). */
private suspend fun <T : Any> ol(c: Ctx, oqi: SbOqi, kalit: String?, body: JsonObject, ajrat: (JsonObject) -> T?): Loaded<T> {
    val parse: (JsonElement?) -> T? = { b -> b.obj()?.get("natija").obj()?.let(ajrat) }
    if (kalit != null) return c.sv.read("$kalit:${c.place.companyId}", { sbJavob(oqi(body)) }, parse)
    val r = sbJavob(oqi(body))
    if (r.status == 403) return Loaded.Forbidden
    if (r.networkError) return Loaded.NoData
    if (!r.ok) return Loaded.Failed(r.code ?: "HTTP ${r.status}")
    val v = parse(r.body) ?: return Loaded.Failed("BAD_SHAPE")
    return Loaded.Fresh(v)
}

private fun JsonObject.s(k: String): String? = get(k).str()?.takeIf { it.isNotBlank() }
private fun JsonObject.n(k: String): Double? = get(k).num()
private fun JsonObject.l(k: String): Long? = n(k)?.toLong()
private fun JsonObject.b(k: String): Boolean? = (get(k) as? JsonPrimitive)?.booleanOrNull
private fun JsonObject.royxat(k: String): List<JsonObject>? = get(k).arr()?.mapNotNull { it.obj() }

internal data class Davr(val dan: String, val gacha: String)

internal fun sotuvBody(soro: String, cid: Long, qoshimcha: Pair<String, Long>? = null): JsonObject = buildJsonObject {
    put("soro", soro); put("kompaniya_id", cid); if (qoshimcha != null) put(qoshimcha.first, qoshimcha.second)
}

internal fun bitimlarBody(cid: Long, qidiruv: String, yopilganlar: Boolean): JsonObject = buildJsonObject {
    put("soro", "sotuv_bitimlar_v1"); put("kompaniya_id", cid)
    put("filtr", buildJsonObject { if (qidiruv.isNotBlank()) put("qidiruv", qidiruv.trim()); if (yopilganlar) put("yopilganlar", true) })
}

internal fun mijozlarBody(cid: Long, qidiruv: String): JsonObject = buildJsonObject {
    put("soro", "sotuv_mijozlar_v1"); put("kompaniya_id", cid); if (qidiruv.isNotBlank()) put("qidiruv", qidiruv.trim())
}

internal fun buxBody(soro: String, cid: Long, davr: Davr? = null, hisob: String? = null, kontragentId: Long? = null, limit: Int? = null): JsonObject = buildJsonObject {
    put("soro", soro); put("kompaniya_id", cid)
    if (davr != null) { put("dan", davr.dan); put("gacha", davr.gacha) }
    if (hisob != null) put("hisob", hisob)
    if (kontragentId != null) put("kontragent_id", kontragentId)
    if (limit != null) put("limit", limit)
}

// ============================ Shared pieces ============================

/** Server code -> its Uzbek name (then translated); an unknown code is shown as it came. */
private fun nomi(m: Map<String, String>, kod: String?): String = if (kod == null) Tx.dash else st(m[kod] ?: kod)

/** A sale price is not an estimate sum: the number with its own currency (the site's `Pul`). */
private fun narx(v: Double?, valyuta: String?): String =
    if (v == null) Tx.dash else formatMoney(v, if (v % 1.0 == 0.0) 0 else 2) + (valyuta?.let { " $it" } ?: "")

/** An empty cell for a zero turnover, as the site's trial balance shows it; unknown stays a dash. */
private fun nolsiz(v: Double?): String = if (v == 0.0) "" else money(v)

/** A server timestamp in this computer's time zone. */
private fun vaqt(s: String?): String {
    if (s == null) return Tx.dash
    return runCatching { OffsetDateTime.parse(s).atZoneSameInstant(ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm")) }.getOrElse { formatIsoStamp(s) }
}

private fun otganmi(s: String?): Boolean = s != null && runCatching { OffsetDateTime.parse(s).isBefore(OffsetDateTime.now()) }.getOrDefault(false)

internal fun <R> csvMatn(rows: List<R>, cols: List<QCol<R>>): String =
    GridLogic.toCsv(rows, cols.mapIndexed { i, q -> GridCol<R>("c$i", q.title, value = q.text) }, GridState())

/** A grid with its row count (or [izoh]) and the CSV / print buttons over it. [modifier] must bound the height. */
@Composable
private fun <R> Jadval(
    fayl: String, rows: List<R>, cols: List<QCol<R>>, kalit: (R) -> Any, modifier: Modifier = Modifier, bosh: String = st("Ma’lumot yo‘q"), izoh: String? = null,
    onClick: ((R) -> Unit)? = null, tanlangan: ((R) -> Boolean)? = null, bandlar: (R) -> List<QBand> = { emptyList() },
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QHint(izoh ?: st("{n} ta", "n" to rows.size), Modifier.weight(1f))
            QButton(st("CSV yuklash"), { saveAndOpen("$fayl.csv", csvMatn(rows, cols).toByteArray(Charsets.UTF_8)) }, kind = QButtonKind.Ghost, enabled = rows.isNotEmpty())
            QButton(st("Chop etish"), { saveAndPrint("$fayl.csv", csvMatn(rows, cols).toByteArray(Charsets.UTF_8)) }, kind = QButtonKind.Ghost, enabled = rows.isNotEmpty())
        }
        GridTable(
            rows, cols, modifier = Modifier.fillMaxWidth().weight(1f), key = kalit, onClick = onClick, selected = tanlangan, empty = bosh,
            qoshimcha = { r -> r.singleOrNull()?.let(bandlar).orEmpty() },
        )
    }
}

/** Height of a grid inside a scrolling pane: header, buttons and up to [kop] rows. */
private fun jadvalBoy(soni: Int, kop: Int = 8) = 80.dp + 32.dp * soni.coerceIn(1, kop)

@Composable
private fun SaytTugma(c: Ctx, yol: String) {
    val scope = rememberCoroutineScope()
    QButton(st("Saytda ochish"), { scope.launch { openWebSigned(c.sv, yol, yol) } }, kind = QButtonKind.Ghost)
}

@Composable
private fun Kvlar(vararg kv: Pair<String, String>) = FlowRow(horizontalArrangement = Arrangement.spacedBy(24.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
    kv.forEach { (k, v) -> QKv(k, v) }
}

/** What is typed goes to the server only after a short pause. */
@Composable
private fun kechikkan(matn: String): String {
    var s by remember { mutableStateOf(matn.trim()) }
    LaunchedEffect(matn) { if (matn.isNotBlank()) delay(400); s = matn.trim() }
    return s
}

// ============================ Uy sotish: data ============================

internal data class UyBirlik(
    val id: Long, val podyezd: Int?, val qavat: Int?, val raqam: String, val tur: String?, val xona: Int?, val maydon: Double?, val narxM2: Double?, val narxJami: Double?,
    val valyuta: String?, val holat: String, val bronTugaydi: String?, val bitimId: Long?, val mijoz: String?,
)
internal class UyShaxmatka(val birliklar: List<UyBirlik>, val hisob: JsonObject)
internal data class UyBitim(
    val id: Long, val bosqich: String?, val mijoz: String, val telefon: String, val manba: String?, val birlik: String?, val xona: Int?, val maydon: Double?, val summa: Double?,
    val valyuta: String?, val tolovTuri: String?, val keyingiAloqa: String?, val yangilandi: String?,
)
internal data class UyMijoz(val id: Long, val fio: String, val telefon: String, val manba: String?, val bitimSoni: Int?, val rozilik: Boolean?, val yaratildi: String?)
internal data class UyBino(val id: Long, val nom: String)
internal data class UyKechikkan(val bitimId: Long, val mijoz: String, val telefon: String, val qarz: Double?, val kun: Int?)
internal class UyPanel(
    val zaxira: JsonObject, val sotuv: JsonObject, val qarz: JsonObject, val tushum: Double?, val kechikkanlar: List<UyKechikkan>, val prognoz: List<Pair<String, Double?>>, val binolar: List<UyBino>,
)
internal data class UyGrafik(val id: Long, val n: Int?, val sana: String?, val summa: Double?, val tolangan: Double?, val qoldiq: Double?, val kechikkanKun: Int?)
internal data class UyTolov(val id: Long, val sana: String?, val tur: String?, val usul: String?, val hujjat: String?, val summa: Double?, val bekor: Boolean)
internal class UyKarta(val bitim: JsonObject, val mijoz: JsonObject, val birlik: JsonObject?, val jami: JsonObject, val grafik: List<UyGrafik>, val tolovlar: List<UyTolov>)

internal fun uyShaxmatka(o: JsonObject): UyShaxmatka? {
    return UyShaxmatka(
        (o.royxat("birliklar") ?: return null).mapNotNull { r ->
            UyBirlik(
                r.l("id") ?: return@mapNotNull null, r.n("podyezd")?.toInt(), r.n("qavat")?.toInt(), r.s("raqam") ?: "#${r.l("id")}", r.s("tur"), r.n("xona_soni")?.toInt(), r.n("maydon"),
                r.n("narx_m2"), r.n("narx_jami"), r.s("valyuta"), r.s("holat").orEmpty(), r.s("bron_tugaydi"), r.l("bitim_id"), r.s("mijoz"),
            )
        },
        o["hisob"].obj() ?: JsonObject(emptyMap()),
    )
}

internal fun uyBitimlar(o: JsonObject): List<UyBitim>? = o.royxat("bitimlar")?.mapNotNull { r ->
    val u = r["birlik"].obj()
    UyBitim(
        r.l("id") ?: return@mapNotNull null, r.s("bosqich"), r.s("mijoz").orEmpty(), r.s("telefon").orEmpty(), r.s("manba"), u?.s("raqam"), u?.n("xona_soni")?.toInt(), u?.n("maydon"),
        r.n("summa"), r.s("valyuta"), r.s("tolov_turi"), r.s("keyingi_aloqa"), r.s("yangilandi"),
    )
}

internal fun uyMijozlar(o: JsonObject): List<UyMijoz>? = o.royxat("mijozlar")?.mapNotNull { r ->
    UyMijoz(r.l("id") ?: return@mapNotNull null, r.s("fio").orEmpty(), r.s("telefon").orEmpty(), r.s("manba"), r.n("bitim_soni")?.toInt(), r.b("rozilik"), r.s("yaratildi"))
}

internal fun uyPanel(o: JsonObject): UyPanel? {
    return UyPanel(
        o["zaxira"].obj() ?: return null, o["sotuv"].obj() ?: return null, o["qarz"].obj() ?: return null, o.n("tushum"),
        (o.royxat("kechikkanlar") ?: return null).mapNotNull { r -> UyKechikkan(r.l("bitim_id") ?: return@mapNotNull null, r.s("mijoz").orEmpty(), r.s("telefon").orEmpty(), r.n("qarz"), r.n("kun")?.toInt()) },
        o.royxat("prognoz").orEmpty().mapNotNull { r -> (r.s("oy") ?: return@mapNotNull null) to r.n("summa") },
        o.royxat("binolar").orEmpty().mapNotNull { r -> UyBino(r.l("obyekt_id") ?: return@mapNotNull null, r.s("nom").orEmpty()) },
    )
}

internal fun uyKarta(o: JsonObject): UyKarta? {
    return UyKarta(
        o["bitim"].obj() ?: return null, o["mijoz"].obj() ?: return null, o["birlik"].obj(), o["jami"].obj() ?: return null,
        (o.royxat("grafik") ?: return null).mapNotNull { r ->
            UyGrafik(r.l("id") ?: return@mapNotNull null, r.n("n")?.toInt(), r.s("sana"), r.n("summa"), r.n("tolangan"), r.n("qoldiq"), r.n("kechikkan_kun")?.toInt())
        },
        (o.royxat("tolovlar") ?: return null).mapNotNull { r ->
            UyTolov(r.l("id") ?: return@mapNotNull null, r.s("sana"), r.s("tur"), r.s("usul"), r.s("hujjat") ?: r.s("hujjat_raqam"), r.n("summa"), r.s("holat") == "bekor")
        },
    )
}

/** The schedule with the overdue rows first (longest delay on top), the rest in the server's order. */
internal fun grafikTartib(g: List<UyGrafik>): List<UyGrafik> = g.filter { it.kechikkanKun != null }.sortedByDescending { it.kechikkanKun ?: 0 } + g.filter { it.kechikkanKun == null }

/** The site's chessboard filter (`filtrMos`): a unit without a price does not match a price range (unknown is not 0); 4 rooms means «4 and more». */
internal data class UyFiltr(
    val xonalar: Set<Int> = emptySet(), val holatlar: Set<String> = emptySet(), val maydonDan: Double? = null, val maydonGacha: Double? = null, val narxDan: Double? = null, val narxGacha: Double? = null,
) {
    val bor: Boolean get() = this != UyFiltr()
    fun mos(b: UyBirlik): Boolean =
        (holatlar.isEmpty() || b.holat in holatlar) && (xonalar.isEmpty() || b.xona?.let { x -> xonalar.any { if (it >= 4) x >= 4 else x == it } } == true) &&
            oraliq(b.maydon, maydonDan, maydonGacha) && oraliq(b.narxJami, narxDan, narxGacha)

    private fun oraliq(v: Double?, dan: Double?, gacha: Double?): Boolean = (dan == null || (v != null && v >= dan)) && (gacha == null || (v != null && v <= gacha))
}

private val BOLAK = Regex("\\d+|\\D+")

/** Unit numbers in natural order: «2» before «10», «1-02-3» before «1-10-1». */
internal class RaqamKalit(private val s: String) : Comparable<RaqamKalit> {
    private val bolaklar: List<String> = BOLAK.findAll(s).map { it.value }.toList()
    override fun compareTo(other: RaqamKalit): Int {
        for (i in 0 until minOf(bolaklar.size, other.bolaklar.size)) {
            val a = bolaklar[i]; val b = other.bolaklar[i]
            val m = a.toBigIntegerOrNull(); val n = b.toBigIntegerOrNull()
            val r = if (m != null && n != null) m.compareTo(n) else a.compareTo(b, ignoreCase = true)
            if (r != 0) return r
        }
        return bolaklar.size - other.bolaklar.size
    }
}

internal class UyPodyezd(val raqam: Int, val ustunlar: Int, val qavatlar: Map<Int, List<UyBirlik>>)

/** Floors (top first, one axis for the whole building) and the entrances side by side (`shaxmatkaTuz` of the site). */
internal fun shaxmatkaTuz(birliklar: List<UyBirlik>): Pair<List<Int>, List<UyPodyezd>> {
    val qavatlar = birliklar.map { it.qavat ?: 0 }.distinct().sortedDescending()
    val guruh = birliklar.groupBy { it.podyezd ?: 1 }
    val podyezdlar = guruh.keys.sorted().map { p ->
        val q = guruh.getValue(p).groupBy { it.qavat ?: 0 }.mapValues { e -> e.value.sortedBy { RaqamKalit(it.raqam) } }
        UyPodyezd(p, q.values.maxOf { it.size }, q)
    }
    return qavatlar to podyezdlar
}

/** 1 250 000 000 -> «1.25 mlrd» (a chessboard cell only; the exact price is in the card). */
internal fun ixcham(v: Double?): String {
    if (v == null) return Tx.dash
    fun kes(x: Double, k: Int) = BigDecimal.valueOf(x).setScale(k, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
    val a = kotlin.math.abs(v)
    return when {
        a >= 1e9 -> kes(v / 1e9, 2) + " " + st("mlrd")
        a >= 1e6 -> kes(v / 1e6, if (a >= 1e8) 0 else 1) + " " + st("mln")
        a >= 1e3 -> kes(v / 1e3, 0) + " " + st("ming")
        else -> kes(v, 0)
    }
}

private val HOLAT_NOM = linkedMapOf("bosh" to "Bo‘sh", "bron" to "Bron", "sotilgan" to "Sotilgan", "zaxira" to "Zaxira", "sotuvda_emas" to "Sotuvda emas")
private val BOSQICH_NOM = linkedMapOf(
    "lid" to "Lid", "aloqa" to "Aloqa", "korsatildi" to "Ko‘rsatildi", "bron" to "Bron", "shartnoma" to "Shartnoma", "tolov" to "To‘lov", "topshirildi" to "Topshirildi", "bekor" to "Bekor qilingan",
)
private val MANBA_NOM = mapOf(
    "telegram" to "Telegram", "instagram" to "Instagram", "olx" to "OLX", "uybor" to "Uybor", "sayt" to "Sayt", "tavsiya" to "Tavsiya", "qongiroq" to "Qo‘ng‘iroq", "ofis" to "Ofis", "agent" to "Agent", "boshqa" to "Boshqa",
)
private val TOLOV_TURI = mapOf("toliq" to "To‘liq", "muddatli" to "Muddatli", "ipoteka" to "Ipoteka", "eskrou" to "Eskrou")
private val TOLOV_TUR = mapOf("tolov" to "To‘lov", "bron" to "Bron to‘lovi", "qaytarim" to "Qaytarim")
private val USUL_NOM = mapOf("naqd" to "Naqd", "karta" to "Karta", "bank" to "Bank", "eskrou" to "Eskrou", "payme" to "Payme", "click" to "Click", "uzum" to "Uzum", "boshqa" to "Boshqa")

private fun holatTon(h: String): QTone = when (h) { "bosh" -> QTone.Ok; "bron" -> QTone.Warn; "sotilgan" -> QTone.Info; else -> QTone.Neutral }

// ============================ Uy sotish: screens ============================

internal enum class SotuvTab(val nom: String, val sayt: String) {
    Shaxmatka("Shaxmatka", "shaxmatka"), Royxat("Birliklar ro‘yxati", "shaxmatka"), Bitim("Bitimlar", "bitimlar"), Mijoz("Mijozlar", "mijozlar"), Tolov("To‘lov grafigi", "panel")
}

@Composable
internal fun SotuvScreen(ctx: Ctx) = SotuvEkran(ctx, remember(ctx.sv) { sbOqi(ctx.sv) })

@Composable
internal fun SotuvEkran(c: Ctx, oqi: SbOqi, boshTab: SotuvTab = SotuvTab.Shaxmatka, boshBitim: Long? = null) {
    val cid = c.place.companyId
    var tab by remember { mutableStateOf(boshTab) }
    var bino by remember(cid) { mutableStateOf<Long?>(null) }
    var birlik by remember(cid) { mutableStateOf<UyBirlik?>(null) }
    var bitim by remember(cid) { mutableStateOf(boshBitim) }
    var qidiruv by remember(cid) { mutableStateOf("") }
    val panel = load(cid, c.tick) { ol(c, oqi, "sotuv-panel", sotuvBody("sotuv_panel_v1", cid), ::uyPanel) }
    Page(st("Uy sotish"), st("Shaxmatka, bitimlar, bron, to‘lov grafigi va sotuv paneli")) {
        val p = panel.valueOrNull()
        val joriyBino = bino ?: p?.binolar?.firstOrNull()?.id
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QTabs(SotuvTab.entries, tab, { st(it.nom) }, { tab = it }, Modifier.weight(1f))
            SaytTugma(c, "/admin/sotuv?tab=${tab.sayt}" + (joriyBino?.let { "&bino=$it" } ?: "") + (bitim?.let { "&bitim=$it" } ?: ""))
        }
        if (panel == null) { QLoading(); return@Page }
        panel.Banner()
        if (panel is Loaded.Forbidden) return@Page
        val binolar = remember(p, c.objects) { (p?.binolar.orEmpty() + c.objects.map { UyBino(it.id, it.nom) }).distinctBy { it.id } }
        val ochiq = bitim
        val b = birlik
        val uyTab = tab == SotuvTab.Shaxmatka || tab == SotuvTab.Royxat
        SplitView(
            master = {
                Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    when (tab) {
                        SotuvTab.Shaxmatka, SotuvTab.Royxat ->
                            BirlikPane(c, oqi, binolar, joriyBino, { bino = it; birlik = null }, tab == SotuvTab.Royxat, b?.id, { birlik = it; bitim = null }, { bitim = it })
                        SotuvTab.Bitim -> BitimPane(c, oqi, qidiruv, { qidiruv = it }, ochiq) { bitim = it }
                        SotuvTab.Mijoz -> MijozPane(c, oqi) { tel -> qidiruv = tel; tab = SotuvTab.Bitim }
                        SotuvTab.Tolov -> if (p != null) TolovPane(p, ochiq) { bitim = it }
                    }
                }
            },
            detail = {
                when {
                    ochiq != null -> BitimKarta(c, oqi, ochiq) { bitim = null }
                    uyTab && b != null -> BirlikKarta(b, { birlik = null }) { bitim = it }
                }
            },
            showDetail = ochiq != null || (uyTab && b != null), detailWidth = 480,
        )
    }
}

@Composable
private fun TanlovChip(matn: String, tanlangan: Boolean, fon: Color = Q.colors.surface2, onClick: () -> Unit) = Text(
    matn,
    Modifier.background(fon, Q.shape.small).border(BorderStroke(if (tanlangan) 2.dp else 1.dp, if (tanlangan) Q.colors.accent else Q.colors.border), Q.shape.small)
        .qQol().clickable(onClick = onClick).padding(horizontal = 10.dp, vertical = 5.dp),
    style = Q.type.labelMedium, color = Q.colors.text, maxLines = 1,
)

/** Fill of a chessboard cell: free = ok, booked = warn, sold = info, the rest neutral (the site's colours, from the theme). */
@Composable
private fun holatFon(h: String): Color = when (h) { "bosh" -> Q.colors.okSoft; "bron" -> Q.colors.warnSoft; "sotilgan" -> Q.colors.infoSoft; "zaxira" -> Q.colors.surface3; else -> Q.colors.surface }

@Composable
private fun holatChiziq(h: String): Color = when (h) { "bosh" -> Q.colors.ok; "bron" -> Q.colors.warn; "sotilgan" -> Q.colors.info; else -> Q.colors.border }

private fun <E> Set<E>.almash(e: E): Set<E> = if (e in this) this - e else this + e
private fun sonOl(s: String): Double? = s.filterNot { it.isWhitespace() }.replace(',', '.').toDoubleOrNull()

@Composable
private fun ColumnScope.BirlikPane(
    c: Ctx, oqi: SbOqi, binolar: List<UyBino>, bino: Long?, onBino: (Long) -> Unit, royxat: Boolean, tanlangan: Long?, onTanla: (UyBirlik) -> Unit, onBitim: (Long) -> Unit,
) {
    val cid = c.place.companyId
    var xonalar by remember { mutableStateOf(emptySet<Int>()) }
    var holatlar by remember { mutableStateOf(emptySet<String>()) }
    var mDan by remember { mutableStateOf("") }
    var mGacha by remember { mutableStateOf("") }
    var nDan by remember { mutableStateOf("") }
    var nGacha by remember { mutableStateOf("") }
    val sh = load(bino, c.tick) { if (bino == null) Loaded.NoData else ol(c, oqi, "sotuv-shaxmatka:$bino", sotuvBody("sotuv_shaxmatka_v1", cid, "obyekt_id" to bino), ::uyShaxmatka) }
    val d = sh.valueOrNull()
    val filtr = UyFiltr(xonalar, holatlar, sonOl(mDan), sonOl(mGacha), sonOl(nDan), sonOl(nGacha))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        QSelect(binolar.firstOrNull { it.id == bino }, binolar, { it.nom }, { onBino(it.id) }, placeholder = st("Bino"), minWidth = 220)
        HOLAT_NOM.forEach { (kod, nom) ->
            TanlovChip(st(nom) + (d?.let { ": " + (it.hisob.n(kod)?.toInt() ?: Tx.dash) } ?: ""), kod in holatlar, holatFon(kod)) { holatlar = holatlar.almash(kod) }
        }
        listOf(1, 2, 3, 4).forEach { x -> TanlovChip(st("Xonalar") + ": " + if (x == 4) "4+" else "$x", x in xonalar) { xonalar = xonalar.almash(x) } }
        if (filtr.bor) QButton(st("Filtrni tozalash"), { xonalar = emptySet(); holatlar = emptySet(); mDan = ""; mGacha = ""; nDan = ""; nGacha = "" }, kind = QButtonKind.Ghost)
    }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        QInput(mDan, { mDan = it }, Modifier.width(130.dp), label = st("Maydon, m²"), placeholder = st("dan"))
        QInput(mGacha, { mGacha = it }, Modifier.width(130.dp), label = " ", placeholder = st("gacha"))
        QInput(nDan, { nDan = it }, Modifier.width(170.dp), label = st("Narx (jami)"), placeholder = st("dan"))
        QInput(nGacha, { nGacha = it }, Modifier.width(170.dp), label = " ", placeholder = st("gacha"))
    }
    if (bino == null) { QNote(st("Shaxmatkani ko‘rish uchun binoni tanlang.")); return }
    if (sh == null) { QLoading(); return }
    sh.Banner()
    if (d == null) return
    if (d.birliklar.isEmpty()) { QEmpty(st("Bu binoda hali birliklar yo‘q.")); return }
    QHint(
        st("Jami") + ": " + (d.hisob.n("jami")?.toInt() ?: Tx.dash) + " · " + st("Bo‘sh maydon") + ": " + formatVolume(d.hisob.n("maydon_bosh")) + " m² · " + st("Bo‘sh qiymati") + ": " + narx(d.hisob.n("qiymat_bosh"), null) +
            (d.hisob.n("narxsiz_soni")?.toInt()?.takeIf { it > 0 }?.let { " · " + st("Narxsiz: {n}", "n" to it) } ?: ""),
    )
    if (!royxat) { ShaxmatkaGrid(d.birliklar, filtr, tanlangan, onTanla, onBitim, Modifier.fillMaxWidth().weight(1f)); return }
    val rows = remember(d, filtr) { d.birliklar.filter(filtr::mos) }
    Jadval(
        "uy-sotish-birliklar", rows, listOf(
            QCol(st("Raqam"), 100.dp, sort = { RaqamKalit(it.raqam) }) { it.raqam },
            QCol(st("Holat"), 110.dp, sort = { it.holat }) { nomi(HOLAT_NOM, it.holat) },
            QCol(st("Podyezd"), 80.dp, true, { it.podyezd }) { it.podyezd?.toString() ?: Tx.dash },
            QCol(st("Qavat"), 70.dp, true, { it.qavat }) { it.qavat?.toString() ?: Tx.dash },
            QCol(st("Xonalar"), 80.dp, true, { it.xona }) { it.xona?.toString() ?: Tx.dash },
            QCol(st("Maydon, m²"), 100.dp, true, { it.maydon }) { formatVolume(it.maydon) },
            QCol(st("m² narxi"), 130.dp, true, { it.narxM2 }) { narx(it.narxM2, it.valyuta) },
            QCol(st("Narx (jami)"), 170.dp, true, { it.narxJami }) { narx(it.narxJami, it.valyuta) },
            QCol(st("Mijoz"), 200.dp, sort = { it.mijoz?.lowercase() }) { it.mijoz ?: Tx.dash },
        ), { it.id }, Modifier.fillMaxWidth().weight(1f), onClick = onTanla, tanlangan = { it.id == tanlangan },
        bandlar = { b -> listOfNotNull(b.bitimId?.let { id -> QBand(st("Bitimni ochish")) { onBitim(id) } }) },
    )
}

private val KATAK_EN = 92.dp
private val KATAK_BOY = 54.dp

/** Floors x flats; the entrances stand side by side. Cells that do not match the filter are faded, so the building keeps its shape. */
@Composable
private fun ShaxmatkaGrid(birliklar: List<UyBirlik>, filtr: UyFiltr, tanlangan: Long?, onTanla: (UyBirlik) -> Unit, onBitim: (Long) -> Unit, modifier: Modifier) {
    val (qavatlar, podyezdlar) = remember(birliklar) { shaxmatkaTuz(birliklar) }
    val hs = rememberScrollState()
    Column(modifier) {
        Column(Modifier.weight(1f).horizontalScroll(hs), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Spacer(Modifier.width(28.dp))
                podyezdlar.forEach { p ->
                    Text(st("Podyezd {n}", "n" to p.raqam), Modifier.width(KATAK_EN * p.ustunlar + 4.dp * (p.ustunlar - 1)), style = Q.type.labelSmall, color = Q.colors.textMute, textAlign = TextAlign.Center, maxLines = 1)
                }
            }
            LazyColumn(Modifier.weight(1f, fill = false), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                items(qavatlar, key = { it }) { q ->
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("$q", Modifier.width(28.dp), style = Q.type.labelMedium, color = Q.colors.textMute, textAlign = TextAlign.End)
                        podyezdlar.forEach { p ->
                            val qator = p.qavatlar[q].orEmpty()
                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                repeat(p.ustunlar) { i ->
                                    val b = qator.getOrNull(i)
                                    if (b == null) Spacer(Modifier.size(KATAK_EN, KATAK_BOY)) else Katak(b, filtr.mos(b), b.id == tanlangan, onTanla, onBitim)
                                }
                            }
                        }
                    }
                }
            }
        }
        QYonSurgich(hs, Modifier.fillMaxWidth())
    }
}

@Composable
private fun Katak(b: UyBirlik, mos: Boolean, tanlangan: Boolean, onTanla: (UyBirlik) -> Unit, onBitim: (Long) -> Unit) {
    val nusxa = qNusxalovchi()
    QMenyuli({
        listOfNotNull(
            QBand(st("Ochish")) { onTanla(b) }, b.bitimId?.let { id -> QBand(st("Bitimni ochish")) { onBitim(id) } },
            QBand(st("Nusxalash")) { nusxa(listOfNotNull(b.raqam, nomi(HOLAT_NOM, b.holat), b.maydon?.let { formatVolume(it) + " m²" }, b.narxJami?.let { narx(it, b.valyuta) }).joinToString(" · ")) },
        )
    }) {
        Column(
            Modifier.size(KATAK_EN, KATAK_BOY).alpha(if (mos) 1f else 0.3f).background(holatFon(b.holat), Q.shape.small)
                .border(BorderStroke(if (tanlangan) 2.dp else 1.dp, if (tanlangan) Q.colors.accent else holatChiziq(b.holat)), Q.shape.small)
                .qQol().clickable { onTanla(b) }.padding(horizontal = 6.dp, vertical = 3.dp),
        ) {
            Text(b.raqam, style = Q.type.labelMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(listOfNotNull(b.xona?.let { "${it}x" }, b.maydon?.let { formatVolume(it) + " m²" }).joinToString(" · "), style = Q.type.labelSmall, color = Q.colors.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(ixcham(b.narxJami), style = Q.type.labelSmall, color = Q.colors.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun KartaBosh(sarlavha: String, holat: String, ton: QTone, onYop: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(sarlavha, Modifier.weight(1f), style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
        QChip(holat, tone = ton)
        QButton(st("Yopish"), onYop, kind = QButtonKind.Ghost)
    }
}

@Composable
private fun Karta(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 4.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content)

@Composable
private fun BirlikKarta(b: UyBirlik, onYop: () -> Unit, onBitim: (Long) -> Unit) = Karta {
    KartaBosh(st("Birlik {raqam}", "raqam" to b.raqam), nomi(HOLAT_NOM, b.holat), holatTon(b.holat), onYop)
    Kvlar(
        st("Podyezd") to (b.podyezd?.toString() ?: Tx.dash), st("Qavat") to (b.qavat?.toString() ?: Tx.dash), st("Xonalar") to (b.xona?.toString() ?: Tx.dash), st("Maydon, m²") to formatVolume(b.maydon),
        st("m² narxi") to narx(b.narxM2, b.valyuta), st("Narx (jami)") to narx(b.narxJami, b.valyuta),
    )
    b.mijoz?.let { QKv(st("Mijoz"), it) }
    b.bronTugaydi?.let { QKv(st("Bron muddati"), vaqt(it)) }
    b.bitimId?.let { id -> QButton(st("Bitimni ochish"), { onBitim(id) }, kind = QButtonKind.Primary) }
    QHint(st("Bron, narx, bitim va to‘lov yozuvlari saytda: «Saytda ochish»."))
}

@Composable
private fun ColumnScope.BitimPane(c: Ctx, oqi: SbOqi, qidiruv: String, onQidiruv: (String) -> Unit, tanlangan: Long?, onTanla: (Long) -> Unit) {
    val cid = c.place.companyId
    var yopilgan by remember { mutableStateOf(false) }
    var bosqich by remember { mutableStateOf<String?>(null) }
    val soz = kechikkan(qidiruv)
    val r = load(cid to yopilgan, c.tick to soz) {
        ol(c, oqi, if (soz.isEmpty()) "sotuv-bitimlar:$yopilgan" else null, bitimlarBody(cid, soz, yopilgan), ::uyBitimlar)
    }
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        QSearchField(qidiruv, onQidiruv, Modifier.width(300.dp), st("Ism yoki telefon"))
        Checkbox(yopilgan, { yopilgan = it })
        Text(st("Bekor qilinganlarni ko‘rsatish"), style = Q.type.bodyMedium, color = Q.colors.text)
    }
    if (r == null) { QLoading(); return }
    r.Banner()
    val hammasi = r.valueOrNull() ?: return
    val bosqichlar: List<String?> = listOf<String?>(null) + BOSQICH_NOM.keys
    QFilterBar(bosqichlar, bosqich, { b -> if (b == null) st("Hammasi") + ": ${hammasi.size}" else nomi(BOSQICH_NOM, b) + ": ${hammasi.count { it.bosqich == b }}" }, { bosqich = it })
    val rows = hammasi.filter { bosqich == null || it.bosqich == bosqich }
    Jadval(
        "uy-sotish-bitimlar", rows, listOf(
            QCol("№", 60.dp, true, { it.id }) { it.id.toString() },
            QCol(st("Mijoz"), 200.dp, sort = { it.mijoz.lowercase() }) { it.mijoz.ifEmpty { Tx.dash } },
            QCol(st("Telefon"), 140.dp) { it.telefon.ifEmpty { Tx.dash } },
            QCol(st("Bosqich"), 120.dp, sort = { b -> BOSQICH_NOM.keys.indexOf(b.bosqich) }) { nomi(BOSQICH_NOM, it.bosqich) },
            QCol(st("Birlik raqami"), 110.dp, sort = { b -> b.birlik?.let { RaqamKalit(it) } }) { it.birlik ?: Tx.dash },
            QCol(st("Maydon, m²"), 95.dp, true, { it.maydon }) { formatVolume(it.maydon) },
            QCol(st("Summa"), 170.dp, true, { it.summa }) { narx(it.summa, it.valyuta) },
            QCol(st("To‘lov turi"), 110.dp, sort = { it.tolovTuri }) { nomi(TOLOV_TURI, it.tolovTuri) },
            QCol(st("Keyingi aloqa"), 150.dp, sort = { it.keyingiAloqa }) { vaqt(it.keyingiAloqa) + if (otganmi(it.keyingiAloqa)) " !" else "" },
            QCol(st("Manba"), 110.dp, sort = { it.manba }) { nomi(MANBA_NOM, it.manba) },
            QCol(st("Yangilangan"), 140.dp, sort = { it.yangilandi }) { vaqt(it.yangilandi) },
        ), { it.id }, Modifier.fillMaxWidth().weight(1f), bosh = st("Bitim topilmadi."), onClick = { onTanla(it.id) }, tanlangan = { it.id == tanlangan },
    )
}

@Composable
private fun ColumnScope.MijozPane(c: Ctx, oqi: SbOqi, onBitimlar: (String) -> Unit) {
    val cid = c.place.companyId
    var qidiruv by remember { mutableStateOf("") }
    val soz = kechikkan(qidiruv)
    val r = load(cid, c.tick to soz) { ol(c, oqi, if (soz.isEmpty()) "sotuv-mijozlar" else null, mijozlarBody(cid, soz), ::uyMijozlar) }
    QSearchField(qidiruv, { qidiruv = it }, Modifier.width(300.dp), st("Ism yoki telefon"))
    if (r == null) { QLoading(); return }
    r.Banner()
    val rows = r.valueOrNull() ?: return
    Jadval(
        "uy-sotish-mijozlar", rows, listOf(
            QCol(st("F.I.O."), 260.dp, sort = { it.fio.lowercase() }) { it.fio },
            QCol(st("Telefon"), 150.dp) { it.telefon.ifEmpty { Tx.dash } },
            QCol(st("Manba"), 120.dp, sort = { it.manba }) { nomi(MANBA_NOM, it.manba) },
            QCol(st("Bitimlar"), 90.dp, true, { it.bitimSoni }) { it.bitimSoni?.toString() ?: Tx.dash },
            QCol(st("Rozilik"), 90.dp, sort = { it.rozilik }) { m -> m.rozilik?.let { st(if (it) "Bor" else "Yo‘q") } ?: Tx.dash },
            QCol(st("Qo‘shilgan"), 110.dp, sort = { it.yaratildi }) { formatDate(it.yaratildi) },
        ), { it.id }, Modifier.fillMaxWidth().weight(1f), bosh = st("Mijoz topilmadi."), bandlar = { m -> if (m.telefon.isEmpty()) emptyList() else listOf(QBand(st("Bitimlarini ochish")) { onBitimlar(m.telefon) }) },
    )
}

/** Overdue payers first (the server's call list), the debt by age and the 12-month forecast; a row opens the deal with its schedule. */
@Composable
private fun ColumnScope.TolovPane(p: UyPanel, tanlangan: Long?, onTanla: (Long) -> Unit) {
    fun soni(o: JsonObject, k: String) = o.n(k)?.toInt()?.toString() ?: Tx.dash
    Kvlar(
        st("Zaxira (jami birlik)") to soni(p.zaxira, "jami"), st("Bo‘sh birliklar qiymati") to narx(p.zaxira.n("qiymat_bosh"), null),
        st("Sotildi") to soni(p.sotuv, "soni") + " · " + narx(p.sotuv.n("summa"), null), st("Tushum") to narx(p.tushum, null),
        st("Muddati o‘tgan qarz") to narx(p.qarz.n("muddati_otgan"), null), st("0–30 kun") to narx(p.qarz.n("k0_30"), null), st("31–90 kun") to narx(p.qarz.n("k31_90"), null),
        st("90+ kun") to narx(p.qarz.n("k90"), null), st("Muddati kelmagan") to narx(p.qarz.n("kelajak"), null),
    )
    QSectionLabel(st("Kechikkan to‘lovlar (qo‘ng‘iroq ro‘yxati)"))
    Jadval(
        "uy-sotish-kechikkan", p.kechikkanlar, listOf(
            QCol(st("Mijoz"), 240.dp, sort = { it.mijoz.lowercase() }) { it.mijoz.ifEmpty { Tx.dash } },
            QCol(st("Telefon"), 150.dp) { it.telefon.ifEmpty { Tx.dash } },
            QCol(st("Qarz"), 170.dp, true, { it.qarz }) { narx(it.qarz, null) },
            QCol(st("Kechikish, kun"), 120.dp, true, { it.kun }) { it.kun?.toString() ?: Tx.dash },
        ), { it.bitimId }, Modifier.fillMaxWidth().weight(2f), bosh = st("Kechikkan to‘lov yo‘q"), onClick = { onTanla(it.bitimId) }, tanlangan = { it.bitimId == tanlangan },
    )
    if (p.prognoz.isNotEmpty()) {
        QSectionLabel(st("Tushum prognozi (12 oy)"))
        Jadval(
            "uy-sotish-prognoz", p.prognoz, listOf(QCol(st("Oy"), 120.dp, sort = { it.first }) { it.first }, QCol(st("Summa"), 200.dp, true, { it.second }) { narx(it.second, null) }),
            { it.first }, Modifier.fillMaxWidth().weight(1f),
        )
    }
}

/** One deal: client, unit, money, the schedule (overdue rows first) and the payments. Never stored offline: the answer may hold passport data, which is not shown here either. */
@Composable
private fun BitimKarta(c: Ctx, oqi: SbOqi, id: Long, onYop: () -> Unit) {
    val r = load(id, c.tick) { ol(c, oqi, null, sotuvBody("sotuv_bitim_v1", c.place.companyId, "bitim_id" to id), ::uyKarta) }
    Karta {
        val k = r.valueOrNull()
        val bosqich = k?.bitim?.s("bosqich")
        KartaBosh(st("Bitim №{id}", "id" to id), nomi(BOSQICH_NOM, bosqich), if (bosqich == "bekor") QTone.Danger else QTone.Accent, onYop)
        if (r == null) { QLoading(); return@Karta }
        r.Banner()
        if (k == null) return@Karta
        val v = k.bitim.s("valyuta") ?: "UZS"
        k.bitim.s("bekor_sabab")?.let { if (bosqich == "bekor") QNote(st("Bekor sababi") + ": " + it, tone = QTone.Warn) }
        QPanel {
            Kvlar(st("Mijoz") to (k.mijoz.s("fio") ?: Tx.dash), st("Telefon") to (k.mijoz.s("telefon") ?: Tx.dash), st("Manba") to nomi(MANBA_NOM, k.bitim.s("manba")))
            val u = k.birlik
            if (u == null) QHint(st("Birlik tanlanmagan"))
            else Kvlar(
                st("Birlik raqami") to (u.s("raqam") ?: Tx.dash), st("Qavat") to (u.n("qavat")?.toInt()?.toString() ?: Tx.dash), st("Xonalar") to (u.n("xona_soni")?.toInt()?.toString() ?: Tx.dash),
                st("Maydon, m²") to formatVolume(u.n("maydon")), st("Narx (jami)") to narx(u.n("narx_jami"), u.s("valyuta") ?: v),
            )
        }
        QPanel {
            Kvlar(
                st("Summa") to narx(k.jami.n("summa"), v), st("To‘landi") to narx(k.jami.n("tolandi"), v), st("Qoldiq") to narx(k.jami.n("qoldiq"), v),
                st("Muddati o‘tgan") to narx(k.jami.n("muddati_otgan"), v),
            )
            Kvlar(
                st("To‘lov turi") to nomi(TOLOV_TURI, k.bitim.s("tolov_turi")), st("Shartnoma raqami") to (k.bitim.s("shartnoma_raqam") ?: Tx.dash), st("Shartnoma sanasi") to formatDate(k.bitim.s("shartnoma_sana")),
                st("m² narxi") to narx(k.bitim.n("narx_m2"), v), st("Chegirma, %") to formatVolume(k.bitim.n("chegirma_foiz")),
            )
        }
        QSectionLabel(st("To‘lov grafigi"))
        if (k.grafik.isEmpty()) QHint(st("Grafik tuzilmagan"))
        else {
            val g = remember(k) { grafikTartib(k.grafik) }
            Jadval(
                "bitim-$id-grafik", g, listOf(
                    QCol("№", 45.dp, true, { it.n }) { it.n?.toString() ?: Tx.dash },
                    QCol(st("Sana"), 90.dp, sort = { it.sana }) { formatDate(it.sana) },
                    QCol(st("Kechikish, kun"), 100.dp, true, { it.kechikkanKun }) { it.kechikkanKun?.toString() ?: "" },
                    QCol(st("Summa"), 130.dp, true, { it.summa }) { narx(it.summa, null) },
                    QCol(st("To‘langan"), 130.dp, true, { it.tolangan }) { narx(it.tolangan, null) },
                    QCol(st("Qoldiq"), 130.dp, true, { it.qoldiq }) { narx(it.qoldiq, null) },
                ), { it.id }, Modifier.fillMaxWidth().height(jadvalBoy(g.size)),
            )
        }
        QSectionLabel(st("To‘lovlar"))
        if (k.tolovlar.isEmpty()) QHint(st("To‘lov yo‘q"))
        else Jadval(
            "bitim-$id-tolovlar", k.tolovlar, listOf(
                QCol(st("Sana"), 90.dp, sort = { it.sana }) { formatDate(it.sana) },
                QCol(st("Turi"), 110.dp, sort = { it.tur }) { nomi(TOLOV_TUR, it.tur) + if (it.bekor) " (" + st("Bekor qilingan") + ")" else "" },
                QCol(st("Usul"), 80.dp, sort = { it.usul }) { nomi(USUL_NOM, it.usul) },
                QCol(st("Hujjat"), 100.dp) { it.hujjat ?: Tx.dash },
                // A refund is shown with a minus, as on the site.
                QCol(st("Summa"), 140.dp, true, { it.summa }) { t -> narx(if (t.tur == "qaytarim") t.summa?.let { -it } else t.summa, null) },
            ), { it.id }, Modifier.fillMaxWidth().height(jadvalBoy(k.tolovlar.size)),
        )
    }
}

// ============================ Buxgalteriya: data ============================

internal data class BuxHisob(val kod: String, val nomUz: String?, val nomRu: String?) {
    val nom: String get() = (if (I18n.lang == "ru") nomRu ?: nomUz else nomUz ?: nomRu).orEmpty()
}
internal class BuxHolat(val boshlangan: Boolean, val hisoblar: List<BuxHisob>)
internal data class BuxYozuv(
    val id: Long, val sana: String?, val dt: String, val kt: String, val summa: Double?, val kontragent: String?, val shartnoma: String?, val hujjat: String?, val manba: String?, val tur: String?, val stornoId: Long?,
)
internal class BuxJurnal(val jami: Int?, val qatorlar: List<BuxYozuv>)
/** One account balance: opening, turnovers, closing (Dt minus Kt). */
internal data class BuxQoldiq(val hisob: BuxHisob, val ochilish: Double?, val dt: Double?, val kt: Double?, val yopilish: Double?)
internal class BuxOsv(val qatorlar: List<BuxQoldiq>, val jamiDt: Double?, val jamiKt: Double?)
internal data class BuxKgQator(val id: Long?, val nom: String?, val inn: String?, val q: BuxQoldiq)
internal data class BuxHujjat(val sana: String?, val hisob: String?, val manba: String?, val hujjat: String?, val shartnoma: String?, val dt: Double?, val kt: Double?)
internal class BuxKontragent(val qatorlar: List<BuxKgQator>, val hujjatlar: List<BuxHujjat>)
internal data class BuxKun(val sana: String, val kirim: Double?, val chiqim: Double?, val qoldiq: Double?)
internal data class BuxOrder(val id: Long, val kirim: Boolean, val raqam: String, val sana: String?, val summa: Double?, val qarshi: String?, val asos: String?, val kontragent: String?, val bekor: Boolean)
internal class BuxKassa(val hisob: String?, val ochilish: Double?, val yopilish: Double?, val kunlar: List<BuxKun>, val orderlar: List<BuxOrder>)

private fun qoldiq(r: JsonObject): BuxQoldiq? = r.s("kod")?.let { BuxQoldiq(BuxHisob(it, r.s("nom_uz"), r.s("nom_ru")), r.n("ochilish"), r.n("dt"), r.n("kt"), r.n("yopilish")) }

internal fun buxHolat(o: JsonObject): BuxHolat? {
    return BuxHolat(o.b("boshlangan") ?: return null, o.royxat("hisoblar").orEmpty().mapNotNull { r -> r.s("kod")?.let { BuxHisob(it, r.s("nom_uz"), r.s("nom_ru")) } })
}

internal fun buxJurnal(o: JsonObject): BuxJurnal? {
    return BuxJurnal(
        o.n("jami")?.toInt(),
        (o.royxat("qatorlar") ?: return null).mapNotNull { r ->
            BuxYozuv(
                r.l("id") ?: return@mapNotNull null, r.s("sana"), r.s("dt").orEmpty(), r.s("kt").orEmpty(), r.n("summa"), r.s("kontragent"), r.s("shartnoma_raqam"), r.s("hujjat") ?: r.s("izoh"), r.s("manba_tur"), r.s("tur"),
                r.l("storno_id"),
            )
        },
    )
}

internal fun buxOsv(o: JsonObject): BuxOsv? {
    return BuxOsv((o.royxat("qatorlar") ?: return null).mapNotNull(::qoldiq), o.n("jami_dt"), o.n("jami_kt"))
}

internal fun buxKontragent(o: JsonObject): BuxKontragent? {
    return BuxKontragent(
        (o.royxat("qatorlar") ?: return null).mapNotNull { r -> qoldiq(r)?.let { BuxKgQator(r.l("kontragent_id"), r.s("kontragent"), r.s("inn"), it) } },
        o.royxat("hujjatlar").orEmpty().map { r -> BuxHujjat(r.s("sana"), r.s("hisob"), r.s("manba_tur"), r.s("hujjat") ?: r.s("izoh"), r.s("shartnoma_raqam"), r.n("dt"), r.n("kt")) },
    )
}

internal fun buxKassa(o: JsonObject): BuxKassa? {
    return BuxKassa(
        o.s("kassa_hisob"), o.n("ochilish"), o.n("yopilish"),
        (o.royxat("kunlar") ?: return null).mapNotNull { r -> BuxKun(r.s("sana") ?: return@mapNotNull null, r.n("kirim"), r.n("chiqim"), r.n("qoldiq")) },
        (o.royxat("orderlar") ?: return null).mapNotNull { r ->
            BuxOrder(
                r.l("id") ?: return@mapNotNull null, r.s("tur") == "kirim", listOfNotNull(r.l("raqam"), r.l("yil")).joinToString("/"), r.s("sana"), r.n("summa"), r.s("qarshi_hisob"), r.s("asos"), r.s("kontragent"),
                r.s("holat") == "bekor",
            )
        },
    )
}

private val PUL_HISOB = Regex("^5[012]")

/** Cash and bank accounts of the trial balance (site `pulQoldigi`). */
internal fun pulHisoblari(osv: BuxOsv): List<BuxQoldiq> = osv.qatorlar.filter { PUL_HISOB.containsMatchIn(it.hisob.kod) }

/** Sum of closing balances; no known balance = unknown (null), not 0. */
private fun jamila(xs: List<Double?>): Double? = xs.filterNotNull().takeIf { it.isNotEmpty() }?.let { yigindi2(it) }

internal fun pulQoldigi(osv: BuxOsv): Double? = jamila(pulHisoblari(osv).map { it.yopilish })

/** The accounts of one counterparty: debit balances (they owe us) and credit balances (we owe) are added separately, never netted (site `kontragentGuruhla`). */
internal class BuxGuruh(val id: Long?, val nom: String?, val inn: String?, val qatorlar: List<BuxQoldiq>) {
    val debitor: Double? = tomon { it > 0 }
    val kreditor: Double? = tomon { it < 0 }
    private fun tomon(shart: (Double) -> Boolean): Double? {
        val m = qatorlar.mapNotNull { it.yopilish }
        return if (m.isEmpty()) null else yigindi2(m.filter(shart).map { kotlin.math.abs(it) })
    }
}

internal fun buxGuruhla(q: List<BuxKgQator>, qidir: String = ""): List<BuxGuruh> {
    val s = qidir.trim().lowercase()
    return q.groupBy { it.id }.map { (id, r) -> BuxGuruh(id, r.first().nom, r.first().inn, r.map { it.q }) }
        .filter { s.isEmpty() || "${it.nom.orEmpty()} ${it.inn.orEmpty()}".lowercase().contains(s) }
        .sortedWith(compareBy<BuxGuruh> { it.id == null }.thenBy { it.nom.orEmpty().lowercase() })
}

/** The site's totals over the counterparty balances (`HisobKitob`): 4010 debit, the other debit accounts apart, 6010 credit, every credit balance. */
internal class BuxQarzlar(val debitor: Double?, val boshqaDebet: List<Pair<BuxHisob, Double>>, val yetkazuvchi: Double?, val kreditor: Double?)

internal fun buxQarzlar(q: List<BuxKgQator>): BuxQarzlar {
    fun tomon(xs: List<BuxKgQator>, belgi: Int): Double? = jamila(xs.map { it.q.yopilish })?.let { yigindi2(xs.mapNotNull { x -> x.q.yopilish?.let { y -> y * belgi } }.filter { it > 0 }) }
    val boshqa = q.filter { it.q.hisob.kod != "4010" && (it.q.yopilish ?: 0.0) > 0 }.groupBy { it.q.hisob.kod }
    return BuxQarzlar(
        tomon(q.filter { it.q.hisob.kod == "4010" }, 1), boshqa.keys.sorted().map { k -> boshqa.getValue(k).let { r -> r.first().q.hisob to yigindi2(r.map { it.q.yopilish }) } },
        tomon(q.filter { it.q.hisob.kod == "6010" }, -1), tomon(q, -1),
    )
}

/** Documents with the running balance (Dt minus Kt) from the opening one (site `sverkaQatorlari`); it stops at the first unknown figure. */
internal fun yurmaSaldo(ochilish: Double?, h: List<BuxHujjat>): List<Pair<BuxHujjat, Double?>> {
    var saldo: Double? = ochilish?.let(::yaxlit2)
    return h.map { x ->
        val s = saldo; val dt = x.dt; val kt = x.kt
        saldo = if (s == null || dt == null || kt == null) null else yaxlit2(s + dt - kt)
        x to saldo
    }
}

private val BUX_MANBA = mapOf(
    "forma3" to "Forma-3 (realizatsiya)", "tolov" to "To‘lov", "ombor_kirim" to "Ombor kirimi", "qarz_yetkazish" to "Yetkazib berish", "qarz_ish" to "Bajarilgan ish (akt)", "qarz_tolov" to "To‘lov (qarz asosi)",
    "qarz_boshlangich" to "Boshlang‘ich qoldiq", "qolda" to "Qo‘lda provodka", "xarajat" to "Xarajat", "taqdim" to "Qabul qilingan Forma-2", "m29" to "M-29 sarf (2010)", "kassa" to "Kassa orderi",
    "zachet_sotuv" to "Buyurtmachi avansi hisobga olindi", "zachet_xarid" to "Yetkazuvchi avansi hisobga olindi", "ish_haqi" to "Ish haqi hisoblandi", "ish_haqi_hujjat" to "Ish haqi hujjati",
    "boshlangich_saldo" to "Boshlang‘ich qoldiq", "tannarx" to "Tannarx yopish", "amortizatsiya" to "Amortizatsiya", "ustama" to "Ustama taqsimoti",
)
private val BUX_TUR = mapOf("avto" to "Avtomatik", "qolda" to "Qo‘lda", "storno" to "Storno")

// ============================ Buxgalteriya: screens ============================

/** [davrli] = the tab follows the period chosen on top (the cash order and the reconciliation have their own). */
internal enum class BuxTab(val nom: String, val sayt: String, val davrli: Boolean = true) {
    Umumiy("Umumiy ko‘rinish", "hisobkitob"), Jurnal("Provodkalar jurnali", "jurnal"), Osv("Oborot-saldo", "osv"), Kontragent("Kontragentlar", "hisobkitob"), Kassa("Kassa kitobi", "kassa"),
    Order("Yangi kassa order", "kassa", false), Sverka("Akt-sverka", "sverka", false),
}

@Composable
internal fun BuxgScreen(ctx: Ctx) = BuxgEkran(ctx, remember(ctx.sv) { sbOqi(ctx.sv) })

@Composable
internal fun BuxgEkran(c: Ctx, oqi: SbOqi, boshTab: BuxTab = BuxTab.Umumiy, bugun: LocalDate = LocalDate.now()) {
    val cid = c.place.companyId
    var tab by remember { mutableStateOf(boshTab) }
    var dan by remember { mutableStateOf(bugun.withDayOfMonth(1).toString()) }
    var gacha by remember { mutableStateOf(bugun.toString()) }
    var hisob by remember(cid) { mutableStateOf<String?>(null) }
    val davr = Davr(dan, gacha)
    val dala = remember(c.sv, cid, oqi) {
        DalaApi(KTransport { path, method, body -> (if (path == "/api/sb" && body != null) oqi(body) else c.sv.api.bff(path, method, body)).let { KRes(it.status, it.body, it.code) } }, cid) { UUID.randomUUID().toString() }
    }
    val holat = load(cid, c.tick) { ol(c, oqi, "bux-holat", buxBody("bux_holat_v1", cid), ::buxHolat) }
    Page(st("Buxgalteriya"), st("Hujjatlardan avtomatik provodka, kontragent hisob-kitobi, bank va QQS. Summalar QQS bilan; Debet — Kredit.")) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QTabs(BuxTab.entries, tab, { st(it.nom) }, { tab = it }, Modifier.weight(1f))
            SaytTugma(c, "/admin/buxgalteriya?tab=${tab.sayt}&dan=$dan&gacha=$gacha")
        }
        if (holat == null) { QLoading(); return@Page }
        holat.Banner()
        val h = holat.valueOrNull() ?: return@Page
        if (!h.boshlangan) {
            QNote(st("Buxgalteriya hali yoqilmagan. «Boshlash» hisoblar rejasi (NSBU № 21 asosida namuna) va provodka qoidalarini yaratadi; keyin ularni tahrirlash mumkin."), tone = QTone.Warn)
            return@Page
        }
        if (tab.davrli) Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QDateField(dan, { dan = it; if (it > gacha) gacha = it }, Modifier.width(150.dp), label = st("Davr: dan"))
            QDateField(gacha, { gacha = it; if (it < dan) dan = it }, Modifier.width(150.dp), label = st("gacha"))
            fun qoy(bosh: LocalDate) { dan = bosh.toString(); gacha = bugun.toString() }
            QButton(st("Bu oy"), { qoy(bugun.withDayOfMonth(1)) })
            QButton(st("Chorak"), { qoy(LocalDate.of(bugun.year, (bugun.monthValue - 1) / 3 * 3 + 1, 1)) })
            QButton(st("Yil"), { qoy(LocalDate.of(bugun.year, 1, 1)) })
        }
        when (tab) {
            BuxTab.Umumiy -> UmumiyPane(c, oqi, dala, davr)
            BuxTab.Jurnal -> JurnalPane(c, oqi, davr, h.hisoblar, hisob) { hisob = it }
            BuxTab.Osv -> OsvPane(c, oqi, davr) { hisob = it; tab = BuxTab.Jurnal }
            BuxTab.Kontragent -> KontragentPane(c, oqi, dala, davr)
            BuxTab.Kassa -> KassaPane(c, oqi, dala, davr)
            BuxTab.Order -> Box(Modifier.fillMaxWidth().weight(1f)) { KassaEkran(dala, bugun.toString(), { st(it) }, keng = true) { UUID.randomUUID().toString() } }
            BuxTab.Sverka -> Box(Modifier.fillMaxWidth().weight(1f)) { SverkaEkran(dala, bugun.toString(), { st(it) }, keng = true) }
        }
    }
}

@Composable
private fun osvOqi(c: Ctx, oqi: SbOqi, davr: Davr): Loaded<BuxOsv>? =
    load(c.place.companyId to davr, c.tick) { ol(c, oqi, "bux-osv:${davr.dan}:${davr.gacha}", buxBody("bux_osv_v1", c.place.companyId, davr), ::buxOsv) }

@Composable
private fun kontragentOqi(c: Ctx, oqi: SbOqi, dala: DalaApi, davr: Davr): Loaded<BuxKontragent>? =
    load(c.place.companyId to davr, c.tick) { ol(c, oqi, "bux-kontragent:${davr.dan}:${davr.gacha}", dala.kontragentBody(davr.dan, davr.gacha), ::buxKontragent) }

@Composable
private fun ColumnScope.UmumiyPane(c: Ctx, oqi: SbOqi, dala: DalaApi, davr: Davr) {
    val osv = osvOqi(c, oqi, davr)
    val kg = kontragentOqi(c, oqi, dala, davr)
    if (osv == null || kg == null) { QLoading(); return }
    osv.Banner()
    if (kg !is Loaded.Fresh) kg.Banner()
    val o = osv.valueOrNull()
    val k = kg.valueOrNull()
    val qarz = remember(k) { k?.let { buxQarzlar(it.qatorlar) } }
    QHint(st("Davr oxirida") + ": " + formatDate(davr.gacha))
    QPanel {
        Kvlar(
            st("Kassa va bank qoldig‘i") to money(o?.let(::pulQoldigi)), st("Daftar bo‘yicha debitor (4010)") to money(qarz?.debitor),
            st("Yetkazuvchi va pudratchilarga qarzimiz") + " (6010)" to money(qarz?.yetkazuvchi), st("Hamma kredit qoldiqlar (avans, soliq bilan)") to money(qarz?.kreditor),
        )
        qarz?.boshqaDebet?.takeIf { it.isNotEmpty() }?.let { b -> QHint(st("Boshqa debet qoldiqlar") + ": " + b.joinToString(" · ") { (h, s) -> h.kod + " " + h.nom + ": " + money(s) }) }
    }
    Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (o != null) Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            QSectionLabel(st("Pul hisoblari"))
            Jadval(
                "pul-hisoblari", pulHisoblari(o), listOf(
                    QCol(st("Hisob kodi"), 90.dp, sort = { it.hisob.kod }) { it.hisob.kod }, QCol(st("Nomi"), 220.dp) { it.hisob.nom },
                    QCol(st("Davr boshida"), 140.dp, true, { it.ochilish }) { money(it.ochilish) }, QCol(st("Davr oxirida"), 140.dp, true, { it.yopilish }) { money(it.yopilish) },
                ), { it.hisob.kod }, Modifier.fillMaxWidth().weight(1f), bosh = st("Bu davrda provodka yo‘q."),
            )
        }
        if (k != null) Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            QSectionLabel(st("Kontragent bilan hisob-kitob"))
            GuruhJadval(remember(k) { buxGuruhla(k.qatorlar) }, null, null, Modifier.fillMaxWidth().weight(1f))
        }
    }
}

@Composable
private fun GuruhJadval(rows: List<BuxGuruh>, tanlangan: BuxGuruh?, onTanla: ((BuxGuruh) -> Unit)?, modifier: Modifier) = Jadval(
    "kontragent-qoldiq", rows, listOf(
        QCol(st("Kontragent"), 260.dp, sort = { it.nom?.lowercase() }) { if (it.id == null) st("Kontragent ko‘rsatilmagan") else it.nom ?: "#${it.id}" },
        QCol(st("Bizga qarz"), 150.dp, true, { it.debitor }) { nolsiz(it.debitor) },
        QCol(st("Biz qarzmiz"), 150.dp, true, { it.kreditor }) { nolsiz(it.kreditor) },
        QCol(st("STIR"), 110.dp, sort = { it.inn }) { it.inn ?: Tx.dash },
        QCol(st("Hisob kodi"), 150.dp) { g -> g.qatorlar.joinToString { it.hisob.kod } },
    ), { it.id ?: 0L }, modifier, onClick = onTanla, tanlangan = { it.id == tanlangan?.id && tanlangan != null },
)

@Composable
private fun ColumnScope.JurnalPane(c: Ctx, oqi: SbOqi, davr: Davr, hisoblar: List<BuxHisob>, hisob: String?, onHisob: (String?) -> Unit) {
    val cid = c.place.companyId
    // The site reads the latest 500 entries of the period too.
    val r = load(cid to davr, c.tick to hisob) { ol(c, oqi, "bux-jurnal:${davr.dan}:${davr.gacha}:${hisob.orEmpty()}", buxBody("bux_jurnal_v1", cid, davr, hisob = hisob, limit = 500), ::buxJurnal) }
    val bandlar: List<BuxHisob?> = listOf<BuxHisob?>(null) + hisoblar
    QSelect(hisoblar.firstOrNull { it.kod == hisob }, bandlar, { x -> if (x == null) st("Hamma hisoblar") else x.kod + " · " + x.nom }, { onHisob(it?.kod) }, placeholder = hisob ?: st("Hamma hisoblar"), minWidth = 280)
    if (r == null) { QLoading(); return }
    r.Banner()
    val j = r.valueOrNull() ?: return
    val stornolangan = remember(j) { j.qatorlar.mapNotNull { it.stornoId }.toSet() }
    val jami = j.jami
    Jadval(
        "provodkalar-${davr.dan}-${davr.gacha}", j.qatorlar, listOf(
            QCol(st("Sana"), 95.dp, sort = { it.sana }) { formatDate(it.sana) },
            QCol(st("Debet"), 75.dp, sort = { it.dt }) { it.dt }, QCol(st("Kredit"), 75.dp, sort = { it.kt }) { it.kt },
            QCol(st("Summa"), 150.dp, true, { it.summa }) { money(it.summa) },
            QCol(st("Kontragent"), 220.dp, sort = { it.kontragent?.lowercase() }) { it.kontragent ?: Tx.dash },
            QCol(st("Hujjat"), 220.dp, sort = { it.hujjat?.lowercase() }) { it.hujjat ?: Tx.dash },
            QCol(st("Manba"), 180.dp, sort = { it.manba }) { nomi(BUX_MANBA, it.manba) },
            QCol(st("Shartnoma"), 120.dp, sort = { it.shartnoma }) { it.shartnoma ?: Tx.dash },
            QCol(st("Turi"), 130.dp, sort = { it.tur }) { if (it.id in stornolangan) st("Storno qilingan") else nomi(BUX_TUR, it.tur) },
        ), { it.id }, Modifier.fillMaxWidth().weight(1f), bosh = st("Provodka yo‘q."),
        izoh = if (jami != null && j.qatorlar.size < jami) st("Oxirgi {n} ta ko‘rsatildi (jami {jami}). Davrni toraytiring.", "n" to j.qatorlar.size, "jami" to jami) else null,
    )
}

/** Debit side of a balance (Dt minus Kt), or null for the other side. */
private fun dtTomon(v: Double?): Double? = v?.takeIf { it > 0 }
private fun ktTomon(v: Double?): Double? = v?.takeIf { it < 0 }?.let { -it }
private fun tomon(v: Double?, dt: Boolean): String = if (v == null) Tx.dash else (if (dt) dtTomon(v) else ktTomon(v))?.let(::money) ?: ""

@Composable
private fun ColumnScope.OsvPane(c: Ctx, oqi: SbOqi, davr: Davr, onHisob: (String) -> Unit) {
    val r = osvOqi(c, oqi, davr)
    if (r == null) { QLoading(); return }
    r.Banner()
    val o = r.valueOrNull() ?: return
    val jDt = o.jamiDt; val jKt = o.jamiKt
    if (o.qatorlar.isNotEmpty() && jDt != null && jKt != null) {
        val teng = yaxlit2(jDt - jKt) == 0.0
        QNote(st(if (teng) "Jami Debet = jami Kredit: hisob muvozanatda." else "Muvozanat buzilgan: Debet va Kredit farqi bor."), tone = if (teng) QTone.Ok else QTone.Danger)
    }
    val boshi = st("Davr boshida"); val oxiri = st("Davr oxirida"); val dt = st("Debet"); val kt = st("Kredit")
    Jadval(
        "osv-${davr.dan}-${davr.gacha}", o.qatorlar, listOf(
            QCol(st("Hisob kodi"), 85.dp, sort = { it.hisob.kod }) { it.hisob.kod }, QCol(st("Nomi"), 260.dp, sort = { it.hisob.nom.lowercase() }) { it.hisob.nom },
            QCol("$boshi: $dt", 165.dp, true, { dtTomon(it.ochilish) }) { tomon(it.ochilish, true) }, QCol("$boshi: $kt", 165.dp, true, { ktTomon(it.ochilish) }) { tomon(it.ochilish, false) },
            QCol(dt, 145.dp, true, { it.dt }) { nolsiz(it.dt) }, QCol(kt, 145.dp, true, { it.kt }) { nolsiz(it.kt) },
            QCol("$oxiri: $dt", 165.dp, true, { dtTomon(it.yopilish) }) { tomon(it.yopilish, true) }, QCol("$oxiri: $kt", 165.dp, true, { ktTomon(it.yopilish) }) { tomon(it.yopilish, false) },
        ), { it.hisob.kod }, Modifier.fillMaxWidth().weight(1f), bosh = st("Bu davrda provodka yo‘q."), bandlar = { q -> listOf(QBand(st("Provodkalarni ko‘rish")) { onHisob(q.hisob.kod) }) },
    )
    if (o.qatorlar.isNotEmpty()) {
        // One unknown balance makes the total unknown.
        fun j(saldo: (BuxQoldiq) -> Double?, tomon: (Double?) -> Double?): String =
            o.qatorlar.map(saldo).let { xs -> if (xs.any { it == null }) Tx.dash else money(yigindi2(xs.map(tomon))) }
        Kvlar(
            "$boshi: $dt" to j({ it.ochilish }, ::dtTomon), "$boshi: $kt" to j({ it.ochilish }, ::ktTomon), st("Davr oboroti") + ": $dt" to money(jDt), st("Davr oboroti") + ": $kt" to money(jKt),
            "$oxiri: $dt" to j({ it.yopilish }, ::dtTomon), "$oxiri: $kt" to j({ it.yopilish }, ::ktTomon),
        )
    }
}

@Composable
private fun ColumnScope.KontragentPane(c: Ctx, oqi: SbOqi, dala: DalaApi, davr: Davr) {
    var qidir by remember { mutableStateOf("") }
    var tanlangan by remember(c.place.companyId, davr) { mutableStateOf<BuxGuruh?>(null) }
    val r = kontragentOqi(c, oqi, dala, davr)
    QSearchField(qidir, { qidir = it }, Modifier.width(320.dp), st("Kontragent yoki STIR…"))
    QHint(st("Saldo = Debet − Kredit. Plyus — ular bizga qarz (debitor); minus — biz qarzmiz (kreditor). Summalar QQS bilan."))
    if (r == null) { QLoading(); return }
    r.Banner()
    val k = r.valueOrNull() ?: return
    val rows = remember(k, qidir) { buxGuruhla(k.qatorlar, qidir) }
    val t = tanlangan
    SplitView(
        master = { GuruhJadval(rows, t, { tanlangan = it }, Modifier.fillMaxSize()) },
        detail = { if (t != null) GuruhKarta(c, oqi, davr, t) { tanlangan = null } },
        modifier = Modifier.weight(1f), showDetail = t != null, detailWidth = 520,
    )
}

/** One counterparty: balances by account and, for a named one, its documents with the running balance. */
@Composable
private fun GuruhKarta(c: Ctx, oqi: SbOqi, davr: Davr, g: BuxGuruh, onYop: () -> Unit) {
    val cid = c.place.companyId
    val r = load(Triple(cid, davr, g.id), c.tick) {
        val id = g.id
        if (id == null) Loaded.NoData else ol(c, oqi, "bux-kontragent:${davr.dan}:${davr.gacha}:$id", buxBody("bux_kontragent_v1", cid, davr, kontragentId = id), ::buxKontragent)
    }
    Karta {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(if (g.id == null) st("Kontragent ko‘rsatilmagan") else g.nom ?: "#${g.id}", Modifier.weight(1f), style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
            QButton(st("Yopish"), onYop, kind = QButtonKind.Ghost)
        }
        QSectionLabel(st("Hisoblar bo‘yicha"))
        Jadval(
            "kontragent-${g.id ?: 0}-hisoblar", g.qatorlar, listOf(
                QCol(st("Hisob kodi"), 80.dp, sort = { it.hisob.kod }) { it.hisob.kod }, QCol(st("Davr boshida"), 130.dp, true, { it.ochilish }) { money(it.ochilish) },
                QCol(st("Debet"), 130.dp, true, { it.dt }) { money(it.dt) }, QCol(st("Kredit"), 130.dp, true, { it.kt }) { money(it.kt) }, QCol(st("Davr oxirida"), 130.dp, true, { it.yopilish }) { money(it.yopilish) },
                QCol(st("Nomi"), 220.dp) { it.hisob.nom },
            ), { it.hisob.kod }, Modifier.fillMaxWidth().height(jadvalBoy(g.qatorlar.size, 5)),
        )
        if (g.id == null) return@Karta
        QSectionLabel(st("Hujjatlar (akt-sverka)"))
        if (r == null) { QLoading(); return@Karta }
        r.Banner()
        val d = r.valueOrNull() ?: return@Karta
        // Every opening balance must be known, otherwise the running balance is unknown too.
        val ochilish = remember(d) { d.qatorlar.map { it.q.ochilish }.let { xs -> if (xs.any { it == null }) null else yigindi2(xs) } }
        val rows = remember(d) { yurmaSaldo(ochilish, d.hujjatlar).mapIndexed { i, p -> Triple(i, p.first, p.second) } }
        QKv(st("Davr boshiga saldo"), money(ochilish))
        Jadval(
            "kontragent-${g.id}-hujjatlar", rows, listOf(
                QCol(st("Sana"), 90.dp, sort = { it.second.sana }) { formatDate(it.second.sana) }, QCol(st("Hujjat"), 170.dp) { it.second.hujjat ?: Tx.dash },
                QCol(st("Hisob kodi"), 80.dp, sort = { it.second.hisob }) { it.second.hisob ?: Tx.dash }, QCol(st("Debet"), 130.dp, true, { it.second.dt }) { nolsiz(it.second.dt) },
                QCol(st("Kredit"), 130.dp, true, { it.second.kt }) { nolsiz(it.second.kt) }, QCol(st("Saldo"), 130.dp, true, { it.third }) { money(it.third) },
                QCol(st("Shartnoma"), 110.dp) { it.second.shartnoma ?: Tx.dash }, QCol(st("Manba"), 170.dp) { nomi(BUX_MANBA, it.second.manba) },
            ), { it.first }, Modifier.fillMaxWidth().height(jadvalBoy(rows.size, 12)), bosh = st("Bu davrda hujjat yo‘q."),
        )
    }
}

@Composable
private fun ColumnScope.KassaPane(c: Ctx, oqi: SbOqi, dala: DalaApi, davr: Davr) {
    val r = load(c.place.companyId to davr, c.tick) { ol(c, oqi, "bux-kassa:${davr.dan}:${davr.gacha}", dala.kitobBody(davr.dan, davr.gacha), ::buxKassa) }
    if (r == null) { QLoading(); return }
    r.Banner()
    val k = r.valueOrNull() ?: return
    Kvlar(st("Kassa hisobi") to (k.hisob ?: Tx.dash), st("Davr boshida") to money(k.ochilish), st("Davr oxirida") to money(k.yopilish))
    Row(Modifier.fillMaxWidth().weight(1f), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(2f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            QSectionLabel(st("Kunlik kassa kitobi"))
            Jadval(
                "kassa-kitobi-${davr.dan}-${davr.gacha}", k.kunlar, listOf(
                    QCol(st("Sana"), 95.dp, sort = { it.sana }) { formatDate(it.sana) }, QCol(st("Kirim"), 130.dp, true, { it.kirim }) { money(it.kirim) },
                    QCol(st("Chiqim"), 130.dp, true, { it.chiqim }) { money(it.chiqim) }, QCol(st("Qoldiq"), 140.dp, true, { it.qoldiq }) { money(it.qoldiq) },
                ), { it.sana }, Modifier.fillMaxWidth().weight(1f), bosh = st("Bu davrda kassa harakati yo‘q."),
            )
        }
        Column(Modifier.weight(3f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            QSectionLabel(st("Kassa orderlari"))
            Jadval(
                "kassa-orderlari-${davr.dan}-${davr.gacha}", k.orderlar, listOf(
                    QCol(st("Order"), 130.dp, sort = { it.id }) { st(if (it.kirim) "Kirim" else "Chiqim") + " № " + it.raqam }, QCol(st("Sana"), 95.dp, sort = { it.sana }) { formatDate(it.sana) },
                    QCol(st("Summa"), 140.dp, true, { it.summa }) { money(it.summa) }, QCol(st("Qarshi hisob"), 100.dp, sort = { it.qarshi }) { it.qarshi ?: Tx.dash },
                    QCol(st("Kontragent"), 190.dp, sort = { it.kontragent?.lowercase() }) { it.kontragent ?: Tx.dash }, QCol(st("Asos"), 200.dp) { it.asos ?: Tx.dash },
                    QCol(st("Holat"), 130.dp, sort = { it.bekor }) { if (it.bekor) st("Bekor qilingan") else "" },
                ), { it.id }, Modifier.fillMaxWidth().weight(1f), bosh = st("Bu davrda kassa harakati yo‘q."),
            )
        }
    }
}
