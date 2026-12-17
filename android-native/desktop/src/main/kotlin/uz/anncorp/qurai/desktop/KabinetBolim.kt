package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KabinetEkran
import uz.anncorp.qurai.ui.kabinet.KbContext
import uz.anncorp.qurai.ui.kabinet.KbFayl
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.smeta.core.data.EvidenceUploader
import uz.anncorp.smeta.core.data.UPLOAD_MAX_BYTES
import uz.anncorp.smeta.core.data.UploadResult
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import java.time.LocalDate
import java.util.UUID

/** Windows `Mod.id` -> sayt sahifa kaliti (`QobiqIlova.ILOVA_ID` teskarisi). */
fun kabinetKodi(modId: String): String = QobiqIlova.ILOVA_ID.entries.firstOrNull { it.value == modId && it.key in uz.anncorp.qurai.ui.kabinet.KB_KODLAR }?.key ?: modId

/**
 * Bitim kabinetlari (texnik nazorat, tekshiruv, jurnal, buyurtmachi, laboratoriya): Android bilan BIR XIL ekranlar (ui-common `KabinetEkran`).
 * Barcha chaqiruvlar mavjud BFF yo'li orqali, saytdagi tanalar bilan; yozish faqat onlayn. Faqat saytda qoladigan amallar (Excel jurnal, nazoratchi tayinlash,
 * yangi sinov so'rovi) bitta «saytda» tugmasi bilan imzolangan sahifani ochadi.
 */
@Composable
fun KabinetBolim(sv: Services, place: Workplace, kod: String) {
    val lang = I18n.lang
    val scope = rememberCoroutineScope()
    val ctx = remember(place.companyId, lang, sv) {
        val tr = KTransport { path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        val up = EvidenceUploader(sv.api)
        val fayl = KbFayl { obyektId ->
            val f = pickFile(SiteI18n.t("Fayl tanlang", lang)) ?: return@KbFayl null
            val bytes = withContext(Dispatchers.IO) { runCatching { if (f.length() > UPLOAD_MAX_BYTES) null else f.readBytes() }.getOrNull() }
                ?: return@KbFayl KOut.Fail(KFail.OTHER, null, "Faylni o'qib bo'lmadi yoki 12 MB dan katta.")
            when (val r = up.uploadDocument(place.companyId, obyektId, f.name, bytes)) {
                is UploadResult.Done -> KOut.Ok(r.documentId)
                is UploadResult.Error -> KOut.Fail(KFail.OTHER, null, r.message)
            }
        }
        KbContext(
            api = KabinetApi(tr, place.companyId) { UUID.randomUUID().toString() },
            t = { SiteI18n.t(it, lang) }, bugun = { LocalDate.now().toString() }, fayl = fayl,
            openWeb = { k -> scope.launch { openWebSigned(sv, QobiqIlova.biletYol(k), QobiqIlova.vebYol(k)) } },
        )
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        key(kod, place.companyId) { KabinetEkran(kod, ctx) }
    }
}
