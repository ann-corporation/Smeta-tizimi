package uz.anncorp.qurai.ui.hujjat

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
import uz.anncorp.qurai.ui.kadr.KadrHujjat
import uz.anncorp.qurai.ui.kadr.hujjatXatoMatn
import uz.anncorp.qurai.ui.kompaniya.pulMatn
import uz.anncorp.qurai.ui.theme.Q

/** Yasaladigan hujjatning tavsifi + token/Disk metasi. [tavsif] = `HujjatTavsif.hujjat(...)`. */
class HujjatSpec(val tavsif: JsonObject, val hujjat: String, val sabab: String, val faylNomi: String, val disk: HujjatDisk? = null)

/** Natija xabari (saytdagi `hujjatTokenBilan` toast matni bilan bir xil mazmun): (muvaffaqiyatmi, matn). */
internal fun hujjatNatijaMatn(r: HujjatNatija, t: (String) -> String): Pair<Boolean, String> = when (r) {
    is HujjatNatija.Berildi -> true to (
        (if (r.bepulTakror) t("Bu hujjat avval to‘langan — qayta yuklash bepul.")
        else t("{n} token yechildi ({k} ta hisoblangan katak).").replace("{n}", r.sarflandi.toString()).replace("{k}", r.yacheykalar.toString()) +
            (if (r.netSom != null && r.qqsFoiz != null && r.jamiSom != null) " " + t("Narx: {net} so‘m + QQS {foiz}% = {jami} so‘m.").replace("{net}", pulMatn(r.netSom)).replace("{foiz}", pulMatn(r.qqsFoiz)).replace("{jami}", pulMatn(r.jamiSom)) else "")) +
            (if (r.disk == false) " " + t("Hujjat Diskka saqlanmadi - qayta chiqaring yoki biroz kuting (tizim o‘zi qayta uradi).") else "")
        )
    is HujjatNatija.Bekor -> false to (t("Fayl saqlanmadi.") + " " + if (r.qaytarildi) t("Token qaytarildi.") else t("Tokenni hozir qaytarib bo‘lmadi; tizim qayta urinadi. Balansni tekshiring."))
    is HujjatNatija.Xato -> false to hujjatXatoMatn(r, t)
}

private sealed interface TugmaHolat {
    data object Yasalmoqda : TugmaHolat
    data class Tasdiq(val tayyor: HujjatTayyor) : TugmaHolat
    data class Yechilmoqda(val tayyor: HujjatTayyor) : TugmaHolat
}

/**
 * Har native hujjat tugmasi uchun BITTA oqim (saytdagi `hujjatTokenBilan` bilan bir xil): fayl yasaladi -> narx/balans ko'rsatiladi -> tasdiq -> token yechiladi ->
 * fayl saqlanadi (Windows: saqlash oynasi; Android: SAF) -> Diskka (bor bo'lsa). Yechish bo'lmasa fayl BERILMAYDI; fayl berilmasa token qaytariladi.
 * [yasa] tavsifni tuzadi (kompaniya dizayni berilgan); [tafsilot] — tasdiq oynasidagi qatorlar (kompaniya/davr...).
 */
@Composable
fun HujjatTugma(
    t: (String) -> String, kit: KadrHujjat, tugma: String, dialogSarlavha: String, tafsilot: List<String>, yasa: suspend (JsonObject?) -> HujjatSpec,
    enabled: Boolean = true, kind: QButtonKind = QButtonKind.Secondary,
) {
    val scope = rememberCoroutineScope()
    var holat by remember { mutableStateOf<TugmaHolat?>(null) }
    var xabar by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    val band = holat != null

    fun tayyorla() {
        if (band) return
        holat = TugmaHolat.Yasalmoqda; xabar = null
        scope.launch {
            try {
                val s = yasa(kit.dizayn())
                holat = TugmaHolat.Tasdiq(kit.token.tayyorla(kit.platforma, s.tavsif, s.hujjat, s.sabab, s.faylNomi, s.disk))
            } catch (e: Exception) {
                holat = null; xabar = false to (e.message ?: t("Hujjatni yasab bo‘lmadi."))
            }
        }
    }

    fun tasdiqla(tay: HujjatTayyor) {
        holat = TugmaHolat.Yechilmoqda(tay); xabar = null
        scope.launch {
            val r = withContext(Dispatchers.Default) { kit.token.bajar(tay) { x -> kit.platforma.saqla(tay.faylNomi, x.bytes) } }
            holat = null
            xabar = hujjatNatijaMatn(r, t)
        }
    }

    QButton(tugma, { tayyorla() }, kind = kind, enabled = enabled && !band, loading = holat is TugmaHolat.Yasalmoqda || holat is TugmaHolat.Yechilmoqda)
    xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }

    val tasdiq = holat as? TugmaHolat.Tasdiq
    if (tasdiq != null) {
        val tay = tasdiq.tayyor
        QDialog(dialogSarlavha, { holat = null }, confirm = t("Tasdiqlash va yuklash"), dismissText = t("Bekor qilish"), onConfirm = { tasdiqla(tay) }) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                tafsilot.forEach { Text(it, style = Q.type.bodyMedium, color = Q.colors.text) }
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
