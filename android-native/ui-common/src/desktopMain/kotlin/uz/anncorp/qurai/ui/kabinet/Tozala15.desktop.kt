package uz.anncorp.qurai.ui.kabinet

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode

internal actual fun tozala15(a: Double): Double = BigDecimal(a).round(MathContext(15, RoundingMode.HALF_UP)).toDouble()
