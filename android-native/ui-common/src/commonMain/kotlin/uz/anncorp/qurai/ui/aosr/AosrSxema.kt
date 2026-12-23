package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut

/*
 * The simplest executive-scheme record from the phone (server `aosr_ijro_sxema_yoz_v1`): it is linked to an act, named and signed by its
 * author. The deviation table and geodetic point sheets stay on the site.
 */
fun sxemaYozBody(kompaniyaId: Long, obyektId: Long, aosrId: Long, nom: String, raqam: String, sana: String, chizdi: String, opId: String): JsonObject = buildJsonObject {
    put("amal", "aosr_ijro_sxema_yoz_v1"); put("kompaniya_id", kompaniyaId); put("obyekt_id", obyektId); put("aosr_id", aosrId); put("operation_id", opId)
    putJsonObject("malumot") {
        put("nom", nom.trim()); put("sana", sana); put("chizdi_fio", chizdi.trim())
        if (raqam.isNotBlank()) put("raqam", raqam.trim())
    }
}

internal fun sxemaTayyor(aosrId: Long?, nom: String, chizdi: String) = aosrId != null && nom.trim().length >= 2 && chizdi.trim().length >= 2

@Composable
internal fun SxemaDialog(c: AosrContext, o: AosrObyekt, bugun: String, onClose: () -> Unit, onDone: () -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var aktlar by remember { mutableStateOf<KOut<List<AosrAkt>>?>(null) }
    var akt by remember { mutableStateOf<AosrAkt?>(null) }
    var nom by remember { mutableStateOf("") }
    var raqam by remember { mutableStateOf("") }
    var chizdi by remember { mutableStateOf("") }
    var band by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    // One id per filled form, so a repeated press after a lost answer does not create a second record.
    val op = remember(akt?.id, nom, raqam, chizdi) { c.api.newId() }
    LaunchedEffect(o.id) { aktlar = c.api.akts(o.id) }
    QDialog(
        t("Ijro sxemasi qo‘shish"), onClose, confirm = t("Saqlash"), dismissText = t("Bekor qilish"),
        confirmEnabled = !band && sxemaTayyor(akt?.id, nom, chizdi),
        onConfirm = {
            band = true; xato = null
            scope.launch {
                when (val r = c.api.sxemaYoz(sxemaYozBody(c.api.kompaniyaId, o.id, akt!!.id, nom, raqam, bugun, chizdi, op))) {
                    is KOut.Ok -> onDone()
                    is KOut.Fail -> xato = sifatXatoMatni(t, r)
                }
                band = false
            }
        },
    ) {
        Column(Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val a = akt
            if (a == null) {
                when (val r = aktlar) {
                    null -> QLoading()
                    is KOut.Fail -> QNote(sifatXatoMatni(t, r), tone = QTone.Warn)
                    is KOut.Ok -> {
                        val bor = r.v.filter { it.holat != "bekor" }
                        if (bor.isEmpty()) QHint(t("Bu obyektda akt yo‘q — sxemani avval aktga bog‘lash kerak"))
                        bor.take(100).forEach { x -> QListRow("№ " + x.raqam, sub = x.ishNomi, onClick = { akt = x; if (nom.isBlank()) nom = x.ishNomi.take(200) }) }
                    }
                }
            } else {
                QListRow("№ " + a.raqam, sub = a.ishNomi, onClick = { akt = null })
                QInput(nom, { nom = it.take(300) }, Modifier.fillMaxWidth(), label = t("Sxema nomi"))
                QInput(raqam, { raqam = it.take(60) }, Modifier.fillMaxWidth(), label = t("Raqam (ixtiyoriy)"))
                QInput(chizdi, { chizdi = it.take(120) }, Modifier.fillMaxWidth(), label = t("Kim chizdi (F.I.Sh.)"))
                QHint(t("Chetlanishlar jadvali saytda kiritiladi."))
            }
            xato?.let { QNote(it, tone = QTone.Danger) }
        }
    }
}
