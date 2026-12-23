package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.isBossRole
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str

/** The views of the «Nazorat» screen. [rahbar] = shown to director roles only (the server still checks permission and membership). */
enum class NazoratTuri(val nom: String, val rahbar: Boolean) {
    PUL("Pul qayerda qotib qolgan", true),
    ZARAR("Qaysi obyekt zarar qilyapti", true),
    KECHIKISH("Kim kechiktiryapti", true),
    MATERIAL("Material: smeta va haqiqat", true),
    TAMINOT("Ta’minot nazorati", true),
    OY("Bu oy nima kerak", true),
    IMZOLARIM("Imzolarim", false),
    IMZO_NAZORAT("Imzo nazorati", true),
    ;

    companion object {
        fun korinadigan(role: String?): List<NazoratTuri> = entries.filter { !it.rahbar || isBossRole(role) }
    }
}

/** Site page where a missing receipt price is entered. */
const val TAMINOT_NAZORAT_YOL = "/admin/taminot-nazorat"

sealed interface NJavob {
    data class Ok(val v: NKorinish) : NJavob
    /** [matn] is ready to show; [yoqilmagan] = the server has no such function yet (not a failure the user can retry away). */
    data class Xato(val matn: String, val yoqilmagan: Boolean = false) : NJavob
}

private class SorovXato(val j: NJavob.Xato) : Exception()

/**
 * Reads exactly what the site reads: POST /api/kesh (`t2_kesh_pul_*`), GET /api/imzo, GET /api/kutilmoqda. Read-only.
 * A missing server function, an old device gateway or a half answer never becomes an empty «all fine» view.
 */
class NazoratManba(private val api: BffApi, private val t: NMatn, private val bugun: () -> String) {

    suspend fun ol(turi: NazoratTuri, kompaniyaId: Long): NJavob = try {
        NJavob.Ok(
            when (turi) {
                NazoratTuri.PUL -> qotganKorinish(t, kesh("t2_kesh_pul_qotgan_v1", kompaniyaId), bugun())
                NazoratTuri.ZARAR -> zararKorinish(t, kesh("t2_kesh_pul_zarar_v1", kompaniyaId))
                NazoratTuri.KECHIKISH -> kechikishKorinish(t, kesh("t2_kesh_pul_kechikish_v1", kompaniyaId))
                NazoratTuri.MATERIAL -> materialKorinish(t, kesh("t2_kesh_pul_material_farq_v1", kompaniyaId))
                NazoratTuri.TAMINOT -> taminot(kompaniyaId)
                NazoratTuri.OY -> oy(kompaniyaId)
                NazoratTuri.IMZOLARIM -> imzolarim(kompaniyaId)
                NazoratTuri.IMZO_NAZORAT -> imzoNazoratKorinish(t, get("/api/imzo?amal=nazorat&kompaniya_id=$kompaniyaId"))
            },
        )
    } catch (e: SorovXato) {
        e.j
    } catch (e: ShaklXato) {
        NJavob.Xato(t("Server javobi kutilgan shaklda emas."))
    }

    private suspend fun taminot(kid: Long): NKorinish {
        val x = kesh("t2_kesh_pul_taminot_v1", kid) { put("davr", TAMINOT_DAVR); put("limit", TAMINOT_LIMIT) }
        // The closed F-2 check needs one more permission; without it the rest is still shown and the section says it was not checked.
        val yopilgan = try { kesh("t2_kesh_pul_yopilgan_narx_v1", kid) } catch (e: SorovXato) { null }
        return taminotKorinish(t, x, yopilgan)
    }

    private suspend fun oy(kid: Long): NKorinish {
        // The server gives as many schedules as it managed in one call and caches them: continue while the remainder shrinks (like the site).
        var g = kesh("t2_kesh_pul_grafik_v1", kid)
        var qolgan = g.obj()?.get("qolgan_soni").num() ?: throw ShaklXato()
        while (qolgan > 0) {
            val y = kesh("t2_kesh_pul_grafik_v1", kid)
            val yq = y.obj()?.get("qolgan_soni").num() ?: throw ShaklXato()
            g = y
            if (yq >= qolgan) break
            qolgan = yq
        }
        val u = oyUlushlari(g, bugun())
        val x = kesh("t2_kesh_pul_oy_kerak_v1", kid) {
            putJsonObject("ulush") { u.ulush.forEach { (k, v) -> put(k, v) } }
            putJsonArray("kech") { u.kech.forEach { add(it) } }
        }
        // The customer debt is a second read; without it the sentence says «unknown», the needs are still shown.
        val qotgan = try { kesh("t2_kesh_pul_qotgan_v1", kid) } catch (e: SorovXato) { null }
        return oyKorinish(t, x, u, qotgan)
    }

    private suspend fun imzolarim(kid: Long): NKorinish {
        var xato: NJavob.Xato? = null
        suspend fun urin(path: String): JsonElement? = try { get(path) } catch (e: SorovXato) { xato = e.j; null }
        val k = urin("/api/kutilmoqda?kompaniya_id=$kid&limit=100")
        val m = urin("/api/imzo?amal=mening")
        if (k == null && m == null) throw SorovXato(xato ?: NJavob.Xato(t("Server javobi kutilgan shaklda emas.")))
        return imzolarimKorinish(t, k, m)
    }

    private suspend fun kesh(rpc: String, kid: Long, qosh: kotlinx.serialization.json.JsonObjectBuilder.() -> Unit = {}): JsonElement? {
        val r = api.bff("/api/kesh", "POST", buildJsonObject { put("rpc", rpc); put("kompaniya_id", kid); qosh() })
        val body = tekshir(r.status, r.code, r.body)
        return body?.get("natija")
    }

    private suspend fun get(path: String): JsonElement? {
        val r = api.bff(path)
        return tekshir(r.status, r.code, r.body)
    }

    private fun tekshir(status: Int, code: String?, body: JsonElement?): JsonObject? {
        val o = body.obj()
        val ok = (o?.get("ok") as? JsonPrimitive)?.content == "true"
        if (status in 200..299 && ok) return o
        val kod = code ?: o?.get("code").str()
        throw SorovXato(
            when {
                status == 0 -> NJavob.Xato(t("Internet yo‘q — qayta urinib ko‘ring."))
                kod == "FUNKSIYA_YOQ" || kod == "SERVER_YANGILANMAGAN" || kod == "RPC_OCHIQ_EMAS" || kod == "TARGET_INVALID" || status == 501 ->
                    NJavob.Xato(t("Bu bo‘lim serverda hali yoqilmagan."), yoqilmagan = true)
                status == 401 -> NJavob.Xato(t("Sessiya tugagan. Qaytadan kiring."))
                status == 403 || kod == "RUXSAT_YOQ" -> NJavob.Xato(t("Bu bo‘limni ko‘rish uchun ruxsatingiz yo‘q."))
                status == 429 -> NJavob.Xato(t("Juda ko‘p urinish. Birozdan so‘ng qayta urinib ko‘ring."))
                status == 504 -> NJavob.Xato(t("Hisob uzoq davom etdi. Birozdan so‘ng qayta urinib ko‘ring."))
                else -> NJavob.Xato(t("Hisobni o‘qib bo‘lmadi."))
            },
        )
    }
}
