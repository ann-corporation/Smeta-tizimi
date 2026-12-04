package uz.anncorp.smeta.feature.photo

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.PhotoFailure
import uz.anncorp.smeta.core.data.PhotoQueueItem
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.ui.CenterMessage
import uz.anncorp.smeta.core.ui.TouchTarget
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.core.ui.formatStamp
import java.io.File

/** Offline photo queue: what waits on the phone, why something stayed, retry / discard. The local file is removed only after the server confirmed. */
@Composable
fun PhotoQueueScreen(onBack: () -> Unit, vm: PhotoQueueViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    var discard by remember { mutableStateOf<PhotoQueueItem?>(null) }
    var discardAll by remember { mutableStateOf(false) }
    Scaffold(containerColor = MaterialTheme.colorScheme.background, topBar = { WorkTopBar(stringResource(R.string.fq_title), onBack) }) { pad ->
        if (ui.loaded && ui.items.isEmpty()) {
            CenterMessage(Icons.Filled.PhotoLibrary, stringResource(R.string.fq_empty), stringResource(R.string.fq_empty_hint), modifier = Modifier.padding(pad))
        } else LazyColumn(Modifier.padding(pad).fillMaxSize(), contentPadding = PaddingValues(16.dp, 8.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item(key = "summary") {
                Column {
                    Text(stringResource(R.string.fq_summary, ui.active.size, formatSize(ui.totalBytes)), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onBackground)
                    Text(stringResource(R.string.fq_hint_auto), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(stringResource(R.string.fq_hint_local), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (ui.failedCount > 0) {
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Button(onClick = vm::retryAll, modifier = Modifier.heightIn(min = TouchTarget)) {
                                Icon(Icons.Filled.CloudUpload, null); Spacer(Modifier.width(6.dp)); Text(stringResource(R.string.fq_retry_all, ui.failedCount))
                            }
                            TextButton(onClick = { discardAll = true }, modifier = Modifier.heightIn(min = TouchTarget)) { Text(stringResource(R.string.fq_discard_failed), color = MaterialTheme.colorScheme.error) }
                        }
                    } else if (ui.active.isNotEmpty()) {
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(onClick = vm::retryAll, modifier = Modifier.heightIn(min = TouchTarget)) { Text(stringResource(R.string.fq_send_now)) }
                    }
                }
            }
            items(ui.active, key = { it.id }) { PhotoQueueCard(it, onRetry = { vm.retry(it.id) }, onDiscard = { discard = it }) }
            if (ui.done.isNotEmpty()) item(key = "doneH") { Text(stringResource(R.string.p1_recent), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            items(ui.done, key = { "d" + it.id }) { PhotoQueueCard(it, onRetry = {}, onDiscard = {}) }
        }
    }
    discard?.let { item ->
        AlertDialog(
            onDismissRequest = { discard = null },
            title = { Text(stringResource(R.string.fq_discard_title)) },
            text = { Text(stringResource(R.string.fq_discard_body, item.obyektNom)) },
            confirmButton = { TextButton(onClick = { vm.discard(item.id); discard = null }) { Text(stringResource(R.string.fq_discard), color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { discard = null }) { Text(stringResource(R.string.p1_cancel)) } },
        )
    }
    if (discardAll) AlertDialog(
        onDismissRequest = { discardAll = false },
        title = { Text(stringResource(R.string.fq_discard_title)) },
        text = { Text(stringResource(R.string.fq_discard_all_body, ui.failedCount)) },
        confirmButton = { TextButton(onClick = { vm.discardFailed(); discardAll = false }) { Text(stringResource(R.string.fq_discard), color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = { discardAll = false }) { Text(stringResource(R.string.p1_cancel)) } },
    )
}

@Composable
private fun PhotoQueueCard(item: PhotoQueueItem, onRetry: () -> Unit, onDiscard: () -> Unit) {
    val (label, color) = when (item.state) {
        OutboxState.FAILED -> stringResource(R.string.p1_state_failed) to MaterialTheme.colorScheme.error
        OutboxState.PAUSED -> stringResource(R.string.p1_state_paused) to MaterialTheme.colorScheme.tertiary
        OutboxState.DONE -> stringResource(R.string.p1_state_done) to MaterialTheme.colorScheme.secondary
        else -> stringResource(R.string.p1_state_pending) to MaterialTheme.colorScheme.primary
    }
    WorkCard {
        Column(Modifier.padding(12.dp)) {
            Row(verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Thumb(item)
                Column(Modifier.weight(1f)) {
                    Text(item.obyektNom, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
                    Text(
                        listOfNotNull(formatStamp(item.createdAt), if (item.size > 0) formatSize(item.size.toLong()) else null).joinToString(" · "),
                        style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (item.hasRow) Text(stringResource(R.string.fq_linked_row), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (item.naryad) Text(stringResource(R.string.fq_linked_naryad), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    item.note?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2) }
                }
                Surface(shape = RoundedCornerShape(50), color = color.copy(alpha = 0.16f)) {
                    Text(label, style = MaterialTheme.typography.labelMedium, color = color, modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp))
                }
            }
            if (item.state != OutboxState.DONE) {
                if (item.attempts > 0) Text(stringResource(R.string.p1_attempts, item.attempts), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                val reason = if (item.failure == PhotoFailure.NONE) null else reasonText(item)
                if (reason != null) {
                    Spacer(Modifier.height(4.dp))
                    Text(stringResource(R.string.p1_reason, reason), style = MaterialTheme.typography.bodySmall, color = if (item.state == OutboxState.FAILED) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedButton(onClick = onRetry, modifier = Modifier.heightIn(min = TouchTarget)) { Text(stringResource(if (item.state == OutboxState.FAILED) R.string.p1_retry_now else R.string.p1_send_now)) }
                    TextButton(onClick = onDiscard, modifier = Modifier.heightIn(min = TouchTarget)) { Text(stringResource(R.string.fq_discard), color = MaterialTheme.colorScheme.error) }
                }
            }
        }
    }
}

@Composable
private fun reasonText(item: PhotoQueueItem): String = when (item.failure) {
    PhotoFailure.FILE_MISSING -> stringResource(R.string.fq_r_file_missing)
    PhotoFailure.FILE_CORRUPT -> stringResource(R.string.fq_r_file_corrupt)
    PhotoFailure.TOO_LARGE -> stringResource(R.string.fq_r_too_large)
    PhotoFailure.BAD_PAYLOAD -> stringResource(R.string.fq_r_bad_payload)
    PhotoFailure.NETWORK -> stringResource(R.string.fq_r_network)
    PhotoFailure.SERVER -> stringResource(R.string.fq_r_server)
    else -> item.rawReason.orEmpty()
}

/** Small preview decoded off the main thread; the placeholder stays when the file is gone. */
@Composable
private fun Thumb(item: PhotoQueueItem) {
    var bmp by remember(item.file) { mutableStateOf<androidx.compose.ui.graphics.ImageBitmap?>(null) }
    LaunchedEffect(item.file) { bmp = loadThumb(item.file) }
    Box(Modifier.size(64.dp).clip(RoundedCornerShape(10.dp)).background(MaterialTheme.colorScheme.surfaceContainerHigh), contentAlignment = Alignment.Center) {
        val b = bmp
        if (b != null) Image(b, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        else Icon(Icons.Filled.PhotoLibrary, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Decodes a downsampled preview on the IO dispatcher; null when the path is blank, the file is gone or undecodable. */
private suspend fun loadThumb(path: String): androidx.compose.ui.graphics.ImageBitmap? {
    if (path.isBlank()) return null
    return withContext(Dispatchers.IO) {
        runCatching {
            val f = File(path)
            if (!f.exists()) return@runCatching null
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(f.path, o)
            var s = 1; while (o.outWidth / (s * 2) >= 160 && o.outHeight / (s * 2) >= 160) s *= 2
            BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = s })?.asImageBitmap()
        }.getOrNull()
    }
}

private fun formatSize(bytes: Long): String = if (bytes >= 1_000_000) "%.1f MB".format(bytes / 1_000_000.0) else "${(bytes + 512) / 1024} KB"
