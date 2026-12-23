package uz.anncorp.smeta.core.suhbat

import kotlinx.serialization.SerialName
import uz.anncorp.smeta.core.data.HierarchySource
import uz.anncorp.smeta.core.data.groupOf
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.longOrNull

/*
 * Suhbat oynasi va ro'yxatining kengaytmalari (saytdagi `frontend/src/suhbat/holat.ts`, `yordamchi.ts`, `HujjatKarta.tsx` ning sof qismi):
 * qadalgan / ovozsiz / arxiv, rasm va fayl meta, QURAI hujjati kartasi, o'qilgan kursor, ilova ichidagi suhbat manzili. Server yo'li o'sha: /api/suhbat.
 */

/** Foydalanuvchining shu suhbat uchun shaxsiy sozlamasi (sayt `SuhbatSozlama`). */
@Serializable
data class SuhbatSozlama(val qadalgan: Boolean = false, val ovozsiz: Boolean = false, val arxiv: Boolean = false)

/** `info` amali: a'zo va u qayergacha o'qigan. */
@Serializable
data class SuhbatAzo(val u: Long, val rol: String = "azo", val oqilgan: Long = 0)

@Serializable
data class SuhbatInfoToliq(val id: String, val turi: String = "dm", val nom: String? = null, val azolar: List<SuhbatAzo> = emptyList())

@Serializable
data class SuhbatInfoToliqJavob(val info: SuhbatInfoToliq, val profillar: Map<String, SuhbatProfil> = emptyMap())

/** Media meta (xabar.media): kalit/sha klientga kerak emas. */
data class SuhbatMedia(val bayt: Long, val mime: String, val nom: String?, val eskiz: String?) {
    val rasm: Boolean get() = mime.startsWith("image/")
}

private fun JsonObject.matn(k: String) = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
private fun JsonObject.son(k: String) = (this[k] as? JsonPrimitive)?.longOrNull

fun suhbatMedia(x: SuhbatXabar): SuhbatMedia? {
    val m = x.media ?: return null
    if (x.ochirildi) return null
    val mime = m.matn("mime") ?: return null
    return SuhbatMedia(m.son("bayt") ?: 0, mime, m.matn("nom"), m.matn("eskiz"))
}

/** Xabardagi QURAI hujjati havolasi. */
data class KartaHavola(val jadval: String, val id: Long) {
    val kalit: String get() = "$jadval:$id"
}

val KARTA_JADVAL = setOf("t2_akt", "t2_aosr", "t2_erp_taminot")

fun kartaHavola(x: SuhbatXabar): KartaHavola? {
    val k = x.karta ?: return null
    if (x.ochirildi) return null
    val jadval = k.matn("jadval") ?: return null
    val id = k.son("id") ?: return null
    return if (jadval in KARTA_JADVAL && id > 0) KartaHavola(jadval, id) else null
}

/** Karta xabarining izohi: birinchi qator — belgi («📄 F-2»), qolgani izoh (sayt `xabarMatni`). */
fun xabarMatni(x: SuhbatXabar): String = if (x.karta != null) x.matn.orEmpty().substringAfter('\n', "") else x.matn.orEmpty()

@Serializable
data class HujjatAmal(val kalit: String, val id: Long? = null, val token: String? = null)

/** `kartalar` javobi: har ko'ruvchi o'z huquqi bo'yicha (ochiq=false — yopiq). */
@Serializable
data class SuhbatKarta(
    val jadval: String, val id: Long, val ochiq: Boolean = false, val egasi: Boolean = false, val kompaniya: String? = null,
    @SerialName("obyekt_id") val obyektId: Long? = null, val obyekt: String? = null, val raqam: String? = null, val nom: String? = null,
    val oy: String? = null, val sana: String? = null, val holat: String? = null, @SerialName("ichki_holat") val ichkiHolat: String? = null,
    val amal: HujjatAmal? = null, val ochish: HujjatAmal? = null,
)

@Serializable
data class KartalarJavob(val kartalar: List<SuhbatKarta> = emptyList())

/** Holat rangi: OK / OGOH / XAVF / INFO. */
enum class KartaRang { OK, OGOH, XAVF, INFO }

data class KartaHolati(val matn: String, val rang: KartaRang)

object KartaKorinish {
    private val HOLAT = mapOf(
        "draft" to KartaHolati("Qoralama", KartaRang.OGOH), "submitted" to KartaHolati("Tasdiq kutmoqda", KartaRang.OGOH),
        "checked" to KartaHolati("Tekshirildi, tasdiq kutmoqda", KartaRang.OGOH), "rejected" to KartaHolati("Qaytarilgan", KartaRang.XAVF),
        "approved" to KartaHolati("Tasdiqlangan", KartaRang.OK), "cancelled" to KartaHolati("Bekor qilingan", KartaRang.XAVF),
        "superseded" to KartaHolati("Yangisi bilan almashtirilgan", KartaRang.XAVF), "procurement" to KartaHolati("Xaridda", KartaRang.INFO),
        "ordered" to KartaHolati("Buyurtma berilgan", KartaRang.INFO), "partially_delivered" to KartaHolati("Qisman yetkazilgan", KartaRang.INFO),
        "delivered" to KartaHolati("Yetkazilgan", KartaRang.OK), "closed" to KartaHolati("Yopilgan", KartaRang.OK),
        "yangi" to KartaHolati("Qoralama", KartaRang.OGOH), "imzolandi" to KartaHolati("Imzolangan", KartaRang.OK),
        "tasdiqlangan" to KartaHolati("Tasdiqlangan", KartaRang.OK),
    )
    private val UMUMIY = mapOf(
        "amalda" to KartaHolati("Amalda", KartaRang.OK), "qoralama" to KartaHolati("Tasdiqlanmagan", KartaRang.OGOH),
        "bekor" to KartaHolati("Bekor qilingan", KartaRang.XAVF), "almashtirilgan" to KartaHolati("Yangisi bilan almashtirilgan", KartaRang.XAVF),
    )

    /** Umumiy holat bekor / almashtirilgan bo'lsa u ustun; aks holda ichki bosqich. Noma'lum kod — null (ko'rsatilmaydi). */
    fun holat(k: SuhbatKarta): KartaHolati? =
        if (k.holat == "bekor" || k.holat == "almashtirilgan") UMUMIY[k.holat] else HOLAT[k.ichkiHolat.orEmpty()] ?: UMUMIY[k.holat.orEmpty()]

    fun turi(jadval: String): String = when (jadval) { "t2_akt" -> "F-2"; "t2_aosr" -> "АОСР"; "t2_erp_taminot" -> "Zayavka"; else -> "Hujjat" }

    /**
     * Kutilayotgan amalning (imzo, tasdiq) sayt yo'li: aniq yozuvni ochadigan native ekran yo'q, shuning uchun ilova ichidagi veb sahifada ochiladi.
     * Faqat `/admin/...` (bir martalik bilet qoidasi); boshqa amal — null.
     */
    fun amalYoli(k: SuhbatKarta): String? {
        val a = k.amal ?: return null
        return when (a.kalit) {
            "zayavka_tasdiqla" -> "/admin/xarid"
            "zanjir" -> a.id?.let { "/admin/hujjat-aylanish?zanjir=$it" }
            "taqdim" -> a.id?.let { "/admin/taqdimlar?id=$it" }
            else -> null
        }
    }

    /**
     * Karta bosilganda ochiladigan sayt yo'li: kutilayotgan amal, bo'lmasa taqdim sahifasi (sayt `kartaTugma`). null — yo'l yo'q: ilova hujjatning
     * o'z native ekranini (obyekt bo'yicha) ochadi. Tekshiruv havolasi (ochiq sahifa) bilet bilan ochilmaydi.
     */
    fun ochishYoli(k: SuhbatKarta): String? =
        amalYoli(k) ?: k.ochish?.takeIf { it.kalit == "taqdim" && !k.egasi }?.id?.let { "/admin/taqdimlar?id=$it" }
}

/** Ro'yxat bo'limlari (sayt: «Qadalganlar», «Kompaniya guruhlari», «Shaxsiy yozishmalar», «Arxiv»). */
enum class RoyxatBolim { QADALGAN, KOMPANIYA, SHAXSIY }

data class RoyxatGuruhi(val bolim: RoyxatBolim, val elementlar: List<RoyxatElement>)

object SuhbatBolimlar {
    /**
     * [r] — allaqachon tartiblangan va filtrlangan ro'yxat. Arxivdagilar faqat [arxivda] da (qidiruvda hammasi chiqadi). Qadalganlar tepada,
     * qolgani kompaniya guruhi / shaxsiy. Sozlama yo'q (server eski) — hech kim qadalmagan va arxivda emas.
     */
    fun guruhla(r: List<RoyxatElement>, sozlama: Map<String, SuhbatSozlama>?, arxivda: Boolean, qidiruv: Boolean): List<RoyxatGuruhi> {
        fun s(e: RoyxatElement) = sozlama?.get(e.suhbat) ?: SuhbatSozlama()
        val korinadi = r.filter { qidiruv || s(it).arxiv == arxivda }
        val qadalgan = korinadi.filter { s(it).qadalgan }
        val qolgan = korinadi.filter { !s(it).qadalgan }
        return listOf(
            RoyxatGuruhi(RoyxatBolim.QADALGAN, qadalgan),
            RoyxatGuruhi(RoyxatBolim.KOMPANIYA, qolgan.filter { it.guruh && it.kompaniyaId != null }),
            RoyxatGuruhi(RoyxatBolim.SHAXSIY, qolgan.filter { !(it.guruh && it.kompaniyaId != null) }),
        ).filter { it.elementlar.isNotEmpty() }
    }

    fun arxivSoni(r: List<RoyxatElement>, sozlama: Map<String, SuhbatSozlama>?): Int = r.count { sozlama?.get(it.suhbat)?.arxiv == true }
}

/** Boshqalar qayergacha o'qigan (sayt `oqilganGacha`): a'zo kursori yoki boshqaning oxirgi yozgan xabari. */
fun oqilganGacha(kursorlar: Map<Long, Long>, xabarlar: List<SuhbatXabar>, men: Long?): Long {
    var m = 0L
    kursorlar.forEach { (u, seq) -> if (u != men && seq > m) m = seq }
    xabarlar.forEach { if (it.muallif != men && it.seq > m) m = it.seq }
    return m
}

/** Ilova ochadigan sayt yo'li suhbat oynasimi: `/admin/suhbatlar[?s=<id>|yangi=1]`. Boshqa parametr (taklif havolasi) — null (saytda qoladi). */
data class SuhbatManzil(val suhbat: String? = null, val yangi: Boolean = false)

fun suhbatManzili(yol: String): SuhbatManzil? {
    val bosh = yol.substringBefore('?')
    if (bosh != SuhbatYol.ROYXAT_BILET && bosh != SuhbatYol.ROYXAT_VEB && bosh != "/q/suhbat") return null
    val q = yol.substringAfter('?', "").split('&').filter { it.isNotEmpty() }.associate { it.substringBefore('=') to it.substringAfter('=', "") }
    if (q.keys.any { it != "s" && it != "yangi" }) return null
    val s = q["s"]
    if (s != null && !suhbatIdYaroqli(s)) return null
    // Qobiq «Bosh» sahifasi suhbatsiz — oddiy bosh sahifa, suhbat emas.
    if (bosh == SuhbatYol.ROYXAT_VEB && s == null && q["yangi"] != "1") return null
    return SuhbatManzil(s, q["yangi"] == "1")
}

internal fun jsonBool(o: JsonObject, k: String) = (o[k] as? JsonPrimitive)?.booleanOrNull
internal fun jsonArr(o: JsonObject, k: String) = o[k] as? JsonArray

/* ---------- Bog'langan suhbatlar: LOYIHA › SHARTNOMA › OBYEKT (sayt `qobiq/suhbat-guruh.ts` `suhbatDaraxti`) ---------- */

/** Suhbat havolasi (/api/suhbat-bog `royxat`). Suhbat bittasiga bog'lanadi: loyiha, shartnoma yoki obyekt. */
@Serializable
data class SuhbatBog(
    val suhbat: String,
    @SerialName("loyiha_id") val loyihaId: Long? = null,
    @SerialName("shartnoma_id") val shartnomaId: Long? = null,
    @SerialName("obyekt_id") val obyektId: Long? = null,
)

/** Bitta guruh: [yol] — nomlar (bog'lanmagan qavat yozilmaydi); [bogsiz] — havolasi yo'q yoki nishoni daraxtda yo'q suhbatlar. */
data class SuhbatTugun(val kalit: String, val bogsiz: Boolean, val yol: List<String>, val elementlar: List<RoyxatElement>)

/** Saytdagi qoida: obyektdan shartnoma va loyiha, shartnomadan loyiha topiladi; nomdan taxmin yo'q; bog'lanmaganlar oxirida. */
fun suhbatDaraxti(
    royxat: List<RoyxatElement>, boglar: List<SuhbatBog>, src: HierarchySource, obyektNomi: Map<Long, String>,
    loyihasiz: String, shartnomaSoz: String,
): List<SuhbatTugun> {
    val loyiha = src.loyihalar.associateBy { it.id }
    val shartnoma = src.shartnomalar.associateBy { it.id }
    val obyektlar = obyektNomi.keys + src.obyektLoyiha.keys + src.links.map { it.obyektId }
    val bog = boglar.associateBy { it.suhbat }
    val guruhlar = LinkedHashMap<String, Pair<List<String>, MutableList<RoyxatElement>>>()
    val bogsiz = ArrayList<RoyxatElement>()
    for (e in royxat) {
        val b = bog[e.suhbat]
        val oid = b?.obyektId?.takeIf { it in obyektlar }
        val (oLid, oSid) = if (oid != null) groupOf(oid, src) else (null to null)
        val s = (b?.shartnomaId ?: oSid)?.let { shartnoma[it] }
        val lid = b?.loyihaId ?: oLid ?: s?.loyihaId
        val l = lid?.let { loyiha[it] }
        val yol = listOfNotNull(
            l?.let { it.nom.ifBlank { loyihasiz } },
            s?.let { x ->
                val raqam = x.raqam?.trim()?.takeIf { it.isNotEmpty() }?.let { if (it.startsWith("№")) it else "№$it" } ?: "#${x.id}"
                "$shartnomaSoz $raqam" + (x.nom?.trim()?.takeIf { it.isNotEmpty() }?.let { " $it" } ?: "")
            },
            oid?.let { obyektNomi[it] ?: "#$it" },
        )
        if (b == null || yol.isEmpty()) { bogsiz.add(e); continue }
        guruhlar.getOrPut("l:${l?.id ?: "-"}|s:${s?.id ?: "-"}|o:${oid ?: "-"}") { yol to ArrayList() }.second.add(e)
    }
    val tartib = guruhlar.map { (k, v) -> SuhbatTugun(k, false, v.first, v.second) }.sortedBy { it.yol.joinToString(" › ").lowercase() }
    return if (bogsiz.isEmpty()) tartib else tartib + SuhbatTugun("bogsiz", true, emptyList(), bogsiz)
}

