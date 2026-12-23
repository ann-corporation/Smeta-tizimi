package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import uz.anncorp.smeta.core.data.BffApi
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

/*
 * Qolgan suhbat amallari (sayt `api.ts`): `info`, `kartalar`, `sozla` va fayl yo'li /api/suhbat-media. Server o'zgarmaydi.
 */

object SuhbatSorov2 {
    fun info(suhbat: String): JsonObject = buildJsonObject { put("amal", "info"); put("suhbat", suhbat) }
    fun kartalar(havolalar: List<KartaHavola>): JsonObject = buildJsonObject {
        put("amal", "kartalar")
        put("havolalar", JsonArray(havolalar.map { buildJsonObject { put("jadval", it.jadval); put("id", it.id) } }))
    }
    fun sozla(suhbat: String, qadalgan: Boolean? = null, ovozsiz: Boolean? = null, arxiv: Boolean? = null): JsonObject = buildJsonObject {
        put("amal", "sozla"); put("suhbat", suhbat)
        qadalgan?.let { put("qadalgan", JsonPrimitive(it)) }; ovozsiz?.let { put("ovozsiz", JsonPrimitive(it)) }; arxiv?.let { put("arxiv", JsonPrimitive(it)) }
    }
}

suspend fun SuhbatXabarKlient.info(suhbat: String): SuhbatNatija<SuhbatInfoToliqJavob> =
    amal(SuhbatSorov2.info(suhbat)) { SUHBAT_JSON.decodeFromJsonElement(SuhbatInfoToliqJavob.serializer(), it) }

/** Server 50 tadan ko'pini olmaydi. Javobda ro'yxat bo'lmasa (`{ok:true}`) — xato shakl, bo'sh ro'yxat emas. */
suspend fun SuhbatXabarKlient.kartalar(havolalar: List<KartaHavola>): SuhbatNatija<List<SuhbatKarta>> =
    amal(SuhbatSorov2.kartalar(havolalar.take(50))) { o ->
        require(o["kartalar"] is JsonArray)
        SUHBAT_JSON.decodeFromJsonElement(KartalarJavob.serializer(), o).kartalar
    }

suspend fun SuhbatXabarKlient.sozla(suhbat: String, qadalgan: Boolean? = null, ovozsiz: Boolean? = null, arxiv: Boolean? = null): SuhbatNatija<Unit> =
    amal(SuhbatSorov2.sozla(suhbat, qadalgan, ovozsiz, arxiv)) { }

/** Yuboriladigan fayl (xotirada). [eskiz] — kichik rasm `data:image/jpeg;base64,...` (ixtiyoriy). */
class SuhbatFayl(val nom: String, val mime: String, val bytes: ByteArray, val eskiz: String? = null)

const val SUHBAT_FAYL_MAX = 25 * 1024 * 1024
private const val ESKIZ_MAX = 16_000

/** Fayl yo'li. Demo o'z nusxasini beradi. */
interface SuhbatMediaYol {
    suspend fun yukla(suhbat: String, klientId: String, fayl: SuhbatFayl, matn: String?, javobSeq: Long?): SuhbatNatija<SuhbatXabar>
    suspend fun ol(suhbat: String, seq: Long): SuhbatNatija<ByteArray>
}

class SuhbatMediaKlient(http: OkHttpClient, private val baseUrl: HttpUrl) : SuhbatMediaYol {
    // Katta fayl sekin tarmoqda umumiy callTimeout ga sig'maydi.
    private val uzun = http.newBuilder().callTimeout(5, TimeUnit.MINUTES).writeTimeout(2, TimeUnit.MINUTES).readTimeout(2, TimeUnit.MINUTES).build()

    private fun url() = baseUrl.resolve(MEDIA_API)!!

    override suspend fun yukla(suhbat: String, klientId: String, fayl: SuhbatFayl, matn: String?, javobSeq: Long?): SuhbatNatija<SuhbatXabar> = withContext(Dispatchers.IO) {
        if (fayl.bytes.size > SUHBAT_FAYL_MAX) return@withContext SuhbatNatija.Xato("FILE_TOO_LARGE", 413)
        val tur = runCatching { fayl.mime.toMediaType() }.getOrNull() ?: "application/octet-stream".toMediaType()
        val body = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("fayl", fayl.nom.replace("\"", "'"), fayl.bytes.toRequestBody(tur))
            .addFormDataPart("suhbat", suhbat).addFormDataPart("klient_id", klientId)
        if (!matn.isNullOrBlank()) body.addFormDataPart("matn", matn.trim())
        javobSeq?.let { body.addFormDataPart("javob_seq", it.toString()) }
        fayl.eskiz?.takeIf { it.length <= ESKIZ_MAX }?.let { body.addFormDataPart("eskiz", it) }
        try {
            uzun.newCall(Request.Builder().url(url()).post(body.build()).build()).execute().use { r ->
                when (val j = SuhbatKlient.javobniOqi(r.code, r.body?.string()?.take(65_536))) {
                    is SuhbatNatija.Tayyor -> runCatching { SUHBAT_JSON.decodeFromJsonElement(YuborJavob.serializer(), j.qiymat).xabar }
                        .fold({ SuhbatNatija.Tayyor(it) }, { SuhbatNatija.Xato("SHAKL", 200) })
                    SuhbatNatija.Yopiq -> SuhbatNatija.Yopiq
                    SuhbatNatija.Tarmoq -> SuhbatNatija.Tarmoq
                    is SuhbatNatija.Xato -> j
                }
            }
        } catch (e: IOException) { SuhbatNatija.Tarmoq }
    }

    override suspend fun ol(suhbat: String, seq: Long): SuhbatNatija<ByteArray> = withContext(Dispatchers.IO) {
        val u = url().newBuilder().addQueryParameter("suhbat", suhbat).addQueryParameter("seq", seq.toString()).addQueryParameter("korish", "1").build()
        try {
            uzun.newCall(Request.Builder().url(u).get().build()).execute().use { r ->
                val src = r.body?.source()
                if (!r.isSuccessful || src == null) return@use SuhbatNatija.Xato("FAYL_TOPILMADI", r.code)
                src.request(SUHBAT_FAYL_MAX + 1L)
                if (src.buffer.size > SUHBAT_FAYL_MAX) SuhbatNatija.Xato("FILE_TOO_LARGE", r.code) else SuhbatNatija.Tayyor(src.buffer.readByteArray())
            }
        } catch (e: IOException) { SuhbatNatija.Tarmoq }
    }

    companion object { const val MEDIA_API = "/api/suhbat-media" }
}

/**
 * Suhbat havolalari — /api/suhbat-bog (sayt `suhbat/bog.ts`), qurilma shlyuzi orqali. To'g'ridan chaqirilmaydi: bu yo'l sayt cookie'sini talab
 * qiladi va Bearer so'rovga 401 beradi (ilova buni «qurilma uzildi» deb tushunardi). null — havolalar o'qilmadi (shlyuz yo'lni hali ochmagan,
 * funksiya bazada yo'q, ruxsat yo'q, aloqa yo'q): ro'yxat oddiy ko'rinishda qoladi.
 */
suspend fun suhbatBoglari(api: BffApi, kompaniyaId: Long, suhbatlar: List<String>): List<SuhbatBog>? {
    if (suhbatlar.isEmpty()) return null
    val r = api.bff("/api/suhbat-bog", "POST", buildJsonObject {
        put("amal", "royxat"); put("kompaniya_id", kompaniyaId); put("suhbatlar", JsonArray(suhbatlar.take(500).map(::JsonPrimitive)))
    })
    val o = r.body as? JsonObject
    if (!r.ok || (o?.get("ok") as? JsonPrimitive)?.content != "true") return null
    val boglar = o["boglar"] as? JsonArray ?: return null
    return runCatching { SUHBAT_JSON.decodeFromJsonElement(ListSerializer(SuhbatBog.serializer()), boglar) }.getOrNull()
}

