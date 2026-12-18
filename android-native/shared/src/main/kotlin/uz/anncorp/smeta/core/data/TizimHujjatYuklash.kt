package uz.anncorp.smeta.core.data

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.security.MessageDigest

/*
 * Tizim hujjatini (token bilan chiqarilgan Excel) kompaniya DISKIGA saqlash: saytdagi `diskkaSaqla` -> `hujjatArxivla` -> `hujjatYukla` (frontend/src/api/t2-hujjat-arxiv.ts,
 * t2-hujjat-canonical.ts) bilan bir xil multipart maydonlari va bir xil deterministik operation_id; qurilmada POST /api/mobil/yukla (obyektsiz bo'lsa obyekt_id yo'q)
 * orqali o'sha /api/hujjat-yukla handleriga boradi. Yangi endpoint yo'q.
 */
object TizimHujjatYuklash {
    const val XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    private fun hex(s: String): String = MessageDigest.getInstance("SHA-256").digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

    /** Saytdagi `arxivOperationId`: sha256(`arxiv|<kompaniya>|<obyekt|->|<turi>|<sha256>`) dan UUID-v4 shaklidagi id. */
    fun operationId(kompaniyaId: Long, obyektId: Long?, turi: String, sha256: String): String {
        val h = hex("arxiv|$kompaniyaId|${obyektId?.toString() ?: "-"}|$turi|$sha256")
        val v = ((h[16].digitToInt(16) and 0x3) or 0x8).toString(16)
        return "${h.substring(0, 8)}-${h.substring(8, 12)}-4${h.substring(13, 16)}-$v${h.substring(17, 20)}-${h.substring(20, 32)}"
    }

    /** Saytdagi `hujjatYukla` FormData tartibi va maydonlari. */
    class Param(
        val kompaniyaId: Long, val obyektId: Long?, val loyihaId: Long?, val turi: String, val davr: String?, val manbaTuri: String, val manbaId: Long?,
        val kalit: String, val nom: String, val shartnomaId: Long?, val faylNomi: String, val bytes: ByteArray,
    )

    fun forma(p: Param): MultipartBody {
        val sha = sha256Hex(p.bytes)
        val b = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("fayl", safeFileName(p.faylNomi, "hujjat.xlsx"), p.bytes.toRequestBody(XLSX_MIME.toMediaType()))
            .addFormDataPart("kompaniya_id", p.kompaniyaId.toString())
        p.loyihaId?.let { b.addFormDataPart("loyiha_id", it.toString()) }
        p.obyektId?.let { b.addFormDataPart("obyekt_id", it.toString()) }
        b.addFormDataPart("turi", p.turi)
        p.davr?.let { b.addFormDataPart("revision", it) }
        b.addFormDataPart("manba_turi", p.manbaTuri).addFormDataPart("hujjat_kalit", p.kalit).addFormDataPart("korinish_nom", p.nom)
        p.manbaId?.let { b.addFormDataPart("manba_id", it.toString()) }
        p.shartnomaId?.let { b.addFormDataPart("shartnoma_id", it.toString()) }
        b.addFormDataPart("sha256", sha).addFormDataPart("size", p.bytes.size.toString())
            .addFormDataPart("operation_id", operationId(p.kompaniyaId, p.obyektId, p.turi, sha))
        return b.build()
    }

    /** true = server qabul qildi (`ok:true`; qayta yuborish ham ok). Istisno tashlamaydi. */
    suspend fun yukla(api: BffApi, p: Param): Boolean = try {
        if (p.bytes.size > UPLOAD_MAX_BYTES) false
        else {
            val r = api.tizimUpload(p.kompaniyaId, p.obyektId, forma(p))
            val ok = ((r.body as? kotlinx.serialization.json.JsonObject)?.get("ok") as? kotlinx.serialization.json.JsonPrimitive)?.content
            r.ok && ok != "false"
        }
    } catch (e: Exception) {
        false
    }
}
