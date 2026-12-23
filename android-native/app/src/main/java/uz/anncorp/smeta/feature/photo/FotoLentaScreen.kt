package uz.anncorp.smeta.feature.photo

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import uz.anncorp.qurai.ui.nazorat.FotoLentaEkran
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.ObjectsRepository
import uz.anncorp.smeta.core.data.WorkContext
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.ui.WorkTopBar
import uz.anncorp.smeta.feature.foto.FotoYuklagich
import javax.inject.Inject

/** Decodes a photo so that its longest side is close to [px]: a full camera frame would take tens of megabytes per grid cell. */
internal fun rasmOch(bytes: ByteArray, px: Int): Bitmap? {
    val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
    if (o.outWidth <= 0 || o.outHeight <= 0) return null
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = kichraytirish(o.outWidth, o.outHeight, px) })
}

/** Power of two such that the longest side stays at or above [px] (never enlarged). */
internal fun kichraytirish(w: Int, h: Int, px: Int): Int {
    var k = 1
    while (maxOf(w, h) / (k * 2) >= px) k *= 2
    return k
}

@HiltViewModel
class FotoLentaViewModel @Inject constructor(handle: SavedStateHandle, objects: ObjectsRepository, val api: BffApi, private val work: WorkContext) : ViewModel() {
    val obyektId: Long = checkNotNull(handle["id"])
    val nom: StateFlow<String> = objects.observeOne(obyektId).map { it?.nom.orEmpty() }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), "")
    val kompaniyaId: Long? get() = work.current.value?.companyId
    val yuklagich = FotoYuklagich<ImageBitmap>(api) { b, px -> rasmOch(b, px)?.asImageBitmap() }
}

/** Object photos on the phone: the feed with filters; the camera is one tap away. */
@Composable
fun FotoLentaScreen(onBack: () -> Unit, onSuratgaOlish: () -> Unit, vm: FotoLentaViewModel = hiltViewModel()) {
    val nom by vm.nom.collectAsStateWithLifecycle()
    val til = LocalConfiguration.current.locales[0].language
    val lang = Lang.entries.firstOrNull { it.code == til } ?: Lang.Uz
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        WorkTopBar(nom.ifBlank { stringResource(R.string.mod_photo) }, onBack)
        vm.kompaniyaId?.let { FotoLentaEkran(vm.api, it, vm.obyektId, lang, vm.yuklagich, onSuratgaOlish) }
    }
}
