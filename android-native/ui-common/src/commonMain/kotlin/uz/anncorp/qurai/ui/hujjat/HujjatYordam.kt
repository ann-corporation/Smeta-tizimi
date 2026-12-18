package uz.anncorp.qurai.ui.hujjat

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.log10
import kotlin.math.pow

/** Saytdagi `yaxlit2` (frontend/src/lib/hisob-yadro/yaxlit.ts): 2 xonagacha yaxlitlash, `toPrecision(15)` bilan yuzaki xatoni yo'qotadi, −0 yo'q. */
fun yaxlit2Sayt(x: Double): Double {
    if (!x.isFinite()) return x
    var a = abs(x) * 100
    if (a > 0) {
        val sc = 10.0.pow(14 - floor(log10(a)).toInt())
        a = floor(a * sc + 0.5) / sc   // 15 muhim raqam
    }
    val r = floor(a + 0.5) / 100
    if (r == 0.0) return 0.0
    return if (x < 0) -r else r
}

/** Saytdagi `nullJami`: ma'lum qiymatlar yig'indisi (yaxlitlangan); hammasi noma'lum bo'lsa summa null (0 emas). */
class NullJami(val summa: Double?, val nomalum: Int)

fun nullJami(qiymatlar: List<Double?>): NullJami {
    var s = 0.0; var bor = false; var nomalum = 0
    for (q in qiymatlar) {
        if (q == null || !q.isFinite()) { nomalum++; continue }
        s += q; bor = true
    }
    return NullJami(if (bor) yaxlit2Sayt(s) else null, nomalum)
}

/** `dd.MM.yyyy` (saytdagi `ddmmyyyy`: ISO sananing birinchi 10 belgisi teskari); bo'sh/null — null. */
fun ddmmyyyy(iso: String?): String? = iso?.takeIf { it.isNotEmpty() }?.take(10)?.split('-')?.reversed()?.joinToString(".")

/** Saytdagi `faylQismi`: boshqaruv belgilari `_`, taqiqlangan belgilar `_`, bo'shliqlar bitta, qirqish. */
fun faylQismi(value: String?, uzunlik: Int = 80): String =
    (value ?: "").map { if (it.code < 32) '_' else it }.joinToString("").replace(Regex("[\\\\/:*?\"<>|]"), "_").replace(Regex("\\s+"), " ").trim().take(uzunlik).trim()

/** Saytdagi `hujjatFaylNomi`: `<Obyekt>_<Hujjat>_<davr>.xlsx` (bo'sh qismlar tashlanadi). */
fun hujjatFaylNomi(hujjat: String, obyekt: String? = null, davr: String? = null, kengaytma: String = "xlsx"): String =
    (listOf(faylQismi(obyekt), faylQismi(hujjat, 60), faylQismi(davr, 30)).filter { it.isNotEmpty() }.joinToString("_").ifEmpty { "ДОКУМЕНТ" }) + "." + kengaytma
