package uz.anncorp.smeta.core.obuna

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/*
 * Obuna + 5 soatlik / haftalik limit (egasi 18.12.2026; kontrakt D:\Dev\obuna-limit-dizayn.md). Server RPC'lari: `t2_obuna_holat_v1`, `t2_obuna_rejalar_v1` (o'qish, `/api/sb`
 * `obuna_holat_v1` / `obuna_rejalar_v1`), `t2_obuna_sorov_v1`, `t2_obuna_ortiqcha_v1` (yozish, `/api/sb-yoz`). Ilova HECH NARSA hisoblamaydi: foiz va tiklanish vaqti serverdan;
 * limitning token soni, tannarx, foyda javobda ham yo'q. RPC hali qo'llanmagan bo'lsa (xato / ok:false) o'qish null qaytaradi va UI halqani jim yashiradi.
 */

/** Oyna (5 soatlik yoki haftalik): [foiz] 0..100 (serverniki, ilova qayta hisoblamaydi), [tiklanadi] ISO vaqt yoki null. */
data class ObunaOyna(val foiz: Int, val tiklanadi: String?)

/** Joriy obuna (null = obunasiz: halqa yo'q, faqat balans). [ortiqchaKim] = «kompaniya» | «shaxsiy» (ortiqcha qaysi balansdan yechiladi). */
data class ObunaJoriy(
    val rejaKod: String, val nom: String, val daraja: String, val davr: String, val tugaydi: String?, val ortiqchaRuxsat: Boolean, val ortiqchaKim: String,
)

data class ObunaHolat(val obuna: ObunaJoriy?, val oyna5: ObunaOyna?, val hafta: ObunaOyna?, val balans: Long?) {
    /** Halqa faqat faol obuna va 5 soatlik oyna foizi bo'lsa chiziladi. */
    val halqaFoiz: Int? get() = if (obuna != null) oyna5?.foiz else null
}

/** Reja kartasi. Narx QQS siz keladi; placeholder rejada ([narxBelgilandi] = false) narx yo'q — «narx tez orada», sotilmaydi. */
data class ObunaReja(
    val kod: String, val nom: String, val daraja: String, val tavsif: String, val oylikSom: Long?, val yillikSom: Long?, val narxBelgilandi: Boolean, val imkoniyatlar: List<String>,
) {
    fun narx(yillik: Boolean): Long? = if (!narxBelgilandi) null else if (yillik) yillikSom else oylikSom

    /** 0 so'mlik reja (bepul): so'rov kerak emas. Mijoz FAQAT so'mni ko'radi (egasi 18.12; USD x kurs serverda). */
    fun bepul(yillik: Boolean): Boolean = narx(yillik) == 0L
    fun sotiladi(yillik: Boolean): Boolean = (narx(yillik) ?: 0L) > 0L
}

/** Kompaniya yukiga ortiq birlik (a'zo, obyekt, disk MB, sarf): [birlikSoni] qadam soni, [som] shu qatorning narxi (so'm, QQS siz). */
data class ObunaYukQoshimcha(val ulchov: String, val nom: String, val birlikSoni: Long, val qadamSom: Long, val som: Long)

/** Kompaniya yuki -> oylik narx (`obuna_yuk_hisob_v1`, faqat boss/admin; hisob SERVERDA). [yuk]/[kvota] kalitlari: azo, obyekt, disk_mb, oylik_sarf. */
data class ObunaYuk(
    val rejaKod: String, val nom: String, val obunaFaol: Boolean, val bazaSom: Long, val yuk: Map<String, Double>, val kvota: Map<String, Double>,
    val qoshimcha: List<ObunaYukQoshimcha>, val jamiSom: Long, val qqsFoiz: Double = ObunaNarx.QQS_FOIZ,
)

/** [qqsFoiz]: javobda `qqs_foiz` bo'lsa o'sha, bo'lmasa [ObunaNarx.QQS_FOIZ] (loyihadagi 12% qoidasi). */
data class ObunaRejalar(val rejalar: List<ObunaReja>, val qqsFoiz: Double = ObunaNarx.QQS_FOIZ)

object ObunaNarx {
    /** Narx QQS siz saqlanadi, ko'rsatishda QQS 12% ustiga (egasi qarori); server `qqs_foiz` bersa o'shani ishlatamiz. */
    const val QQS_FOIZ = 12.0

    /** Ko'rsatish uchun yagona so'mgacha yaxlitlangan «QQS bilan» narx. null = noma'lum (UI «narx tez orada»). */
    fun qqsBilan(qqssiz: Long?, foiz: Double = QQS_FOIZ): Long? = qqssiz?.let { Math.round(it * (1.0 + foiz / 100.0)) }
}

object ObunaJson {
    private fun foiz(v: JsonElement?): Int? = v.num()?.takeIf { it.isFinite() }?.let { Math.round(it).toInt().coerceIn(0, 100) }

    private fun oyna(v: JsonElement?): ObunaOyna? {
        val o = v.obj() ?: return null
        return ObunaOyna(foiz(o["foiz"]) ?: return null, o["tiklanadi"].str()?.takeIf { it.isNotBlank() })
    }

    /** `{ natija: {...} }` (shlyuz konverti) ham, to'g'ridan-to'g'ri `{...}` ham; `ok` aniq true bo'lmasa null (RPC yo'q / xato). */
    private fun ichki(body: JsonElement?): JsonObject? {
        val r = body.obj() ?: return null
        val o = r["natija"].obj() ?: r
        return o.takeIf { it["ok"].str() == "true" }
    }

    fun holat(body: JsonElement?): ObunaHolat? {
        val o = ichki(body) ?: return null
        val ob = o["obuna"].obj()?.let { b ->
            ObunaJoriy(
                rejaKod = b["reja_kod"].str() ?: return@let null, nom = b["nom"].str().orEmpty(), daraja = b["daraja"].str() ?: "shaxsiy", davr = b["davr"].str() ?: "oylik",
                tugaydi = b["tugaydi"].str(), ortiqchaRuxsat = b["ortiqcha_ruxsat"].str() == "true", ortiqchaKim = b["ortiqcha_kim"].str() ?: "shaxsiy",
            )
        }
        return ObunaHolat(ob, oyna(o["oyna_5soat"]), oyna(o["hafta"]), o["balans"].num()?.takeIf { it.isFinite() }?.toLong())
    }

    fun rejalar(body: JsonElement?): ObunaRejalar? {
        val o = ichki(body) ?: return null
        val list = o["rejalar"].arr() ?: return null
        val rejalar = list.mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            val kod = r["kod"].str() ?: return@mapNotNull null
            val belgilandi = r["narx_belgilandi"].str() == "true"
            ObunaReja(
                kod, r["nom"].str() ?: kod, r["daraja"].str() ?: "shaxsiy", r["tavsif"].str().orEmpty(),
                r["oylik_som"].num()?.takeIf { it.isFinite() }?.toLong(), r["yillik_som"].num()?.takeIf { it.isFinite() }?.toLong(), belgilandi,
                r["imkoniyatlar"].arr().orEmpty().mapNotNull { it.str() },
            )
        }
        return ObunaRejalar(rejalar, o["qqs_foiz"].num()?.takeIf { it.isFinite() && it >= 0 } ?: ObunaNarx.QQS_FOIZ)
    }

    private fun sonlar(v: JsonElement?): Map<String, Double> =
        v.obj()?.entries?.mapNotNull { (k, e) -> e.num()?.takeIf { it.isFinite() }?.let { k to it } }?.toMap().orEmpty()

    /** `obuna_yuk_hisob_v1`: boss/admin emas yoki RPC yo'q -> `ok` true emas -> null (UI kalkulyatorni ko'rsatmaydi). */
    fun yuk(body: JsonElement?): ObunaYuk? {
        val o = ichki(body) ?: return null
        val jami = o["jami_som"].num()?.takeIf { it.isFinite() } ?: return null
        val qosh = o["qoshimcha"].arr().orEmpty().mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            ObunaYukQoshimcha(
                r["ulchov"].str() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["birlik_soni"].num()?.toLong() ?: 0L,
                r["qadam_som"].num()?.let { Math.round(it) } ?: 0L, r["som"].num()?.let { Math.round(it) } ?: 0L,
            )
        }
        return ObunaYuk(
            o["reja_kod"].str().orEmpty(), o["nom"].str().orEmpty(), o["obuna_faol"].str() == "true", o["baza_som"].num()?.let { Math.round(it) } ?: 0L,
            sonlar(o["yuk"]), sonlar(o["kvota"]), qosh, Math.round(jami),
            o["qqs_foiz"].num()?.takeIf { it.isFinite() && it >= 0 } ?: ObunaNarx.QQS_FOIZ,
        )
    }

    /** `/api/sb` o'qish tanasi (saytdagi `token_holat_v1` bilan bir xil shakl: `soro` + `kompaniya_id`). */
    fun oqishTanasi(soro: String, kompaniyaId: Long): JsonObject = buildJsonObject { put("soro", soro); put("kompaniya_id", kompaniyaId) }

    /** `/api/sb-yoz` `obuna_sorov_v1`: reja, davr, o'rinlar (shaxsiyda 1), idempotent `operation_id`. */
    fun sorovTanasi(kompaniyaId: Long, rejaKod: String, davr: String, orinlar: Int, operationId: String): JsonObject = buildJsonObject {
        put("amal", "obuna_sorov_v1"); put("kompaniya_id", kompaniyaId); put("reja_kod", rejaKod); put("davr", davr)
        put("orinlar", orinlar.coerceAtLeast(1)); put("operation_id", operationId)
    }

    /** `/api/sb-yoz` `obuna_ortiqcha_v1`: ortiqcha uchun balansdan yechishni yoqish/o'chirish. */
    fun ortiqchaTanasi(kompaniyaId: Long, ruxsat: Boolean, operationId: String): JsonObject = buildJsonObject {
        put("amal", "obuna_ortiqcha_v1"); put("kompaniya_id", kompaniyaId); put("ruxsat", ruxsat); put("operation_id", operationId)
    }
}

sealed interface ObunaYozNatija {
    data object Tayyor : ObunaYozNatija
    data class Xato(val kod: String?, val xabar: String?, val offline: Boolean = false) : ObunaYozNatija
}

class ObunaKlient(private val api: BffApi) {
    /** null = server hali qo'llamagan / xato: UI halqani jim yashiradi. */
    suspend fun holat(kompaniyaId: Long): ObunaHolat? {
        val r = api.bff("/api/sb", "POST", ObunaJson.oqishTanasi("obuna_holat_v1", kompaniyaId))
        return if (r.ok) ObunaJson.holat(r.body) else null
    }

    suspend fun rejalar(kompaniyaId: Long): ObunaRejalar? {
        val r = api.bff("/api/sb", "POST", ObunaJson.oqishTanasi("obuna_rejalar_v1", kompaniyaId))
        return if (r.ok) ObunaJson.rejalar(r.body) else null
    }

    /** Kompaniya yuki (faqat boss/admin): null = ruxsat yo'q / server hali qo'llamagan. */
    suspend fun yuk(kompaniyaId: Long): ObunaYuk? {
        val r = api.bff("/api/sb", "POST", ObunaJson.oqishTanasi("obuna_yuk_hisob_v1", kompaniyaId))
        return if (r.ok) ObunaJson.yuk(r.body) else null
    }

    suspend fun sorov(kompaniyaId: Long, rejaKod: String, davr: String, orinlar: Int, operationId: String): ObunaYozNatija =
        yoz(api.bff("/api/sb-yoz", "POST", ObunaJson.sorovTanasi(kompaniyaId, rejaKod, davr, orinlar, operationId)))

    suspend fun ortiqcha(kompaniyaId: Long, ruxsat: Boolean, operationId: String): ObunaYozNatija =
        yoz(api.bff("/api/sb-yoz", "POST", ObunaJson.ortiqchaTanasi(kompaniyaId, ruxsat, operationId)))

    private fun yoz(r: uz.anncorp.smeta.core.data.ApiResult): ObunaYozNatija {
        if (r.networkError) return ObunaYozNatija.Xato(null, null, offline = true)
        val o = r.body.obj()
        if (r.ok && o?.get("ok").str() != "false") return ObunaYozNatija.Tayyor
        return ObunaYozNatija.Xato(r.code ?: o?.get("code").str(), o?.get("error").str() ?: o?.get("xabar").str())
    }
}

/** Tiklanish / tugash vaqtini qisqa ko'rsatish: bugun bo'lsa «14:30», aks holda «24-dek». Vaqt zonasi — qurilmaniki; tahlil bo'lmasa null. */
object ObunaVaqt {
    private val oylarUz = listOf("yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek")
    private val oylarRu = listOf("янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек")
    private val oylarEn = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

    private fun parse(iso: String?): Instant? {
        val s = iso?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        return runCatching { Instant.parse(s) }.getOrNull()
            ?: runCatching { java.time.OffsetDateTime.parse(s).toInstant() }.getOrNull()
            ?: runCatching { LocalDate.parse(s.take(10)).atStartOfDay(ZoneId.systemDefault()).toInstant() }.getOrNull()
    }

    fun sana(d: LocalDate, lang: String?): String {
        val oy = when (lang) { "ru" -> oylarRu; "en" -> oylarEn; else -> oylarUz }[d.monthValue - 1]
        return if (lang == "en") "$oy ${d.dayOfMonth}" else "${d.dayOfMonth}-$oy"
    }

    /** [vaqtli] = soat ko'rsatilsin (tiklanish); false = faqat sana (obuna tugashi). */
    fun qisqa(iso: String?, now: Instant = Instant.now(), zona: ZoneId = ZoneId.systemDefault(), lang: String? = null, vaqtli: Boolean = true): String? {
        val t = parse(iso) ?: return null
        val z = t.atZone(zona)
        if (vaqtli && z.toLocalDate() == now.atZone(zona).toLocalDate()) return "%02d:%02d".format(z.hour, z.minute)
        return sana(z.toLocalDate(), lang)
    }
}
