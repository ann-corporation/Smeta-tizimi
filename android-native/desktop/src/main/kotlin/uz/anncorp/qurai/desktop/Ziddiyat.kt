package uz.anncorp.qurai.desktop

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi

/*
 * Version conflict (the database raises PT409; the server answers HTTP 409 `CONFLICT`). The server no longer retries it, so the app
 * does: the SAME request (same operation_id, so nothing can be written twice) is sent ONE more time, and a second conflict ends with a
 * plain message. Never a loop. Every other answer, including other 409 codes (refusals with their own reason), passes unchanged.
 */

private val ZIDDIYAT_KODLARI = setOf("CONFLICT", "PT409")

internal const val ZIDDIYAT_MATNI = "Ma’lumot boshqa joyda o‘zgargan. Yangilab, qayta urinib ko‘ring."

fun versiyaZiddiyati(r: ApiResult): Boolean = r.status == 409 &&
    (r.code ?: ((r.body as? JsonObject)?.get("code") as? JsonPrimitive)?.takeIf { it.isString }?.content) in ZIDDIYAT_KODLARI

/** The message of a finished conflict, for screens that print a code; null for any other answer. */
fun ziddiyatMatni(r: ApiResult): String? = if (versiyaZiddiyati(r)) wt(ZIDDIYAT_MATNI) else null

class ZiddiyatApi(private val ichki: BffApi) : BffApi by ichki {
    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
        val birinchi = ichki.bff(path, method, body, etag)
        if (method == "GET" || !versiyaZiddiyati(birinchi)) return birinchi
        val ikkinchi = ichki.bff(path, method, body, etag)
        if (!versiyaZiddiyati(ikkinchi)) return ikkinchi
        val matn = JsonPrimitive(wt(ZIDDIYAT_MATNI))
        val tana = (ikkinchi.body as? JsonObject).orEmpty() + mapOf("ok" to JsonPrimitive(false), "error" to matn, "xato" to matn, "code" to JsonPrimitive("CONFLICT"))
        return ApiResult(409, JsonObject(tana), "CONFLICT", ikkinchi.etag)
    }
}
