package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.OfflineWriteQueue
import uz.anncorp.smeta.core.data.OutboxRow
import uz.anncorp.smeta.core.db.OutboxState

/** Uzbek (Latin) strings of the offline write queue. */
object NavbatTx {
    const val title = "Oflayn navbat"
    const val empty = "Navbat bo'sh: hamma yozuv serverga yetib borgan."
    const val sendNow = "Hozir yuborish"
    const val retry = "Qayta yuborish"
    const val discard = "Bekor qilish"
    const val close = "Yopish"
    const val needsLogin = "Sessiya tugagan: qayta kiring, navbat shundan keyin davom etadi."
    const val unavailable = "Navbat fayli o'qilmadi (nusxa buzilgan yoki boshqa qurilmaniki). Yangi yozuv qabul qilinmaydi; fayl o'chirilmagan."
    fun queued(lines: Int) = "Oflayn: $lines qator navbatga qo'yildi (shifrlangan). Tarmoq qaytganda avtomatik yuboriladi; holatini «$title» da ko'ring."
    const val saved = "Oflayn: navbatga qo'yildi, tarmoq qaytganda o'zi yuboriladi."
    const val already = "Bu yozuv navbatda turibdi: tarmoq qaytganda o'zi yuboriladi."
    const val first = "Bu obyektning navbatdagi fakti hali serverga yetmagan. Avval u yuborilsin, keyin qayta oching."
    const val reread = "Navbatdagi fakt serverga yetdi, jadval yangilanyapti. Bir zumdan keyin qayta bosing."
    fun waiting(n: Int) = "Navbatda $n qator fakt bor. «=» kiritmada ular hisobga olinadi, jadvalda esa serverga yetgach ko'rinadi."
    fun badge(n: Int) = "$title: $n"
    fun state(r: OutboxRow) = when (r.state) {
        OutboxState.PENDING -> if (r.attempts > 1 || r.lastError != null) "Navbatda (tarmoq kutilmoqda)" else "Navbatda"
        OutboxState.PAUSED -> "To'xtatilgan (kirish kerak)"
        OutboxState.FAILED -> "Server rad etdi"
        else -> "Yuborildi"
    }
    fun kind(r: OutboxRow): String {
        val amal = (runCatching { Json.parseToJsonElement(r.payloadJson) }.getOrNull() as? JsonObject)?.get("amal")?.let { (it as? JsonPrimitive)?.content }
        return when (amal) { "fakt_yoz_v2" -> "Fakt"; AMAL_FAKT_JAMI -> "Fakt (jami)"; "bajarilmadi_belgila" -> "Bajarilmadi belgisi"; "bajarilmadi_bekor" -> "Bajarilmadi bekori"; "erp_amal" -> "Material so'rovi"; "naryad_usta_bajarildi_v1" -> "Naryad: bajardim"; else -> amal ?: "Yozuv" }
    }
}

/** Entries that still need attention (queued / paused / rejected); the top bar shows this count. */
fun List<OutboxRow>.unsentCount() = count { it.state != OutboxState.DONE }

/** The visible queue: every undelivered write with its state, rejection reason and explicit retry / discard actions. Nothing here deletes by itself. */
@Composable
fun OfflineNavbatDialog(queue: OfflineWriteQueue, onClose: () -> Unit) {
    val rows by queue.rows.collectAsState()
    val unavailable by queue.unavailable.collectAsState()
    val needsLogin by queue.needsLogin.collectAsState()
    val scope = rememberCoroutineScope()
    QDialog(NavbatTx.title, onClose, dismissText = NavbatTx.close) {
        Column(Modifier.heightIn(max = 480.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            unavailable?.let { QNote(NavbatTx.unavailable, tone = QTone.Danger) }
            if (needsLogin) QNote(NavbatTx.needsLogin, tone = QTone.Warn)
            if (rows.isEmpty() && unavailable == null) Text(NavbatTx.empty, style = Q.type.bodySmall, color = Q.colors.textDim)
            if (rows.any { it.state == OutboxState.PENDING }) QButton(NavbatTx.sendNow, { queue.kick() }, kind = QButtonKind.Secondary)
            rows.forEach { r ->
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        QChip(NavbatTx.state(r), tone = when (r.state) { OutboxState.FAILED -> QTone.Danger; OutboxState.DONE -> QTone.Ok; else -> QTone.Warn })
                        Text(NavbatTx.kind(r) + " · " + r.obyektNom + " · " + r.lineCount + " qator · " + stamp(r.createdAt), style = Q.type.labelSmall, color = Q.colors.textDim)
                    }
                    if (r.state == OutboxState.FAILED) Text(r.lastError.orEmpty(), style = Q.type.bodySmall, color = Q.colors.danger)
                    if (r.state != OutboxState.DONE) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (r.state == OutboxState.FAILED) QButton(NavbatTx.retry, { scope.launch { queue.retry(r.id) } }, kind = QButtonKind.Secondary)
                        QButton(NavbatTx.discard, { scope.launch { queue.discard(r.id) } }, kind = QButtonKind.Ghost)
                    }
                }
            }
        }
    }
}
