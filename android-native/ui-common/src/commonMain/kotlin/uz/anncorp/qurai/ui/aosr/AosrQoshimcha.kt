@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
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
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.theme.Q

/* Lab test request, the object's signers, the drawings of an act and the blank (PDF) — the rest of the site's AOSR page. */

// ================================================================================================ lab test request

@Composable
internal fun AosrSinovDialog(c: AosrContext, o: AosrObyekt, akt: AosrAkt, bosh: AosrSinovBosh, onClose: () -> Unit, onDone: (String) -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var aloqalar by remember { mutableStateOf<KOut<List<AosrLabAloqa>>?>(null) }
    var turlar by remember { mutableStateOf<List<AosrSinovTuri>>(emptyList()) }
    var aloqa by remember { mutableStateOf<AosrLabAloqa?>(null) }
    var tur by remember { mutableStateOf(bosh.sinovTuri) }
    var konstruksiya by remember { mutableStateOf(bosh.konstruksiya) }
    var joy by remember { mutableStateOf("") }
    var namuna by remember { mutableStateOf("") }
    var muddat by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    var majburiy by remember { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    val qayta = bosh.aslSorovId != null
    LaunchedEffect(akt.id) {
        val a = c.api.labAloqalar()
        aloqalar = a
        turlar = (c.api.sinovTurlari() as? KOut.Ok)?.v.orEmpty()
        (a as? KOut.Ok)?.v?.singleOrNull()?.let { aloqa = it }
    }
    val tanlangan = turlar.firstOrNull { it.kalit == tur }
    QDialog(
        if (qayta) t("Qayta sinov so‘rovi") else t("Sinov so‘rovi"), onClose, confirm = t("So‘rov yuborish"),
        confirmEnabled = !busy && aloqa != null && (qayta || tur.isNotBlank()),
        onConfirm = {
            val al = aloqa ?: return@QDialog
            busy = true; err = null
            scope.launch {
                val r = c.api.sorovYubor(
                    AosrSorovForma(al.id, if (qayta) "" else tur, o.id, akt.id, null, konstruksiya.trim(), joy.trim(), namuna.trim().toLongOrNull(), muddat, izoh.trim(), majburiy, bosh.aslSorovId),
                )
                busy = false
                when (r) { is KOut.Fail -> err = r.matn(t); is KOut.Ok -> onDone(if (qayta) t("Qayta sinov so‘rovi yuborildi") else t("Sinov so‘rovi laboratoriyaga yuborildi")) }
            }
        },
    ) {
        when (val a = aloqalar) {
            null -> QLoading()
            is KOut.Fail -> QNote(a.matn(t), tone = QTone.Danger)
            is KOut.Ok -> if (a.v.isEmpty()) QHint(t("Laboratoriya bilan faol aloqa yo‘q. «Tomonlar aloqasi» sahifasida laboratoriyani taklif qiling (rol: laboratoriya)."))
            else Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("АОСР № ${akt.raqam}" + akt.ishNomi.takeIf { it.isNotBlank() }?.let { " · $it" }.orEmpty(), style = Q.type.bodySmall, color = Q.colors.textMute)
                QSelect(aloqa, a.v, { it.nom }, { aloqa = it }, title = t("Laboratoriya"), fill = true)
                if (!qayta) QSelect(tanlangan, turlar, { it.nom }, { tur = it.kalit }, title = t("Sinov turi"), fill = true)
                QInput(konstruksiya, { konstruksiya = it }, Modifier.fillMaxWidth(), label = t("Konstruksiya / qism"), placeholder = t("masalan: Fundament Fm-1"))
                QInput(joy, { joy = it }, Modifier.fillMaxWidth(), label = t("Joy (qavat, o‘q)"))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    QInput(namuna, { namuna = it.filter { ch -> ch.isDigit() } }, Modifier.weight(1f), label = t("Namuna soni"))
                    QDateField(muddat.ifBlank { null }, { muddat = it }, Modifier.weight(1f), label = t("Muddat"))
                }
                QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"))
                tanlangan?.standart?.let { QHint(t("Norma") + ": " + it) }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Checkbox(majburiy, { majburiy = it })
                    Text(t("Majburiy sinov (mos emas bo‘lsa АОСР yuborilmaydi)"), style = Q.type.bodySmall, color = Q.colors.text)
                }
            }
        }
        err?.let { QNote(it, tone = QTone.Danger) }
    }
}

class AosrSinovBosh(val sinovTuri: String = "", val konstruksiya: String = "", val aslSorovId: Long? = null)

/** Lab block of the act form: required tests from the text, the act's block status, the requests sent for this act. */
@Composable
internal fun AosrLabPanel(c: AosrContext, o: AosrObyekt, akt: AosrAkt, holat: AosrSinovHolati?, yoza: Boolean, onChanged: (String) -> Unit) {
    val t = c.t
    var sorovlar by remember { mutableStateOf<List<AosrSorov>?>(null) }
    var nonce by remember { mutableStateOf(0) }
    var dialog by remember { mutableStateOf<AosrSinovBosh?>(null) }
    LaunchedEffect(akt.id, nonce) { sorovlar = (c.api.sorovlar(o.id, akt.id) as? KOut.Ok)?.v }
    val talab = aosrLabTalablari(akt.ishNomi, akt.ishTavsifi, akt.materiallar)
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(t("Laboratoriya"), style = Q.type.titleSmall, color = Q.colors.text)
            aosrSinovMatni(holat)?.let { QNote(it, tone = if (holat?.nomos?.isNotEmpty() == true) QTone.Danger else QTone.Warn) }
            if (talab.isNotEmpty()) QHint(t("Bu akt matni bo‘yicha kerak bo‘lishi mumkin") + ": " + talab.joinToString(", ") { AOSR_LAB_TALAB_NOM[it] ?: it })
            sorovlar?.forEach { s ->
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(s.sinovNom.ifBlank { s.sinovTuri }, style = Q.type.bodySmall, color = Q.colors.text, modifier = Modifier.weight(1f), maxLines = 2)
                    QChip(sorovNatijaNomi(t, s), tone = when (s.natija) { "mos" -> QTone.Ok; "mos_emas" -> QTone.Danger; else -> QTone.Neutral })
                    if (yoza && c.labSorov && s.natija == "mos_emas") QButton(t("Qayta sinov"), { dialog = AosrSinovBosh(s.sinovTuri, "", s.id) }, kind = QButtonKind.Ghost)
                }
            }
            if (yoza && c.labSorov) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    QButton(t("Sinov so‘rovi"), { dialog = AosrSinovBosh() })
                    talab.mapNotNull { k -> AOSR_LAB_SOROV_TURI[k]?.let { k to it } }.forEach { (k, tur) ->
                        QButton(t("So‘rov") + ": " + (AOSR_LAB_TALAB_NOM[k] ?: k), { dialog = AosrSinovBosh(tur, akt.ishNomi) }, kind = QButtonKind.Ghost)
                    }
                }
            } else if (yoza) c.openWeb?.let { w -> QButton(t("Sinov so‘rovi (saytda)"), { w("/admin/aosr?obyekt=${o.id}") }, kind = QButtonKind.Secondary) }
        }
    }
    dialog?.let { d -> AosrSinovDialog(c, o, akt, d, { dialog = null }) { m -> dialog = null; nonce++; onChanged(m) } }
}

private fun sorovNatijaNomi(t: (String) -> String, s: AosrSorov) = when (s.natija) {
    "mos" -> t("mos"); "mos_emas" -> t("mos emas"); "nomalum" -> t("noma’lum"); else -> if (s.holat == "bekor") t("bekor") else t("kutilmoqda")
}

// ================================================================================================ signers of the object

private val IMZO_ROLLAR = listOf("texnadzor", "zakazchik", "pudratchi", "loyihachi")
private fun imzoRolNomi(t: (String) -> String, r: String) = when (r) {
    "texnadzor" -> t("Texnik nazorat"); "zakazchik" -> t("Buyurtmachi"); "pudratchi" -> t("Pudratchi"); "loyihachi" -> t("Loyihachi"); "subpudratchi" -> t("Subpudratchi"); else -> r
}

/**
 * After the signer is saved the commission member of the SAME role name that has no name yet gets it (the site matches `k.rol === rol` literally,
 * keeps an existing position, and fills nothing else).
 */
fun aosrKomissiyagaImzochi(kom: List<AosrKom>, rol: String, fio: String, lavozim: String): List<AosrKom> =
    kom.map { k -> if (k.rol == rol && k.fio.isBlank()) k.copy(fio = fio.trim(), lavozim = k.lavozim.ifBlank { lavozim.trim() }) else k }

/** The site offers the one-time signer form only on a NEW act whose commission has no name at all. */
fun aosrImzochiTaklifi(f: AosrForma): Boolean = f.id == null && f.komissiya.all { it.fio.isBlank() }

@Composable
internal fun AosrImzochiDialog(c: AosrContext, o: AosrObyekt, onClose: () -> Unit, onSaved: (rol: String, fio: String, lavozim: String) -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var rol by remember { mutableStateOf("texnadzor") }
    var fio by remember { mutableStateOf("") }
    var lavozim by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var bor by remember { mutableStateOf<List<AosrImzochi>>(emptyList()) }
    LaunchedEffect(o.id) { bor = (c.api.imzochilar(o.id) as? KOut.Ok)?.v.orEmpty() }
    QDialog(t("Imzochini obyekt uchun saqlash"), onClose, confirm = t("Saqlash"), confirmEnabled = !busy && fio.isNotBlank(), onConfirm = {
        busy = true; err = null
        scope.launch {
            val r = c.api.imzochiSaqla(o.id, rol, "", lavozim, fio)
            busy = false
            when (r) { is KOut.Fail -> err = r.matn(t); is KOut.Ok -> onSaved(rol, fio.trim(), lavozim.trim()) }
        }
    }) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            bor.filter { !it.fio.isNullOrBlank() }.forEach { b -> Text(imzoRolNomi(t, b.rol) + ": " + b.fio + (b.lavozim?.takeIf { it.isNotBlank() }?.let { " — $it" } ?: ""), style = Q.type.bodySmall, color = Q.colors.textMute) }
            QSelect(rol, IMZO_ROLLAR, { imzoRolNomi(t, it) }, { rol = it }, title = t("Rol"), fill = true)
            QInput(fio, { fio = it }, Modifier.fillMaxWidth(), label = t("F.I.Sh. *"))
            QInput(lavozim, { lavozim = it }, Modifier.fillMaxWidth(), label = t("Lavozim"))
            QHint(t("Shu obyektdagi keyingi aktlarning komissiyasi shu imzochi bilan to‘ldiriladi."))
            err?.let { QNote(it, tone = QTone.Danger) }
        }
    }
}

// ================================================================================================ drawings (read only here)

@Composable
internal fun AosrChizmaPanel(c: AosrContext, o: AosrObyekt, akt: AosrAkt, yoza: Boolean, onToldir: (String) -> Unit) {
    val t = c.t
    var chizma by remember { mutableStateOf<AosrChizmalar?>(null) }
    LaunchedEffect(o.id) { chizma = (c.api.chizmalar(o.id) as? KOut.Ok)?.v }
    val ch = chizma ?: return
    val mening = ch.boglar.filter { it.aosrId == akt.id }
    val eskirgan = mening.filter { it.joriy != null && it.ishlatilgan < it.joriy }
    if (ch.varaqlar.none { !it.egasi } && mening.isEmpty()) return
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(t("Chizmalar"), style = Q.type.titleSmall, color = Q.colors.text)
            if (mening.isEmpty()) QHint(t("Bu aktga chizma tayanmagan."))
            else Text(mening.joinToString("; ") { "${it.marka}-${it.varaq} rev.${it.ishlatilgan}" }, style = Q.type.bodySmall, color = Q.colors.textMute)
            if (eskirgan.isNotEmpty()) QNote(
                t("Chizma yangilangan — akt eski revizyaga tayangan") + ": " + eskirgan.joinToString("; ") { "${it.marka}-${it.varaq} (${it.ishlatilgan} → ${it.joriy})" },
                tone = QTone.Warn,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (yoza && mening.isNotEmpty()) QButton(t("Maydonni chizmadan to‘ldirish"), { onToldir(aosrLoyihaHujjatiMatni(ch, akt.id)) })
                // Linking a drawing to the act is the loyihachi `boglash` write, which the device does not do: it stays on the site.
                if (yoza) c.openWeb?.let { w -> QButton(t("Chizma qo‘shish (saytda)"), { w("/admin/aosr?obyekt=${o.id}") }, kind = QButtonKind.Ghost) }
            }
        }
    }
}
