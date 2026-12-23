package uz.anncorp.qurai.ui.aosr

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * Quality and geodesy of the site (api/t2-sifat.ts, lib/quruvchi/sifat.ts): the incoming-material inspection journal with quarantine,
 * executive schemes and geodetic documents. The device writes the inspection record, its closing and a basic scheme record linked to an act
 * (AosrSxema.kt); deviation tables and geodetic point sheets stay on the site. Unknown is null, never 0; a broken row is dropped and counted.
 */

data class NazoratYozuv(
    val id: Long, val harakatId: Long, val kirimSana: String, val nomi: String, val birligi: String?, val miqdor: Double?, val yetkazuvchi: String?,
    val natija: String, val tekshiruvSana: String, val holat: String, val sertifikatRaqam: String?, val sertifikatAmalGacha: String?,
    val izoh: String?, val radMiqdor: Double?, val tekshirdi: String?,
)

data class Karantin(val nomi: String, val birligi: String?, val miqdor: Double?, val sabab: String?)
data class NazoratRoyxat(val yozuvlar: List<NazoratYozuv>, val karantin: List<Karantin>, val tashlandi: Int)

data class SxemaYozuv(val id: Long, val nom: String, val raqam: String?, val sana: String, val aosrRaqam: String?, val chizdi: String, val tekshirdi: String?, val olchov: Long?, val chetda: Long?)
data class GeodezYozuv(val id: Long, val tur: String, val raqam: String, val sana: String, val aosrRaqam: String?, val joy: String?, val asbob: String, val bajardi: String, val nuqta: Long?, val chetda: Long?)
data class IjroRoyxat(val sxemalar: List<SxemaYozuv>, val geodez: List<GeodezYozuv>, val tashlandi: Int)

/** A stock receipt that has no active inspection record yet. */
data class KirimQator(val id: Long, val sana: String, val nomi: String, val birligi: String?, val miqdor: Double, val yetkazuvchi: String?)

data class NazoratForma(
    val natija: String = "", val izoh: String = "", val radMiqdor: String = "", val sertifikatRaqam: String = "", val amalGacha: String = "",
    val tekshirdi: String = "", val tekshiruvSana: String = "",
)

private fun JsonElement?.sm(): String? = str()?.takeIf { it.isNotBlank() }
private fun JsonElement?.kun(): String? = sm()?.take(10)?.takeIf { Regex("\\d{4}-\\d{2}-\\d{2}").matches(it) }

fun parseNazorat(body: JsonObject): NazoratRoyxat? {
    val r = body["natija"].obj() ?: return null
    if (r["ok"].bool() != true) return null
    val y = r["yozuvlar"].arr() ?: return null
    val k = r["karantin"].arr() ?: return null
    var tashlandi = 0
    val yozuvlar = y.mapNotNull { e ->
        val o = e.obj()
        val id = o?.get("id").lng(); val h = o?.get("harakat_id").lng(); val natija = o?.get("natija").str()?.takeIf { it in NAZORAT_NATIJALAR }
        val ts = o?.get("tekshiruv_sana").kun(); val ks = o?.get("kirim_sana").kun(); val holat = o?.get("holat").str()?.takeIf { it == "faol" || it == "qaytarildi" }
        val nomi = o?.get("nomi").sm()
        if (o == null || id == null || h == null || natija == null || ts == null || ks == null || holat == null || nomi == null) { tashlandi++; null }
        else NazoratYozuv(id, h, ks, nomi, o["birligi"].sm(), o["miqdor"].dbl(), o["yetkazuvchi"].sm(), natija, ts, holat,
            o["sertifikat_raqam"].sm(), o["sertifikat_amal_gacha"].kun(), o["izoh"].sm(), o["rad_miqdor"].dbl(), o["tekshirdi_fio"].sm())
    }
    val karantin = k.mapNotNull { e ->
        val o = e.obj(); val nomi = o?.get("nomi").sm()
        if (o == null || nomi == null) { tashlandi++; null } else Karantin(nomi, o["birligi"].sm(), o["miqdor"].dbl(), o["sabab"].sm())
    }
    return NazoratRoyxat(yozuvlar, karantin, tashlandi)
}

fun parseIjro(body: JsonObject): IjroRoyxat? {
    val r = body["natija"].obj() ?: return null
    if (r["ok"].bool() != true) return null
    val s = r["sxemalar"].arr() ?: return null
    val g = r["geodez"].arr() ?: return null
    var tashlandi = 0
    val sx = s.mapNotNull { e ->
        val o = e.obj(); val id = o?.get("id").lng(); val sana = o?.get("sana").kun(); val nom = o?.get("nom").sm(); val chizdi = o?.get("chizdi_fio").sm()
        if (o == null || id == null || sana == null || nom == null || chizdi == null) { tashlandi++; null }
        else SxemaYozuv(id, nom, o["raqam"].sm(), sana, o["aosr_raqam"].sm(), chizdi, o["tekshirdi_fio"].sm(), o["olchov_soni"].lng(), o["chetda_soni"].lng())
    }
    val gd = g.mapNotNull { e ->
        val o = e.obj(); val id = o?.get("id").lng(); val sana = o?.get("sana").kun(); val tur = o?.get("tur").str()?.takeIf { it in GEODEZ_TURLAR }
        val raqam = o?.get("raqam").sm(); val asbob = o?.get("asbob_nom").sm(); val bajardi = o?.get("bajardi_fio").sm()
        if (o == null || id == null || sana == null || tur == null || raqam == null || asbob == null || bajardi == null) { tashlandi++; null }
        else GeodezYozuv(id, tur, raqam, sana, o["aosr_raqam"].sm(), o["joy"].sm(), asbob, bajardi, o["nuqta_soni"].lng(), o["chetda_soni"].lng())
    }
    return IjroRoyxat(sx, gd, tashlandi)
}

val NAZORAT_NATIJALAR = listOf("qabul", "izohli", "rad")
val GEODEZ_TURLAR = listOf("razbivka", "reper", "syomka")

fun nazoratNomi(t: (String) -> String, n: String) = when (n) { "qabul" -> t("Qabul qilindi"); "izohli" -> t("Izoh bilan qabul"); "rad" -> t("Rad etildi"); else -> n }
fun geodezTurNomi(t: (String) -> String, n: String) = when (n) {
    "razbivka" -> t("O‘qlarni joyiga chiqarish (razbivka)"); "reper" -> t("Reper topshirish"); "syomka" -> t("Ijro s‘yomkasi"); else -> n
}

/** Same rules as the server (and the site form); null = the form may be sent. */
fun nazoratFormaXato(f: NazoratForma, bugun: String, kirimSana: String, hajm: Double): String? {
    if (f.natija !in NAZORAT_NATIJALAR) return "Natijani tanlang"
    if (f.natija != "qabul" && f.izoh.trim().length < 3) return "Sababini yozing"
    if (f.natija == "qabul" && f.amalGacha.isNotEmpty() && f.amalGacha < f.tekshiruvSana) return "Sifat hujjati muddati o‘tgan — «Izoh bilan» yoki «Rad» tanlang"
    if (f.tekshiruvSana > bugun || f.tekshiruvSana < kirimSana.take(10)) return "Tekshiruv sanasi kirimdan oldin yoki kelajakda bo‘lmaydi"
    if (f.natija == "rad") {
        val r = f.radMiqdor.replace(',', '.').trim().toDoubleOrNull()
        if (r == null || !(r > 0 && r <= hajm)) return "Rad miqdori 0 dan katta va kirimdan oshmasin"
    }
    return null
}

object SifatWire {
    fun oqi(soro: String, k: Long, o: Long) = buildJsonObject { put("soro", soro); put("kompaniya_id", k); put("obyekt_id", o) }

    fun kirimlar(k: Long, o: Long) = buildJsonObject {
        put("jadval", "t2_sklad_harakat"); put("filtr", "kompaniya_id=eq.$k&obyekt_id=eq.$o&operatsiya=eq.prixod")
        put("ustunlar", "id,sana,nomi,birligi,obyomi,postavshik,holat"); put("tartib", "yaratildi.desc,id.desc"); put("limit", 500)
    }

    fun yoz(k: Long, o: Long, harakatId: Long, f: NazoratForma, opId: String) = buildJsonObject {
        put("amal", "sklad_kirish_nazorat_yoz_v1"); put("kompaniya_id", k); put("obyekt_id", o); put("harakat_id", harakatId)
        put("malumot", buildJsonObject {
            fun p(key: String, v: String) { if (v.isNotBlank()) put(key, v.trim()) }
            put("natija", f.natija); p("izoh", f.izoh); if (f.natija == "rad") p("rad_miqdor", f.radMiqdor.replace(',', '.'))
            p("sertifikat_raqam", f.sertifikatRaqam); p("sertifikat_amal_gacha", f.amalGacha); p("tekshirdi_fio", f.tekshirdi); p("tekshiruv_sana", f.tekshiruvSana)
        })
        put("operation_id", opId)
    }

    fun yop(k: Long, nazoratId: Long, amal: String, sabab: String, opId: String) = buildJsonObject {
        put("amal", "sklad_kirish_nazorat_yop_v1"); put("kompaniya_id", k); put("nazorat_id", nazoratId); put("yop_amal", amal); put("sabab", sabab.trim()); put("operation_id", opId)
    }
}

/** Server error codes of the site in plain words; anything else falls back to the common message. */
private val SIFAT_XATO = mapOf(
    "FUNKSIYA_YOQ" to "Kirish nazorati va ijro hujjatlari bu bazada hali yoqilmagan (server yangilanishi kutilmoqda).",
    "SERTIFIKAT_MUDDATI_OTGAN" to "Sifat hujjati muddati tekshiruv kunida o‘tgan — «Qabul» qilib bo‘lmaydi.",
    "RAD_MIQDOR" to "Rad miqdori 0 dan katta va kirimdan oshmasin", "SABAB_KERAK" to "Sababini yozing",
    "NAZORAT_BOR" to "Bu kirim allaqachon tekshirilgan.", "KIRIM_TOPILMADI" to "Kirim topilmadi yoki bu obyektga tegishli emas.",
    "RAD_EMAS" to "Faqat rad etilgan partiya qaytariladi", "PERMISSION_DENIED" to "Bu amal uchun ruxsatingiz yo‘q (hujjat yozish huquqi kerak).",
)

fun sifatXatoMatni(t: (String) -> String, f: KOut.Fail): String = SIFAT_XATO[f.code]?.let(t) ?: f.matn(t)

suspend fun AosrApi.nazorat(o: Long): KOut<NazoratRoyxat> =
    call("/api/sb", "POST", SifatWire.oqi("sklad_kirish_nazorat_royxat_v1", kompaniyaId, o), ::parseNazorat)

suspend fun AosrApi.ijroHujjatlari(o: Long): KOut<IjroRoyxat> =
    call("/api/sb", "POST", SifatWire.oqi("aosr_ijro_royxat_v1", kompaniyaId, o), ::parseIjro)

/** Receipts of the object (newest first) without an active inspection record. Returns and corrections (quantity <= 0) are not inspected. */
suspend fun AosrApi.tekshirilmaganKirimlar(o: Long, tekshirilgan: Set<Long>): KOut<List<KirimQator>> =
    call("/api/sb", "POST", SifatWire.kirimlar(kompaniyaId, o)) { b ->
        b["qatorlar"].arr()?.mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            val id = r["id"].lng() ?: return@mapNotNull null
            val miqdor = r["obyomi"].dbl() ?: return@mapNotNull null
            val holat = r["holat"].str()
            if (id in tekshirilgan || miqdor <= 0 || (holat != null && holat != "faol")) null
            else KirimQator(id, r["sana"].kun().orEmpty(), r["nomi"].sm() ?: return@mapNotNull null, r["birligi"].sm(), miqdor, r["postavshik"].sm())
        }
    }

/** Success only when the server names the written record (a bare `{ok:true}` is not enough). */
private fun yozuvId(b: JsonObject): Long? = (b["natija"].obj() ?: b)["id"].lng()

suspend fun AosrApi.nazoratYoz(o: Long, harakatId: Long, f: NazoratForma, opId: String): KOut<Long> =
    call("/api/sb-yoz", "POST", SifatWire.yoz(kompaniyaId, o, harakatId, f, opId), ::yozuvId)

suspend fun AosrApi.sxemaYoz(body: JsonObject): KOut<Long> =
    call("/api/sb-yoz", "POST", body, ::yozuvId)

suspend fun AosrApi.nazoratYop(nazoratId: Long, amal: String, sabab: String, opId: String): KOut<Long> =
    call("/api/sb-yoz", "POST", SifatWire.yop(kompaniyaId, nazoratId, amal, sabab, opId), ::yozuvId)
