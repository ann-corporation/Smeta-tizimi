package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException

/*
 * Suhbat ichi (bitta suhbat oynasi) va «Yangi suhbat» — saytdagi `frontend/src/suhbat/api.ts` ning `tarix`, `yubor`, `oqildi`, `dm`, `guruh`,
 * `qidir`, `sozlama`, `sozlama_yoz` amallari (POST /api/suhbat). Yangi server yo'li yo'q: [SuhbatKlient] (ro'yxat) bilan bir xil BFF va qurilma Bearer'i.
 * Holat birlashtirish saytdagi `holat.ts` (`xabarQosh`, `kutilmoqda`, `ack`) bilan bir xil: xabar seq bo'yicha, yuborilayotgani klient_id bo'yicha.
 * Bu fayl qo'shimcha (yangi): Android va Windows shu bitta mantiqdan foydalanadi.
 */

/** POST /api/suhbat {amal:"tarix"} javobi. */
@Serializable
data class TarixJavob(val xabarlar: List<SuhbatXabar> = emptyList(), val yana: Boolean = false)

/** Sxema `SuhbatInfo` (faqat kerakli maydonlar): `dm` / `guruh` / `info` javobidagi `info`. */
@Serializable
data class SuhbatInfo(
    val id: String,
    val turi: String = "dm",
    val nom: String? = null,
    @SerialName("kompaniya_id") val kompaniyaId: Long? = null,
    @SerialName("oxirgi_seq") val oxirgiSeq: Long = 0,
)

@Serializable
data class SuhbatInfoJavob(val info: SuhbatInfo, val profillar: Map<String, SuhbatProfil> = emptyMap())

@Serializable
data class YuborJavob(val xabar: SuhbatXabar)

/** Odam qidiruvi natijasi (`qidir`): profil + umumiy kompaniyadami. */
@Serializable
data class SuhbatOdam(
    val id: Long,
    val ism: String = "",
    val username: String? = null,
    @SerialName("umumiy_kompaniya") val umumiyKompaniya: Boolean = false,
)

@Serializable
data class QidirJavob(val royxat: List<SuhbatOdam> = emptyList())

/** Maxfiylik qoidasi: `m` = hamma | kontakt | hech; istisnolar (doim / hech) saqlanadi va qayta yuboriladi. */
@Serializable
data class SuhbatQoida(val m: String, val doim: List<Long>? = null, val hech: List<Long>? = null)

@Serializable
data class SozlamaJavob(
    val sozlama: Map<String, SuhbatQoida> = emptyMap(),
    val bloklangan: List<SuhbatProfil> = emptyList(),
    val kontaktlar: List<SuhbatProfil> = emptyList(),
)

/** Saytdagi `Maxfiylik.tsx` QATORLAR: kalit, sarlavha (i18n kaliti), ruxsat etilgan rejimlar. Tartib saytdagidek. */
data class MaxfiylikQator(val kalit: String, val sarlavha: String, val rejimlar: List<String>)

object SuhbatMaxfiylik {
    val QATORLAR = listOf(
        MaxfiylikQator("yozish", "Kim menga yoza oladi", listOf("hamma", "kontakt", "hech")),
        MaxfiylikQator("guruh", "Kim meni guruhga qo‘sha oladi", listOf("hamma", "kontakt", "hech")),
        MaxfiylikQator("telefon_topish", "Kim meni telefon raqami bo‘yicha topa oladi", listOf("hamma", "kontakt")),
        MaxfiylikQator("telefon_korish", "Kim telefon raqamimni ko‘radi", listOf("hamma", "kontakt", "hech")),
        MaxfiylikQator("faollik", "Oxirgi faollik va onlayn holat", listOf("hamma", "kontakt", "hech")),
        MaxfiylikQator("rasm", "Profil rasmi va to‘liq ism", listOf("hamma", "kontakt")),
    )
    val REJIM_NOM = mapOf("hamma" to "Hamma", "kontakt" to "Kontaktlarim va hamkasblarim", "hech" to "Hech kim")
}

/** Yuborilib, server hali tasdiqlamagan xabar (saytdagi `Kutilayotgan`). [xato] — server kodi yoki `TARMOQ`. */
data class KutilayotganXabar(val klientId: String, val suhbat: String, val matn: String, val javobSeq: Long?, val vaqt: Long, val xato: String? = null)

/** Bitta ochiq suhbat oynasining holati (sof): xabarlar seq bo'yicha, eski tarix bormi, yuborilayotganlar. */
data class SuhbatOynaHolat(
    val suhbat: String,
    val xabarlar: List<SuhbatXabar> = emptyList(),
    val yana: Boolean = false,
    val kutilayotgan: List<KutilayotganXabar> = emptyList(),
)

object SuhbatOynaMantiq {
    /** Saytdagi `xabarQosh`: seq bo'yicha birlashtiradi (keyingisi ustun — tahrir/o'chirish ham shu yo'l bilan keladi), tartib seq o'sishi bo'yicha. */
    fun xabarQosh(mavjud: List<SuhbatXabar>, yangi: List<SuhbatXabar>): List<SuhbatXabar> {
        val m = LinkedHashMap<Long, SuhbatXabar>()
        mavjud.forEach { m[it.seq] = it }
        yangi.forEach { m[it.seq] = it }
        return m.values.sortedBy { it.seq }
    }

    /** Tarix sahifasi keldi: boshqa suhbatniki e'tiborsiz; server tasdiqlagan (klient_id mos) yuborilayotganlar navbatdan chiqadi. */
    fun tarixKeldi(h: SuhbatOynaHolat, j: TarixJavob, eski: Boolean): SuhbatOynaHolat {
        val bu = j.xabarlar.filter { it.suhbat == h.suhbat }
        val idlar = bu.map { it.klientId }.toSet()
        return h.copy(xabarlar = xabarQosh(h.xabarlar, bu), yana = if (eski || h.xabarlar.isEmpty()) j.yana else h.yana, kutilayotgan = h.kutilayotgan.filter { it.klientId !in idlar })
    }

    /** Yuborish boshlandi (saytdagi `kutilmoqda`): bir xil klient_id ikki marta qo'shilmaydi. */
    fun kutilmoqda(h: SuhbatOynaHolat, k: KutilayotganXabar): SuhbatOynaHolat =
        if (h.kutilayotgan.any { it.klientId == k.klientId }) h else h.copy(kutilayotgan = h.kutilayotgan + k)

    /** Server qabul qildi: xabar qo'shiladi, navbatdagi nusxa olinadi. */
    fun qabulQilindi(h: SuhbatOynaHolat, x: SuhbatXabar): SuhbatOynaHolat =
        if (x.suhbat != h.suhbat) h else h.copy(xabarlar = xabarQosh(h.xabarlar, listOf(x)), kutilayotgan = h.kutilayotgan.filter { it.klientId != x.klientId })

    fun xato(h: SuhbatOynaHolat, klientId: String, kod: String): SuhbatOynaHolat = h.copy(kutilayotgan = h.kutilayotgan.map { if (it.klientId == klientId) it.copy(xato = kod) else it })

    fun qayta(h: SuhbatOynaHolat, klientId: String): SuhbatOynaHolat = h.copy(kutilayotgan = h.kutilayotgan.map { if (it.klientId == klientId) it.copy(xato = null) else it })

    /** Eski tarix uchun `oldin` kursori: eng kichik yuklangan seq; hali hech narsa yo'q bo'lsa null (oxirgi sahifa). */
    fun oldin(h: SuhbatOynaHolat): Long? = h.xabarlar.minOfOrNull { it.seq }

    /** O'qildi kursori: oxirgi yuklangan seq (0 dan katta bo'lsa). */
    fun oqildiSeq(h: SuhbatOynaHolat): Long? = h.xabarlar.maxOfOrNull { it.seq }?.takeIf { it > 0 }

    /** Xabar matni: o'chirilgan — [ochirildi], media — [media] (ilova faylni ochmaydi), bo'sh — null. */
    fun korinish(x: SuhbatXabar, ochirildi: String, media: String): String? = when {
        x.ochirildi -> ochirildi
        x.turi == "media" -> x.matn?.takeIf { it.isNotBlank() } ?: media
        else -> x.matn
    }

    /** Muallif ismi (guruhda boshqalar xabari tepasida): profil, bo'lmasa `#id`. */
    fun muallif(profillar: Map<String, SuhbatProfil>, id: Long): String = profillar[id.toString()]?.ism?.takeIf { it.isNotBlank() } ?: "#$id"

    /** Matn yuborishga yaroqlimi: bo'sh emas va server chegarasidan (4000 belgi) oshmaydi. */
    const val MATN_MAX = 4000
    fun yaroqli(matn: String): Boolean = matn.isNotBlank() && matn.trim().length <= MATN_MAX

    /** Qidiruv so'zi serverga yuboriladimi (saytdagidek: @username/telefon aniq, ism prefiksi >= 3 belgi). */
    fun qidirsaBoladi(soz: String): Boolean {
        val s = soz.trim()
        return s.length >= 3 || (s.startsWith("@") && s.length >= 2) || (s.startsWith("+") && s.count { it.isDigit() } >= 7)
    }
}

/** So'rov tanalari (saytdagi `suhbatApi` bilan maydonma-maydon bir xil; test tekshiradi). */
object SuhbatSorov {
    fun tarix(suhbat: String, oldin: Long?, limit: Int = 50): JsonObject = buildJsonObject {
        put("amal", "tarix"); put("suhbat", suhbat); put("oldin", oldin?.let(::JsonPrimitive) ?: JsonNull); put("limit", limit)
    }
    fun yubor(suhbat: String, klientId: String, matn: String, javobSeq: Long?): JsonObject = buildJsonObject {
        put("amal", "yubor"); put("suhbat", suhbat); put("klient_id", klientId); put("matn", matn); put("javob_seq", javobSeq?.let(::JsonPrimitive) ?: JsonNull)
    }
    fun oqildi(suhbat: String, seq: Long): JsonObject = buildJsonObject { put("amal", "oqildi"); put("suhbat", suhbat); put("seq", seq) }
    fun dm(hamroh: Long): JsonObject = buildJsonObject { put("amal", "dm"); put("hamroh", hamroh) }
    fun guruh(klientId: String, nom: String, azolar: List<Long>, kompaniyaId: Long?): JsonObject = buildJsonObject {
        put("amal", "guruh"); put("klient_id", klientId); put("nom", nom); put("azolar", JsonArray(azolar.map(::JsonPrimitive)))
        put("kompaniya_id", kompaniyaId?.let(::JsonPrimitive) ?: JsonNull)
    }
    fun qidir(soz: String): JsonObject = buildJsonObject { put("amal", "qidir"); put("soz", soz) }
    fun sozlama(): JsonObject = buildJsonObject { put("amal", "sozlama") }
    fun blok(id: Long, yoq: Boolean): JsonObject = buildJsonObject { put("amal", "blok"); put("id", id); put("yoq", yoq) }
    fun kontakt(id: Long, yoq: Boolean): JsonObject = buildJsonObject { put("amal", "kontakt"); put("id", id); put("yoq", yoq) }
    fun sozlamaYoz(kalit: String, q: SuhbatQoida): JsonObject = buildJsonObject {
        put("amal", "sozlama_yoz")
        put("sozlama", buildJsonObject {
            put(kalit, buildJsonObject {
                put("m", q.m)
                q.doim?.let { put("doim", JsonArray(it.map(::JsonPrimitive))) }
                q.hech?.let { put("hech", JsonArray(it.map(::JsonPrimitive))) }
            })
        })
    }
}

/**
 * Suhbat ichi klienti. Transport [post] orqali beriladi: haqiqiy ilovada [http] (ApiClient.http — Origin + Bearer interceptor'i bilan),
 * Windows demo'sida soxta javoblar. Javob o'qish [SuhbatKlient.javobniOqi] bilan bir xil (503 SUHBAT_OCHIQ_EMAS -> Yopiq).
 */
class SuhbatXabarKlient(private val post: suspend (JsonObject) -> SuhbatNatija<JsonObject>, private val json: Json = SUHBAT_JSON) {
    internal suspend fun <T> amal(body: JsonObject, o: (JsonObject) -> T): SuhbatNatija<T> = when (val r = post(body)) {
        is SuhbatNatija.Tayyor -> runCatching { o(r.qiymat) }.fold({ SuhbatNatija.Tayyor(it) }, { SuhbatNatija.Xato("SHAKL", 200) })
        SuhbatNatija.Yopiq -> SuhbatNatija.Yopiq
        SuhbatNatija.Tarmoq -> SuhbatNatija.Tarmoq
        is SuhbatNatija.Xato -> r
    }

    suspend fun tarix(suhbat: String, oldin: Long?, limit: Int = 50): SuhbatNatija<TarixJavob> =
        amal(SuhbatSorov.tarix(suhbat, oldin, limit)) { json.decodeFromJsonElement(TarixJavob.serializer(), it) }
    suspend fun yubor(suhbat: String, klientId: String, matn: String, javobSeq: Long? = null): SuhbatNatija<SuhbatXabar> =
        amal(SuhbatSorov.yubor(suhbat, klientId, matn, javobSeq)) { json.decodeFromJsonElement(YuborJavob.serializer(), it).xabar }
    suspend fun oqildi(suhbat: String, seq: Long): SuhbatNatija<Unit> = amal(SuhbatSorov.oqildi(suhbat, seq)) { }
    suspend fun dm(hamroh: Long): SuhbatNatija<SuhbatInfoJavob> = amal(SuhbatSorov.dm(hamroh)) { json.decodeFromJsonElement(SuhbatInfoJavob.serializer(), it) }
    suspend fun guruh(klientId: String, nom: String, azolar: List<Long>, kompaniyaId: Long?): SuhbatNatija<SuhbatInfoJavob> =
        amal(SuhbatSorov.guruh(klientId, nom, azolar, kompaniyaId)) { json.decodeFromJsonElement(SuhbatInfoJavob.serializer(), it) }
    suspend fun qidir(soz: String): SuhbatNatija<List<SuhbatOdam>> = amal(SuhbatSorov.qidir(soz)) { json.decodeFromJsonElement(QidirJavob.serializer(), it).royxat }
    suspend fun sozlama(): SuhbatNatija<SozlamaJavob> = amal(SuhbatSorov.sozlama()) { json.decodeFromJsonElement(SozlamaJavob.serializer(), it) }
    suspend fun sozlamaYoz(kalit: String, q: SuhbatQoida): SuhbatNatija<Unit> = amal(SuhbatSorov.sozlamaYoz(kalit, q)) { }
    suspend fun blok(id: Long, yoq: Boolean): SuhbatNatija<Unit> = amal(SuhbatSorov.blok(id, yoq)) { }
    suspend fun kontakt(id: Long, yoq: Boolean): SuhbatNatija<Unit> = amal(SuhbatSorov.kontakt(id, yoq)) { }

    companion object {
        private const val JAVOB_MAX = 2L * 1024 * 1024

        /** Haqiqiy transport: POST [SuhbatKlient.SUHBAT_API] (ro'yxat bilan bir xil yo'l, bir xil auth). */
        fun http(http: OkHttpClient, baseUrl: HttpUrl, json: Json = SUHBAT_JSON): SuhbatXabarKlient = SuhbatXabarKlient({ body ->
            withContext(Dispatchers.IO) {
                val req = Request.Builder().url(baseUrl.resolve(SuhbatKlient.SUHBAT_API)!!).post(body.toString().toRequestBody("application/json".toMediaType())).build()
                try {
                    http.newCall(req).execute().use { r ->
                        val matn = r.body?.source()?.let { s -> s.request(JAVOB_MAX + 1); if (s.buffer.size > JAVOB_MAX) null else s.buffer.readUtf8() }
                        SuhbatKlient.javobniOqi(r.code, matn, json)
                    }
                } catch (e: IOException) { SuhbatNatija.Tarmoq }
            }
        }, json)

        /** Matndan (demo / test): `{ok:true,...}` -> Tayyor. */
        fun javob(status: Int, matn: String?): SuhbatNatija<JsonObject> = SuhbatKlient.javobniOqi(status, matn)
    }
}
