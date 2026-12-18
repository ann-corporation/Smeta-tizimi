package uz.anncorp.smeta.core.xlsx

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/*
 * «Hujjat dizayni» — kompaniya sozlamasi `hujjat.dizayn` ichidagi `_uslub` (frontend/src/lib/hujjat-yozuvchi/dizayn.ts `HujjatDizayn`). Bir xil sanitayzer:
 * noto'g'ri maydon preset qiymatiga (sukut «kontrastli») qaytadi. Faqat KO'RINISH: pul va formula bu yerda o'zgarmaydi.
 */

val DARAJA_KALITLARI = listOf("rz", "bl", "rs", "mat", "ob", "jami", "vsego")
val DIZAYN_SHRIFTLAR = listOf("Times New Roman", "Arial", "Calibri", "Cambria", "Tahoma", "Verdana")

data class DarajaUslubi(val qalin: Boolean, val kursiv: Boolean, val olchamQosh: Int, val matnRang: String?, val fon: String?, val otstup: Int)

data class HujjatDizayn(
    val preset: String,
    val shriftNom: String, val shriftOlcham: Int,
    val tipKorsat: Boolean, val xonaPul: Int, val xonaHajm: Int, val foizKod: String?,
    /** `thin` | `hair` | `medium` | `none`. */
    val chegara: String,
    val blQalinChiziq: Boolean, val jamiQosChiziq: Boolean,
    val sarlavhaFon: String?, val zebra: Boolean, val zebraFon: String,
    val chekkaChap: Double, val chekkaOng: Double, val chekkaYuqori: Double, val chekkaPast: Double,
    /** `auto` | `portrait` | `landscape`. */
    val yonalish: String,
    val qatorMaks: Int, val logoKolontitul: Boolean,
    val daraja: Map<String, DarajaUslubi>,
) {
    fun daraja(k: String): DarajaUslubi = daraja.getValue(k)

    companion object {
        private fun d(q: Boolean, k: Boolean, o: Int, rang: String?, fon: String?, otstup: Int) = DarajaUslubi(q, k, o, rang, fon, otstup)

        private fun baza(preset: String, daraja: Map<String, DarajaUslubi>, sarlavhaFon: String? = null, chegara: String = "thin", blQalin: Boolean = true, jamiQos: Boolean = true) =
            HujjatDizayn(preset, "Times New Roman", 10, false, 2, 3, null, chegara, blQalin, jamiQos, sarlavhaFon, false, "F7F7F7", 0.4, 0.4, 0.5, 0.6, "auto", 3, true, daraja)

        val PRESETLAR: Map<String, HujjatDizayn> = mapOf(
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

        /** Sayt sukuti: `SUKUT_DIZAYN = DIZAYN_PRESETLAR.kontrastli` (kompaniya dizayn saqlamagan bo'lsa). */
        val SUKUT: HujjatDizayn = PRESETLAR.getValue("kontrastli")

        private val HEX6 = Regex("^[0-9A-Fa-f]{6}$")
        private fun hex(x: String?): String? = x?.takeIf { HEX6.matches(it) }?.uppercase()
        private fun JsonElement?.prim(): JsonPrimitive? = (this as? JsonPrimitive)?.takeIf { it !is JsonNull }
        private fun JsonElement?.matn(): String? = prim()?.takeIf { it.isString }?.content
        private fun JsonElement?.son(lo: Double, hi: Double, sukut: Double): Double { val v = prim()?.takeIf { !it.isString }?.doubleOrNull; return if (v != null && v.isFinite()) v.coerceIn(lo, hi) else sukut }
        private fun JsonElement?.mantiq(sukut: Boolean): Boolean = prim()?.takeIf { !it.isString }?.booleanOrNull ?: sukut
        private fun JsonElement?.rec(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
        private fun yaxlitJs(x: Double): Int = kotlin.math.floor(x + 0.5).toInt()

        /** Saqlangan (ishonchsiz) JSON -> to'g'ri dizayn (`dizaynTozala`). null / noto'g'ri -> sukut. */
        fun tozala(xom: JsonElement?): HujjatDizayn {
            if (xom == null || xom is JsonNull) return SUKUT
            val r = xom.rec()
            val pk = r["preset"].matn()
            val presetKalit = if (pk != null && pk in PRESETLAR) pk else "kontrastli"
            val p = PRESETLAR.getValue(presetKalit)
            val sh = r["shrift"].rec(); val ch = r["chekka"].rec(); val dr = r["daraja"].rec()
            val daraja = DARAJA_KALITLARI.associateWith { k ->
                val x = dr[k].rec(); val s = p.daraja.getValue(k)
                DarajaUslubi(
                    x["qalin"].mantiq(s.qalin), x["kursiv"].mantiq(s.kursiv), yaxlitJs(x["olchamQosh"].son(-3.0, 4.0, s.olchamQosh.toDouble())),
                    if (x["matnRang"] is JsonNull) null else hex(x["matnRang"].matn()) ?: s.matnRang,
                    if (x["fon"] is JsonNull) null else hex(x["fon"].matn()) ?: s.fon,
                    yaxlitJs(x["otstup"].son(0.0, 6.0, s.otstup.toDouble())),
                )
            }
            val nom = sh["nom"].matn()?.takeIf { it in DIZAYN_SHRIFTLAR } ?: p.shriftNom
            return HujjatDizayn(
                preset = if (pk == "maxsus") "maxsus" else presetKalit,
                shriftNom = nom, shriftOlcham = yaxlitJs(sh["olcham"].son(7.0, 14.0, p.shriftOlcham.toDouble())),
                tipKorsat = r["tipKorsat"].mantiq(p.tipKorsat),
                xonaPul = yaxlitJs(r["xonaPul"].son(0.0, 4.0, p.xonaPul.toDouble())), xonaHajm = yaxlitJs(r["xonaHajm"].son(0.0, 6.0, p.xonaHajm.toDouble())),
                foizKod = r["foizKod"].matn()?.takeIf { it.isNotBlank() },
                chegara = r["chegara"].matn()?.takeIf { it == "thin" || it == "hair" || it == "medium" || it == "none" } ?: p.chegara,
                blQalinChiziq = r["blQalinChiziq"].mantiq(p.blQalinChiziq), jamiQosChiziq = r["jamiQosChiziq"].mantiq(p.jamiQosChiziq),
                sarlavhaFon = if (r["sarlavhaFon"] is JsonNull) null else hex(r["sarlavhaFon"].matn()) ?: p.sarlavhaFon,
                zebra = r["zebra"].mantiq(p.zebra), zebraFon = hex(r["zebraFon"].matn()) ?: p.zebraFon,
                chekkaChap = ch["chap"].son(0.0, 2.0, p.chekkaChap), chekkaOng = ch["ong"].son(0.0, 2.0, p.chekkaOng),
                chekkaYuqori = ch["yuqori"].son(0.0, 2.0, p.chekkaYuqori), chekkaPast = ch["past"].son(0.0, 2.0, p.chekkaPast),
                yonalish = r["yonalish"].matn()?.takeIf { it == "portrait" || it == "landscape" } ?: "auto",
                qatorMaks = yaxlitJs(r["qatorMaks"].son(0.0, 20.0, p.qatorMaks.toDouble())),
                logoKolontitul = r["logoKolontitul"].mantiq(p.logoKolontitul), daraja = daraja,
            )
        }
    }
}

/** Rang mavzulari (`MAVZU_HEX`): qator rangi kaliti -> fon (hex) yoki null. `kulrang` — sukut. */
object RangMavzulari {
    val RANG_TARTIB = listOf("bolim", "ish", "ЧЕЛ", "МАШ", "МАТ", "ОБ", "jami", "vsego", "header", "КАБ", "М/К", "БЕЗ СКЛАД", "qoshimcha", "zamena", "almashtirilgan")
    private val OZGARISH = mapOf("qoshimcha" to "FFF59D", "zamena" to "BDD7EE", "almashtirilgan" to "E0E0E0")
    val KATEGORIYA: Map<String, String> = mapOf(
        "bolim" to "DCE6F1", "ish" to "FFF4D6", "ЧЕЛ" to "EAF2FB", "МАШ" to "FDEEDF", "МАТ" to "EAF5E7", "ОБ" to "F1EAF7",
        "jami" to "EDEDED", "vsego" to "D9D9D9", "header" to "DDE3EE", "КАБ" to "E6F4F4", "М/К" to "EEF0F3", "БЕЗ СКЛАД" to "F2F6E4",
    ) + OZGARISH

    private fun gradient(header: String, bolim: String, ish: String, jami: String, vsego: String): Map<String, String> =
        mapOf("header" to header, "bolim" to bolim, "ish" to ish, "jami" to jami, "vsego" to vsego) + OZGARISH

    val MAVZULAR: Map<String, Map<String, String>> = mapOf(
        "kulrang" to gradient("E4E7EB", "E9ECEF", "F5F6F7", "EEF0F2", "DDE1E5"),
        "kok" to gradient("DCE5F0", "E3EBF5", "F2F6FB", "E9EFF6", "D5E0EC"),
        "yashil" to gradient("DDE9DE", "E4EFE5", "F3F8F3", "EAF2EB", "D6E5D8"),
        "qahva" to gradient("EAE2D5", "EFE8DD", "F9F6F0", "F2EDE4", "E3D9CA"),
        "rangsiz" to emptyMap(),
        "kategoriya" to KATEGORIYA,
    )

    fun fon(mavzu: String, rang: String): String? = MAVZULAR[mavzu]?.get(rang)
}
