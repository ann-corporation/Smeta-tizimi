package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * «Xodimlar» (kadrlar) - the employee list of the site's HR page (frontend/src/admin/hr/HrXodimlar.tsx, api/t2-hr.ts).
 * Read:  /api/sb { soro: "hr_xodimlar_v1", kompaniya_id }  -> natija { maosh_yopiq, pii_yopiq, xodimlar[], sxemalar[], sozlama, obyektlar[] }.
 * Write: /api/sb-yoz { amal: "hr_xodim_saqla_v1", ... } (online only; the outbox is not used; operation_id makes a retry idempotent).
 * The wage base is the server's value (never added up here); a value the server did not send, or hid (`maosh_yopiq`), stays null = unknown, never 0.
 * Pure (no Android, no Compose): unit-tested, shared by Windows and Android.
 */

/** Role codes of `t2_hr_xodim.rol` with the same labels as the site (`lib/hr/qarorlar.ts` ROL_NOMI). */
val XODIM_ROLLAR: List<Pair<String, String>> = listOf(
    "prorab" to "Prorab", "brigadir" to "Brigadir", "usta" to "Usta", "ishchi" to "Ishchi", "muhandis" to "Muhandis", "pto" to "PTO", "boshqa" to "Boshqa",
)

/** Wage base kinds: oylik (oklad per month), kunlik (per day), donabay (by work order). Labels as on the site. */
val XODIM_BAZA_TURLARI: List<Pair<String, String>> = listOf("oylik" to "Oklad (oyiga)", "kunlik" to "Kunlik stavka", "donabay" to "Donabay (naryad bo'yicha)")

/** The site's default wage kind for a new employee of the given role (`HR_ROL_BAZA_TURI`): brigadier / master / worker are paid by work order, the rest by the month. */
fun xodimBazaSukut(rol: String): String = if (rol == "ishchi" || rol == "usta" || rol == "brigadir") "donabay" else "oylik"

fun xodimRolNomi(rol: String?): String = XODIM_ROLLAR.firstOrNull { it.first == rol }?.second ?: rol ?: "—"
fun xodimBazaNomi(turi: String?): String = XODIM_BAZA_TURLARI.firstOrNull { it.first == turi }?.second ?: turi ?: "—"

data class XodimObyekt(val obyektId: Long, val obyekt: String, val ulushFoiz: Double?, val rol: String?, val dan: String?, val gacha: String?)

data class XodimPii(val pinfl: String?, val pasport: String?, val telefon: String?, val manzil: String?)

data class Xodim(
    val kadrId: Long, val ism: String, val lavozim: String?, val holat: String?, val foydalanuvchiId: Long?, val hrBor: Boolean,
    val rol: String?, val grafik: Int?, val bazaTuri: String?, val bazaSumma: Double?, val sxemaId: Long?,
    val qabulSana: String?, val boshSana: String?, val versiya: Int?, val obyektlar: List<XodimObyekt>, val pii: XodimPii?,
)

data class XodimSxema(val id: Long, val nom: String, val faol: Boolean)

data class XodimJavob(
    /** True when the server hides the wage base from this user (`maosh_yopiq`): the wage fields are not shown and not sent. */
    val maoshYopiq: Boolean, val piiYopiq: Boolean,
    val xodimlar: List<Xodim>, val sxemalar: List<XodimSxema>, val obyektlar: List<DebtObject>,
)

fun xodimRequest(companyId: Long): JsonObject = buildJsonObject { put("soro", "hr_xodimlar_v1"); put("kompaniya_id", companyId) }

private fun JsonElement?.xBool(): Boolean? = (this as? JsonPrimitive)?.booleanOrNull

/** `{ok:true, natija:{ok:true, xodimlar:[...]}}` -> typed answer; null for any other shape (never an exception). */
fun parseXodimlar(body: JsonElement?): XodimJavob? {
    val root = body.obj() ?: return null
    if (root["ok"].xBool() != true) return null
    val n = root["natija"].obj() ?: return null
    if (n["ok"].xBool() == false) return null
    val list = n["xodimlar"].arr() ?: return null
    val xodimlar = list.mapNotNull { e ->
        val o = e.obj() ?: return@mapNotNull null
        val id = o["kadr_id"].num()?.toLong() ?: return@mapNotNull null
        val pii = o["pii"].obj()?.let { XodimPii(it["pinfl"].str(), it["pasport"].str(), it["telefon"].str(), it["manzil"].str()) }
        Xodim(
            id, o["ism"].str().orEmpty(), o["lavozim"].str(), o["holat"].str(), o["foydalanuvchi_id"].num()?.toLong(), o["hr_bor"].xBool() ?: false,
            o["rol"].str(), o["grafik"].num()?.toInt(), o["baza_turi"].str(), o["baza_summa"].num(), o["sxema_id"].num()?.toLong(),
            o["qabul_sana"].str(), o["bosh_sana"].str(), o["versiya"].num()?.toInt(),
            o["obyektlar"].arr().orEmpty().mapNotNull { x ->
                val p = x.obj() ?: return@mapNotNull null
                XodimObyekt(p["obyekt_id"].num()?.toLong() ?: return@mapNotNull null, p["obyekt"].str().orEmpty(), p["ulush_foiz"].num(), p["rol"].str(), p["dan"].str(), p["gacha"].str())
            },
            pii,
        )
    }
    val sxemalar = n["sxemalar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { XodimSxema(it["id"].num()?.toLong() ?: return@mapNotNull null, it["nom"].str().orEmpty(), it["faol"].xBool() ?: true) } }
    val obyektlar = n["obyektlar"].arr().orEmpty().mapNotNull { e -> e.obj()?.let { DebtObject(it["id"].num()?.toLong() ?: return@mapNotNull null, it["nom"].str().orEmpty()) } }
    return XodimJavob(n["maosh_yopiq"].xBool() ?: false, n["pii_yopiq"].xBool() ?: false, xodimlar, sxemalar, obyektlar)
}

private fun flatSearch(s: String) = s.trim().lowercase().filter { it != '\'' && it != '`' && it != '‘' && it != '’' && it != 'ʻ' && it != 'ʼ' }

/** The site's search box: F.I.O or position, case and apostrophe insensitive. Order is the server's. */
fun filterXodim(list: List<Xodim>, query: String): List<Xodim> {
    val q = flatSearch(query)
    if (q.isEmpty()) return list
    return list.filter { flatSearch(it.ism + " " + it.lavozim.orEmpty()).contains(q) }
}

/** The editable form: texts as typed; [toPayload] turns it into the server's shape. */
data class XodimForma(
    val kadrId: Long? = null, val versiya: Int? = null,
    val ism: String = "", val lavozim: String = "", val rol: String = "ishchi", val grafik: Int = 5,
    val bazaTuri: String = "donabay", val bazaSumma: String = "", val sxemaId: Long? = null,
    val qabulSana: String = "", val boshSana: String = "",
    val pinfl: String = "", val pasport: String = "", val telefon: String = "", val manzil: String = "",
    /** Object attachments are kept as they are (editing them is a site feature of the card); a new employee has none. */
    val obyektlar: List<XodimObyekt> = emptyList(),
) {
    val yangi: Boolean get() = kadrId == null
    /** Same rule as the site: a name is the only mandatory field. */
    val toldirilgan: Boolean get() = ism.isNotBlank()

    companion object {
        fun yangi(): XodimForma = XodimForma(bazaTuri = xodimBazaSukut("ishchi"))
        fun of(x: Xodim): XodimForma = XodimForma(
            x.kadrId, x.versiya, x.ism, x.lavozim.orEmpty(), x.rol ?: "ishchi", x.grafik ?: 5, x.bazaTuri ?: xodimBazaSukut(x.rol ?: "ishchi"),
            x.bazaSumma?.let { s -> if (s % 1.0 == 0.0) s.toLong().toString() else s.toString() }.orEmpty(), x.sxemaId, x.qabulSana.orEmpty(), x.boshSana.orEmpty(),
            x.pii?.pinfl.orEmpty(), x.pii?.pasport.orEmpty(), x.pii?.telefon.orEmpty(), x.pii?.manzil.orEmpty(), x.obyektlar,
        )
    }
}

/** A typed amount ("1 500 000", "1500000,50"); blank or not a number -> null (the site's `num`). */
fun parseXodimSumma(s: String): Double? = s.replace(Regex("[\\s ]"), "").replace(',', '.').takeIf { it.isNotEmpty() }?.toDoubleOrNull()?.takeIf { it.isFinite() }

/**
 * /api/sb-yoz body of `hr_xodim_saqla_v1` (frontend `hrXodimSaqla`). Wage fields only when the server did not hide them ([maoshYopiq] false), PII only
 * when [piiYopiq] is false - exactly as the site's form does. [kutilganVersiya] is the version the card was opened with (stale writes are refused by the server).
 */
fun xodimSaqlaPayload(companyId: Long, f: XodimForma, maoshYopiq: Boolean, piiYopiq: Boolean, operationId: String): JsonObject = buildJsonObject {
    put("amal", "hr_xodim_saqla_v1"); put("kompaniya_id", companyId)
    if (f.kadrId == null) put("kadr_id", JsonNull) else put("kadr_id", f.kadrId)
    if (f.versiya == null) put("kutilgan_versiya", JsonNull) else put("kutilgan_versiya", f.versiya)
    put("profil", buildJsonObject {
        put("ism", f.ism.trim()); if (f.lavozim.isNotBlank()) put("lavozim", f.lavozim.trim())
        put("rol", f.rol); put("grafik", if (f.grafik == 6) 6 else 5); put("baza_turi", f.bazaTuri)
        if (!maoshYopiq) { val s = parseXodimSumma(f.bazaSumma); if (s == null) put("baza_summa", JsonNull) else put("baza_summa", s) }
        if (f.sxemaId == null) put("sxema_id", JsonNull) else put("sxema_id", f.sxemaId)
        if (f.qabulSana.isBlank()) put("qabul_sana", JsonNull) else put("qabul_sana", f.qabulSana)
        if (f.boshSana.isBlank()) put("bosh_sana", JsonNull) else put("bosh_sana", f.boshSana)
    })
    if (piiYopiq) put("pii", JsonNull) else put("pii", buildJsonObject {
        fun nz(k: String, v: String) { if (v.isBlank()) put(k, JsonNull) else put(k, v.trim()) }
        nz("pinfl", f.pinfl); nz("pasport", f.pasport); nz("telefon", f.telefon); nz("manzil", f.manzil)
    })
    put("obyektlar", buildJsonArray {
        f.obyektlar.forEach { o ->
            add(buildJsonObject {
                put("obyekt_id", o.obyektId); put("ulush_foiz", o.ulushFoiz ?: 100.0)
                if (o.rol == null) put("rol", JsonNull) else put("rol", o.rol)
                if (o.dan == null) put("dan", JsonNull) else put("dan", o.dan)
                if (o.gacha == null) put("gacha", JsonNull) else put("gacha", o.gacha)
            })
        }
    })
    put("operation_id", operationId)
}

sealed interface XodimYozNatija {
    data class Saqlandi(val kadrId: Long?) : XodimYozNatija
    data class Xato(val kod: String?, val offline: Boolean = false) : XodimYozNatija
}

fun xodimYozNatija(r: ApiResult): XodimYozNatija {
    if (r.networkError) return XodimYozNatija.Xato(null, offline = true)
    val o = r.body.obj()
    val ok = r.ok && o?.get("ok").xBool() != false
    return if (ok) XodimYozNatija.Saqlandi(o?.get("kadr_id").num()?.toLong()) else XodimYozNatija.Xato(r.code ?: o?.get("code").str() ?: o?.get("error").str() ?: "HTTP ${r.status}")
}

/** The site's `hrXato` sentences (api/t2-hr.ts). Unknown codes show the code. */
fun xodimXatoMatni(kod: String?, offline: Boolean = false): String = when {
    offline -> "Internet yo'q: xodimni saqlash faqat onlayn."
    kod == null || kod.isBlank() -> "Amal bajarilmadi."
    kod.contains("STALE_VERSION") -> "Yozuv shu orada o'zgargan - yangilab qayta urinib ko'ring."
    kod.contains("PERMISSION_DENIED") || kod.contains("42501") || kod == "FORBIDDEN" -> "Bu amal uchun ruxsatingiz yo'q."
    else -> kod
}

class XodimRepository(private val api: BffApi) {
    sealed interface Yuk {
        data class Ok(val javob: XodimJavob) : Yuk
        data object Offline : Yuk
        data object Taqiq : Yuk
        data object Xato : Yuk
    }

    suspend fun yukla(companyId: Long): Yuk {
        val r = api.bff("/api/sb", "POST", xodimRequest(companyId))
        return when {
            r.networkError -> Yuk.Offline
            r.status == 403 -> Yuk.Taqiq
            !r.ok -> Yuk.Xato
            else -> parseXodimlar(r.body)?.let { Yuk.Ok(it) } ?: Yuk.Xato
        }
    }

    suspend fun saqla(companyId: Long, f: XodimForma, maoshYopiq: Boolean, piiYopiq: Boolean, operationId: String): XodimYozNatija =
        xodimYozNatija(api.bff("/api/sb-yoz", "POST", xodimSaqlaPayload(companyId, f, maoshYopiq, piiYopiq, operationId)))
}
