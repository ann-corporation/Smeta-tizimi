package uz.anncorp.qurai.ui.kabinet

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.math.abs
import kotlin.math.roundToLong
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.STEP_UP_CODE
import uz.anncorp.qurai.ui.kompaniya.XATO_UMUMIY
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.str
import uz.anncorp.qurai.ui.kompaniya.urlKod

/*
 * Bitim kabinetlari (subpudratchi, subpudrat, yetkazuvchi, tender, tender-ochiq) uchun yagona API qatlami: Windows va Android bir xil kodni ishlatadi.
 * Yangi endpoint YO'Q: hammasi saytning o'z manzillari (/api/tomon, /api/sb, /api/sb-yoz, /api/tender-p1) va SAYT yuboradigan aynan shu so'rov tanalari.
 * Bu fayl pul/hajm HISOBLAMAYDI: faqat server bergan qiymatni ko'rsatish uchun o'qiydi (null = noma'lum, "—").
 */

/** Server `code` -> sayt matni (t2-tender.ts TENDER_XATO_XABARI va t2-buyurtma.ts BUYURTMA_XATO_XABARI bilan bir xil so'zlar, tarjima kaliti sifatida). */
val KABINET_XATO: Map<String, String> = mapOf(
    "STIR_TASDIQ_KERAK" to "Tender faqat STIR i tasdiqlangan kompaniyalar uchun. Kompaniya profilida STIR ni kiriting — administrator tekshiradi.",
    "VERSIYA_ESKI" to "Ma’lumot boshqa joyda o‘zgartirilgan. Sahifani yangilang.",
    "HOLAT" to "Holat bu amalga mos emas.",
    "MUDDAT_OTGAN" to "Muddat o‘tgan.",
    "MUDDAT_OTMAGAN" to "Takliflarni ochish uchun muddat tugashi kerak.",
    "MUDDAT_KERAK" to "Avval taklif qabul qilish muddatini kiriting.",
    "IZOH_KERAK" to "Sababni yozing.",
    "ASOS_KERAK" to "G‘olib tanlash asosini yozing (kamida 10 belgi).",
    "MEYOR_YIGINDI" to "Ball usulida mezon vaznlari yig‘indisi 100 bo‘lishi va narx mezoni bo‘lishi kerak.",
    "QATORLAR_YOQ" to "Kamida bitta pozitsiya kerak.",
    "ALOQA_YOQ" to "Tanlangan yetkazuvchi bilan faol aloqa yo‘q.",
    "ALOQA_KERAK" to "G‘olib bilan avval aloqa o‘rnating.",
    "ALOQA_YOPIQ" to "Yetkazuvchi bilan aloqa yopilgan.",
    "QATOR_BAND" to "Bu pozitsiya allaqachon g‘olibga berilgan.",
    "QATOR_NARX" to "Har pozitsiya uchun narxni kiriting (narxsiz pozitsiya yuborilmaydi).",
    "SAVOL_YOPIQ" to "Savol berish muddati tugagan.",
    "JAVOB_BOR" to "Bu savolga javob berilgan.",
    "BAHO_BOR" to "Bu buyurtma baholangan.",
    "RAUND_CHEGARA" to "Qayta raundlar soni cheklangan.",
    "SHARTNOMA_BEGONA" to "Shartnoma topilmadi.",
    "OLISH_KERAK" to "Qayerdan olib ketilishini kiriting.",
    "OTISH_TAQIQ" to "Bu qadamni hozir bajarib bo‘lmaydi.",
    "TOPILMADI" to "Topilmadi yoki sizga ochiq emas.",
    "PERMISSION_DENIED" to "Bu amal uchun ruxsat yo‘q.",
)

/** Foydalanuvchiga ko'rinadigan xato matni: avval sayt jadvali, so'ng serverning o'z xabari, so'ng umumiy. */
fun KOut.Fail.kabMatn(t: (String) -> String): String = when (kind) {
    KFail.OFFLINE, KFail.STEP_UP -> matn(t)
    else -> code?.let { KABINET_XATO[it] }?.let(t) ?: (if (kind == KFail.OTHER) message else null) ?: matn(t).ifBlank { t(XATO_UMUMIY) }
}

/**
 * HTTP javobi -> turli javob. [yassi] = sb-yoz/tomon yozuvlari: tekis javob, sayt `!r.ok || r.code` ni xato deb biladi.
 * O'qishlar: `natija.ok:false` ham xato (kodi natijadan olinadi).
 */
internal fun <T> KRes.kabOut(yassi: Boolean = false, parse: (JsonObject) -> T?): KOut<T> {
    if (status == 0) return KOut.Fail(KFail.OFFLINE)
    val o = body.obj()
    val nat = o?.get("natija").obj()
    val kod = o?.get("code").str() ?: nat?.get("code").str() ?: code
    val yomon = !ok || o == null || o["ok"].bool() == false || nat?.get("ok").bool() == false || (yassi && o["code"].str() != null)
    if (!yomon) return parse(o!!)?.let { KOut.Ok(it) } ?: KOut.Fail(KFail.OTHER, "BAD_ANSWER")
    val msg = o?.get("xabar").str() ?: o?.get("error").str() ?: o?.get("sabab").str()
    val kind = when {
        kod == STEP_UP_CODE -> KFail.STEP_UP
        kod == "VERSIYA_ESKI" || kod == "STALE_VERSION" || status == 409 -> KFail.STALE
        kod == "PERMISSION_DENIED" || kod == "AUTHORIZATION_DENIED" || status == 403 -> KFail.FORBIDDEN
        else -> KFail.OTHER
    }
    return KOut.Fail(kind, kod, msg)
}

// ------------------------------------------------------------------ ko'rsatish yordamchilari (hisob emas)

/** Server bergan sonni ko'rsatish: null = "—" (0 emas). Faqat ming ajratgich va ortiqcha nollarsiz kasr. */
fun son(d: Double?): String {
    if (d == null) return "—"
    val tiyin = (abs(d) * 100).roundToLong()
    val butun = (tiyin / 100).toString()
    val kasr = (tiyin % 100).toInt()
    val g = buildString { butun.forEachIndexed { i, c -> if (i > 0 && (butun.length - i) % 3 == 0) append(' '); append(c) } }
    val k = if (kasr == 0) "" else "," + kasr.toString().padStart(2, '0').trimEnd('0')
    return (if (d < 0 && tiyin != 0L) "-" else "") + g + k
}

/** Epoch kun -> `YYYY-MM-DD` (grigorian). */
fun epochKunIso(z0: Long): String {
    val z = z0 + 719468
    val era = (if (z >= 0) z else z - 146096) / 146097
    val doe = z - era * 146097
    val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = doy - (153 * mp + 2) / 5 + 1
    val m = if (mp < 10) mp + 3 else mp - 9
    val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
    return y.toString().padStart(4, '0') + "-" + m.toString().padStart(2, '0') + "-" + d.toString().padStart(2, '0')
}

/** Sayt `lokaldanIso` o'rniga: sana (YYYY-MM-DD) -> O'zbekiston vaqti (+05:00) bilan kun oxiri. */
fun muddatIso(sana: String): String? = sana.takeIf { Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(it) }?.let { "${it}T23:59:00+05:00" }

/** Matn -> manfiy bo'lmagan son (saytdagi `son()`); vergul nuqta. */
fun sonOqi(v: String): Double? = v.trim().replace(',', '.').takeIf { it.isNotEmpty() }?.toDoubleOrNull()?.takeIf { it >= 0 && it.isFinite() }

// ------------------------------------------------------------------ modellar

data class Aloqa(val id: Long, val holat: String, val menRol: String, val qarshiRol: String, val qarshiNom: String, val qarshiKompaniyaId: Long?)
data class Obyekt(val id: Long, val nom: String)
data class Shartnoma(val id: Long, val raqam: String)

data class SubIsh(
    val id: Long, val aloqaId: Long, val gcNom: String, val obyektId: Long, val obyektNom: String, val kod: String?, val nom: String?, val birlik: String?,
    val hajm: Double?, val narx: Double?, val qqsFoiz: Double?, val qabulHajm: Double?, val kutilayotgan: Double?, val qoralama: Double?,
)
data class SubAkt(
    val id: Long, val aloqaId: Long, val obyektId: Long, val obyektNom: String, val oy: String, val raqam: String?, val holat: String, val taqdimId: Long?,
    val qarorIzoh: String?, val subNom: String, val gcNom: String, val qatorSoni: Long?, val jamiQqsSiz: Double?,
)
data class SubAktQator(val topshiriqId: Long, val kod: String?, val nom: String?, val birlik: String?, val hajm: Double?, val narx: Double?, val izoh: String?)
data class SubAktTafsilot(val akt: SubAkt, val izoh: String?, val qatorlar: List<SubAktQator>, val narxsizQator: Long?, val jamiQqsSiz: Double?)
data class SubTolov(val aktId: Long, val oy: String, val obyektNom: String, val gcNom: String, val ruxsat: Boolean, val jamiQqsSiz: Double?, val shartnomaQabulQqsSiz: Double?, val tolangan: Double?)
data class SubTopshiriq(
    val id: Long, val aloqaId: Long, val subNom: String, val kod: String?, val nom: String?, val birlik: String?, val hajm: Double?, val narx: Double?,
    val qabulHajm: Double?, val kutilayotgan: Double?,
)
data class SubKunAkt(val aktId: Long, val oy: String, val holat: String, val obyektNom: String, val subNom: String, val gcNom: String, val tomon: String, val kutilmoqda: Long, val qabul: Long, val rad: Long)
data class SubKunYozuv(val operationId: String, val sana: String, val hajm: Double?, val izoh: String?, val qaror: String, val sabab: String?)
data class SubKunQator(val id: Long, val topshiriqId: Long, val kod: String?, val nom: String?, val birlik: String?, val aktHajm: Double?, val kunlar: List<SubKunYozuv>, val qabulJami: Double?)
data class SubOyXulosa(val oy: String, val aktlar: List<SubKunAkt>, val pudratchilar: List<Triple<String, Long, Double?>>)

data class TRoyxat(
    val id: Long, val raqam: String?, val nom: String, val tur: String, val holat: String, val effektivHolat: String, val doira: String, val muddat: String?,
    val raund: Long, val versiya: Long, val valyuta: String, val egasi: Boolean, val egasiNom: String?, val byudjetQqsBilan: Double?,
    val qatorSoni: Long, val takliflarSoni: Long?, val meningTaklifHolat: String?,
)
data class TRoyxatSahifa(val qatorlar: List<TRoyxat>, val keyingiId: Long?)
data class TQator(val id: Long, val qatorNo: Long, val lotNo: Long, val nom: String, val birlik: String, val miqdor: Double?, val yetkazishJoyi: String?, val yutganim: Boolean?, val golibTaklifQatorId: Long?)
data class TTaklifQator(val rfqQatorId: Long, val taklifQatorId: Long, val narx: Double?, val muddatKun: Long?)
data class TTaklif(
    val id: Long, val nom: String?, val holat: String, val versiya: Long, val yetkazishNarx: Double?, val qqsFoiz: Double?, val tolovSharti: String?, val amalKun: Long?,
    val kafolatOy: Long?, val izoh: String?, val qatorlar: List<TTaklifQator>,
)
data class TSavol(val id: Long, val savol: String, val javob: String?, val ommaviy: Boolean, val meniki: Boolean, val savolNom: String?)
data class TBuyurtma(val id: Long, val holat: String, val ijrochiNom: String?, val summaNdsSiz: Double?, val baho: Double?)
data class TTafsilot(
    val egasi: Boolean, val ochilgan: Boolean, val ruxsatYoz: Boolean, val ruxsatTasdiq: Boolean,
    val id: Long, val raqam: String?, val nom: String, val tur: String, val holat: String, val effektivHolat: String, val doira: String, val muddat: String?,
    val izoh: String?, val tolovSharti: String?, val valyuta: String, val qqsFoiz: Double?, val raund: Long, val versiya: Long, val byudjetQqsBilan: Double?,
    val golibAsos: String?, val shartnomaId: Long?, val obyektId: Long?, val baholashUsuli: String,
    val qatorlar: List<TQator>, val takliflarSoni: Long?, val takliflar: List<TTaklif>, val savollar: List<TSavol>, val buyurtmalar: List<TBuyurtma>,
)

data class BRoyxat(
    val id: Long, val holat: String, val bosqich: String?, val summaNdsSiz: Double?, val versiya: Long, val xaridorId: Long, val ijrochiId: Long, val qatorSoni: Long,
)
data class BQator(val id: Long, val nom: String, val birlik: String, val miqdor: Double?, val qabulMiqdor: Double?)
data class BTolov(val buyurtmaId: Long, val xaridorNom: String, val ruxsat: Boolean, val qarzQqsBilan: Double?, val tolovHolati: String?)

/** Yozishning javobi: yangi id/versiya (saytdagi `r.id`, `r.versiya`). */
data class YozNatija(val id: Long?, val versiya: Long?)

// ------------------------------------------------------------------ holat mashinalari (sayt bilan bir xil jadvallar, pul emas)

object TenderHolatlar {
    val OTISHLAR: List<Pair<String, String>> = listOf(
        "qoralama" to "tasdiqlashda", "tasdiqlashda" to "qoralama", "tasdiqlashda" to "elon",
        "elon" to "takliflar_yopildi", "elon" to "baholash", "takliflar_yopildi" to "baholash",
        "baholash" to "elon", "baholash" to "golib_tanlandi", "baholash" to "yopildi",
        "golib_tanlandi" to "shartnoma", "golib_tanlandi" to "bajarilmoqda", "shartnoma" to "bajarilmoqda",
        "bajarilmoqda" to "yopildi", "golib_tanlandi" to "yopildi",
        "qoralama" to "bekor", "tasdiqlashda" to "bekor", "elon" to "bekor", "takliflar_yopildi" to "bekor", "baholash" to "bekor",
        "golib_tanlandi" to "bekor", "shartnoma" to "bekor", "bajarilmoqda" to "bekor",
    )
    fun otishMumkin(dan: String, ga: String) = OTISHLAR.any { it.first == dan && it.second == ga }
    fun izohKerak(dan: String, ga: String) = ga == "qoralama" || ga == "takliflar_yopildi" || ga == "bekor" || (ga == "yopildi" && dan == "baholash")

    /** Muddati o'tgan `elon` = `takliflar_yopildi` (server ham shunday ko'rsatadi). [muddatOtdi] = muddat <= hozir, qurilma soati bilan. */
    fun effektiv(holat: String, muddatOtdi: Boolean) = if (holat == "elon" && muddatOtdi) "takliflar_yopildi" else holat

    /** Xaridor tugmalari (TenderTafsilot `harakatlar`). */
    fun harakatlar(holat: String, yoz: Boolean, tasdiq: Boolean, muddatOtdi: Boolean): List<String> {
        val r = mutableListOf<String>()
        fun y(h: String) { if (yoz) r += h }
        fun t(h: String) { if (tasdiq) r += h }
        when (holat) {
            "qoralama" -> { y("tahrir"); y("tasdiqga"); t("bekor") }
            "tasdiqlashda" -> { t("elon"); t("qaytarish"); t("bekor") }
            "elon" -> { if (muddatOtdi) t("ochish") else t("erta_yopish"); t("bekor") }
            "takliflar_yopildi" -> { t("ochish"); t("bekor") }
            "baholash" -> { y("baholash_saqlash"); t("raund"); t("golib"); t("yopish"); t("bekor") }
            "golib_tanlandi" -> { y("shartnoma"); y("bajarilmoqda"); t("yopish"); t("bekor") }
            "shartnoma" -> { y("bajarilmoqda"); t("bekor") }
            "bajarilmoqda" -> { t("yopish"); t("bekor") }
        }
        return r
    }

    /** harakat -> `tender_otish_v1.ga` (g'olib / raund / tahrir / baholash alohida oqim). */
    val HARAKAT_GA: Map<String, String> = mapOf(
        "tasdiqga" to "tasdiqlashda", "qaytarish" to "qoralama", "elon" to "elon", "erta_yopish" to "takliflar_yopildi", "ochish" to "baholash",
        "shartnoma" to "shartnoma", "bajarilmoqda" to "bajarilmoqda", "yopish" to "yopildi", "bekor" to "bekor",
    )
    fun taklifBerishMumkin(holat: String, muddatOtdi: Boolean) = effektiv(holat, muddatOtdi) == "elon"
}

object BuyurtmaHolatlar {
    /** Yetkazuvchi kabineti: har holatda bitta asosiy tugma. holat -> (ga, tugma matni). */
    val IJROCHI_QADAM: Map<String, Pair<String, String>> = mapOf(
        "yuborildi" to ("qabul_qilindi" to "Qabul qilish"),
        "qabul_qilindi" to ("bajarilmoqda" to "Bajarishni boshlash"),
        "bajarilmoqda" to ("tayyor" to "Tayyor"),
        "tayyor" to ("topshirildi" to "Topshirdim"),
    )
    val NOMI: Map<String, String> = mapOf(
        "yuborildi" to "Yuborildi", "qabul_qilindi" to "Qabul qilindi", "rad" to "Rad etildi", "bajarilmoqda" to "Bajarilmoqda", "tayyor" to "Tayyor",
        "topshirildi" to "Topshirildi", "qabul_qilindi_yakuniy" to "Xaridor qabul qildi", "qisman" to "Qisman qabul qilindi", "nizo" to "Nizo", "bekor" to "Bekor qilindi",
    )
}

/** Qatorlar yozuvi: tender yaratish/tahrirlash. */
data class TQatorYozuv(val nom: String, val birlik: String, val miqdor: Double, val lotNo: Int? = null)
data class TTaklifYozuvQator(val rfqQatorId: Long, val narx: Double, val muddatKun: Int?)
data class TTaklifShart(val qqsFoiz: Double, val yetkazishNarx: Double?, val tolovSharti: String?, val amalKun: Int?, val kafolatOy: Int?)

// ------------------------------------------------------------------ so'rov tanalari (BITTA joyda: testlar saytdagi shaklni qotiradi)

object KabBody {
    private fun yoz(amal: String, kid: Long, opId: String?, blok: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit = {}) = buildJsonObject {
        put("amal", amal); put("kompaniya_id", kid); if (opId != null) put("operation_id", opId); blok()
    }
    fun soro(soro: String, kid: Long, blok: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit = {}) = buildJsonObject { put("soro", soro); put("kompaniya_id", kid); blok() }

    // ---- tomon (subpudrat)
    fun subAktYoz(kid: Long, aloqaId: Long, obyektId: Long, oy: String, aktId: Long?, izoh: String?, qatorlar: List<Pair<Long, Double>>, opId: String) = buildJsonObject {
        put("amal", "sub_akt_yoz"); put("kompaniya_id", kid)
        put("aloqa_id", aloqaId); put("obyekt_id", obyektId); put("oy", oy)
        put("qatorlar", buildJsonArray { qatorlar.forEach { (t, h) -> add(buildJsonObject { put("topshiriq_id", t); put("hajm", h) }) } })
        put("akt_id", aktId); put("raqam", null as String?); put("izoh", izoh?.ifBlank { null }); put("operation_id", opId)
    }
    fun subAktYubor(kid: Long, aktId: Long, izoh: String?, opId: String) = buildJsonObject {
        put("amal", "sub_akt_yubor"); put("kompaniya_id", kid); put("sub_akt_id", aktId); put("izoh", izoh?.ifBlank { null }); put("operation_id", opId)
    }
    fun subAktQaytar(kid: Long, aktId: Long, sabab: String?) = buildJsonObject {
        put("amal", "sub_akt_qaytar"); put("kompaniya_id", kid); put("sub_akt_id", aktId); put("sabab", sabab?.ifBlank { null })
    }
    fun subQaror(kid: Long, taqdimId: Long, qaror: String, izoh: String?) = buildJsonObject {
        put("amal", "sub_qaror"); put("kompaniya_id", kid); put("taqdim_id", taqdimId); put("qaror", qaror); put("izoh", izoh?.ifBlank { null })
    }
    fun subTopshiriqBekor(kid: Long, topshiriqId: Long) = buildJsonObject { put("amal", "sub_topshiriq_bekor"); put("kompaniya_id", kid); put("topshiriq_id", topshiriqId) }
    fun subKunHisobot(kid: Long, topshiriqId: Long, sana: String, hajm: Double, izoh: String?, opId: String) = buildJsonObject {
        put("amal", "sub_kun_hisobot"); put("kompaniya_id", kid); put("topshiriq_id", topshiriqId); put("sana", sana); put("hajm", hajm)
        put("izoh", izoh?.ifBlank { null }); put("foto_idlar", buildJsonArray { }); put("operation_id", opId)
    }
    fun subKunQaror(kid: Long, qatorId: Long, kunOpId: String, qaror: String, sabab: String?) = buildJsonObject {
        put("amal", "sub_kun_qaror"); put("kompaniya_id", kid); put("qator_id", qatorId); put("kun_operation_id", kunOpId); put("qaror", qaror); put("sabab", sabab?.ifBlank { null })
    }
    fun subAktQabulli(kid: Long, aktId: Long) = buildJsonObject { put("amal", "sub_akt_qabulli"); put("kompaniya_id", kid); put("sub_akt_id", aktId); put("bosh_olib_tashla", false) }

    // ---- tender (/api/sb o'qish)
    fun tenderRoyxat(kid: Long, yonalish: String, tur: String?, holat: String?, limit: Int?, keyinId: Long?) = soro("tender_royxat_v1", kid) {
        put("yonalish", yonalish); if (!tur.isNullOrBlank()) put("tur", tur); if (!holat.isNullOrBlank()) put("holat", holat)
        if (limit != null) put("limit", limit); if (keyinId != null) put("keyin_id", keyinId)
    }
    fun tenderTafsilot(kid: Long, rfqId: Long) = soro("tender_tafsilot_v2", kid) { put("rfq_id", rfqId) }
    fun obyektlar(kid: Long) = buildJsonObject { put("jadval", "t2_obyekt_jami"); put("filtr", "kompaniya_id=eq.$kid"); put("tartib", "nom.asc"); put("limit", 5000) }
    fun shartnomalar(kid: Long) = buildJsonObject { put("jadval", "t2_shartnoma"); put("filtr", "kompaniya_id=eq.$kid&holat=eq.faol"); put("tartib", "raqam.asc"); put("limit", 5000) }

    // ---- tender (/api/sb-yoz yozish)
    fun tenderSaqla(kid: Long, rfqId: Long?, kutilgan: Long?, tur: String, doira: String, muddat: String?, sarlavha: String, izoh: String?, tolovSharti: String?, qqsFoiz: Double?,
                    qatorlar: List<TQatorYozuv>, opId: String) = yoz("tender_saqla_v1", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan); put("tur", tur); put("doira", doira); put("qabul_kompaniya_idlar", null as String?)
        put("obyekt_id", null as String?); put("muddat", muddat)
        put("maydonlar", buildJsonObject {
            put("sarlavha", sarlavha); if (!izoh.isNullOrBlank()) put("izoh", izoh); if (!tolovSharti.isNullOrBlank()) put("tolov_sharti", tolovSharti)
            if (qqsFoiz != null) put("qqs_foiz", qqsFoiz)
        })
        put("qatorlar", buildJsonArray { qatorlar.forEach { q -> add(buildJsonObject { put("nom", q.nom); put("birlik", q.birlik); put("miqdor", q.miqdor); if (q.lotNo != null) put("lot_no", q.lotNo) }) } })
    }
    fun tenderOtish(kid: Long, rfqId: Long, kutilgan: Long, ga: String, izoh: String?, shartnomaId: Long?, opId: String) = yoz("tender_otish_v1", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan); put("ga", ga); put("izoh", izoh?.ifBlank { null }); put("shartnoma_id", shartnomaId)
    }
    fun tenderRaund(kid: Long, rfqId: Long, kutilgan: Long, muddat: String, izoh: String, opId: String) = yoz("tender_raund_v1", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan); put("muddat", muddat); put("izoh", izoh)
    }
    fun tenderTaklif(kid: Long, rfqId: Long, qatorlar: List<TTaklifYozuvQator>, izoh: String?, shart: TTaklifShart, opId: String) = yoz("tender_taklif_v2", kid, opId) {
        put("rfq_id", rfqId)
        put("qatorlar", buildJsonArray { qatorlar.forEach { q -> add(buildJsonObject { put("rfq_qator_id", q.rfqQatorId); put("narx", q.narx); put("muddat_kun", q.muddatKun) }) } })
        put("izoh", izoh?.ifBlank { null })
        put("shart", buildJsonObject {
            put("qqs_foiz", shart.qqsFoiz); put("yetkazish_narx", shart.yetkazishNarx)
            if (!shart.tolovSharti.isNullOrBlank()) put("tolov_sharti", shart.tolovSharti)
            put("amal_kun", shart.amalKun); put("kafolat_oy", shart.kafolatOy)
        })
    }
    fun tenderTaklifQaytar(kid: Long, taklifId: Long, kutilgan: Long, opId: String) = yoz("tender_taklif_qaytar_v2", kid, opId) { put("taklif_id", taklifId); put("kutilgan_versiya", kutilgan) }
    fun tenderSavolBer(kid: Long, rfqId: Long, savol: String, opId: String) = yoz("tender_savol_ber_v1", kid, opId) { put("rfq_id", rfqId); put("savol", savol) }
    fun tenderJavob(kid: Long, savolId: Long, javob: String, ommaviy: Boolean, opId: String) = yoz("tender_javob_v1", kid, opId) { put("savol_id", savolId); put("javob", javob); put("ommaviy", ommaviy) }
    /** tanlov: taklif_id -> shu takliflga berilgan pozitsiya idlari. */
    fun tenderGolib(kid: Long, rfqId: Long, kutilgan: Long, tanlov: List<Pair<Long, List<Long>>>, asos: String, yakun: Boolean, opId: String) = yoz("tender_golib_v2", kid, opId) {
        put("rfq_id", rfqId); put("kutilgan_versiya", kutilgan)
        put("tanlov", buildJsonArray { tanlov.forEach { (t, q) -> add(buildJsonObject { put("taklif_id", t); put("qator_idlar", buildJsonArray { q.forEach { add(kotlinx.serialization.json.JsonPrimitive(it)) } }) }) } })
        put("asos", asos); put("yakun", yakun)
    }
    fun tenderBahoBer(kid: Long, buyurtmaId: Long, ball: Double, opId: String) = yoz("tender_baho_ber_v1", kid, opId) { put("buyurtma_id", buyurtmaId); put("ball", ball); put("izoh", null as String?) }

    // ---- buyurtma (yetkazuvchi)
    fun buyurtmaRoyxat(kid: Long, yonalish: String) = yoz("buyurtma_royxat_v1", kid, null) { put("yonalish", yonalish) }
    fun buyurtmaTafsilot(kid: Long, id: Long) = yoz("buyurtma_tafsilot_v1", kid, null) { put("buyurtma_id", id) }
    fun buyurtmaTolov(kid: Long) = yoz("buyurtma_tolov_holati_v1", kid, null)
    fun buyurtmaOtish(kid: Long, id: Long, kutilgan: Long, holat: String, opId: String) = yoz("buyurtma_otish_v1", kid, opId) {
        put("buyurtma_id", id); put("kutilgan_versiya", kutilgan); put("holat", holat); put("bosqich", null as String?); put("izoh", null as String?)
    }
    fun buyurtmaOlish(kid: Long, id: Long, kutilgan: Long, manzil: String, opId: String) = yoz("buyurtma_olish_yoz_v1", kid, opId) {
        put("buyurtma_id", id); put("kutilgan_versiya", kutilgan); put("olish", buildJsonObject { put("manzil", manzil) })
    }

    // ---- /api/tender-p1 (ochiq tender)
    fun p1(amal: String, kid: Long, data: JsonObject, opId: String?) = buildJsonObject {
        put("amal", amal); put("kompaniya_id", kid); put("data", data); if (opId != null) put("operation_id", opId)
    }
    fun lotSmetadan(obyektId: Long, tur: String, doira: String, muddat: String, nom: String?, izoh: String?) = buildJsonObject {
        put("obyekt_id", obyektId); put("tur", tur); put("doira", doira); put("muddat", muddat)
        if (!nom.isNullOrBlank()) put("nom", nom); if (!izoh.isNullOrBlank()) put("izoh", izoh)
    }
}

// ------------------------------------------------------------------ API

class KabinetApi(private val tr: KTransport, val kompaniyaId: Long, private val newOp: () -> String) {
    private suspend fun tomonOqi(bolim: String, vararg p: Pair<String, String?>): KRes {
        val q = buildString { append("/api/tomon?bolim=").append(urlKod(bolim)).append("&kompaniya_id=").append(kompaniyaId); p.forEach { (k, v) -> if (!v.isNullOrEmpty()) append('&').append(k).append('=').append(urlKod(v)) } }
        return tr.call(q, "GET", null)
    }
    private suspend fun post(path: String, body: JsonObject) = tr.call(path, "POST", body)
    private fun JsonObject.payload(): JsonElement = this["natija"] ?: this

    private fun yoz(o: JsonObject) = YozNatija(o["id"].lng(), o["versiya"].lng())

    // ---------------- umumiy ro'yxatlar
    suspend fun aloqalar(): KOut<List<Aloqa>> = tomonOqi("aloqalar").kabOut { o ->
        (o["natija"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            Aloqa(r["id"].lng() ?: return@mapNotNull null, r["holat"].str().orEmpty(), r["men_rol"].str().orEmpty(), r["qarshi_rol"].str().orEmpty(), r["qarshi_nom"].str().orEmpty(), r["qarshi_kompaniya_id"].lng())
        }
    }
    suspend fun obyektlar(): KOut<List<Obyekt>> = post("/api/sb", KabBody.obyektlar(kompaniyaId)).kabOut { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; Obyekt(r["id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty()) }
    }
    suspend fun shartnomalar(): KOut<List<Shartnoma>> = post("/api/sb", KabBody.shartnomalar(kompaniyaId)).kabOut { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; val id = r["id"].lng() ?: return@mapNotNull null; Shartnoma(id, r["raqam"].str() ?: "#$id") }
    }

    // ---------------- subpudratchi (ijrochi tomoni)
    private fun subAkt(r: JsonObject, id: Long) = SubAkt(
        id, r["aloqa_id"].lng() ?: 0L, r["obyekt_id"].lng() ?: 0L, r["obyekt_nom"].str().orEmpty(), r["oy"].str().orEmpty(), r["raqam"].str(), r["holat"].str().orEmpty(),
        r["taqdim_id"].lng(), r["qaror_izoh"].str(), r["sub_nom"].str().orEmpty(), r["gc_nom"].str().orEmpty(), r["qator_soni"].lng(), r["jami_qqs_siz"].dbl(),
    )

    suspend fun subIshlarim(): KOut<List<SubIsh>> = tomonOqi("sub_ishlarim").kabOut { o ->
        (o.payload().obj()?.get("ishlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubIsh(r["id"].lng() ?: return@mapNotNull null, r["aloqa_id"].lng() ?: 0L, r["gc_nom"].str().orEmpty(), r["obyekt_id"].lng() ?: 0L, r["obyekt_nom"].str().orEmpty(),
                r["kod"].str(), r["nom"].str(), r["birlik"].str(), r["hajm"].dbl(), r["narx"].dbl(), r["qqs_foiz"].dbl(), r["qabul_hajm"].dbl(), r["kutilayotgan_hajm"].dbl(), r["qoralama_hajm"].dbl())
        }
    }
    suspend fun subAktlar(yonalish: String): KOut<List<SubAkt>> = tomonOqi("sub_aktlar", "yonalish" to yonalish).kabOut { o ->
        (o.payload().obj()?.get("aktlar").arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; subAkt(r, r["id"].lng() ?: return@mapNotNull null) }
    }
    suspend fun subAkt(aktId: Long): KOut<SubAktTafsilot> = tomonOqi("sub_akt", "sub_akt_id" to aktId.toString()).kabOut { o ->
        val p = o.payload().obj() ?: return@kabOut null
        val a = p["akt"].obj() ?: return@kabOut null
        SubAktTafsilot(
            subAkt(a, a["id"].lng() ?: aktId), a["izoh"].str(),
            p["qatorlar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                SubAktQator(r["topshiriq_id"].lng() ?: return@mapNotNull null, r["kod"].str(), r["nom"].str(), r["birlik"].str(), r["hajm"].dbl(), r["narx"].dbl(), r["izoh"].str())
            }, p["narxsiz_qator"].lng(), p["jami_qqs_siz"].dbl(),
        )
    }
    suspend fun subTolov(): KOut<List<SubTolov>> = tomonOqi("sub_tolov").kabOut { o ->
        (o.payload().obj()?.get("aktlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubTolov(r["akt_id"].lng() ?: return@mapNotNull null, r["oy"].str().orEmpty(), r["obyekt_nom"].str().orEmpty(), r["gc_nom"].str().orEmpty(), r["ruxsat"].bool() == true,
                r["jami_qqs_siz"].dbl(), r["shartnoma_qabul_qqs_siz"].dbl(), r["tolangan"].dbl())
        }
    }
    suspend fun subAktYoz(aloqaId: Long, obyektId: Long, oy: String, aktId: Long?, izoh: String?, qatorlar: List<Pair<Long, Double>>, opId: String = newOp()): KOut<YozNatija> =
        post("/api/tomon", KabBody.subAktYoz(kompaniyaId, aloqaId, obyektId, oy, aktId, izoh?.ifBlank { null }, qatorlar, opId)).kabOut(true) { yoz(it) }
    suspend fun subAktYubor(aktId: Long, izoh: String?, opId: String = newOp()): KOut<YozNatija> = post("/api/tomon", KabBody.subAktYubor(kompaniyaId, aktId, izoh, opId)).kabOut(true) { yoz(it) }
    suspend fun subAktQaytar(aktId: Long): KOut<YozNatija> = post("/api/tomon", KabBody.subAktQaytar(kompaniyaId, aktId, null)).kabOut(true) { yoz(it) }
    suspend fun subKunHisobot(topshiriqId: Long, sana: String, hajm: Double, izoh: String?, opId: String = newOp()): KOut<YozNatija> =
        post("/api/tomon", KabBody.subKunHisobot(kompaniyaId, topshiriqId, sana, hajm, izoh, opId)).kabOut(true) { yoz(it) }
    suspend fun subAktQabulli(aktId: Long): KOut<YozNatija> = post("/api/tomon", KabBody.subAktQabulli(kompaniyaId, aktId)).kabOut(true) { yoz(it) }

    // ---------------- subpudrat (bosh pudratchi tomoni)
    suspend fun subBoshqaruv(obyektId: Long): KOut<List<SubTopshiriq>> = tomonOqi("sub_boshqaruv", "obyekt_id" to obyektId.toString()).kabOut { o ->
        (o.payload().obj()?.get("topshiriqlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubTopshiriq(r["id"].lng() ?: return@mapNotNull null, r["aloqa_id"].lng() ?: 0L, r["sub_nom"].str().orEmpty(), r["kod"].str(), r["nom"].str(), r["birlik"].str(),
                r["hajm"].dbl(), r["narx"].dbl(), r["qabul_hajm"].dbl(), r["kutilayotgan_hajm"].dbl())
        }
    }
    suspend fun subTopshiriqBekor(topshiriqId: Long): KOut<YozNatija> = post("/api/tomon", KabBody.subTopshiriqBekor(kompaniyaId, topshiriqId)).kabOut(true) { yoz(it) }
    suspend fun subQaror(taqdimId: Long, qaror: String, izoh: String?): KOut<YozNatija> = post("/api/tomon", KabBody.subQaror(kompaniyaId, taqdimId, qaror, izoh)).kabOut(true) { yoz(it) }

    private fun kunAkt(r: JsonObject, id: Long) = SubKunAkt(
        id, r["oy"].str().orEmpty(), r["holat"].str().orEmpty(), r["obyekt_nom"].str().orEmpty(), r["sub_nom"].str().orEmpty(), r["gc_nom"].str().orEmpty(), r["tomon"].str().orEmpty(),
        r["kutilmoqda"].lng() ?: 0L, r["qabul"].lng() ?: 0L, r["rad"].lng() ?: 0L,
    )
    suspend fun subKunNavbat(): KOut<List<SubKunAkt>> = tomonOqi("sub_kun_navbat").kabOut { o ->
        (o.payload().obj()?.get("aktlar").arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; kunAkt(r, r["sub_akt_id"].lng() ?: return@mapNotNull null) }
    }
    suspend fun subKunAkt(aktId: Long): KOut<List<SubKunQator>> = tomonOqi("sub_kun_navbat", "sub_akt_id" to aktId.toString()).kabOut { o ->
        (o.payload().obj()?.get("qatorlar").arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            SubKunQator(r["id"].lng() ?: return@mapNotNull null, r["topshiriq_id"].lng() ?: 0L, r["kod"].str(), r["nom"].str(), r["birlik"].str(), r["akt_hajm"].dbl(),
                r["kunlar"].arr().orEmptyList().mapNotNull { k ->
                    val y = k.obj() ?: return@mapNotNull null
                    SubKunYozuv(y["operation_id"].str() ?: return@mapNotNull null, y["sana"].str().orEmpty(), y["hajm"].dbl(), y["izoh"].str(), y["qaror"].str().orEmpty(), y["sabab"].str())
                }, r["qabul_jami"].dbl())
        }
    }
    suspend fun subKunQaror(qatorId: Long, kunOpId: String, qaror: String, sabab: String?): KOut<YozNatija> =
        post("/api/tomon", KabBody.subKunQaror(kompaniyaId, qatorId, kunOpId, qaror, sabab)).kabOut(true) { yoz(it) }
    suspend fun subOyXulosa(oy: String?): KOut<SubOyXulosa> = tomonOqi("sub_oy_xulosa", "oy" to oy).kabOut { o ->
        val p = o.payload().obj() ?: return@kabOut null
        SubOyXulosa(p["oy"].str().orEmpty(),
            p["aktlar"].arr().orEmptyList().mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; kunAkt(r, r["sub_akt_id"].lng() ?: return@mapNotNull null) },
            p["subpudratchilar"].arr().orEmptyList().mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; Triple(r["sub_nom"].str().orEmpty(), r["akt_soni"].lng() ?: 0L, r["summa_qqs_siz"].dbl()) })
    }

    // ---------------- tender
    private fun tRoyxat(r: JsonObject, id: Long) = TRoyxat(
        id, r["raqam"].str(), r["nom"].str().orEmpty(), r["tur"].str().orEmpty(), r["holat"].str().orEmpty(), r["effektiv_holat"].str() ?: r["holat"].str().orEmpty(), r["doira"].str().orEmpty(), r["muddat"].str(),
        r["raund"].lng() ?: 1L, r["versiya"].lng() ?: 0L, r["valyuta"].str() ?: "UZS", r["egasi"].bool() == true, r["egasi_nom"].str(), r["byudjet_qqs_bilan"].dbl(),
        r["qator_soni"].lng() ?: 0L, r["takliflar_soni"].lng(), r["mening_taklifim"].obj()?.get("holat").str(),
    )
    suspend fun tenderRoyxat(yonalish: String, tur: String? = null, holat: String? = null, keyinId: Long? = null): KOut<TRoyxatSahifa> =
        post("/api/sb", KabBody.tenderRoyxat(kompaniyaId, yonalish, tur, holat, null, keyinId)).kabOut { o ->
            val n = o["natija"].obj() ?: return@kabOut null
            TRoyxatSahifa((n["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e -> val r = e.obj() ?: return@mapNotNull null; tRoyxat(r, r["id"].lng() ?: return@mapNotNull null) }, n["keyingi_id"].lng())
        }

    suspend fun tenderTafsilot(rfqId: Long): KOut<TTafsilot> = post("/api/sb", KabBody.tenderTafsilot(kompaniyaId, rfqId)).kabOut { o ->
        val n = o["natija"].obj() ?: return@kabOut null
        val f = n["rfq"].obj() ?: return@kabOut null
        val rux = n["ruxsat"].obj()
        TTafsilot(
            n["egasi"].bool() == true, n["ochilgan"].bool() == true, rux?.get("yoz").bool() == true, rux?.get("tasdiq").bool() == true,
            f["id"].lng() ?: rfqId, f["raqam"].str(), f["nom"].str().orEmpty(), f["tur"].str().orEmpty(), f["holat"].str().orEmpty(), f["effektiv_holat"].str() ?: f["holat"].str().orEmpty(),
            f["doira"].str().orEmpty(), f["muddat"].str(), f["izoh"].str(), f["tolov_sharti"].str(), f["valyuta"].str() ?: "UZS", f["qqs_foiz"].dbl(), f["raund"].lng() ?: 1L, f["versiya"].lng() ?: 0L,
            f["byudjet_qqs_bilan"].dbl(), f["golib_asos"].str(), f["shartnoma_id"].lng(), f["obyekt_id"].lng(), f["baholash_usuli"].str() ?: "narx",
            n["qatorlar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TQator(r["id"].lng() ?: return@mapNotNull null, r["qator_no"].lng() ?: 0L, r["lot_no"].lng() ?: 1L, r["nom"].str().orEmpty(), r["birlik"].str().orEmpty(), r["miqdor"].dbl(),
                    r["yetkazish_joyi"].str(), r["mening_yutganim"].bool(), r["golib_taklif_qator_id"].lng())
            },
            n["takliflar_soni"].lng(),
            n["takliflar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TTaklif(r["id"].lng() ?: return@mapNotNull null, r["yetkazuvchi_nom"].str(), r["holat"].str().orEmpty(), r["versiya"].lng() ?: 0L, r["yetkazish_narx"].dbl(), r["qqs_foiz"].dbl(),
                    r["tolov_sharti"].str(), r["amal_kun"].lng(), r["kafolat_oy"].lng(), r["izoh"].str(),
                    r["qatorlar"].arr().orEmptyList().mapNotNull { x ->
                        val q = x.obj() ?: return@mapNotNull null
                        TTaklifQator(q["rfq_qator_id"].lng() ?: return@mapNotNull null, q["taklif_qator_id"].lng() ?: 0L, q["narx"].dbl(), q["muddat_kun"].lng())
                    })
            },
            n["savollar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TSavol(r["id"].lng() ?: return@mapNotNull null, r["savol"].str().orEmpty(), r["javob"].str(), r["ommaviy"].bool() == true, r["meniki"].bool() == true, r["savol_nom"].str())
            },
            n["buyurtmalar"].arr().orEmptyList().mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                TBuyurtma(r["id"].lng() ?: return@mapNotNull null, r["holat"].str().orEmpty(), r["ijrochi_nom"].str(), r["summa_nds_siz"].dbl(), r["baho"].dbl())
            },
        )
    }

    suspend fun tenderSaqla(rfqId: Long?, kutilgan: Long?, tur: String, doira: String, muddat: String?, sarlavha: String, izoh: String?, tolovSharti: String?, qqsFoiz: Double?, qatorlar: List<TQatorYozuv>, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderSaqla(kompaniyaId, rfqId, kutilgan, tur, doira, muddat, sarlavha, izoh, tolovSharti, qqsFoiz, qatorlar, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderOtish(rfqId: Long, kutilgan: Long, ga: String, izoh: String?, shartnomaId: Long?, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderOtish(kompaniyaId, rfqId, kutilgan, ga, izoh, shartnomaId, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderRaund(rfqId: Long, kutilgan: Long, muddat: String, izoh: String, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderRaund(kompaniyaId, rfqId, kutilgan, muddat, izoh, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderTaklif(rfqId: Long, qatorlar: List<TTaklifYozuvQator>, izoh: String?, shart: TTaklifShart, opId: String) =
        post("/api/sb-yoz", KabBody.tenderTaklif(kompaniyaId, rfqId, qatorlar, izoh, shart, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderTaklifQaytar(taklifId: Long, kutilgan: Long, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderTaklifQaytar(kompaniyaId, taklifId, kutilgan, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderSavolBer(rfqId: Long, savol: String, opId: String = newOp()) = post("/api/sb-yoz", KabBody.tenderSavolBer(kompaniyaId, rfqId, savol, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderJavob(savolId: Long, javob: String, ommaviy: Boolean, opId: String = newOp()) = post("/api/sb-yoz", KabBody.tenderJavob(kompaniyaId, savolId, javob, ommaviy, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderGolib(rfqId: Long, kutilgan: Long, tanlov: List<Pair<Long, List<Long>>>, asos: String, yakun: Boolean, opId: String = newOp()) =
        post("/api/sb-yoz", KabBody.tenderGolib(kompaniyaId, rfqId, kutilgan, tanlov, asos, yakun, opId)).kabOut(true) { yoz(it) }
    suspend fun tenderBahoBer(buyurtmaId: Long, ball: Double, opId: String = newOp()) = post("/api/sb-yoz", KabBody.tenderBahoBer(kompaniyaId, buyurtmaId, ball, opId)).kabOut(true) { yoz(it) }

    // ---------------- ochiq tender (/api/tender-p1: `{ok, natija}` o'rami)
    suspend fun lotSmetadan(obyektId: Long, tur: String, doira: String, muddat: String, nom: String?, izoh: String?, opId: String = newOp()): KOut<YozNatija> =
        post("/api/tender-p1", KabBody.p1("lot_smetadan", kompaniyaId, KabBody.lotSmetadan(obyektId, tur, doira, muddat, nom, izoh), opId)).kabOut { YozNatija(it["natija"].obj()?.get("id").lng(), it["natija"].obj()?.get("versiya").lng()) }
    suspend fun korsatish(rfqId: Long, korsat: Boolean, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("korsatish", kompaniyaId, buildJsonObject { put("rfq_id", rfqId); put("korsat", korsat) }, opId)).kabOut { Unit }
    suspend fun aloqaOrnat(rfqId: Long, taklifId: Long, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("aloqa", kompaniyaId, buildJsonObject { put("rfq_id", rfqId); put("taklif_id", taklifId) }, opId)).kabOut { Unit }
    suspend fun narxManba(rfqId: Long, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("narx_manba", kompaniyaId, buildJsonObject { put("rfq_id", rfqId) }, opId)).kabOut { Unit }
    suspend fun ishQadam(rfqId: Long, qadam: String, opId: String = newOp()): KOut<Unit> =
        post("/api/tender-p1", KabBody.p1("ish_qadam", kompaniyaId, buildJsonObject { put("rfq_id", rfqId); put("qadam", qadam) }, opId)).kabOut { Unit }

    // ---------------- yetkazuvchi (buyurtmalar)
    suspend fun buyurtmalar(yonalish: String): KOut<List<BRoyxat>> = post("/api/sb-yoz", KabBody.buyurtmaRoyxat(kompaniyaId, yonalish)).kabOut(true) { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            BRoyxat(r["id"].lng() ?: return@mapNotNull null, r["holat"].str().orEmpty(), r["bosqich"].str(), r["summa_nds_siz"].dbl(), r["versiya"].lng() ?: 0L,
                r["xaridor_kompaniya_id"].lng() ?: 0L, r["ijrochi_kompaniya_id"].lng() ?: 0L, r["qator_soni"].lng() ?: 0L)
        }
    }
    suspend fun buyurtmaQatorlari(id: Long): KOut<List<BQator>> = post("/api/sb-yoz", KabBody.buyurtmaTafsilot(kompaniyaId, id)).kabOut(true) { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            BQator(r["id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["birlik"].str().orEmpty(), r["miqdor"].dbl(), r["qabul_miqdor"].dbl())
        }
    }
    suspend fun buyurtmaTolov(): KOut<List<BTolov>> = post("/api/sb-yoz", KabBody.buyurtmaTolov(kompaniyaId)).kabOut(true) { o ->
        (o["qatorlar"].arr() ?: return@kabOut null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            BTolov(r["buyurtma_id"].lng() ?: return@mapNotNull null, r["xaridor_nom"].str().orEmpty(), r["ruxsat"].bool() == true, r["qarz_qqs_bilan"].dbl(), r["tolov_holati"].str())
        }
    }
    suspend fun buyurtmaOtish(id: Long, kutilgan: Long, holat: String, opId: String = newOp()) = post("/api/sb-yoz", KabBody.buyurtmaOtish(kompaniyaId, id, kutilgan, holat, opId)).kabOut(true) { yoz(it) }
    suspend fun buyurtmaOlish(id: Long, kutilgan: Long, manzil: String, opId: String = newOp()) = post("/api/sb-yoz", KabBody.buyurtmaOlish(kompaniyaId, id, kutilgan, manzil, opId)).kabOut(true) { yoz(it) }
}

private fun JsonArray?.orEmptyList(): List<JsonElement> = this?.toList() ?: emptyList()
