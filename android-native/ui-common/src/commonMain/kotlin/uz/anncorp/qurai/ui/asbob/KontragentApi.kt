package uz.anncorp.qurai.ui.asbob

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.out
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * «Kontragentlar» — the company's own address book and the companies it is linked with on the platform. Same calls as the site page:
 *   /api/sb      jadval=t2_kontragent_royxat           (frontend/src/api/t2-kontragent.ts)
 *   /api/sb-yoz  amal=kontragent_saqla                 (the server updates the record that has the same STIR, otherwise adds one)
 *   /api/tomon   GET bolim=aloqalar                    (frontend/src/api/t2-tomon.ts)
 */

/** [mavqe] is the role code; [qqs] null = not stated. */
data class KgKontragent(
    val id: Long, val nom: String, val inn: String?, val rahbar: String?, val manzil: String?, val mfo: String?, val hisobRaqam: String?, val qqs: Boolean?, val mavqe: String?,
)

data class KgAloqa(
    val id: Long, val holat: String, val turi: String?, val menTaklifQildim: Boolean, val menRol: String?, val qarshiRol: String?, val qarshiNom: String, val qarshiInn: String?, val kodKutilmoqda: Boolean,
    val taklifVaqti: String?, val javobVaqti: String?, val yopishSababi: String?, val izoh: String?, val bergan: Long?, val olgan: Long?, val kelganOchiq: Long?, val yuborilganOchiq: Long?,
)

/** Starts as the site's empty form. When editing, an unstated role or QQS stays unstated. */
data class KgForma(
    val inn: String = "", val nom: String = "", val rahbar: String = "", val manzil: String = "", val mfo: String = "", val hisobRaqam: String = "", val qqs: Boolean? = false, val mavqe: String = "subpudratchi",
) {
    /** The server refuses a STIR that is not nine digits; an empty one is allowed. */
    val innYaroqli get() = inn.isEmpty() || inn.length == 9
}

class KontragentApi(private val tr: KTransport, val kompaniyaId: Long) {
    fun royxatBody(): JsonObject = buildJsonObject {
        put("jadval", "t2_kontragent_royxat"); put("filtr", "kompaniya_id=eq.$kompaniyaId"); put("tartib", "nom.asc"); put("limit", 1000)
    }

    suspend fun royxat(): KOut<List<KgKontragent>> = tr.call("/api/sb", "POST", royxatBody()).out { o ->
        (o["qatorlar"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KgKontragent(
                r["id"].lng() ?: return@mapNotNull null, r["nom"].str().orEmpty(), r["inn"].str(), r["rahbar"].str(), r["manzil"].str(), r["mfo"].str(), r["hisob_raqam"].str(), r["qqs_tolovchi"].bool(),
                r["mavqe"].str(),
            )
        }
    }

    suspend fun aloqalar(): KOut<List<KgAloqa>> = tr.call("/api/tomon?bolim=aloqalar&kompaniya_id=$kompaniyaId", "GET", null).out { o ->
        (o["natija"].arr() ?: return@out null).mapNotNull { e ->
            val r = e.obj() ?: return@mapNotNull null
            KgAloqa(
                r["id"].lng() ?: return@mapNotNull null, r["holat"].str().orEmpty(), r["turi"].str(), r["men_taklif_qildim"].bool() == true, r["men_rol"].str(), r["qarshi_rol"].str(),
                r["qarshi_nom"].str() ?: "—", r["qarshi_inn"].str(), r["kod_kutilmoqda"].bool() == true, r["taklif_vaqti"].str(), r["javob_vaqti"].str(), r["yopish_sababi"].str(), r["izoh"].str(),
                r["berilgan_grant_soni"].lng(), r["olingan_grant_soni"].lng(), r["kelgan_ochiq_taqdim"].lng(), r["yuborilgan_ochiq_taqdim"].lng(),
            )
        }
    }

    fun saqlaBody(f: KgForma): JsonObject = buildJsonObject {
        put("amal", "kontragent_saqla"); put("kompaniya_id", kompaniyaId); if (f.inn.isNotEmpty()) put("inn", f.inn)
        put("nom", f.nom.trim()); put("rahbar", f.rahbar.trim()); put("manzil", f.manzil.trim()); put("mfo", f.mfo); put("hisob_raqam", f.hisobRaqam); put("qqs_tolovchi", f.qqs); put("mavqe", f.mavqe)
    }

    suspend fun saqla(f: KgForma): KOut<Unit> = tr.call("/api/sb-yoz", "POST", saqlaBody(f)).out { Unit }

    companion object {
        /** Site `taklifQoyish` (lib/kontragent-taklif.ts), own list only: a typed value is never overwritten. */
        fun toldir(f: KgForma, mavjud: KgKontragent?): KgForma = if (mavjud == null) f else f.copy(
            nom = f.nom.ifBlank { mavjud.nom }, rahbar = f.rahbar.ifBlank { mavjud.rahbar.orEmpty() }, manzil = f.manzil.ifBlank { mavjud.manzil.orEmpty() },
            mfo = f.mfo.ifBlank { mavjud.mfo.orEmpty() }, hisobRaqam = f.hisobRaqam.ifBlank { mavjud.hisobRaqam.orEmpty() },
        )

        fun forma(k: KgKontragent): KgForma =
            KgForma(k.inn.orEmpty(), k.nom, k.rahbar.orEmpty(), k.manzil.orEmpty(), k.mfo.orEmpty(), k.hisobRaqam.orEmpty(), k.qqs, k.mavqe.orEmpty())
    }
}
