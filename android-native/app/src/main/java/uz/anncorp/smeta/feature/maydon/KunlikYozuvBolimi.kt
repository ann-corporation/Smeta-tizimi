package uz.anncorp.smeta.feature.maydon

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.nazorat.KunlikYozuvPaneli
import uz.anncorp.smeta.core.data.OutboxProcessor
import uz.anncorp.smeta.core.data.OutboxRepository
import uz.anncorp.smeta.core.db.OutboxEntity
import uz.anncorp.smeta.core.db.OutboxState
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.quruvchi.KIND_KUNLIK
import uz.anncorp.smeta.feature.quruvchi.kunlikNiyat
import uz.anncorp.smeta.feature.quruvchi.kunlikXatoKaliti
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import javax.inject.Inject

/** [saqlandi] grows each time the phone or the server took the write (the note field clears, the report view reloads). */
data class KunlikYozuvUi(val band: Boolean = false, val saqlandi: Int = 0)

@HiltViewModel
class KunlikYozuvViewModel @Inject constructor(private val outbox: OutboxRepository, private val processor: OutboxProcessor) : ViewModel() {
    private val st = MutableStateFlow(KunlikYozuvUi())
    val state = combine(st, outbox.active) { s, l -> s to l.filter { it.kind == KIND_KUNLIK } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), KunlikYozuvUi() to emptyList<OutboxEntity>())

    fun saqla(cid: Long, oid: Long, obyektNom: String, izoh: String) {
        if (st.value.band) return
        st.value = st.value.copy(band = true)
        viewModelScope.launch {
            val op = UUID.randomUUID().toString()
            val sana = LocalDate.now(ZoneId.of("Asia/Tashkent")).toString()
            outbox.enqueue(OutboxEntity(op, KIND_KUNLIK, kunlikNiyat(cid, oid, sana, izoh, op).toString(), oid, obyektNom, 1, OutboxState.PENDING, 0, null, null, System.currentTimeMillis()))
            runCatching { processor.drain() }
            val rad = outbox.get(op)?.state == OutboxState.FAILED
            st.value = st.value.copy(band = false, saqlandi = st.value.saqlandi + if (rad) 0 else 1)
        }
    }
}

/** The write block above the report view: button, then the state of this object's queued / rejected write. */
@Composable
fun KunlikYozuvBolimi(cid: Long, oid: Long, obyektNom: String, lang: Lang, onSaqlandi: () -> Unit, vm: KunlikYozuvViewModel = hiltViewModel()) {
    val (ui, navbat) = vm.state.collectAsStateWithLifecycle().value
    val oxirgi = navbat.filter { it.obyektId == oid }.maxByOrNull { it.createdAt }
    val t: (String) -> String = { SiteI18n.t(it, lang) }
    val rad = oxirgi?.state == OutboxState.FAILED
    val natija = when {
        ui.band -> null // still sending
        rad -> t(kunlikXatoKaliti(oxirgi?.lastError))
        oxirgi != null -> t("Internet yo‘q. Saqlab qo‘yildi — ulanganda o‘zi yuboriladi.")
        ui.saqlandi > 0 -> t("Hisobot saqlandi")
        else -> null
    }
    LaunchedEffect(ui.saqlandi) { if (ui.saqlandi > 0) onSaqlandi() }
    KunlikYozuvPaneli(lang, ui.band, natija, rad, ui.saqlandi) { izoh -> vm.saqla(cid, oid, obyektNom, izoh) }
}
