package uz.anncorp.smeta.feature.haydovchi

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationManager
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import uz.anncorp.smeta.feature.logistika.Havola
import uz.anncorp.smeta.feature.logistika.Nuqta
import uz.anncorp.smeta.feature.logistika.nuqta
import kotlin.coroutines.resume

/* One position when a button is pressed (never in the background), and «open in navigator». */

internal val JOY_RUXSATLARI = arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)

internal fun joyRuxsatiBor(c: Context) = JOY_RUXSATLARI.any { ContextCompat.checkSelfPermission(c, it) == PackageManager.PERMISSION_GRANTED }

internal data class Fix(val nuqta: Nuqta, val aniqlikM: Double?)

/** One current fix within [muddatMs]; null = no permission, location off or no answer. */
@SuppressLint("MissingPermission")
internal suspend fun joriyJoy(c: Context, muddatMs: Long = 6000): Fix? {
    if (!joyRuxsatiBor(c)) return null
    val lm = c.getSystemService(LocationManager::class.java) ?: return null
    val p = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
        .sortedBy { if (it == LocationManager.NETWORK_PROVIDER) 0 else 1 }
        .firstOrNull { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) } ?: return null
    return withTimeoutOrNull(muddatMs) {
        suspendCancellableCoroutine<Fix?> { k ->
            val bekor = androidx.core.os.CancellationSignal()
            k.invokeOnCancellation { bekor.cancel() }
            runCatching {
                LocationManagerCompat.getCurrentLocation(lm, p, bekor, ContextCompat.getMainExecutor(c)) { l ->
                    val n = l?.let { nuqta(it.latitude, it.longitude) }
                    if (k.isActive) k.resume(n?.let { Fix(it, if (l.hasAccuracy()) l.accuracy.toDouble() else null) })
                }
            }.onFailure { if (k.isActive) k.resume(null) }
        }
    }
}

/** Tries each link until an app takes it; false = nothing on the phone can show a route. */
internal fun navigatorOch(c: Context, havolalar: List<Havola>): Boolean = havolalar.any { h ->
    try {
        c.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(h.uri)).apply { h.paket?.let { setPackage(it) }; addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) })
        true
    } catch (_: ActivityNotFoundException) {
        false
    } catch (_: SecurityException) {
        false
    }
}
