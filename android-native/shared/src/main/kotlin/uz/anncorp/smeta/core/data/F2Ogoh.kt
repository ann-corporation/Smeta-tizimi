package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.i18n.Lang

/*
 * Warnings shown before an F-2 is approved: contract sum, expert review limits, markup, works without an agreement.
 * The server sends READY texts (POST /api/sb `f2_ogoh_v1` with `matn_til`), written by the same code as the website's F-2 page
 * (frontend/src/lib/korrektirovka/matn.ts), so the numbers and sources are the same on the site, in Telegram and here.
 * They only warn: no button is ever disabled by them.
 */

data class F2Ogoh(val kod: String, val sarlavha: String, val matn: String, val qismlar: List<String>, val manba: String?, val qadam: String)

sealed interface F2OgohHolat {
    data object Loading : F2OgohHolat
    /** Nothing to say: no warning, or this server does not have the check yet. */
    data object None : F2OgohHolat
    data class Ready(val ogohlar: List<F2Ogoh>, val tekshirilmadi: List<String>) : F2OgohHolat
    /** The check could not be read (offline, no permission, server error): said out loud, never silently skipped. */
    data object Failed : F2OgohHolat
}

/** Site keys of the two lines the app itself shows (translated by SiteI18n; a unit test checks the translations exist). */
const val F2_OGOH_KUTILMOQDA = "Shartnoma va ekspertiza chegarasi tekshirilmoqda…"
const val F2_OGOH_OQILMADI = "Shartnoma va ekspertiza chegarasi tekshirilmadi. Tasdiqlashdan oldin F-2 sahifasida ko‘ring."
const val F2_OGOH_MANBA = "Manba"

fun f2OgohRequest(companyId: Long, obyektId: Long, aktId: Long, lang: Lang): JsonObject = buildJsonObject {
    put("soro", "f2_ogoh_v1"); put("kompaniya_id", companyId); put("obyekt_id", obyektId); put("akt_id", aktId); put("matn_til", lang.code)
}

fun parseF2Ogoh(r: ApiResult): F2OgohHolat {
    val o = r.body.obj()
    if ((r.code ?: o?.get("code").str()) == "FUNKSIYA_YOQ") return F2OgohHolat.None
    if (!r.ok || !isTrue(o?.get("ok"))) return F2OgohHolat.Failed
    val m = o?.get("natija").obj()?.get("matnlar").obj() ?: return F2OgohHolat.Failed
    val list = m["ogohlar"].arr()?.mapNotNull { e ->
        val x = e.obj() ?: return@mapNotNull null
        F2Ogoh(
            kod = x["kod"].str().orEmpty(), sarlavha = x["sarlavha"].str() ?: return@mapNotNull null, matn = x["matn"].str().orEmpty(),
            qismlar = strings(x["qismlar"]), manba = x["manba"].str()?.takeIf { it.isNotBlank() }, qadam = x["qadam"].str().orEmpty(),
        )
    }.orEmpty()
    val rest = strings(m["tekshirilmadi"])
    return if (list.isEmpty() && rest.isEmpty()) F2OgohHolat.None else F2OgohHolat.Ready(list, rest)
}

private fun isTrue(e: JsonElement?) = (e as? JsonPrimitive)?.booleanOrNull == true
private fun strings(e: JsonElement?): List<String> = e.arr()?.mapNotNull { it.str()?.takeIf { s -> s.isNotBlank() } }.orEmpty()

/** Read only. */
class F2OgohRepository(private val api: BffApi) {
    suspend fun load(companyId: Long, obyektId: Long, aktId: Long, lang: Lang): F2OgohHolat =
        parseF2Ogoh(api.bff("/api/sb", "POST", f2OgohRequest(companyId, obyektId, aktId, lang)))
}
