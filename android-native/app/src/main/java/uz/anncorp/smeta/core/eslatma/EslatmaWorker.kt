package uz.anncorp.smeta.core.eslatma

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import uz.anncorp.smeta.MainActivity
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.NotifGroup
import uz.anncorp.smeta.core.data.Prefs
import uz.anncorp.smeta.core.db.AppDb
import uz.anncorp.smeta.core.db.MetaEntity
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.KutilmoqdaNatija
import uz.anncorp.smeta.core.qobiq.QobiqTopKlient
import uz.anncorp.smeta.feature.maydon.EslatmaGuruh
import uz.anncorp.smeta.feature.maydon.MaydonKeshApi
import uz.anncorp.smeta.feature.maydon.MaydonManba
import uz.anncorp.smeta.feature.maydon.Manba
import uz.anncorp.smeta.feature.maydon.eslatishReja
import uz.anncorp.smeta.feature.maydon.kuzatuv
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.TimeUnit

/*
 * Local reminders (no push server): a periodic job reads «Sizdan kutilmoqda» and the chosen object's remarks through the same readers as the
 * screens (live; the last answer when offline), and posts a notification only for what is new. The user's stored notification switches
 * (Settings -> groups muted on this device) are respected; without the POST_NOTIFICATIONS grant nothing is posted. A tap opens the page
 * that decides the item (deep link through [EslatmaHavola]).
 */

/** Stored setting group of a reminder group (Settings -> notification groups). */
fun EslatmaGuruh.sozlama(): NotifGroup = when (this) {
    EslatmaGuruh.TASDIQ -> NotifGroup.APPROVALS; EslatmaGuruh.XAT -> NotifGroup.LETTERS; EslatmaGuruh.MUDDAT -> NotifGroup.DEADLINES; EslatmaGuruh.BOSHQA -> NotifGroup.OTHER
}

/** A tapped reminder's target, waiting for the navigation host (web path `/admin/...` or `native:<route>`). */
object EslatmaHavola {
    const val EXTRA = "qurai_eslatma_havola"
    private val _kutilmoqda = MutableStateFlow<String?>(null)
    val kutilmoqda: StateFlow<String?> = _kutilmoqda.asStateFlow()
    fun qabul(i: Intent?) { i?.getStringExtra(EXTRA)?.takeIf { it.startsWith("/admin") || it.startsWith("native:") }?.let { _kutilmoqda.value = it } }
    fun ol(): String? = _kutilmoqda.value.also { _kutilmoqda.value = null }
}

@EntryPoint
@InstallIn(SingletonComponent::class)
interface EslatmaEntryPoint { fun api(): BffApi; fun db(): AppDb; fun prefs(): Prefs }

object Eslatmalar {
    private const val KANAL = "qurai_eslatma"
    private const val DAVRIY = "qurai-eslatma"
    private const val HOZIR = "qurai-eslatma-hozir"

    fun ruxsatBor(c: Context): Boolean = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    /** Every ~2 h with network; KEEP so a relaunch never stacks jobs. */
    fun rejala(c: Context) {
        val req = PeriodicWorkRequestBuilder<EslatmaWorker>(2, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(DAVRIY, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun hozir(c: Context) { WorkManager.getInstance(c).enqueueUniqueWork(HOZIR, ExistingWorkPolicy.REPLACE, OneTimeWorkRequestBuilder<EslatmaWorker>().build()) }

    internal fun kanal(c: Context) {
        if (Build.VERSION.SDK_INT >= 26) {
            val til = c.resources.configuration.locales[0].language
            c.getSystemService(NotificationManager::class.java)?.createNotificationChannel(NotificationChannel(KANAL, SiteI18n.t("Eslatmalar", til), NotificationManager.IMPORTANCE_DEFAULT))
        }
    }

    internal fun yubor(c: Context, id: Int, sarlavha: String, matn: String?, havola: String) {
        if (!ruxsatBor(c)) return
        val i = Intent(c, MainActivity::class.java).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP; putExtra(EslatmaHavola.EXTRA, havola) }
        val pi = PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(c, KANAL).setSmallIcon(R.drawable.ic_launcher_foreground).setContentTitle(sarlavha).setContentText(matn)
            .setAutoCancel(true).setContentIntent(pi).setPriority(NotificationCompat.PRIORITY_DEFAULT).build()
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        try { NotificationManagerCompat.from(c).notify(id, n) } catch (_: SecurityException) { /* grant withdrawn meanwhile: nothing posted */ }
    }
}

class EslatmaWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val c = applicationContext
        if (uz.anncorp.smeta.core.demo.Demo.enabled(c)) return Result.success()
        val ep = EntryPointAccessors.fromApplication(c, EslatmaEntryPoint::class.java)
        val db = ep.db(); val prefs = ep.prefs()
        val cid = prefs.selectedCompany.value ?: return Result.success()
        val kesh = MaydonKeshApi(ep.api(), db, faqatKesh = false)
        val kartalar = when (val r = QobiqTopKlient(kesh).kutilmoqda(cid)) { is KutilmoqdaNatija.Tayyor -> r.javob.qatorlar; else -> return Result.success() }
        val oid = db.meta().get("maydon_obyekt_$cid")?.toLongOrNull()
        val bugun = LocalDate.now(ZoneId.of("Asia/Tashkent")).toString()
        val kuz = oid?.let { (MaydonManba(kesh).eslatmalar(cid, it) as? Manba.Bor)?.let { e -> kuzatuv(bugun, e.qatorlar, null) } }
        val kalit = "eslatma_korilgan_$cid"
        val korilgan = db.meta().get(kalit)?.split('\n')?.filter { it.isNotBlank() }?.toSet()
        val muted = prefs.mutedGroups.value
        val reja = eslatishReja(kartalar, kuz, korilgan, { it.sozlama() !in muted })
        if (reja.yangi.isNotEmpty()) Eslatmalar.kanal(c)
        // Seen only once actually posted: without the grant the items stay «new» and come once notifications are allowed.
        val korildi = if (Eslatmalar.ruxsatBor(c)) reja.korilgan else (reja.korilgan - reja.yangi.map { it.kalit }.toSet())
        reja.yangi.forEach { e -> Eslatmalar.yubor(c, e.kalit.hashCode(), e.sarlavha, e.matn, e.havola) }
        db.meta().put(MetaEntity(kalit, korildi.take(500).joinToString("\n")))
        return Result.success()
    }
}
