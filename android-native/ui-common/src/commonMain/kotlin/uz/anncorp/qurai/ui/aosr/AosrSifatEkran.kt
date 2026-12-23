package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSectionLabel
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut

/** «Sifat va geodeziya» of one object: incoming inspection (journal, quarantine, new record, close), schemes and geodetic sheets. */
@Composable
internal fun AosrSifatEkran(c: AosrContext, o: AosrObyekt) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var nonce by remember { mutableStateOf(0) }
    var naz by remember { mutableStateOf<KOut<NazoratRoyxat>?>(null) }
    var ijro by remember { mutableStateOf<KOut<IjroRoyxat>?>(null) }
    var xabar by remember { mutableStateOf<String?>(null) }
    var kirimlar by remember { mutableStateOf<KOut<List<KirimQator>>?>(null) }
    var tanlash by remember { mutableStateOf(false) }
    var kirim by remember { mutableStateOf<KirimQator?>(null) }
    var sxema by remember { mutableStateOf(false) }
    var yopish by remember { mutableStateOf<Pair<NazoratYozuv, String>?>(null) }
    val yoza = aosrYozaOladi(c.role)
    val bugun = bugunToshkent(c.nowMillis())
    LaunchedEffect(o.id, nonce) {
        naz = null; ijro = null
        naz = c.api.nazorat(o.id)
        ijro = c.api.ijroHujjatlari(o.id)
    }
    fun son(v: Double?, birlik: String?) = (v?.let { aosrHajmMatni(it) } ?: "—") + (birlik?.let { " $it" } ?: "")

    xabar?.let { QNote(it, tone = QTone.Ok) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val n = (naz as? KOut.Ok)?.v
        if (yoza && n != null) QButton(t("Yangi tekshiruv"), {
            tanlash = true; kirimlar = null
            scope.launch { kirimlar = c.api.tekshirilmaganKirimlar(o.id, n.yozuvlar.map { it.harakatId }.toSet()) }
        }, kind = QButtonKind.Primary)
        QButton(t("Yangilash"), { xabar = null; nonce++ }, kind = QButtonKind.Ghost)
    }

    QSectionLabel(t("Materiallarni kirish nazorati"))
    when (val r = naz) {
        null -> QLoading()
        is KOut.Fail -> QNote(sifatXatoMatni(t, r), tone = QTone.Warn)
        is KOut.Ok -> {
            if (r.v.tashlandi > 0) QHint(t("{n} ta qator o‘qilmadi").replace("{n}", r.v.tashlandi.toString()))
            r.v.karantin.forEach { k -> QNote(t("Karantin") + ": " + k.nomi + " · " + son(k.miqdor, k.birligi) + (k.sabab?.let { " · $it" } ?: ""), tone = QTone.Danger) }
            if (r.v.yozuvlar.isEmpty()) QHint(t("Tekshiruv yozuvi yo‘q"))
            r.v.yozuvlar.take(100).forEach { y ->
                QListRow(
                    y.nomi + " · " + son(y.miqdor, y.birligi),
                    sub = listOfNotNull(y.kirimSana, y.yetkazuvchi, y.sertifikatRaqam?.let { "№ $it" }, y.sertifikatAmalGacha?.let { t("amal") + " $it" }, y.izoh).joinToString(" · "),
                    trailing = {
                        QChip(if (y.holat == "qaytarildi") t("Qaytarildi") else nazoratNomi(t, y.natija), tone = if (y.natija == "rad") QTone.Danger else if (y.natija == "izohli") QTone.Warn else QTone.Ok)
                    },
                    onClick = if (yoza && y.holat == "faol") { { yopish = y to (if (y.natija == "rad") "qaytarildi" else "bekor") } } else null,
                )
            }
            if (r.v.yozuvlar.size > 100) QHint(t("Ro‘yxat qisqartirildi — to‘liqini saytda ko‘ring"))
        }
    }

    QSectionLabel(t("Ijro sxemalari va geodeziya"))
    when (val r = ijro) {
        null -> QLoading()
        is KOut.Fail -> QNote(sifatXatoMatni(t, r), tone = QTone.Warn)
        is KOut.Ok -> {
            if (r.v.tashlandi > 0) QHint(t("{n} ta qator o‘qilmadi").replace("{n}", r.v.tashlandi.toString()))
            if (r.v.sxemalar.isEmpty() && r.v.geodez.isEmpty()) QHint(t("Sxema va geodezik hujjat yo‘q"))
            r.v.sxemalar.forEach { s ->
                QListRow(
                    s.nom + (s.raqam?.let { " · № $it" } ?: ""),
                    sub = listOfNotNull(s.sana, s.aosrRaqam?.let { t("Akt") + " № $it" }, s.chizdi, s.olchov?.let { t("o‘lchov: {n}").replace("{n}", it.toString()) }).joinToString(" · "),
                    trailing = { s.chetda?.let { QChip(t("chetda: {n}").replace("{n}", it.toString()), tone = if (it > 0) QTone.Warn else QTone.Ok) } },
                )
            }
            r.v.geodez.forEach { g ->
                QListRow(
                    geodezTurNomi(t, g.tur) + " · № " + g.raqam,
                    sub = listOfNotNull(g.sana, g.joy, g.aosrRaqam?.let { t("Akt") + " № $it" }, g.asbob, g.bajardi, g.nuqta?.let { t("nuqta: {n}").replace("{n}", it.toString()) }).joinToString(" · "),
                    trailing = { g.chetda?.let { QChip(t("chetda: {n}").replace("{n}", it.toString()), tone = if (it > 0) QTone.Warn else QTone.Ok) } },
                )
            }
        }
    }
    if (yoza) QButton(t("Ijro sxemasi qo‘shish"), { xabar = null; sxema = true }, kind = QButtonKind.Secondary)
    if (sxema) SxemaDialog(c, o, bugun, { sxema = false }) { sxema = false; xabar = t("✓ Sxema yozildi"); nonce++ }
    c.openWeb?.let { w -> QButton(t("Geodeziya va chetlanishlar (saytda)"), { w("/admin/maydon") }, kind = QButtonKind.Secondary) }

    if (tanlash) QDialog(t("Kirimni tanlang"), { tanlash = false }) {
        when (val r = kirimlar) {
            null -> QLoading()
            is KOut.Fail -> QNote(sifatXatoMatni(t, r), tone = QTone.Danger)
            is KOut.Ok -> if (r.v.isEmpty()) QHint(t("Tekshirilmagan kirim yo‘q")) else Column(Modifier.heightIn(max = 360.dp).verticalScroll(rememberScrollState())) {
                r.v.take(100).forEach { k ->
                    QListRow(k.nomi + " · " + son(k.miqdor, k.birligi), sub = listOfNotNull(k.sana.ifBlank { null }, k.yetkazuvchi).joinToString(" · "), onClick = { kirim = k; tanlash = false })
                }
            }
        }
    }
    kirim?.let { k -> NazoratDialog(c, o, k, bugun, { kirim = null }) { kirim = null; xabar = t("✓ Tekshiruv yozildi"); nonce++ } }
    yopish?.let { (y, amal) -> YopishDialog(c, y, amal, { yopish = null }) { yopish = null; xabar = t("✓ Yozuv yopildi"); nonce++ } }
}

@Composable
private fun NazoratDialog(c: AosrContext, o: AosrObyekt, k: KirimQator, bugun: String, onClose: () -> Unit, onDone: () -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var f by remember(k.id) { mutableStateOf(NazoratForma(tekshiruvSana = bugun)) }
    var busy by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    val opId = remember(f) { c.api.newId() }
    QDialog(k.nomi, onClose, confirm = t("Saqlash"), confirmEnabled = !busy && f.natija.isNotEmpty(), onConfirm = {
        val bad = nazoratFormaXato(f, bugun, k.sana, k.miqdor)
        if (bad != null) xato = t(bad) else {
            busy = true; xato = null
            scope.launch {
                val r = c.api.nazoratYoz(o.id, k.id, f, opId)
                busy = false
                if (r is KOut.Fail) xato = sifatXatoMatni(t, r) else onDone()
            }
        }
    }) {
        Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            xato?.let { QNote(it, tone = QTone.Danger) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                NAZORAT_NATIJALAR.forEach { n -> QButton(nazoratNomi(t, n), { f = f.copy(natija = n) }, kind = if (f.natija == n) QButtonKind.Primary else QButtonKind.Secondary) }
            }
            if (f.natija == "rad") QInput(f.radMiqdor, { f = f.copy(radMiqdor = it) }, Modifier.fillMaxWidth(), label = t("Rad miqdori"))
            if (f.natija == "izohli" || f.natija == "rad") QInput(f.izoh, { f = f.copy(izoh = it) }, Modifier.fillMaxWidth(), label = t("Sababi"))
            QInput(f.sertifikatRaqam, { f = f.copy(sertifikatRaqam = it) }, Modifier.fillMaxWidth(), label = t("Sifat hujjati raqami"))
            QDateField(f.amalGacha.ifBlank { null }, { f = f.copy(amalGacha = it) }, Modifier.fillMaxWidth(), label = t("Amal qilish muddati"))
            QInput(f.tekshirdi, { f = f.copy(tekshirdi = it) }, Modifier.fillMaxWidth(), label = t("Kim tekshirdi (F.I.Sh.)"))
            QDateField(f.tekshiruvSana.ifBlank { null }, { f = f.copy(tekshiruvSana = it) }, Modifier.fillMaxWidth(), label = t("Tekshiruv sanasi"))
        }
    }
}

@Composable
private fun YopishDialog(c: AosrContext, y: NazoratYozuv, amal: String, onClose: () -> Unit, onDone: () -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var sabab by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    val opId = remember(sabab) { c.api.newId() }
    QDialog(
        if (amal == "qaytarildi") t("Yetkazuvchiga qaytarildi") else t("Yozuvni bekor qilish"), onClose, confirm = t("Tasdiqlash"),
        confirmEnabled = !busy && sabab.trim().length >= 3, onConfirm = {
            busy = true; xato = null
            scope.launch {
                val r = c.api.nazoratYop(y.id, amal, sabab, opId)
                busy = false
                if (r is KOut.Fail) xato = sifatXatoMatni(t, r) else onDone()
            }
        },
    ) {
        xato?.let { QNote(it, tone = QTone.Danger) }
        QHint(y.nomi)
        QInput(sabab, { sabab = it }, Modifier.fillMaxWidth(), label = t("Sabab (majburiy)"))
    }
}
