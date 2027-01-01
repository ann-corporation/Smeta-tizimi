package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KTransport

/** An object of the current company, as the platform already lists it. */
data class AObyekt(val id: Long, val nom: String)

/** A cut of direct cost by category code (`t2_qator.kat`); null = the category is unknown. */
typealias AKesim = Map<String?, Double>

/** ИТОГО-4 without VAT; null = unknown (never 0). [taxminiy] = a part without a category was added without its markup. */
data class AUstamali(val summa: Double?, val taxminiy: Boolean = false)

/** Reads the markup of one object; null = it could not be read. The cascade is the app's single one (`shared` core/fakt), ui-common has no formula of its own. */
fun interface AUstama { suspend fun ol(obyektId: Long): ((AKesim) -> AUstamali)? }

/**
 * What a platform gives to a shared tool screen (Android `asbob/{kod}`, Windows `Mod`): the device transport, the translator (key = Uzbek text), the date and
 * the company's objects. Reads and writes use only the paths the device gateway already allows; the server decides on every permission.
 */
@Stable
class AsbobCtx(
    val tr: KTransport,
    val kompaniyaId: Long,
    val t: (String) -> String,
    /** `yyyy-mm-dd`. */
    val bugun: () -> String,
    val newOp: () -> String,
    val obyektlar: List<AObyekt> = emptyList(),
    /** The object chosen in the shell; null = the screen asks. */
    val obyektId: Long? = null,
    /** Wide window (Windows, tablet): tables instead of phone lists. */
    val keng: Boolean = false,
    /** Opens a site page inside the shell by its registry key with an optional query (`nakopitelniy?f3=shartnoma`); null = not available. */
    val openWeb: ((String) -> Unit)? = null,
    /** Direct cost -> the sum with markup (AGENTS 2b); null = the platform has none, the sum with markup is then shown as unknown. */
    val ustama: AUstama? = null,
)

internal fun KOut.Fail.aMatn(t: (String) -> String, yozuv: Boolean = false): String = when (kind) {
    KFail.OFFLINE -> t(if (yozuv) "Tarmoq yo‘q. Kiritilgani saqlanib turibdi, internet kelganda qayta bosing." else "Tarmoq yo‘q.")
    KFail.FORBIDDEN -> message ?: t("Bu bo‘limga ruxsatingiz yo‘q.")
    KFail.STALE -> message ?: t("Ma’lumot o‘zgargan. Yangilab, qayta urinib ko‘ring.")
    else -> message ?: t(if (yozuv) "Saqlanmadi." else "O‘qib bo‘lmadi.")
}

/** Loads by [kalit]; the error names its reason and offers a retry. [chiz] gets the value and a reload action. */
@Composable
internal fun <T> AYukla(ctx: AsbobCtx, kalit: Any?, oqi: suspend () -> KOut<T>, chiz: @Composable (T, () -> Unit) -> Unit) {
    var javob by remember(kalit) { mutableStateOf<KOut<T>?>(null) }
    var urinish by remember(kalit) { mutableStateOf(0) }
    LaunchedEffect(kalit, urinish) { javob = oqi() }
    when (val j = javob) {
        null -> QLoading()
        is KOut.Fail -> QError(j.aMatn(ctx.t), onRetry = if (j.kind == KFail.FORBIDDEN) null else ({ javob = null; urinish++ }))
        is KOut.Ok -> chiz(j.v) { urinish++ }
    }
}

/** One write at a time. The form is never cleared on a failure, so nothing typed is lost when the network drops. */
@Stable
internal class AAmal {
    var band by mutableStateOf(false)
        private set
    var xabar by mutableStateOf<Pair<Boolean, String>?>(null)

    fun <R> bajar(scope: CoroutineScope, ctx: AsbobCtx, okMatn: String, blok: suspend () -> KOut<R>, onOk: (R) -> Unit = {}) {
        if (band) return
        band = true; xabar = null
        scope.launch {
            try {
                when (val r = blok()) {
                    is KOut.Ok -> { xabar = true to ctx.t(okMatn); onOk(r.v) }
                    is KOut.Fail -> xabar = false to r.aMatn(ctx.t, yozuv = true)
                }
            } finally { band = false }
        }
    }
}

@Composable
internal fun AAmalXabar(a: AAmal) { a.xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) } }

/** Scrolling page with the shared spacing. A screen that holds a `QTable` uses its own `Column(Modifier.fillMaxSize())` (a table needs a bounded height). */
@Composable
internal fun ASahifa(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content)

/** The object picker of a tool that works on one object; starts with the shell's object. [bosh] = «all objects» text (null = an object is required). */
@Composable
internal fun AObyektTanla(ctx: AsbobCtx, tanlangan: Long?, onTanla: (Long?) -> Unit, modifier: Modifier = Modifier, bosh: String? = null, sarlavha: String = "Obyekt") {
    val bandlar: List<AObyekt?> = (if (bosh != null) listOf<AObyekt?>(null) else emptyList()) + ctx.obyektlar
    val joriy = ctx.obyektlar.firstOrNull { it.id == tanlangan }
    QSelect(
        joriy, bandlar, { it?.nom ?: ctx.t(bosh.orEmpty()) }, { onTanla(it?.id) }, modifier,
        placeholder = ctx.t(bosh ?: "Obyekt tanlang"), title = ctx.t(sarlavha), minWidth = 240,
    )
}
