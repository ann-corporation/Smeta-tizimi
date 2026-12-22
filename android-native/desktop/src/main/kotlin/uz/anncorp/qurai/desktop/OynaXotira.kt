package uz.anncorp.qurai.desktop

/**
 * Window size, position and «maximised» remembered between runs (%APPDATA%\QURAI\window.txt, one line `x;y;w;h;max`, dp). View state only.
 * A saved place that is off every screen now (monitor unplugged) or absurdly small is not used: the window opens centred at the default size.
 */
object OynaXotira {
    data class Joy(val x: Int?, val y: Int?, val w: Int, val h: Int, val max: Boolean)

    val SUKUT = Joy(null, null, 1360, 820, false)
    const val MIN_W = 720
    const val MIN_H = 480

    private val file = java.io.File(AppPaths.root, "window.txt")

    fun oqi(matn: String?): Joy {
        val q = matn?.trim()?.split(';') ?: return SUKUT
        if (q.size != 5) return SUKUT
        val w = q[2].toIntOrNull() ?: return SUKUT
        val h = q[3].toIntOrNull() ?: return SUKUT
        if (w < MIN_W || h < MIN_H || w > 10_000 || h > 10_000) return SUKUT
        return Joy(q[0].toIntOrNull(), q[1].toIntOrNull(), w, h, q[4] == "1")
    }

    fun yoz(j: Joy): String = listOf(j.x?.toString().orEmpty(), j.y?.toString().orEmpty(), j.w, j.h, if (j.max) 1 else 0).joinToString(";")

    /** The saved top-left corner is kept only when it lies on one of [ekranlar] (x, y, w, h); otherwise the window is centred. */
    fun ekranda(j: Joy, ekranlar: List<IntArray>): Joy {
        val x = j.x ?: return j
        val y = j.y ?: return j
        val ichida = ekranlar.any { r -> x + 40 >= r[0] && x + 40 < r[0] + r[2] && y + 20 >= r[1] && y + 20 < r[1] + r[3] }
        return if (ichida) j else j.copy(x = null, y = null)
    }

    fun yukla(): Joy {
        val j = oqi(runCatching { file.readText() }.getOrNull())
        val ekranlar = runCatching {
            java.awt.GraphicsEnvironment.getLocalGraphicsEnvironment().screenDevices.map { d ->
                val b = d.defaultConfiguration.bounds; val s = d.defaultConfiguration.defaultTransform.scaleX
                intArrayOf((b.x / s).toInt(), (b.y / s).toInt(), (b.width / s).toInt(), (b.height / s).toInt())
            }
        }.getOrDefault(emptyList())
        return if (ekranlar.isEmpty()) j.copy(x = null, y = null) else ekranda(j, ekranlar)
    }

    fun saqla(j: Joy) { runCatching { file.writeText(yoz(j)) } }
}
