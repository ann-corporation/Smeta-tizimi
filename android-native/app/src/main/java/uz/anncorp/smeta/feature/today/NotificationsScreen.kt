package uz.anncorp.smeta.feature.today

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.ApprovalItem
import uz.anncorp.smeta.core.data.ApprovalsRepository
import uz.anncorp.smeta.core.data.NotificationItem
import uz.anncorp.smeta.core.data.SyncResult
import uz.anncorp.smeta.core.data.TodayRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.data.group
import uz.anncorp.smeta.core.data.notifKind
import uz.anncorp.smeta.core.ui.CenterMessage
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.TouchTarget
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import javax.inject.Inject

data class NotificationsUi(
    val loading: Boolean = true,
    val failed: Boolean = false,
    val filter: uz.anncorp.smeta.core.data.NotifFilter = uz.anncorp.smeta.core.data.NotifFilter(),
    val loadingMore: Boolean = false,
    /** The last server page was full, so older notifications may exist. */
    val hasMore: Boolean = false,
    val objectNames: Map<Long, String> = emptyMap(),
    /** Every object seen so far (kept when a server-side object filter narrows the list), in first-seen order. */
    val knownObjects: List<Long> = emptyList(),
    /** The server sends obyekt_id / bor_yana / keyingi_id and honours p_obyekt_id (feature-detected from the last page); false = old server, device filters. */
    val serverPaged: Boolean = false,
    val nextId: Long? = null,
    val items: List<NotificationItem> = emptyList(),
    val unread: Int = 0,
    val waiting: List<ApprovalItem> = emptyList(),
    /** Groups switched off in Settings > Notifications (this device only). */
    val muted: Set<uz.anncorp.smeta.core.data.NotifGroup> = emptySet(),
) {
    val unreadOnly: Boolean get() = filter.unreadOnly
    val shown: List<NotificationItem> get() = uz.anncorp.smeta.core.data.filterNotifications(items, muted, filter)
    val groups: List<uz.anncorp.smeta.core.data.NotifGroup> get() = uz.anncorp.smeta.core.data.notifGroupsPresent(items).filter { it !in muted }
    val objects: List<Long> get() = (knownObjects + uz.anncorp.smeta.core.data.notifObjectsPresent(items)).distinct()
}

/** Notifications centre: the full server list (read/unread filter, mark read) plus the approvals waiting in my queue. Same server reads as the Today tab. */
@HiltViewModel
class NotificationsViewModel @Inject constructor(
    private val today: TodayRepository, private val approvals: ApprovalsRepository, private val ctx: WorkContext, private val prefs: uz.anncorp.smeta.core.data.Prefs,
    private val db: uz.anncorp.smeta.core.db.AppDb,
) : ViewModel() {
    private val _state = MutableStateFlow(NotificationsUi(muted = prefs.mutedGroups.value))
    val state: StateFlow<NotificationsUi> = _state.asStateFlow()

    init { viewModelScope.launch { prefs.mutedGroups.collect { m -> _state.update { it.copy(muted = m) } } } }

    fun refresh() {
        viewModelScope.launch {
            val list = today.notifications(PAGE, _state.value.unreadOnly, null, serverObject(_state.value))
            val companyId = ctx.current.value?.companyId
            val waiting = companyId?.let { approvals.inbox(it) }?.takeIf { it.first == SyncResult.Ok }?.second
            _state.update { cur ->
                if (list == null && waiting == null) cur.copy(loading = false, failed = cur.items.isEmpty() && cur.waiting.isEmpty())
                else cur.copy(loading = false, failed = false, items = list?.items ?: cur.items, unread = list?.unread ?: cur.unread, waiting = waiting ?: cur.waiting, hasMore = list?.let { moreAfter(it) } ?: cur.hasMore,
                    serverPaged = list?.serverPaged ?: cur.serverPaged, nextId = list?.nextId, knownObjects = list?.let { known(cur, it.items) } ?: cur.knownObjects)
            }
            resolveObjects()
        }
    }

    /** Older page: the server cursor is the smallest id on screen (rows come newest first). */
    fun loadMore() {
        val cur = _state.value
        if (cur.loadingMore || !cur.hasMore) return
        val before = cur.nextId ?: cur.items.minOfOrNull { it.id } ?: return
        _state.update { it.copy(loadingMore = true) }
        viewModelScope.launch {
            val page = today.notifications(PAGE, cur.unreadOnly, before, serverObject(cur))
            _state.update { s ->
                if (page == null) s.copy(loadingMore = false)
                else s.copy(loadingMore = false, items = (s.items + page.items).distinctBy { it.id }, unread = page.unread, hasMore = moreAfter(page), serverPaged = page.serverPaged, nextId = page.nextId, knownObjects = known(s, page.items))
            }
            resolveObjects()
        }
    }

    /** Object names come from the local object cache; an object missing there stays a numbered chip. */
    private suspend fun resolveObjects() {
        val missing = _state.value.objects.filter { it !in _state.value.objectNames }
        if (missing.isEmpty()) return
        val found = missing.mapNotNull { id -> db.obyekt().get(id)?.nom?.let { id to it } }.toMap()
        if (found.isNotEmpty()) _state.update { it.copy(objectNames = it.objectNames + found) }
    }

    /** A server page: the server's own bor_yana when it sends one, otherwise "the page was full". */
    private fun moreAfter(l: uz.anncorp.smeta.core.data.NotificationList): Boolean = l.hasMore ?: (l.items.size >= PAGE)

    /** Object id sent to the server only once it is known to honour the filter; an old server ignores it and the device filters. */
    private fun serverObject(s: NotificationsUi): Long? = s.filter.obyektId?.takeIf { s.serverPaged }

    private fun known(s: NotificationsUi, items: List<NotificationItem>): List<Long> = (s.knownObjects + uz.anncorp.smeta.core.data.notifObjectsPresent(items)).distinct()

    /** Unread-only is also asked from the server (so paging walks unread rows); the rest is filtered on the device. */
    fun setUnreadOnly(v: Boolean) {
        if (_state.value.unreadOnly == v) return
        _state.update { it.copy(filter = it.filter.copy(unreadOnly = v), items = emptyList(), hasMore = false) }
        refresh()
    }

    fun setGroup(g: uz.anncorp.smeta.core.data.NotifGroup?) = _state.update { it.copy(filter = it.filter.copy(group = g)) }
    /** New server: the object filter is asked from the server (so paging walks that object's rows); old server: device-side filter only. */
    fun setObject(id: Long?) {
        val server = _state.value.serverPaged
        _state.update { it.copy(filter = it.filter.copy(obyektId = id), knownObjects = it.objects, items = if (server) emptyList() else it.items, hasMore = if (server) false else it.hasMore, nextId = null) }
        if (server) refresh()
    }

    /** Marks [ids] read: the list updates locally right away and is rolled back if the server refuses. */
    fun markRead(ids: List<Long>) {
        if (ids.isEmpty()) return
        val before = _state.value
        _state.value = before.copy(items = before.items.map { if (it.id in ids) it.copy(oqildi = true) else it }, unread = (before.unread - ids.size).coerceAtLeast(0))
        viewModelScope.launch { if (!today.markRead(ids)) _state.value = before }
    }
}

private const val PAGE = 50

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationsScreen(onBack: () -> Unit, onOpenApproval: (Long) -> Unit, onOpenLetter: (Long) -> Unit = {}, vm: NotificationsViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { vm.refresh() }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(stringResource(R.string.nt_title), onBack)
        when {
            ui.loading -> SkeletonList(4)
            ui.failed -> CenterMessage(Icons.Filled.Warning, stringResource(R.string.p2_appr_err_load), null, stringResource(R.string.retry)) { vm.refresh() }
            else -> PullToRefreshBox(isRefreshing = false, onRefresh = vm::refresh, modifier = Modifier.fillMaxSize()) {
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    item { WaitingCard(ui.waiting, onOpenApproval) }
                    item {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            FilterChip(selected = !ui.unreadOnly, onClick = { vm.setUnreadOnly(false) }, label = { Text(stringResource(R.string.nt_filter_all)) })
                            FilterChip(selected = ui.unreadOnly, onClick = { vm.setUnreadOnly(true) }, label = { Text(stringResource(R.string.nt_filter_unread) + if (ui.unread > 0) " (${ui.unread})" else "") })
                        }
                    }
                    if (ui.groups.size > 1) item {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            FilterChip(selected = ui.filter.group == null, onClick = { vm.setGroup(null) }, label = { Text(stringResource(R.string.nt_type_all)) })
                            ui.groups.forEach { g -> FilterChip(selected = ui.filter.group == g, onClick = { vm.setGroup(if (ui.filter.group == g) null else g) }, label = { Text(stringResource(notifGroupRes(g))) }) }
                        }
                    }
                    if (ui.objects.size > 1) item {
                        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            FilterChip(selected = ui.filter.obyektId == null, onClick = { vm.setObject(null) }, label = { Text(stringResource(R.string.nt_object_all)) })
                            ui.objects.forEach { id -> FilterChip(selected = ui.filter.obyektId == id, onClick = { vm.setObject(if (ui.filter.obyektId == id) null else id) }, label = { Text(ui.objectNames[id] ?: "#$id", maxLines = 1) }) }
                        }
                    }
                    if (ui.unread > 0) item { TextButton(onClick = { vm.markRead(ui.items.filter { !it.oqildi }.map { it.id }) }, modifier = Modifier.heightIn(min = TouchTarget)) { Text(stringResource(R.string.nt_mark_all)) } }
                    if (ui.shown.isEmpty()) item { CenterMessage(Icons.Filled.Notifications, stringResource(R.string.nt_empty), modifier = Modifier.padding(top = 24.dp)) }
                    items(ui.shown, key = { it.id }) { n -> NotificationRow(n, onOpenApproval, onOpenLetter, vm::markRead) }
                    if (ui.hasMore) item(key = "more") {
                        TextButton(onClick = vm::loadMore, enabled = !ui.loadingMore, modifier = Modifier.fillMaxWidth().heightIn(min = TouchTarget)) { Text(stringResource(if (ui.loadingMore) R.string.nt_loading_more else R.string.nt_load_more)) }
                    }
                }
            }
        }
    }
}

private fun notifGroupRes(g: uz.anncorp.smeta.core.data.NotifGroup): Int = when (g) {
    uz.anncorp.smeta.core.data.NotifGroup.APPROVALS -> R.string.p10_ng_approvals
    uz.anncorp.smeta.core.data.NotifGroup.LETTERS -> R.string.p10_ng_letters
    uz.anncorp.smeta.core.data.NotifGroup.DEADLINES -> R.string.p10_ng_deadlines
    uz.anncorp.smeta.core.data.NotifGroup.DRAWINGS -> R.string.p10_ng_drawings
    uz.anncorp.smeta.core.data.NotifGroup.OTHER -> R.string.p10_ng_other
}

@Composable
private fun WaitingCard(waiting: List<ApprovalItem>, onOpen: (Long) -> Unit) {
    WorkCard {
        Column(Modifier.padding(16.dp)) {
            Text(stringResource(R.string.nt_waiting) + if (waiting.isNotEmpty()) " (${waiting.size})" else "", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (waiting.isEmpty()) Text(stringResource(R.string.nt_waiting_none), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
            waiting.take(5).forEach { a ->
                Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { onOpen(a.id) }, verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(a.sarlavha.ifBlank { a.tur }, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface, maxLines = 2)
                        a.egasi?.let { Text(it, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                    Icon(Icons.Filled.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun NotificationRow(n: NotificationItem, onOpenApproval: (Long) -> Unit, onOpenLetter: (Long) -> Unit, onMarkRead: (List<Long>) -> Unit) {
    WorkCard(modifier = Modifier.heightIn(min = TouchTarget), onClick = {
        onMarkRead(listOf(n.id).filter { !n.oqildi })
        n.zanjirId?.let(onOpenApproval) ?: n.xatId?.let(onOpenLetter)
    }) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(8.dp).clip(CircleShape).background(if (n.oqildi) androidx.compose.ui.graphics.Color.Transparent else MaterialTheme.colorScheme.primary))
            Column(Modifier.weight(1f).padding(start = 10.dp)) {
                Text(
                    notifRes(notifKind(n.mavzu))?.let { stringResource(it) } ?: stringResource(R.string.nt_other),
                    style = MaterialTheme.typography.bodyMedium, color = if (n.oqildi) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
                n.yaratildi?.let { Text(uz.anncorp.smeta.core.data.formatIsoStamp(it), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            if (n.zanjirId != null || n.xatId != null) Icon(Icons.Filled.ChevronRight, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
