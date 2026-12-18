package uz.anncorp.qurai.ui.hujjat

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * Native hujjat (xlsx) chiqarish: saytdagi `hujjatTokenBilan` / `tokenBilan` (frontend/src/lib/token-hujjat.ts, api/t2-token.ts) bilan BIR XIL tartib:
 *   narxni ko'rsatish (tasdiqdan oldin) -> tasdiq -> token yechish (`token_sarfla_v1`, idempotent `operation_id`) -> fayl -> `token_yakunla_v1` (fon).
 * Yechish bo'lmasa fayl UMUMAN berilmaydi. Fayl berilmasa (foydalanuvchi bekor qildi / yozib bo'lmadi) — `token_qaytar_v1`.
 * Narx va balans — SERVER natijasi; «oldindan narx» (`narxHisob`) saytdagi bilan bir xil formula, faqat ko'rsatish uchun (haqiqiy yechimni server qiladi).
 * Yangi endpoint YO'Q: `/api/sb` (`token_holat_v1`) va `/api/sb-yoz` (`token_*_v1`) — qurilma BFF ruxsat ro'yxatida allaqachon bor.
 */

/** Token narxi qoidasi (`token_holat_v1.narxlar` ichidan `amal == "hujjat"`). */
data class HujjatNarxQoida(
    val tur: String, val birlik: Double, val asosSom: Double, val birlikSom: Double, val minSom: Double, val maxSom: Double?, val foydaFoiz: Double?, val faol: Boolean,
)

data class HujjatTokenHolat(val balans: Double?, val narx: HujjatNarxQoida?, val tokenSom: Double?, val foydaFoiz: Double?)

/** Oldindan ko'rsatiladigan narx (yakuniy emas: yechimni server qiladi). */
data class HujjatNarx(val yacheykalar: Int, val som: Double, val token: Long)

private fun yaxlit2(x: Double): Double = floor(x * 100 + 0.5) / 100

/** Saytdagi `narxHisob` (t2-token.ts) bilan bir xil. Qoida faol bo'lmasa yoki sozlama yo'q — null (narx noma'lum). */
fun hujjatNarxHisob(h: HujjatTokenHolat, yacheykalar: Int): HujjatNarx? {
    val n = h.narx ?: return null
    val tokenSom = h.tokenSom ?: return null
    if (!n.faol || n.birlik <= 0.0 || tokenSom <= 0.0) return null
    val son = max(0, yacheykalar).toDouble()
    val qism = if (n.tur == "ai") son / n.birlik else ceil(son / n.birlik)
    val tannarx = yaxlit2(n.asosSom + qism * n.birlikSom)
    val foyda = n.foydaFoiz ?: h.foydaFoiz ?: return null
    var som = yaxlit2(tannarx * (1 + foyda / 100))
    if (tannarx > 0) som = max(som, n.minSom)
    if (n.maxSom != null) som = min(som, n.maxSom)
    val token = if (som <= 0) 0L else ceil(som / tokenSom).toLong()
    return HujjatNarx(yacheykalar, som, token)
}

fun parseHujjatTokenHolat(root: JsonObject): HujjatTokenHolat? {
    val n = root["natija"].obj() ?: return null
    val q = n["narxlar"].arr()?.mapNotNull { it.obj() }?.firstOrNull { it["amal"].str() == "hujjat" }?.let { o ->
        HujjatNarxQoida(
            o["tur"].str().orEmpty(), o["birlik"].dbl() ?: return@let null, o["asos_som"].dbl() ?: 0.0, o["birlik_som"].dbl() ?: 0.0, o["min_som"].dbl() ?: 0.0, o["max_som"].dbl(),
            o["foyda_foiz"].dbl(), o["faol"].bool() == true,
        )
    }
    val s = n["sozlama"].obj()
    return HujjatTokenHolat(n["balans"].dbl(), q, s?.get("token_som").dbl(), s?.get("foyda_foiz").dbl())
}

/** Hujjat (yasalgan fayl) — platforma `:shared` dagi yozuvchi bilan yasaydi. */
class HujjatXlsx(val bytes: ByteArray, val yacheykalar: Int, val xesh: String)

sealed interface HujjatSaqlash {
    data object Saqlandi : HujjatSaqlash
    /** Foydalanuvchi saqlash oynasini yopdi (xato emas). */
    data object Bekor : HujjatSaqlash
    data class Xato(val xabar: String) : HujjatSaqlash
}

/** Platforma qismi: Windows — fayl saqlash oynasi; Android — SAF `CreateDocument` + ochish/ulashish. */
interface HujjatPlatforma {
    /** Hujjat tavsifidan .xlsx (CPU ishi: UI ipini bloklamaslik platforma javobgarligida). */
    suspend fun xlsxYasa(tavsif: JsonObject): HujjatXlsx
    suspend fun saqla(faylNomi: String, bytes: ByteArray): HujjatSaqlash

    /**
     * Berilgan hujjatni kompaniya Diskiga saqlaydi (saytdagi `diskkaSaqla`: /api/hujjat-yukla; bir kalit = bir fayl, bir xil mazmun = yangi versiya emas).
     * true = saqlandi. Xato hujjat berishni to'xtatmaydi (chaqiruvchi ogohlantiradi). Platforma qo'llamasa false.
     */
    suspend fun diskkaSaqla(disk: HujjatDisk, bytes: ByteArray): Boolean = false
}

/**
 * Tasdiqdan oldin ko'rsatiladigan hamma narsa. [narx] null = oldindan narx noma'lum (yechimni baribir server qiladi).
 * [disk] berilsa — hujjat berilgach Diskka ham saqlanadi (saytdagi `hujjatTokenBilan({ disk })`); [platforma] shu uchun.
 */
class HujjatTayyor(
    val hujjat: String, val sabab: String, val faylNomi: String, val xlsx: HujjatXlsx, val balans: Double?, val narx: HujjatNarx?,
    val disk: HujjatDisk? = null, val platforma: HujjatPlatforma? = null,
)

sealed interface HujjatNatija {
    /** Fayl berildi. [sarflandi] — serverning haqiqiy yechimi; [bepulTakror] — shu mazmun avval to'langan. [disk]: null = Diskka saqlash so'ralmagan, true/false = natija. */
    data class Berildi(val sarflandi: Long, val balans: Double?, val bepulTakror: Boolean, val netSom: Double?, val qqsFoiz: Double?, val jamiSom: Double?, val yacheykalar: Int, val disk: Boolean? = null) : HujjatNatija
    /** Foydalanuvchi saqlashni bekor qildi: token qaytarildi ([qaytarildi] false bo'lsa qaytarish keyinga qoldi). */
    data class Bekor(val qaytarildi: Boolean) : HujjatNatija
    /** Yechish bo'lmadi yoki fayl yozilmadi. [fayl] true bo'lsa yechim bo'lgan va qaytarishga urinildi. */
    data class Xato(val fail: KFail, val code: String?, val xabar: String?, val kerak: Double?, val balans: Double?, val yechilgan: Boolean = false, val qaytarildi: Boolean = false, val saqlashXabari: String? = null) : HujjatNatija
}

class HujjatToken(private val tr: KTransport, val kompaniyaId: Long, private val newOp: () -> String) {
    suspend fun holat(): KOut<HujjatTokenHolat> =
        tr.call("/api/sb", "POST", buildJsonObject { put("soro", "token_holat_v1"); put("kompaniya_id", kompaniyaId) }).out { parseHujjatTokenHolat(it) }

    /** Fayl yasaladi, narx o'qiladi — hali hech narsa yechilmaydi. Holat o'qilmasa ham tayyor (narx null): saytdagi kabi yechishni server hal qiladi. */
    suspend fun tayyorla(pl: HujjatPlatforma, tavsif: JsonObject, hujjat: String, sabab: String, faylNomi: String, disk: HujjatDisk? = null): HujjatTayyor {
        val x = pl.xlsxYasa(tavsif)
        val h = (holat() as? KOut.Ok)?.v
        return HujjatTayyor(hujjat, sabab.take(200), faylNomi, x, h?.balans, h?.let { hujjatNarxHisob(it, x.yacheykalar) }, disk, pl)
    }

    private fun meta(t: HujjatTayyor) = buildJsonObject {
        put("hujjat", t.hujjat); put("sabab", t.sabab); put("yacheyka", t.xlsx.yacheykalar); put("sanoq", "formula"); put("xesh", t.xlsx.xesh)
    }

    private suspend fun yoz(body: JsonObject): KRes = tr.call("/api/sb-yoz", "POST", body)

    private fun KRes.sarfOk(): Boolean { val o = body.obj(); return status in 200..299 && o != null && o["ok"].bool() != false && o["code"].str() == null }

    private suspend fun qaytar(opId: String, sabab: String): Boolean {
        // Saytdagi `tokenQaytarIshonchli`: 3 urinish; server `sarf_operation_id` bo'yicha idempotent (qayta yuborish ikki marta qaytarmaydi).
        repeat(3) {
            val r = yoz(buildJsonObject {
                put("amal", "token_qaytar_v1"); put("kompaniya_id", kompaniyaId); put("sarf_operation_id", opId); put("operation_id", newOp()); put("sabab", sabab.take(200))
            })
            if (r.sarfOk()) return true
        }
        return false
    }

    /**
     * Tasdiqdan KEYIN: yechish -> [yetkaz] (fayl berish) -> yakunlash. Yechish bo'lmasa [yetkaz] CHAQIRILMAYDI (fayl yo'q).
     * [yetkaz] Bekor/Xato qaytarsa token qaytariladi.
     */
    suspend fun bajar(t: HujjatTayyor, yetkaz: suspend (HujjatXlsx) -> HujjatSaqlash): HujjatNatija {
        val opId = newOp()
        val r = yoz(buildJsonObject {
            put("amal", "token_sarfla_v1"); put("kompaniya_id", kompaniyaId); put("tur_amal", "hujjat"); put("birlik_soni", t.xlsx.yacheykalar)
            put("operation_id", opId); put("meta", meta(t))
        })
        val o = r.body.obj()
        if (!r.sarfOk()) {
            val c = r.code ?: o?.get("code").str()
            val fail = when {
                r.status == 0 -> KFail.OFFLINE
                c == "STEP_UP_KERAK" -> KFail.STEP_UP
                r.status == 403 || c == "AUTHORIZATION_DENIED" -> KFail.FORBIDDEN
                else -> KFail.OTHER
            }
            return HujjatNatija.Xato(fail, c, o?.get("xabar").str() ?: o?.get("error").str(), o?.get("kerak").dbl(), o?.get("balans").dbl())
        }
        val sarflandi = o?.get("sarflandi").dbl()?.toLong() ?: 0L
        val bepul = o?.get("bepul_takror").bool() == true
        val hisob = o?.get("hisob").obj()
        val qqs = o?.get("qqs_foiz").dbl()
        val net = hisob?.get("yakuniy_som").dbl()
        val natija = try { yetkaz(t.xlsx) } catch (e: Exception) { HujjatSaqlash.Xato(e.message ?: "Fayl yozilmadi") }
        if (natija is HujjatSaqlash.Saqlandi) {
            if (sarflandi > 0) runCatching { yoz(buildJsonObject { put("amal", "token_yakunla_v1"); put("kompaniya_id", kompaniyaId); put("sarf_operation_id", opId) }) }
            // Disk (saytdagi `void diskkaSaqla`): token yechildi va hujjat berildi — endi Diskka. Xato hujjatni buzmaydi, lekin jim ham emas (natijada `disk=false`).
            val diskNatija = t.disk?.let { d -> t.platforma?.let { p -> runCatching { p.diskkaSaqla(d, t.xlsx.bytes) }.getOrDefault(false) } ?: false }
            return HujjatNatija.Berildi(sarflandi, o?.get("balans").dbl(), bepul, net, qqs, if (net != null && qqs != null) yaxlit2(net * (1 + qqs / 100)) else null, t.xlsx.yacheykalar, diskNatija)
        }
        val sabab = (natija as? HujjatSaqlash.Xato)?.xabar ?: "Fayl saqlanmadi"
        val qaytarildi = if (sarflandi > 0) qaytar(opId, sabab) else true
        return if (natija is HujjatSaqlash.Bekor) HujjatNatija.Bekor(qaytarildi)
        else HujjatNatija.Xato(KFail.OTHER, null, null, null, null, yechilgan = sarflandi > 0, qaytarildi = qaytarildi, saqlashXabari = sabab)
    }
}
