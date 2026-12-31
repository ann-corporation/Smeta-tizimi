package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.db.OutboxState

/*
 * Whose entry it is. A site phone changes hands: a person may sign out and keep unsent records, then another person signs in. A signature, an incident or a
 * handed out tool must never go to the server under the next person's name, so these entries carry the id of whoever wrote them ([EGA], never sent) and are
 * sent only while that person is signed in. The signed-in person is kept in meta under [SESSIYA_KIM]: written after every session check, wiped at sign-out.
 */

const val SESSIYA_KIM = "sessiya_kim"
private const val EGA = "_kim"
const val BOSHQA_ODAM = "BOSHQA_ODAM"

/** [kim] null = not known on this phone yet: the entry is written without an owner and goes as before. */
fun egaBilan(payload: JsonObject, kim: Long?): JsonObject = if (kim == null) payload else JsonObject(payload + (EGA to JsonPrimitive(kim)))
fun egasi(payload: JsonElement?): Long? = payload.obj()?.get(EGA).num()?.toLong()
fun egasiz(payload: JsonElement): JsonElement = payload.obj()?.let { JsonObject(it - EGA) } ?: payload

/** null = may be sent now. Another person is signed in: refused with a reason, kept for its owner. Nobody known yet: waits. */
fun egaToxtatdi(payload: JsonElement?, hozirKim: Long?): ApiResult? {
    val ega = egasi(payload) ?: return null
    return when (hozirKim) {
        ega -> null
        null -> ApiResult(0, null)
        else -> ApiResult(422, buildJsonObject { put("ok", false); put("code", BOSHQA_ODAM); put("error", BOSHQA_ODAM) }, BOSHQA_ODAM)
    }
}

/** What to say about an entry that stayed on the phone: the real reason, not always «no internet». [holat]/[xato] = state and last error of the row. */
fun navbatSababi(holat: String?, xato: String?): String = when {
    holat == OutboxState.PAUSED -> "Kirish muddati tugagan. Saqlab qo‘yildi: qayta kirganingizda o‘zi yuboriladi."
    xato != null && xato != "network" -> "Server hozir javob bermadi. Saqlab qo‘yildi: keyinroq o‘zi yuboriladi."
    else -> "Internet yo‘q. Saqlab qo‘yildi — ulanganda o‘zi yuboriladi."
}
