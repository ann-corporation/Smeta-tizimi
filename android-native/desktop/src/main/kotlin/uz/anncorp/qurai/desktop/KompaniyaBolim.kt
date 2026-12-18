package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.kompaniya.KContext
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.KompaniyaApi
import uz.anncorp.qurai.ui.kompaniya.KompaniyaBolimi
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.fetchPermissions
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqKompaniya
import uz.anncorp.smeta.core.qobiq.QobiqSozlamaBolim
import java.util.UUID
import java.security.SecureRandom
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.toComposeImageBitmap
import uz.anncorp.qurai.ui.kompaniya.KFayl

/** The one cryptographic random source of the temporary-password generator (never a weak fallback). */
private val rnd = SecureRandom()

/**
 * Variant A «Kompaniya» (rail, `kim = ruxsatli`): the sections of the site's `/q/kompaniya` from the registry (`sozlama`, qatlam kompaniya), no list of our own.
 * ALL seven sections are native now (ui-common `KompaniyaBolimi`, the same screens as Android): reads AND writes go through the app's existing BFF paths with the site's
 * request bodies, online only (offline = a clear message). Step-up is the app's existing lock/confirm (ApiClient). Logo (native file picker), activity, invite links,
 * service offers, departments, temporary passwords, the design editor and the audit date filter are native too. Only what is not ported (data export, invitations by login
 * and company invitations) is a «saytda» button ([openWebSigned]); a registry section without a screen still opens on the site.
 */
@Composable
fun KompaniyaBolim(sv: Services, place: Workplace?, tick: Int) {
    val lang = I18n.lang
    val scope = rememberCoroutineScope()
    var perms by remember(place?.companyId) { mutableStateOf<Set<String>?>(null) }
    LaunchedEffect(place?.companyId, sv.demo) {
        val id = place?.companyId ?: return@LaunchedEffect
        perms = if (sv.demo) null else runCatching { fetchPermissions(sv.api, id) }.getOrNull()
    }
    val bolimlar = remember(place, perms) { QobiqKompaniya.bolimlar(place, perms) }
    var tanlangan by remember(place?.companyId) { mutableStateOf<String?>(null) }
    val faol = bolimlar.firstOrNull { it.kod == tanlangan } ?: bolimlar.firstOrNull()
    if (place == null) { QLoading(); return }
    if (faol == null) { QHint(SiteI18n.t("Kompaniya sozlamalariga ruxsat yo'q", lang)); return }
    val ctx = remember(place, lang, sv) {
        val tr = KTransport { path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
        KContext(
            api = KompaniyaApi(tr, place.companyId) { UUID.randomUUID().toString() },
            kompaniyaNom = place.nom, direktor = QobiqKompaniya.direktor(place), admin = QobiqKompaniya.admin(place),
            t = { SiteI18n.t(it, lang) }, nowEpochDay = { System.currentTimeMillis() / 86_400_000L },
            openWeb = { kod -> scope.launch { openWebSigned(sv, QobiqKompaniya.BILET_YOL, QobiqKompaniya.vebYol(kod)) } },
            saytManzil = BuildInfo.API_BASE,
            tasodifiy = { n -> ByteArray(n).also { rnd.nextBytes(it) } },
            logoTanla = { qayta ->
                scope.launch {
                    val f = withContext(Dispatchers.IO) {
                        runCatching { pickFile(SiteI18n.t("Kompaniya logosi", lang), imagesOnly = true)?.let { KFayl(it.name, it.readBytes()) } }.getOrNull()
                    }
                    qayta(f)
                }
            },
            rasm = { bytes, mod ->
                val img = remember(bytes) { runCatching { org.jetbrains.skia.Image.makeFromEncoded(bytes).toComposeImageBitmap() }.getOrNull() }
                if (img != null) Image(img, null, mod)
            },
            utcSiljish = { ms -> java.util.TimeZone.getDefault().getOffset(ms) / 60_000 },
        )
    }
    Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        Column(Modifier.width(260.dp).fillMaxHeight().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(place.nom.ifBlank { SiteI18n.t("Kompaniya", lang) }, style = Q.type.titleMedium, color = Q.colors.text, maxLines = 2)
            bolimlar.forEach { b ->
                QButton(SiteI18n.t(b.nom, lang), { tanlangan = b.kod }, Modifier.fillMaxWidth(), kind = if (b.kod == faol.kod) QButtonKind.Primary else QButtonKind.Ghost)
            }
        }
        Box(Modifier.weight(1f).fillMaxHeight()) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(SiteI18n.t(faol.nom, lang), style = Q.type.titleLarge, color = Q.colors.text)
                faol.izoh?.let { QHint(SiteI18n.t(it, lang)) }
                when (QobiqKompaniya.yol(faol.kod)) {
                    QobiqKompaniya.Yol.NATIV -> key(faol.kod, tick) { KompaniyaBolimi(faol.kod, ctx) }
                    QobiqKompaniya.Yol.VEB -> KompaniyaVeb(faol) { scope.launch { openWebSigned(sv, QobiqKompaniya.BILET_YOL, QobiqKompaniya.vebYol(faol.kod)) } }
                }
            }
        }
    }
}

/** A registry section the app has no screen for yet: opens on the site (never silently missing). */
@Composable
private fun KompaniyaVeb(b: QobiqSozlamaBolim, onOch: () -> Unit) {
    val lang = I18n.lang
    uz.anncorp.qurai.ui.components.QPanel {
        QHint(SiteI18n.t("Bu bo'lim saytda ochiladi (kirishingiz saqlanadi)", lang))
        QButton(SiteI18n.t("Saytda ochish", lang), onOch, kind = QButtonKind.Primary)
    }
}
