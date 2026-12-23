package uz.anncorp.qurai.ui.aosr

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * Act life cycle and completeness of the site (lib/aosr-hayot.ts, lib/hujjat-toliqlik.ts, api/t2-aosr-hayot.ts): automatic drafts,
 * the honest signature state, approve / move / copy. Derived only; the stored state is never changed by these rules.
 */

/** A server older than the life-cycle migration sends no `skan_bor`: the write actions stay closed. */
fun aosrHayotTayyor(akts: List<AosrAkt>): Boolean = akts.all { it.skanBor != null }

fun aosrQoralamaSababNomi(t: (String) -> String, s: String): String = when (s) {
    "belgilangan" -> t("qo‘lda qoralama deb belgilangan"); "avto_izoh" -> t("tizim izohida «avto»")
    "avto_raqam" -> t("avtomatik raqam"); "smeta_sarlavha" -> t("nomi smeta bo‘lim sarlavhasi, matni yo‘q"); else -> s
}

enum class AosrImzo { IMZOLANGAN, SKAN_YOQ, TEKSHIRILMAGAN, BELGISIZ }

/** «Signed» only with a scanned file; when the server says nothing about the scan it is not assumed. */
fun aosrImzoHolati(a: AosrAkt): AosrImzo = when {
    a.holat != "qogoz" && a.holat != "tasdiqlangan" -> AosrImzo.BELGISIZ
    a.skanBor == true -> AosrImzo.IMZOLANGAN
    a.skanBor == false -> AosrImzo.SKAN_YOQ
    else -> AosrImzo.TEKSHIRILMAGAN
}

fun aosrImzoNomi(t: (String) -> String, i: AosrImzo): String? = when (i) {
    AosrImzo.IMZOLANGAN -> t("Imzolangan (skan bor)"); AosrImzo.SKAN_YOQ -> t("Imzo belgisi bor, skan yo‘q")
    AosrImzo.TEKSHIRILMAGAN -> t("Imzo belgisi bor, skan tekshirilmagan"); AosrImzo.BELGISIZ -> null
}

enum class AosrKamchilik { BOGLANISH, SANA, IMZO, FAYL }

fun aosrKamchiliklari(a: AosrAkt): List<AosrKamchilik> = buildList {
    if ((a.boglanganIsh ?: 0) == 0) add(AosrKamchilik.BOGLANISH)
    if (a.sana == null) add(AosrKamchilik.SANA)
    if (a.komissiya.isEmpty() || a.komissiya.any { it.fio.isBlank() }) add(AosrKamchilik.IMZO)
    if (a.pdfUrl == null) add(AosrKamchilik.FAYL)
}

fun aosrKamchilikNomi(t: (String) -> String, k: AosrKamchilik): String = when (k) {
    AosrKamchilik.BOGLANISH -> t("smetaga bog‘lanmagan"); AosrKamchilik.SANA -> t("sana yo‘q")
    AosrKamchilik.IMZO -> t("imzochi yo‘q"); AosrKamchilik.FAYL -> t("fayl yo‘q")
}

/** Completeness counts over the real acts: cancelled acts are not counted, automatic drafts are counted apart. */
data class AosrToliqlik(val haqiqiy: Int, val toliq: Int, val qoralama: Int, val soni: Map<AosrKamchilik, Int>)

fun aosrToliqlik(akts: List<AosrAkt>): AosrToliqlik {
    val bekorEmas = akts.filter { it.holat != "bekor" }
    val faol = bekorEmas.filter { !aosrAvtoQoralama(it) }
    val kam = faol.map(::aosrKamchiliklari)
    return AosrToliqlik(faol.size, kam.count { it.isEmpty() }, bekorEmas.size - faol.size, AosrKamchilik.entries.associateWith { k -> kam.count { k in it } })
}

// ---------------------------------------------------------------- writes (the same bodies as the site, /api/sb-yoz)

object AosrHayotWire {
    fun tasdiqla(k: Long, ids: List<Long>, opId: String) = buildJsonObject {
        put("amal", "aosr_tasdiqla_v1"); put("kompaniya_id", k); put("aosr_ids", JsonArray(ids.take(500).map { JsonPrimitive(it) }))
        put("qoralama", false); put("dry_run", false); put("operation_id", opId)
    }

    fun kochir(k: Long, aosrId: Long, obyektId: Long, sabab: String, versiya: Long?, yangiRaqam: String, opId: String) = buildJsonObject {
        put("amal", "aosr_kochir_v1"); put("kompaniya_id", k); put("aosr_id", aosrId); put("obyekt_id", obyektId); put("sabab", sabab.trim())
        versiya?.let { put("kutilgan_versiya", it) }; if (yangiRaqam.isNotBlank()) put("yangi_raqam", yangiRaqam.trim())
        put("dry_run", false); put("operation_id", opId)
    }

    fun nusxa(k: Long, manbaId: Long, obyektlar: List<Long>, opId: String) = buildJsonObject {
        put("amal", "aosr_nusxa_v1"); put("kompaniya_id", k); put("manba_aosr_id", manbaId)
        put("nusxalar", JsonArray(obyektlar.map { o -> buildJsonObject { put("obyekt_id", o) } }))
        put("dry_run", false); put("operation_id", opId)
    }
}

/** How many were done and why the others were not (server codes, shown as they are). */
data class AosrHayotNatija(val soni: Int, val otkazildi: List<String>)

private fun natija(o: JsonObject): JsonObject = o["natija"].obj() ?: o
private fun sabablar(o: JsonObject) = o["otkazildi"].arr()?.mapNotNull { it.obj() }?.mapNotNull { it["sabab"].str() }.orEmpty()

/** `{ok:true}` alone is not success: the list of the changed acts must be there. */
suspend fun AosrApi.tasdiqla(ids: List<Long>, opId: String = newId()): KOut<AosrHayotNatija> =
    call("/api/sb-yoz", "POST", AosrHayotWire.tasdiqla(kompaniyaId, ids, opId)) { b ->
        val n = natija(b)
        n["aosr_ids"].arr()?.let { AosrHayotNatija(it.size, sabablar(n)) }
    }

suspend fun AosrApi.kochir(a: AosrAkt, obyektId: Long, sabab: String, yangiRaqam: String, opId: String = newId()): KOut<String?> {
    var raqam: String? = null
    val r = call("/api/sb-yoz", "POST", AosrHayotWire.kochir(kompaniyaId, a.id, obyektId, sabab, a.versiya, yangiRaqam, opId)) { b ->
        val n = natija(b)
        if (n["aosr_id"].lng() != a.id || n["obyekt_id"].lng() != obyektId) null else { raqam = n["raqam"].str(); true }
    }
    return if (r is KOut.Ok) KOut.Ok(raqam) else r as KOut.Fail
}

suspend fun AosrApi.nusxa(manbaId: Long, obyektlar: List<Long>, opId: String = newId()): KOut<AosrHayotNatija> =
    call("/api/sb-yoz", "POST", AosrHayotWire.nusxa(kompaniyaId, manbaId, obyektlar, opId)) { b ->
        val n = natija(b)
        n["yaratildi"].arr()?.let { AosrHayotNatija(it.size, sabablar(n)) }
    }
