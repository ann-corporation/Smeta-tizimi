package uz.anncorp.qurai.desktop

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.nazorat.KunlikYozuvPaneli
import uz.anncorp.smeta.core.data.SendVerdict
import uz.anncorp.smeta.core.data.judge
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.quruvchi.kunlikNiyat
import uz.anncorp.smeta.feature.quruvchi.kunlikXatoKaliti
import uz.anncorp.smeta.feature.quruvchi.kunlikYubor
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

/** Windows writes online only: without network it says so and keeps the note; the same operation id is reused on the next press. */
@Composable
fun KunlikYozuvOyna(c: Ctx, obyektId: Long, onSaqlandi: () -> Unit) {
    val scope = rememberCoroutineScope()
    val lang = nazoratTil()
    var band by remember(obyektId) { mutableStateOf(false) }
    var natija by remember(obyektId) { mutableStateOf<String?>(null) }
    var xato by remember(obyektId) { mutableStateOf(false) }
    var saqlandi by remember(obyektId) { mutableStateOf(0) }
    var op by remember(obyektId) { mutableStateOf(UUID.randomUUID().toString()) }
    KunlikYozuvPaneli(lang, band, natija, xato, saqlandi) { izoh ->
        if (band) return@KunlikYozuvPaneli
        band = true
        scope.launch {
            val sana = LocalDate.now(ZoneId.of("Asia/Tashkent")).toString()
            val r = kunlikYubor(c.sv.api, kunlikNiyat(c.place.companyId, obyektId, sana, izoh, op))
            val v = judge(r)
            xato = v != SendVerdict.SUCCESS
            natija = SiteI18n.t(
                when {
                    v == SendVerdict.SUCCESS -> "Hisobot saqlandi"
                    r.networkError -> "Internet yo‘q — qayta urinib ko‘ring."
                    else -> kunlikXatoKaliti(r.code)
                },
                lang,
            )
            if (v == SendVerdict.SUCCESS) { saqlandi++; op = UUID.randomUUID().toString(); onSaqlandi() }
            band = false
        }
    }
}
