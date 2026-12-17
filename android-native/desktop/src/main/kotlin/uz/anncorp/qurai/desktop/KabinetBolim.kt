package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.kabinet.KabCtx
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KabinetEkrani
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import java.util.UUID

/**
 * Bitim kabinetlari (subpudratchi, subpudrat, yetkazuvchi, tender, tender-ochiq) Windows'da o'z ekranida: ui-common `KabinetEkrani` (Android bilan bir xil kod).
 * O'qish va yozish ilovaning mavjud BFF yo'li orqali, saytdagi so'rov tanalari bilan; yozish faqat onlayn (oflayn = aniq xabar, kiritilgan ma'lumot saqlanadi).
 * Step-up (STEP_UP_KERAK) ApiClient'ning mavjud tasdig'i orqali. Faqat saytning o'zi ham alohida sahifada qiladigan og'ir qadamlar (smeta daraxtidan topshiriq,
 * tenderni tahrirlash/ball bilan baholash, bayonnoma Excel) bitta «saytda» tugmasi (imzolangan veb).
 */
@Composable
fun KabinetBolim(sv: Services, place: Workplace?, tick: Int, kod: String) {
    val lang = I18n.lang
    val scope = rememberCoroutineScope()
    if (place == null) { QLoading(); return }
    val ctx = remember(place.companyId, lang, sv) {
        val tr = KTransport { path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        KabCtx(
            api = KabinetApi(tr, place.companyId) { UUID.randomUUID().toString() },
            t = { SiteI18n.t(it, lang) }, nowEpochDay = { System.currentTimeMillis() / 86_400_000L }, newOp = { UUID.randomUUID().toString() },
            openWeb = { sahifa -> QobiqBitim.kabinetlar().firstOrNull { it.kod == sahifa }?.let { k -> scope.launch { openWebSigned(sv, QobiqBitim.biletYol(k), QobiqBitim.vebYol(k)) } } },
        )
    }
    val nom = QobiqBitim.kabinetlar().firstOrNull { it.kod == kod }?.nom ?: kod
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(SiteI18n.t(nom, lang), style = Q.type.titleLarge, color = Q.colors.text)
        key(kod, tick, place.companyId) { KabinetEkrani(kod, ctx) }
    }
}
