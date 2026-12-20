package uz.anncorp.smeta.core.fakt

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import kotlin.math.abs
import kotlin.math.floor

/*
 * EXACT decimal money arithmetic (port of frontend/src/lib/hisob-yadro/yaxlit.ts exact core; same results as SQL numeric).
 * A Double is taken as its SHORTEST decimal text (Double.toString: 0.1 -> 0.1, 1.005 -> 1.005), sums / products / quotients are BigDecimal-exact and
 * only the required step is rounded: ROUND(x, 2) half AWAY from zero (SQL round(numeric, 2)). Results go back to Double: exact to 15 significant digits
 * (|x| < 1e13 so'm with 2 decimals); sums do not depend on row order. Nothing is ever summed with binary float.
 */

internal fun bd(x: Double): BigDecimal = BigDecimal(x.toString())

/** ROUND(a, 2) half away from zero. */
internal fun tiyin(a: BigDecimal): BigDecimal = a.setScale(2, RoundingMode.HALF_UP)

private fun nol(r: Double): Double = if (r == 0.0) 0.0 else r

/** EXACT sum a + b (no rounding). Non-finite -> plain float result. */
fun qosh(a: Double, b: Double): Double = if (!a.isFinite() || !b.isFinite()) a + b else nol(bd(a).add(bd(b)).toDouble())

/** EXACT difference a - b. */
fun ayir(a: Double, b: Double): Double = qosh(a, -b)

/** EXACT sum of many (no rounding). */
fun jami(xs: Iterable<Double>): Double { var t = BigDecimal.ZERO; var chet = false; var f = 0.0; for (x in xs) { if (!x.isFinite()) { chet = true; f += x } else t = t.add(bd(x)) }; return if (chet) f + t.toDouble() else nol(t.toDouble()) }
fun jami(vararg xs: Double): Double = jami(xs.asIterable())

/** ROUND(a x b, 2). Non-finite -> NaN. */
fun kop2(a: Double, b: Double): Double = if (!a.isFinite() || !b.isFinite()) Double.NaN else nol(tiyin(bd(a).multiply(bd(b))).toDouble())

/** ROUND(a x b, n decimals), half away from zero. */
fun kopN(a: Double, b: Double, n: Int): Double = if (!a.isFinite() || !b.isFinite()) Double.NaN else nol(bd(a).multiply(bd(b)).setScale(n, RoundingMode.HALF_UP).toDouble())

/** ROUND(asos x foiz / 100, 2). */
fun foiz2(asos: Double, foiz: Double): Double = if (!asos.isFinite() || !foiz.isFinite()) Double.NaN else nol(tiyin(bd(asos).multiply(bd(foiz)).movePointLeft(2)).toDouble())

/** ROUND(a / b, 2), exact rational. b = 0 or non-finite -> NaN. */
fun bol2(a: Double, b: Double): Double {
    if (!a.isFinite() || !b.isFinite() || b == 0.0) return Double.NaN
    return nol(bd(a).divide(bd(b), 2, RoundingMode.HALF_UP).toDouble())
}

/** ROUND(a x b / c, 2), exact. */
fun kopBol2(a: Double, b: Double, c: Double): Double {
    if (!a.isFinite() || !b.isFinite() || !c.isFinite() || c == 0.0) return Double.NaN
    return nol(bd(a).multiply(bd(b)).divide(bd(c), 2, RoundingMode.HALF_UP).toDouble())
}

/** From an amount WITH VAT to WITHOUT VAT: ROUND(bilan / (1 + foiz/100), 2), exact (no 1.12 float). */
fun qqsAjrat2(bilan: Double, foiz: Double): Double {
    if (!bilan.isFinite() || !foiz.isFinite()) return Double.NaN
    return nol(bd(bilan).divide(BigDecimal.ONE.add(bd(foiz).movePointLeft(2)), 2, RoundingMode.HALF_UP).toDouble())
}

/** VAT on top: ROUND(summa x (1 + foiz/100), 2), exact. */
fun qqsOshir2(summa: Double, foiz: Double): Double {
    if (!summa.isFinite() || !foiz.isFinite()) return Double.NaN
    return nol(tiyin(bd(summa).multiply(BigDecimal.ONE.add(bd(foiz).movePointLeft(2)))).toDouble())
}

/**
 * ONLY for the SQL float8 path (`_t2_f2_narxda_v1`: (fakt::float8 * summa::float8) / hajm::float8, then round((abs(x) * 100)::numeric) - float8 -> numeric keeps
 * 15 significant digits). SQL is deliberately float8 there (Excel parity); the port repeats it exactly. Nowhere else: use [yaxlit2].
 */
fun yaxlitFloat8(x: Double): Double {
    if (!x.isFinite()) return x
    val a = BigDecimal(abs(x) * 100).round(MathContext(15, RoundingMode.HALF_UP)).toDouble() // JS Number((|x|*100).toPrecision(15))
    val r = floor(a + 0.5) / 100                                                             // JS Math.round(a) / 100
    if (r == 0.0) return 0.0
    return if (x < 0) -r else r
}
