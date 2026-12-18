package uz.anncorp.qurai.ui.kompaniya

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * «Kompaniya» sections of the site's `/q/kompaniya` (rekvizit, a'zolar, rollar va modullar, hujjatlar, audit, integratsiya, korzinka) as ONE
 * implementation for Windows and Android. Nothing here is a new endpoint: every call goes through the app's existing BFF path (`/api/company`,
 * `/api/sb`, `/api/sb-yoz`, `/api/kompaniya-sozlama`, `/api/system-control`) with the SAME request bodies the site's React code sends, and the server
 * decides every permission (this file only shapes requests and reads answers; it computes nothing). The network call is injected ([KTransport]), so
 * the logic is unit-testable and :ui-common stays free of :shared.
 */

/** Answer of one BFF call. [status] == 0: the network failed before any HTTP answer. */
class KRes(val status: Int, val body: JsonElement?, val code: String? = null) {
    val ok get() = status in 200..299
}

fun interface KTransport {
    suspend fun call(path: String, method: String, body: JsonObject?): KRes
}

enum class KFail { OFFLINE, FORBIDDEN, STEP_UP, STALE, OTHER }

sealed interface KOut<out T> {
    data class Ok<T>(val v: T) : KOut<T>
    data class Fail(val kind: KFail, val code: String? = null, val message: String? = null) : KOut<Nothing>
}

// ---- small JSON readers (the answers are loose objects; a missing field is null, never a guess) ----
internal fun JsonElement?.obj(): JsonObject? = this as? JsonObject
internal fun JsonElement?.arr(): JsonArray? = this as? JsonArray
internal fun JsonElement?.str(): String? = (this as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
internal fun JsonElement?.lng(): Long? = str()?.toDoubleOrNull()?.toLong()
internal fun JsonElement?.dbl(): Double? = str()?.toDoubleOrNull()
internal fun JsonElement?.bool(): Boolean? = (this as? JsonPrimitive)?.takeIf { it !is JsonNull }?.booleanOrNull

const val STEP_UP_CODE = "STEP_UP_KERAK"

/** HTTP result -> typed answer. `{ok:false}` bodies and the table-read `natija.ok:false` wrapper count as failures; a body that [parse] cannot read is OTHER/BAD_ANSWER. */
internal fun <T> KRes.out(parse: (JsonObject) -> T?): KOut<T> {
    if (status == 0) return KOut.Fail(KFail.OFFLINE)
    val o = body.obj()
    val answerOk = ok && o != null && o["ok"].bool() != false && o["natija"].obj()?.get("ok").bool() != false
    if (answerOk) return parse(o!!)?.let { KOut.Ok(it) } ?: KOut.Fail(KFail.OTHER, "BAD_ANSWER")
    val c = code ?: o?.get("code").str()
    val msg = o?.get("xabar").str() ?: o?.get("error").str() ?: o?.get("sabab").str()
    val kind = when {
        c == STEP_UP_CODE -> KFail.STEP_UP
        c == "STALE_VERSION" || status == 409 -> KFail.STALE
        c == "AUTHORIZATION_DENIED" || status == 403 -> KFail.FORBIDDEN
        else -> KFail.OTHER
    }
    return KOut.Fail(kind, c, msg)
}

// ---- models ----
data class KProfil(
    val id: Long, val nom: String, val toliqNom: String, val inn: String, val manzil: String, val rahbar: String, val telefon: String,
    val bank: String, val hisobRaqam: String, val mfo: String, val mavqe: String, val versiya: Long, val stirHolat: String?, val stirSabab: String?,
)

data class KAzo(val azolikId: Long, val foydalanuvchiId: Long, val login: String, val ism: String, val email: String, val rol: String, val holat: String) {
    val nom get() = ism.ifBlank { login }
}

data class KOdamProfil(val ism: String, val username: String?)
sealed interface KOdamTaklif {
    data class Yuborildi(val profil: KOdamProfil) : KOdamTaklif
    /** Hisob topilmadi, qiymat telefon: sayt havola/kod taklifini taklif qiladi. */
    data class TelefonKerak(val telefon: String) : KOdamTaklif
    data class Xato(val xato: KOut.Fail) : KOdamTaklif
}
/** Bir martalik kod + havola: faqat yaratilganda ko'rinadi (bazada faqat xesh). */
data class KKirishTaklif(val kod: String, val havola: String)
data class KTashqiTaklif(val id: Long, val holat: String, val nom: String?, val rol: String, val muddatiOtgan: Boolean)
data class KTashqiTomon(val id: Long, val nom: String, val rol: String, val shartnomaRaqam: String?, val taklifBor: Boolean)
data class KRuxsatAzo(val azolikId: Long, val nom: String, val rol: String, val himoyalangan: Boolean, val ruxsatlar: List<String>)
data class KModul(val kod: String, val nom: String, val izoh: String?, val yoqilgan: Boolean, val manba: String, val versiya: Long)
/** [dizayn] = the stored `hujjat.dizayn` value as is (the editor changes only the keys it owns and keeps the rest). */
data class KSozlama(val mavqe: String?, val f2Rejimi: String?, val yozishMumkin: Boolean, val dizaynBor: Boolean, val dizayn: JsonObject? = null)
data class KIntegratsiya(val id: String, val nom: String, val sozlangan: Boolean, val holat: String, val oxirgiTekshiruv: String?, val xato: String?)
data class KKorzinka(val id: Long, val nomi: String, val jadval: String, val ochirilgan: String, val ochirganId: Long?)

/** [dan] / [gacha] = `YYYY-MM-DD` (the site's date inputs); turned into UTC bounds by [kunChegarasi] when the query is built. */
data class KAuditFiltr(val kim: String = "", val modul: String = "", val hujjat: String = "", val dan: String = "", val gacha: String = "")
/** [logo] null = the company has no logo. [dataB64] is kept only to draw the preview; its size is [bayt]. */
data class KLogo(val mime: String, val dataB64: String, val versiya: Long) { val bayt: Int get() = dataB64.length / 4 * 3 - dataB64.takeLastWhile { it == '=' }.length }
data class KLogoHolat(val logo: KLogo?)

data class KYonalish(val kalit: String, val nom: String, val guruh: String, val tashkilot: Boolean)
data class KFaoliyatQator(val yonalish: String, val hudud: String?, val izoh: String?)
/** [turi] = `shaxsiy` workplaces do not publish a company activity (the site shows only a hint). */
data class KFaoliyat(val turi: String, val ochiqProfil: Boolean, val yonalishlar: List<KYonalish>, val qatorlar: List<KFaoliyatQator>)

data class KTaklif(val id: Long, val rol: String, val muddat: String, val maxSoni: Long, val foydalanildi: Long, val holat: String)
/** The link is built from the code only once, at creation; the server keeps just a hash. */
data class KTaklifYangi(val taklifId: Long?, val kod: String)

data class KMutaxassis(
    val foydalanuvchiId: Long, val ism: String, val kasb: String?, val hudud: String?, val tajribaYil: Long?, val xizmatlar: List<String>, val haqida: String?,
    val f2Soni: Long?, val tasdiqlanganF2: Long?, val obyektlar: Long?, val jamiSumma: Double?,
)
data class KKelganTaklif(val id: Long, val rol: String, val xabar: String?, val holat: String, val mutaxassis: KMutaxassis)
data class KKelganlar(val takliflar: List<KKelganTaklif>, val ochiqProfil: Boolean)

data class KBolimAzo(val azolikId: Long, val foydalanuvchiId: Long, val ism: String, val login: String, val rol: String, val rahbar: Boolean) { val nom get() = ism.ifBlank { login } }
data class KBolim(val id: Long, val nom: String, val men: Boolean, val azolar: List<KBolimAzo>)
data class KBolimlar(val boshqaruvchi: Boolean, val bolimlar: List<KBolim>)

data class KAuditKursor(val vaqt: String, val id: Long)
data class KAuditQator(
    val id: Long, val vaqt: String, val kim: String, val kanal: String, val modul: String?, val amal: String?, val hujjat: String?, val sabab: String?,
    val operationId: String?, val sessiya: String?, val ip: String?, val tafsilot: String?, val pulOldin: Double?, val pulKeyin: Double?, val oldin: String?, val keyin: String?,
)
data class KAuditSahifa(val qatorlar: List<KAuditQator>, val yanaBor: Boolean, val keyingi: KAuditKursor?, val modullar: List<String>)

/** Lavozimlar the site lets a director hand out (`AZO_ROLLAR` of KompaniyaPage.tsx); superadmin is a platform role and is never given here. */
val AZO_ROLLAR = listOf("boss", "admin", "rahbar", "bugalter", "pto", "prorab", "buyurtmachi", "pudratchi", "kuzatuvchi")
val MAVQE_VARIANTLAR = listOf("zakazchik", "pudratchi", "loyihachi")

/** Korzinka rows whose restore / hard delete go through the archive actions (`t2-arxiv.ts` `ARXIV_JADVAL`); the other tables use the old actions. */
val ARXIV_JADVAL: Map<String, String> = mapOf("t2_loyiha" to "loyiha", "t2_shartnoma" to "shartnoma", "t2_kontragent" to "kontragent", "t2_aosr" to "aosr", "t2_akt" to "akt")
const val KORZINKA_KUN = 30

private val PROFIL_MAYDONLAR = listOf("toliq_nom", "inn", "manzil", "rahbar", "telefon", "bank", "hisob_raqam", "mfo", "mavqe")

/** Server codes -> the site's texts (`xatoMatn` of KompaniyaPage.tsx, same wording so the translations apply). */
fun xatoKaliti(code: String?): String? = when (code) {
    "LAST_DIRECTOR" -> "Kompaniyaning oxirgi direktorini o‘chirib/tushirib bo‘lmaydi."
    "ALREADY_MEMBER" -> "Bu foydalanuvchi allaqachon a‘zo."
    "ROLE_INVALID" -> "Bu rolni bu yerdan berib bo‘lmaydi (superadmin — platforma darajasida)."
    "INN_BAND" -> "Bu STIR bilan kompaniya tizimda tasdiqlangan. Uning egasidan taklif so‘rang."
    "INN_INVALID" -> "STIR 9 ta raqamdan iborat bo‘lishi kerak."
    "MAVQE_INVALID" -> "Mavqe noto‘g‘ri."
    "AUTH_REQUIRED" -> "Sessiya muddati tugagan. Chiqib, qaytadan kiring."
    "AUTHORIZATION_DENIED" -> "Bu amal uchun ruxsatingiz yo‘q."
    "STALE_VERSION" -> "Ma’lumot boshqa joyda yangilangan. Sahifani qayta yuklang."
    "AZOLIK_TOPILMADI" -> "Bu foydalanuvchi shu kompaniyaning a‘zosi emas."
    "MANAGE_ROLE_REQUIRED" -> "Bu amal uchun direktor (boss) yoki admin roli kerak."
    "PROTECTED_AUTHORITY" -> "Superadmin va kompaniya rahbarining asosiy boshqaruv vakolati himoyalangan."
    "MANAGEMENT_ROLE_REQUIRED" -> "A’zolar va tizim sozlamalarini boshqarish uchun rahbar yoki administrator lavozimi kerak."
    "OPERATION_CONFLICT" -> "Saqlash so‘rovi oldingi amaldan farq qildi. Joriy ruxsatlarni qayta yuklang."
    // parol (KompaniyaPage.tsx)
    "ACCOUNT_OWNER_REQUIRED" -> "Bu global yoki bir necha kompaniyaga tegishli hisob. Parolni hisob egasi yoki platforma administratori boshqaradi."
    "PAROL_QISQA" -> "Parol kamida 8 belgi bo‘lishi kerak."
    // taklif havolalari (t2-ish-joyi.ts)
    "ROL_NOTOGRI" -> "Havola orqali rahbar (boss) yoki admin berilmaydi."
    "TAKLIF_YAROQSIZ" -> "Havola topilmadi yoki bekor qilingan."
    "TAKLIF_MUDDATI_OTGAN" -> "Havolaning muddati tugagan. Yangi havola so‘rang."
    "TAKLIF_TOLDI" -> "Havola bo‘yicha joylar tugagan. Yangi havola so‘rang."
    "RUXSAT_YOQ" -> "Bu amal uchun ruxsatingiz yo‘q."
    // bo'limlar (t2-bolim.ts)
    "SHAXSIY_BOLIMSIZ" -> "Shaxsiy ish joyida bo‘limlar yo‘q."
    "NOM_BAND" -> "Bunday nomli bo‘lim bor."
    "BOLIM_TOPSHIRIQ_BOR" -> "Bo‘limda yopilmagan topshiriqlar bor. Avval ularni yoping yoki bekor qiling."
    "TOPILMADI" -> "Bo‘lim topilmadi."
    "REQUEST_INVALID" -> "Nom 2–80 belgi bo‘lishi kerak."
    "LIMIT" -> "Bo‘limlar soni chegaradan oshdi."
    // xizmat takliflari (t2-mutaxassis.ts)
    "KOMPANIYA_TOPILMADI" -> "Kompaniya topilmadi."
    "QIYMAT_INVALID" -> "Qiymat noto‘g‘ri. Maydonlarni tekshiring."
    else -> null
}

const val XATO_UMUMIY = "Amalni bajarib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring."

/** The user-facing text of a failure ([t] = the app's translator). Offline and step-up get their own wording; the server's own message (korzinka) wins for OTHER. */
fun KOut.Fail.matn(t: (String) -> String): String = when (kind) {
    KFail.OFFLINE -> t("Internet yo‘q. O‘zgartirish faqat onlayn rejimda ishlaydi.")
    KFail.STEP_UP -> t("Tasdiqlash (PIN yoki barmoq izi) bajarilmadi. Amal yuborilmadi.")
    KFail.STALE -> t(xatoKaliti("STALE_VERSION")!!)
    KFail.FORBIDDEN -> t(xatoKaliti("AUTHORIZATION_DENIED")!!)
    KFail.OTHER -> xatoKaliti(code)?.let(t) ?: message ?: t(XATO_UMUMIY)
}

/** Days left in the Korzinka (30 days), from the ISO deletion stamp and `now` in epoch days; null when the date cannot be read. Same rule as the site's `qolganKun`. */
fun korzinkaQolganKun(ochirilgan: String?, nowEpochDay: Long, kun: Int = KORZINKA_KUN): Long? {
    val d = isoEpochDay(ochirilgan) ?: return null
    return maxOf(0L, kun - (nowEpochDay - d))
}

/** `YYYY-MM-DD...` -> days since 1970-01-01 (proleptic Gregorian civil-from-days inverse); null on anything else. */
fun isoEpochDay(iso: String?): Long? {
    if (iso == null || iso.length < 10) return null
    val y = iso.substring(0, 4).toIntOrNull() ?: return null
    val m = iso.substring(5, 7).toIntOrNull() ?: return null
    val d = iso.substring(8, 10).toIntOrNull() ?: return null
    if (iso[4] != '-' || iso[7] != '-' || m !in 1..12 || d !in 1..31) return null
    val yy = if (m <= 2) y - 1 else y
    val era = (if (yy >= 0) yy else yy - 399) / 400
    val yoe = yy - era * 400
    val doy = (153 * (m + (if (m > 2) -3 else 9)) + 2) / 5 + d - 1
    val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
    return era.toLong() * 146097 + doe - 719468
}

/** Percent-encoding of a query value (UTF-8); only unreserved characters are left as they are. */
internal fun urlKod(s: String): String = buildString {
    for (b in s.encodeToByteArray()) {
        val c = b.toInt() and 0xFF
        if (c in 'a'.code..'z'.code || c in 'A'.code..'Z'.code || c in '0'.code..'9'.code || c == '-'.code || c == '_'.code || c == '.'.code || c == '~'.code) append(c.toChar())
        else { append('%'); append("0123456789ABCDEF"[c shr 4]); append("0123456789ABCDEF"[c and 15]) }
    }
}

/** Audit journal query string (`auditJurnalSoroq` of t2-audit.ts without the date filters): keyset cursor, never offset. */
fun auditSoroq(kompaniyaId: Long, f: KAuditFiltr, kursor: KAuditKursor?, limit: Int = 50, kun: (String, Boolean) -> String? = { _, _ -> null }): String {
    val p = mutableListOf("audit_jurnal=$kompaniyaId", "limit=$limit")
    if (f.modul.isNotBlank()) p += "modul=" + urlKod(f.modul)
    if (f.kim.isNotBlank()) p += "kim=" + urlKod(f.kim.trim())
    if (f.hujjat.isNotBlank()) p += "hujjat=" + urlKod(f.hujjat.trim())
    kun(f.dan, false)?.let { p += "dan=" + urlKod(it) }
    kun(f.gacha, true)?.let { p += "gacha=" + urlKod(it) }
    if (kursor != null) { p += "oldin_vaqt=" + urlKod(kursor.vaqt); p += "oldin_id=${kursor.id}" }
    return p.joinToString("&")
}

/** Request bodies are built in ONE place so the tests pin the exact shape the site sends. */
object KBody {
    fun profilYangila(kid: Long, versiya: Long, ozgargan: Map<String, String>, opId: String): JsonObject = buildJsonObject {
        put("action", "profile_update"); put("kompaniya_id", kid); put("expected_version", versiya)
        PROFIL_MAYDONLAR.forEach { k -> ozgargan[k]?.let { put(k, it) } }
        put("operation_id", opId)
    }
    fun stirYubor(kid: Long, inn: String, opId: String) = buildJsonObject { put("action", "stir_yubor"); put("kompaniya_id", kid); put("inn", inn); put("operation_id", opId) }
    fun azoRol(azolikId: Long, rol: String, opId: String) = buildJsonObject { put("action", "member_role"); put("azolik_id", azolikId); put("rol", rol); put("operation_id", opId) }
    fun azoOchir(azolikId: Long, opId: String) = buildJsonObject { put("action", "member_remove"); put("azolik_id", azolikId); put("operation_id", opId) }
    fun azoQosh(kid: Long, login: String, rol: String, opId: String) = buildJsonObject { put("action", "member_add"); put("kompaniya_id", kid); put("login", login); put("rol", rol); put("operation_id", opId) }
    /** Sayt `kompaniyaTaklifYubor` (OdamTaklifForma): @username / telefon / email bo'yicha KUTILADIGAN taklif (a'zo qabul qilgach bo'ladi). Sayt operation_id yubormaydi. */
    fun odamTaklif(kid: Long, qiymat: String, rol: String) = buildJsonObject { put("action", "member_invite"); put("kompaniya_id", kid); put("qiymat", qiymat); put("rol", rol) }
    /** Sayt `taklifYarat` (kirish-taklif): hisob topilmagan telefon uchun bir martalik kod + havola. */
    fun kirishTaklif(kid: Long, ism: String, telefon: String, rol: String) = buildJsonObject { put("amal", "yarat"); put("kompaniya_id", kid); put("ism", ism); put("telefon", telefon); put("rol", rol) }
    /** Sayt `t2-kompaniya-taklif.ts` `taklifYarat`: tomon id (`shartnoma_tomon_id`) YOKI (`inn`, `nom`, `qabul_rol`); `operation_id` har doim. */
    fun tashqiTaklifYarat(kid: Long, tomonId: Long?, inn: String?, nom: String, taklifRol: String, qabulRol: String, opId: String) = buildJsonObject {
        put("operation_id", opId); put("amal", "yarat"); put("kompaniya_id", kid)
        if (tomonId != null) { put("shartnoma_tomon_id", tomonId); put("taklif_rol", taklifRol) }
        else { if (!inn.isNullOrBlank()) put("inn", inn); put("nom", nom); put("taklif_rol", taklifRol); put("qabul_rol", qabulRol) }
    }
    fun tashqiTaklifBekor(kid: Long, aloqaId: Long, opId: String) = buildJsonObject { put("operation_id", opId); put("amal", "bekor"); put("kompaniya_id", kid); put("aloqa_id", aloqaId) }
    fun azolar(kid: Long) = buildJsonObject { put("jadval", "t2_azolik_royxat"); put("filtr", "kompaniya_id=eq.$kid"); put("tartib", "login.asc"); put("limit", 500) }
    fun modullar(kid: Long) = buildJsonObject { put("soro", "modul_holat_v1"); put("kompaniya_id", kid) }
    /** Module on/off = the site's `modulOzgartir`: company override with the company override's version (0 when the module still follows the default). */
    fun modulOzgartir(kid: Long, m: KModul, yoq: Boolean, opId: String) = buildJsonObject {
        put("action", "capability_override_set"); put("kod", m.kod); put("scope", "company"); put("scope_id", kid); put("holat", if (yoq) "on" else "off")
        put("sabab", if (yoq) "Modul yoqildi (kompaniya sozlamasi)" else "Modul o‘chirildi (kompaniya sozlamasi)")
        put("expected_version", if (m.manba == "company") m.versiya else 0L); put("operation_id", opId); put("kompaniya_id", kid)
    }
    fun f2Rejimi(kid: Long, rejim: String, opId: String) = buildJsonObject { put("kompaniya_id", kid); put("kalit", "f2.tasdiq_rejimi"); put("qiymat", rejim); put("operation_id", opId) }
    fun korzinka(kid: Long) = buildJsonObject { put("jadval", "t2_korzinka"); put("filtr", "kompaniya_id=eq.$kid"); put("tartib", "ochirilgan_vaqt.desc"); put("limit", 500) }
    fun korzinkaTiklash(r: KKorzinka): JsonObject {
        val tur = ARXIV_JADVAL[r.jadval]
        return buildJsonObject { if (tur != null) { put("amal", "arxivdan_tiklash_v1"); put("tur", tur) } else { put("amal", "korzinkadan_tiklash"); put("jadval", r.jadval) }; put("id", r.id) }
    }
    fun korzinkaButunlay(r: KKorzinka): JsonObject {
        val tur = ARXIV_JADVAL[r.jadval]
        return buildJsonObject { if (tur != null) { put("amal", "arxiv_butunlay_v1"); put("tur", tur) } else { put("amal", "butunlay_ochirish"); put("jadval", r.jadval) }; put("id", r.id) }
    }

    // ---- logo (`sbKompaniyaLogoOl` / `sbKompaniyaLogoSaqla` of t2-ijro.ts) ----
    fun logo(kid: Long) = buildJsonObject { put("jadval", "t2_kompaniya_logo"); put("filtr", "kompaniya_id=eq.$kid"); put("limit", 1) }
    /** [mime] / [dataB64] null = remove the logo (the site sends `null`, not an empty string). */
    fun logoSaqla(kid: Long, mime: String?, dataB64: String?) = buildJsonObject { put("amal", "kompaniya_logo_saqla"); put("kompaniya_id", kid); put("mime", mime); put("data_b64", dataB64) }

    // ---- faoliyat (t2-katalog.ts `faoliyatSaqla`; the site's `ochiqProfil` of t2-mutaxassis.ts) ----
    fun faoliyatSaqla(kid: Long, qatorlar: List<KFaoliyatQator>, opId: String) = buildJsonObject {
        put("amal", "faoliyat_saqla"); put("kompaniya_id", kid)
        put("faoliyatlar", JsonArray(qatorlar.filter { it.yonalish.isNotBlank() }.map { q -> buildJsonObject { put("yonalish", q.yonalish); put("hudud", q.hudud); put("izoh", q.izoh) } }))
        put("operation_id", opId)
    }
    fun ochiqProfil(kid: Long, ochiq: Boolean) = buildJsonObject { put("amal", "ochiq_profil"); put("kompaniya_id", kid); put("ochiq", ochiq) }

    // ---- taklif havolalari (t2-ish-joyi.ts) ----
    fun taklifYarat(kid: Long, rol: String, muddatSoat: Int, maxSoni: Int, opId: String) = buildJsonObject {
        put("amal", "taklif_yarat"); put("kompaniya_id", kid); put("rol", rol); put("muddat_soat", muddatSoat); put("max_soni", maxSoni); put("izoh", null as String?); put("operation_id", opId)
    }
    fun taklifBekor(kid: Long, taklifId: Long) = buildJsonObject { put("amal", "taklif_bekor"); put("kompaniya_id", kid); put("taklif_id", taklifId) }

    // ---- xizmat takliflari (t2-mutaxassis.ts, company side) ----
    fun taklifJavob(kid: Long, taklifId: Long, qabul: Boolean, izoh: String?) = buildJsonObject { put("amal", "taklif_javob"); put("kompaniya_id", kid); put("taklif_id", taklifId); put("qabul", qabul); put("izoh", izoh) }

    // ---- bo'limlar (t2-bolim.ts: every action carries a fresh operation_id) ----
    fun bolimYarat(kid: Long, nom: String, opId: String) = buildJsonObject { put("action", "bolim_yarat"); put("operation_id", opId); put("kompaniya_id", kid); put("nom", nom) }
    fun bolimNom(kid: Long, bolimId: Long, nom: String, opId: String) = buildJsonObject { put("action", "bolim_nom"); put("operation_id", opId); put("kompaniya_id", kid); put("bolim_id", bolimId); put("nom", nom) }
    fun bolimOchir(kid: Long, bolimId: Long, opId: String) = buildJsonObject { put("action", "bolim_ochir"); put("operation_id", opId); put("kompaniya_id", kid); put("bolim_id", bolimId) }
    fun bolimAzo(kid: Long, bolimId: Long, azolikId: Long, amal: String, opId: String) =
        buildJsonObject { put("action", "bolim_azo"); put("operation_id", opId); put("kompaniya_id", kid); put("bolim_id", bolimId); put("azolik_id", azolikId); put("amal", amal) }
    fun bolimShablon(kid: Long, opId: String) = buildJsonObject { put("action", "bolim_shablon"); put("operation_id", opId); put("kompaniya_id", kid) }

    // ---- vaqtinchalik parol (`azoParolBelgila` of t2-men.ts: no operation_id, the site sends none) ----
    fun parolBelgila(kid: Long, foydalanuvchiId: Long, parol: String) = buildJsonObject { put("action", "member_password_set"); put("kompaniya_id", kid); put("foydalanuvchi_id", foydalanuvchiId); put("yangi_parol", parol) }

    // ---- hujjat dizayni (kompaniyaSozlamaYoz of kompaniya-sozlama-yuklovchi.ts) ----
    fun dizayn(kid: Long, qiymat: JsonObject, opId: String) = buildJsonObject { put("kompaniya_id", kid); put("kalit", "hujjat.dizayn"); put("qiymat", qiymat); put("operation_id", opId) }
}

/** The seven sections over one company. [newOp] = a fresh idempotency key per user action (a retry of the SAME action reuses it). */
class KompaniyaApi(private val tr: KTransport, val kompaniyaId: Long, private val newOp: () -> String) {
    /** Yangi operatsiya kaliti (forma bilan bog'liq: xatodan keyin qayta bosish bir xil kalitni yuboradi). */
    fun yangiOp(): String = newOp()
    private suspend fun get(path: String) = tr.call(path, "GET", null)
    private suspend fun post(path: String, body: JsonObject) = tr.call(path, "POST", body)

    suspend fun profil(): KOut<KProfil> = get("/api/company?profile=$kompaniyaId").out { o ->
        val p = o["profil"].obj() ?: return@out null
        fun s(k: String) = p[k].str().orEmpty()
        KProfil(p["id"].lng() ?: kompaniyaId, s("nom"), s("toliq_nom"), s("inn"), s("manzil"), s("rahbar"), s("telefon"), s("bank"), s("hisob_raqam"), s("mfo"), s("mavqe"),
            p["versiya"].lng() ?: 0L, p["stir_holat"].str(), p["stir_sabab"].str())
    }

    suspend fun profilYangila(p: KProfil, ozgargan: Map<String, String>, opId: String = newOp()): KOut<Unit> =
        post("/api/company", KBody.profilYangila(kompaniyaId, p.versiya, ozgargan, opId)).out { Unit }

    suspend fun stirYubor(inn: String, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.stirYubor(kompaniyaId, inn, opId)).out { Unit }

    suspend fun azolar(): KOut<List<KAzo>> = post("/api/sb", KBody.azolar(kompaniyaId)).out { o ->
        (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KAzo(r["azolik_id"].lng() ?: return@mapNotNull null, r["foydalanuvchi_id"].lng() ?: 0L, r["login"].str().orEmpty(), r["ism"].str().orEmpty(), r["email"].str().orEmpty(), r["rol"].str().orEmpty(), r["holat"].str().orEmpty())
        }
    }

    suspend fun azoRol(azolikId: Long, rol: String, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.azoRol(azolikId, rol, opId)).out { Unit }
    suspend fun azoOchir(azolikId: Long, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.azoOchir(azolikId, opId)).out { Unit }
    suspend fun azoQosh(login: String, rol: String, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.azoQosh(kompaniyaId, login.trim(), rol, opId)).out { Unit }

    /** «Kompaniyaga qo'shish» (OdamTaklifForma): hisob topilmasa va telefon bo'lsa [KOdamTaklif.TelefonKerak] (sayt: havola/kod taklifi). */
    suspend fun odamTaklifYubor(qiymat: String, rol: String): KOdamTaklif {
        val r = post("/api/company", KBody.odamTaklif(kompaniyaId, qiymat.trim(), rol))
        val o = r.body.obj()
        if (!r.ok && (r.code ?: o?.get("code").str()) == "TOPILMADI" && o?.get("telefon_taklif").bool() == true) {
            o?.get("telefon").str()?.let { return KOdamTaklif.TelefonKerak(it) }
        }
        return when (val x = r.out { p -> p["profil"].obj()?.let { KOdamProfil(it["ism"].str().orEmpty(), it["username"].str()) } ?: KOdamProfil("", null) }) {
            is KOut.Ok -> KOdamTaklif.Yuborildi(x.v)
            is KOut.Fail -> KOdamTaklif.Xato(x)
        }
    }
    suspend fun kirishTaklifYarat(ism: String, telefon: String, rol: String): KOut<KKirishTaklif> =
        post("/api/kirish-taklif", KBody.kirishTaklif(kompaniyaId, ism.trim(), telefon, rol)).out { o -> o["kod"].str()?.let { k -> o["havola"].str()?.let { KKirishTaklif(k, it) } } }

    suspend fun tashqiTakliflar(): KOut<List<KTashqiTaklif>> = get("/api/kompaniya-taklif?bolim=royxat&kompaniya_id=$kompaniyaId").out { o ->
        (o["takliflar"].arr() ?: o["natija"].arr())?.mapNotNull { e -> e.obj()?.let { x -> x["id"].lng()?.let { id ->
            KTashqiTaklif(id, x["havola_holat"].str().orEmpty(), x["qabul_kompaniya_nom"].str() ?: x["qabul_nom"].str(), x["qabul_rol"].str().orEmpty(), x["muddati_otgan"].bool() == true)
        } } }
    }
    /** Shartnoma tomonlari; sayt faqat `taklif_bor == false` larini ko'rsatadi. */
    suspend fun tashqiTomonlar(): KOut<List<KTashqiTomon>> = get("/api/kompaniya-taklif?bolim=tomonlar&kompaniya_id=$kompaniyaId").out { o ->
        (o["tomonlar"].arr() ?: o["natija"].arr())?.mapNotNull { e -> e.obj()?.let { x -> x["id"].lng()?.let { id ->
            KTashqiTomon(id, x["nom"].str().orEmpty(), x["rol"].str().orEmpty(), x["shartnoma_raqam"].str(), x["taklif_bor"].bool() == true)
        } } }?.filter { !it.taklifBor }
    }
    suspend fun tashqiTaklifYarat(tomonId: Long?, inn: String?, nom: String, taklifRol: String, qabulRol: String, opId: String = newOp()): KOut<KKirishTaklif> =
        post("/api/kompaniya-taklif", KBody.tashqiTaklifYarat(kompaniyaId, tomonId, inn, nom.trim(), taklifRol.trim(), qabulRol.trim(), opId)).out { o -> o["havola"].str()?.let { KKirishTaklif(o["kod"].str().orEmpty(), it) } ?: KKirishTaklif("", "") }
    suspend fun tashqiTaklifBekor(aloqaId: Long, opId: String = newOp()): KOut<Unit> = post("/api/kompaniya-taklif", KBody.tashqiTaklifBekor(kompaniyaId, aloqaId, opId)).out { Unit }

    /** Effective permissions of every member (read only: the site's «Rollar» shows the same, it has no individual constructor either). */
    suspend fun azolikRuxsatlari(): KOut<List<KRuxsatAzo>> = get("/api/company?azolik_ruxsatlari=$kompaniyaId").out { o ->
        (o["azolar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            val list = (r["effective_permissions"].arr() ?: r["qoshimcha_ruxsatlar"].arr())?.mapNotNull { it.str() }.orEmpty()
            KRuxsatAzo(r["azolik_id"].lng() ?: return@mapNotNull null, r["ism"].str()?.takeIf { it.isNotBlank() } ?: r["login"].str().orEmpty(), r["rol"].str().orEmpty(), r["protected"].bool() == true, list.sorted())
        }
    }

    suspend fun modullar(): KOut<List<KModul>> = post("/api/sb", KBody.modullar(kompaniyaId)).out { o ->
        (o["natija"].obj()?.get("modullar").arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KModul(r["kod"].str() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["izoh"].str(), r["holat"].str() == "on", r["manba"].str().orEmpty(), r["versiya"].lng() ?: 0L)
        }
    }

    suspend fun modulOzgartir(m: KModul, yoq: Boolean, opId: String = newOp()): KOut<Unit> = post("/api/system-control", KBody.modulOzgartir(kompaniyaId, m, yoq, opId)).out { Unit }

    suspend fun sozlama(): KOut<KSozlama> = get("/api/kompaniya-sozlama?kompaniya_id=$kompaniyaId").out { o ->
        val dz = o["sozlamalar"].obj()?.get("hujjat.dizayn").obj()?.get("qiymat")
        KSozlama(o["mavqe"].str(), o["f2_tasdiq_rejimi"].str()?.takeIf { it == "shaxsiy" || it == "korporativ" }, o["yozish_mumkin"].bool() == true, dz != null && dz !is JsonNull, dz.obj())
    }

    /** `hujjat.dizayn` write = the site's `kompaniyaSozlamaYoz` (company setting, `operation_id`); [qiymat] is the whole value (theme per document type + `_uslub`). */
    suspend fun dizaynSaqla(qiymat: JsonObject, opId: String = newOp()): KOut<Unit> = post("/api/kompaniya-sozlama", KBody.dizayn(kompaniyaId, qiymat, opId)).out { Unit }

    suspend fun f2Rejimi(rejim: String, opId: String = newOp()): KOut<Unit> = post("/api/kompaniya-sozlama", KBody.f2Rejimi(kompaniyaId, rejim, opId)).out { Unit }

    suspend fun integratsiyalar(): KOut<List<KIntegratsiya>> = get("/api/system-control?kompaniya_id=$kompaniyaId").out { o ->
        (o["integrations"].arr() ?: JsonArray(emptyList())).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KIntegratsiya(r["id"].str() ?: r["name"].str() ?: return@mapNotNull null, r["name"].str().orEmpty(), r["configured"].bool() == true, r["status"].str().orEmpty(), r["lastCheck"].str(), r["error"].str())
        }
    }

    suspend fun audit(f: KAuditFiltr, kursor: KAuditKursor?, kun: (String, Boolean) -> String? = { _, _ -> null }): KOut<KAuditSahifa> = get("/api/company?" + auditSoroq(kompaniyaId, f, kursor, kun = kun)).out { o ->
        val q = (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KAuditQator(
                r["id"].lng() ?: return@mapNotNull null, r["vaqt"].str().orEmpty(), r["kim_nom"].str().orEmpty(), r["kanal"].str().orEmpty(), r["modul"].str(), r["amal"].str(), r["hujjat"].str(), r["sabab"].str(),
                r["operation_id"].str(), r["sessiya"].str(), r["ip"].str(), r["tafsilot"].str(), r["pul_oldin"].dbl(), r["pul_keyin"].dbl(),
                r["oldin"].obj()?.toString()?.take(4000), r["keyin"].obj()?.toString()?.take(4000),
            )
        }
        val k = o["keyingi"].obj()?.let { c -> c["vaqt"].str()?.let { v -> c["id"].lng()?.let { KAuditKursor(v, it) } } }
        KAuditSahifa(q, o["yana_bor"].bool() == true, k, o["modullar"].arr()?.mapNotNull { it.str() }.orEmpty())
    }

    suspend fun korzinka(): KOut<List<KKorzinka>> = post("/api/sb", KBody.korzinka(kompaniyaId)).out { o ->
        (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KKorzinka(r["id"].lng() ?: return@mapNotNull null, r["nomi"].str().orEmpty(), r["jadval"].str().orEmpty(), r["ochirilgan_vaqt"].str().orEmpty(), r["ochirgan_id"].lng())
        }
    }

    suspend fun korzinkaTiklash(r: KKorzinka): KOut<Unit> = post("/api/sb-yoz", KBody.korzinkaTiklash(r)).out { Unit }
    suspend fun korzinkaButunlay(r: KKorzinka): KOut<Unit> = post("/api/sb-yoz", KBody.korzinkaButunlay(r)).out { Unit }

    // ---------------------------------------------------------------- logo
    suspend fun logo(): KOut<KLogoHolat> = post("/api/sb", KBody.logo(kompaniyaId)).out { o ->
        val q = o["qatorlar"].arr() ?: return@out null
        val r = q.firstOrNull().obj()
        val data = r?.get("data_b64").str()
        val mime = r?.get("mime").str()
        KLogoHolat(if (r != null && data != null && mime != null) KLogo(mime, data, r["versiya"].lng() ?: 0L) else null)
    }
    suspend fun logoSaqla(mime: String?, dataB64: String?): KOut<Unit> = post("/api/sb-yoz", KBody.logoSaqla(kompaniyaId, mime, dataB64)).out { Unit }

    // ---------------------------------------------------------------- faoliyat (katalog)
    suspend fun faoliyat(): KOut<KFaoliyat> = get("/api/tomon?bolim=faoliyat&kompaniya_id=$kompaniyaId").out { o ->
        val n = o["natija"].obj() ?: o
        val y = (n["yonalishlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KYonalish(r["kalit"].str() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["guruh"].str().orEmpty(), r["qollanish"].arr()?.any { it.str() == "tashkilot" } == true)
        }
        val q = (n["faoliyat"].arr() ?: JsonArray(emptyList())).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KFaoliyatQator(r["yonalish"].str().orEmpty(), r["hudud"].str(), r["izoh"].str())
        }
        KFaoliyat(n["turi"].str().orEmpty(), n["ochiq_profil"].bool() == true, y, q)
    }
    suspend fun faoliyatSaqla(qatorlar: List<KFaoliyatQator>, opId: String = newOp()): KOut<Unit> = post("/api/tomon", KBody.faoliyatSaqla(kompaniyaId, qatorlar, opId)).out { Unit }
    suspend fun ochiqProfil(ochiq: Boolean): KOut<Unit> = post("/api/mutaxassis", KBody.ochiqProfil(kompaniyaId, ochiq)).out { Unit }

    // ---------------------------------------------------------------- taklif havolalari
    suspend fun takliflar(): KOut<List<KTaklif>> = get("/api/ish-joyi?bolim=takliflar&kompaniya_id=$kompaniyaId").out { o ->
        (o["takliflar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KTaklif(r["id"].lng() ?: return@mapNotNull null, r["rol"].str().orEmpty(), r["muddat"].str().orEmpty(), r["max_soni"].lng() ?: 0L, r["foydalanildi"].lng() ?: 0L, r["holat"].str().orEmpty())
        }
    }
    /** A 200 without `kod` is a failure (the site: `!r.ok || !r.kod`): the link can not be shown, so nothing is claimed as created. */
    suspend fun taklifYarat(rol: String, muddatSoat: Int, maxSoni: Int, opId: String = newOp()): KOut<KTaklifYangi> =
        post("/api/ish-joyi", KBody.taklifYarat(kompaniyaId, rol, muddatSoat, maxSoni, opId)).out { o -> o["kod"].str()?.takeIf { it.isNotBlank() }?.let { KTaklifYangi(o["taklif_id"].lng(), it) } }
    suspend fun taklifBekor(taklifId: Long): KOut<Unit> = post("/api/ish-joyi", KBody.taklifBekor(kompaniyaId, taklifId)).out { Unit }

    // ---------------------------------------------------------------- xizmat takliflari
    private fun mutaxassis(r: JsonObject): KMutaxassis? {
        val s = r["statistika"].obj()
        return KMutaxassis(
            r["foydalanuvchi_id"].lng() ?: return null, r["ism"].str().orEmpty(), r["kasb"].str(), r["hudud"].str(), r["tajriba_yil"].lng(),
            r["xizmatlar"].arr()?.mapNotNull { it.str() }.orEmpty(), r["haqida"].str(),
            s?.get("f2_soni").lng(), s?.get("tasdiqlangan_f2").lng(), s?.get("obyektlar").lng(), s?.get("jami_summa").dbl(),
        )
    }
    suspend fun kelganTakliflar(): KOut<KKelganlar> = get("/api/mutaxassis?bolim=kelgan&kompaniya_id=$kompaniyaId").out { o ->
        val t = (o["takliflar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KKelganTaklif(r["id"].lng() ?: return@mapNotNull null, r["rol"].str().orEmpty(), r["xabar"].str(), r["holat"].str().orEmpty(), mutaxassis(r["mutaxassis"].obj() ?: return@mapNotNull null) ?: return@mapNotNull null)
        }
        KKelganlar(t, o["ochiq_profil"].bool() == true)
    }
    suspend fun taklifJavob(taklifId: Long, qabul: Boolean, izoh: String?): KOut<Unit> = post("/api/mutaxassis", KBody.taklifJavob(kompaniyaId, taklifId, qabul, izoh?.takeIf { it.isNotBlank() })).out { Unit }
    suspend fun mutaxassislarQidir(kasb: String, matn: String): KOut<List<KMutaxassis>> =
        get("/api/mutaxassis?bolim=mutaxassislar&kompaniya_id=$kompaniyaId&kasb=${urlKod(kasb)}&matn=${urlKod(matn)}").out { o ->
            (o["mutaxassislar"].arr() ?: return@out null).mapNotNull { e -> e.obj()?.let { r -> mutaxassis(r) } }
        }

    // ---------------------------------------------------------------- bo'limlar
    suspend fun bolimlar(): KOut<KBolimlar> = get("/api/company?bolimlar=$kompaniyaId").out { o ->
        val b = (o["bolimlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            val az = r["azolar"].arr()?.mapNotNull { x ->
                val z = x.obj() ?: return@mapNotNull null
                KBolimAzo(z["azolik_id"].lng() ?: return@mapNotNull null, z["foydalanuvchi_id"].lng() ?: 0L, z["ism"].str().orEmpty(), z["login"].str().orEmpty(), z["rol"].str().orEmpty(), z["rahbar"].bool() == true)
            }.orEmpty()
            KBolim(r["id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["men"].bool() == true, az)
        }
        KBolimlar(o["boshqaruvchi"].bool() == true, b)
    }
    suspend fun bolimYarat(nom: String, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.bolimYarat(kompaniyaId, nom.trim(), opId)).out { Unit }
    suspend fun bolimNom(bolimId: Long, nom: String, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.bolimNom(kompaniyaId, bolimId, nom, opId)).out { Unit }
    suspend fun bolimOchir(bolimId: Long, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.bolimOchir(kompaniyaId, bolimId, opId)).out { Unit }
    /** [amal]: `qosh` | `ol` | `rahbar` | `rahbar_ol` (the site's `BolimAmal`). */
    suspend fun bolimAzo(bolimId: Long, azolikId: Long, amal: String, opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.bolimAzo(kompaniyaId, bolimId, azolikId, amal, opId)).out { Unit }
    suspend fun bolimShablon(opId: String = newOp()): KOut<Unit> = post("/api/company", KBody.bolimShablon(kompaniyaId, opId)).out { Unit }

    // ---------------------------------------------------------------- vaqtinchalik parol
    /** The password is generated by the caller ([vaqtinchalikParol]) and only travels in this one request; it is never stored or logged here. */
    suspend fun parolBelgila(foydalanuvchiId: Long, parol: String): KOut<Unit> = post("/api/company", KBody.parolBelgila(kompaniyaId, foydalanuvchiId, parol)).out { Unit }
}
