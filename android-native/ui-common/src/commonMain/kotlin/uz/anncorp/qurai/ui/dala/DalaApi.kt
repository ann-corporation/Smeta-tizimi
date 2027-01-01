package uz.anncorp.qurai.ui.dala

import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * F-2 row remarks, cash book, free questions and purchase thresholds. Only calls the device BFF already allows:
 *   /api/tomon     bolim=taqdimlar | taqdim | izohlar, amal=qator_izoh | qator_izoh_hal
 *   /api/sb        soro=bux_kassa_kitob_v1 | bux_kontragent_v1
 *   /api/sb-yoz    amal=bux_kassa_yoz_v1 (only after the person confirms)
 *   /api/ai-savol  { savol, kompaniya_id, til }
 *   /api/kompaniya-sozlama?kompaniya_id (read)
 */

data class DTaqdim(val id: Long, val aktId: Long, val raqam: String?, val obyekt: String?, val holat: String, val kimdan: String?, val aloqaId: Long?)
data class DQator(val aktQatorId: Long, val nom: String, val birlik: String?, val hajm: Double?, val izohOchiq: Long)
/** [versiya] = what the server compares when the remark is resolved or reopened; null = it did not say, so the action is not offered. */
data class DIzoh(
    val id: Long, val qatorId: Long, val otaId: Long?, val matn: String, val halQilingan: Boolean, val meniki: Boolean, val kim: String?, val versiya: Long? = null,
)

data class DOrder(val id: Long, val kirim: Boolean, val raqam: Long?, val sana: String, val summa: Double, val hisob: String, val asos: String?, val kontragent: String?, val bekor: Boolean)
data class DKitob(val hisob: String, val yopilish: Double?, val orderlar: List<DOrder>)

/** Open balance of one counterparty on one account (web `kassaTaraflari`): [qarz] is null when nothing is open. */
data class DTaraf(val id: Long, val nom: String, val qarz: Double?)

data class DKassaYozuv(val kirim: Boolean, val sana: String, val summa: Double, val qarshi: String, val kontragentId: Long?, val asos: String)

sealed interface DKassaNatija {
    data class Yozildi(val id: Long?, val yopiqDavr: Boolean) : DKassaNatija
    /** The server asks the person to confirm (duplicate, bank going negative); nothing was written. */
    data class Tasdiq(val matn: String) : DKassaNatija
    data class Rad(val matn: String) : DKassaNatija
}

data class DChegara(val narxFoiz: Double?, val miqdorFoiz: Double?)

data class DTomon(val id: Long, val nom: String)
data class DSverkaQator(val holat: String, val hujjat: String?, val sana: String?, val bizda: Double?, val ularda: Double?, val farq: Double?)
/** [holat] is `mos` | `farq` | `tekshirib_bolmadi`; null when the server did not say. */
data class DSverka(val holat: String?, val bizda: Double?, val ularda: Double?, val farq: Double?, val ogohlantirish: List<String>, val qatorlar: List<DSverkaQator>)

class DalaApi(private val tr: KTransport, val kompaniyaId: Long, private val newOp: () -> String) {
    private fun tomonPath(bolim: String, q: String = "") = "/api/tomon?bolim=$bolim&kompaniya_id=$kompaniyaId$q"

    // ---------------- F-2 remarks

    suspend fun taqdimlar(): KOut<List<DTaqdim>> = tr.call(tomonPath("taqdimlar", "&limit=100"), "GET", null).out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            if (r["manba_jadval"].str()?.let { it != "t2_akt" } == true) return@mapNotNull null
            DTaqdim(
                r["id"].lng() ?: return@mapNotNull null, r["manba_id"].lng() ?: return@mapNotNull null, r["raqam"].str(), r["obyekt_nom"].str(),
                r["holat"].str().orEmpty(), r["qarshi_nom"].str(), r["aloqa_id"].lng(),
            )
        }
    }

    suspend fun qatorlar(taqdimId: Long): KOut<List<DQator>> = tr.call(tomonPath("taqdim", "&taqdim_id=$taqdimId"), "GET", null).out { o ->
        val p = o["natija"].obj() ?: o
        (p["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            DQator(r["akt_qator_id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["birlik"].str(), r["hajm"].dbl(), r["izoh_ochiq"].lng() ?: 0L)
        }
    }

    suspend fun izohlar(t: DTaqdim): KOut<List<DIzoh>> =
        tr.call(tomonPath("izohlar", "&akt_id=${t.aktId}" + (t.aloqaId?.let { "&aloqa_id=$it" } ?: "")), "GET", null).out { o ->
            val p = o["natija"].obj() ?: o
            (p["izohlar"].arr() ?: return@out null).mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                DIzoh(
                    r["id"].lng() ?: return@mapNotNull null, r["manba_id"].lng() ?: return@mapNotNull null, r["ota_izoh_id"].lng(), r["matn"].str().orEmpty(),
                    r["holat"].str() == "hal_qilingan", r["meniki"].bool() == true, r["kompaniya_nom"].str(), r["versiya"].lng(),
                )
            }
        }

    fun izohBody(aloqaId: Long?, aktQatorId: Long, matn: String, otaId: Long?, opId: String): JsonObject = buildJsonObject {
        put("amal", "qator_izoh"); put("kompaniya_id", kompaniyaId); put("aloqa_id", aloqaId); put("manba_jadval", "t2_akt_qator")
        put("manba_id", aktQatorId); put("matn", matn.trim()); put("ota_izoh_id", otaId); put("operation_id", opId)
    }

    suspend fun izohYoz(aloqaId: Long?, aktQatorId: Long, matn: String, otaId: Long?, opId: String = newOp()): KOut<Unit> =
        tr.call("/api/tomon", "POST", izohBody(aloqaId, aktQatorId, matn, otaId, opId)).out { Unit }

    fun izohHalBody(izohId: Long, versiya: Long, hal: Boolean, opId: String): JsonObject = buildJsonObject {
        put("amal", "qator_izoh_hal"); put("kompaniya_id", kompaniyaId); put("izoh_id", izohId); put("versiya", versiya); put("hal", hal); put("operation_id", opId)
    }

    /** [hal] = true: resolved, false: open again. A stale [versiya] is refused (`VERSIYA_ESKI`), so a repeated press never toggles twice. */
    suspend fun izohHal(izohId: Long, versiya: Long, hal: Boolean, opId: String = newOp()): KOut<Unit> =
        tr.call("/api/tomon", "POST", izohHalBody(izohId, versiya, hal, opId)).out { Unit }

    // ---------------- cash

    fun kitobBody(dan: String, gacha: String): JsonObject = buildJsonObject {
        put("soro", "bux_kassa_kitob_v1"); put("kompaniya_id", kompaniyaId); put("dan", dan); put("gacha", gacha)
    }

    suspend fun kitob(dan: String, gacha: String): KOut<DKitob> = tr.call("/api/sb", "POST", kitobBody(dan, gacha)).out { o ->
        val p = o["natija"].obj() ?: return@out null
        DKitob(
            p["kassa_hisob"].str().orEmpty(), p["yopilish"].dbl(),
            (p["orderlar"].arr() ?: return@out null).mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                DOrder(
                    r["id"].lng() ?: return@mapNotNull null, r["tur"].str() == "kirim", r["raqam"].lng(), r["sana"].str().orEmpty(), r["summa"].dbl() ?: return@mapNotNull null,
                    r["qarshi_hisob"].str().orEmpty(), r["asos"].str(), r["kontragent"].str(), r["holat"].str() == "bekor",
                )
            },
        )
    }

    fun kontragentBody(dan: String, gacha: String): JsonObject = buildJsonObject {
        put("soro", "bux_kontragent_v1"); put("kompaniya_id", kompaniyaId); put("dan", dan); put("gacha", gacha)
    }

    /** Suggestions: for money in, who owes us on [qarshi]; for money out, whom we owe. */
    suspend fun taraflar(dan: String, gacha: String, kirim: Boolean, qarshi: String): KOut<List<DTaraf>> =
        tr.call("/api/sb", "POST", kontragentBody(dan, gacha)).out { o ->
            val q = o["natija"].obj()?.get("qatorlar").arr() ?: return@out null
            val nom = linkedMapOf<Long, String>()
            val qarz = mutableMapOf<Long, Double>()
            q.mapNotNull { it.obj() }.forEach { r ->
                val id = r["kontragent_id"].lng() ?: return@forEach
                if (id !in nom) nom[id] = r["kontragent"].str() ?: "#$id"
                if (r["kod"].str() != qarshi) return@forEach
                val y = r["yopilish"].dbl() ?: return@forEach
                val v = kotlin.math.round((if (kirim) y else -y) * 100) / 100
                if (v > 0) qarz[id] = v
            }
            nom.map { (id, n) -> DTaraf(id, n, qarz[id]) }.sortedWith(compareBy<DTaraf> { it.qarz == null }.thenBy { it.nom })
        }

    fun kassaBody(y: DKassaYozuv, tasdiq: Boolean, opId: String): JsonObject = buildJsonObject {
        put("amal", "bux_kassa_yoz_v1"); put("kompaniya_id", kompaniyaId); put("tur", if (y.kirim) "kirim" else "chiqim"); put("sana", y.sana)
        put("summa", y.summa); put("qarshi", y.qarshi); put("kontragent_id", y.kontragentId); put("shartnoma_id", JsonNull); put("obyekt_id", JsonNull)
        put("asos", y.asos.trim()); put("operation_id", opId); if (tasdiq) put("tasdiq", true)
    }

    /** [opId] stays the same for one filled-in form, so a repeated press never writes twice. */
    suspend fun kassaYoz(y: DKassaYozuv, tasdiq: Boolean, opId: String): DKassaNatija {
        val r = tr.call("/api/sb-yoz", "POST", kassaBody(y, tasdiq, opId))
        val o = r.body.obj()
        if (r.status == 0) return DKassaNatija.Rad("Tarmoq yo‘q. Yozilgani noma’lum: kassa daftarini tekshiring.")
        if (o != null && r.ok && o["ok"].bool() == true) return DKassaNatija.Yozildi(o["id"].lng(), o["yopiq_davr_ogohlantirish"].bool() == true)
        return when (val kod = o?.get("code").str() ?: r.code) {
            "DUBLIKAT_OGOH" -> DKassaNatija.Tasdiq("Aynan shunday yozuv (sana, hisob, summa, kontragent) allaqachon bor. Ikkinchisi kerak bo‘lsagina saqlang.")
            "BANK_MANFIY_OGOH" -> DKassaNatija.Tasdiq("Bank qoldig‘i manfiyga tushadi. Baribir saqlansinmi?")
            "KASSA_MANFIY" -> DKassaNatija.Rad("Kassada mablag‘ yetmaydi. Summani kamaytiring yoki avval kirim orderini yozing.")
            "DALIL_KERAK" -> DKassaNatija.Rad("Izohga hujjat raqami yoki sababini yozing.")
            else -> DKassaNatija.Rad(o?.get("xabar").str() ?: o?.get("error").str() ?: kod ?: "Saqlanmadi.")
        }
    }

    // ---------------- free questions

    fun savolBody(savol: String, til: String): JsonObject = buildJsonObject { put("savol", savol); put("kompaniya_id", kompaniyaId); put("til", til) }

    suspend fun savol(savol: String, til: String): KOut<String> =
        tr.call("/api/ai-savol", "POST", savolBody(savol, til)).out { o -> o["javob"].str()?.replace("**", "") }

    // ---------------- reconciliation with a counterparty

    fun tomonlarBody(): JsonObject = buildJsonObject { put("soro", "bux_sverka_tomonlar_v1"); put("kompaniya_id", kompaniyaId) }

    suspend fun sverkaTomonlar(): KOut<List<DTomon>> = tr.call("/api/sb", "POST", tomonlarBody()).out { o ->
        (o["natija"].obj()?.get("tomonlar").arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            val id = r["kompaniya_id"].lng() ?: return@mapNotNull null
            DTomon(id, r["nom"].str() ?: "#$id")
        }
    }

    fun sverkaBody(qarshiId: Long, dan: String, gacha: String): JsonObject = buildJsonObject {
        put("soro", "bux_sverka_v1"); put("kompaniya_id", kompaniyaId); put("qarshi_kompaniya_id", qarshiId); put("dan", dan); put("gacha", gacha)
    }

    suspend fun sverka(qarshiId: Long, dan: String, gacha: String): KOut<DSverka> = tr.call("/api/sb", "POST", sverkaBody(qarshiId, dan, gacha)).out { o ->
        val p = o["natija"].obj() ?: return@out null
        DSverka(
            p["holat"].str(), p["yopilish_men"].dbl(), p["yopilish_ular"].dbl(), p["farq"].dbl(), p["ogohlantirish"].arr()?.mapNotNull { it.str() }.orEmpty(),
            (p["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
                val r = e.obj() ?: return@mapNotNull null
                DSverkaQator(r["holat"].str().orEmpty(), r["hujjat"].str(), r["a_sana"].str() ?: r["b_sana"].str(), r["a_summa"].dbl(), r["b_summa"].dbl(), r["farq"].dbl())
            },
        )
    }

    // ---------------- thresholds

    suspend fun chegara(): KOut<DChegara> = tr.call("/api/kompaniya-sozlama?kompaniya_id=$kompaniyaId", "GET", null).out { o ->
        val s = (o["sozlamalar"] ?: o["natija"].obj()?.get("sozlamalar")).obj() ?: return@out null
        val q = s["taminot.narx_chegara"].obj()?.get("qiymat").obj()
        DChegara(q?.get("narx_foiz").dbl()?.takeIf { it > 0 }, q?.get("miqdor_foiz").dbl()?.takeIf { it > 0 })
    }
}