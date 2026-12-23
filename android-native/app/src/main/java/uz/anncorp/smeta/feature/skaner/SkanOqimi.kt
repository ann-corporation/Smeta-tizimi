package uz.anncorp.smeta.feature.skaner

import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import uz.anncorp.qurai.ui.aosr.AosrWire
import uz.anncorp.qurai.ui.aosr.parseAkt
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
import uz.anncorp.smeta.core.suhbat.RoyxatJavob
import uz.anncorp.smeta.feature.ombor.jurnalRequest
import uz.anncorp.smeta.feature.ombor.parseJurnal
import java.time.LocalDate

/* The decisions of the scanner screen without Android types, so they are unit tested; [SkanViewModel] only wires them. */

/** The object the scan goes to: the chosen one, else the last used one, else the first. */
fun <T> obyektTanlovi(royxat: List<T>, id: (T) -> Long, joriy: Long?, oxirgi: Long): T? {
    val kerak = joriy ?: oxirgi
    return royxat.firstOrNull { id(it) == kerak } ?: royxat.firstOrNull()
}

/** Only a contract may be sent without an object; nothing is sent twice while the first send is being prepared. */
fun yuborsaBoladi(band: Boolean, obyektBor: Boolean, manzil: SkanManzil): Boolean =
    !band && (obyektBor || manzil == SkanManzil.SHARTNOMA)

/** Conversations of this company and personal ones, named by group or by the other person. */
fun suhbatlar(royxat: RoyxatJavob, companyId: Long?): List<SkanSuhbat> =
    royxat.royxat.filter { it.kompaniyaId == null || it.kompaniyaId == companyId }.map { e ->
        SkanSuhbat(e.suhbat, e.nom ?: e.hamroh?.let { royxat.profillar[it.toString()]?.ism } ?: e.suhbat.take(8))
    }.take(20)

/** What may be waiting for a scan of this object. A read that fails (offline, no right) just adds nothing. */
suspend fun skanNomzodlari(api: BffApi, companyId: Long, obyektId: Long?, bugun: LocalDate): List<SkanNomzod> = coroutineScope {
    val aosr = async {
        if (obyektId == null) emptyList() else {
            val r = api.bff("/api/sb", "POST", AosrWire.reestr(companyId, obyektId))
            parseSb(r.body.takeIf { r.ok })?.rows.orEmpty().mapNotNull(::parseAkt)
                .filter { it.holat != "bekor" && it.pdfUrl == null }
                .map { SkanNomzod(SkanManzil.AOSR, it.id, "№ ${it.raqam} · ${it.ishNomi}".trim(), it.sana.orEmpty(), raqam = it.raqam, sana = it.sana) }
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
