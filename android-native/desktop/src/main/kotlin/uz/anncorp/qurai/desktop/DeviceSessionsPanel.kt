package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSecondaryButton
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.DeviceSession
import uz.anncorp.smeta.core.data.DeviceSessionsError
import uz.anncorp.smeta.core.data.DeviceSessionsRepository
import uz.anncorp.smeta.core.data.DeviceSessionsResult
import uz.anncorp.smeta.core.data.PLATFORM_ANDROID
import uz.anncorp.smeta.core.data.PLATFORM_WINDOWS
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val STAMP = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm")

/** Settings > "Qurilmalar ro'yxati": own app devices (this PC marked), sign out one or all others. Same repository and strings as Android. */
@Composable
fun DeviceSessionsPanel(api: BffApi, offline: Boolean) {
    val repo = remember(api) { DeviceSessionsRepository(api) }
    val scope = rememberCoroutineScope()
    var items by remember { mutableStateOf<List<DeviceSession>>(emptyList()) }
    var msg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var tick by remember { mutableStateOf(0) }
    fun err(e: DeviceSessionsError) = when (e) {
        DeviceSessionsError.NETWORK -> I18n.s("ses_err_network", "Tarmoq yo'q")
        DeviceSessionsError.CURRENT_DEVICE -> I18n.s("ses_err_current", "Joriy qurilmani bu yerdan yopib bo'lmaydi")
        DeviceSessionsError.NOT_FOUND -> I18n.s("ses_err_gone", "Qurilma topilmadi")
        else -> I18n.s("ses_err_server", "Xatolik yuz berdi")
    }
    LaunchedEffect(api, tick) { (repo.list() as? DeviceSessionsResult.Ok)?.let { items = it.value } ?: run { msg = I18n.s("ses_err_network", "Tarmoq yo'q") } }
    fun <R> act(block: suspend () -> DeviceSessionsResult<R>) { if (busy) return; busy = true; scope.launch {
        val r = block(); msg = if (r is DeviceSessionsResult.Err) err(r.error) else I18n.s("ses_done", "Bajarildi"); busy = false; tick++ } }
    QPanel {
        Text(I18n.s("ses_title", "Qurilmalar ro'yxati"), fontWeight = FontWeight.SemiBold)
        QHint(I18n.s("ses_hint", "Hisobingizga ulangan ilova qurilmalari."))
        if (items.isEmpty()) QHint(I18n.s("ses_empty", "Faol qurilma topilmadi."))
        items.forEach { s ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                val plat = when (s.platform) { PLATFORM_ANDROID -> "Android"; PLATFORM_WINDOWS -> "Windows"; else -> I18n.s("ses_platform_unknown", "Noma'lum tur") }
                Text("${s.name ?: I18n.s("ses_unknown_device", "Nomsiz qurilma")}  |  ${listOfNotNull(plat, s.os, s.appVersion?.let { "v$it" }).joinToString(" · ")}" +
                    (s.lastSeen?.let { "  |  " + STAMP.format(Instant.ofEpochMilli(it).atZone(ZoneId.systemDefault())) } ?: ""))
                if (s.current) Text(I18n.s("ses_current", "Shu qurilma"), fontWeight = FontWeight.SemiBold)
                else QSecondaryButton(onClick = { act { repo.revoke(s.deviceId) } }, enabled = !busy && !offline) { Text(I18n.s("ses_sign_out", "Chiqarish")) }
            }
        }
        if (items.any { !it.current }) QSecondaryButton(onClick = { act { repo.revokeOthers() } }, enabled = !busy && !offline) { Text(I18n.s("ses_sign_out_all", "Boshqa qurilmalarni chiqarish")) }
        msg?.let { Text(it) }
    }
}
