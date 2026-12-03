package uz.anncorp.smeta.feature.photo

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.data.OutboxScheduler
import uz.anncorp.smeta.core.data.PhotoQueueActions
import uz.anncorp.smeta.core.data.PhotoQueueItem
import uz.anncorp.smeta.core.data.photoQueueItems
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.demo.Demo
import javax.inject.Inject

data class PhotoQueueUi(val items: List<PhotoQueueItem> = emptyList(), val loaded: Boolean = false) {
    val active get() = items.filter { it.state != OutboxState.DONE }
    val done get() = items.filter { it.state == OutboxState.DONE }
    val failedCount get() = items.count { it.state == OutboxState.FAILED }
    val totalBytes get() = active.sumOf { it.size.toLong() }
}

@HiltViewModel
class PhotoQueueViewModel @Inject constructor(
    private val outbox: OutboxRepository, scheduler: OutboxScheduler, private val processor: OutboxProcessor, @ApplicationContext private val ctx: Context,
) : ViewModel() {
    private val actions = PhotoQueueActions(outbox, scheduler)

    val state: StateFlow<PhotoQueueUi> = combine(outbox.active, outbox.recentDone) { a, d -> PhotoQueueUi(photoQueueItems(a + d), true) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), PhotoQueueUi())

    /** The demo has no WorkManager (its scheduler is a no-op): the drain is run here so the queue can be watched emptying. */
    private suspend fun demoDrain() { if (Demo.enabled(ctx)) runCatching { processor.drain() } }

    fun retry(id: String) { viewModelScope.launch { actions.retry(id); demoDrain() } }
    fun retryAll() { viewModelScope.launch { actions.retryAllFailed(); demoDrain() } }
    fun discard(id: String) { viewModelScope.launch { actions.discard(id) } }
    fun discardFailed() { viewModelScope.launch { actions.discardFailed() } }
}
