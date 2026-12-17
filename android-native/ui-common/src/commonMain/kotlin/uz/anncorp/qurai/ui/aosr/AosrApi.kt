package uz.anncorp.qurai.ui.aosr

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * AOSR requests: the SAME bodies the site sends (frontend/src/api/t2-ijro.ts, t2-aosr.ts, t2-aosr-imzo.ts, t2-aosr-tahrir.ts, t2-tomon.ts) through the app's
 * existing BFF paths (`/api/sb`, `/api/sb-yoz`, `/api/tomon`). No new endpoint. Writes are online only; STEP_UP_KERAK is handled by the transport
 * (the app's existing lock/confirm) and surfaces here as KFail.STEP_UP when the user cancels it.
 */
object AosrWire {
    fun reestr(k: Long, o: Long) = buildJsonObject {
        put("jadval", "t2_aosr_reestr_v2"); put("filtr", "kompaniya_id=eq.$k&obyekt_id=eq.$o"); put("tartib", "yaratildi.desc"); put("limit", 2000)
    }
    fun coverage(o: Long) = buildJsonObject { put("jadval", "t2_aosr_coverage"); put("filtr", "obyekt_id=eq.$o"); put("limit", 20000) }
    fun qatorHolat(o: Long) = buildJsonObject { put("jadval", "t2_aosr_qator_holat"); put("filtr", "obyekt_id=eq.$o"); put("limit", 20000) }
    fun sanaMuammo(k: Long, o: Long) = buildJsonObject {
        put("soro", "aosr_sana_muammo_v1"); put("kompaniya_id", k); put("obyekt_id", o); put("tur", "hammasi"); put("limit", 500)
    }

    private fun JsonObjectBuilderPut(b: kotlinx.serialization.json.JsonObjectBuilder, key: String, v: String, keepBlank: Boolean) {
        if (v.isNotBlank() || keepBlank) b.put(key, v)
    }

    /** `malumot` of aosr_yoz_v2: only editable fields. New act: blank text is omitted; edit: blank text is sent (clears it), blank dates become null. */
    fun malumot(f: AosrForma): JsonObject = buildJsonObject {
        val edit = f.id != null
        put("tur", f.tur); put("blank_varianti", f.blank)
        JsonObjectBuilderPut(this, "raqam", f.raqam.trim(), edit)
        for ((key, v) in listOf("sana" to f.sana, "boshlanish_sana" to f.boshlanish, "tugash_sana" to f.tugash)) {
            if (v.isNotBlank()) put(key, v) else if (edit) put(key, JsonNull)
        }
        JsonObjectBuilderPut(this, "ish_nomi", f.ishNomi.trim(), edit)
        JsonObjectBuilderPut(this, "ish_tavsifi", f.ishTavsifi, edit)
        JsonObjectBuilderPut(this, "loyiha_tashkiloti", f.loyihaTashkiloti, edit)
        JsonObjectBuilderPut(this, "loyiha_hujjati", f.loyihaHujjati, edit)
        JsonObjectBuilderPut(this, "materiallar", f.materiallar, edit)
        JsonObjectBuilderPut(this, "chetlanishlar", f.chetlanishlar, edit)
        JsonObjectBuilderPut(this, "keyingi_ishlar", f.keyingiIshlar, edit)
        put("komissiya", komissiya(f.komissiya))
        // «Tasdiqlangan» is the counterparty's decision: the author never sends it (the server refuses it too).
        if (f.holat == "yangi" || f.holat == "qogoz") put("holat", f.holat)
    }

    fun komissiya(l: List<AosrKom>) = JsonArray(l.map { k ->
        buildJsonObject {
            put("rol", k.rol)
            if (k.fio.isNotBlank()) put("fio", k.fio.trim()); if (k.lavozim.isNotBlank()) put("lavozim", k.lavozim.trim()); if (k.tashkilot.isNotBlank()) put("tashkilot", k.tashkilot.trim())
        }
    })

    fun yoz(k: Long, o: Long, f: AosrForma, opId: String?) = buildJsonObject {
        put("amal", "aosr_yoz_v2"); put("kompaniya_id", k); put("obyekt_id", o); put("malumot", malumot(f))
        f.id?.let { put("id", it) }; f.versiya?.let { put("kutilgan_versiya", it) }
        if (f.id == null && opId != null) put("operation_id", opId)
    }

    fun bogSaqla(aosrIds: List<Long>, qatorIds: List<Long>) = buildJsonObject {
        put("amal", "aosr_bog_saqla"); put("aosr_ids", JsonArray(aosrIds.map { JsonPrimitive(it) })); put("qator_ids", JsonArray(qatorIds.map { JsonPrimitive(it) }))
    }

    fun bekor(id: Long, versiya: Long?) = buildJsonObject { put("amal", "aosr_bekor"); put("id", id); versiya?.let { put("kutilgan_versiya", it) } }

    fun materiallar(l: List<AosrMat>) = JsonArray(l.filter { it.nomi.isNotBlank() }.map { m ->
        buildJsonObject {
            put("nomi", m.nomi.trim())
            if (m.marka.isNotBlank()) put("marka", m.marka.trim()); if (m.xarakteristika.isNotBlank()) put("xarakteristika", m.xarakteristika.trim())
            m.soni?.let { put("soni", it) }; if (m.birlik.isNotBlank()) put("birlik", m.birlik.trim())
        }
    })

    fun tahrirMateriallar(k: Long, aosrId: Long, l: List<AosrMat>, quruq: Boolean, versiya: Long?, opId: String?) = buildJsonObject {
        put("amal", "aosr_tahrir_v1"); put("kompaniya_id", k); put("aosr_id", aosrId)
        put("maydon", buildJsonObject { put("materiallar", materiallar(l)) }); put("dry_run", quruq)
        versiya?.let { put("kutilgan_versiya", it) }; if (!quruq && opId != null) put("operation_id", opId)
    }

    fun komissiyaToldir(k: Long, o: Long, quruq: Boolean, aosrIds: List<Long>?, opId: String?) = buildJsonObject {
        put("amal", "aosr_komissiya_toldir_v1"); put("kompaniya_id", k); put("obyekt_id", o); put("dry_run", quruq)
        if (!aosrIds.isNullOrEmpty()) put("aosr_ids", JsonArray(aosrIds.map { JsonPrimitive(it) }))
        if (!quruq && opId != null) put("operation_id", opId)
    }

    /** [faylTur] `pdf` (the system's blank) or `skan` (the signed copy: the act becomes «qog'ozda imzolangan»). */
    fun faylBiriktir(k: Long, aosrId: Long, documentId: Long, faylTur: String, opId: String) = buildJsonObject {
        put("amal", "aosr_fayl_biriktir_v1"); put("kompaniya_id", k); put("aosr_id", aosrId); put("document_id", documentId)
        put("fayl_tur", faylTur); put("imzolangan", faylTur == "skan"); put("operation_id", opId)
    }

    fun taqdimYubor(k: Long, aloqaId: Long, aosrId: Long, izoh: String, opId: String) = buildJsonObject {
        put("amal", "taqdim_yarat"); put("kompaniya_id", k); put("aloqa_id", aloqaId); put("resurs", "aosr"); put("manba_id", aosrId)
        if (izoh.isBlank()) put("izoh", JsonNull) else put("izoh", izoh.trim()); put("operation_id", opId)
    }

    fun aloqalarPath(k: Long) = "/api/tomon?bolim=aloqalar&kompaniya_id=$k"
    fun taqdimlarPath(k: Long) = "/api/tomon?bolim=taqdimlar&kompaniya_id=$k&yonalish=yuborilgan"
}

/** Result of an upload to the object's documents (platform code: multipart through the app's BffApi). */
fun interface AosrUploader {
    suspend fun upload(obyektId: Long, turi: String, fileName: String, bytes: ByteArray): KOut<Long>
}

class AosrApi(private val tr: KTransport, val kompaniyaId: Long, private val newId: () -> String) {
    private fun <T> KOut<T>.versiyaFix(r: KRes): KOut<T> {
        if (this !is KOut.Fail) return this
        val o = r.body.obj()
        val sabab = o?.get("sabab").str() ?: o?.get("natija").obj()?.get("sabab").str()
        return if (sabab == "versiya") KOut.Fail(KFail.STALE, "STALE_VERSION", message) else this
    }

    private suspend fun <T> call(path: String, method: String, body: JsonObject?, parse: (JsonObject) -> T?): KOut<T> {
        val r = tr.call(path, method, body)
        return r.out(parse).versiyaFix(r)
    }

    suspend fun akts(o: Long): KOut<List<AosrAkt>> =
        call("/api/sb", "POST", AosrWire.reestr(kompaniyaId, o)) { b -> b["qatorlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull(::parseAkt) }

    suspend fun ishlar(o: Long): KOut<List<AosrIsh>> {
        val base = call("/api/sb", "POST", AosrWire.coverage(o)) { b -> b["qatorlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull(::parseIsh) }
        if (base !is KOut.Ok) return base
        // The best act status per row is a separate view; when it is missing the status stays unknown (never guessed).
        val holat = (call("/api/sb", "POST", AosrWire.qatorHolat(o)) { b ->
            b["qatorlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull { r -> r["qator_id"].lng()?.let { id -> id to r["akt_holat"].str() } }?.toMap()
        } as? KOut.Ok)?.v.orEmpty()
        return KOut.Ok(base.v.map { if (holat.containsKey(it.qatorId)) it.copy(aktHolat = holat[it.qatorId]) else it })
    }

    suspend fun sana(o: Long): KOut<AosrSana> = call("/api/sb", "POST", AosrWire.sanaMuammo(kompaniyaId, o)) { parseSana(it) }

    /** Create (id null; operation id = replay guard) or edit (id + version = CAS). Returns the act id. */
    suspend fun saqla(o: Long, f: AosrForma): KOut<Long?> =
        call("/api/sb-yoz", "POST", AosrWire.yoz(kompaniyaId, o, f, if (f.id == null) newId() else null)) { b -> (b["natija"].obj() ?: b)["id"].lng() ?: f.id }

    suspend fun boglash(aosrId: Long, qatorIds: List<Long>): KOut<Unit> =
        call("/api/sb-yoz", "POST", AosrWire.bogSaqla(listOf(aosrId), qatorIds)) { Unit }

    suspend fun bekorQil(a: AosrAkt): KOut<Unit> = call("/api/sb-yoz", "POST", AosrWire.bekor(a.id, a.versiya)) { Unit }

    /** Structured materials: [quruq] = preview of the difference (nothing is written); then the same call with quruq=false saves. */
    suspend fun materiallar(a: AosrAkt, l: List<AosrMat>, quruq: Boolean): KOut<AosrTahrirNatija> =
        call("/api/sb-yoz", "POST", AosrWire.tahrirMateriallar(kompaniyaId, a.id, l, quruq, a.versiya, if (quruq) null else newId())) { b ->
            val r = b["natija"].obj() ?: b
            AosrTahrirNatija(r["ozgargan_soni"].lng()?.toInt() ?: 0, r["ozgaradi"].obj()?.keys?.toList().orEmpty())
        }

    suspend fun komissiyaToldir(o: Long, quruq: Boolean): KOut<AosrToldir> =
        call("/api/sb-yoz", "POST", AosrWire.komissiyaToldir(kompaniyaId, o, quruq, null, if (quruq) null else newId())) { b ->
            val r = b["natija"].obj() ?: b
            AosrToldir(r["toldirildi"].lng()?.toInt() ?: 0, r["otkazildi"].arr()?.size ?: 0)
        }

    suspend fun faylBiriktir(aosrId: Long, documentId: Long, faylTur: String): KOut<String?> =
        call("/api/sb-yoz", "POST", AosrWire.faylBiriktir(kompaniyaId, aosrId, documentId, faylTur, newId())) { b -> (b["natija"].obj() ?: b)["holat"].str() }

    suspend fun taqdimlar(): KOut<Map<Long, AosrTaqdim>> =
        call(AosrWire.taqdimlarPath(kompaniyaId), "GET", null) { aosrTaqdimHolatlari(parseTaqdimlar(it)) }

    suspend fun aloqalar(): KOut<List<AosrAloqa>> = call(AosrWire.aloqalarPath(kompaniyaId), "GET", null) { parseAloqalar(it) }

    suspend fun yubor(aloqaId: Long, aosrId: Long, izoh: String): KOut<Unit> =
        call("/api/tomon", "POST", AosrWire.taqdimYubor(kompaniyaId, aloqaId, aosrId, izoh, newId())) { Unit }
}

data class AosrTahrirNatija(val ozgargan: Int, val maydonlar: List<String>)
data class AosrToldir(val toldirildi: Int, val otkazildi: Int)
