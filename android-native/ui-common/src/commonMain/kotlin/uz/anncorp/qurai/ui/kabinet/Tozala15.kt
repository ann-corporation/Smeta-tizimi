package uz.anncorp.qurai.ui.kabinet

/** JS `Number(a.toPrecision(15))` (a >= 0): ikkilik kasr xatosini 15 muhim raqamga tozalaydi. Android va Windows JVM'da BigDecimal bilan (commonMain'da yo'q). */
internal expect fun tozala15(a: Double): Double
