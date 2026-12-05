package uz.anncorp.smeta.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ApiClient
import uz.anncorp.smeta.core.data.DeviceSession
import uz.anncorp.smeta.core.data.DeviceSessionsError
import uz.anncorp.smeta.core.data.DeviceSessionsRepository
import uz.anncorp.smeta.core.data.DeviceSessionsResult
import uz.anncorp.smeta.core.data.PLATFORM_ANDROID
import uz.anncorp.smeta.core.data.PLATFORM_WINDOWS
import uz.anncorp.smeta.core.ui.TouchTarget
import uz.anncorp.smeta.core.ui.formatStamp
import javax.inject.Inject

data class DeviceSessionsUi(val loading: Boolean = true, val items: List<DeviceSession> = emptyList(), val busy: Boolean = false, val error: DeviceSessionsError? = null, val done: Boolean = false)

/** Own device sessions (settings > active sessions). The repository is plain: it only needs the BFF client. */
@HiltViewModel
class DeviceSessionsViewModel @Inject constructor(api: ApiClient) : ViewModel() {
    private val repo = DeviceSessionsRepository(api)
    private val _ui = MutableStateFlow(DeviceSessionsUi())
    val ui: StateFlow<DeviceSessionsUi> = _ui.asStateFlow()
    init { refresh() }

    fun refresh() { viewModelScope.launch {
        when (val r = repo.list()) {
            is DeviceSessionsResult.Ok -> _ui.update { it.copy(loading = false, items = r.value, error = null) }
            is DeviceSessionsResult.Err -> _ui.update { it.copy(loading = false, error = r.error) }
        }
    } }

    fun revoke(id: String) = act { repo.revoke(id) }
    fun revokeOthers() = act { repo.revokeOthers() }
    fun consume() = _ui.update { it.copy(error = null, done = false) }

    private fun act(block: suspend () -> DeviceSessionsResult<*>) {
        if (_ui.value.busy) return
        _ui.update { it.copy(busy = true) }
        viewModelScope.launch {
            val r = block()
            _ui.update { it.copy(busy = false, error = (r as? DeviceSessionsResult.Err)?.error, done = r is DeviceSessionsResult.Ok<*>) }
            refresh()
        }
    }
}

@Composable
fun DeviceSessionsBlock(vm: DeviceSessionsViewModel = hiltViewModel()) {
    val ui by vm.ui.collectAsStateWithLifecycle()
    var confirmId by remember { mutableStateOf<String?>(null) }
    var confirmAll by remember { mutableStateOf(false) }
    Text(stringResource(R.string.ses_hint), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    if (ui.items.isEmpty() && !ui.loading) Text(stringResource(R.string.ses_empty), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    ui.items.forEach { s ->
        Column(Modifier.fillMaxWidth().heightIn(min = TouchTarget), verticalArrangement = Arrangement.Center) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.weight(1f)) {
                    Text(s.name ?: stringResource(R.string.ses_unknown_device), style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                    Text(listOfNotNull(platformLabel(s.platform), s.os, s.appVersion?.let { "v$it" }).joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    s.lastSeen?.let { Text(stringResource(R.string.ses_last_seen, formatStamp(it).orEmpty()), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                }
                if (s.current) Text(stringResource(R.string.ses_current), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                else TextButton(onClick = { confirmId = s.deviceId }, enabled = !ui.busy) { Text(stringResource(R.string.ses_sign_out), color = MaterialTheme.colorScheme.error) }
            }
        }
    }
    ui.error?.let { Text(stringResource(errorRes(it)), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
    if (ui.done) Text(stringResource(R.string.ses_done), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.secondary)
    Spacer(Modifier.height(4.dp))
    if (ui.items.count { !it.current } > 0)
        OutlinedButton(onClick = { confirmAll = true }, enabled = !ui.busy, modifier = Modifier.fillMaxWidth().heightIn(min = TouchTarget)) { Text(stringResource(R.string.ses_sign_out_all)) }
    confirmId?.let { id ->
        AlertDialog(onDismissRequest = { confirmId = null }, title = { Text(stringResource(R.string.ses_sign_out)) }, text = { Text(stringResource(R.string.ses_sign_out_body)) },
            confirmButton = { TextButton(onClick = { confirmId = null; vm.revoke(id) }) { Text(stringResource(R.string.p10_confirm)) } },
            dismissButton = { TextButton(onClick = { confirmId = null }) { Text(stringResource(R.string.p10_cancel)) } })
    }
    if (confirmAll) AlertDialog(onDismissRequest = { confirmAll = false }, title = { Text(stringResource(R.string.ses_sign_out_all)) }, text = { Text(stringResource(R.string.ses_sign_out_all_body)) },
        confirmButton = { TextButton(onClick = { confirmAll = false; vm.revokeOthers() }) { Text(stringResource(R.string.p10_confirm)) } },
        dismissButton = { TextButton(onClick = { confirmAll = false }) { Text(stringResource(R.string.p10_cancel)) } })
}

@Composable
private fun platformLabel(p: String): String = when (p) { PLATFORM_ANDROID -> "Android"; PLATFORM_WINDOWS -> "Windows"; else -> stringResource(R.string.ses_platform_unknown) }
private fun errorRes(e: DeviceSessionsError): Int = when (e) {
    DeviceSessionsError.NETWORK -> R.string.ses_err_network
    DeviceSessionsError.CURRENT_DEVICE -> R.string.ses_err_current
    DeviceSessionsError.NOT_FOUND -> R.string.ses_err_gone
    else -> R.string.ses_err_server
}
