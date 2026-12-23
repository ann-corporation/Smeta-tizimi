package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n

/*
 * One screen model for every director view: conclusion first, numbers second, one action. The logic files build it from the server answer
 * (the same answers and the same Uzbek texts as the site: frontend/src/lib/pul-va-zarar, lib/nazorat-2), so Windows and Android render it
 * with one composable. Money arithmetic only through core/fakt HisobYadro; unknown is null and drawn as a dash, never 0.
 */
enum class NTon { ODDIY, OGOH, XAVF, OK }

/** [yol] is a site path: the app opens it with a signed one-time link. */
data class NAmal(val matn: String, val yol: String)

data class NQator(val nom: String, val sub: String? = null, val qiymat: String? = null, val yol: String? = null, val ton: NTon = NTon.ODDIY)

data class NBolim(
    val nom: String, val savol: String? = null, val qiymat: String? = null, val qiymatSub: String? = null,
    val izohlar: List<String> = emptyList(), val qatorlar: List<NQator> = emptyList(), val amal: NAmal? = null,
)

data class NKorinish(
    val bosh: String, val ikkinchi: String? = null, val izohlar: List<String> = emptyList(),
    val birinchiMatn: String? = null, val birinchi: NAmal? = null, val bolimlar: List<NBolim> = emptyList(),
)

/** Site text with translation; `{name}` placeholders filled. */
class NMatn(val lang: Lang) {
    operator fun invoke(key: String, vararg p: Pair<String, Any>): String = SiteI18n.t(key, lang, p.toMap())

    /** «1 250 000 so‘m» (sentences: no tiyin, like the site). */
    fun som(x: Double): String = formatMoney(kotlin.math.abs(x), 0) + " " + invoke("so‘m")
    /** Row value: unknown is a dash. */
    fun pul(x: Double?): String = formatMoney(x, 2)
    fun sana(s: String?): String? = s?.let { formatDate(it) }
}

internal fun String.kichikBosh(): String = replaceFirstChar { it.lowercase() }

/** Shape check at the boundary (rule 16): a `{ok:true}`-only answer is NOT an empty list, it is an error. */
class ShaklXato : Exception("shakl")

internal fun JsonElement?.okObj(): JsonObject = obj()?.takeIf { (it["ok"] as? JsonPrimitive)?.booleanOrNull == true } ?: throw ShaklXato()
internal fun JsonObject.ob(k: String): JsonObject = this[k].obj() ?: throw ShaklXato()
internal fun JsonObject.massiv(k: String): List<JsonObject> = (this[k].arr() ?: throw ShaklXato()).mapNotNull { it.obj() }
internal fun JsonObject.son(k: String): Double? = this[k].num()?.takeIf { it.isFinite() }
internal fun JsonObject.butun(k: String): Long? = son(k)?.toLong()
internal fun JsonObject.soni(k: String): Int = son(k)?.toInt() ?: 0
internal fun JsonObject.matn(k: String): String? = this[k].str()?.trim()?.takeIf { it.isNotEmpty() }
internal fun JsonObject.ha(k: String): Boolean = (this[k] as? JsonPrimitive)?.booleanOrNull == true
