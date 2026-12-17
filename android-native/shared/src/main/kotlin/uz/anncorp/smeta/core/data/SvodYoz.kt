package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * Shartnoma svodining YOZISH tomi: shartnoma qo'shish/tahrirlash (tomon va obyekt bog'lash shu forma ichida), DS (qo'shimcha kelishuv) qo'shish.
 * Saytdagi bilan bir xil yo'llar va tanalar (frontend api/t2-shartnoma-liniya.ts `shartnomaSaqlaV2`, api/t2-nakopitelniy.ts `sverkaYozuvYoz`), ikkalasi ham
 * MAVJUD /api/sb-yoz amallari: `shartnoma_saqla_v2`, `sverka_yozuv_v1`. Pul qoidasi: summalarni FAQAT foydalanuvchi kiritadi, qurilma hech narsa hisoblamaydi
 * (QQS 12% ham, jami = summa + QQS ham yo'q: uch maydon qo'lda, yozilgancha yuboriladi; bo'sh = null). Saqlashni server qiladi. Yozish faqat onlayn.
 */

data class TomonShakl(val rol: String, val nom: String, val inn: String, val extra: JsonObject? = null)

data class ShartnomaShakl(
    val id: Long?, val versiya: Long?, val loyihaId: Long?, val raqam: String, val nom: String, val turi: String, val asosiy: Boolean,
    val summaBezNds: String, val nds: String, val jamiNdsBilan: String, val izoh: String, val tomonlar: List<TomonShakl>, val obyektlar: List<Long>,
)

private fun sonMatn(x: Double?): String = if (x == null) "" else if (x == Math.floor(x) && kotlin.math.abs(x) < 1e15) x.toLong().toString() else x.toString()

/** Site `shaklQur`: new contract = main, buyurtmachi + pudratchi rows; existing = the server row as is (extra party fields kept for the save). */
fun shartnomaShaklQur(s: LiniyaShartnoma?, loyihaId: Long? = null): ShartnomaShakl =
    if (s == null) ShartnomaShakl(null, null, loyihaId, "", "", "", true, "", "", "", "", listOf(TomonShakl("Buyurtmachi", "", ""), TomonShakl("Pudratchi", "", "")), emptyList())
    else ShartnomaShakl(
        s.id, s.versiya, s.loyihaId, s.raqam, s.nom.orEmpty(), s.turi.orEmpty(), s.asosiy, sonMatn(s.summaBezNds), sonMatn(s.nds), sonMatn(s.jamiNdsBilan), s.izoh.orEmpty(),
        s.tomonlar.map { TomonShakl(it.rol, it.nom, it.inn.orEmpty(), it.extra) }, s.obyektlar,
    )

/** Typed amount (site `sonOqi`): blank -> null, spaces and a comma accepted ("1 500,5"), anything else -> [SonXato]. */
sealed interface SonOqildi { data object Bosh : SonOqildi; data class Son(val v: Double) : SonOqildi; data object SonXato : SonOqildi }

fun sonOqi(s: String): SonOqildi {
    val t = s.replace(Regex("[\\s ]"), "").replace(',', '.')
    if (t.isEmpty()) return SonOqildi.Bosh
    val d = t.toDoubleOrNull()?.takeIf { it.isFinite() } ?: return SonOqildi.SonXato
    return SonOqildi.Son(d)
}

/** Field key -> site's message (translate with the app translator). Empty = may be saved. */
fun shartnomaShaklXatolari(s: ShartnomaShakl): List<Pair<String, String>> = buildList {
    if (s.loyihaId == null) add("loyiha" to "Loyihani tanlang")
    if (s.raqam.isBlank()) add("raqam" to "Raqam kiritilmagan")
    listOf("summa_bez_nds" to s.summaBezNds, "nds" to s.nds, "jami_nds_bilan" to s.jamiNdsBilan).forEach { (k, v) -> if (sonOqi(v) == SonOqildi.SonXato) add(k to "Son emas") }
    s.tomonlar.forEachIndexed { i, t -> if (t.nom.isNotBlank() && t.rol.isBlank()) add("t$i" to "Rolni kiriting") }
}

private fun putSon(b: kotlinx.serialization.json.JsonObjectBuilder, k: String, s: String) {
    when (val r = sonOqi(s)) { is SonOqildi.Son -> b.put(k, r.v); else -> b.put(k, JsonNull) }
}

/** `/api/sb-yoz` body of `shartnoma_saqla_v2` (site `shartnomaSaqlaV2` + `shaklYuk`): blank-name parties dropped, objects de-duplicated and sorted. */
fun shartnomaSaqlaPayload(companyId: Long, s: ShartnomaShakl, operationId: String): JsonObject = buildJsonObject {
    put("amal", "shartnoma_saqla_v2"); put("kompaniya_id", companyId)
    if (s.id == null) put("id", JsonNull) else put("id", s.id)
    if (s.versiya == null) put("kutilgan_versiya", JsonNull) else put("kutilgan_versiya", s.versiya)
    put("malumot", buildJsonObject {
        put("loyiha_id", s.loyihaId ?: 0L); put("raqam", s.raqam.trim())
        s.nom.trim().ifEmpty { null }.let { if (it == null) put("nom", JsonNull) else put("nom", it) }
        s.turi.trim().ifEmpty { null }.let { if (it == null) put("turi", JsonNull) else put("turi", it) }
        put("asosiy", s.asosiy)
        putSon(this, "summa_bez_nds", s.summaBezNds); putSon(this, "nds", s.nds); putSon(this, "jami_nds_bilan", s.jamiNdsBilan)
        s.izoh.trim().ifEmpty { null }.let { if (it == null) put("izoh", JsonNull) else put("izoh", it) }
    })
    put("tomonlar", JsonArray(s.tomonlar.filter { it.nom.isNotBlank() }.map { t ->
        buildJsonObject {
            t.extra?.forEach { (k, v) -> if (k != "rol" && k != "nom" && k != "inn") put(k, v) }
            put("rol", t.rol.trim()); put("nom", t.nom.trim()); t.inn.trim().ifEmpty { null }.let { if (it == null) put("inn", JsonNull) else put("inn", it) }
        }
    }))
    put("obyektlar", JsonArray(s.obyektlar.toSet().sorted().map { JsonPrimitive(it) }))
    put("operation_id", operationId)
}

data class DsShakl(val sana: String, val raqam: String, val jamiNdsBilan: String, val izoh: String)

/** Site `qosh()`: the date and a non-zero number are required. */
fun dsShaklXato(d: DsShakl): String? {
    val r = sonOqi(d.jamiNdsBilan)
    return if (d.sana.isBlank() || r !is SonOqildi.Son || r.v == 0.0) "Sana va summani kiriting" else null
}

/** `/api/sb-yoz` body of `sverka_yozuv_v1`, tur `ds` (site `NakopitelniyVedomost.qosh`). */
fun dsSaqlaPayload(companyId: Long, shartnomaId: Long, d: DsShakl, operationId: String): JsonObject = buildJsonObject {
    put("amal", "sverka_yozuv_v1"); put("kompaniya_id", companyId); put("shartnoma_id", shartnomaId); put("tur", "ds")
    put("yozuv_id", JsonNull); put("kutilgan_versiya", JsonNull)
    put("malumot", buildJsonObject {
        put("sana", d.sana); put("raqam", d.raqam); putSon(this, "jami_nds_bilan", d.jamiNdsBilan)
        d.izoh.ifEmpty { null }.let { if (it == null) put("izoh", JsonNull) else put("izoh", it) }
    })
    put("operation_id", operationId)
}

/** Attaching a main-contract-less object to a main contract (site "biriktir"): the object list of that contract plus the object; if the contract has no project, the object's. */
fun obyektBiriktir(s: ShartnomaShakl, o: LiniyaObyekt): ShartnomaShakl = s.copy(obyektlar = (s.obyektlar + o.id).toSet().toList(), loyihaId = s.loyihaId ?: o.loyihaId)

/** Objects the user may tick for a contract (site `tanlashMumkin`): same project (or none), and for a main contract not already tied to another main contract. */
fun obyektTanlashMumkin(o: LiniyaObyekt, s: ShartnomaShakl): Boolean {
    if (o.id in s.obyektlar) return true
    if (s.loyihaId != null && o.loyihaId != null && o.loyihaId != s.loyihaId) return false
    if (s.asosiy && o.asosiyShartnomaId != null && o.asosiyShartnomaId != s.id) return false
    return true
}

sealed interface SvodYozNatija {
    data class Saqlandi(val id: Long?, val versiya: Long?) : SvodYozNatija
    data class Xato(val kod: String?, val xabar: String?, val offline: Boolean = false) : SvodYozNatija
}

fun svodYozNatija(r: ApiResult): SvodYozNatija {
    if (r.networkError) return SvodYozNatija.Xato(null, null, offline = true)
    val o = r.body.obj()
    val ok = r.ok && o?.get("ok").let { (it as? JsonPrimitive)?.content != "false" }
    if (ok) return SvodYozNatija.Saqlandi(o?.get("id").num()?.toLong(), o?.get("versiya").num()?.toLong())
    return SvodYozNatija.Xato(r.code ?: o?.get("code").str(), listOfNotNull(o?.get("error").str(), o?.get("xabar").str()).joinToString(" ").ifBlank { null })
}

/** The site's `liniyaXato` / `sverkaXato` sentences (same wording, so the site translations apply). [t] = translator. */
fun svodXatoMatni(n: SvodYozNatija.Xato, t: (String) -> String): String {
    if (n.offline) return t("Internet yo‘q. O‘zgartirish faqat onlayn rejimda ishlaydi.")
    val m = "${n.kod.orEmpty()} ${n.xabar.orEmpty()}"
    Regex("OBYEKT_BOSHQA_ASOSIY:\\s*([^\\n]+)").find(m)?.let { return t("Obyekt boshqa asosiy shartnomada: {x}. Obyektda faqat bitta asosiy (buyurtmachi ↔ pudratchi) shartnoma bo‘ladi.").replace("{x}", it.groupValues[1].trim()) }
    Regex("OBYEKT_BOSHQA_LOYIHA:\\s*([^\\n]+)").find(m)?.let { return t("Obyekt shartnoma loyihasida emas: {x}.").replace("{x}", it.groupValues[1].trim()) }
    return when {
        "RAQAM_BAND" in m -> t("Bu raqamli shartnoma allaqachon bor.")
        "RAQAM_REQUIRED" in m -> t("Shartnoma raqami kiritilmagan.")
        "LOYIHA_REQUIRED" in m || "LOYIHA_NOT_FOUND" in m -> t("Loyihani tanlang")
        "STALE_VERSION" in m -> t("Yozuv shu orada o‘zgargan - yangilab qayta urinib ko‘ring.")
        "STEP_UP_KERAK" in m -> t("Tasdiqlash (PIN yoki barmoq izi) bajarilmadi. Amal yuborilmadi.")
        "WRITE_ROLE_REQUIRED" in m || "PERMISSION_DENIED" in m || "42501" in m || n.kod == "FORBIDDEN" -> t("Bu amal uchun ruxsatingiz yo‘q.")
        else -> n.xabar ?: t("Amalni bajarib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.")
    }
}

class SvodYozRepository(private val api: BffApi) {
    suspend fun shartnomaSaqla(companyId: Long, s: ShartnomaShakl, operationId: String): SvodYozNatija =
        svodYozNatija(api.bff("/api/sb-yoz", "POST", shartnomaSaqlaPayload(companyId, s, operationId)))
    suspend fun dsQosh(companyId: Long, shartnomaId: Long, d: DsShakl, operationId: String): SvodYozNatija =
        svodYozNatija(api.bff("/api/sb-yoz", "POST", dsSaqlaPayload(companyId, shartnomaId, d, operationId)))
}
