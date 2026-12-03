package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import java.time.Instant

/**
 * DEMO ONLY (Android debug demo + Windows QURAI_DEMO): synthetic notifications served with the same paging contract as the real BFF
 * (`/api/hujjat-aylanish?bolim=bildirishnomalar&limit=N[&oqilmagan=1][&keyin_id=ID]` -> RPC t2_bildirishnomalar_v1: newest first, `id < keyin_id`,
 * limit 1..200 default 50, `oqilmagan` = the TOTAL unread count, not the page's). No real names, companies or amounts; nothing here is reachable outside demo mode.
 */
object DemoNotifications {
    const val COUNT = 66
    /** The demo objects of `demo/objects.json` (ids 101..113): every one of them appears in `parametrlar.obyekt_id`. */
    val objectIds: List<Long> = (101L..113L).toList()
    const val DEFAULT_LIMIT = 50
    const val MAX_LIMIT = 200

    private val topics = listOf(
        "hujjat.tasdiq_kutmoqda", "hujjat.tasdiqlandi", "hujjat.rad_etildi", "hujjat.qaytarildi", "hujjat.xat_keldi",
        "hujjat.muddat_yaqin", "hujjat.muddat_otdi", "chizma.chiqdi", "chizma.qaror", "demo.boshqa",
    )
    private val baseTime = Instant.parse("2026-11-14T08:10:00Z")

    private class Row(val id: Long, val mavzu: String, val oqildi: Boolean, val obyektId: Long?, val zanjirId: Long?, val xatId: Long?, val yaratildi: Instant)

    /** Newest first (ids [COUNT]..1). Every third notification is unread (22 of 66); every 11th has no object. */
    private val rows: List<Row> = (COUNT downTo 1).map { i ->
        val mavzu = topics[(i * 7) % topics.size]
        Row(
            i.toLong(), mavzu, oqildi = i % 3 != 0,
            obyektId = if (i % 11 == 0) null else objectIds[(i * 5) % objectIds.size],
            zanjirId = if (mavzu.startsWith("hujjat.t") || mavzu == "hujjat.rad_etildi" || mavzu == "hujjat.qaytarildi") if (i % 2 == 0) 8L else 7L else null,
            xatId = if (mavzu == "hujjat.xat_keldi") 9L else null,
            yaratildi = baseTime.minusSeconds(i * 3600L),
        )
    }

    val unreadTotal: Int get() = rows.count { !it.oqildi }

    private fun query(path: String): Map<String, String> =
        path.substringAfter('?', "").split('&').filter { it.contains('=') }.associate { it.substringBefore('=') to it.substringAfter('=') }

    /** The BFF answer body (JSON text) for a notifications GET [path]. */
    fun page(path: String): String {
        val q = query(path)
        val limit = (q["limit"]?.toIntOrNull() ?: DEFAULT_LIMIT).coerceIn(1, MAX_LIMIT)
        val onlyUnread = q["oqilmagan"] == "1"
        val before = q["keyin_id"]?.toLongOrNull()
        val items = rows.asSequence().filter { (before == null || it.id < before) && (!onlyUnread || !it.oqildi) }.take(limit).toList()
        return buildJsonObject {
            put("ok", true)
            put("qatorlar", JsonArray(items.map { toJson(it) }))
            put("oqilmagan", unreadTotal)
        }.toString()
    }

    private fun toJson(r: Row): JsonObject = buildJsonObject {
        put("id", r.id); put("kompaniya_id", 1); put("mavzu", r.mavzu); put("sarlavha_kalit", "bildirishnoma." + r.mavzu)
        put("parametrlar", buildJsonObject {
            r.obyektId?.let { put("obyekt_id", it) }; r.zanjirId?.let { put("zanjir_id", it) }; r.xatId?.let { put("xat_id", it) }
        })
        put("havola", JsonNull)
        put("oqildi", if (r.oqildi) JsonPrimitive(r.yaratildi.plusSeconds(1800).toString()) else JsonNull)
        put("yaratildi", r.yaratildi.toString())
    }
}
