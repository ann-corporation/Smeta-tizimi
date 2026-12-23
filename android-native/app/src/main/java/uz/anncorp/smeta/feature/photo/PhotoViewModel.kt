package uz.anncorp.smeta.feature.photo

import android.net.Uri
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.PhotoRepository
import uz.anncorp.smeta.core.data.RowsRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.db.QatorEntity
import uz.anncorp.smeta.core.media.PhotoProcessor
import uz.anncorp.smeta.core.media.ProcessedPhoto
import javax.inject.Inject

enum class PhotoStage { CAPTURE, PROCESSING, REVIEW, FAILED }

data class PhotoUi(
    val stage: PhotoStage = PhotoStage.CAPTURE,
    val photo: ProcessedPhoto? = null,
    val title: String = "",
    val note: String = "",
    val includeGps: Boolean = false,
    val row: QatorEntity? = null,
    val saving: Boolean = false,
    /** The photo is evidence of a work-order (naryad) report: no estimate row is attached. */
    val forNaryad: Boolean = false,
    /** Chosen fact entry (one `t2_akt_qator` row of the last days): the photo is linked to it ('fakt'). */
    val fakt: uz.anncorp.smeta.feature.maydon.FaktYozuv? = null,
    /** Fact entries of the last 7 days; null = not read yet / not readable (offline). */
    val faktlar: List<uz.anncorp.smeta.feature.maydon.FaktYozuv>? = null,
    val faktSabab: String? = null,
    /** Live position taken on request (the person switched it on and allowed it); used when the source has no EXIF position. */
    val joy: Pair<Double, Double>? = null,
)

@OptIn(ExperimentalCoroutinesApi::class, FlowPreview::class)
@HiltViewModel
class PhotoViewModel @Inject constructor(
    handle: SavedStateHandle, objects: ObjectsRepository, private val rows: RowsRepository,
    private val processor: PhotoProcessor, private val photos: PhotoRepository, private val ctx: WorkContext,
    private val api: uz.anncorp.smeta.core.data.BffApi,
) : ViewModel() {
    val id: Long = checkNotNull(handle["id"])
    private val naryadId: Long? = handle.get<Long>("naryad")?.takeIf { it > 0 }
    private val local = MutableStateFlow(PhotoUi())
    private val title = objects.observeOne(id)

    val state: StateFlow<PhotoUi> = combine(local, title) { ui, o -> ui.copy(title = o?.nom.orEmpty(), forNaryad = naryadId != null) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), PhotoUi())

    private val pickQuery = MutableStateFlow("")
    val pickResults: Flow<List<QatorEntity>> = pickQuery.debounce(120).flatMapLatest { rows.search(id, it, null, 50) }
    fun setPickQuery(q: String) { pickQuery.value = q }

    /** A captured or picked image. The processed JPEG lives in memory until the person queues it; the source is not kept. */
    fun onImage(uri: Uri, cleanup: () -> Unit = {}) {
        local.value = local.value.copy(stage = PhotoStage.PROCESSING)
        viewModelScope.launch {
            val p = runCatching { processor.process(uri) }.getOrNull()
            cleanup()
            local.value = if (p == null) local.value.copy(stage = PhotoStage.FAILED, photo = null)
            else local.value.copy(stage = PhotoStage.REVIEW, photo = p, includeGps = false)
        }
    }

    fun onCaptureFailed() { local.value = local.value.copy(stage = PhotoStage.FAILED) }
    fun retake() { local.value = local.value.copy(stage = PhotoStage.CAPTURE, photo = null, includeGps = false) }
    fun setNote(s: String) { local.value = local.value.copy(note = s.take(500)) }
    fun setGps(on: Boolean) { local.value = local.value.copy(includeGps = on && (local.value.photo?.lat != null || local.value.joy != null)) }
    /** A live position the screen obtained after the person allowed it; switches the stamp on. Null = declined / unavailable (photo still goes). */
    fun setJoy(p: Pair<Double, Double>?) { local.value = local.value.copy(joy = p, includeGps = p != null || (local.value.includeGps && local.value.photo?.lat != null)) }
    fun setRow(r: QatorEntity?) { local.value = local.value.copy(row = r, fakt = if (r != null) null else local.value.fakt) }
    fun setFakt(f: uz.anncorp.smeta.feature.maydon.FaktYozuv?) { local.value = local.value.copy(fakt = f, row = if (f != null) null else local.value.row) }

    /** Fact entries of the object in the last 7 days, by the same reads as the journal (shared MaydonManba.fakt; row ids are kept). */
    fun faktlarniOqi() {
        val bugun = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Tashkent"))
        viewModelScope.launch {
            val m = runCatching { uz.anncorp.smeta.feature.maydon.MaydonManba(api).fakt(id, bugun.minusDays(6).toString(), bugun.toString()) }.getOrNull()
            local.value = when (m) {
                is uz.anncorp.smeta.feature.maydon.Manba.Bor -> local.value.copy(faktlar = m.qatorlar.filter { it.aktQatorId != null }.sortedByDescending { it.sana }, faktSabab = null)
                is uz.anncorp.smeta.feature.maydon.Manba.Yoq -> local.value.copy(faktlar = null, faktSabab = m.sabab)
                null -> local.value.copy(faktlar = null, faktSabab = "Fakt o‘qilmadi")
            }
        }
    }

    /** Moves the photo into the outbox (idempotent, resumable). The position is attached only if the person switched it on. */
    fun queue(onQueued: () -> Unit) {
        val ui = local.value
        val p = ui.photo ?: return
        val w = ctx.current.value ?: return
        if (ui.saving) return
        local.value = ui.copy(saving = true)
        viewModelScope.launch {
            // Position: the source EXIF one, else the live one the person allowed; none unless switched on.
            val lat = if (!ui.includeGps) null else p.lat ?: ui.joy?.first
            val lng = if (!ui.includeGps) null else p.lng ?: ui.joy?.second
            val send = ProcessedPhoto(p.jpeg, p.width, p.height, p.sha256, lat, lng, p.sana)
            // Date: the day of the shot (EXIF), never in the future; a fact entry's own day wins (the evidence belongs to that day).
            val sana = ui.fakt?.sana?.let { runCatching { java.time.LocalDate.parse(it) }.getOrNull() } ?: p.sana ?: java.time.LocalDate.now(java.time.ZoneId.of("Asia/Tashkent"))
            photos.enqueue(send, w.companyId, id, ui.title.ifBlank { "#$id" }, if (naryadId != null) null else ui.row?.qatorId, ui.note, date = sana, naryadId = naryadId,
                aktQatorId = if (naryadId != null) null else ui.fakt?.aktQatorId)
            local.value = PhotoUi()
            onQueued()
        }
    }
}
