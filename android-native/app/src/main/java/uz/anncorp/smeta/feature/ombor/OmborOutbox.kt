package uz.anncorp.smeta.feature.ombor

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.db.OutboxEntity

/**
 * Title of an outbox card. Fact writes keep showing the object name; warehouse writes show «Kirim: material — qty unit»
 * (the object name is added after it). Used by the shared OutboxScreen with a one-line call.
 */
@Composable
fun outboxTitle(e: OutboxEntity): String {
    if (e.kind == uz.anncorp.smeta.core.skaner.KIND_SKAN) {
        return stringResource(R.string.skan_outbox, uz.anncorp.smeta.core.skaner.skanIshOqi(e.payloadJson)?.nom.orEmpty()) + " - " + e.obyektNom
    }
    if (uz.anncorp.smeta.feature.zayavka.isZayavkaKind(e.kind)) {
        val p = runCatching { kotlinx.serialization.json.Json.parseToJsonElement(e.payloadJson) }.getOrNull() as? kotlinx.serialization.json.JsonObject
        val pl = p?.get("payload") as? kotlinx.serialization.json.JsonObject
        val item = (pl?.get("item_text") as? kotlinx.serialization.json.JsonPrimitive)?.content.orEmpty()
        val qty = (pl?.get("requested_qty") as? kotlinx.serialization.json.JsonPrimitive)?.content?.toDoubleOrNull()
        val unit = (pl?.get("unit") as? kotlinx.serialization.json.JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty()
        return stringResource(R.string.zay_outbox, item, uz.anncorp.smeta.feature.ombor.formatQty(qty), unit) + " - " + e.obyektNom
    }
    if (uz.anncorp.smeta.feature.m29.isM29Kind(e.kind)) {
        val s = uz.anncorp.smeta.feature.m29.summarizeM29(e.payloadJson)
        return stringResource(R.string.dl_m29_outbox, s?.davr.orEmpty(), s?.lineCount ?: 0) + " - " + e.obyektNom
    }
    if (uz.anncorp.smeta.feature.haydovchi.isYukKind(e.kind)) return stringResource(R.string.hd_outbox, uz.anncorp.smeta.feature.haydovchi.navbatdan(e.id, e.kind, e.payloadJson, e.state, e.lastError)?.bronId?.toString().orEmpty())
    if (uz.anncorp.smeta.feature.naryad.isNaryadKind(e.kind)) return stringResource(R.string.dl_nar_outbox, uz.anncorp.smeta.feature.naryad.summarizeReport(e.payloadJson).orEmpty()) + " - " + e.obyektNom
    if (e.kind == uz.anncorp.smeta.feature.quruvchi.KIND_KUNLIK) return uz.anncorp.smeta.core.i18n.SiteI18n.t("Kunlik hisobot", androidx.compose.ui.platform.LocalConfiguration.current.locales[0].language) + " - " + e.obyektNom
    val maydon = when {
        uz.anncorp.smeta.feature.naryad.isImzoKind(e.kind) -> "Naryad imzosi"
        e.kind == uz.anncorp.smeta.feature.hse.KIND_HODISA -> "Hodisa"
        e.kind == uz.anncorp.smeta.feature.hse.KIND_XAVF_JAVOB -> "Xavf xabariga javob"
        uz.anncorp.smeta.feature.omborasbob.isOmborAsbobKind(e.kind) -> if (uz.anncorp.smeta.feature.omborasbob.asbobNavbatdan(e.id, e.kind, e.payloadJson, e.state, e.info, e.lastError)?.harakat == "qaytarish") "Asbob qaytarish" else "Asbob berish"
        else -> null
    }
    if (maydon != null) return uz.anncorp.smeta.core.i18n.SiteI18n.t(maydon, androidx.compose.ui.platform.LocalConfiguration.current.locales[0].language) + " - " + e.obyektNom
    if (!isOmborKind(e.kind)) return e.obyektNom
    val s = summarizePayload(e.payloadJson) ?: return e.obyektNom
    val res = when (s.op) { "rasxod" -> R.string.ombor_outbox_rasxod; "berdim" -> R.string.ombor_outbox_berdim; else -> R.string.ombor_outbox_prixod }
    return stringResource(res, s.nomi, s.qty, s.unit) + " · " + e.obyektNom
}
