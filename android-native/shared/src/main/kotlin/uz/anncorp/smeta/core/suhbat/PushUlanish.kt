package uz.anncorp.smeta.core.suhbat

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.coroutines.resume

/*
 * F3 push qatlami (Windows va Android): saytdagi `frontend/src/push/pushMarkaz.ts` ning Kotlin nusxasi. Foydalanuvchining BITTA WebSocket'i
 * (`/api/suhbat-ws` -> SuhbatUser DO, Hibernation); server kichik hodisalarni itaradi (kontrakt: `workers/suhbat/kontrakt/v1/suhbat.schema.json`
 * `wsServer`): `salom{oq}`, `royxat`, `xabar`, `signal{k}` (bildirish | kutilmoqda | balans | versiya). Polling o'rniga: signal kelganda ekran
 * tegishli so'rovni BIR marta yangilaydi. WS tushganda ekran sekin zaxira (>= 10 daqiqa) bilan o'qiydi ([ZAXIRA_MS]).
 * Android: FCM yo'q (ilovada FCM klienti yo'q), shuning uchun ilova oldingi planda bo'lganda WS; fonda ulanish yopiladi.
 */

object PushSignal {
    const val BILDIRISH = "bildirish"
    const val KUTILMOQDA = "kutilmoqda"
    const val BALANS = "balans"
    const val VERSIYA = "versiya"
    val hammasi = setOf(BILDIRISH, KUTILMOQDA, BALANS, VERSIYA)
}

/** WS ulanmagan paytda (zaxira) ekranlar shuncha oraliqdan sekin o'qiydi (AGENTS §7.4). */
const val PUSH_ZAXIRA_MS = 600_000L

/** Server freymi (sof ajratish natijasi). */
sealed interface PushFreym {
    data class Salom(val oq: Map<String, Int>) : PushFreym
    data class Royxat(val suhbat: String, val oqilmagan: Int) : PushFreym
    data class Xabar(val suhbat: String) : PushFreym
    /** Boshqa a'zo [seq] gacha o'qidi. */
    data class Kursor(val suhbat: String, val u: Long, val seq: Long) : PushFreym
    data class Signal(val k: String, val kompaniyaId: Long?) : PushFreym
}

/** Ekranlarga uzatiladigan hodisalar ([PushFreym] dan `salom`siz; [Qayta] — uzilib qayta ulanganda o'tkazib yuborilganlarni o'qish uchun). */
sealed interface PushHodisa {
    data class Signal(val k: String, val kompaniyaId: Long?) : PushHodisa
    data class Xabar(val suhbat: String) : PushHodisa
    data class Kursor(val suhbat: String, val u: Long, val seq: Long) : PushHodisa
    data object Qayta : PushHodisa
}

data class PushHolat(val ochiq: Boolean = false, val oq: Map<String, Int> = emptyMap()) {
    /** Jami o'qilmagan suhbat xabarlari. */
    val oqilmagan: Int get() = oq.values.sum()
}

/** Bitta WS matnini ajratadi; noma'lum yoki buzuq freym — null (kelajakdagi orqaga mos freymlar e'tiborsiz qoladi). */
fun pushFreym(matn: String, json: Json = SUHBAT_JSON): PushFreym? {
    val o = runCatching { json.parseToJsonElement(matn) as? JsonObject }.getOrNull() ?: return null
    fun s(k: String) = (o[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
    return when (s("t")) {
        "salom" -> PushFreym.Salom(((o["oq"] as? JsonObject) ?: JsonObject(emptyMap())).mapNotNull { (k, v) ->
            (v as? JsonPrimitive)?.intOrNull?.takeIf { it > 0 }?.let { k to it }
        }.toMap())
        "royxat" -> {
            val e = o["element"] as? JsonObject ?: return null
            val id = (e["suhbat"] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
            PushFreym.Royxat(id, (e["oqilmagan"] as? JsonPrimitive)?.intOrNull ?: 0)
        }
        "xabar" -> {
            val x = o["xabar"] as? JsonObject ?: return null
            (x["suhbat"] as? JsonPrimitive)?.takeIf { it.isString }?.content?.let { PushFreym.Xabar(it) }
        }
        "kursor" -> {
            val u = (o["u"] as? JsonPrimitive)?.longOrNull ?: return null
            val seq = (o["seq"] as? JsonPrimitive)?.longOrNull ?: return null
            s("suhbat")?.let { PushFreym.Kursor(it, u, seq) }
        }
        "signal" -> s("k")?.takeIf { it in PushSignal.hammasi }?.let { PushFreym.Signal(it, (o["kompaniya_id"] as? JsonPrimitive)?.longOrNull) }
        else -> null
    }
}

/** Freymni holatga qo'llaydi (sof, testlanadi): `salom` xaritani almashtiradi, `royxat` bitta suhbat sonini yangilaydi. */
fun PushHolat.qollash(f: PushFreym): PushHolat = when (f) {
    is PushFreym.Salom -> copy(oq = f.oq)
    is PushFreym.Royxat -> copy(oq = if (f.oqilmagan > 0) oq + (f.suhbat to f.oqilmagan) else oq - f.suhbat)
    else -> this
}

/** Qayta ulanish kutishi: 1 s dan boshlab ikki barobar, ulanib bo'lmasa (503/401) 5 daqiqagacha. Ulanish ochilgach 1 s ga qaytadi. */
fun pushKutish(oldingi: Long, ochildi: Boolean, maks: Long = 300_000L): Long = if (ochildi) 1_000L else minOf(oldingi * 2, maks)

class PushUlanish(
    private val http: OkHttpClient,
    private val baseUrl: HttpUrl,
    private val json: Json = SUHBAT_JSON,
) {
    private val _holat = MutableStateFlow(PushHolat())
    val holat: StateFlow<PushHolat> = _holat.asStateFlow()
    private val _hodisa = MutableSharedFlow<PushHodisa>(extraBufferCapacity = 32, onBufferOverflow = BufferOverflow.DROP_OLDEST)
    val hodisa: SharedFlow<PushHodisa> = _hodisa.asSharedFlow()
    private var ish: Job? = null
    /** Shu klient bir marta ulangan: [toxtat] dan keyin ham (ilova fonga o'tib qaytdi) [PushHodisa.Qayta] beriladi. */
    @Volatile private var oldinOchilgan = false

    /** Ulanishni boshlaydi (takror chaqiruv zararsiz). Oldingi plan/oyna yopilganda [toxtat]. */
    @Synchronized
    fun boshla(scope: CoroutineScope) {
        if (ish?.isActive == true) return
        ish = scope.launch(Dispatchers.IO) { sikl() }
    }

    @Synchronized
    fun toxtat() {
        ish?.cancel(); ish = null
        _holat.value = PushHolat()
    }

    private suspend fun sikl() {
        var kutish = 1_000L
        while (true) {
            val ochildi = ulan()
            kutish = pushKutish(kutish, ochildi)
            delay(kutish)
        }
    }

    /** Bitta ulanish: yopilguncha to'xtaydi. Qaytadi: ochilganmi. */
    private suspend fun ulan(): Boolean = suspendCancellableCoroutine { cont ->
        val ochildi = AtomicBoolean(false)
        val bitdi = AtomicBoolean(false)
        val tugat = {
            _holat.update { it.copy(ochiq = false) }
            if (bitdi.compareAndSet(false, true) && cont.isActive) cont.resume(ochildi.get())
        }
        // Server tomon uzoq turadi: standart 45 s o'qish chegarasi o'chiriladi, uzilish protokol ping bilan seziladi.
        val mijoz = http.newBuilder().readTimeout(0, TimeUnit.MILLISECONDS).callTimeout(0, TimeUnit.MILLISECONDS).pingInterval(25, TimeUnit.SECONDS).build()
        val req = Request.Builder().url(baseUrl.resolve(WS_YOL)!!).build()
        val ws = mijoz.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                ochildi.set(true)
                _holat.update { it.copy(ochiq = true) }
                if (oldinOchilgan) _hodisa.tryEmit(PushHodisa.Qayta)
                oldinOchilgan = true
            }
            override fun onMessage(webSocket: WebSocket, text: String) {
                val f = pushFreym(text, json) ?: return
                _holat.update { it.qollash(f) }
                when (f) {
                    is PushFreym.Signal -> _hodisa.tryEmit(PushHodisa.Signal(f.k, f.kompaniyaId))
                    is PushFreym.Xabar -> _hodisa.tryEmit(PushHodisa.Xabar(f.suhbat))
                    is PushFreym.Kursor -> _hodisa.tryEmit(PushHodisa.Kursor(f.suhbat, f.u, f.seq))
                    else -> Unit
                }
            }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null) }
            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) { tugat() }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) { tugat() }
        })
        cont.invokeOnCancellation { ws.cancel(); _holat.update { it.copy(ochiq = false) } }
    }

    /** `x=1` (saytdagidek): server o'qildi (`kursor`) freymlarini ham yuboradi. */
    companion object { const val WS_YOL = "/api/suhbat-ws?x=1" }
}