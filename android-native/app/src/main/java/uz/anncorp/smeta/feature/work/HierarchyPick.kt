package uz.anncorp.smeta.feature.work

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.data.HierarchyRepository
import uz.anncorp.smeta.core.data.HierarchySource
import uz.anncorp.smeta.core.data.WorkContext

/** The cached Loyiha > Shartnoma > Obyekt source of the current company, for object pickers. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class HierarchyPickViewModel @Inject constructor(repo: HierarchyRepository, ctx: WorkContext) : ViewModel() {
    val source = ctx.current.flatMapLatest { w -> if (w == null) flowOf(null) else repo.observe(w.companyId) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    init { viewModelScope.launch { ctx.current.collect { w -> if (w != null) repo.refresh(w.companyId) } } }
}

@Composable
fun rememberHierarchy(vm: HierarchyPickViewModel = hiltViewModel()): HierarchySource? {
    val s by vm.source.collectAsStateWithLifecycle()
    return s
}