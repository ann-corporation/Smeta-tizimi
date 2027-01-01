package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uz.anncorp.qurai.ui.asbob.AObyekt
import uz.anncorp.qurai.ui.asbob.AjratishEkran
import uz.anncorp.qurai.ui.asbob.AsbobCtx
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.kabinet.KABINET_NATIV
import uz.anncorp.qurai.ui.kabinet.KabCtx
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KabinetEkran
import uz.anncorp.qurai.ui.kabinet.KabinetEkrani
import uz.anncorp.qurai.ui.kabinet.KbContext
import uz.anncorp.qurai.ui.kabinet.KbFayl
import uz.anncorp.qurai.ui.kompaniya.KEskiQator
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.EvidenceUploader
import uz.anncorp.smeta.core.data.UPLOAD_MAX_BYTES
import uz.anncorp.smeta.core.data.UploadResult
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBitim
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import java.time.LocalDate
import java.util.UUID

/** Windows `Mod.id` -> sayt sahifa kaliti (`QobiqIlova.ILOVA_ID` teskarisi). */
fun kabinetKodi(modId: String): String = QobiqIlova.ILOVA_ID.entries.firstOrNull { it.value == modId && it.key in uz.anncorp.qurai.ui.kabinet.KB_KODLAR }?.key ?: modId

/**
 * Bitim kabinetlarining yagona kirish nuqtasi (QobiqIlova.BITIM_KABINET_IDLARI, hammasi Windows `Mod`): [KABINET_NATIV] dagilar (subpudratchi, subpudrat, yetkazuvchi,
 * tender, tender-ochiq) -> [SavdoKabinet]; qolganlari (nazorat, tekshiruv, jurnal, zakazchik, laboratoriya) -> [NazoratKabinet].
 */
@Composable
fun KabinetBolim(sv: Services, place: Workplace?, tick: Int, modId: String) {
    if (place == null) { QLoading(); return }
    if (modId in KABINET_NATIV) SavdoKabinet(sv, place, tick, modId) else NazoratKabinet(sv, place, kabinetKodi(modId))
}

/**
 * Bitim kabinetlari (texnik nazorat, tekshiruv, jurnal, buyurtmachi, laboratoriya): Android bilan BIR XIL ekranlar (ui-common `KabinetEkran`).
 * Barcha chaqiruvlar mavjud BFF yo'li orqali, saytdagi tanalar bilan; yozish faqat onlayn. Faqat saytda qoladigan amallar (Excel jurnal, nazoratchi tayinlash,
 * yangi sinov so'rovi) bitta «saytda» tugmasi bilan imzolangan sahifani ochadi.
 */
/** Windows: FileDialog + sayt bilan bir xil yuklash yo'li (`EvidenceUploader.uploadTyped`, `turi` chaqiruvchidan). Kamera yo'q (fayl tanlagich). */
internal fun windowsKbFayl(sv: Services, companyId: Long, lang: String): KbFayl {
    val up = EvidenceUploader(sv.api)
    return KbFayl { obyektId, turi, _ ->
        val f = pickFile(SiteI18n.t("Fayl tanlang", lang)) ?: return@KbFayl null
        val bytes = withContext(Dispatchers.IO) { runCatching { if (f.length() > UPLOAD_MAX_BYTES) null else f.readBytes() }.getOrNull() }
            ?: return@KbFayl KOut.Fail(KFail.OTHER, null, "Faylni o'qib bo'lmadi yoki 12 MB dan katta.")
        when (val r = up.uploadTyped(companyId, obyektId, turi, f.name, bytes)) {
            is UploadResult.Done -> KOut.Ok(r.documentId)
            is UploadResult.Error -> KOut.Fail(KFail.OTHER, null, r.message)
        }
    }
}

@Composable
private fun NazoratKabinet(sv: Services, place: Workplace, kod: String) {
    val lang = I18n.lang
    val scope = rememberCoroutineScope()
    var eski by remember(place.companyId) { mutableStateOf<Long?>(null) }
    val oqish = remember(place.companyId, sv) { keshliTransport(sv, place.companyId) { eski = it } }
    val ctx = remember(place.companyId, lang, sv) {
        val tr = KTransport { path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        val fayl = windowsKbFayl(sv, place.companyId, lang)
        KbContext(
            api = KabinetApi(oqish, place.companyId) { UUID.randomUUID().toString() },
            t = { SiteI18n.t(it, lang) }, bugun = { LocalDate.now().toString() }, fayl = fayl,
            openWeb = { k -> scope.launch { openWebSigned(sv, QobiqIlova.biletYol(k), QobiqIlova.vebYol(k)) } },
            // Excel jurnal / oylik hisobot: native (token tasdig'i -> yechish -> saqlash oynasi -> Disk).
            hujjat = uz.anncorp.qurai.ui.kadr.KadrHujjat.yarat(tr, place.companyId, { UUID.randomUUID().toString() }, DesktopHujjatPlatforma(sv.api)),
            kompaniyaNom = place.nom, tr = oqish,
        )
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        KEskiQator(eski, ctx.t)
        key(kod, place.companyId) { KabinetEkran(kod, ctx) }
    }
}

/**
 * Bitim kabinetlari (subpudratchi, subpudrat, yetkazuvchi, tender, tender-ochiq) Windows'da o'z ekranida: ui-common `KabinetEkrani` (Android bilan bir xil kod).
 * O'qish va yozish ilovaning mavjud BFF yo'li orqali, saytdagi so'rov tanalari bilan; yozish faqat onlayn (oflayn = aniq xabar, kiritilgan ma'lumot saqlanadi).
 * Step-up (STEP_UP_KERAK) ApiClient'ning mavjud tasdig'i orqali. Faqat saytning o'zi ham alohida sahifada qiladigan og'ir qadamlar (smeta daraxtidan topshiriq,
 * tenderni tahrirlash/ball bilan baholash, bayonnoma Excel) bitta «saytda» tugmasi (imzolangan veb).
 */
@Composable
private fun SavdoKabinet(sv: Services, place: Workplace, tick: Int, kod: String) {
    val lang = I18n.lang
    val scope = rememberCoroutineScope()
    var eski by remember(place.companyId) { mutableStateOf<Long?>(null) }
    val oqish = remember(place.companyId, sv) { keshliTransport(sv, place.companyId) { eski = it } }
    val keng = Q.layout.wide
    val ctx = remember(place.companyId, lang, sv) {
        val tr = KTransport { path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        KabCtx(
            api = KabinetApi(oqish, place.companyId) { UUID.randomUUID().toString() },
            t = { SiteI18n.t(it, lang) }, nowEpochDay = { System.currentTimeMillis() / 86_400_000L }, newOp = { UUID.randomUUID().toString() },
            openWeb = { sahifa -> QobiqBitim.kabinetlar().firstOrNull { it.kod == sahifa }?.let { k -> scope.launch { openWebSigned(sv, QobiqBitim.biletYol(k), QobiqBitim.vebYol(k)) } } },
            hujjat = uz.anncorp.qurai.ui.kadr.KadrHujjat.yarat(tr, place.companyId, { UUID.randomUUID().toString() }, DesktopHujjatPlatforma(sv.api)),
        )
    }
    val nom = QobiqBitim.kabinetlar().firstOrNull { it.kod == kod }?.nom ?: kod
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(SiteI18n.t(nom, lang), style = Q.type.titleLarge, color = Q.colors.text)
        KEskiQator(eski, ctx.t)
        key(kod, tick, place.companyId) {
            KabinetEkrani(kod, ctx) { obyektlar, obyektId ->
                AjratishEkran(remember(obyektlar, obyektId, keng) {
                    AsbobCtx(
                        oqish, place.companyId, ctx.t, { LocalDate.now().toString() }, ctx.newOp, obyektlar.map { AObyekt(it.id, it.nom) }, obyektId, keng,
                        openWeb = { k -> scope.launch { openWebSigned(sv, QobiqIlova.biletYol(k), QobiqIlova.vebYol(k)) } },
                    )
                })
            }
        }
    }
}
