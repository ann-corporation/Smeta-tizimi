package uz.anncorp.smeta.core.suhbat

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject

/*
 * QURAI Suhbat kontrakti v1 (Kotlin nusxasi). Manba: `workers/suhbat/kontrakt/v1/suhbat.schema.json`
 * (u esa `workers/suhbat/src/kontrakt.ts` bilan Worker testida solishtiriladi). ADR: docs/architecture/SUHBAT_ADR_2026-12.md §4.4 —
 * ilovalar shu v1 shaklga quriladi. Maydon nomlari sxemadagidek (SerialName), SuhbatKontraktTest sxema bilan maydonma-maydon solishtiradi:
 * sxemaga maydon qo'shilsa yoki o'chsa test qizil bo'ladi. Maydon qo'shish orqaga mos; o'chirish yoki turini o'zgartirish — v2.
 */

/** Kontrakt versiyasi (Worker `KONTRAKT_VERSIYA`, WS `salom.v`). */
const val SUHBAT_KONTRAKT_VERSIYA = 1

/** Suhbat id naqshi: sxemadagi `$defs.suhbatId.pattern` bilan AYNAN bir xil (test tekshiradi). 1:1 = `dm-<min>-<max>`, guruh = `g-<uuid>`. */
const val SUHBAT_ID_NAQSH = "^(dm-[1-9][0-9]{0,18}-[1-9][0-9]{0,18}|g-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$"
private val SUHBAT_ID = Regex(SUHBAT_ID_NAQSH)

/** Kontraktdagi suhbat id mi (URL ga qo'yishdan oldin tekshiriladi: begona matn manzilga tushmaydi). */
fun suhbatIdYaroqli(id: String?): Boolean = id != null && SUHBAT_ID.matches(id)

/** Suhbat paketi o'zining JSON sozlamasi bilan o'qiydi: noma'lum (kelajakdagi, orqaga mos) maydonlar e'tiborsiz qoladi. */
internal val SUHBAT_JSON = Json { ignoreUnknownKeys = true }

/** Sxema `$defs.royxatElement`: suhbatlar ro'yxatining bitta qatori (har foydalanuvchining `SuhbatUser` DO sidan). */
@Serializable
data class RoyxatElement(
    val suhbat: String,
    /** `dm` | `guruh`. */
    val turi: String,
    /** Guruh nomi; 1:1 da null (sarlavha hamroh ismidan). */
    val nom: String? = null,
    /** null — shaxsiy (foydalanuvchiniki). */
    @SerialName("kompaniya_id") val kompaniyaId: Long? = null,
    /** 1:1 da ikkinchi odam. */
    val hamroh: Long? = null,
    @SerialName("oxirgi_seq") val oxirgiSeq: Long = 0,
    /** Unix ms (UTC). */
    @SerialName("oxirgi_vaqt") val oxirgiVaqt: Long = 0,
    @SerialName("oxirgi_muallif") val oxirgiMuallif: Long? = null,
    /** Oxirgi xabarning qisqa ko'rinishi (server qisqartirgan, <= 240). */
    @SerialName("oxirgi_korinish") val oxirgiKorinish: String? = null,
    /** O'qish kursori (seq). */
    val oqilgan: Long = 0,
    val oqilmagan: Int = 0,
) {
    val guruh: Boolean get() = turi == "guruh"
}

/** Sxema `$defs.xabar`: bitta xabar (WS `xabar` freymi, tarix sahifasi). Ro'yxat ekrani uni faqat ko'rinish uchun ishlatadi. */
@Serializable
data class SuhbatXabar(
    val suhbat: String,
    val seq: Long,
    @SerialName("klient_id") val klientId: String,
    val muallif: Long,
    val vaqt: Long,
    /** `matn` | `media` (kengayadi: `ai`, `karta` — M2). */
    val turi: String,
    /** O'chirilgan xabarda null. */
    val matn: String? = null,
    @SerialName("javob_seq") val javobSeq: Long? = null,
    val tahrirlandi: Long? = null,
    val ochirildi: Boolean = false,
    /** Media meta (PR4); ro'yxat uni ochmaydi, shaklini saqlaydi. */
    val media: JsonObject? = null,
    /** Uzatilgan xabarning asl muallifi va vaqti. */
    val forward: JsonObject? = null,
    /** QURAI hujjati havolasi (`jadval`, `id`); nomi/holati huquq bo'yicha BFF'dan. Kartani chizmaydigan ekran `matn` ni ko'rsatadi. */
    val karta: JsonObject? = null,
    val reaksiyalar: JsonArray? = null,
)

/** BFF qo'shadigan profil (`t2_suhbat_profillar_v1`): 1:1 sarlavhasi va muallif ismi. Sxemada yo'q (BFF javobi), `frontend/src/suhbat/holat.ts` Profil bilan bir xil. */
@Serializable
data class SuhbatProfil(
    val id: Long,
    val ism: String = "",
    val username: String? = null,
    @SerialName("avatar_rang") val avatarRang: String? = null,
)

/** POST /api/suhbat {amal:"royxat"} javobi: `{ok, men, royxat: royxatElement[], profillar}` (BFF `suhbatAmal` 'royxat'). */
@Serializable
data class RoyxatJavob(
    val men: Long? = null,
    val royxat: List<RoyxatElement> = emptyList(),
    val profillar: Map<String, SuhbatProfil> = emptyMap(),
    /** Qadalgan / ovozsiz / arxiv (`royxat` javobi); eski server bermasa null. */
    val sozlamalar: Map<String, SuhbatSozlama>? = null,
)
