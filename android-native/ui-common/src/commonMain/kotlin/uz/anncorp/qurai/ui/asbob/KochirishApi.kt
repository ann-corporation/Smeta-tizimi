package uz.anncorp.qurai.ui.asbob

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str
import kotlin.math.abs
import kotlin.math.roundToLong

/*
 * Object-to-object material transfer (site: components/ombor/ObyektKochirish.tsx, api/t2-bux-kuchli.ts). Only calls the device BFF allows:
 *   /api/ombor-buyruq  amal=kochirish_royxat | kochirish_yoz | kochirish_bekor
 *   /api/sb            jadval=t2_sklad_qoldiq — what stands at each object. The transfer itself is checked against this table by exact material name;
 *                      the `qoldiq` amal of ombor-buyruq is the balance of a central warehouse, so it is not used here (same as the site).
 */

/** What an object holds of one material (only positive balances are listed). */
data class KoQoldiq(val obyektId: Long, val nom: String, val birlik: String?, val qoldiq: Double)
/** [toliq] = false: the server says that it did not return every row. */
data class KoQoldiqlar(val qatorlar: List<KoQoldiq>, val toliq: Boolean)

data class KoMaterial(val nom: String, val birlik: String?, val miqdor: Double?)
data class KoHujjat(
    val id: Long, val raqam: Long?, val sana: String, val bekor: Boolean, val sabab: String, val bekorSabab: String?, val beruvchi: String, val qabul: String,
    val materiallar: List<KoMaterial>,
)

/** [miqdor] is the typed number after [koMiqdor]: it goes to the server as text, so no rounding happens on the way. */
data class KoQator(val nom: String, val birlik: String?, val miqdor: String)
data class KoYozuv(val beruvchiId: Long, val qabulId: Long, val sana: String, val sabab: String, val qatorlar: List<KoQator>)

sealed interface KoNatija {
    /** [raqam] = number of the transfer document; null for a cancellation. */
    data class Bajarildi(val raqam: Long?) : KoNatija
    /** [yetmaydi] = material to what is really there; [materiallar] = names with different units. */
    data class Rad(val kod: String, val yetmaydi: List<Pair<String, Double?>> = emptyList(), val materiallar: List<String> = emptyList()) : KoNatija
}

/** Comma or dot, positive, at most 6 decimals; anything else is null and never silently corrected (site `berdimMiqdor`). */
fun koMiqdor(s: String): String? = s.trim().replace(',', '.').takeIf { Regex("^[0-9]+(\\.[0-9]{1,6})?$").matches(it) && it.toDouble() > 0 }

/** Quantity with up to 6 decimals; null = «—», never 0. */
fun koSon(v: Double?): String {
    if (v == null || v.isNaN() || v.isInfinite()) return "—"
    val c = (abs(v) * 1_000_000).roundToLong()
    val butun = (c / 1_000_000).toString().reversed().chunked(3).joinToString(" ").reversed()
    val kasr = (c % 1_000_000).toString().padStart(6, '0').trimEnd('0')
    return (if (v < 0 && c != 0L) "-" else "") + butun + (if (kasr.isEmpty()) "" else ",$kasr")
}

/** Server refusal -> the site's text (`kochirishXatoMatni` + `omborXatoMatni`). */
fun koXatoMatni(r: KoNatija.Rad, t: (String) -> String): String {
    val royxat = r.yetmaydi.joinToString("; ") { (nom, bor) -> nom + ": " + t("bor") + " " + koSon(bor) }
    return when (r.kod) {
        "QOLDIQ_YETMAYDI" -> (t("Beruvchi obyektda bu miqdor yo‘q.") + " " + royxat).trim()
        "QAYTARIB_BOLMAYDI" -> (t("Qaytarib bo‘lmaydi: qabul qilgan obyekt materialni ishlatib bo‘lgan.") + " " + royxat).trim()
        "BIRLIK_MOS_EMAS" -> t("Ikki obyektda bu material har xil birlikda yozilgan") + ": " + r.materiallar.joinToString(", ")
        "DAVR_YOPIQ" -> t("Bu oy yopilgan. Boshqa sana tanlang yoki buxgalterdan oyni ochishni so‘rang.")
        "OBYEKT_BEGONA" -> t("Obyekt shu kompaniyaga tegishli emas.")
        "MIGRATSIYA_YOQ" -> t("Ko‘chirish serverda hali yoqilmagan.")
        "SHAKL" -> t("Server javobi tushunarsiz. Sahifani yangilang va ro‘yxatni tekshiring.")
        "PERMISSION_DENIED" -> t("Bu amal uchun ruxsat yo‘q.")
        "DATE_IN_FUTURE" -> t("Sana kelajakda bo‘lishi mumkin emas.")
        "INVALID_INPUT", "QATORLAR_NOTOGRI" -> t("Ma’lumot noto‘g‘ri (nom, birlik, miqdor).")
        "OPERATION_ID_CONFLICT" -> t("Bu amal boshqa ma’lumot bilan yuborilgan. Sahifani yangilang.")
        "NETWORK" -> t("Aloqa yo‘q. Qayta urinib ko‘ring.")
        else -> t("Bajarilmadi. Birozdan keyin urinib ko‘ring.")
    }
}

class KochirishApi(private val tr: KTransport, val kompaniyaId: Long, private val newOp: () -> String = { "" }) {
    fun qoldiqBody(): JsonObject = buildJsonObject { put("jadval", "t2_sklad_qoldiq"); put("filtr", "kompaniya_id=eq.$kompaniyaId"); put("limit", 5000) }

    suspend fun qoldiqlar(): KOut<KoQoldiqlar> = tr.call("/api/sb", "POST", qoldiqBody()).out { o ->
        val q = (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KoQoldiq(
                r["obyekt_id"].lng() ?: return@mapNotNull null, r["nomi"].str() ?: return@mapNotNull null, r["birligi"].str()?.takeIf { it.isNotBlank() },
                r["qoldiq"].dbl()?.takeIf { it > 0 } ?: return@mapNotNull null,
            )
        }
        KoQoldiqlar(q.sortedBy { it.nom.lowercase() }, o["toliq"].bool() != false)
    }

    fun royxatBody(): JsonObject = buildJsonObject { put("amal", "kochirish_royxat"); put("kompaniya_id", kompaniyaId) }

    /** The last 50 documents, newest first. A row of an unexpected shape makes the whole answer an error, not a shorter list. */
    suspend fun royxat(): KOut<List<KoHujjat>> = tr.call(YOL, "POST", royxatBody()).out { o ->
        (o["qatorlar"].arr() ?: return@out null).map { e ->
            val r = e.obj() ?: return@out null
            val m = r["materiallar"].arr() ?: return@out null
            KoHujjat(
                r["id"].lng() ?: return@out null, r["raqam"].lng(), r["sana"].str().orEmpty(), r["holat"].str() == "bekor", r["sabab"].str().orEmpty(), r["bekor_sabab"].str(),
                r["beruvchi"].str() ?: "—", r["qabul"].str() ?: "—",
                m.mapNotNull { it.obj() }.map { x -> KoMaterial(x["nomi"].str().orEmpty(), x["birligi"].str(), x["miqdor"].dbl()) },
            )
        }
    }

    fun yozBody(y: KoYozuv, opId: String): JsonObject = buildJsonObject {
        put("amal", "kochirish_yoz"); put("kompaniya_id", kompaniyaId); put("beruvchi_obyekt_id", y.beruvchiId); put("qabul_obyekt_id", y.qabulId)
        put("sana", y.sana); put("sabab", y.sabab.trim())
        putJsonArray("qatorlar") { y.qatorlar.forEach { q -> addJsonObject { put("nomi", q.nom); put("birligi", q.birlik); put("miqdor", q.miqdor) } } }
        put("operation_id", opId)
    }

    /** [opId] stays the same for one filled-in form: a repeated press after a lost answer never makes a second document. */
    suspend fun yoz(y: KoYozuv, opId: String = newOp()): KoNatija = tr.call(YOL, "POST", yozBody(y, opId)).natija { o -> o["raqam"].lng()?.let { KoNatija.Bajarildi(it) } }

    fun bekorBody(id: Long, sabab: String): JsonObject = buildJsonObject {
        put("amal", "kochirish_bekor"); put("kompaniya_id", kompaniyaId); put("kochirish_id", id); put("sabab", sabab.trim())
    }

    suspend fun bekor(id: Long, sabab: String): KoNatija =
        tr.call(YOL, "POST", bekorBody(id, sabab)).natija { o -> if (o["holat"].str() == "bekor") KoNatija.Bajarildi(null) else null }

    private fun KRes.natija(oqi: (JsonObject) -> KoNatija?): KoNatija {
        if (status == 0) return KoNatija.Rad("NETWORK")
        val o = body.obj()
        if (ok && o != null && o["ok"].bool() == true) return oqi(o) ?: KoNatija.Rad("SHAKL")
        return KoNatija.Rad(
            o?.get("code").str() ?: code ?: "HTTP_$status",
            o?.get("yetmaydi").arr()?.mapNotNull { it.obj() }?.map { x -> x["nomi"].str().orEmpty() to x["bor"].dbl() }.orEmpty(),
            o?.get("materiallar").arr()?.mapNotNull { it.str() }.orEmpty(),
        )
    }

    private companion object { const val YOL = "/api/ombor-buyruq" }
}
