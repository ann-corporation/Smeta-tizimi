package uz.anncorp.qurai.ui.aosr

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * The rest of the site's AOSR page on the device: section order data, bulk linking writes, the lab test request, the object's signers, the drawings the act
 * relies on, and the token flow of the blank. Request bodies are the SAME as the site's (frontend/src/api/t2-aosr.ts, t2-slichitelniy-asos.ts, t2-lab-sorov.ts,
 * obyekt-imzochi.ts, t2-loyihachi.ts, t2-token.ts); the BFF whitelist is the only server-side change (see the PR).
 */

object AosrWire2 {
    fun qatorMeta(o: Long) = buildJsonObject {
        put("jadval", "t2_qator"); put("filtr", "obyekt_id=eq.$o"); put("ustunlar", "id,ota_id,tartib,tur,nom"); put("tartib", "id.asc"); put("limit", 200000)
    }
    /** `aosrIds` are read 100 at a time (the site does the same). */
    fun bog(k: Long, aosrIds: List<Long>, hajm: Boolean) = buildJsonObject {
        put("jadval", "t2_aosr_bog"); put("filtr", "kompaniya_id=eq.$k&aosr_id=in.(${aosrIds.joinToString(",")})")
        put("ustunlar", if (hajm) "aosr_id,qator_id,hajm" else "aosr_id,qator_id"); put("limit", 100000)
    }
    /** One act, one row, its volume (null = not shown, never 0). */
    fun bogHajm(k: Long, aosrId: Long, qatorId: Long, hajm: Double?, opId: String) = buildJsonObject {
        put("amal", "aosr_bog_hajm_v1"); put("kompaniya_id", k); put("aosr_id", aosrId)
        put("bog", JsonArray(listOf(buildJsonObject { put("qator_id", qatorId); if (hajm != null) put("hajm", hajm) else put("hajm", JsonNull) })))
        put("operation_id", opId)
    }

    // ---- lab
    fun aloqalarPath(k: Long) = "/api/tomon?bolim=aloqalar&kompaniya_id=$k"
    fun sinovTurlariPath(k: Long) = "/api/laboratoriya?bolim=turlar&kompaniya_id=$k"
    fun aosrHolatPath(k: Long, o: Long) = "/api/laboratoriya?bolim=aosr_holat&kompaniya_id=$k&obyekt_id=$o"
    fun sorovlarPath(k: Long, o: Long, aosrId: Long) = "/api/laboratoriya?bolim=royxat&kompaniya_id=$k&yonalish=yuborilgan&obyekt_id=$o&aosr_id=$aosrId"
    fun sorovYubor(k: Long, p: AosrSorovForma, opId: String) = buildJsonObject {
        put("amal", "sorov_yarat"); put("kompaniya_id", k); put("aloqa_id", p.aloqaId)
        // A re-test sends no test type (the server takes it from the original request).
        if (p.aslSorovId == null && p.sinovTuri.isNotBlank()) put("sinov_turi", p.sinovTuri) else put("sinov_turi", JsonNull)
        put("obyekt_id", p.obyektId); put("aosr_id", p.aosrId)
        if (p.qatorId != null) put("qator_id", p.qatorId) else put("qator_id", JsonNull)
        nullable("konstruksiya", p.konstruksiya); nullable("joy", p.joy)
        if (p.namunaSoni != null) put("namuna_soni", p.namunaSoni) else put("namuna_soni", JsonNull)
        nullable("muddat", p.muddat); nullable("izoh", p.izoh)
        put("majburiy", p.majburiy)
        if (p.aslSorovId != null) put("asl_sorov_id", p.aslSorovId) else put("asl_sorov_id", JsonNull)
        put("operation_id", opId)
    }
    private fun kotlinx.serialization.json.JsonObjectBuilder.nullable(k: String, v: String) { if (v.isNotBlank()) put(k, v) else put(k, JsonNull) }

    // ---- signers
    fun imzochilarPath(k: Long, o: Long) = "/api/tomon?bolim=imzochilar&kompaniya_id=$k&obyekt_id=$o"
    fun imzochiSaqla(k: Long, o: Long, rol: String, tashkilot: String, lavozim: String, fio: String, opId: String) = buildJsonObject {
        put("amal", "imzochi_saqla"); put("kompaniya_id", k); put("obyekt_id", o); put("rol", rol); put("daraja", "obyekt"); put("razdel_id", JsonNull)
        for ((key, v) in listOf("tashkilot" to tashkilot, "lavozim" to lavozim, "fio" to fio)) { if (v.isNotBlank()) put(key, v.trim()) else put(key, JsonNull) }
        put("operation_id", opId)
    }

    // ---- drawings (read only: linking a drawing needs `loyihachi boglash`, which stays on the site)
    fun chizmalarPath(k: Long, o: Long) = "/api/loyihachi?bolim=royxat&kompaniya_id=$k&obyekt_id=$o"
    fun chizmaTaasiriPath(k: Long, o: Long) = "/api/loyihachi?bolim=taasir&kompaniya_id=$k&obyekt_id=$o"

    // ---- token (hujjatTokenBilan / tokenBilan)
    fun tokenSarfla(k: Long, opId: String, meta: JsonObject) = buildJsonObject {
        put("amal", "token_sarfla_v1"); put("kompaniya_id", k); put("tur_amal", "hujjat"); put("birlik_soni", 0); put("operation_id", opId); put("meta", meta)
    }
    fun tokenMeta(sabab: String, xesh: String, obyekt: Long?) = buildJsonObject {
        put("hujjat", "AOSR"); put("sabab", sabab.take(200)); put("yacheyka", 0); put("sanoq", "formula"); put("xesh", xesh)
        if (obyekt != null) put("obyekt", obyekt)
    }
    fun tokenYakunla(k: Long, sarfOpId: String) = buildJsonObject { put("amal", "token_yakunla_v1"); put("kompaniya_id", k); put("sarf_operation_id", sarfOpId) }
    fun tokenQaytar(k: Long, sarfOpId: String, opId: String, sabab: String) = buildJsonObject {
        put("amal", "token_qaytar_v1"); put("kompaniya_id", k); put("sarf_operation_id", sarfOpId); put("operation_id", opId); put("sabab", sabab)
    }
}

// ================================================================================================ models

data class AosrSorovForma(
    val aloqaId: Long, val sinovTuri: String, val obyektId: Long, val aosrId: Long, val qatorId: Long? = null, val konstruksiya: String = "", val joy: String = "",
    val namunaSoni: Long? = null, val muddat: String = "", val izoh: String = "", val majburiy: Boolean = true, val aslSorovId: Long? = null,
)
data class AosrLabAloqa(val id: Long, val nom: String)
data class AosrSinovTuri(val kalit: String, val nom: String, val standart: String?)
data class AosrSinovHolati(val aosrId: Long, val bloklangan: Boolean, val nomos: List<String>, val kutilmoqda: List<String>)
data class AosrSorov(
    val id: Long, val sinovTuri: String, val sinovNom: String, val holat: String, val natija: String, val muddat: String?, val kechikkan: Boolean, val majburiy: Boolean,
    val qaytaSinov: Boolean, val protokolRaqam: String?,
)
data class AosrImzochi(val rol: String, val fio: String?, val lavozim: String?, val tashkilot: String?, val yozishObyekt: Boolean)
data class AosrChizmaVaraq(val id: Long, val marka: String, val varaq: String, val bosqich: String, val egasi: Boolean, val joriy: Int?, val joriySana: String?, val sanalar: Map<Int, String?>)
data class AosrChizmaBog(val toplamId: Long, val marka: String, val varaq: String, val bosqich: String, val ishlatilgan: Int, val joriy: Int?, val aosrId: Long?)
data class AosrChizmalar(val varaqlar: List<AosrChizmaVaraq>, val boglar: List<AosrChizmaBog>)
data class AosrTokenNatija(val sarfOpId: String, val sarflandi: Long, val bepulTakror: Boolean)

val AOSR_LAB_SOROV_TURI = mapOf("beton" to "beton_kub", "grunt" to "grunt_zichlik")
val AOSR_LAB_TALAB_NOM = mapOf("beton" to "бетон", "grunt" to "уплотнение грунта", "payvand" to "сварка")

private val LAB_QOIDALAR = listOf(
    "beton" to Regex("бетон|монолит|бетонир|beton|monolit|темирбетон|temirbeton"),
    "grunt" to Regex("уплотн|трамбов|обратн\\S* засып|послойн|зичла|qatlam-qatlam|orqaga ko'm|grunt zich|tuproq zich"),
    "payvand" to Regex("свар|payvand|электродуг|elektrod"),
)

/** Tests the act text asks for (beton / grunt / payvand); empty = none (`labTalablari`). */
fun aosrLabTalablari(vararg matnlar: String?): List<String> {
    val s = matnlar.filter { !it.isNullOrEmpty() }.joinToString(" \n ").lowercase().replace(Regex("[’‘`ʻʼ]"), "'").replace('ё', 'е')
    if (s.isBlank()) return emptyList()
    return LAB_QOIDALAR.filter { it.second.containsMatchIn(s) }.map { it.first }
}

/** «Sinov mos emas: …» / «Sinov natijasi kutilmoqda: …» (null = nothing to say). */
fun aosrSinovMatni(h: AosrSinovHolati?): String? = when {
    h == null -> null
    h.nomos.isNotEmpty() -> "Sinov mos emas: ${h.nomos.joinToString(", ")}"
    h.kutilmoqda.isNotEmpty() -> "Sinov natijasi kutilmoqda: ${h.kutilmoqda.joinToString(", ")}"
    else -> null
}

private fun JsonObject.s(k: String) = this[k].str().orEmpty()
private fun JsonObject.items(vararg keys: String): List<JsonObject> {
    val n = this["natija"]
    val root = n.obj() ?: this
    val arr = n.arr() ?: keys.firstNotNullOfOrNull { root[it].arr() } ?: return emptyList()
    return arr.mapNotNull { it.obj() }
}

fun parseLabAloqalar(b: JsonObject): List<AosrLabAloqa> = b.items("aloqalar").filter { it.s("holat") == "faol" && it.s("qarshi_rol").trim().lowercase() == "laboratoriya" }
    .mapNotNull { r -> r["id"].lng()?.let { AosrLabAloqa(it, r.s("qarshi_nom")) } }

fun parseSinovTurlari(b: JsonObject): List<AosrSinovTuri> = b.items("turlar").mapNotNull { r -> r["kalit"].str()?.let { AosrSinovTuri(it, r.s("nom"), r["standart"].str()) } }

fun parseSinovHolatlari(b: JsonObject): Map<Long, AosrSinovHolati> {
    val root = b["natija"].obj() ?: b
    val arr = root["aktlar"].arr() ?: b["natija"].arr() ?: return emptyMap()
    return arr.mapNotNull { it.obj() }.mapNotNull { a ->
        val id = a["aosr_id"].lng() ?: return@mapNotNull null
        val h = a["holat"].obj()
        id to AosrSinovHolati(id, a["bloklangan"].bool() == true, h?.get("nomos").arr()?.mapNotNull { it.obj() }?.map { it.s("nom") }.orEmpty(), h?.get("kutilmoqda").arr()?.mapNotNull { it.obj() }?.map { it.s("nom") }.orEmpty())
    }.toMap()
}

fun parseSorovlar(b: JsonObject): List<AosrSorov> = b.items("sorovlar", "qatorlar").mapNotNull { r ->
    val id = r["id"].lng() ?: return@mapNotNull null
    AosrSorov(id, r.s("sinov_turi"), r.s("sinov_nom"), r.s("holat"), r.s("natija"), r["muddat"].str(), r["kechikkan"].bool() == true, r["majburiy"].bool() != false,
        r["qayta_sinov"].bool() == true, r["protokol_raqam"].str())
}

fun parseImzochilar(b: JsonObject): List<AosrImzochi> {
    val root = b["natija"].obj() ?: b
    return root["imzochilar"].arr()?.mapNotNull { it.obj() }?.mapNotNull { r ->
        val rol = r["rol"].str() ?: return@mapNotNull null
        val e = r["effektiv"].obj()
        AosrImzochi(rol, e?.get("fio").str(), e?.get("lavozim").str(), e?.get("tashkilot").str(), r["yozish"].obj()?.get("obyekt").bool() == true)
    }.orEmpty()
}

fun parseChizmalar(royxat: JsonObject, taasir: JsonObject): AosrChizmalar {
    val a = (royxat["natija"].obj() ?: royxat)["toplamlar"].arr()?.mapNotNull { it.obj() }.orEmpty()
    val varaqlar = a.mapNotNull { r ->
        val id = r["id"].lng() ?: return@mapNotNull null
        val revs = r["revizyalar"].arr()?.mapNotNull { it.obj() }.orEmpty()
        // `joriyRevizyasi`: the highest revision with status `ruxsat`.
        val joriy = revs.filter { it.s("holat") == "ruxsat" }.maxByOrNull { it["revizya"].lng() ?: -1L }
        AosrChizmaVaraq(id, r.s("marka"), r.s("varaq"), r.s("bosqich"), r["egasi"].bool() == true, joriy?.get("revizya").lng()?.toInt(), joriy?.get("ruxsat_vaqti").str(),
            revs.mapNotNull { v -> v["revizya"].lng()?.let { it.toInt() to v["ruxsat_vaqti"].str() } }.toMap())
    }
    val boglar = (taasir["natija"].obj() ?: taasir)["boglanishlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull { r ->
        val tid = r["toplam_id"].lng() ?: return@mapNotNull null
        AosrChizmaBog(tid, r.s("marka"), r.s("varaq"), r.s("bosqich"), r["ishlatilgan"].lng()?.toInt() ?: 0, r["joriy"].lng()?.toInt(), r["aosr_id"].lng())
    }.orEmpty()
    return AosrChizmalar(varaqlar, boglar)
}

/** «КЖ-12 (РД), рев. 3 от 12.11.2026» (`chizmaBolagi`). */
fun aosrChizmaBolagi(marka: String, varaq: String, bosqich: String, revizya: Int, sana: String?): String {
    val m = Regex("^(\\d{4})-(\\d{2})-(\\d{2})").find(sana.orEmpty())
    val s = m?.let { "${it.groupValues[3]}.${it.groupValues[2]}.${it.groupValues[1]}" }.orEmpty()
    return "$marka-$varaq ($bosqich), рев. $revizya${if (s.isNotEmpty()) " от $s" else ""}"
}

/** Auto text of «Chizmalar № / sana»: the drawings the act relies on (current revision), by mark then sheet (numeric-aware). */
fun aosrLoyihaHujjatiMatni(c: AosrChizmalar, aosrId: Long): String {
    data class Q(val marka: String, val varaq: String, val matn: String)
    return c.boglar.filter { it.aosrId == aosrId }.map { b ->
        val rev = b.joriy ?: b.ishlatilgan
        val sana = c.varaqlar.firstOrNull { it.id == b.toplamId }?.sanalar?.get(rev)
        Q(b.marka, b.varaq, aosrChizmaBolagi(b.marka, b.varaq, b.bosqich, rev, sana))
    }.sortedWith { x, y ->
        val m = x.marka.compareTo(y.marka)
        if (m != 0) m else naturalCompare(x.varaq, y.varaq)
    }.joinToString("; ") { it.matn }
}

private fun naturalCompare(a: String, b: String): Int {
    val ra = Regex("\\d+|\\D+").findAll(a).map { it.value }.toList(); val rb = Regex("\\d+|\\D+").findAll(b).map { it.value }.toList()
    for (i in 0 until minOf(ra.size, rb.size)) {
        val x = ra[i]; val y = rb[i]
        val c = if (x[0].isDigit() && y[0].isDigit()) { val p = x.trimStart('0'); val q = y.trimStart('0'); if (p.length != q.length) p.length.compareTo(q.length) else p.compareTo(q) } else x.compareTo(y)
        if (c != 0) return c
    }
    return ra.size.compareTo(rb.size)
}

// ================================================================================================ API

suspend fun AosrApi.qatorMeta(o: Long): KOut<List<AosrQatorMeta>> = call("/api/sb", "POST", AosrWire2.qatorMeta(o)) { b ->
    b["qatorlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull { r ->
        r["id"].lng()?.let { AosrQatorMeta(it, r["ota_id"].lng(), r["tartib"].lng(), r["tur"].str(), r["nom"].str()) }
    }
}

/** act -> linked rows (and volumes). A partial answer is an error: the order must not be guessed from half the links. */
suspend fun AosrApi.aktQatorlari(aosrIds: List<Long>): KOut<Map<Long, Map<Long, Double?>>> {
    val out = LinkedHashMap<Long, MutableMap<Long, Double?>>()
    for (chunk in aosrIds.chunked(100)) {
        val r = call("/api/sb", "POST", AosrWire2.bog(kompaniyaId, chunk, true)) { b -> b["qatorlar"].arr()?.mapNotNull { it.obj() } }
        if (r !is KOut.Ok) return r as KOut.Fail
        for (x in r.v) {
            val a = x["aosr_id"].lng() ?: continue; val q = x["qator_id"].lng() ?: continue
            out.getOrPut(a) { LinkedHashMap() }[q] = x["hajm"].dbl()
        }
    }
    return KOut.Ok(out)
}

suspend fun AosrApi.bogHajm(aosrId: Long, qatorId: Long, hajm: Double?): KOut<Unit> =
    call("/api/sb-yoz", "POST", AosrWire2.bogHajm(kompaniyaId, aosrId, qatorId, hajm, newId())) { Unit }

suspend fun AosrApi.labAloqalar(): KOut<List<AosrLabAloqa>> = call(AosrWire2.aloqalarPath(kompaniyaId), "GET", null) { parseLabAloqalar(it) }
suspend fun AosrApi.sinovTurlari(): KOut<List<AosrSinovTuri>> = call(AosrWire2.sinovTurlariPath(kompaniyaId), "GET", null) { parseSinovTurlari(it) }
suspend fun AosrApi.sinovHolatlari(o: Long): KOut<Map<Long, AosrSinovHolati>> = call(AosrWire2.aosrHolatPath(kompaniyaId, o), "GET", null) { parseSinovHolatlari(it) }
suspend fun AosrApi.sorovlar(o: Long, aosrId: Long): KOut<List<AosrSorov>> = call(AosrWire2.sorovlarPath(kompaniyaId, o, aosrId), "GET", null) { parseSorovlar(it) }
suspend fun AosrApi.sorovYubor(p: AosrSorovForma): KOut<Long?> =
    call("/api/laboratoriya", "POST", AosrWire2.sorovYubor(kompaniyaId, p, newId())) { b -> (b["natija"].obj() ?: b)["id"].lng() ?: -1L }

suspend fun AosrApi.imzochilar(o: Long): KOut<List<AosrImzochi>> = call(AosrWire2.imzochilarPath(kompaniyaId, o), "GET", null) { parseImzochilar(it) }
suspend fun AosrApi.imzochiSaqla(o: Long, rol: String, tashkilot: String, lavozim: String, fio: String): KOut<Unit> =
    call("/api/tomon", "POST", AosrWire2.imzochiSaqla(kompaniyaId, o, rol, tashkilot, lavozim, fio, newId())) { Unit }

suspend fun AosrApi.chizmalar(o: Long): KOut<AosrChizmalar> {
    val a = call(AosrWire2.chizmalarPath(kompaniyaId, o), "GET", null) { it }
    if (a !is KOut.Ok) return a as KOut.Fail
    val b = call(AosrWire2.chizmaTaasiriPath(kompaniyaId, o), "GET", null) { it }
    if (b !is KOut.Ok) return b as KOut.Fail
    return KOut.Ok(parseChizmalar(a.v, b.v))
}

/** Step 1 of the document token flow: spend (the server decides the price; a repeat of the same content is free). */
suspend fun AosrApi.tokenSarfla(sabab: String, xesh: String, obyekt: Long?): KOut<AosrTokenNatija> {
    val opId = newId()
    return call("/api/sb-yoz", "POST", AosrWire2.tokenSarfla(kompaniyaId, opId, AosrWire2.tokenMeta(sabab, xesh, obyekt))) { b ->
        val r = b["natija"].obj() ?: b
        AosrTokenNatija(opId, r["sarflandi"].lng() ?: 0L, r["bepul_takror"].bool() == true)
    }
}
/** Step 2 after the file was delivered (fire-and-forget on the site; a failure here never spoils the file). */
suspend fun AosrApi.tokenYakunla(sarfOpId: String) { call("/api/sb-yoz", "POST", AosrWire2.tokenYakunla(kompaniyaId, sarfOpId)) { Unit } }
/** Delivery failed: the spent token goes back (idempotent on the server). */
suspend fun AosrApi.tokenQaytar(sarfOpId: String, sabab: String): KOut<Unit> =
    call("/api/sb-yoz", "POST", AosrWire2.tokenQaytar(kompaniyaId, sarfOpId, newId(), sabab)) { Unit }

/**
 * `hujjatTokenBilan` of the site: spend first, deliver the file only after a successful spend, then finish the spend (fire-and-forget); when the delivery
 * fails the token is refunded. [yetkaz] returns false / throws on failure. A repeat of the same content (same [xesh]) is free (`bepulTakror`).
 */
suspend fun AosrApi.hujjatTokenBilan(sabab: String, xesh: String, obyekt: Long?, yetkaz: suspend () -> Boolean): KOut<AosrTokenNatija> {
    val s = tokenSarfla(sabab, xesh, obyekt)
    if (s !is KOut.Ok) return s
    val ok = try { yetkaz() } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { false }
    if (!ok) {
        if (s.v.sarflandi > 0) tokenQaytar(s.v.sarfOpId, "Fayl berilmadi")
        return KOut.Fail(KFail.OTHER, "YETKAZILMADI", "Fayl saqlanmadi")
    }
    if (s.v.sarflandi > 0) tokenYakunla(s.v.sarfOpId)
    return s
}

/** The site's message for a token failure; `null` when it is not a token problem. */
fun aosrTokenYetmaydi(f: KOut.Fail): Boolean = f.code?.contains("TOKEN_YETMAYDI") == true || f.message?.contains("TOKEN_YETMAYDI") == true
