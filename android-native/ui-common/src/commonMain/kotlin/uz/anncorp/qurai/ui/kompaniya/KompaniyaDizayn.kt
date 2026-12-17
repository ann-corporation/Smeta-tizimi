package uz.anncorp.qurai.ui.kompaniya

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.put

/*
 * Company document design (`/admin/hujjat-dizayn`: HujjatDizayni.tsx + UslubTahrir.tsx + hujjat-yozuvchi/dizayn.ts, rasmiy.ts) as plain data + the SAME
 * sanitising rules, so the native editor reads and writes exactly the value the site stores in the company setting `hujjat.dizayn`:
 *   { <hujjat turi>: <rang mavzusi>, ..., _uslub: <HujjatDizayn> }
 * Only the look is edited here (fonts, level styles, theme colours). The real XLSX/PDF is still produced by the server's document engine; no money or formula is touched.
 */

val DARAJALAR = listOf("rz", "bl", "rs", "mat", "ob", "jami", "vsego")
val DARAJA_NOMI = mapOf("rz" to "Razdel", "bl" to "Ish (BL)", "rs" to "Resurs (RS)", "mat" to "Material (MAT)", "ob" to "Uskuna (OB)", "jami" to "Jami", "vsego" to "Hammasi (VSEGO)")
val SHRIFTLAR = listOf("Times New Roman", "Arial", "Calibri", "Cambria", "Tahoma", "Verdana")
val CHEGARA_TURLARI = listOf("thin", "hair", "medium", "none")
val CHEGARA_NOMI = mapOf("thin" to "Ingichka", "hair" to "Juda ingichka", "medium" to "Orta", "none" to "Yoq")
val YONALISH_TURLARI = listOf("auto", "portrait", "landscape")
val YONALISH_NOMI = mapOf("auto" to "Hujjatga qarab", "portrait" to "Tik", "landscape" to "Yotiq")
val PRESET_KALITLAR = listOf("klassik", "kontrastli", "minimal")
val PRESET_NOMI = mapOf("klassik" to "Klassik", "kontrastli" to "Kontrastli", "minimal" to "Minimal")

data class KDaraja(val qalin: Boolean, val kursiv: Boolean, val olchamQosh: Int, val matnRang: String?, val fon: String?, val otstup: Int)
data class KChekka(val chap: Double, val ong: Double, val yuqori: Double, val past: Double)

/** `HujjatDizayn` of dizayn.ts. [foizKod] is kept as stored (the site's F-3 reference format) though the editor does not show it. */
data class KDizayn(
    val preset: String, val shriftNom: String, val shriftOlcham: Int, val tipKorsat: Boolean, val xonaPul: Int, val xonaHajm: Int, val foizKod: String?,
    val chegara: String, val blQalinChiziq: Boolean, val jamiQosChiziq: Boolean, val sarlavhaFon: String?, val zebra: Boolean, val zebraFon: String,
    val chekka: KChekka, val yonalish: String, val qatorMaks: Int, val logoKolontitul: Boolean, val daraja: Map<String, KDaraja>,
)

private fun d(qalin: Boolean, kursiv: Boolean, olchamQosh: Int, matnRang: String?, fon: String?, otstup: Int) = KDaraja(qalin, kursiv, olchamQosh, matnRang, fon, otstup)

private fun baza(preset: String, daraja: Map<String, KDaraja>, sarlavhaFon: String? = null, chegara: String = "thin", blQalin: Boolean = true, jamiQos: Boolean = true) = KDizayn(
    preset, "Times New Roman", 10, false, 2, 3, null, chegara, blQalin, jamiQos, sarlavhaFon, false, "F7F7F7", KChekka(0.4, 0.4, 0.5, 0.6), "auto", 3, true, daraja,
)

/** The three ready-made styles of dizayn.ts (same numbers). */
val DIZAYN_PRESETLAR: Map<String, KDizayn> = mapOf(
    "kontrastli" to baza("kontrastli", mapOf(
        "rz" to d(true, false, 1, null, "BDD7EE", 0), "bl" to d(true, false, 0, null, "FFFFFF", 1), "rs" to d(false, true, -1, "595959", null, 2),
        "mat" to d(true, false, 0, null, "E2EFDA", 2), "ob" to d(true, false, 0, null, "FCE4D6", 2),
        "jami" to d(true, false, 0, null, "D9D9D9", 0), "vsego" to d(true, false, 1, null, "BFBFBF", 0)), sarlavhaFon = "D0D8E8"),
    "klassik" to baza("klassik", mapOf(
        "rz" to d(true, false, 0, null, null, 0), "bl" to d(true, false, 0, null, null, 1), "rs" to d(false, true, 0, null, null, 2),
        "mat" to d(true, false, 0, null, null, 2), "ob" to d(true, false, 0, null, null, 2),
        "jami" to d(true, false, 0, null, null, 0), "vsego" to d(true, false, 0, null, null, 0)), blQalin = false),
    "minimal" to baza("minimal", mapOf(
        "rz" to d(true, false, 0, null, null, 0), "bl" to d(true, false, 0, null, null, 0), "rs" to d(false, true, -1, "595959", null, 1),
        "mat" to d(true, false, 0, null, null, 1), "ob" to d(true, false, 0, null, null, 1),
        "jami" to d(true, false, 0, null, null, 0), "vsego" to d(true, false, 0, null, null, 0)), chegara = "hair", blQalin = false, jamiQos = false),
)
val SUKUT_DIZAYN: KDizayn = DIZAYN_PRESETLAR.getValue("kontrastli")

private val HEX6 = Regex("^[0-9A-Fa-f]{6}$")
fun hex6(x: String?): String? = x?.trim()?.takeIf { HEX6.matches(it) }?.uppercase()

private fun jsRound(x: Double): Int = kotlin.math.floor(x + 0.5).toInt()
private fun JsonElement?.sof(): JsonPrimitive? = (this as? JsonPrimitive)?.takeIf { it !is JsonNull }
private fun JsonElement?.son(lo: Double, hi: Double, sukut: Double): Double { val v = sof()?.takeIf { !it.isString }?.doubleOrNull; return if (v != null && v.isFinite()) v.coerceIn(lo, hi) else sukut }
private fun JsonElement?.mantiq(sukut: Boolean): Boolean = sof()?.takeIf { !it.isString }?.booleanOrNull ?: sukut
private fun JsonElement?.matn(): String? = sof()?.takeIf { it.isString }?.content
private fun JsonElement?.rec(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())

/** A stored (untrusted) JSON -> a valid design; a wrong field falls back to the preset's value (dizayn.ts `dizaynTozala`). */
fun dizaynTozala(xom: JsonElement?): KDizayn {
    val r = xom.rec()
    val pk = r["preset"].matn()
    val presetKalit = if (pk != null && pk in DIZAYN_PRESETLAR) pk else "kontrastli"
    val p = DIZAYN_PRESETLAR.getValue(presetKalit)
    val sh = r["shrift"].rec(); val ch = r["chekka"].rec(); val dr = r["daraja"].rec()
    val daraja = DARAJALAR.associateWith { k ->
        val x = dr[k].rec(); val s = p.daraja.getValue(k)
        KDaraja(
            x["qalin"].mantiq(s.qalin), x["kursiv"].mantiq(s.kursiv), x["olchamQosh"].son(-3.0, 4.0, s.olchamQosh.toDouble()).let { jsRound(it) },
            if (x["matnRang"] is JsonNull) null else hex6(x["matnRang"].matn()) ?: s.matnRang,
            if (x["fon"] is JsonNull) null else hex6(x["fon"].matn()) ?: s.fon,
            x["otstup"].son(0.0, 6.0, s.otstup.toDouble()).let { jsRound(it) },
        )
    }
    val nom = sh["nom"].matn()?.takeIf { it in SHRIFTLAR } ?: p.shriftNom
    fun ink(k: String, dflt: Double) = ch[k].son(0.0, 2.0, dflt)
    return KDizayn(
        preset = if (pk == "maxsus") "maxsus" else presetKalit,
        shriftNom = nom, shriftOlcham = sh["olcham"].son(7.0, 14.0, p.shriftOlcham.toDouble()).let { jsRound(it) },
        tipKorsat = r["tipKorsat"].mantiq(p.tipKorsat),
        xonaPul = r["xonaPul"].son(0.0, 4.0, p.xonaPul.toDouble()).let { jsRound(it) },
        xonaHajm = r["xonaHajm"].son(0.0, 6.0, p.xonaHajm.toDouble()).let { jsRound(it) },
        foizKod = r["foizKod"].matn(),
        chegara = r["chegara"].matn()?.takeIf { it in CHEGARA_TURLARI } ?: p.chegara,
        blQalinChiziq = r["blQalinChiziq"].mantiq(p.blQalinChiziq), jamiQosChiziq = r["jamiQosChiziq"].mantiq(p.jamiQosChiziq),
        sarlavhaFon = if (r["sarlavhaFon"] is JsonNull) null else hex6(r["sarlavhaFon"].matn()) ?: p.sarlavhaFon,
        zebra = r["zebra"].mantiq(p.zebra), zebraFon = hex6(r["zebraFon"].matn()) ?: p.zebraFon,
        chekka = KChekka(ink("chap", p.chekka.chap), ink("ong", p.chekka.ong), ink("yuqori", p.chekka.yuqori), ink("past", p.chekka.past)),
        yonalish = r["yonalish"].matn()?.takeIf { it == "portrait" || it == "landscape" } ?: "auto",
        qatorMaks = r["qatorMaks"].son(0.0, 20.0, p.qatorMaks.toDouble()).let { jsRound(it) },
        logoKolontitul = r["logoKolontitul"].mantiq(p.logoKolontitul), daraja = daraja,
    )
}

/** The value written under `_uslub` (the site's JSON shape of `HujjatDizayn`). */
fun KDizayn.json(): JsonObject = buildJsonObject {
    put("versiya", 1); put("preset", preset)
    put("shrift", buildJsonObject { put("nom", shriftNom); put("olcham", shriftOlcham) })
    put("tipKorsat", tipKorsat); put("xonaPul", xonaPul); put("xonaHajm", xonaHajm)
    if (foizKod != null) put("foizKod", foizKod)
    put("chegara", chegara); put("blQalinChiziq", blQalinChiziq); put("jamiQosChiziq", jamiQosChiziq)
    put("sarlavhaFon", sarlavhaFon); put("zebra", zebra); put("zebraFon", zebraFon)
    put("chekka", buildJsonObject { put("chap", chekka.chap); put("ong", chekka.ong); put("yuqori", chekka.yuqori); put("past", chekka.past) })
    put("yonalish", yonalish); put("qatorMaks", qatorMaks); put("logoKolontitul", logoKolontitul)
    put("daraja", buildJsonObject {
        DARAJALAR.forEach { k ->
            val u = daraja.getValue(k)
            put(k, buildJsonObject { put("qalin", u.qalin); put("kursiv", u.kursiv); put("olchamQosh", u.olchamQosh); put("matnRang", u.matnRang); put("fon", u.fon); put("otstup", u.otstup) })
        }
    })
}

// ---------------------------------------------------------------- colour themes (rasmiy.ts)

val RANG_MAVZULARI = listOf("kulrang", "kok", "yashil", "qahva", "rangsiz", "kategoriya")
val RANG_MAVZU_NOMI = mapOf("kulrang" to "Kulrang", "kok" to "Ko‘k", "yashil" to "Yashil", "qahva" to "Qahvarang", "rangsiz" to "Rangsiz", "kategoriya" to "Xarajat turi bo‘yicha")

/** Document types of `HUJJAT_TURLARI` (same keys and order; the Russian titles are the official form names). */
val HUJJAT_TURLARI = linkedMapOf(
    "f2" to "Акт Ф-2 (форма № 02) va resurs vedomosti", "f3" to "Справка Ф-3 (форма № 3)", "nakopitelniy" to "Накопительная ведомость",
    "obosnovanie" to "Обоснование выполненных объёмов, не закрытых Ф-2", "slichitelniy" to "Сличительная ведомость", "ostatka" to "Остатка (qoldiq) ведомости",
    "resurs_vedomost" to "Ведомость ресурсов (по смете объекта)", "m29" to "М-29", "lrv" to "Лимитно-ресурсная ведомость (ЛРВ)", "lrv_sverka" to "LRV ↔ RES сверка",
    "ijro_reestr" to "Ijro hujjatlari reestri", "narx_asoslash" to "Обоснование цен", "narx_protokol" to "Протокол согласования цен", "oferta" to "Tender oferta",
    "naryad" to "Наряд-задание бригаде (naryad)",
)

/** Row fills used by the preview of a theme (hex without `#`, null = no fill). Keys: header, bolim, ish, chel, mash, mat, jami, vsego. */
fun mavzuRangi(mavzu: String): Map<String, String?> {
    fun g(h: String, b: String, i: String, j: String, v: String) = mapOf<String, String?>("header" to h, "bolim" to b, "ish" to i, "jami" to j, "vsego" to v, "chel" to null, "mash" to null, "mat" to null)
    return when (mavzu) {
        "kok" -> g("DCE5F0", "E3EBF5", "F2F6FB", "E9EFF6", "D5E0EC")
        "yashil" -> g("DDE9DE", "E4EFE5", "F3F8F3", "EAF2EB", "D6E5D8")
        "qahva" -> g("EAE2D5", "EFE8DD", "F9F6F0", "F2EDE4", "E3D9CA")
        "rangsiz" -> g("", "", "", "", "").mapValues { null }
        "kategoriya" -> mapOf("header" to "DDE3EE", "bolim" to "DCE6F1", "ish" to "FFF4D6", "chel" to "EAF2FB", "mash" to "FDEEDF", "mat" to "EAF5E7", "jami" to "EDEDED", "vsego" to "D9D9D9")
        else -> g("E4E7EB", "E9ECEF", "F5F6F7", "EEF0F2", "DDE1E5")
    }
}

/** Theme of every document type from the stored value; a missing / unknown one is `kulrang` (the site's default). */
fun mavzularOqi(qiymat: JsonObject?): Map<String, String> =
    HUJJAT_TURLARI.keys.associateWith { t -> qiymat?.get(t).matn()?.takeIf { it in RANG_MAVZULARI } ?: "kulrang" }

/** The whole `hujjat.dizayn` value: the stored object (unknown keys survive) + every document type's theme + `_uslub`. */
fun dizaynQiymat(eski: JsonObject?, mavzu: Map<String, String>, uslub: KDizayn): JsonObject = buildJsonObject {
    eski?.forEach { (k, v) -> if (k != "_uslub" && k !in HUJJAT_TURLARI) put(k, v) }
    HUJJAT_TURLARI.keys.forEach { t -> put(t, mavzu[t] ?: "kulrang") }
    put("_uslub", uslub.json())
}
