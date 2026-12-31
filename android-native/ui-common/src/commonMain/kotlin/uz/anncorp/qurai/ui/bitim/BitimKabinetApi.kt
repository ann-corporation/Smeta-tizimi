package uz.anncorp.qurai.ui.bitim

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str
import uz.anncorp.qurai.ui.kompaniya.urlKod

/*
 * Bitim cabinets "taqdimlar", "murojaatlar", "loyihachi" (site: /admin/taqdimlar, /admin/murojaatlar, /admin/loyihachi) as ONE implementation for
 * Windows and Android. Every call is an EXISTING endpoint (`/api/tomon`, `/api/loyihachi`) with the SAME bodies the site's api/t2-tomon.ts and
 * api/t2-loyihachi.ts send; the server decides permissions. Nothing is computed here; unknown stays null (shown as a dash).
 */

data class BAloqa(val id: Long, val nom: String, val holat: String)
data class BTaqdim(
    val id: Long, val resurs: String, val manbaId: Long?, val holat: String, val yonalish: String?, val tomon: String, val izoh: String,
    val yuborilgan: String?, val kelgan: Boolean, val butunlikOk: Boolean?,
)
data class BIzoh(val kim: String, val matn: String, val vaqt: String?)
data class BTaqdimTafsilot(val taqdim: BTaqdim, val izohlar: List<BIzoh>, val sabab: String?)
data class BMurojaat(
    val id: Long, val turi: String, val sarlavha: String, val matn: String, val holat: String, val muhimlik: String, val muddat: String?, val tomon: String,
    val menga: Boolean?, val beruvchi: Boolean?, val obyektId: Long?, val joy: String,
)
data class BJavob(val kim: String, val matn: String, val vaqt: String?)
data class BMurojaatTafsilot(val m: BMurojaat, val javoblar: List<BJavob>)
data class BTur(val kod: String, val nom: String)
data class BObyekt(val id: Long, val nom: String)
data class BToplam(val id: Long, val marka: String, val varaq: String, val bosqich: String, val nom: String, val obyektId: Long?, val revizyalar: List<BRevizya>)
data class BRevizya(val id: Long, val raqam: Int?, val holat: String, val izoh: String)
data class BSanoq(val kalit: String, val son: Long?)

/** Loyihachi "Bugun" counters as the server returns them: key -> number (null when the server sent no number). */
data class BBugun(val sanoq: List<BSanoq>)

object BBody {
    fun taqdimQaytar(k: Long, taqdimId: Long, sabab: String?) = buildJsonObject {
        put("amal", "taqdim_qaytar"); put("kompaniya_id", k); put("taqdim_id", taqdimId); if (!sabab.isNullOrBlank()) put("sabab", sabab.trim())
    }
    fun taqdimIzoh(k: Long, taqdimId: Long, matn: String) = buildJsonObject {
        put("amal", "izoh"); put("kompaniya_id", k); put("taqdim_id", taqdimId); put("matn", matn.trim())
    }
    /** [dalil] bo'sh bo'lmasa sayt `eslatmaYoz` tanasi (remark / predpisaniya + obyekt + foto bir tranzaksiyada): `document_ids` (+ `qator_id: null`). */
    fun murojaatYarat(k: Long, aloqaId: Long, turi: String, sarlavha: String, matn: String?, muhimlik: String, muddat: String?, obyektId: Long?, joy: String?, op: String, dalil: List<Long> = emptyList()) = buildJsonObject {
        put("amal", "murojaat_yarat"); put("kompaniya_id", k); put("aloqa_id", aloqaId); put("turi", turi); put("sarlavha", sarlavha.trim())
        if (!matn.isNullOrBlank()) put("matn", matn.trim()); put("muhimlik", muhimlik)
        if (!muddat.isNullOrBlank()) put("muddat", muddat)
        if (obyektId != null) put("obyekt_id", obyektId); if (!joy.isNullOrBlank()) put("joy", joy.trim())
        if (dalil.isNotEmpty()) { put("qator_id", JsonNull); put("document_ids", JsonArray(dalil.map { kotlinx.serialization.json.JsonPrimitive(it) })) }
        put("operation_id", op)
    }
    /** [dalil] = `murojaat_dalil` hujjat id lari (sayt `murojaatJavob(..., documentIds)`; bo'sh bo'lsa maydon yuborilmaydi). */
    fun murojaatJavob(k: Long, id: Long, matn: String, dalil: List<Long> = emptyList()) = buildJsonObject {
        put("amal", "murojaat_javob"); put("kompaniya_id", k); put("murojaat_id", id); put("matn", matn.trim())
        if (dalil.isNotEmpty()) put("document_ids", JsonArray(dalil.map { kotlinx.serialization.json.JsonPrimitive(it) }))
    }
    fun murojaatQaror(k: Long, id: Long, qaror: String, izoh: String?) = buildJsonObject {
        put("amal", "murojaat_qaror"); put("kompaniya_id", k); put("murojaat_id", id); put("qaror", qaror); if (!izoh.isNullOrBlank()) put("izoh", izoh.trim())
    }
    fun murojaatBekor(k: Long, id: Long, sabab: String) = buildJsonObject {
        put("amal", "murojaat_bekor"); put("kompaniya_id", k); put("murojaat_id", id); put("sabab", sabab.trim())
    }
    fun toplamSaqla(k: Long, aloqaId: Long, obyektId: Long, bosqich: String, marka: String, varaq: String, nom: String?, op: String) = buildJsonObject {
        put("amal", "toplam_saqla"); put("kompaniya_id", k); put("aloqa_id", aloqaId); put("obyekt_id", obyektId); put("bosqich", bosqich)
        put("marka", marka.trim()); put("varaq", varaq.trim()); if (!nom.isNullOrBlank()) put("nom", nom.trim()); put("operation_id", op)
    }
    /** [documentId] = `chizma` turida yuklangan chizma fayli (sayt `revizyaYarat({ documentId })` → `document_id`). */
    fun revizyaYarat(k: Long, toplamId: Long, ozgarish: String?, taasir: String?, op: String, documentId: Long? = null) = buildJsonObject {
        put("amal", "revizya_yarat"); put("kompaniya_id", k); put("toplam_id", toplamId)
        if (documentId != null) put("document_id", documentId)
        if (!ozgarish.isNullOrBlank()) put("ozgarish_izohi", ozgarish.trim()); if (!taasir.isNullOrBlank()) put("taasir_izoh", taasir.trim()); put("operation_id", op)
    }
    fun taklifYoz(k: Long, revizyaId: Long, tur: String, nom: String, birlik: String?, hajm: Double?, izoh: String?) = buildJsonObject {
        put("amal", "taklif_yoz"); put("kompaniya_id", k); put("revizya_id", revizyaId); put("tur", tur); put("nom", nom.trim())
        if (!birlik.isNullOrBlank()) put("birlik", birlik.trim()); if (hajm != null) put("hajm", hajm); if (!izoh.isNullOrBlank()) put("izoh", izoh.trim())
    }
    fun chiqar(k: Long, revizyaId: Long, aloqaIdlar: List<Long>, izoh: String?) = buildJsonObject {
        put("amal", "chiqar"); put("kompaniya_id", k); put("revizya_id", revizyaId)
        put("aloqa_idlar", JsonArray(aloqaIdlar.map { kotlinx.serialization.json.JsonPrimitive(it) })); if (!izoh.isNullOrBlank()) put("izoh", izoh.trim())
    }
    fun revizyaBekor(k: Long, revizyaId: Long, sabab: String?) = buildJsonObject {
        put("amal", "bekor"); put("kompaniya_id", k); put("revizya_id", revizyaId); if (!sabab.isNullOrBlank()) put("sabab", sabab.trim())
    }
}

val MUHIMLIK = listOf("past", "oddiy", "yuqori", "kritik")
val TAKLIF_TURI = listOf("qoshimcha", "zamena", "olib_tashlash", "hajm")
val CHIZMA_BOSQICH = listOf("PD", "RD")

class BitimKabinetApi(private val tr: KTransport, private val k: Long, private val newOp: () -> String) {
    /** Forma bilan bog'liq operatsiya kaliti (xatodan keyin qayta bosish bir xil kalitni yuboradi). */
    fun yangiOp(): String = newOp()
    private suspend fun tget(q: String) = tr.call("/api/tomon?$q&kompaniya_id=$k", "GET", null)
    private suspend fun post(b: JsonObject) = tr.call("/api/tomon", "POST", b)
    private suspend fun lget(q: String) = tr.call("/api/loyihachi?$q&kompaniya_id=$k", "GET", null)
    private suspend fun lpost(b: JsonObject) = tr.call("/api/loyihachi", "POST", b)

    private fun JsonObject.list(): List<JsonObject> = (get("natija").arr() ?: get("qatorlar").arr() ?: JsonArray(emptyList())).mapNotNull { it.obj() }
    private fun unit(r: KRes): KOut<Unit> = r.out { Unit }

    suspend fun aloqalar(): KOut<List<BAloqa>> = tget("bolim=aloqalar").out { o -> o.list().mapNotNull(::aloqa) }
    suspend fun obyektlar(): KOut<List<BObyekt>> = tget("bolim=obyektlar").out { o -> o.list().mapNotNull { e -> e["id"].lng()?.let { BObyekt(it, e["nom"].str() ?: "#$it") } } }
    suspend fun turlar(): KOut<List<BTur>> = tget("bolim=murojaat_turlari").out { o -> o.list().mapNotNull { e -> e["kod"].str()?.let { BTur(it, e["nom"].str() ?: it) } } }

    suspend fun taqdimlar(kelgan: Boolean, holat: String? = null): KOut<List<BTaqdim>> =
        tget("bolim=taqdimlar&yonalish=${if (kelgan) "kelgan" else "yuborilgan"}" + (holat?.let { "&holat=" + urlKod(it) } ?: "")).out { o -> o.list().mapNotNull { taqdim(it, kelgan) } }
    suspend fun taqdim(id: Long, kelgan: Boolean): KOut<BTaqdimTafsilot> = tget("bolim=taqdim&taqdim_id=$id").out { o ->
        val t = taqdim(o["taqdim"].obj() ?: o, kelgan) ?: return@out null
        BTaqdimTafsilot(t, (o["izohlar"].arr() ?: JsonArray(emptyList())).mapNotNull { it.obj() }.map { BIzoh(it["kim"].str() ?: it["muallif"].str() ?: "", it["matn"].str() ?: "", it["vaqt"].str() ?: it["yaratilgan"].str()) }, o["sabab"].str())
    }
    suspend fun taqdimQaytar(id: Long, sabab: String?) = unit(post(BBody.taqdimQaytar(k, id, sabab)))
    suspend fun taqdimIzoh(id: Long, matn: String) = unit(post(BBody.taqdimIzoh(k, id, matn)))

    suspend fun murojaatlar(menga: Boolean, holat: String? = null): KOut<List<BMurojaat>> =
        tget("bolim=murojaatlar&yonalish=${if (menga) "menga" else "mendan"}" + (holat?.let { "&holat=" + urlKod(it) } ?: "")).out { o -> o.list().mapNotNull(::murojaat) }
    suspend fun murojaat(id: Long): KOut<BMurojaatTafsilot> = tget("bolim=murojaat&murojaat_id=$id").out { o ->
        val m = murojaat(o["murojaat"].obj() ?: o) ?: return@out null
        BMurojaatTafsilot(m, (o["javoblar"].arr() ?: JsonArray(emptyList())).mapNotNull { it.obj() }.map { BJavob(it["kim"].str() ?: it["muallif"].str() ?: "", it["matn"].str() ?: "", it["vaqt"].str() ?: it["yaratilgan"].str()) })
    }
    suspend fun murojaatYarat(aloqaId: Long, turi: String, sarlavha: String, matn: String?, muhimlik: String, muddat: String?, obyektId: Long?, joy: String?, dalil: List<Long> = emptyList(), op: String = newOp()) =
        unit(post(BBody.murojaatYarat(k, aloqaId, turi, sarlavha, matn, muhimlik, muddat, obyektId, joy, op, dalil)))
    suspend fun murojaatJavob(id: Long, matn: String, dalil: List<Long> = emptyList()) = unit(post(BBody.murojaatJavob(k, id, matn, dalil)))
    suspend fun murojaatQaror(id: Long, qaror: String, izoh: String?) = unit(post(BBody.murojaatQaror(k, id, qaror, izoh)))
    suspend fun murojaatBekor(id: Long, sabab: String) = unit(post(BBody.murojaatBekor(k, id, sabab)))

    suspend fun bugun(): KOut<BBugun> = lget("bolim=bugun").out { o ->
        val src = o["natija"].obj() ?: o
        BBugun(src.entries.filter { it.key != "ok" }.mapNotNull { (key, v) -> if (v is kotlinx.serialization.json.JsonPrimitive && v !is JsonNull) BSanoq(key, v.content.toDoubleOrNull()?.toLong()) else null })
    }
    suspend fun toplamlar(): KOut<List<BToplam>> = lget("bolim=royxat").out { o ->
        // t2_chizma_royxat_v1 answers `toplamlar`; the other two names are what older answers used.
        (o["toplamlar"].arr()?.mapNotNull { it.obj() } ?: o.list()).mapNotNull(::toplam)
    }
    suspend fun toplamSaqla(aloqaId: Long, obyektId: Long, bosqich: String, marka: String, varaq: String, nom: String?) =
        unit(lpost(BBody.toplamSaqla(k, aloqaId, obyektId, bosqich, marka, varaq, nom, newOp())))
    suspend fun revizyaYarat(toplamId: Long, ozgarish: String?, taasir: String?, documentId: Long? = null) = unit(lpost(BBody.revizyaYarat(k, toplamId, ozgarish, taasir, newOp(), documentId)))
    suspend fun taklifYoz(revizyaId: Long, tur: String, nom: String, birlik: String?, hajm: Double?, izoh: String?) = unit(lpost(BBody.taklifYoz(k, revizyaId, tur, nom, birlik, hajm, izoh)))
    /** `true` — server revizyani avval buyurtmachiga yubordi (ishga ruxsat); pudratchiga hali yetmagan. */
    suspend fun chiqar(revizyaId: Long, aloqaIdlar: List<Long>, izoh: String?): KOut<Boolean> =
        lpost(BBody.chiqar(k, revizyaId, aloqaIdlar, izoh)).out { it["buyurtmachida"].bool() == true }
    suspend fun revizyaBekor(revizyaId: Long, sabab: String?) = unit(lpost(BBody.revizyaBekor(k, revizyaId, sabab)))

    private fun aloqa(e: JsonObject): BAloqa? {
        val id = e["id"].lng() ?: e["aloqa_id"].lng() ?: return null
        return BAloqa(id, e["tomon_nom"].str() ?: e["nom"].str() ?: e["tomon"].str() ?: "#$id", e["holat"].str() ?: "")
    }
    private fun taqdim(e: JsonObject, kelganDef: Boolean): BTaqdim? {
        val id = e["id"].lng() ?: e["taqdim_id"].lng() ?: return null
        return BTaqdim(id, e["resurs"].str() ?: "", e["manba_id"].lng(), e["holat"].str() ?: "", e["yonalish"].str(), e["tomon_nom"].str() ?: e["tomon"].str() ?: "",
            e["izoh"].str() ?: "", e["yuborilgan"].str() ?: e["yaratilgan"].str(), e["yonalish"].str()?.let { it == "kelgan" } ?: kelganDef, e["butunlik_ok"].bool())
    }
    private fun murojaat(e: JsonObject): BMurojaat? {
        val id = e["id"].lng() ?: e["murojaat_id"].lng() ?: return null
        return BMurojaat(id, e["turi"].str() ?: "", e["sarlavha"].str() ?: "", e["matn"].str() ?: "", e["holat"].str() ?: "", e["muhimlik"].str() ?: "oddiy", e["muddat"].str(),
            e["tomon_nom"].str() ?: e["tomon"].str() ?: "", e["menga"].bool(), e["men_beruvchiman"].bool(), e["obyekt_id"].lng(), e["joy"].str() ?: "")
    }
    private fun toplam(e: JsonObject): BToplam? {
        val id = e["id"].lng() ?: e["toplam_id"].lng() ?: return null
        val rev = (e["revizyalar"].arr() ?: JsonArray(emptyList())).mapNotNull { it.obj() }.mapNotNull { r ->
            r["id"].lng()?.let { BRevizya(it, r["revizya"].lng()?.toInt(), r["holat"].str() ?: "", r["ozgarish_izohi"].str() ?: "") }
        }
        return BToplam(id, e["marka"].str() ?: "", e["varaq"].str() ?: "", e["bosqich"].str() ?: "", e["nom"].str() ?: "", e["obyekt_id"].lng(), rev)
    }
}

/** Client-side form checks that mirror the site's disabled buttons (the server re-checks everything). Returns a text key (Uzbek) or null if fine. */
object BTekshir {
    fun sarlavha(s: String) = if (s.trim().length < 3) "Sarlavha kamida 3 belgi" else null
    fun javob(s: String) = if (s.trim().length < 3) "Javob matni kamida 3 belgi" else null
    fun sabab(s: String) = if (s.trim().length < 3) "Sabab kamida 3 belgi" else null
    fun toplam(marka: String, varaq: String) = if (marka.isBlank() || varaq.isBlank()) "Marka va varaq raqami kerak" else null
}

/** Taqdim decision buttons the site shows: only an incoming taqdim in holat yuborilgan / ko_rilmoqda; qabul only when the integrity check is not false. */
fun taqdimQarorlari(t: BTaqdim): List<String> =
    if (t.kelgan && (t.holat == "yuborilgan" || t.holat == "ko_rilmoqda")) buildList { if (t.holat == "yuborilgan") add("korilmoqda"); if (t.butunlikOk != false) add("qabul"); add("tuzatish"); add("rad") } else emptyList()
fun taqdimQaytarishMumkin(t: BTaqdim) = !t.kelgan && t.holat == "yuborilgan"

/**
 * Murojaat yaratishda dalil (foto / fayl) bilan yuborish mumkinmi. Server dalilni yaratish bilan BIR tranzaksiyada faqat eslatma yadrosi (turi remark / predpisaniya + obyekt) orqali
 * qabul qiladi; sayt boshqa turlarda yaratgandan keyin alohida `murojaat_hujjat` chaqiradi — u qurilmaga ochilmagan (saytda qoladi). Fayl yuklash uchun obyekt ham kerak (yuklash obyekt ostida).
 */
fun murojaatDalilMumkin(turi: String?, obyektId: Long?): Boolean = obyektId != null && (turi == "remark" || turi == "predpisaniya")

/** Javobga dalil biriktirish: fayl obyekt ostida yuklanadi — murojaatning obyekti yo'q bo'lsa tanlab bo'lmaydi. */
fun javobDalilMumkin(m: BMurojaat): Boolean = m.obyektId != null
