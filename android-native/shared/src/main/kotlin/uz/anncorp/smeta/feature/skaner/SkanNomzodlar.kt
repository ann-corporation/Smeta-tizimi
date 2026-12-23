package uz.anncorp.smeta.feature.skaner

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.f2ListRequest
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.parseF2List
import uz.anncorp.smeta.core.data.parseSb
import uz.anncorp.smeta.core.data.shartnomaBogRequest
import uz.anncorp.smeta.core.data.shartnomaRequest
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.skaner.SkanNomzod
import uz.anncorp.smeta.feature.ombor.jurnalRequest
import uz.anncorp.smeta.feature.ombor.parseJurnal
import java.time.LocalDate

/* «Nima qilamiz?» of a scanned or picked document: one implementation for Android and Windows. */

/** Acts of the object that still have no file (same register view as the AOSR screen). */
private fun aosrSorov(companyId: Long, obyektId: Long) = buildJsonObject {
    put("jadval", "t2_aosr_reestr_v2"); put("filtr", "kompaniya_id=eq.$companyId&obyekt_id=eq.$obyektId"); put("tartib", "yaratildi.desc"); put("limit", 2000)
}

/** What may be waiting for a scan of this object. A read that fails (offline, no right) just adds nothing. */
suspend fun skanNomzodlari(api: BffApi, companyId: Long, obyektId: Long?, bugun: LocalDate): List<SkanNomzod> = coroutineScope {
    val aosr = async {
        if (obyektId == null) emptyList() else {
            val r = api.bff("/api/sb", "POST", aosrSorov(companyId, obyektId))
            parseSb(r.body.takeIf { r.ok })?.rows.orEmpty()
                .filter { (it["holat"].str() ?: "") != "bekor" && it["pdf_url"].str().isNullOrBlank() }
                .mapNotNull { x ->
                    val id = x["id"].num()?.toLong() ?: return@mapNotNull null
                    val raqam = x["raqam"].str().orEmpty()
                    val sana = x["sana"].str()?.take(10)
                    SkanNomzod(SkanManzil.AOSR, id, "№ $raqam · ${x["ish_nomi"].str().orEmpty()}".trim(), sana.orEmpty(), raqam = raqam, sana = sana)
                }
                .take(20)
        }
    }
    val f2 = async {
        if (obyektId == null) emptyList() else {
            val r = api.bff("/api/sb", "POST", f2ListRequest(obyektId))
            parseF2List(r.body.takeIf { r.ok }).orEmpty()
                .map { SkanNomzod(SkanManzil.F2, it.id, "Ф-2 ${it.raqam.orEmpty()}".trim(), it.oy.orEmpty().take(7), raqam = it.raqam) }.take(12)
        }
    }
    val kirim = async {
        if (obyektId == null) emptyList() else {
            val r = api.bff("/api/sb", "POST", jurnalRequest(companyId, obyektId))
            val chegara = bugun.minusDays(3).toString()
            parseJurnal(parseSb(r.body.takeIf { r.ok })?.rows.orEmpty())
                .filter { it.amal == "kirim" && it.holat != "storno" && (it.sana ?: "") >= chegara }
                // One delivery note has several material rows: one candidate per day and supplier.
                .groupBy { it.sana to it.postavshik.orEmpty() }
                .map { (_, g) ->
                    val a = g.first()
                    SkanNomzod(SkanManzil.KIRIM, a.id, a.postavshik?.takeIf { it.isNotBlank() } ?: a.nomi.orEmpty(),
                        "${a.sana.orEmpty()} · ${a.nomi.orEmpty()}" + if (g.size > 1) " +${g.size - 1}" else "", sana = a.sana, yetkazuvchi = a.postavshik)
                }
        }
    }
    val shartnoma = async {
        val r = api.bff("/api/sb", "POST", shartnomaRequest(companyId))
        val bog = if (obyektId == null) null else api.bff("/api/sb", "POST", shartnomaBogRequest(companyId))
        val bogli = parseSb(bog?.body.takeIf { bog?.ok == true })?.rows.orEmpty()
            .filter { it["obyekt_id"].num()?.toLong() == obyektId }.mapNotNull { it["shartnoma_id"].num()?.toLong() }.toSet()
        parseSb(r.body.takeIf { r.ok })?.rows.orEmpty().mapNotNull { x ->
            val id = x["id"].num()?.toLong() ?: return@mapNotNull null
            SkanNomzod(SkanManzil.SHARTNOMA, id, x["nom"].str() ?: x["raqam"].str().orEmpty(), x["raqam"].str().orEmpty(), raqam = x["raqam"].str())
        }.sortedByDescending { it.id in bogli }.take(if (bogli.isEmpty()) 5 else bogli.size.coerceAtMost(8))
    }
    aosr.await() + kirim.await() + f2.await() + shartnoma.await()
}

/** A pasted value: a whole verification link stays as it is, a bare document code becomes `<site>/tekshir/<code>`. */
fun qrKiritma(qiymat: String, base: String): String {
    val s = qiymat.trim()
    return if (Regex("[A-Za-z0-9_\\-]{4,80}").matches(s)) base.trimEnd('/') + "/tekshir/" + s else s
}
