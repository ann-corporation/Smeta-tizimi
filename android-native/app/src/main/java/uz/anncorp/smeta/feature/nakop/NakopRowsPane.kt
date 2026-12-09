package uz.anncorp.smeta.feature.nakop

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.NakopRow
import uz.anncorp.smeta.core.data.NakopTotals
import uz.anncorp.smeta.core.data.NakopRowsRepository
import uz.anncorp.smeta.core.data.RowsResult
import uz.anncorp.smeta.core.data.filterNakopRows
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.data.formatVolume
import uz.anncorp.smeta.core.data.nakopMonthLabel
import uz.anncorp.smeta.core.ui.EmptyState
import uz.anncorp.smeta.core.ui.SkeletonList
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.core.ui.WorkTopBar
import androidx.lifecycle.repeatOnLifecycle
import javax.inject.Inject

data class NakopRowsUi(val loading: Boolean = true, val result: RowsResult? = null, val period: String? = null)

@HiltViewModel
class NakopRowsViewModel @Inject constructor(handle: SavedStateHandle, private val repo: NakopRowsRepository) : ViewModel() {
    private val id: Long = checkNotNull(handle["id"])
    private val _state = MutableStateFlow(NakopRowsUi())
    val state: StateFlow<NakopRowsUi> = _state

    init { load(null) }

    /** [period] is `YYYY-MM`; null = the server's current month. */
    fun load(period: String?) {
        _state.update { it.copy(loading = true, period = period) }
        viewModelScope.launch { val r = repo.load(id, period); _state.update { it.copy(loading = false, result = r) } }
    }
}

/** Row-level cumulative table of one object: month selector, search by code / name (Latin or Cyrillic), plain row sums as the server sends them. */
@Composable
fun NakopRowsPane(objectName: String, onBack: () -> Unit, vm: NakopRowsViewModel = hiltViewModel()) {
    val ui by vm.state.collectAsStateWithLifecycle()
    var query by rememberSaveable { mutableStateOf("") }
    BackHandler(onBack = onBack)
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(stringResource(R.string.nk_rows_title) + if (objectName.isNotBlank()) " · $objectName" else "", onBack)
        val res = ui.result
        // Server computes the heavy statement in the background: look again in ~30 s while the screen is visible (STARTED), at most 10 times.
        val owner = androidx.lifecycle.compose.LocalLifecycleOwner.current
        var tries by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf(0) }
        androidx.compose.runtime.LaunchedEffect(res, ui.loading) {
            if (res is RowsResult.Computing && !ui.loading && tries < 10) {
                owner.lifecycle.repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.STARTED) {
                    kotlinx.coroutines.delay(30_000); tries++; vm.load(ui.period)
                }
            } else if (res is RowsResult.Ready) tries = 0
        }
        when {
            res is RowsResult.Computing -> EmptyState(Icons.Filled.Warning, stringResource(R.string.nk_rows_computing), stringResource(R.string.nk_rows_computing_body), stringResource(R.string.retry)) { tries = 0; vm.load(ui.period) }
            res == null && ui.loading -> SkeletonList(6)
            res is RowsResult.Forbidden -> EmptyState(Icons.Filled.Lock, stringResource(R.string.f2_forbidden), stringResource(R.string.f2_forbidden_body))
            res !is RowsResult.Ready -> EmptyState(Icons.Filled.Warning, stringResource(R.string.nk_rows_err), stringResource(R.string.err_network), stringResource(R.string.retry)) { vm.load(ui.period) }
            else -> {
                val rows = remember(res, query) { filterNakopRows(res.rows, query) }
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (res.first.stale) item { Text(uz.anncorp.smeta.core.data.nakopStaleLabel(res.first.computedAt), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.tertiary) }
                    res.first.totals?.let { t -> item { TotalsCard(t) } }
                    if (res.first.periods.size > 1) item {
                        val shown = ui.period ?: res.first.period?.take(7)
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(res.first.periods.reversed(), key = { it.month }) { p ->
                                FilterChip(selected = p.month == shown, onClick = { vm.load(p.month) }, label = { Text(nakopMonthLabel(p.month)) })
                            }
                        }
                    }
                    item { OutlinedTextField(query, { query = it }, label = { Text(stringResource(R.string.nk_rows_search)) }, singleLine = true, modifier = Modifier.fillMaxWidth()) }
                    item { Text(stringResource(R.string.nk_rows_count, rows.size), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    if (rows.isEmpty()) item { Text(stringResource(R.string.nk_rows_empty), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    items(rows, key = { it.id }) { RowCard(it) }
                    item { Text(stringResource(R.string.nk_rows_hint), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                }
            }
        }
    }
}

@Composable
private fun TotalsCard(t: NakopTotals) {
    WorkCard {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Pair2(stringResource(R.string.nk_rows_plain), formatMoney(t.estSum))
            t.estMarkup?.let { Pair2(stringResource(R.string.nk_rows_markup), formatMoney(it)) }
            Pair2(stringResource(R.string.nk_rows_prev), formatMoney(t.prevSum))
            Pair2(stringResource(R.string.nk_rows_cur), formatMoney(t.curSum))
            Pair2(stringResource(R.string.nk_rows_total), formatMoney(t.totalSum))
            Pair2(stringResource(R.string.nk_rows_left), formatMoney(t.leftSum))
        }
    }
}

@Composable
private fun Pair2(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurface)
    }
}

@Composable
private fun RowCard(r: NakopRow) {
    WorkCard(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(listOfNotNull(r.code, r.name).joinToString(" · ").ifEmpty { "—" }, style = MaterialTheme.typography.titleSmall,
                fontWeight = if (r.isHeading) FontWeight.Bold else null, color = MaterialTheme.colorScheme.onSurface)
            r.unit?.let { Text(stringResource(R.string.nk_rows_unit, it), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            if (!r.isHeading) {
                Line(R.string.nk_rows_est, r.estQty, r.estSum)
                Line(R.string.nk_rows_prev, r.prevQty, r.prevSum)
                Line(R.string.nk_rows_cur, r.curQty, r.curSum)
                Line(R.string.nk_rows_total, r.totalQty, r.totalSum)
                Line(R.string.nk_rows_left, r.leftQty, r.leftSum)
            } else Pair2(stringResource(R.string.nk_rows_est), formatMoney(r.estSum))
        }
    }
}

@Composable
private fun Line(label: Int, qty: Double?, sum: Double?) = Pair2(stringResource(label), formatVolume(qty) + "  ·  " + formatMoney(sum))
