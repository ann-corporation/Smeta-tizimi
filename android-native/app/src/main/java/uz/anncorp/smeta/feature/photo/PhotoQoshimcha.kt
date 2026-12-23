package uz.anncorp.smeta.feature.photo

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.ui.WorkCard
import uz.anncorp.smeta.feature.maydon.FOTO_OMBOR_KIRIM_SABAB
import uz.anncorp.smeta.feature.maydon.FOTO_OMBOR_KIRIM_YOZUVCHI
import uz.anncorp.smeta.feature.maydon.FaktYozuv

/*
 * Photo review additions: attach to one fact entry of the last days (manba 'fakt', server-validated), an optional position stamp (permission
 * asked only when switched on; the photo goes without it), the shot date from EXIF, and the warehouse-receipt attach button kept disabled with
 * its reason until a server writer exists ([FOTO_OMBOR_KIRIM_YOZUVCHI]).
 */

@Composable
private fun t(k: String): String = SiteI18n.t(k, LocalConfiguration.current.locales[0].language)

private fun sanaKor(s: String) = s.split('-').reversed().joinToString(".")

@Composable
internal fun FaktBogla(ui: PhotoUi, vm: PhotoViewModel) {
    var ochiq by remember { mutableStateOf(false) }
    WorkCard(onClick = { vm.faktlarniOqi(); ochiq = true }) {
        Row(Modifier.padding(14.dp).heightIn(min = 40.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(t("Fakt yozuviga biriktirish"), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                val f = ui.fakt
                Text(f?.let { listOfNotNull(it.kod, it.nom).joinToString(" ") + " · " + sanaKor(it.sana) } ?: t("Tanlanmagan"),
                    style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            if (ui.fakt != null) IconButton(onClick = { vm.setFakt(null) }) { Icon(Icons.Filled.Clear, t("Olib tashlash")) }
            else Text(t("Tanlash"), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
        }
    }
    val sana = ui.fakt?.sana ?: ui.photo?.sana?.toString()
    Text(t("Foto sanasi") + ": " + (sana?.let(::sanaKor) ?: t("bugun")) + if (ui.fakt == null && ui.photo?.sana != null) " (EXIF)" else "",
        style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
    if (ochiq) AlertDialog(
        onDismissRequest = { ochiq = false },
        title = { Text(t("Oxirgi 7 kun fakti")) },
        text = {
            val l = ui.faktlar
            when {
                l == null && ui.faktSabab != null -> Text(t("Ma’lumot yo‘q") + " (" + t(ui.faktSabab) + ")", color = MaterialTheme.colorScheme.error)
                l == null -> androidx.compose.material3.LinearProgressIndicator(Modifier.fillMaxWidth())
                l.isEmpty() -> Text(t("Oxirgi 7 kunda fakt yozilmagan"))
                else -> LazyColumn(Modifier.heightIn(max = 360.dp), contentPadding = PaddingValues(vertical = 4.dp)) {
                    items(l, key = { it.aktQatorId ?: it.qatorId }) { f: FaktYozuv ->
                        Column(Modifier.fillMaxWidth().clickable { vm.setFakt(f); ochiq = false }.heightIn(min = 48.dp).padding(vertical = 8.dp)) {
                            Text(sanaKor(f.sana) + " · " + uz.anncorp.smeta.feature.maydon.r3(f.hajm).toString().removeSuffix(".0") + " " + (f.birlik ?: ""), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                            Text(listOfNotNull(f.kod, f.nom).joinToString(" "), style = MaterialTheme.typography.bodyMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = { ochiq = false }) { Text(t("Yopish")) } },
    )
}

private fun joyRuxsat(c: Context) = ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
    ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

/** One current fix (network or GPS provider, whichever is on); null when off or unavailable. */
@SuppressLint("MissingPermission")
private fun joyOl(c: Context, natija: (Pair<Double, Double>?) -> Unit) {
    if (!joyRuxsat(c)) { natija(null); return }
    val lm = c.getSystemService(LocationManager::class.java) ?: run { natija(null); return }
    val p = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER).firstOrNull { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) } ?: run { natija(null); return }
    runCatching {
        LocationManagerCompat.getCurrentLocation(lm, p, null as androidx.core.os.CancellationSignal?, ContextCompat.getMainExecutor(c)) { l -> natija(l?.let { it.latitude to it.longitude }) }
    }.onFailure { natija(null) }
}

@Composable
internal fun JoyStamp(ui: PhotoUi, vm: PhotoViewModel) {
    val c = LocalContext.current
    var izoh by remember { mutableStateOf<String?>(null) }
    val sora = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        if (r.values.any { it }) { izoh = "Joylashuv aniqlanmoqda…"; joyOl(c) { p -> vm.setJoy(p); izoh = if (p == null) "Joylashuv aniqlanmadi — foto joylashuvsiz yuboriladi" else null } }
        else { vm.setJoy(null); izoh = "Ruxsat berilmadi — foto joylashuvsiz yuboriladi" }
    }
    val exifBor = ui.photo?.lat != null
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(t("Joylashuvni qo‘shish"), style = MaterialTheme.typography.bodyMedium)
            Text(t(if (exifBor) "Rasmdagi joylashuv qo‘shiladi" else "Hozirgi joylashuv so‘raladi; ixtiyoriy"), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            izoh?.let { Text(t(it), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.tertiary) }
        }
        Spacer(Modifier.width(12.dp))
        Switch(checked = ui.includeGps, onCheckedChange = { on ->
            when {
                !on -> vm.setGps(false)
                exifBor || ui.joy != null -> vm.setGps(true)
                joyRuxsat(c) -> { izoh = "Joylashuv aniqlanmoqda…"; joyOl(c) { p -> vm.setJoy(p); izoh = if (p == null) "Joylashuv aniqlanmadi — foto joylashuvsiz yuboriladi" else null } }
                else -> sora.launch(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION))
            }
        })
    }
}

/** Warehouse receipt attach: drawn, disabled, with the reason, until the server has a writer for it. */
@Composable
internal fun OmborKirimTugma() {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        OutlinedButton(onClick = {}, enabled = FOTO_OMBOR_KIRIM_YOZUVCHI, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text(t("Ombor kirimiga biriktirish")) }
        if (!FOTO_OMBOR_KIRIM_YOZUVCHI) Text(t(FOTO_OMBOR_KIRIM_SABAB), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Every site key the photo additions show (unit test: each has Russian and English). */
val FOTO_QOSHIMCHA_KALITLARI = listOf(
    "Fakt yozuviga biriktirish", "Tanlanmagan", "Olib tashlash", "Tanlash", "Foto sanasi", "bugun", "Oxirgi 7 kun fakti", "Ma’lumot yo‘q", "Oxirgi 7 kunda fakt yozilmagan",
    "Yopish", "Joylashuv aniqlanmoqda…", "Joylashuv aniqlanmadi — foto joylashuvsiz yuboriladi", "Ruxsat berilmadi — foto joylashuvsiz yuboriladi",
    "Joylashuvni qo‘shish", "Rasmdagi joylashuv qo‘shiladi", "Hozirgi joylashuv so‘raladi; ixtiyoriy", "Ombor kirimiga biriktirish", FOTO_OMBOR_KIRIM_SABAB, "Fakt o‘qilmadi",
)
