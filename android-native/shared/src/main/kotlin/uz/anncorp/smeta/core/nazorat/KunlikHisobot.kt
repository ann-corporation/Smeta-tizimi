package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import java.time.LocalDate

/* The prorab's daily report («maydon_ol_v1», like site /admin/maydon): view only in the apps - it is created on the site. No money. */

private val PROSTOY = mapOf("ob_havo" to "Ob-havo", "material_yoq" to "Material yo‘q", "front_yoq" to "Ish fronti yo‘q", "texnika" to "Texnika", "buyurtmachi" to "Buyurtmachi", "boshqa" to "Boshqa")
private val KELMASLIK = mapOf("kasal" to "Kasal", "tatil" to "Ta’til", "otgul" to "Otgul", "sababsiz" to "Sababsiz", "boshqa_obyekt" to "Boshqa obyektda", "ob_havo" to "Ob-havo", "boshqa" to "Boshqa")

/** [h] = the newest report (`natija.hisobot`), [royxat] = `natija.qatorlar` of the last 30 days. */
fun kunlikKorinish(t: NMatn, royxat: List<JsonObject>, h: JsonElement?): NKorinish {
    val saytda = NAmal(t("Saytda yaratish"), "/admin/maydon")
    if (royxat.isEmpty()) return NKorinish(t("Oxirgi 30 kunda kunlik hisobot yo‘q."), birinchi = saytda)
    val o = h.obj() ?: throw ShaklXato()
    val x = o.ob("tarkib")
    fun miqdor(v: Double?) = if (v == null) "—" else formatMoney(v, 3).replace(Regex("[,.]?0+$"), "")
    val odamlar = x.massiv("odamlar")
    val keldi = odamlar.count { (it.son("soat") ?: 0.0) > 0 }
    fun bolim(nom: String, q: List<NQator>) = NBolim(t(nom), qatorlar = q, izohlar = emptyList(), qiymatSub = if (q.isEmpty()) t("Yozuv yo‘q") else null)
    val prostoy = x.massiv("prostoy")
    return NKorinish(
        t("Oxirgi hisobot № {raqam}, {sana}.", "raqam" to (o.matn("raqam") ?: throw ShaklXato()), "sana" to (t.sana(o.matn("sana")) ?: "—")),
        t("{n} kishi keldi, {m} kishi kelmadi.", "n" to keldi, "m" to odamlar.size - keldi),
        listOfNotNull(x.matn("izoh")), birinchi = saytda,
        bolimlar = listOf(
            bolim("Bajarilgan ish", x.massiv("fakt").map { NQator(it.matn("nom") ?: "—", it.matn("kod"), "${miqdor(it.son("hajm"))} ${it.matn("birlik").orEmpty()}".trim()) }),
            bolim("To‘xtab qolish", prostoy.map {
                val s = it.matn("sabab")
                NQator(PROSTOY[s]?.let { n -> t(n) } ?: s ?: "—", listOfNotNull(it.matn("ish"), it.matn("brigada"), it.matn("izoh")).joinToString(" · ").ifEmpty { null }, t("{n} soat", "n" to miqdor(it.son("soat"))), ton = NTon.OGOH)
            }),
            bolim("Material so‘rovi", x.massiv("material_sorov").map {
                NQator(it.matn("nomi") ?: "—", it.matn("kerak_sana")?.let { d -> t("kerak sana") + " " + t.sana(d) }, "${miqdor(it.son("miqdor"))} ${it.matn("birlik").orEmpty()}".trim())
            }),
            bolim("Texnika", x.massiv("texnika").map { NQator(it.matn("nom") ?: "—", it.matn("raqam"), it.son("soat")?.let { s -> t("{n} soat", "n" to miqdor(s)) }) }),
            bolim("Odamlar", odamlar.map {
                val soat = it.son("soat") ?: 0.0
                val s = it.matn("sabab")
                NQator(it.matn("ism") ?: "—", it.matn("brigada"), if (soat > 0) t("{n} soat", "n" to miqdor(soat)) else KELMASLIK[s]?.let { n -> t(n) } ?: s ?: "—")
            }),
            NBolim(t("Oldingi hisobotlar"), qatorlar = royxat.drop(1).map { NQator("№ ${it.matn("raqam") ?: "—"}", t.sana(it.matn("sana")), yol = "/admin/maydon") }),
        ),
    )
}

/** POST /api/sb `maydon_ol_v1`: the list of the last 30 days, then the newest report. */
suspend fun kunlikHisobot(api: BffApi, t: NMatn, kompaniyaId: Long, obyektId: Long, bugun: String): NJavob {
    var xato: NJavob.Xato? = null
    suspend fun ol(bolim: String, filtr: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit): JsonObject? {
        val r = api.bff("/api/sb", "POST", buildJsonObject { put("soro", "maydon_ol_v1"); put("kompaniya_id", kompaniyaId); put("bolim", bolim); putJsonObject("filtr", filtr) })
        val body = r.body.obj()
        val n = body?.get("natija").obj()
        if (r.ok && (body?.get("ok") as? JsonPrimitive)?.content == "true" && (n?.get("ok") as? JsonPrimitive)?.content == "true") return n
        val kod = r.code ?: body?.get("code").str() ?: n?.get("code").str()
        xato = when {
            r.status == 0 -> NJavob.Xato(t("Internet yo‘q — qayta urinib ko‘ring."))
            r.status == 501 || kod == "FUNKSIYA_YOQ" -> NJavob.Xato(t("Bu bo‘lim serverda hali yoqilmagan."), yoqilmagan = true)
            r.status == 403 || kod == "RUXSAT_YOQ" -> NJavob.Xato(t("Bu bo‘limni ko‘rish uchun ruxsatingiz yo‘q."))
            r.status == 401 -> NJavob.Xato(t("Sessiya tugagan. Qaytadan kiring."))
            r.ok -> NJavob.Xato(t("Server javobi kutilgan shaklda emas."))
            else -> NJavob.Xato(t("Hisobni o‘qib bo‘lmadi."))
        }
        return null
    }
    return try {
        val royxat = ol("hisobotlar") { put("obyekt_id", obyektId); put("dan", LocalDate.parse(bugun).minusDays(30).toString()); put("gacha", bugun) }
            ?: return xato!!
        val qatorlar = royxat.massiv("qatorlar").sortedByDescending { (it.matn("sana") ?: "") + (it.matn("yaratildi") ?: "") }
        val id = qatorlar.firstOrNull()?.let { it.butun("id") ?: throw ShaklXato() }
        val h = if (id == null) null else (ol("hisobot") { put("id", id) } ?: return xato!!)["hisobot"]
        NJavob.Ok(kunlikKorinish(t, qatorlar, h))
    } catch (e: ShaklXato) {
        NJavob.Xato(t("Server javobi kutilgan shaklda emas."))
    }
}
