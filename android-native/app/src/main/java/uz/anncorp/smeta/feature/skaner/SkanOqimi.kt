package uz.anncorp.smeta.feature.skaner

import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.suhbat.RoyxatJavob

/*
 * The decisions of the scanner screen without Android types, so they are unit tested; [SkanViewModel] only wires them.
 * The «Nima qilamiz?» candidates (`skanNomzodlari`) live in :shared, the Windows scanner uses the same function.
 */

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
