package uz.anncorp.smeta.feature.ombor

import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.math.BigDecimal
import java.math.RoundingMode

/*
 * Receipt entry with the supplier's document. Same command as the site and Android (/api/ombor-buyruq amal=yoz). The server owns the
 * VAT rule: «QQS bilan» travels as narx_rejim=bilan (the server derives the QQS-free price and marks it estimated); «noma'lum» is sent as
 * unknown, never guessed. The only client arithmetic is unit price <-> line total of what the user typed.
 */

enum class QqsHolat { BILAN, SIZ, NOMALUM }

private fun dec(s: String): BigDecimal? = numberOf(s)?.takeIf { it.isFinite() && it > 0 }?.let { BigDecimal.valueOf(it) }
private fun plain(b: BigDecimal): String = b.stripTrailingZeros().toPlainString()

/** total / qty with 6 decimals (so unit x qty gives the typed total back); null when either is not a positive number. */
fun birlikNarxi(jami: String, miqdor: String): String? {
    val t = dec(jami) ?: return null
    val q = dec(miqdor) ?: return null
    return plain(t.divide(q, 6, RoundingMode.HALF_UP)).takeIf { BigDecimal(it).signum() > 0 }
}

/** unit x qty, shown next to the form; null when either is not a positive number. */
fun jamiNarx(birlik: String, miqdor: String): String? {
    val p = dec(birlik) ?: return null
    val q = dec(miqdor) ?: return null
    return plain((p * q).setScale(2, RoundingMode.HALF_UP))
}

data class KirimHujjatForma(
    val nomi: String, val birligi: String, val miqdor: String,
    /** Per unit, already resolved from a typed total; empty = receipt without a price. */
    val narxBirlik: String, val qqs: QqsHolat, val sana: String, val yetkazuvchi: String,
    val hujjatRaqami: String, val hujjatSanasi: String,
)

/** The supplier document date has no column on the server: it goes into the note, the number into `sf`. */
fun kirimHujjatBody(companyId: Long, skladId: Long, f: KirimHujjatForma, operationId: String): JsonObject = buildJsonObject {
    put("amal", "yoz"); put("kompaniya_id", companyId); put("sklad_id", skladId); put("operatsiya", "prixod")
    put("nomi", f.nomi.trim()); put("birligi", f.birligi.trim()); put("miqdor", f.miqdor.trim().replace(',', '.'))
    put("sana", f.sana)
    if (f.narxBirlik.isNotBlank()) {
        put("narx", f.narxBirlik.trim().replace(',', '.'))
        when (f.qqs) {
            QqsHolat.BILAN -> put("narx_rejim", "bilan")
            QqsHolat.SIZ -> put("nds_holati", "nds_siz")
            QqsHolat.NOMALUM -> put("nds_holati", "nomalum")
        }
    }
    if (f.yetkazuvchi.isNotBlank()) put("kontragent", f.yetkazuvchi.trim())
    if (f.hujjatRaqami.isNotBlank()) put("sf", f.hujjatRaqami.trim().take(200))
    if (f.hujjatSanasi.isNotBlank()) put("izoh", "Hujjat sanasi: ${f.hujjatSanasi}")
    put("operation_id", operationId)
}
