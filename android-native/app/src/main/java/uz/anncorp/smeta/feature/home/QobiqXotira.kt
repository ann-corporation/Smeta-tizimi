package uz.anncorp.smeta.feature.home

import android.content.Context
import uz.anncorp.smeta.core.qobiq.QobiqBoshTarkib

/**
 * What the site keeps in the browser for `/q` (pinned rows of Bosh, «Oxirgi ochilganlar»), per company, in the app's private preferences — the
 * Android twin of the Windows `%APPDATA%\QURAI\qobiq.properties`. The rules (toggle, newest-first, at most 8, encoding) are the shared
 * [QobiqBoshTarkib]. View state only: keys and names of things the user opened, no data and no credential.
 */
internal object QobiqXotira {
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("qobiq_xotira", Context.MODE_PRIVATE)

    fun pinlar(ctx: Context, cid: Long?): List<String> = QobiqBoshTarkib.pinOch(prefs(ctx).getString("pin.$cid", null))
    fun pinAlmashtir(ctx: Context, cid: Long?, kalit: String): List<String> =
        QobiqBoshTarkib.pinAlmashtirish(pinlar(ctx, cid), kalit).also { prefs(ctx).edit().putString("pin.$cid", QobiqBoshTarkib.pinKodla(it)).apply() }

    fun oxirgi(ctx: Context, cid: Long?): List<QobiqBoshTarkib.Oxirgi> = QobiqBoshTarkib.och(prefs(ctx).getString("ox.$cid", null))
    fun oxirgiYoz(ctx: Context, cid: Long?, o: QobiqBoshTarkib.Oxirgi): List<QobiqBoshTarkib.Oxirgi> =
        QobiqBoshTarkib.oxirgiQosh(oxirgi(ctx, cid), o).also { prefs(ctx).edit().putString("ox.$cid", QobiqBoshTarkib.kodla(it)).apply() }
}
