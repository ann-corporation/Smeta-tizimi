package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTable
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.components.isoToDisplay
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str
import uz.anncorp.qurai.ui.theme.Q
import kotlin.math.abs
import kotlin.math.roundToLong

/*
 * Customer cabinet: row volumes and the on-screen akt-sverka (site: admin/zakazchik/QatorHajmlari.tsx, AktSverka.tsx, pul-holati.ts). Read only:
 *   GET /api/tomon?bolim=hajm|sverka|bugun
 * Volumes carry no price and no sum. A column the contractor did not open is null («—») and its reason is written above the list.
 */

/** [qarz] is the server's figure (accepted F-2 or Forma-3 minus paid, with VAT); a negative one is an advance, not a debt. [asosQabul]: the basis is the accepted acts. */
data class ZkObyekt(
    val aloqaId: Long, val obyektId: Long, val obyektNom: String, val qarshiNom: String, val shartnomaRaqam: String?, val qarz: Double?, val tolangan: Double?, val asosQabul: Boolean,
) {
    /** Client arithmetic of the site (`pulHolati`): basis = debt + paid. */
    val asos: Double? get() = qarz?.let { if (tolangan == null) it else zkYaxlit(it + tolangan) }
}

data class ZkHajmQator(
    val qatorId: Long, val kod: String?, val nom: String, val birlik: String?, val bolim: String?, val smeta: Double?, val oldingi: Double?, val joriy: Double?, val fakt: Double?,
    /** Evidence sent to the customer: number of АОСР and the kinds of remarks. */
    val aosr: Int, val murojaatlar: List<String>,
)
data class ZkHajm(
    val smetaOchiq: Boolean, val f2Ochiq: Boolean, val jami: Int, val boshlangan: Int?, val tugagan: Int?, val joriyAkt: String?, val joriyOy: String?, val qatorlar: List<ZkHajmQator>,
)

data class ZkAkt(val aktId: Long, val raqam: String?, val oy: String?, val obyektNom: String, val qqsBilan: Double?, val holat: String?)
data class ZkTolov(val sana: String?, val summa: Double?, val raqam: String?)
/** A null list = the contractor did not open that part (an empty one = nothing was written). */
data class ZkSverka(val pudratchi: String?, val pudratchiInn: String?, val buyurtmachi: String?, val buyurtmachiInn: String?, val aktlar: List<ZkAkt>?, val tolovlar: List<ZkTolov>?, val forma3: List<ZkTolov>?)

private fun zkYaxlit(v: Double): Double = (abs(v) * 100).roundToLong() / 100.0 * (if (v < 0) -1 else 1)

/** Sum of the known values; all unknown = null, not 0 (site `nullJami`). */
fun zkJami(q: List<Double?>): Double? = q.filterNotNull().let { if (it.isEmpty()) null else zkYaxlit(it.sum()) }

const val ZK_SAHIFA = 200

class ZakazchikHajmApi(private val tr: KTransport, val kompaniyaId: Long) {
    private fun yol(bolim: String, q: String = "") = "/api/tomon?bolim=$bolim&kompaniya_id=$kompaniyaId$q"
    private fun JsonObject.ichi(): JsonObject = this["natija"].obj() ?: this

    /** The objects opened to this customer, with the balance the «Bugun» page shows. */
    suspend fun obyektlar(): KOut<List<ZkObyekt>> = tr.call(yol("bugun"), "GET", null).out { o ->
        (o.ichi()["obyektlar"].arr() ?: return@out null).mapNotNull { e ->
            val x = e.obj() ?: return@mapNotNull null
            val f2 = x["f2"].obj()
            ZkObyekt(
                x["aloqa_id"].lng() ?: return@mapNotNull null, x["obyekt_id"].lng() ?: return@mapNotNull null, x["obyekt_nom"].str().orEmpty(), x["qarshi_nom"].str().orEmpty(),
                x["shartnoma_raqam"].str(), x["qarz"].dbl(), x["tolangan"].obj()?.get("summa").dbl(), f2 != null && ("qabul_qqs" in f2 || f2["qabul_belgisiz"].bool() == true),
            )
        }
    }

    suspend fun hajm(o: ZkObyekt, offset: Int): KOut<ZkHajm> =
        tr.call(yol("hajm", "&aloqa_id=${o.aloqaId}&obyekt_id=${o.obyektId}&limit=$ZK_SAHIFA&offset=$offset"), "GET", null).out { r ->
            val d = r.ichi()
            val ruxsat = d["ruxsat"].obj() ?: return@out null
            val x = d["xulosa"].obj() ?: return@out null
            val akt = d["joriy_akt"].obj()
            ZkHajm(
                ruxsat["smeta"].bool() == true, ruxsat["f2"].bool() == true, x["jami"].lng()?.toInt() ?: return@out null, x["boshlangan"].lng()?.toInt(), x["tugagan"].lng()?.toInt(),
                akt?.get("raqam").str() ?: akt?.get("akt_id").str(), akt?.get("oy").str()?.take(7),
                (d["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
                    val q = e.obj() ?: return@mapNotNull null
                    ZkHajmQator(
                        q["qator_id"].lng() ?: return@mapNotNull null, q["kod"].str(), q["nom"].str().orEmpty(), q["birlik"].str(), q["bolim"].str(),
                        q["smeta_hajm"].dbl(), q["oldingi_hajm"].dbl(), q["joriy_hajm"].dbl(), q["fakt_hajm"].dbl(),
                        q["aosr"].arr()?.size ?: 0, q["murojaat"].arr()?.mapNotNull { it.obj()?.get("turi").str() }.orEmpty(),
                    )
                },
            )
        }

    suspend fun sverka(o: ZkObyekt): KOut<ZkSverka> = tr.call(yol("sverka", "&aloqa_id=${o.aloqaId}&obyekt_id=${o.obyektId}"), "GET", null).out { r ->
        val d = r.ichi()
        val p = d["pudratchi"].obj() ?: return@out null
        val b = d["buyurtmachi"].obj() ?: return@out null
        fun tolov(k: String): List<ZkTolov>? = d[k].arr()?.mapNotNull { it.obj() }?.map { x -> ZkTolov(x["sana"].str(), x["summa"].dbl(), x["raqam"].str()) }
        ZkSverka(
            p["nom"].str(), p["inn"].str(), b["nom"].str(), b["inn"].str(),
            d["aktlar"].arr()?.mapNotNull { e ->
                val x = e.obj() ?: return@mapNotNull null
                ZkAkt(x["akt_id"].lng() ?: return@mapNotNull null, x["raqam"].str(), x["oy"].str()?.take(7), x["obyekt_nom"].str().orEmpty(), x["qqs_bilan"].dbl(), x["taqdim_holat"].str())
            },
            tolov("tolovlar"), tolov("forma3"),
        )
    }
}

/** Server text of a failed read (the shared code table has another text for `TOPILMADI`, so the code is dropped); [yoq] = the function is not on the server yet. */
private fun <T> KOut<T>.zkMatn(t: (String) -> String, yoq: String): KOut<T> =
    if (this is KOut.Fail && kind == KFail.OTHER) copy(code = null, message = if (code == "FUNKSIYA_YOQ") t(yoq) else message?.let(t)) else this

private val ZK_BOLIM = listOf("kabinet" to "Kabinet", "hajm" to "Ish hajmlari", "sverka" to "Akt-sverka")

/** Customer cabinet with the two sections above it; without a transport ([KbContext.tr] = null) only the cabinet itself. */
@Composable
internal fun ZakazchikToliq(ctx: KbContext) {
    val tr = ctx.tr
    if (tr == null) ZakazchikEkran(ctx)
    else {
        var bolim by rememberSaveable { mutableStateOf("kabinet") }
        val api = remember(ctx) { ZakazchikHajmApi(tr, ctx.api.kompaniyaId) }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            QTabs(ZK_BOLIM, ZK_BOLIM.first { it.first == bolim }, { ctx.t(it.second) }, { bolim = it.first })
            if (bolim == "kabinet") ZakazchikEkran(ctx) else ZkObyektli(ctx, api, bolim == "hajm")
        }
    }
}

@Composable
internal fun ZkObyektli(ctx: KbContext, api: ZakazchikHajmApi, hajm: Boolean) {
    val t = ctx.t
    KbYukla(ctx, "zk-obyektlar", { api.obyektlar() }) { royxat, _ ->
        var tanlov by remember(royxat) { mutableStateOf(royxat.firstOrNull()) }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            val o = tanlov
            if (o == null) QHint(t("Sizga ochilgan obyekt yo‘q."))
            else {
                QSelect(o, royxat, { it.obyektNom + " — " + it.qarshiNom }, { tanlov = it }, title = t("Obyekt"), fill = !Q.layout.wide, minWidth = 320)
                key(o.aloqaId, o.obyektId) { if (hajm) ZkHajmBolim(ctx, api, o) else ZkSverkaBolim(ctx, api, o) }
            }
        }
    }
}

// ---------------------------------------------------------------- volumes

private fun zkHajmXulosasi(d: ZkHajm, t: (String) -> String): String {
    val b = d.boshlangan ?: return t("Bajarilish ko‘rinmaydi: pudratchi sizga fakt hajmlarini ochmagan.")
    val g = d.tugagan
    val matn = if (g == null) t("{n} ta ishdan {b} tasi boshlangan (pudratchi hisoboti). Tugaganini bilish uchun smeta ochilmagan.")
        else t("{n} ta ishdan {b} tasi boshlangan, {g} tasi to‘liq bajarilgan (pudratchi hisoboti).").replace("{g}", g.toString())
    return matn.replace("{n}", d.jami.toString()).replace("{b}", b.toString())
}

private fun zkDalil(q: ZkHajmQator, t: (String) -> String): String {
    val remark = q.murojaatlar.groupingBy { if (it == "predpisaniya") "Predpisaniya" else if (it == "remark") "Remark" else "Murojaat" }.eachCount()
    return ((if (q.aosr > 0) listOf(t("АОСР") + ": " + q.aosr) else emptyList()) + remark.map { (nom, n) -> t(nom) + ": " + n }).joinToString(" · ").ifEmpty { "—" }
}

private fun zkHajmUstunlari(t: (String) -> String): List<QCol<ZkHajmQator>> = listOf(
    QCol(t("Ish"), 340.dp, sort = { it.nom }) { it.nom },
    QCol(t("Kod"), 110.dp, mono = true, sort = { it.kod }) { it.kod ?: "—" },
    QCol(t("Birlik"), 80.dp, sort = { it.birlik }) { it.birlik ?: "—" },
    QCol(t("Smeta hajmi"), 120.dp, numeric = true, sort = { it.smeta }) { kbPul(it.smeta) },
    QCol(t("Oldingi aktlar"), 120.dp, numeric = true, sort = { it.oldingi }) { kbPul(it.oldingi) },
    QCol(t("Joriy akt"), 120.dp, numeric = true, sort = { it.joriy }) { kbPul(it.joriy) },
    QCol(t("Pudratchi fakti"), 130.dp, numeric = true, sort = { it.fakt }) { kbPul(it.fakt) },
    QCol(t("Dalil"), 180.dp) { zkDalil(it, t) },
    QCol(t("Bo‘lim"), 200.dp, sort = { it.bolim }) { it.bolim ?: "—" },
)

@Composable
private fun ZkHajmBolim(ctx: KbContext, api: ZakazchikHajmApi, o: ZkObyekt) {
    val t = ctx.t
    val yoq = "Qator hajmlari serverda hali yoqilmagan (yangilanish kutilmoqda)."
    val scope = rememberCoroutineScope()
    KbYukla(ctx, o.obyektId, { api.hajm(o, 0).zkMatn(t, yoq) }) { d, _ ->
        var qoshimcha by remember(d) { mutableStateOf(emptyList<ZkHajmQator>()) }
        var band by remember(d) { mutableStateOf(false) }
        var xato by remember(d) { mutableStateOf<String?>(null) }
        var qidiruv by rememberSaveable { mutableStateOf("") }
        val hammasi = d.qatorlar + qoshimcha
        val s = qidiruv.trim()
        val korinadi = if (s.isEmpty()) hammasi else hammasi.filter { it.nom.contains(s, ignoreCase = true) || it.kod.orEmpty().contains(s, ignoreCase = true) }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(zkHajmXulosasi(d, t), style = Q.type.bodyMedium, color = Q.colors.text)
            if (!d.smetaOchiq) QHint(t("Smeta hajmi yopiq: pudratchi shartnoma ma’lumotini ochmagan."))
            if (!d.f2Ochiq) QHint(t("Akt hajmlari yopiq: pudratchi F2 ni ochmagan."))
            else if (d.joriyAkt == null) QHint(t("Sizga hali akt yuborilmagan."))
            else QHint(t("Joriy akt") + ": № " + d.joriyAkt + " (" + (d.joriyOy ?: "—") + ")")
            if (hammasi.isEmpty()) QHint(t("Smetada ish qatori yo‘q"))
            else {
                QSearchField(qidiruv, { qidiruv = it }, placeholder = t("Ish nomi yoki kodi"))
                if (s.isNotEmpty() && hammasi.size < d.jami) QHint(t("Qidiruv yuklangan qatorlar ichida: {n}/{j}.").replace("{n}", hammasi.size.toString()).replace("{j}", d.jami.toString()))
                if (Q.layout.wide) QTable(korinadi, zkHajmUstunlari(t), Modifier.fillMaxWidth().height(560.dp), key = { it.qatorId }, empty = t("Topilmadi"))
                else korinadi.forEach { q -> key(q.qatorId) { ZkHajmKarta(q, t) } }
            }
            xato?.let { QNote(it, tone = QTone.Danger) }
            if (hammasi.size < d.jami && hammasi.isNotEmpty()) QButton(t("Yana ko‘rsatish") + " (${hammasi.size}/${d.jami})", {
                if (!band) scope.launch {
                    band = true
                    when (val r = api.hajm(o, hammasi.size).zkMatn(t, yoq)) {
                        is KOut.Ok -> { qoshimcha = (qoshimcha + r.v.qatorlar).distinctBy { it.qatorId }; xato = null }
                        is KOut.Fail -> xato = r.matn(t)
                    }
                    band = false
                }
            }, enabled = !band, loading = band)
        }
    }
}

@Composable
private fun ZkHajmKarta(q: ZkHajmQator, t: (String) -> String) = QPanel {
    fun h(v: Double?) = if (v == null) "—" else (kbPul(v) + " " + q.birlik.orEmpty()).trim()
    Text(q.nom, style = Q.type.titleSmall, color = Q.colors.text)
    listOfNotNull(q.kod, q.bolim).takeIf { it.isNotEmpty() }?.let { QHint(it.joinToString(" · ")) }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        QKv(t("Smeta hajmi"), h(q.smeta), Modifier.weight(1f)); QKv(t("Pudratchi fakti"), h(q.fakt), Modifier.weight(1f))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        QKv(t("Oldingi aktlar"), h(q.oldingi), Modifier.weight(1f)); QKv(t("Joriy akt"), h(q.joriy), Modifier.weight(1f))
    }
    if (q.aosr > 0 || q.murojaatlar.isNotEmpty()) QHint(t("Dalil") + ": " + zkDalil(q, t))
}

// ---------------------------------------------------------------- akt-sverka

private val ZK_TAQDIM = mapOf(
    "yuborilgan" to "Yuborilgan", "ko_rilmoqda" to "Ko‘rib chiqilmoqda", "qabul" to "Qabul qilingan", "rad" to "Rad etilgan", "tuzatish" to "Tuzatish so‘ralgan",
    "qaytarilgan" to "Qaytarib olingan",
)
private fun zkHolat(h: String?, t: (String) -> String): String = if (h == null) "—" else t(ZK_TAQDIM[h] ?: h)
private fun zkSana(s: String?): String = s?.let { isoToDisplay(it) } ?: "—"

@Composable
private fun ZkSverkaBolim(ctx: KbContext, api: ZakazchikHajmApi, o: ZkObyekt) {
    val t = ctx.t
    ZkQoldiq(o, t)
    KbYukla(
        ctx, o.obyektId, { api.sverka(o).zkMatn(t, "Akt va to‘lov qatorlari serverda hali yoqilmagan (yangilanish kutilmoqda). Yuqoridagi jami hisob amalda.") },
    ) { d, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            QPanel {
                Text(t("Akt-sverka (solishtirma dalolatnoma)") + " · " + isoToDisplay(ctx.bugun()), style = Q.type.titleSmall, color = Q.colors.text)
                QHint(t("Pudratchi") + ": " + (d.pudratchi ?: o.qarshiNom) + zkStir(d.pudratchiInn, t))
                d.buyurtmachi?.let { QHint(t("Buyurtmachi") + ": " + it + zkStir(d.buyurtmachiInn, t)) }
                QHint(t("Shartnoma") + ": " + (o.shartnomaRaqam?.let { "№ $it" } ?: o.obyektNom))
            }
            ZkAktlar(d, t)
            val f3 = d.forma3
            if (!f3.isNullOrEmpty() && !o.asosQabul) { KbSarlavha(t("Forma-3")); ZkPulQatorlari(f3, t, raqamli = false) }
            KbSarlavha(t("To‘lovlar"))
            val tolovlar = d.tolovlar
            if (tolovlar == null) QHint(t("Pudratchi to‘lov holatini sizga ochmagan."))
            else if (tolovlar.isEmpty()) QHint(t("To‘lov yozuvi yo‘q"))
            else { ZkPulQatorlari(tolovlar, t, raqamli = true); QKv(t("Jami"), kbPul(zkJami(tolovlar.map { it.summa }))) }
            val aktlar = d.aktlar
            val asos = o.asos
            if (aktlar != null && asos != null && o.asosQabul) {
                val qabul = zkQabulJami(aktlar)
                if (qabul != null && qabul != asos) QNote(
                    t("Hisob asosi {a}, platformada qabul qilgan aktlaringiz jami {b}. Farq imzolangan Forma-3 yoki hali qabul belgisi qo‘yilmagan aktlar hisobidan bo‘lishi mumkin — qatorlarni solishtiring.")
                        .replace("{a}", kbPul(asos)).replace("{b}", kbPul(qabul)), tone = QTone.Warn,
                )
            }
            KbSaytda(ctx, "zakazchik", "Chop etish — saytda")
        }
    }
}

private fun zkStir(inn: String?, t: (String) -> String): String = if (inn.isNullOrBlank()) "" else " · " + t("STIR") + " " + inn

/** Accepted acts: none accepted = 0 (a known fact), accepted ones without a sum = null (unknown). */
fun zkQabulJami(aktlar: List<ZkAkt>): Double? = aktlar.filter { it.holat == "qabul" }.let { q -> if (q.isEmpty()) 0.0 else zkJami(q.map { it.qqsBilan }) }

@Composable
private fun ZkQoldiq(o: ZkObyekt, t: (String) -> String) = QPanel {
    val q = o.qarz
    if (q == null) {
        QKv(t("To‘lashim kerak (QQS bilan)"), "—")
        QHint(t("Noma’lum: Forma-3 yoki to‘lov ma’lumoti sizga ochilmagan yoki hali kiritilmagan."))
    } else {
        val asosNomi = if (o.asosQabul) t("Qabul qilingan aktlar") else t("Forma-3")
        val tolov = o.tolangan?.let { kbPul(it) } ?: t("to‘lov yozuvi yo‘q")
        QKv(if (q < 0) t("Avans (oldindan to‘langan, QQS bilan)") else if (q > 0) t("To‘lashim kerak (QQS bilan)") else t("Hisob teng — qarz yo‘q"), kbPul(abs(q)))
        if (q < 0) QHint(t("Pudratchi sizga shu summalik ish qarz: oldindan to‘langan, hali akt bilan yopilmagan."))
        QHint(
            if (q < 0) t("To‘langan") + " " + tolov + " − " + asosNomi + " " + kbPul(o.asos) + " = " + t("avans") + " " + kbPul(abs(q))
            else asosNomi + " " + kbPul(o.asos) + " − " + t("To‘langan") + " " + tolov + " = " + t("qoldiq") + " " + kbPul(q),
        )
    }
}

@Composable
private fun ZkAktlar(d: ZkSverka, t: (String) -> String) {
    KbSarlavha(t("Sizga yuborilgan aktlar (QQS bilan)"))
    val aktlar = d.aktlar
    if (aktlar == null) QHint(t("Pudratchi F2 ni sizga hali ochmagan."))
    else if (aktlar.isEmpty()) QHint(t("Sizga hali akt yuborilmagan."))
    else {
        if (Q.layout.wide) QTable(
            aktlar,
            listOf(
                QCol<ZkAkt>("№", 90.dp, sort = { it.raqam }) { it.raqam ?: it.aktId.toString() },
                QCol<ZkAkt>(t("Oy"), 90.dp, sort = { it.oy }) { it.oy ?: "—" },
                QCol<ZkAkt>(t("Obyekt"), 260.dp, sort = { it.obyektNom }) { it.obyektNom },
                QCol<ZkAkt>(t("Holat"), 160.dp, sort = { it.holat }) { zkHolat(it.holat, t) },
                QCol<ZkAkt>(t("Summa"), 160.dp, numeric = true, sort = { it.qqsBilan }) { kbPul(it.qqsBilan) },
            ),
            Modifier.fillMaxWidth().height(260.dp), key = { it.aktId },
        ) else aktlar.forEach { a ->
            QListRow(
                "№ " + (a.raqam ?: a.aktId.toString()) + " · " + (a.oy ?: "—"), sub = a.obyektNom, meta = kbPul(a.qqsBilan),
                trailing = { QChip(zkHolat(a.holat, t), tone = if (a.holat == "qabul") QTone.Ok else if (a.holat == "rad") QTone.Danger else QTone.Info) },
            )
        }
        QKv(t("Jami yuborilgan"), kbPul(zkJami(aktlar.map { it.qqsBilan })))
        QKv(t("shundan siz qabul qilgan"), kbPul(zkQabulJami(aktlar)))
    }
}

@Composable
private fun ZkPulQatorlari(q: List<ZkTolov>, t: (String) -> String, raqamli: Boolean) {
    if (Q.layout.wide) QTable(
        q,
        listOfNotNull(
            QCol<ZkTolov>(t("Sana"), 120.dp, sort = { it.sana }) { zkSana(it.sana) },
            if (raqamli) QCol<ZkTolov>(t("Hujjat raqami"), 200.dp, sort = { it.raqam }) { it.raqam ?: "—" } else null,
            QCol<ZkTolov>(t("Summa"), 160.dp, numeric = true, sort = { it.summa }) { kbPul(it.summa) },
        ),
        Modifier.fillMaxWidth().height(240.dp),
    ) else q.forEach { x -> QListRow(zkSana(x.sana), sub = if (raqamli) x.raqam?.let { t("Hujjat raqami") + ": " + it } else null, meta = kbPul(x.summa)) }
}
