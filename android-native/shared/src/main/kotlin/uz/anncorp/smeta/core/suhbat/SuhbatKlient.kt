package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl
import uz.anncorp.smeta.core.data.BffApi
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

/** Suhbat BFF javobining natijasi. */
sealed interface SuhbatNatija<out T> {
    data class Tayyor<T>(val qiymat: T) : SuhbatNatija<T>
    /** Server suhbatni hali yoqmagan (`503 SUHBAT_OCHIQ_EMAS`, binding yo'q): bo'lim yashiriladi yoki «tez orada» deyiladi (saytdagidek). */
    data object Yopiq : SuhbatNatija<Nothing>
    /** Tarmoq yo'q (HTTP javobi umuman kelmadi). */
    data object Tarmoq : SuhbatNatija<Nothing>
    /** Server rad etdi yoki javob shakli buzuq: [kod] — serverning `code` i (bo'lmasa `HTTP <status>` / `SHAKL`). */
    data class Xato(val kod: String, val status: Int) : SuhbatNatija<Nothing>
}

/**
 * Ilovalar uchun suhbat klienti: saytdagi `frontend/src/suhbat/api.ts` (POST `/api/suhbat` {amal,...}) ning Kotlin nusxasi, hozircha faqat ro'yxat.
 * Auth — mavjud qurilma Bearer'i: [http] sifatida `ApiClient.http` beriladi (u Origin + Bearer + 401 da chiqish interceptor'ini allaqachon qo'yadi),
 * BFF `sessiyaOl` Bearer'ni qabul qiladi (ADR §1). Yangi token, sir yoki server yo'li yo'q; BFF va Worker o'zgarmadi.
 * Og'irlik qoidasi (AGENTS §7): polling yo'q — ro'yxat ekran ochilganda va foydalanuvchi «Yangilash» ni bosganda o'qiladi.
 */
class SuhbatKlient(private val http: OkHttpClient, private val baseUrl: HttpUrl, private val json: Json = SUHBAT_JSON) {
    suspend fun royxat(): SuhbatNatija<RoyxatJavob> = when (val r = post(buildJsonObject { put("amal", "royxat") })) {
        is SuhbatNatija.Tayyor -> runCatching { json.decodeFromJsonElement(RoyxatJavob.serializer(), r.qiymat) }
            .fold({ SuhbatNatija.Tayyor(it) }, { SuhbatNatija.Xato("SHAKL", 200) })
        SuhbatNatija.Yopiq -> SuhbatNatija.Yopiq
        SuhbatNatija.Tarmoq -> SuhbatNatija.Tarmoq
        is SuhbatNatija.Xato -> r
    }

    /** Bitta matnli xabar (`yubor`); [klientId] (uuid) qayta yuborishda takror xabar bo'lmasligini ta'minlaydi. */
    suspend fun yubor(suhbat: String, klientId: String, matn: String): SuhbatNatija<JsonObject> =
        post(buildJsonObject { put("amal", "yubor"); put("suhbat", suhbat); put("klient_id", klientId); put("matn", matn) })

    private suspend fun post(body: JsonObject): SuhbatNatija<JsonObject> = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(baseUrl.resolve(SUHBAT_API)!!)
            .post(body.toString().toRequestBody("application/json".toMediaType())).build()
        try {
            http.newCall(req).execute().use { r ->
                val matn = r.body?.source()?.let { s -> s.request(JAVOB_MAX + 1); if (s.buffer.size > JAVOB_MAX) null else s.buffer.readUtf8() }
                javobniOqi(r.code, matn, json)
            }
        } catch (e: IOException) {
            SuhbatNatija.Tarmoq
        }
    }

    companion object {
        const val SUHBAT_API = "/api/suhbat"
        /** Ro'yxat javobi chegarasi (DO ro'yxati + profillar, odatda bir necha o'n KB). */
        private const val JAVOB_MAX = 2L * 1024 * 1024

        /** HTTP javobi -> natija (sof, test qilinadi): `{ok:true,...}` -> Tayyor; 503 SUHBAT_OCHIQ_EMAS -> Yopiq; boshqasi -> Xato(code). */
        internal fun javobniOqi(status: Int, matn: String?, json: Json = SUHBAT_JSON): SuhbatNatija<JsonObject> {
            val o = matn?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
            val kod = (o?.get("code") as? JsonPrimitive)?.takeIf { it.isString }?.content
            if (status == 503 && kod == "SUHBAT_OCHIQ_EMAS") return SuhbatNatija.Yopiq
            if (status in 200..299 && o != null && (o["ok"] as? JsonPrimitive)?.booleanOrNull == true) return SuhbatNatija.Tayyor(o)
            return SuhbatNatija.Xato(kod ?: if (status in 200..299) "SHAKL" else "HTTP $status", status)
        }
    }
}

/**
 * Saytdagi suhbat sahifasi manzillari (ilovada o'z chat ekrani hali yo'q: suhbat saytda ochiladi).
 * Bir martalik bilet (`/api/mobil/web-bilet`) faqat `/admin/...` yo'lni qabul qiladi (server `BILET_YOL`, so'rov qismi bilan),
 * sayt `/admin/suhbatlar?s=<id>` da suhbatni ochadi; biletsiz (demo, oflayn, rad) — yangi qobiqning Bosh sahifasi `/q/bosh?s=<id>`.
 */
object SuhbatYol {
    /** Reestrdagi sahifa (`frontend/src/lib/reestr/sahifa.ts`, kalit `suhbatlar`). */
    const val ROYXAT_BILET = "/admin/suhbatlar"
    const val ROYXAT_VEB = "/q/bosh"

    /** Bilet yo'li; id kontraktdagi naqshga mos bo'lmasa null (manzilga begona matn tushmaydi). */
    fun bilet(id: String): String? = if (suhbatIdYaroqli(id)) "$ROYXAT_BILET?s=$id" else null
    fun veb(id: String): String? = if (suhbatIdYaroqli(id)) "$ROYXAT_VEB?s=$id" else null
    /** «Yangi suhbat» saytda (ilovada yaratish oynasi hali yo'q). */
    const val YANGI_BILET = "$ROYXAT_BILET?yangi=1"
    const val YANGI_VEB = "$ROYXAT_VEB?yangi=1"

    /** Bilet havolasi o'z serverimizga olib boradimi (sxema, xost va port [base] bilan bir xil). Begona manzil ochilmaydi. */
    fun bizningServer(url: String?, base: String): Boolean = url != null && runCatching {
        val u = java.net.URI(url); val b = java.net.URI(base)
        u.scheme.equals(b.scheme, true) && u.host.equals(b.host, true) && u.port == b.port
    }.getOrDefault(false)

    /**
     * Saytda imzolangan holda ochiladigan manzil: [api] dan bir martalik bilet ([biletYol]) so'raladi; javob bo'lmasa, rad etilsa yoki havola
     * boshqa serverga olib borsa — oddiy sahifa ([base] + [vebYol]), sayt o'zi kirishni so'raydi. Bilet havolasi hech qayerga yozilmaydi.
     * Windows `openWebSigned` bilan bir xil qoida; Android va Windows chat qatorini shu orqali ochadi.
     */
    suspend fun imzoliUrl(api: BffApi, biletYol: String, vebYol: String, base: String): String {
        val r = api.webTicket(biletYol)
        val url = if (!r.ok) null else ((r.body as? JsonObject)?.get("url") as? JsonPrimitive)?.takeIf { it.isString }?.content
        return url?.takeIf { bizningServer(it, base) } ?: (base.trimEnd('/') + vebYol)
    }
}
