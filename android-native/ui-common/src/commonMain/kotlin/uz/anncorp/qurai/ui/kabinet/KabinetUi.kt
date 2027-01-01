package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut

/**
 * Kabinet ekranlari uchun kontekst. Platforma faqat shuni beradi: API (transport), tarjimon, bugungi kun va "saytda ochish" (imzolangan veb).
 * [openWeb] ga saytdagi sahifa kaliti beriladi (masalan "subpudrat"); null = platformada veb yo'q.
 */
@Stable
class KabCtx(
    val api: KabinetApi,
    val t: (String) -> String,
    val nowEpochDay: () -> Long,
    val newOp: () -> String,
    val openWeb: ((String) -> Unit)? = null,
    /** Excel hujjat (token oqimi + fayl saqlash). null = tugma o'rniga «saytda». */
    val hujjat: uz.anncorp.qurai.ui.kadr.KadrHujjat? = null,
) {
    val bugun: String get() = epochKunIso(nowEpochDay())
    val oy: String get() = bugun.take(7)
}

/** Bitim kabinetlari: reestr `kod` (sayt sahifasi) -> ekran. Platformalar shu ro'yxat bilan "native bormi" ni hal qiladi. */
val KABINET_NATIV: Set<String> = setOf("subpudratchi", "subpudrat", "yetkazuvchi", "tender", "tender-ochiq")

/** [ajratish]: «Ishlarni ajratish» shown inside the general contractor's cabinet; null = the site button. */
@Composable
fun KabinetEkrani(kod: String, ctx: KabCtx, ajratish: (@Composable (obyektlar: List<Obyekt>, obyektId: Long?) -> Unit)? = null) {
    when (kod) {
        "subpudratchi" -> SubpudratchiEkran(ctx)
        "subpudrat" -> SubpudratEkran(ctx, ajratish)
        "yetkazuvchi" -> YetkazuvchiEkran(ctx)
        "tender" -> TenderEkran(ctx, ochiq = false)
        "tender-ochiq" -> TenderEkran(ctx, ochiq = true)
        else -> uz.anncorp.qurai.ui.components.QHint(ctx.t("Bu bo‘lim hozircha ilovada yo‘q."))
    }
}

/** Ikki o'qishni birlashtiradi: ikkalasi ham Ok bo'lsa juft, aks holda birinchi xato. */
fun <A, B> zip(a: KOut<A>, b: KOut<B>): KOut<Pair<A, B>> = when {
    a is KOut.Fail -> a
    b is KOut.Fail -> b
    else -> KOut.Ok((a as KOut.Ok).v to (b as KOut.Ok).v)
}

/** Yuklash: [key] o'zgarsa yoki qayta yuklash bosilsa [load] qayta ishlaydi; xato matni va "Qayta urinish". */
@Composable
internal fun <T> KYukla(ctx: KabCtx, key: Any?, load: suspend () -> KOut<T>, content: @Composable (T, () -> Unit) -> Unit) {
    var nonce by remember { mutableStateOf(0) }
    var res by remember(key) { mutableStateOf<KOut<T>?>(null) }
    LaunchedEffect(key, nonce) { res = load() }
    val reload: () -> Unit = { nonce++ }
    when (val r = res) {
        null -> QLoading()
        is KOut.Ok -> content(r.v, reload)
        is KOut.Fail -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QNote(r.kabMatn(ctx.t), tone = if (r.kind == KFail.OFFLINE) QTone.Warn else QTone.Danger)
            if (r.kind != KFail.FORBIDDEN) QButton(ctx.t("Qayta urinish"), reload)
        }
    }
}

/** Bir vaqtda bitta yozuv: [busy] amal ketayotganda, [xabar] oxirgi natija. Offlayn/xato bo'lsa kiritilgan ma'lumot saqlanib qoladi (holat tozalanmaydi). */
@Stable
class KAmal {
    var busy by mutableStateOf(false)
    var xabar by mutableStateOf<Pair<Boolean, String>?>(null)

    fun <R> bajar(scope: CoroutineScope, ctx: KabCtx, okMatn: String, blok: suspend () -> KOut<R>, onOk: (R) -> Unit = {}) {
        if (busy) return
        busy = true; xabar = null
        scope.launch {
            val r = blok()
            busy = false
            when (r) {
                is KOut.Ok -> { xabar = true to ctx.t(okMatn); onOk(r.v) }
                is KOut.Fail -> xabar = false to r.kabMatn(ctx.t)
            }
        }
    }
}

@Composable
internal fun KAmalXabar(a: KAmal) {
    a.xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
}

@Composable
internal fun KQator(content: @Composable () -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { content() }
}
