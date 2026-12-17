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
)

/** The sections of the Kadrlar group that live next to Xodimlar: code -> site tab label. */
val KADR_BOLIMLAR: List<Pair<String, String>> = listOf("tabel" to "Tabel", "kpi" to "KPI paneli", "tuzatma" to "Jarima va bonus", "oylik" to "Ish haqi")

@Composable
fun KadrBolimi(kod: String, ctx: KadrContext) {
    when (kod) {
        "tabel" -> KTabel(ctx)
        "kpi" -> KKpiPanel(ctx)
        "tuzatma" -> KTuzatma(ctx)
        "oylik" -> KIshHaqi(ctx)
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
                QButton(t("Qoralama yaratish"), {
                    val id = kadr ?: return@QButton
                    amal.bajar(scope, ctx, { t("Qoralama yaratildi (tasdiq kutmoqda)") }, {
                        ctx.api.tuzatmaYarat(
                            oy, id, tur, if (tur == "bonus" && sabab == "nuqson") "ragbat" else sabab, izoh.ifBlank { null },
                            if (usul == "summa") v else null, if (usul == "foiz") v else null, obyekt, akt.trim().toLongOrNull(), sifat.trim().toLongOrNull(), null,
                        )
                    }, { izoh = ""; qiymat = ""; akt = ""; sifat = ""; reload() })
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
            ctx.openWeb?.let { QButton(t("Excel vedomost (saytda)"), it, kind = QButtonKind.Ghost) }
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
