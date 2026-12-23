package uz.anncorp.smeta.core.skaner

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import uz.anncorp.smeta.core.data.safeFileName
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.UPLOAD_MAX_BYTES
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.sha256Hex
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.data.uploadForm
import java.util.UUID

/*
 * A scan in the outbox. 1) upload the PDF (canonical upload, operation_id = outbox id, sha256 = content), 2) link it to the chosen
 * place. Progress is saved in the entry, so a retry resumes and a replay never creates a second document. A scan is a COPY of a
 * paper document: it is never sent with `imzolangan` and never presented as an electronic signature.
 */

const val KIND_SKAN = "skaner_v1"
private const val SKAN_KOD_BOR = "SKAN_BOR"

@Serializable
data class SkanFayl(val yol: String, val sha256: String)

@Serializable
data class SkanIsh(
    val kompaniyaId: Long,
    /** null = company-level file (a contract without an object). */
    val obyektId: Long?,
    val manzil: SkanManzil,
    val manzilId: Long? = null,
    /** Chat destination (conversation id). */
    val suhbat: String? = null,
    val nom: String,
    val pdf: SkanFayl,
    /** Page images: sent only for a warehouse receipt (they become the receipt's photo evidence). */
    val betlar: List<SkanFayl> = emptyList(),
    val sana: String,
    val izoh: String? = null,
    val hujjatId: Long? = null,
    val bogBet: Int = 0,
) {
    fun json(): String = SKAN_JSON.encodeToString(serializer(), this)
}

private val SKAN_JSON = Json { ignoreUnknownKeys = true }

fun skanIshOqi(payload: String): SkanIsh? = runCatching { SKAN_JSON.decodeFromString(SkanIsh.serializer(), payload) }.getOrNull()

/** Stable UUID derived from the outbox id, so each server step has its own idempotency key. */
fun skanOp(id: String, qadam: String): String = UUID.nameUUIDFromBytes("$id:$qadam".toByteArray()).toString()

private fun rad(status: Int, code: String, matn: String = code) =
    ApiResult(status, buildJsonObject { put("ok", false); put("code", code); put("error", matn) }, code)

private fun ApiResult.radmi(): Boolean = !ok || (body.obj()?.get("ok") as? JsonPrimitive)?.booleanOrNull == false

class SkanYuboruvchi(
    private val api: BffApi,
    private val oqi: (String) -> ByteArray?,
    private val saqla: suspend (id: String, payload: String) -> Unit,
    /** Sends one chat text message (`/api/suhbat` yubor); the answer is mapped to an [ApiResult]. */
    private val suhbatga: suspend (suhbat: String, klientId: String, matn: String) -> ApiResult,
) {
    private sealed interface Yuklov {
        data class Ha(val id: Long) : Yuklov
        data class Yoq(val r: ApiResult) : Yuklov
    }

    private suspend fun yukla(ish: SkanIsh, f: SkanFayl, turi: String, op: String, fayl: String): Yuklov {
        val b = oqi(f.yol) ?: return Yuklov.Yoq(rad(422, "FILE_MISSING"))
        if (sha256Hex(b) != f.sha256) return Yuklov.Yoq(rad(422, "FILE_CORRUPT"))
        if (b.size > UPLOAD_MAX_BYTES) return Yuklov.Yoq(rad(413, "TOO_LARGE"))
        val oid = ish.obyektId
        val r = if (oid != null) api.upload(ish.kompaniyaId, oid, uploadForm(ish.kompaniyaId, oid, turi, op, fayl, b))
        else api.tizimUpload(ish.kompaniyaId, null, kompaniyaForm(ish.kompaniyaId, turi, op, fayl, b))
        if (r.radmi()) return Yuklov.Yoq(r)
        val doc = r.body.obj()?.get("document_id").num()?.toLong()?.takeIf { it > 0 } ?: return Yuklov.Yoq(rad(502, "BAD_SHAPE"))
        return Yuklov.Ha(doc)
    }

    suspend fun yubor(id: String, payload: String): ApiResult {
        var ish = skanIshOqi(payload) ?: return rad(422, "BAD_PAYLOAD")
        var hujjat = ish.hujjatId
        if (hujjat == null) {
            val turi = when (ish.manzil) { SkanManzil.AOSR -> "aosr_skan"; SkanManzil.SHARTNOMA -> "shartnoma"; else -> "hujjat" }
            when (val y = yukla(ish, ish.pdf, turi, id, "${ish.nom}.pdf")) {
                is Yuklov.Yoq -> return y.r
                is Yuklov.Ha -> hujjat = y.id
            }
            ish = ish.copy(hujjatId = hujjat); saqla(id, ish.json())
        }
        val mid = ish.manzilId
        when (ish.manzil) {
            SkanManzil.FAYL -> Unit
            SkanManzil.AOSR -> {
                val r = api.bff("/api/sb-yoz", "POST", buildJsonObject {
                    put("amal", "aosr_fayl_biriktir_v1"); put("kompaniya_id", ish.kompaniyaId); put("aosr_id", mid ?: 0L)
                    put("document_id", hujjat); put("fayl_tur", "skan"); put("operation_id", skanOp(id, "aosr"))
                })
                if (r.radmi()) return r
            }
            SkanManzil.SHARTNOMA -> {
                val r = api.bff("/api/sb-yoz", "POST", buildJsonObject {
                    put("amal", "shartnoma_hujjat_bogla_v1"); put("kompaniya_id", ish.kompaniyaId); put("shartnoma_id", mid ?: 0L)
                    put("document_id", hujjat); put("operation_id", skanOp(id, "shartnoma"))
                })
                if (r.radmi()) return r
            }
            SkanManzil.F2 -> {
                val r = f2Bogla(ish, id, mid ?: 0L, hujjat)
                if (r.radmi()) return r
            }
            SkanManzil.KIRIM -> {
                val oid = ish.obyektId ?: return rad(422, "BAD_PAYLOAD")
                for (i in ish.bogBet until ish.betlar.size) {
                    val doc = when (val y = yukla(ish, ish.betlar[i], "foto_dalil", skanOp(id, "bet$i"), "nakladnoy-${i + 1}.jpg")) {
                        is Yuklov.Yoq -> return y.r
                        is Yuklov.Ha -> y.id
                    }
                    val r = api.bff("/api/foto-dalil", "POST", buildJsonObject {
                        put("amal", "bogla"); put("kompaniya_id", ish.kompaniyaId); put("obyekt_id", oid); put("document_id", doc)
                        put("manba_turi", "ombor_kirim"); put("manba_id", mid ?: 0L); put("sana", ish.sana)
                        put("izoh", (ish.izoh ?: ish.nom).take(500)); put("operation_id", skanOp(id, "bog$i"))
                    })
                    if (r.radmi()) return r
                    ish = ish.copy(bogBet = i + 1); saqla(id, ish.json())
                }
            }
            SkanManzil.CHAT -> {
                // The chat has no attachments: the message names the file that now lives in the object's files.
                val r = suhbatga(ish.suhbat ?: return rad(422, "BAD_PAYLOAD"), skanOp(id, "chat"), ish.izoh ?: ish.nom)
                if (r.radmi()) return r
            }
        }
        return ApiResult(200, buildJsonObject { put("ok", true) })
    }

    /** Writes the scan reference into the act's paper details, only when no other scan is recorded there. */
    private suspend fun f2Bogla(ish: SkanIsh, id: String, aktId: Long, hujjat: Long): ApiResult {
        val o = api.bff("/api/hujjat-nazorat?amal=akt-rekvizit&kompaniya_id=${ish.kompaniyaId}&akt_id=$aktId", "GET")
        if (o.radmi()) return o
        val t = o.body.obj() ?: return rad(502, "BAD_SHAPE")
        val versiya = t["versiya"].num()?.toLong() ?: return rad(502, "BAD_SHAPE")
        val bor = t["rekvizit"].obj()?.get("skan_ref").str()
        val ref = "hujjat:$hujjat"
        if (bor == ref) return ApiResult(200, buildJsonObject { put("ok", true) })
        if (!bor.isNullOrBlank()) return rad(409, SKAN_KOD_BOR, "Bu aktda boshqa skan qayd etilgan. Fayl obyekt fayllariga saqlandi.")
        return api.bff("/api/sb-yoz", "POST", buildJsonObject {
            put("amal", "akt_rekvizit_yoz_v1"); put("kompaniya_id", ish.kompaniyaId); put("akt_id", aktId); put("kutilgan_versiya", versiya)
            putJsonObject("maydonlar") { put("skan_ref", ref); put("skan_manba", "Mobil skaner (qog'oz nusxa)") }
            put("sabab", "Qog'oz nusxa skaneri"); put("operation_id", skanOp(id, "f2"))
        })
    }
}

private fun kompaniyaForm(companyId: Long, turi: String, op: String, fayl: String, b: ByteArray): okhttp3.RequestBody {
    val builder = okhttp3.MultipartBody.Builder().setType(okhttp3.MultipartBody.FORM)
        .addFormDataPart("kompaniya_id", companyId.toString()).addFormDataPart("turi", turi).addFormDataPart("operation_id", op)
        .addFormDataPart("sha256", sha256Hex(b)).addFormDataPart("size", b.size.toString())
    builder.addFormDataPart("fayl", safeFileName(fayl, "skan.pdf"), b.toRequestBody("application/pdf".toMediaType()))
    return builder.build()
}
