package uz.anncorp.qurai.ui.kadr

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kabinet.KbFayl
import uz.anncorp.qurai.ui.kabinet.KbFaylTugma
import uz.anncorp.qurai.ui.kabinet.KbTuri
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.pulMatn
import uz.anncorp.qurai.ui.theme.Q

/*
 * Tabel / KPI paneli / Jarima va bonus / Ish haqi of the site's `/admin/hr` page for Windows and Android (one implementation; the platform gives a [KadrContext]).
 * The screens only ENTER data (tabel marks, a bonus/fine, a decision, a calculate/confirm/revert command) and SHOW what the server answers: no wage, KPI ball, tax or
 * net figure is computed here (unknown = a dash). Every write is online only; offline keeps the typed input on screen and says so.
 */

@Stable
class KadrContext(
    val api: KadrApi,
    val kompaniyaNom: String,
    val t: (String) -> String,
    /** `YYYY-MM` of today (platform clock). */
    val bugunOy: () -> String,
    /** The site's Excel vedomost stays on the site: when set, a button opens it signed in. */
    val openWeb: (() -> Unit)? = null,
    /** Native Excel vedomost (token confirm -> charge -> save). null = the platform has no file support: the web button stays. */
    val hujjat: KadrHujjat? = null,
    /** Native fayl tanlagich + yuklash (jarima/bonus dalili); null = platformada yo'q. */
    val fayl: KbFayl? = null,
)

/** The sections of the Kadrlar group that live next to Xodimlar: code -> site tab label. */
val KADR_BOLIMLAR: List<Pair<String, String>> = listOf(
    "tabel" to "Tabel", "kalendar" to "Kalendar va tatil", "tuzatma" to "Jarima va bonus", "kpi" to "KPI paneli", "oylik" to "Ish haqi",
    "sozlama" to "Sozlamalar", "men" to "Mening oyligim va KPI",
)

@Composable
fun KadrBolimi(kod: String, ctx: KadrContext) {
    when (kod) {
        "tabel" -> KTabel(ctx)
        "kalendar" -> KKalendar(ctx)
        "kpi" -> KKpiPanel(ctx)
        "tuzatma" -> KTuzatma(ctx)
        "oylik" -> KIshHaqi(ctx)
        "sozlama" -> KSozlama(ctx)
        "men" -> KMen(ctx)
        else -> QHint(ctx.t("Bu bo‘lim hozircha ilovada yo‘q."))
    }
}

// ---------------------------------------------------------------- helpers

private fun som(v: Double?): String = if (v == null) "—" else pulMatn(v)
private fun son(v: Int?): String = v?.toString() ?: "—"
private fun foizMatn(v: Double?): String = if (v == null) "—" else (if (v % 1.0 == 0.0) v.toLong().toString() else v.toString())

@Composable
private fun <T> Yukla(ctx: KadrContext, key: Any?, load: suspend () -> KOut<T>, content: @Composable (T, () -> Unit) -> Unit) {
    var nonce by remember { mutableStateOf(0) }
    var res by remember(key) { mutableStateOf<KOut<T>?>(null) }
    LaunchedEffect(key, nonce) { res = load() }
    when (val r = res) {
        null -> QLoading()
        is KOut.Ok -> content(r.v) { nonce++ }
        is KOut.Fail -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QNote(r.kadrMatn(ctx.t), tone = if (r.kind == KFail.OFFLINE) QTone.Warn else QTone.Danger)
            if (r.kind != KFail.FORBIDDEN) QButton(ctx.t("Qayta urinish"), { nonce++ })
        }
    }
}

/** One write at a time: [busy] while the call runs, [xabar] = last result (true = ok). */
@Stable
class KadrAmal {
    var busy by mutableStateOf(false)
    var xabar by mutableStateOf<Pair<Boolean, String>?>(null)

    fun <R> bajar(scope: CoroutineScope, ctx: KadrContext, okMatn: (R) -> String, blok: suspend () -> KOut<R>, onOk: (R) -> Unit = {}) {
        if (busy) return
        busy = true; xabar = null
        scope.launch {
            val r = blok()
            busy = false
            when (r) {
                is KOut.Ok -> { xabar = true to okMatn(r.v); onOk(r.v) }
                is KOut.Fail -> xabar = false to r.kadrMatn(ctx.t)
            }
        }
    }
}

@Composable
private fun AmalXabar(a: KadrAmal) {
    a.xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
}

@Composable
private fun OyTanlov(ctx: KadrContext, oy: String, onChange: (String) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        QButton("‹", { onChange(oyOffset(oy, -1)) }, kind = QButtonKind.Ghost)
        Text(oy, style = Q.type.titleSmall, color = Q.colors.text)
        QButton("›", { onChange(oyOffset(oy, 1)) }, kind = QButtonKind.Ghost)
        QButton(ctx.t("Joriy oy"), { onChange(ctx.bugunOy()) }, kind = QButtonKind.Ghost, enabled = oy != ctx.bugunOy())
    }
}

@Composable
private fun Sarlavha(text: String, sub: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(text, style = Q.type.titleMedium, color = Q.colors.text)
        if (sub != null) QHint(sub)
    }
}

private fun belgiNomi(t: (String) -> String, b: String) = t(TABEL_NOMI[b] ?: b)
private fun sababNomi(t: (String) -> String, k: String) = t(TUZATMA_SABAB_NOMI[k] ?: k)
private fun holatNomi(t: (String) -> String, k: String) = t(TUZATMA_HOLAT_NOMI[k] ?: k)
private fun haftaNomi(t: (String) -> String, h: Int) = t(listOf("", "Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya").getOrElse(h) { "" })

@Composable
private fun belgiRang(b: String?, ish: Boolean): Pair<androidx.compose.ui.graphics.Color, androidx.compose.ui.graphics.Color> {
    val c = Q.colors
    return when (b) {
        "K" -> c.ok to c.okSoft
        "N" -> c.danger to c.dangerSoft
        "O" -> c.info to c.infoSoft
        "B" -> c.warn to c.warnSoft
        "D" -> c.textMute to c.surface3
        else -> c.textMute to (if (ish) androidx.compose.ui.graphics.Color.Transparent else c.surface2)
    }
}

// ---------------------------------------------------------------- Tabel

@Composable
private fun KTabel(ctx: KadrContext) {
    var oy by remember { mutableStateOf(ctx.bugunOy()) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OyTanlov(ctx, oy) { oy = it }
        Yukla(ctx, oy to ctx.api.kompaniyaId, { loadOyVaXodim(ctx.api, oy) }) { (xod, o), reload -> TabelMazmun(ctx, oy, xod, o, reload) }
    }
}

private suspend fun loadOyVaXodim(api: KadrApi, oy: String): KOut<Pair<KadrXodimlar, KadrOy>> {
    val x = api.xodimlar()
    if (x is KOut.Fail) return x
    val o = api.oy(oy)
    if (o is KOut.Fail) return o
    return KOut.Ok((x as KOut.Ok).v to (o as KOut.Ok).v)
}

@Composable
private fun TabelMazmun(ctx: KadrContext, oy: String, xod: KadrXodimlar, o: KadrOy, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KadrAmal() }
    val xodimlar = xod.hrXodimlar
    var tahrir by remember(o) { mutableStateOf<Map<Long, Map<String, String>>>(emptyMap()) }
    fun kunlari(id: Long): Map<String, String> = tahrir[id] ?: o.tabelOf(id)?.kunlar.orEmpty()
    fun yopiq(id: Long) = o.tabelOf(id)?.yopiq == true
    fun set(id: Long, m: Map<String, String>) { tahrir = tahrir + (id to m) }

    fun saqla(tasdiq: Boolean) {
        val idlar = (tahrir.keys + (if (tasdiq) xodimlar.map { it.kadrId } else emptyList())).filter { !yopiq(it) }.distinct()
        if (idlar.isEmpty()) return
        val qatorlar = idlar.map { id -> Triple(id, kunlari(id), if (tasdiq) "tasdiqlangan" else (o.tabelOf(id)?.holat ?: "qoralama")) }
        amal.bajar(scope, ctx, { if (tasdiq) t("Tabel tasdiqlandi") else t("Tabel saqlandi") }, { ctx.api.tabelSaqla(oy, qatorlar) }, { tahrir = emptyMap(); reload() })
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sarlavha(t("Tabel"), t("Katakni bosing: bo‘sh → K → N → O → B → D → bo‘sh"))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            TABEL_BELGILAR.forEach { b -> QChip("$b — ${belgiNomi(t, b)}", tone = when (b) { "K" -> QTone.Ok; "N" -> QTone.Danger; "O" -> QTone.Info; "B" -> QTone.Warn; else -> QTone.Neutral }) }
        }
        QHint(t("Norma: 5 kunlik {a} kun / {b} soat; 6 kunlik {c} kun").replace("{a}", son(o.norma5.kun)).replace("{b}", o.norma5.soat?.let { foizMatn(it) } ?: "—").replace("{c}", son(o.norma6.kun)))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Tasdiqlangan tatildan to‘ldirish"), {
                var n = tahrir
                for (x in xodimlar) {
                    if (yopiq(x.kadrId)) continue
                    val mavjud = n[x.kadrId] ?: o.tabelOf(x.kadrId)?.kunlar.orEmpty()
                    val taklif = tatildanTaklif(o.tatillar, x.kadrId, o.kunlar, x.grafik, mavjud)
                    if (taklif.isNotEmpty()) n = n + (x.kadrId to (mavjud + taklif))
                }
                tahrir = n
            })
            QButton(t("Tabelni tasdiqlash"), { saqla(true) }, loading = amal.busy, enabled = xodimlar.isNotEmpty())
            QButton(t("Saqlash") + if (tahrir.isNotEmpty()) " (${tahrir.size})" else "", { saqla(false) }, kind = QButtonKind.Primary, enabled = tahrir.isNotEmpty(), loading = amal.busy)
            if (tahrir.isNotEmpty()) QButton(t("Bekor qilish"), { tahrir = emptyMap() }, kind = QButtonKind.Ghost)
        }
        AmalXabar(amal)
        if (xodimlar.isEmpty()) QHint(t("Avval «Xodimlar» bo‘limida HR kartasini to‘ldiring."))
        xodimlar.forEach { x ->
            val kn = kunlari(x.kadrId); val j = tabelJamlari(kn); val yop = yopiq(x.kadrId)
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(x.ism, style = Q.type.titleSmall, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                        if (yop) QChip(t("Yopiq")) else QButton(t("K⟶"), { set(x.kadrId, kn + ishKunlariK(o.kunlar, x.grafik)) }, kind = QButtonKind.Ghost)
                        if (o.tabelOf(x.kadrId)?.holat == "tasdiqlangan") QChip(t("Tasdiq"), tone = QTone.Accent)
                    }
                    QHint(TABEL_BELGILAR.joinToString("  ·  ") { "$it ${j[it] ?: 0}" })
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        o.kunlar.forEach { k ->
                            val b = kn[k.kun.toString()]
                            TabelHujayra(k, haftaNomi(t, k.hafta), b, k.turi(x.grafik) == "ish", yop) { set(x.kadrId, kn.toMutableMap().also { m -> val n = tabelKeyingi(b); if (n == null) m.remove(k.kun.toString()) else m[k.kun.toString()] = n }) }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TabelHujayra(k: KadrKun, hafta: String, belgi: String?, ish: Boolean, yopiq: Boolean, onClick: () -> Unit) {
    val (fg, bg) = belgiRang(belgi, ish)
    Column(
        Modifier.width(38.dp).heightIn(min = 44.dp).background(bg, Q.shape.small).border(BorderStroke(1.dp, if (belgi != null) androidx.compose.ui.graphics.Color.Transparent else Q.colors.border), Q.shape.small)
            .clickable(enabled = !yopiq, onClick = onClick),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text(k.kun.toString(), style = Q.type.labelSmall, color = Q.colors.textMute)
        Text(hafta, style = Q.type.labelSmall, color = Q.colors.textMute)
        Text(belgi ?: if (ish) "·" else "", style = Q.type.labelLarge, color = fg, fontWeight = FontWeight.SemiBold)
    }
}

// ---------------------------------------------------------------- KPI paneli

@Composable
private fun KKpiPanel(ctx: KadrContext) {
    var oy by remember { mutableStateOf(ctx.bugunOy()) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OyTanlov(ctx, oy) { oy = it }
        Yukla(ctx, oy to ctx.api.kompaniyaId, { ctx.api.kpi(oy) }) { kpi, _ -> KpiMazmun(ctx, kpi) }
    }
}

private fun mezonNomi(t: (String) -> String, m: KadrMezon) = when (m) { KadrMezon.KPI -> t("F2 KPI bonusi"); KadrMezon.F2 -> t("F2 hajmi (summa)"); KadrMezon.HISOBLANGAN -> t("Hisoblangan ish haqi") }

@Composable
private fun KpiMazmun(ctx: KadrContext, kpi: KadrKpi) {
    val t = ctx.t
    var mezon by remember { mutableStateOf(KadrMezon.KPI) }
    var ochiq by remember { mutableStateOf<Long?>(null) }
    val jami = remember(kpi) { kadrJamlari(kpi.qatorlar) }
    val royxat = remember(kpi, mezon) { kadrReyting(kpi.qatorlar, mezon) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sarlavha(t("KPI paneli"), t("Qiymatlar serverdan: ilova hech narsani o‘zi hisoblamaydi. Noma’lum qiymat «—» bilan ko‘rsatiladi."))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QKv(t("Tasdiqlangan F2 (biriktirilgan)"), som(jami.f2Summa)); QKv(t("F2 KPI bonuslari"), som(jami.kpi))
            QKv(t("Qo‘lda bonuslar"), som(jami.bonus)); QKv(t("Jarimalar"), som(jami.jarima)); QKv(t("Hisoblangan jami"), som(jami.hisoblangan))
        }
        if (jami.toliqEmas > 0) QNote(t("{n} xodimning hisobi to‘liq emas (noma’lum qismlar jamiga kirmagan).").replace("{n}", jami.toliqEmas.toString()), tone = QTone.Warn)
        QSelect(mezon, KadrMezon.entries, { mezonNomi(t, it) }, { mezon = it }, title = t("Reyting mezoni"), fill = true)
        if (royxat.isEmpty()) QHint(t("Ma’lumot yo‘q."))
        royxat.forEachIndexed { i, q ->
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().clickable { ochiq = if (ochiq == q.kadrId) null else q.kadrId }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${i + 1}. ${q.ism}", style = Q.type.titleSmall, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                        q.rol?.let { QChip(it) }
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        QKv(t("F2 hajmi"), som(q.f2Summa)); QKv(t("F2 aktlar"), q.f2Soni.toString() + if (q.f2NomalumSoni > 0) " (${q.f2NomalumSoni}?)" else "")
                        QKv(t("KPI"), som(q.kpiF2)); QKv(t("Bonus"), som(q.bonus)); QKv(t("Jarima"), som(q.jarima)); QKv(t("Hisoblangan"), som(q.hisoblangan))
                    }
                    if (ochiq == q.kadrId) KpiBlok(ctx, q.kpi, q.kpiPulgaTasir)
                }
            }
        }
    }
}

@Composable
private fun KpiBlok(ctx: KadrContext, kpi: KadrKpiXulosa?, pulgaTasir: Boolean) {
    val t = ctx.t
    if (kpi == null || kpi.korsatkichlar.isEmpty()) { QHint(t("Bu rol uchun KPI ko‘rsatkichi belgilanmagan.")); return }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            QKv(t("KPI bali"), kpi.ball?.let { foizMatn(it) } ?: "—")
            QHint(if (kpi.ball == null) t("Ball hisoblash uchun ma’lumot yoki maqsad yetarli emas.") else t("Ma’lumoti bor ko‘rsatkichlar ulushi: {n}%").replace("{n}", foizMatn(kpi.qamrov)))
        }
        kpi.korsatkichlar.forEach { k ->
            Column(Modifier.fillMaxWidth().padding(vertical = 2.dp)) {
                Text(t(KPI_NOMI[k.kod] ?: k.kod), style = Q.type.bodyMedium, color = Q.colors.text)
                val qiymat = if (k.qiymat == null) "—" else if (k.birlik == "som") som(k.qiymat) else if (k.birlik == "%") foizMatn(k.qiymat) + "%" else foizMatn(k.qiymat)
                val maqsad = if (k.maqsad == null) "—" else if (k.birlik == "%") foizMatn(k.maqsad) + "%" else foizMatn(k.maqsad)
                QHint(t("Qiymat") + ": $qiymat · " + t("Maqsad") + ": $maqsad · " + t("Og‘irlik, %") + ": ${foizMatn(k.ogirlik)} · " + t("Ball") + ": ${k.ball?.let { foizMatn(it) } ?: "—"}")
            }
        }
        QHint(if (pulgaTasir) t("KPI ish haqiga ta’sir qiladi (F2 foizli bonus).") else t("KPI hozircha faqat ko‘rsatiladi: ish haqiga ta’sir qilmaydi."))
    }
}

// ---------------------------------------------------------------- Kalendar va tatil

@Composable
private fun KKalendar(ctx: KadrContext) {
    var oy by remember { mutableStateOf(ctx.bugunOy()) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OyTanlov(ctx, oy) { oy = it }
        Yukla(ctx, oy to ctx.api.kompaniyaId, { loadOyVaXodim(ctx.api, oy) }) { (xod, o), reload -> KalendarMazmun(ctx, oy, xod, o, reload) }
    }
}

private val KUN_TURLARI = listOf("", "bayram", "dam", "ish")

@Composable
private fun KalendarMazmun(ctx: KadrContext, oy: String, xod: KadrXodimlar, o: KadrOy, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KadrAmal() }
    val tamal = remember { KadrAmal() }
    var tahrir by remember(o) { mutableStateOf<Map<String, Pair<String, String>>>(emptyMap()) }
    fun istisno(sana: String): Pair<String, String> = tahrir[sana] ?: o.istisnolar.firstOrNull { it.first == sana }?.let { it.second to it.third.orEmpty() } ?: ("" to "")
    var kadr by remember { mutableStateOf<Long?>(null) }
    var tur by remember { mutableStateOf("otpusk") }
    var dan by remember { mutableStateOf("") }
    var gacha by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    val tatilTayyor = kadr != null && kadrSanaYaroqli(dan.trim()) && (gacha.isBlank() || kadrSanaYaroqli(gacha.trim()))
    val yil = oy.substring(0, 4)

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sarlavha(t("Ish kalendari"), t("Bayramlar ma’lumot sifatida saqlanadi va tahrirlanadi. Hayit va hukumat qarori bilan ko‘chirilgan kunlarni qo‘lda belgilang (bayram / dam / ko‘chirilgan ish kuni)."))
        QHint(t("Oylik norma: 5 kunlik {a} kun / {b} soat; 6 kunlik {c} kun / {e} soat").replace("{a}", son(o.norma5.kun)).replace("{b}", o.norma5.soat?.let { foizMatn(it) } ?: "—").replace("{c}", son(o.norma6.kun)).replace("{e}", o.norma6.soat?.let { foizMatn(it) } ?: "—"))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Standart bayramlarni qo‘shish ({yil})").replace("{yil}", yil), {
                amal.bajar(scope, ctx, { t("Standart bayramlar kalendarga yozildi") }, { ctx.api.kalendarKunlar(kadrBayramlarYil(yil.toInt()).map { (s, nom) -> Triple(s, "bayram", nom) }) }, { reload() })
            }, loading = amal.busy)
            QButton(t("Saqlash") + if (tahrir.isNotEmpty()) " (${tahrir.size})" else "", {
                amal.bajar(scope, ctx, { t("Kalendar saqlandi") }, { ctx.api.kalendarKunlar(tahrir.map { (s, v) -> Triple(s, v.first.ifBlank { null }, v.second.ifBlank { null }) }) }, { tahrir = emptyMap(); reload() })
            }, kind = QButtonKind.Primary, enabled = tahrir.isNotEmpty(), loading = amal.busy)
            if (tahrir.isNotEmpty()) QButton(t("Bekor qilish"), { tahrir = emptyMap() }, kind = QButtonKind.Ghost)
        }
        AmalXabar(amal)
        o.kunlar.forEach { k ->
            val v = istisno(k.sana)
            val dam = k.tur5 != "ish" && k.tur6 != "ish"
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(k.sana + " · " + haftaNomi(t, k.hafta), style = Q.type.titleSmall, color = if (dam) Q.colors.textMute else Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                        QChip("5: " + t(KUN_TUR_NOMI[k.tur5] ?: k.tur5)); QChip("6: " + t(KUN_TUR_NOMI[k.tur6] ?: k.tur6))
                    }
                    QSelect(v.first, KUN_TURLARI, { if (it.isEmpty()) t("— standart —") else t(KUN_TUR_NOMI[it] ?: it) }, { n -> tahrir = tahrir + (k.sana to (n to v.second)) }, title = t("Istisno"), fill = true)
                    QInput(v.second, { n -> tahrir = tahrir + (k.sana to (v.first to n)) }, Modifier.fillMaxWidth(), label = t("Izoh"))
                }
            }
        }

        Sarlavha(t("Tatil va otgul rejasi"))
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QSelect(kadr, xod.hrXodimlar.map { it.kadrId }, { xod.nom(it) }, { kadr = it }, title = t("Xodim"), placeholder = t("— xodim —"), fill = true)
                QSelect(tur, listOf("otpusk", "otgul", "kasal"), { t(TATIL_TUR_NOMI[it] ?: it) }, { tur = it }, title = t("Turi"), fill = true)
                QInput(dan, { dan = it }, Modifier.fillMaxWidth(), label = t("Dan"), placeholder = "2026-01-31")
                QInput(gacha, { gacha = it }, Modifier.fillMaxWidth(), label = t("Gacha"), placeholder = "2026-01-31")
                QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"))
                QButton(t("Rejalash"), {
                    val id = kadr ?: return@QButton
                    tamal.bajar(scope, ctx, { t("Tatil rejalandi") }, { ctx.api.tatilYangi(id, tur, dan.trim(), gacha.trim().ifBlank { dan.trim() }, izoh.ifBlank { null }) }, { dan = ""; gacha = ""; izoh = ""; reload() })
                }, kind = QButtonKind.Primary, enabled = tatilTayyor, loading = tamal.busy)
            }
        }
        AmalXabar(tamal)
        if (o.tatillar.isEmpty()) QHint(t("Bu oyda tatil rejalashtirilmagan."))
        o.tatillar.forEach { x ->
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(xod.nom(x.kadrId), style = Q.type.titleSmall, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                        QChip(t(TATIL_TUR_NOMI[x.tur] ?: x.tur)); QChip(if (x.holat == "tasdiqlangan") t("Tasdiqlangan") else t("Reja"), tone = if (x.holat == "tasdiqlangan") QTone.Ok else QTone.Neutral)
                    }
                    QHint(x.dan + " – " + x.gacha + (x.izoh?.let { " · $it" } ?: ""))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (x.holat != "tasdiqlangan") QButton(t("Tasdiqlash"), { tamal.bajar(scope, ctx, { t("Tatil yangilandi") }, { ctx.api.tatilHolat(x, "tasdiqlangan") }, { reload() }) }, loading = tamal.busy)
                        QButton(t("Bekor qilish"), { tamal.bajar(scope, ctx, { t("Tatil yangilandi") }, { ctx.api.tatilHolat(x, "bekor") }, { reload() }) }, kind = QButtonKind.Ghost, enabled = !tamal.busy)
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------- Sozlamalar (stavkalar, KPI sxemalari, KPI qoidalari)

private suspend fun loadXodimQoida(api: KadrApi): KOut<Pair<KadrXodimlar, KadrQoida?>> {
    val x = api.xodimlar()
    if (x is KOut.Fail) return x
    // The rules block is optional on the site too: a refusal there does not hide the rates and schemes.
    val q = (api.qoida() as? KOut.Ok)?.v
    return KOut.Ok((x as KOut.Ok).v to q)
}

private fun sonMatn(v: Double?): String = if (v == null) "" else foizMatn(v)

@Composable
private fun KSozlama(ctx: KadrContext) {
    Yukla(ctx, ctx.api.kompaniyaId, { loadXodimQoida(ctx.api) }) { (xod, qoida), reload -> SozlamaMazmun(ctx, xod, qoida, reload) }
}

@Composable
private fun SozlamaMazmun(ctx: KadrContext, xod: KadrXodimlar, qoida: KadrQoida?, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KadrAmal() }
    val z = xod.sozlama
    var ndfl by remember(z) { mutableStateOf(sonMatn(z?.ndflFoiz)) }
    var inps by remember(z) { mutableStateOf(sonMatn(z?.inpsFoiz)) }
    var soat by remember(z) { mutableStateOf(z?.kunSoat?.let { foizMatn(it) } ?: "8") }
    var nom by remember { mutableStateOf("") }
    var foiz by remember { mutableStateOf("") }
    var baza by remember { mutableStateOf("ustamasiz") }
    var rejim by remember { mutableStateOf("obyekt") }
    val dec = KeyboardOptions(keyboardType = KeyboardType.Decimal)

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AmalXabar(amal)
        Sarlavha(t("Ushlanma stavkalari"), t("Stavkalar kodda qattiq yozilmagan: kiritmaguncha ushlanma va «sof» ish haqi noma’lum (NULL) bo‘lib qoladi."))
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QInput(ndfl, { ndfl = it }, Modifier.fillMaxWidth(), label = t("NDFL, %"), keyboardOptions = dec)
                QInput(inps, { inps = it }, Modifier.fillMaxWidth(), label = t("INPS, %"), keyboardOptions = dec)
                QInput(soat, { soat = it }, Modifier.fillMaxWidth(), label = t("Ish kuni, soat"), keyboardOptions = dec)
                QButton(t("Saqlash"), { amal.bajar(scope, ctx, { t("Stavkalar saqlandi") }, { ctx.api.stavkalar(kadrSon(ndfl), kadrSon(inps), kadrSon(soat) ?: 8.0) }, { reload() }) }, kind = QButtonKind.Primary, loading = amal.busy)
            }
        }

        Sarlavha(t("KPI sxemalari (F2 bonus)"), t("Bonus = tasdiqlangan F2 summasining X% i (oy ichida tasdiqlangan aktlar). Bog‘lash: biriktirilgan obyektlar bo‘yicha yoki akt muallifi bo‘yicha."))
        if (xod.sxemalar.isEmpty()) QHint(t("Sxema hali yo‘q."))
        xod.sxemalar.forEach { s ->
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(s.nom, style = Q.type.titleSmall, color = Q.colors.text)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        QKv(t("F2 bonus, %"), s.f2Foiz?.let { foizMatn(it) } ?: "—")
                        QKv(t("Summa bazasi"), if (s.f2Baza == "ustamali") t("Ustamali (ИТОГО-4)") else t("Ustamasiz"))
                        QKv(t("Bog‘lash"), if (s.f2Rejim == "muallif") t("Akt muallifi") else t("Biriktirilgan obyekt"))
                    }
                    QButton(if (s.faol) t("Faol") else t("Nofaol"), { amal.bajar(scope, ctx, { t("Sxema saqlandi") }, { ctx.api.sxemaFaol(s.id, !s.faol) }, { reload() }) }, enabled = !amal.busy)
                }
            }
        }
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QInput(nom, { nom = it }, Modifier.fillMaxWidth(), label = t("Nomi"))
                QInput(foiz, { foiz = it }, Modifier.fillMaxWidth(), label = t("F2 bonus, %"), keyboardOptions = dec)
                QSelect(baza, listOf("ustamasiz", "ustamali"), { if (it == "ustamali") t("Ustamali (ИТОГО-4)") else t("Ustamasiz") }, { baza = it }, title = t("Summa bazasi"), fill = true)
                QSelect(rejim, listOf("obyekt", "muallif"), { if (it == "muallif") t("Akt muallifi") else t("Biriktirilgan obyekt") }, { rejim = it }, title = t("Bog‘lash"), fill = true)
                QButton(t("Sxema qo‘shish"), {
                    amal.bajar(scope, ctx, { t("Sxema saqlandi") }, { ctx.api.sxemaYangi(nom.trim(), kadrSon(foiz), baza, rejim) }, { nom = ""; foiz = ""; baza = "ustamasiz"; rejim = "obyekt"; reload() })
                }, kind = QButtonKind.Primary, enabled = nom.isNotBlank(), loading = amal.busy)
            }
        }
        if (qoida != null) QoidaBlok(ctx, qoida, amal, reload)
    }
}

@Composable
private fun QoidaBlok(ctx: KadrContext, qoida: KadrQoida, amal: KadrAmal, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    var tahrir by remember(qoida) { mutableStateOf<Map<String, Pair<String, String>>>(emptyMap()) }
    val dec = KeyboardOptions(keyboardType = KeyboardType.Decimal)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Sarlavha(t("KPI: pulga ta’siri va qoidalar"))
        QHint(if (qoida.kpiPulgaTasir) t("KPI ish haqiga ta’sir qiladi.") else t("KPI faqat ko‘rsatiladi, ish haqiga ta’sir qilmaydi."))
        QButton(if (qoida.kpiPulgaTasir) t("KPI ni faqat ko‘rsatishga qaytarish") else t("KPI pulga ta’sir qilsin"), { amal.bajar(scope, ctx, { t("KPI sozlamasi saqlandi") }, { ctx.api.kpiPulga(!qoida.kpiPulgaTasir) }, { reload() }) }, loading = amal.busy)
        QHint(t("Har rol uchun ko‘rsatkichlar tizim ma’lumotlaridan o‘zi hisoblanadi. Maqsad bo‘sh bo‘lsa, faqat qiymat ko‘rsatiladi (ball hisoblanmaydi)."))
        qoida.roller.forEach { rol ->
            val qs = qoida.qoidalar.filter { it.rol == rol }
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(t(KADR_ROL_NOMI[rol] ?: rol), style = Q.type.titleSmall, color = Q.colors.text)
                        QChip(if (qs.firstOrNull()?.manba == "kompaniya") t("Kompaniya qoidasi") else t("Standart"))
                    }
                    qs.filter { it.korsatkich in KPI_NOMI }.forEach { q ->
                        val kalit = "$rol|${q.korsatkich}"
                        val e = tahrir[kalit] ?: (foizMatn(q.ogirlik) to sonMatn(q.maqsad))
                        Text(t(KPI_NOMI[q.korsatkich] ?: q.korsatkich), style = Q.type.bodyMedium, color = Q.colors.text)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            QInput(e.first, { n -> tahrir = tahrir + (kalit to (n to e.second)) }, Modifier.weight(1f), label = t("Og‘irlik, %"), keyboardOptions = dec)
                            QInput(e.second, { n -> tahrir = tahrir + (kalit to (e.first to n)) }, Modifier.weight(1f), label = t("Maqsad"), keyboardOptions = dec)
                        }
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        QButton(t("Saqlash"), {
                            val yuk = qs.map { q -> val e = tahrir["$rol|${q.korsatkich}"]; q.copy(ogirlik = e?.let { kadrSon(it.first) } ?: q.ogirlik, maqsad = if (e != null) kadrSon(e.second) else q.maqsad) }
                            amal.bajar(scope, ctx, { t("KPI qoidasi saqlandi") }, { ctx.api.kpiQoidalar(yuk) }, { tahrir = emptyMap(); reload() })
                        }, kind = QButtonKind.Primary, loading = amal.busy)
                        if (qs.firstOrNull()?.manba == "kompaniya") QButton(t("Standartga qaytarish"), { amal.bajar(scope, ctx, { t("KPI qoidasi saqlandi") }, { ctx.api.kpiQoidaSukut(rol) }, { tahrir = emptyMap(); reload() }) }, enabled = !amal.busy)
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------- Mening oyligim va KPI

@Composable
private fun KMen(ctx: KadrContext) {
    var oy by remember { mutableStateOf<String?>(null) }
    Yukla(ctx, oy to ctx.api.kompaniyaId, { ctx.api.men(oy) }) { m, _ -> MenMazmun(ctx, m, oy) { oy = it } }
}

@Composable
private fun MenMazmun(ctx: KadrContext, m: KadrMen, tanlangan: String?, onOy: (String) -> Unit) {
    val t = ctx.t
    val q = m.qator
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sarlavha(t("Mening oyligim va KPI"), t("Faqat o‘zingizning oyligingiz va KPI ingiz ko‘rinadi."))
        if (!m.bogLangan) { QNote(t("Siz xodimlar ro‘yxatiga ulanmagansiz. Kadrlar bo‘limiga murojaat qiling: sizni ro‘yxatga qo‘shib, hisobingizga ulaydi."), tone = QTone.Warn); return@Column }
        val oylar = m.oylar.ifEmpty { listOf(m.oy) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            QSelect(tanlangan ?: m.oy, oylar, { it }, onOy, title = t("Oy"))
            QChip(if (m.holat == "tasdiqlangan") t("Tasdiqlangan") else t("Taxminiy (hali tasdiqlanmagan)"), tone = if (m.holat == "tasdiqlangan") QTone.Ok else QTone.Neutral)
        }
        if (q == null) { QNote(t("Sizning HR kartangiz hali to‘ldirilmagan. Kadrlar bo‘limiga murojaat qiling.")); return@Column }
        QSumBlockLike(t("Qo‘lga (shu oy)"), som(q.qolga ?: q.sof))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QKv(t("Donabay (naryad)"), som(q.naryadSumma)); QKv(t("Jami daromad"), som(q.jamiDaromad))
            QKv(t("Ish turi"), t(KADR_ROL_NOMI[q.rol] ?: (q.rol ?: "—")) + " · " + t(KADR_BAZA_TURI_NOMI[q.bazaTuri] ?: (q.bazaTuri ?: "—")))
        }
        Sarlavha(t("Hisob-kitob"))
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                QKv(t("Baza (tabel bo‘yicha)"), som(q.baza))
                QHint(if (q.bazaTuri == "donabay") t("Donabay xodimda baza 0: pul naryad orqali.") else t("Ishlagan kun: {k} / norma {n}").replace("{k}", son(q.kunIshlagan)).replace("{n}", son(q.normaKun)))
                QKv(t("KPI bonusi"), som(q.kpiF2Qollandi))
                QHint(if (q.kpiPulgaTasir) t("F2 foizli bonus qo‘shildi.") else t("KPI hozircha ish haqiga qo‘shilmaydi."))
                QKv(t("Bonus"), som(q.bonus)); QKv(t("Jarima"), som(q.jarima)); QKv(t("Hisoblangan"), som(q.hisoblangan))
                QKv(t("NDFL"), som(q.ndfl)); QKv(t("INPS"), som(q.inps)); QKv(t("Qo‘lga (tabel bo‘yicha qism)"), som(q.sof))
                QKv(t("Donabay (naryad) - alohida to‘langan"), som(q.naryadSumma))
                if ((q.naryadSoni ?: 0) > 0) QHint(t("{n} ta naryad").replace("{n}", q.naryadSoni.toString()))
                if ((q.naryadKun ?: 0) > 0) QHint(t("Naryad davriga tushgan {n} kun tabel bo‘yicha qayta to‘lanmadi.").replace("{n}", q.naryadKun.toString()))
                q.ogohlantirish.forEach { QChip(t(KADR_OGOH_MATN[it] ?: it), tone = QTone.Warn) }
            }
        }
        Sarlavha(t("Mening KPI m"))
        KpiBlok(ctx, q.kpi, q.kpiPulgaTasir)
    }
}

@Composable
private fun QSumBlockLike(nom: String, qiymat: String) {
    QPanel { Column { Text(nom, style = Q.type.bodySmall, color = Q.colors.textMute); Text(qiymat, style = Q.type.headlineMedium, color = Q.colors.text) } }
}

// ---------------------------------------------------------------- Jarima va bonus

@Composable
private fun KTuzatma(ctx: KadrContext) {
    var oy by remember { mutableStateOf(ctx.bugunOy()) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OyTanlov(ctx, oy) { oy = it }
        Yukla(ctx, oy to ctx.api.kompaniyaId, { loadOyVaXodim(ctx.api, oy) }) { (xod, o), reload -> TuzatmaMazmun(ctx, oy, xod, o, reload) }
    }
}

private enum class Qaror { RAD, BEKOR }

@Composable
private fun TuzatmaMazmun(ctx: KadrContext, oy: String, xod: KadrXodimlar, o: KadrOy, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KadrAmal() }
    val qamal = remember { KadrAmal() }
    var kadr by remember { mutableStateOf<Long?>(null) }
    var tur by remember { mutableStateOf("jarima") }
    var sabab by remember { mutableStateOf("nuqson") }
    var obyekt by remember { mutableStateOf<Long?>(null) }
    var usul by remember { mutableStateOf("summa") }
    var qiymat by remember { mutableStateOf("") }
    var akt by remember { mutableStateOf("") }
    var sifat by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    var fayl by remember { mutableStateOf("") }
    var qarorIzoh by remember { mutableStateOf("") }
    var tasdiqSorov by remember { mutableStateOf<Pair<KadrTuzatma, Qaror>?>(null) }
    val v = kadrSon(qiymat)
    val tayyor = kadr != null && qiymat.isNotBlank() && v != null && !(tur == "jarima" && izoh.isBlank())

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sarlavha(t("Jarima yoki bonus kiritish"), t("Yozuv qoralama bo‘lib tushadi; ish haqiga faqat ish haqi huquqiga ega shaxs tasdiqlagandan keyin kiradi."))
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QSelect(kadr, xod.hrXodimlar.map { it.kadrId }, { xod.nom(it) }, { kadr = it }, title = t("Xodim"), placeholder = t("— xodim —"), fill = true)
                QSelect(tur, listOf("jarima", "bonus"), { if (it == "jarima") t("Jarima") else t("Bonus") }, { tur = it; sabab = if (it == "bonus") "ragbat" else "nuqson" }, title = t("Turi"), fill = true)
                QSelect(sabab, if (tur == "jarima") TUZATMA_JARIMA_SABAB else TUZATMA_BONUS_SABAB, { sababNomi(t, it) }, { sabab = it }, title = t("Sabab"), fill = true)
                QSelect(obyekt, listOf<Long?>(null) + xod.obyektlar.map { it.id }, { id -> xod.obyektlar.firstOrNull { it.id == id }?.nom ?: t("— yo‘q —") }, { obyekt = it }, title = t("Obyekt (ixtiyoriy)"), placeholder = t("— yo‘q —"), fill = true)
                QSelect(usul, listOf("summa", "foiz"), { if (it == "summa") t("Summa (so‘m)") else t("Bazadan foiz (%)") }, { usul = it }, title = t("Miqdor usuli"), fill = true)
                QInput(qiymat, { qiymat = it }, Modifier.fillMaxWidth(), label = if (usul == "summa") t("Summa (so‘m)") else t("Foiz (%)"), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
                QInput(akt, { akt = it }, Modifier.fillMaxWidth(), label = t("F2 akt ID (ixtiyoriy)"), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                QInput(sifat, { sifat = it }, Modifier.fillMaxWidth(), label = t("Sifat nazorati ID (ixtiyoriy)"), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = if (tur == "jarima") t("Sabab tavsifi (majburiy)") else t("Izoh"))
                QInput(fayl, { fayl = it }, Modifier.fillMaxWidth(), label = t("Dalil fayli (hujjat identifikatori, ixtiyoriy)"))
                // Faylni tanlab yuklash: hujjat id si yuqoridagi maydonga tushadi (saytdagi bilan bir xil `fayl_id`). Yuklash obyekt ostida bajariladi.
                KbFaylTugma(ctx.fayl, obyekt, KbTuri.HUJJAT, "Dalil faylini yuklash", if (fayl.isNotBlank()) 1 else 0, t, kamera = true) { fayl = it.toString() }
                QButton(t("Qoralama yaratish"), {
                    val id = kadr ?: return@QButton
                    amal.bajar(scope, ctx, { t("Qoralama yaratildi (tasdiq kutmoqda)") }, {
                        ctx.api.tuzatmaYarat(
                            oy, id, tur, if (tur == "bonus" && sabab == "nuqson") "ragbat" else sabab, izoh.ifBlank { null },
                            if (usul == "summa") v else null, if (usul == "foiz") v else null, obyekt, akt.trim().toLongOrNull(), sifat.trim().toLongOrNull(), fayl.trim().ifBlank { null },
                        )
                    }, { izoh = ""; qiymat = ""; akt = ""; sifat = ""; fayl = ""; reload() })
                }, kind = QButtonKind.Primary, enabled = tayyor, loading = amal.busy)
                AmalXabar(amal)
            }
        }
        Sarlavha(t("Shu oydagi jarima va bonuslar"))
        QInput(qarorIzoh, { qarorIzoh = it }, Modifier.fillMaxWidth(), label = t("Qaror izohi (ixtiyoriy)"))
        AmalXabar(qamal)
        if (o.tuzatmalar.isEmpty()) QHint(t("Bu oyda jarima yoki bonus yo‘q."))
        o.tuzatmalar.forEach { x ->
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(xod.nom(x.kadrId), style = Q.type.titleSmall, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                        QChip(if (x.tur == "jarima") t("Jarima") else t("Bonus"), tone = if (x.tur == "jarima") QTone.Danger else QTone.Ok)
                        QChip(holatNomi(t, x.holat), tone = if (x.holat == "tasdiqlangan") QTone.Ok else if (x.holat == "qoralama") QTone.Warn else QTone.Neutral)
                    }
                    QKv(sababNomi(t, x.sabab), if (x.summa != null) som(x.summa) else if (x.foiz != null) foizMatn(x.foiz) + "%" else "—")
                    val qo = listOfNotNull(x.izoh, x.aktId?.let { "F2 #$it" }, x.sifatId?.let { t("sifat") + " #$it" }).joinToString(" · ")
                    if (qo.isNotBlank()) QHint(qo)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (x.holat == "qoralama") {
                            QButton(t("Tasdiqlash"), { qamal.bajar(scope, ctx, { t("Tasdiqlandi") }, { ctx.api.tuzatmaQaror(x, "tasdiqlangan", qarorIzoh.ifBlank { null }) }, { reload() }) }, loading = qamal.busy)
                            QButton(t("Rad etish"), { tasdiqSorov = x to Qaror.RAD }, kind = QButtonKind.Ghost, enabled = !qamal.busy)
                        }
                        if (x.holat == "qoralama" || x.holat == "tasdiqlangan") QButton(t("Bekor qilish"), { tasdiqSorov = x to Qaror.BEKOR }, kind = QButtonKind.Ghost, enabled = !qamal.busy)
                    }
                }
            }
        }
    }
    tasdiqSorov?.let { (x, q) ->
        QDialog(
            if (q == Qaror.RAD) t("Yozuv rad etilsinmi?") else t("Yozuv bekor qilinsinmi?"), { tasdiqSorov = null },
            confirm = if (q == Qaror.RAD) t("Rad etish") else t("Bekor qilish"), dismissText = t("Yo‘q"), danger = true,
            onConfirm = {
                tasdiqSorov = null
                if (q == Qaror.RAD) qamal.bajar(scope, ctx, { t("Rad etildi") }, { ctx.api.tuzatmaQaror(x, "rad", qarorIzoh.ifBlank { null }) }, { reload() })
                else qamal.bajar(scope, ctx, { t("Bekor qilindi") }, { ctx.api.tuzatmaBekor(x) }, { reload() })
            },
        ) { Text(xod.nom(x.kadrId) + " · " + sababNomi(t, x.sabab), style = Q.type.bodyMedium, color = Q.colors.text) }
    }
}

// ---------------------------------------------------------------- Ish haqi

private enum class OylikAmal(val kod: String) { HISOBLA("hisobla"), TASDIQLA("tasdiqla"), QAYTAR("qaytar") }

@Composable
private fun KIshHaqi(ctx: KadrContext) {
    var oy by remember { mutableStateOf(ctx.bugunOy()) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OyTanlov(ctx, oy) { oy = it }
        Yukla(ctx, oy to ctx.api.kompaniyaId, { ctx.api.kpi(oy) }) { kpi, reload -> IshHaqiMazmun(ctx, oy, kpi, reload) }
    }
}

@Composable
private fun IshHaqiMazmun(ctx: KadrContext, oy: String, kpi: KadrKpi, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KadrAmal() }
    var ochiq by remember { mutableStateOf<Long?>(null) }
    var sorov by remember { mutableStateOf<OylikAmal?>(null) }
    val jami = remember(kpi) { kadrJamlari(kpi.qatorlar) }

    fun bajar(a: OylikAmal) {
        amal.bajar(scope, ctx, { r: KadrOylikNatija ->
            val m = when (a) { OylikAmal.HISOBLA -> t("Qoralama hisoblandi"); OylikAmal.TASDIQLA -> t("Tasdiqlandi"); OylikAmal.QAYTAR -> t("Qoralamaga qaytarildi") }
            if (r.radEtilgan > 0) m + ". " + t("{n} xodim tasdiqlanmadi (hisob to‘liq emas yoki provodka yozilgan)").replace("{n}", r.radEtilgan.toString()) else m
        }, { ctx.api.oylik(oy, a.kod) }, { reload() })
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Sarlavha(t("Ish haqi"), t("Hisob-kitobni server qiladi: «Hisoblash» uni ishga tushiradi, natija shu yerda ko‘rinadi."))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QButton(t("Hisoblash (qoralama)"), { bajar(OylikAmal.HISOBLA) }, kind = QButtonKind.Primary, loading = amal.busy)
            QButton(t("Tasdiqlash"), { sorov = OylikAmal.TASDIQLA }, enabled = !amal.busy && kpi.qatorlar.isNotEmpty())
            QButton(t("Qaytarish"), { sorov = OylikAmal.QAYTAR }, enabled = !amal.busy && kpi.tasdiqlanganSoni > 0)
            val hujjat = ctx.hujjat
            if (hujjat != null) KadrVedomostTugma(ctx, hujjat, oy, kpi) else KadrVedomostSayt(ctx)
        }
        QHint(t("Tasdiqlash faqat to‘liq (noma’lum qismsiz) hisob uchun. Buxgalteriya provodkasi keyingi bosqichda ulanadi."))
        QHint(t("Donabay (naryad) puli naryad orqali alohida to‘langan: u ish haqiga qayta qo‘shilmaydi, naryad kunlari tabel bo‘yicha ikkinchi marta to‘lanmaydi."))
        AmalXabar(amal)
        if (kpi.qatorlar.isEmpty()) QHint(t("HR kartasi to‘ldirilgan xodim yo‘q."))
        kpi.qatorlar.forEach { q ->
            val h = kpi.saqlanganOf(q.kadrId)
            QPanel {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth().clickable { ochiq = if (ochiq == q.kadrId) null else q.kadrId }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(q.ism, style = Q.type.titleSmall, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                        QChip(if (h == null) t("Hisoblanmagan") else if (h.holat == "tasdiqlangan") t("Tasdiqlangan") else t("Qoralama"), tone = if (h?.holat == "tasdiqlangan") QTone.Ok else QTone.Neutral)
                    }
                    if (q.ogohlantirish.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        q.ogohlantirish.forEach { QChip(t(KADR_OGOH_MATN[it] ?: it), tone = QTone.Warn) }
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        QKv(t("Norma"), son(q.normaKun)); QKv(t("Ishlagan"), son(q.kunIshlagan)); QKv(t("Baza"), som(q.baza)); QKv(t("Donabay (naryad)"), som(q.naryadSumma))
                        QKv(t("KPI (F2)"), som(q.kpiF2)); QKv(t("Bonus"), som(q.bonus)); QKv(t("Jarima"), som(q.jarima)); QKv(t("Hisoblangan"), som(q.hisoblangan))
                        QKv(t("NDFL"), som(q.ndfl)); QKv(t("INPS"), som(q.inps)); QKv(t("Qo‘lga"), som(q.sof))
                    }
                    if (ochiq == q.kadrId) IshHaqiTafsilot(ctx, q)
                }
            }
        }
        if (kpi.qatorlar.isNotEmpty()) QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(t("Jami") + " (${jami.soni})", style = Q.type.titleSmall, color = Q.colors.text)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    QKv(t("Baza"), som(jami.baza)); QKv(t("Donabay (naryad)"), som(jami.naryad)); QKv(t("KPI (F2)"), som(jami.kpi)); QKv(t("Bonus"), som(jami.bonus)); QKv(t("Jarima"), som(jami.jarima))
                    QKv(t("Hisoblangan"), som(jami.hisoblangan)); QKv(t("NDFL"), som(jami.ndfl)); QKv(t("INPS"), som(jami.inps)); QKv(t("Qo‘lga"), som(jami.sof))
                }
                if (jami.nomalumHisoblangan > 0) QHint(t("Noma’lum: {n}").replace("{n}", jami.nomalumHisoblangan.toString()))
            }
        }
    }
    sorov?.let { a ->
        QDialog(
            if (a == OylikAmal.TASDIQLA) t("Ish haqi tasdiqlansinmi?") else t("Tasdiqlangan ish haqi qoralamaga qaytarilsinmi?"), { sorov = null },
            confirm = if (a == OylikAmal.TASDIQLA) t("Tasdiqlash") else t("Qaytarish"), dismissText = t("Yo‘q"), danger = a == OylikAmal.QAYTAR,
            onConfirm = { sorov = null; bajar(a) },
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(ctx.kompaniyaNom + " · " + oy, style = Q.type.bodyMedium, color = Q.colors.text)
                QHint(t("Server buni PIN yoki barmoq izi bilan qayta tasdiqlashni so‘rashi mumkin."))
            }
        }
    }
}

@Composable
private fun IshHaqiTafsilot(ctx: KadrContext, q: KadrKpiQator) {
    val t = ctx.t
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        QHint(
            (if (q.sxema != null) t("Sxema: {nom}, F2 bonus {foiz}% ({baza})").replace("{nom}", q.sxema).replace("{foiz}", q.f2Foiz?.let { foizMatn(it) } ?: "—").replace("{baza}", if (q.f2Baza == "ustamali") t("ustamali") else t("ustamasiz"))
            else t("KPI sxemasi biriktirilmagan.")) + " · " +
                t("Tabel: keldi {k}, kelmadi {n}, otpusk {o}, kasal {b}, otgul {d}").replace("{k}", son(q.kunIshlagan)).replace("{n}", son(q.kunKelmadi)).replace("{o}", son(q.kunOtpusk)).replace("{b}", son(q.kunKasal)).replace("{d}", son(q.kunOtgul)),
        )
        q.aktlar.forEach { a ->
            QHint((a.raqam ?: "#${a.aktId}") + " · " + a.obyekt + " · " + a.sana + " · " + t("Summa") + " " + som(a.summa) + " · " + t("Ulush, %") + " " + foizMatn(a.ulush) + " · " + t("KPI") + " " + som(a.kpi))
        }
        if ((q.naryadKun ?: 0) > 0) QHint(t("Naryad davriga tushgan {n} kun tabel bo‘yicha qayta to‘lanmadi.").replace("{n}", q.naryadKun.toString()))
        KpiBlok(ctx, q.kpi, q.kpiPulgaTasir)
        q.tuzatmalar.forEach { x ->
            QHint((if (x.tur == "jarima") t("Jarima") else t("Bonus")) + ": " + sababNomi(t, x.sabab) + " — " + som(x.summa) + (x.foiz?.let { " (${foizMatn(it)}%)" } ?: "") + (x.izoh?.let { " $it" } ?: ""))
        }
    }
}
