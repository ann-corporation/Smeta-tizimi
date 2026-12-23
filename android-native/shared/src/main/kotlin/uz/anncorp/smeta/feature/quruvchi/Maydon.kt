// Windows «Qurilish maydoni» (faqat o'qish). `feature.maydon` Android «Maydon» bo'liminiki — nomlar to'qnashmasligi uchun alohida paket.
package uz.anncorp.smeta.feature.quruvchi

import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.SbRows
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.parseSb
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.feature.naryad.NaryadBrief
import uz.anncorp.smeta.feature.naryad.naryadListBody
import uz.anncorp.smeta.feature.naryad.naryadOneBody
import uz.anncorp.smeta.feature.naryad.parseNaryadDetail
import uz.anncorp.smeta.feature.naryad.parseNaryadList
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.LocalDate

/*
 * «Qurilish maydoni» (site /admin/maydon), read-only. The SAME reads the web page uses (frontend/src/api/t2-quruvchi.ts) through the
 * device gateway; the three small roll-ups mirror lib/quruvchi/bugun-taxta.ts, brigada-hisobot.ts, ijro-toliqlik.ts. No money is read.
 * The calendar schedule (/api/grafik) is not on the device gateway, so «bugun rejadagi» / «kechikayotgan» are not computed here.
 * A source that could not be read is Manba.Yoq (with the reason), never an empty list.
 */

sealed interface Manba<out T> {
    data class Bor<T>(val qatorlar: List<T>, val toliqEmas: Boolean = false) : Manba<T>
    data class Yoq(val sabab: String) : Manba<Nothing>
}

val <T> Manba<T>.royxat: List<T>? get() = (this as? Manba.Bor<T>)?.qatorlar
val Manba<*>.sababi: String? get() = (this as? Manba.Yoq)?.sabab

private fun isoKun(s: String?): String? = s?.take(10)?.takeIf { Regex("\\d{4}-\\d{2}-\\d{2}").matches(it) }
fun r3(x: Double): Double = BigDecimal.valueOf(x).setScale(3, RoundingMode.HALF_UP).toDouble()
private fun JsonElement?.musbatId(): Long? = num()?.toLong()?.takeIf { it > 0 }
private fun JsonElement?.ha(): Boolean = (this as? JsonPrimitive)?.booleanOrNull == true
private fun JsonElement?.matn(): String? = str()?.trim()?.takeIf { it.isNotEmpty() }

// ---------- request bodies (POST /api/sb) ----------

private fun sb(jadval: String, filtr: String, ustunlar: String? = null, limit: Int, tartib: String? = null, versiya: String? = null) = buildJsonObject {
    put("jadval", jadval); put("filtr", filtr); put("limit", limit)
    ustunlar?.let { put("ustunlar", it) }; tartib?.let { put("tartib", it) }; versiya?.let { put("versiya", it) }
}

object MaydonSorov {
    fun zayavka(kid: Long, oid: Long) = sb("t2_zayavka_royxat", "kompaniya_id=eq.$kid&obyekt_id=eq.$oid", limit = 1000, tartib = "created_at.desc")
    fun hrXodim(kid: Long): JsonObject = buildJsonObject { put("soro", "hr_xodimlar_v1"); put("kompaniya_id", kid) }
    fun hrOy(kid: Long, oy: String): JsonObject = buildJsonObject { put("soro", "hr_oy_v1"); put("kompaniya_id", kid); put("oy", oy) }
    fun aosr(kid: Long, oid: Long) = sb("t2_aosr_reestr_v2", "kompaniya_id=eq.$kid&obyekt_id=eq.$oid", limit = 2000, tartib = "yaratildi.desc")
    fun lab(kid: Long, oid: Long) = sb("t2_lab_protokol_reestr", "kompaniya_id=eq.$kid&obyekt_id=eq.$oid&holat=eq.faol", limit = 5000, tartib = "yaratildi.desc")
    fun faktHujjat(oid: Long) = sb("t2_akt", "obyekt_id=eq.$oid&tur=eq.fakt&holat=neq.bekor", "id,sana", 20000)
    fun faktQator(oid: Long, aktlar: List<Long>) = sb("t2_akt_qator", "obyekt_id=eq.$oid&akt_id=in.(${aktlar.joinToString(",")})&hajm=neq.0", "akt_id,qator_id,hajm", 200000)
    fun qatorNom(oid: Long, ids: List<Long>) = sb("t2_qator", "obyekt_id=eq.$oid&id=in.(${ids.joinToString(",")})", "id,kod,nom,birlik,tur", 1000, versiya = "tarix")
    fun qamrov(oid: Long) = sb("t2_aosr_coverage", "obyekt_id=eq.$oid", limit = 20000)
    fun qatorHolat(oid: Long) = sb("t2_aosr_qator_holat", "obyekt_id=eq.$oid", limit = 20000)
    fun aosrBog(kid: Long, ids: List<Long>) = sb("t2_aosr_bog", "kompaniya_id=eq.$kid&aosr_id=in.(${ids.joinToString(",")})", "aosr_id,qator_id", 100000)
}

private suspend fun BffApi.post(body: JsonObject): JsonElement? = bff("/api/sb", "POST", body).takeIf { it.ok }?.body
private suspend fun BffApi.qator(body: JsonObject): SbRows? = parseSb(post(body))
private suspend fun BffApi.natija(body: JsonObject): JsonObject? {
    val o = post(body).obj() ?: return null
    return if (o["ok"].ha()) o["natija"].obj() else null
}

// ---------- Bugun ----------

data class MaterialKutish(val id: Long, val nom: String, val birlik: String?, val qoldi: Double?, val kerak: String, val muddatOtgan: Boolean, val holat: String)
data class YoqOdam(val ism: String, val sabab: String)
sealed interface Davomat {
    data class Bor(val kelmadi: List<YoqOdam>, val keldi: Int, val belgilanmagan: Int) : Davomat
    data class Yoq(val sabab: String) : Davomat
}
data class KutayotganAkt(val tur: String, val raqam: String?, val nom: String?, val sana: String?)
data class BugunTaxta(val bugun: String, val material: Manba<MaterialKutish>, val odam: Davomat, val aktlar: Manba<KutayotganAkt>)

const val MATERIAL_OYNA_KUN = 2L
private val YOPIQ = setOf("delivered", "closed", "cancelled", "draft")
/** The statuses the web knows (t2-zayavka.ts statusOf): anything else counts as a draft. */
private val ZAYAVKA_HOLAT = setOf("draft", "submitted", "approved", "procurement", "ordered", "partially_delivered", "delivered", "closed", "cancelled")
private val TABEL_NOMI = mapOf("K" to "Keldi", "N" to "Kelmadi", "O" to "Otpusk", "B" to "Kasal", "D" to "Otgul")
private val TATIL_BELGI = mapOf("otpusk" to "O", "otgul" to "D", "kasal" to "B")

fun materialKutish(rows: List<JsonObject>, bugun: String): List<MaterialKutish> {
    val chegara = LocalDate.parse(bugun).plusDays(MATERIAL_OYNA_KUN).toString()
    return rows.mapNotNull { r ->
        val id = r["id"].musbatId() ?: return@mapNotNull null
        val holat = (r["status"].str() ?: r["holat"].str()).let { if (it in ZAYAVKA_HOLAT) it!! else "draft" }
        val kerak = isoKun(r["required_date"].str() ?: r["sana_kerak"].str())
        if (holat in YOPIQ || kerak == null || kerak > chegara) return@mapNotNull null
        MaterialKutish(
            id, (r["item_text"].str() ?: r["maxsulot"].str()).orEmpty(), r["unit"].str() ?: r["birlik"].str(),
            r["remaining_qty"].num(), kerak, kerak < bugun, holat,
        )
    }.sortedWith(compareBy<MaterialKutish> { it.kerak }.thenBy { it.id })
}

/** Employees bound to the object on [kun]; [xodimlar] = hr_xodimlar_v1 natija.xodimlar. */
private fun boglanganlar(xodimlar: List<JsonObject>, oid: Long, dan: String, gacha: String): List<JsonObject> = xodimlar.filter { e ->
    e["obyektlar"].arr().orEmpty().mapNotNull { it.obj() }.any { o ->
        o["obyekt_id"].num()?.toLong() == oid && (o["dan"].matn()?.let { it <= gacha } ?: true) && (o["gacha"].matn()?.let { it >= dan } ?: true)
    }
}

fun davomat(xodimlar: List<JsonObject>, tabel: List<JsonObject>, tatillar: List<JsonObject>, oid: Long, bugun: String): Davomat.Bor {
    val kun = bugun.substring(8, 10).toInt().toString()
    val kelmadi = mutableListOf<YoqOdam>(); var keldi = 0; var belgisiz = 0
    for (e in boglanganlar(xodimlar, oid, bugun, bugun)) {
        val kadr = e["kadr_id"].num()?.toLong()
        val kunlar = tabel.firstOrNull { it["kadr_id"].num()?.toLong() == kadr }?.get("kunlar").obj()
        val v = (kunlar?.get(kun) ?: kunlar?.get(bugun.substring(8, 10))).str()?.takeIf { it in TABEL_NOMI }
        val tatil = tatillar.firstOrNull {
            it["kadr_id"].num()?.toLong() == kadr && it["holat"].str() == "tasdiqlangan" &&
                (it["dan"].str() ?: "9999") <= bugun && (it["gacha"].str() ?: "") >= bugun
        }
        val b = v ?: TATIL_BELGI[tatil?.get("tur").str()]
        when {
            b == "K" -> keldi++
            b != null -> kelmadi += YoqOdam(e["ism"].str().orEmpty(), TABEL_NOMI.getValue(b))
            else -> belgisiz++
        }
    }
    return Davomat.Bor(kelmadi.sortedBy { it.ism }, keldi, belgisiz)
}

/** Unsigned AOSR (holat «yangi») and lab results still awaited; one source missing = partial, both = unknown. */
fun kutayotganAktlar(aosr: List<JsonObject>?, lab: List<JsonObject>?): Manba<KutayotganAkt> {
    if (aosr == null && lab == null) return Manba.Yoq("AOSR va laboratoriya o‘qilmadi")
    val a = aosr.orEmpty().filter { it["holat"].str() == "yangi" }.map { KutayotganAkt("aosr", it["raqam"].matn(), it["ish_nomi"].matn(), isoKun(it["sana"].str())) }
    val l = lab.orEmpty().filter { it["natija"].str() == "kutilmoqda" && it["holat"].str() != "bekor" }
        .map { KutayotganAkt("lab", it["raqam"].matn(), it["konstruksiya"].matn(), isoKun(it["sana"].str())) }
    return Manba.Bor((a + l).sortedBy { it.sana ?: "9999" }, toliqEmas = aosr == null || lab == null)
}

suspend fun maydonBugun(api: BffApi, kid: Long, oid: Long, bugun: String): BugunTaxta = coroutineScope {
    val zayavka = async { api.qator(MaydonSorov.zayavka(kid, oid)) }
    val xodim = async { api.natija(MaydonSorov.hrXodim(kid)) }
    val oy = async { api.natija(MaydonSorov.hrOy(kid, bugun.substring(0, 7))) }
    val aosr = async { api.qator(MaydonSorov.aosr(kid, oid)) }
    val lab = async { api.qator(MaydonSorov.lab(kid, oid)) }
    val z = zayavka.await()
    val xodimlar = xodim.await()?.get("xodimlar").arr()?.mapNotNull { it.obj() }
    val o = oy.await()
    val tabel = o?.get("tabel").arr()?.mapNotNull { it.obj() }
    val tatillar = o?.get("tatillar").arr()?.mapNotNull { it.obj() }
    BugunTaxta(
        bugun,
        if (z == null) Manba.Yoq("Material zayavkalari o‘qilmadi") else Manba.Bor(materialKutish(z.rows, bugun), !z.complete),
        when {
            xodimlar == null -> Davomat.Yoq("Xodimlar ro‘yxati o‘qilmadi (ruxsat yoki tarmoq)")
            tabel == null || tatillar == null -> Davomat.Yoq("Tabel o‘qilmadi (ruxsat yoki tarmoq)")
            else -> davomat(xodimlar, tabel, tatillar, oid, bugun)
        },
        kutayotganAktlar(aosr.await()?.rows, lab.await()?.rows),
    )
}

// ---------- Brigada ----------

data class FaktIsh(val qatorId: Long, val kod: String?, val nom: String, val birlik: String?, val hajm: Double)
data class NaryadKirish(
    val raqam: String, val usta: String, val brigada: String?, val dan: String?, val gacha: String?, val yaratildi: String?,
    /** Estimate rows of the naryad; null = the detail was not read (works cannot be attributed). */
    val qatorIdlar: List<Long>?,
)
data class BirlikJami(val birlik: String, val hajm: Double)
data class BrigadaKun(val raqam: String, val usta: String, val brigada: String?, val ishlar: List<FaktIsh>, val jami: List<BirlikJami>, val tafsilotYoq: Boolean)
data class Ikkilangan(val ish: FaktIsh, val naryadlar: List<String>)
data class BrigadaHisobot(
    val brigadalar: List<BrigadaKun>, val brigadasiz: List<FaktIsh>, val ikkilangan: List<Ikkilangan>, val jami: List<BirlikJami>,
)

fun birlikBoyicha(q: List<FaktIsh>): List<BirlikJami> =
    q.groupBy { it.birlik.orEmpty().trim() }.map { (b, l) -> BirlikJami(b, r3(l.sumOf { it.hajm })) }.sortedBy { it.birlik }

fun naryadFaolmi(n: NaryadKirish, sana: String): Boolean {
    val dn = isoKun(n.dan) ?: isoKun(n.yaratildi) ?: return false
    val gc = isoKun(n.gacha) ?: dn
    return sana >= dn && sana <= gc
}

/** [ishlar] = one day's volume rows (one per fakt line; summed here per estimate row). */
fun brigadaHisoboti(sana: String, ishlar: List<FaktIsh>, naryad: List<NaryadKirish>): BrigadaHisobot {
    val kun = ishlar.filter { it.hajm.isFinite() && it.hajm != 0.0 }.groupBy { it.qatorId }
        .map { (_, l) -> l.first().copy(hajm = r3(l.sumOf { it.hajm })) }
        .sortedWith(compareBy<FaktIsh> { it.kod.orEmpty() }.thenBy { it.qatorId })
    val faol = naryad.filter { naryadFaolmi(it, sana) }
    val bitta = Array(faol.size) { mutableListOf<FaktIsh>() }
    val siz = mutableListOf<FaktIsh>(); val ikki = mutableListOf<Ikkilangan>()
    for (i in kun) {
        val egalar = faol.indices.filter { faol[it].qatorIdlar?.contains(i.qatorId) == true }
        when (egalar.size) {
            1 -> bitta[egalar[0]].add(i)
            0 -> siz += i
            else -> ikki += Ikkilangan(i, egalar.map { faol[it].raqam })
        }
    }
    return BrigadaHisobot(
        faol.mapIndexed { x, n -> BrigadaKun(n.raqam, n.usta, n.brigada, bitta[x], birlikBoyicha(bitta[x]), n.qatorIdlar == null) },
        siz, ikki, birlikBoyicha(kun),
    )
}

data class BrigadaKunMalumot(val sana: String, val fakt: Manba<FaktIsh>, val odam: Manba<String>, val naryad: Manba<NaryadKirish>) {
    /** The report needs both fakt and naryad; without naryad every work would look «brigadasiz», so it is not built. */
    val hisobot: BrigadaHisobot? get() = if (fakt is Manba.Bor && naryad is Manba.Bor) brigadaHisoboti(sana, fakt.qatorlar, naryad.qatorlar) else null
}

const val NARYAD_TAFSILOT_CHEGARA = 40

internal suspend fun faktKuni(api: BffApi, oid: Long, sana: String): Manba<FaktIsh> {
    val a = api.qator(MaydonSorov.faktHujjat(oid))?.takeIf { it.complete } ?: return Manba.Yoq("Fakt hujjatlari o‘qilmadi")
    val aktlar = a.rows.filter { isoKun(it["sana"].str()) == sana }.mapNotNull { it["id"].musbatId() }
    if (aktlar.isEmpty()) return Manba.Bor(emptyList())
    val qatorlar = mutableListOf<JsonObject>()
    for (b in aktlar.chunked(100)) {
        val r = api.qator(MaydonSorov.faktQator(oid, b))?.takeIf { it.complete } ?: return Manba.Yoq("Fakt qatorlari o‘qilmadi")
        qatorlar += r.rows
    }
    val meta = HashMap<Long, JsonObject>()
    for (b in qatorlar.mapNotNull { it["qator_id"].musbatId() }.distinct().chunked(100)) {
        val r = api.qator(MaydonSorov.qatorNom(oid, b)) ?: return Manba.Yoq("Smeta qator nomlari o‘qilmadi")
        for (x in r.rows) x["id"].musbatId()?.let { meta[it] = x }
    }
    return Manba.Bor(
        qatorlar.mapNotNull { q ->
            val id = q["qator_id"].musbatId() ?: return@mapNotNull null
            val h = q["hajm"].num() ?: return@mapNotNull null
            val m = meta[id] ?: return@mapNotNull null
            if (h == 0.0 || m["tur"].matn()?.let { it != "bl" } == true) return@mapNotNull null // work rows only
            FaktIsh(id, m["kod"].matn(), m["nom"].matn() ?: "#$id", m["birlik"].matn(), h)
        },
    )
}

private suspend fun kelganlar(api: BffApi, kid: Long, oid: Long, sana: String): Manba<String> {
    val xodimlar = api.natija(MaydonSorov.hrXodim(kid))?.get("xodimlar").arr()?.mapNotNull { it.obj() }
        ?: return Manba.Yoq("Xodimlar ro‘yxati o‘qilmadi (ruxsat yoki tarmoq)")
    val tabel = api.natija(MaydonSorov.hrOy(kid, sana.substring(0, 7)))?.get("tabel").arr()?.mapNotNull { it.obj() }
        ?: return Manba.Yoq("Tabel o‘qilmadi (ruxsat yoki tarmoq)")
    val bog = boglanganlar(xodimlar, oid, sana, sana).associate { it["kadr_id"].num()?.toLong() to it["ism"].str().orEmpty() }
    val kun = sana.substring(8, 10).toInt()
    return Manba.Bor(
        tabel.mapNotNull { q ->
            val ism = bog[q["kadr_id"].num()?.toLong()] ?: return@mapNotNull null
            ism.takeIf { q["kunlar"].obj()?.entries?.any { (k, v) -> k.toIntOrNull() == kun && v.str() == "K" } == true }
        }.distinct().sorted(),
    )
}

private suspend fun naryadlar(api: BffApi, kid: Long, oid: Long, sana: String): Manba<NaryadKirish> = coroutineScope {
    val all: List<NaryadBrief> = parseNaryadList(api.post(naryadListBody(kid, 500))) ?: return@coroutineScope Manba.Yoq("Naryadlar o‘qilmadi")
    fun kirish(b: NaryadBrief, ids: List<Long>?) = NaryadKirish(b.raqam, b.ustaNom, b.brigada, b.davrDan, b.davrGacha, b.yaratildi, ids)
    val kunda = all.filter { it.obyektId == oid && it.holat != "bekor" && naryadFaolmi(kirish(it, null), sana) }
    val tafsil = kunda.take(NARYAD_TAFSILOT_CHEGARA).map { b ->
        async { parseNaryadDetail(api.post(naryadOneBody(kid, b.id)))?.lines?.mapNotNull { it.qatorId?.takeIf { id -> id > 0 } } }
    }.awaitAll()
    Manba.Bor(kunda.mapIndexed { i, b -> kirish(b, tafsil.getOrNull(i)) }, toliqEmas = kunda.size > tafsil.size)
}

suspend fun maydonBrigada(api: BffApi, kid: Long, oid: Long, sana: String): BrigadaKunMalumot = coroutineScope {
    val fakt = async { faktKuni(api, oid, sana) }
    val odam = async { kelganlar(api, kid, oid, sana) }
    val naryad = async { naryadlar(api, kid, oid, sana) }
    BrigadaKunMalumot(sana, fakt.await(), odam.await(), naryad.await())
}

// ---------- Ijro ----------

data class QamrovKirish(val qatorId: Long, val kod: String?, val nom: String?, val birlik: String?, val faktHajm: Double, val yashirin: Boolean, val aktBor: Boolean, val aktHolat: String?)
data class AosrKirish(val id: Long, val raqam: String?, val holat: String)
data class LabKirish(val natija: String, val holat: String?, val aosrIds: List<Long>, val qatorIds: List<Long>)

enum class AosrHolati { TASDIQLANGAN, QOGOZ, YANGI, YOQ, KERAK_EMAS, HOLAT_NOMALUM }
enum class Kamchilik { AOSR_YOQ, AOSR_IMZOSIZ, AOSR_NOMALUM, LAB_MOS_EMAS, LAB_KUTILMOQDA }

data class IjroQator(
    val qatorId: Long, val kod: String?, val nom: String, val birlik: String?, val faktHajm: Double, val yashirin: Boolean,
    val aosr: AosrHolati, val aosrRaqamlar: List<String>, val labSoni: Int, val labMos: Int, val kamchilik: List<Kamchilik>,
)

data class IjroToliqlik(val qatorlar: List<IjroQator>) {
    val jami get() = qatorlar.size
    val yashirin get() = qatorlar.count { it.yashirin }
    val aosrYoq get() = qatorlar.count { it.aosr == AosrHolati.YOQ }
    val aosrImzosiz get() = qatorlar.count { it.aosr == AosrHolati.YANGI }
    val labMosEmas get() = qatorlar.count { Kamchilik.LAB_MOS_EMAS in it.kamchilik }
    val malumToliq get() = qatorlar.count {
        it.aosr in setOf(AosrHolati.TASDIQLANGAN, AosrHolati.QOGOZ, AosrHolati.KERAK_EMAS) &&
            Kamchilik.LAB_MOS_EMAS !in it.kamchilik && Kamchilik.LAB_KUTILMOQDA !in it.kamchilik
    }
}

private fun holatOf(s: String?): AosrHolati = when (s) {
    "tasdiqlangan" -> AosrHolati.TASDIQLANGAN; "qogoz" -> AosrHolati.QOGOZ; "yangi" -> AosrHolati.YANGI
    "yoq" -> AosrHolati.YOQ; "kerak_emas" -> AosrHolati.KERAK_EMAS; else -> AosrHolati.HOLAT_NOMALUM
}

fun ijroToliqlik(qamrov: List<QamrovKirish>, aosrlar: List<AosrKirish>, aosrBog: Map<Long, List<Long>>, lab: List<LabKirish>): IjroToliqlik {
    val aosr = aosrlar.filter { it.holat != "bekor" }.associateBy { it.id }
    val qatorAosr = HashMap<Long, MutableList<AosrKirish>>()
    for ((aid, qids) in aosrBog) { val a = aosr[aid] ?: continue; for (q in qids) qatorAosr.getOrPut(q) { mutableListOf() }.add(a) }
    val qatorLab = HashMap<Long, MutableSet<Int>>()
    lab.forEachIndexed { i, l ->
        if (l.holat == "bekor") return@forEachIndexed
        for (q in l.qatorIds + l.aosrIds.flatMap { aosrBog[it].orEmpty() }) qatorLab.getOrPut(q) { mutableSetOf() }.add(i)
    }
    val daraja = mapOf("tasdiqlangan" to 3, "qogoz" to 2, "yangi" to 1)
    return IjroToliqlik(
        qamrov.filter { it.faktHajm.isFinite() && it.faktHajm != 0.0 }.map { c ->
            val al = qatorAosr[c.qatorId].orEmpty()
            val holat = when {
                al.isNotEmpty() -> holatOf(al.maxByOrNull { daraja[it.holat] ?: 0 }!!.holat)
                c.aktBor -> holatOf(c.aktHolat)
                c.yashirin -> AosrHolati.YOQ
                else -> AosrHolati.KERAK_EMAS
            }
            val labs = qatorLab[c.qatorId].orEmpty().map { lab[it] }
            val kam = buildList {
                if (holat == AosrHolati.YOQ) add(Kamchilik.AOSR_YOQ)
                if (holat == AosrHolati.YANGI) add(Kamchilik.AOSR_IMZOSIZ)
                if (holat == AosrHolati.HOLAT_NOMALUM) add(Kamchilik.AOSR_NOMALUM)
                if (labs.any { it.natija == "mos_emas" }) add(Kamchilik.LAB_MOS_EMAS)
                if (labs.any { it.natija == "kutilmoqda" }) add(Kamchilik.LAB_KUTILMOQDA)
            }
            IjroQator(
                c.qatorId, c.kod, c.nom ?: "#${c.qatorId}", c.birlik, c.faktHajm, c.yashirin, holat,
                al.mapNotNull { it.raqam }.distinct(), labs.size, labs.count { it.natija == "mos" }, kam,
            )
        }.sortedWith(compareByDescending<IjroQator> { it.kamchilik.size }.thenBy { it.kod.orEmpty() }.thenBy { it.qatorId }),
    )
}

sealed interface IjroNatija {
    data class Bor(val toliqlik: IjroToliqlik, val labYoq: Boolean, val toliqEmas: Boolean) : IjroNatija
    data class Yoq(val sabab: String) : IjroNatija
}

private fun JsonElement?.idlar(): List<Long> = arr().orEmpty().mapNotNull { it.musbatId() }

suspend fun maydonIjro(api: BffApi, kid: Long, oid: Long): IjroNatija = coroutineScope {
    val cov = async { api.qator(MaydonSorov.qamrov(oid)) }
    val holatQ = async { api.qator(MaydonSorov.qatorHolat(oid)) } // optional view: without it the state stays «bor, holati noma'lum»
    val aosrQ = async { api.qator(MaydonSorov.aosr(kid, oid)) }
    val labQ = async { api.qator(MaydonSorov.lab(kid, oid)) }
    val c = cov.await() ?: return@coroutineScope IjroNatija.Yoq("Ish qamrovi (fakt hajmi) o‘qilmadi")
    val a = aosrQ.await() ?: return@coroutineScope IjroNatija.Yoq("AOSR reestri o‘qilmadi")
    val holat = holatQ.await()?.rows?.mapNotNull { h -> h["qator_id"].musbatId()?.let { it to h["akt_holat"].str() } }?.toMap().orEmpty()
    val aosrlar = a.rows.mapNotNull { x -> x["id"].musbatId()?.let { AosrKirish(it, x["raqam"].matn(), x["holat"].str().orEmpty()) } }
    val bog = HashMap<Long, MutableList<Long>>()
    for (b in aosrlar.filter { it.holat != "bekor" }.map { it.id }.chunked(100)) {
        val r = api.qator(MaydonSorov.aosrBog(kid, b))?.takeIf { it.complete } ?: return@coroutineScope IjroNatija.Yoq("AOSR ↔ ish bog‘lari o‘qilmadi")
        for (x in r.rows) {
            val aid = x["aosr_id"].musbatId() ?: continue; val q = x["qator_id"].musbatId() ?: continue
            bog.getOrPut(aid) { mutableListOf() }.add(q)
        }
    }
    val l = labQ.await()
    val qamrov = c.rows.mapNotNull { x ->
        val id = x["qator_id"].musbatId() ?: return@mapNotNull null
        QamrovKirish(
            id, x["kod"].matn(), x["nom"].matn(), x["birlik"].matn(), x["fakt_hajm"].num() ?: return@mapNotNull null,
            x["yashirin"].ha(), x["akt_bor"].ha(), holat[id] ?: x["akt_holat"].str(),
        )
    }
    val lab = l?.rows.orEmpty().map { LabKirish(it["natija"].str().orEmpty(), it["holat"].str(), it["aosr_ids"].idlar(), it["qator_ids"].idlar()) }
    IjroNatija.Bor(ijroToliqlik(qamrov, aosrlar, bog, lab), labYoq = l == null, toliqEmas = !c.complete || !a.complete || l?.complete == false)
}
