package uz.anncorp.smeta.feature.haydovchi

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * «Haydovchi bo'lish» on the phone: the same questions, choices and checks as the site (`lib/yuk-tashish/yuk-topish.ts`, `HaydovchiRoyxat.tsx`)
 * and the same write (`/api/yuk-tashish` amal `saqla`). No licence, company or invite code. Pure: unit-tested.
 */

/** t2_yb_mashina.turi (the server check holds the same list): code, name, hint. */
val MASHINA_TURLARI: List<Triple<String, String, String>> = listOf(
    Triple("yuk", "Bortli", "Ochiq kuzov"), Triple("samosval", "Samosval", "Qum, shag‘al"), Triple("tent", "Tentli", "Yopiq, brezent"),
    Triple("ref", "Refrijerator", "Sovutgichli"), Triple("boshqa", "Boshqa", "Boshqa tur"),
)

/** Common capacities, tonnes; anything else is typed. */
val SIGIMLAR: List<String> = listOf("1,5", "3", "5", "10", "15", "20", "25")

/** Tonnage text -> number; blank, 0, negative or above 100 -> null. */
fun tonnaOl(matn: String): Double? = matn.trim().replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 && it <= 100 }

/** Plate as one key: upper case, no spaces or dashes. */
fun raqamTozala(s: String): String = s.uppercase().replace(Regex("[\\s-]+"), "").take(30)

fun raqamYaroqli(s: String): Boolean = raqamTozala(s).let { r -> r.length in 4..12 && r.all { it.isLetterOrDigit() } && r.any { it.isDigit() } }

/** Uzbek number in E.164, or null (same rule as the site's `telefonE164`). */
fun telefonE164(kirish: String): String? {
    val s = kirish.trim()
    if (s.isEmpty() || s.length > 24 || !Regex("^\\+?[0-9 ()./-]+$").matches(s)) return null
    var d = s.filter { it in '0'..'9' }
    if (d.length == 9) d = "998$d"
    return if (Regex("^998[2-9][0-9]{8}$").matches(d)) "+$d" else null
}

data class MashinaKirim(val ism: String = "", val telefon: String = "", val turi: String? = null, val tonna: String = "", val raqam: String = "")

/** The first thing still missing (a UI key), or null when the form can be sent. */
fun royxatYetmaydi(k: MashinaKirim): String? = when {
    k.ism.trim().length < 2 -> "Ismingizni yozing."
    telefonE164(k.telefon) == null -> "Telefon raqamingizni yozing."
    k.turi == null -> "Mashina turini tanlang."
    tonnaOl(k.tonna) == null -> "Sig‘imni tanlang."
    !raqamYaroqli(k.raqam) -> "Davlat raqamini yozing."
    else -> null
}

/** Null while something is missing. [operationId] stays the same for a retry of the same answers. */
fun tashuvchiSaqlaBody(k: MashinaKirim, operationId: String): JsonObject? {
    if (royxatYetmaydi(k) != null) return null
    return buildJsonObject {
        put("amal", "saqla"); put("operation_id", operationId)
        put("data", buildJsonObject {
            put("ism", k.ism.trim()); put("telefon", telefonE164(k.telefon)!!); put("davlat_raqami", raqamTozala(k.raqam))
            put("turi", k.turi!!); put("yuk_t", tonnaOl(k.tonna)!!)
        })
    }
}
