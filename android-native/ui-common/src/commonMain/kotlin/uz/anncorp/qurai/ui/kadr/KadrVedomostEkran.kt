package uz.anncorp.qurai.ui.kadr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.hujjat.HujjatNatija
import uz.anncorp.qurai.ui.hujjat.HujjatPlatforma
import uz.anncorp.qurai.ui.hujjat.HujjatToken
import uz.anncorp.qurai.ui.hujjat.HujjatTayyor
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.KompaniyaApi
import uz.anncorp.qurai.ui.kompaniya.pulMatn
import uz.anncorp.qurai.ui.theme.Q

/** Hujjat (xlsx) chiqarish uchun platforma + token oqimi + kompaniya dizayni manbai. Platforma tomonidan beriladi; null bo'lsa tugma saytga yo'naltiradi. */
class KadrHujjat(val token: HujjatToken, val platforma: HujjatPlatforma, private val dizaynManbai: suspend () -> JsonObject?) {
    /** Kompaniyaning `hujjat.dizayn` qiymati; o'qilmasa null (sukut dizayn bilan davom etadi, saytdagi kabi). */
    suspend fun dizayn(): JsonObject? = runCatching { dizaynManbai() }.getOrNull()

    companion object {
        fun yarat(tr: KTransport, kompaniyaId: Long, newOp: () -> String, platforma: HujjatPlatforma): KadrHujjat =
            KadrHujjat(HujjatToken(tr, kompaniyaId, newOp), platforma) { (KompaniyaApi(tr, kompaniyaId, newOp).sozlama() as? KOut.Ok)?.v?.dizayn }
    }
}

/** Token yechilganda ko'rsatiladigan matn (`tokenXato` ning ekvivalenti). */
internal fun hujjatXatoMatn(x: HujjatNatija.Xato, t: (String) -> String): String {
    if (x.yechilgan) {
        val s = x.saqlashXabari ?: t("Fayl saqlanmadi")
        return s + " — " + if (x.qaytarildi) t("token qaytarildi.") else t("tokenni hozir qaytarib bo‘lmadi; tizim qayta urinadi. Balansni tekshiring.")
    }
    if (x.code?.contains("TOKEN_YETMAYDI") == true || x.xabar?.contains("TOKEN_YETMAYDI") == true) {
        return t("Token yetmaydi: bu amalga {k} token kerak, hisobingizda {b} ta. Hisobni to‘ldirib, qayta bosing.")
            .replace("{k}", x.kerak?.let { pulMatn(it) } ?: "?").replace("{b}", x.balans?.let { pulMatn(it) } ?: "?")
    }
    return KOut.Fail(x.fail, x.code, x.xabar).kadrMatn(t)
}

private sealed interface VedomostHolat {
    data object Yasalmoqda : VedomostHolat
    data class Tasdiq(val tayyor: HujjatTayyor) : VedomostHolat
    data class Yechilmoqda(val tayyor: HujjatTayyor) : VedomostHolat
}

/** «Excel vedomost»: fayl yasaladi, narx ko'rsatiladi, tasdiqdan keyin token yechiladi va fayl saqlanadi. Yechish bo'lmasa fayl berilmaydi. */
@Composable
internal fun KadrVedomostTugma(ctx: KadrContext, h: KadrHujjat, oy: String, kpi: KadrKpi) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    var holat by remember { mutableStateOf<VedomostHolat?>(null) }
    var xabar by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    val band = holat != null

    fun tayyorla() {
        if (band) return
        holat = VedomostHolat.Yasalmoqda; xabar = null
        scope.launch {
            try {
                val tavsif = KadrVedomost.tavsif(kpi, ctx.kompaniyaNom, h.dizayn(), oy)
                val tay = h.token.tayyorla(h.platforma, tavsif, KadrVedomost.HUJJAT, KadrVedomost.sabab(oy), KadrVedomost.faylNomi(oy, KadrVedomost.tasdiqlangan(kpi)))
                holat = VedomostHolat.Tasdiq(tay)
            } catch (e: Exception) {
                holat = null; xabar = false to (e.message ?: t("Hujjatni yasab bo‘lmadi."))
            }
        }
    }

    fun tasdiqla(tay: HujjatTayyor) {
        holat = VedomostHolat.Yechilmoqda(tay); xabar = null
        scope.launch {
            val r = withContext(Dispatchers.Default) { h.token.bajar(tay) { x -> h.platforma.saqla(tay.faylNomi, x.bytes) } }
            holat = null
            xabar = when (r) {
                is HujjatNatija.Berildi -> true to (
                    if (r.bepulTakror) t("Bu hujjat avval to‘langan — qayta yuklash bepul.")
                    else t("{n} token yechildi ({k} ta hisoblangan katak).").replace("{n}", r.sarflandi.toString()).replace("{k}", r.yacheykalar.toString()) +
                        (if (r.netSom != null && r.qqsFoiz != null && r.jamiSom != null) " " + t("Narx: {net} so‘m + QQS {foiz}% = {jami} so‘m.").replace("{net}", pulMatn(r.netSom)).replace("{foiz}", pulMatn(r.qqsFoiz)).replace("{jami}", pulMatn(r.jamiSom)) else "")
                    )
                is HujjatNatija.Bekor -> false to (t("Fayl saqlanmadi.") + " " + if (r.qaytarildi) t("Token qaytarildi.") else t("Tokenni hozir qaytarib bo‘lmadi; tizim qayta urinadi. Balansni tekshiring."))
                is HujjatNatija.Xato -> false to hujjatXatoMatn(r, t)
            }
        }
    }

    QButton(t("Excel vedomost"), { tayyorla() }, kind = QButtonKind.Secondary, enabled = !band && kpi.qatorlar.isNotEmpty(), loading = holat is VedomostHolat.Yasalmoqda || holat is VedomostHolat.Yechilmoqda)
    xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }

    val tasdiq = holat as? VedomostHolat.Tasdiq
    if (tasdiq != null) {
        val tay = tasdiq.tayyor
        QDialog(
            t("Excel vedomost yuklab olinsinmi?"), { holat = null }, confirm = t("Tasdiqlash va yuklash"), dismissText = t("Bekor qilish"),
            onConfirm = { tasdiqla(tay) },
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(ctx.kompaniyaNom + " · " + oy, style = Q.type.bodyMedium, color = Q.colors.text)
                Text(tay.faylNomi, style = Q.type.bodySmall, color = Q.colors.text)
                Text(t("Hisoblangan kataklar: {n}").replace("{n}", tay.xlsx.yacheykalar.toString()), style = Q.type.bodyMedium, color = Q.colors.text)
                val n = tay.narx
                Text(
                    if (n != null) t("Narxi: {token} token (≈ {som} so‘m, QQS’siz)").replace("{token}", n.token.toString()).replace("{som}", pulMatn(n.som))
                    else t("Narx hozir noma’lum: yechimni server hisoblaydi."),
                    style = Q.type.titleSmall, color = Q.colors.text,
                )
                Text(t("Balans: {b} token").replace("{b}", tay.balans?.let { pulMatn(it) } ?: "—"), style = Q.type.bodySmall, color = Q.colors.text)
                if (n != null && tay.balans != null && tay.balans < n.token) QNote(t("Token yetmasligi mumkin: hisobni to‘ldiring."), tone = QTone.Warn)
                QHint(t("Tasdiqlasangiz token yechiladi, keyin fayl saqlanadi. Fayl saqlanmasa token qaytariladi. Shu mazmun avval to‘langan bo‘lsa — qayta yuklash bepul."))
            }
        }
    }
}

/** Platforma hujjat bermasa (yoki ruxsat yo'q) — eski yo'l: saytdagi tugma. */
@Composable
internal fun KadrVedomostSayt(ctx: KadrContext) {
    ctx.openWeb?.let { QButton(ctx.t("Excel vedomost (saytda)"), it, kind = QButtonKind.Ghost) }
}
