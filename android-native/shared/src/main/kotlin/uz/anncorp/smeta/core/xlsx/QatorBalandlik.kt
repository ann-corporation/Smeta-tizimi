package uz.anncorp.smeta.core.xlsx

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** O'ralgan (wrap) matn uchun qator balandligini hisoblash — saytdagi `qator-balandlik.ts` bilan bir xil qoidalar (Excel o'zi kattalashtirmaydi). */
object QatorBalandlik {
    const val QATOR_PT = 13.0
    const val BELGI_KOEF = 1.15
    private val BOSH_JOY = Regex("[\\s\\u00A0\\u2000-\\u200A\\u202F\\u205F\\u3000\\uFEFF]+")
    private val KIRILL_KATTA = Regex("[А-ЯЁ]")

    /** Matn o'ralganda nechta qator egallaydi (so'z bo'yicha; sig'magan uzun so'z harf bo'yicha bo'linadi). */
    fun matnQatorSoni(matn: String, kenglik: Double): Int {
        if (matn.isEmpty()) return 1
        val sigadi = max(8, floor(kenglik * BELGI_KOEF).toInt())
        fun qatorSoni(q: String): Int {
            var n = 1; var joy = 0
            for (soz in q.split(BOSH_JOY).filter { it.isNotEmpty() }) {
                val l = soz.length
                if (joy == 0) { n += ceil(l.toDouble() / sigadi).toInt() - 1; joy = (l % sigadi).takeIf { it != 0 } ?: sigadi; continue }
                if (joy + 1 + l <= sigadi) { joy += 1 + l; continue }
                n += ceil(l.toDouble() / sigadi).toInt(); joy = (l % sigadi).takeIf { it != 0 } ?: sigadi
            }
            return n
        }
        return matn.split('\n').sumOf { qatorSoni(it) }
    }

    /** Matn uzunligi bo'yicha qator balandligi (pt); bir qator sig'sa null. [maks] > 0 — eng ko'p N matn qatori. */
    fun balandlik(matn: String, kenglik: Double, ptQator: Double = QATOR_PT, maks: Int = 0): Double? {
        if (matn.isEmpty()) return null
        val xom = matnQatorSoni(matn, kenglik)
        val q = if (maks > 0) min(maks, xom) else xom
        return if (q > 1) min(409.0, q * ptQator + 2) else null
    }

    class Katak(val matn: String?, val eni: Double, val yashirin: Boolean = false, val qalin: Boolean = false, val sz: Int = 10, val otstup: Int = 0)

    private fun katta(m: String) = m.length > 8 && m == m.uppercase() && KIRILL_KATTA.containsMatchIn(m)

    /** Qator balandligi — faqat ko'rinadigan MATN kataklaridan (son, yashirin va bo'sh katak hisobga olinmaydi). */
    fun qatorBalandligi(kataklar: List<Katak>, maks: Int = 0): Double? {
        var ht: Double? = null
        for (k in kataklar) {
            val m = k.matn
            if (k.yashirin || m.isNullOrEmpty()) continue
            val eni = max(4.0, k.eni - k.otstup * 1.5) * (10.0 / k.sz) * (if (k.qalin) 0.88 else 1.0) * (if (katta(m)) 0.72 else 1.0)
            val b = balandlik(m, eni, QATOR_PT * (k.sz / 10.0), maks)
            if (b != null) ht = max(ht ?: 0.0, b)
        }
        return ht
    }

    /** Formatlangan son ko'rinadigan belgilar uzunligi (minglik ajratgich + o'nlik) — ustun eni uchun (`sonUzunligi`). */
    fun sonUzunligi(x: Double, minO: Int, maxO: Int): Int {
        if (!x.isFinite()) return 1
        val a = abs(x)
        val s = String.format(java.util.Locale.ROOT, "%.${maxO}f", a).replace(Regex("0+$"), "")
        val nuqta = s.indexOf('.')
        val butun = if (nuqta < 0) s.length else nuqta
        var o = if (nuqta < 0) 0 else s.length - nuqta - 1
        o = max(minO, o)
        return butun + (max(butun, 1) - 1) / 3 + (if (o > 0) o + 1 else 0) + (if (x < 0) 1 else 0)
    }
}
