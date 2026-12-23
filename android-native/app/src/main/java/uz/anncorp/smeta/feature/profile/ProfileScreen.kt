package uz.anncorp.smeta.feature.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QMenQator
import uz.anncorp.qurai.ui.nav.QMenQatorUi
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.BuildConfig
import uz.anncorp.smeta.R
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqMen
import uz.anncorp.smeta.core.qobiq.QobiqNishon
import uz.anncorp.smeta.feature.home.HomeState
import uz.anncorp.smeta.feature.home.RoleChip

/** Men bo'limi belgisi (saytdagi `sozlama/guruhlar.ts` `SOZLAMA_IKON` bilan bir ma'noda; ilovadagi lucide to'plamidan). Bo'limlarning O'ZI reestrda. */
private fun menBelgi(kod: String): ImageVector = when (kod) {
    "profil" -> QIcons.User; "kirish" -> QIcons.LogIn; "pin" -> QIcons.Lock; "seans" -> QIcons.History; "bildirish" -> QIcons.Bell; "imzo" -> QIcons.PenLine
    "korinish" -> QIcons.Eye; "maxfiylik" -> QIcons.ShieldCheck; "xizmatlar" -> QIcons.Briefcase; "kompaniyalarim" -> QIcons.Building2; "token" -> QIcons.Coins
    "korzinka" -> QIcons.Trash2; else -> QIcons.Settings
}

/**
 * «Men» (saytdagi `/q/men`): Windows profil menyusi bilan BITTA ro'yxat — shared [QobiqMen.menTab] (sozlama qatlamlari: Kompaniya faqat ruxsatli rolga,
 * keyin reestrdagi Men bo'limlari, oxirida «Tizimdan chiqish»). Bo'limning ilovada ekrani bo'lsa o'sha ochiladi, bo'lmasa sayt sahifasi qobiq ichida.
 */
@Composable
fun ProfileScreen(
    state: HomeState, bandlar: List<QobiqMen.Band>, kabinet: String?, onOch: (QobiqNishon) -> Unit, onKabinet: () -> Unit, onSwitch: () -> Unit, onSignOut: () -> Unit,
    onInvite: () -> Unit = {}, onInvites: () -> Unit = {}, onSettings: () -> Unit = {},
    /** The «Haydovchi rejimi» switch; null = this person has no driver job beside the others. */
    haydovchiRejimi: (() -> Unit)? = null,
) {
    val til = LocalContext.current.resources.configuration.locales[0].language
    val kompaniya = bandlar.filterIsInstance<QobiqMen.Band.Qatlam>().map { it.bolim }
    val bolimlar = bandlar.filterIsInstance<QobiqMen.Band.Bolim>().map { it.bolim }
    val chiqish = QobiqMen.Band.Chiqish in bandlar
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(vertical = 8.dp)) {
        Column(Modifier.padding(horizontal = Q.layout.gutter)) {
            uz.anncorp.smeta.feature.settings.ProfileHeader(fallbackName = state.session?.email.orEmpty(), onOpen = onSettings)
            val sel = state.selected
            if (sel != null) {
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(sel.nom, style = MaterialTheme.typography.bodyMedium, color = Q.colors.textDim, modifier = Modifier.weight(1f, fill = false))
                    if (sel.rol.isNotBlank()) RoleChip(sel.rol)
                }
            }
            Spacer(Modifier.height(8.dp))
        }
        QDivider()
        kompaniya.forEach { b -> QMenQatorUi(QMenQator(b.kod, SiteI18n.t(b.nom, til), state.selected?.nom, QIcons.byName[b.belgi] ?: QIcons.Building2)) { onOch(QobiqNishon.Bolim(b.kod)) } }
        // Sections that are not on the phone's bottom bar and are not a settings layer (Logistika): reached from here.
        uz.anncorp.smeta.core.qobiq.QobiqNav.menOrqali(state.selected).filter { s -> kompaniya.none { it.kod == s.kod } && s.kod == "logistika" }.forEach { b ->
            QMenQatorUi(QMenQator(b.kod, SiteI18n.t(b.nom, til), null, QIcons.byName[b.belgi] ?: QIcons.Truck)) { onOch(QobiqNishon.Bolim(b.kod)) }
        }
        if (haydovchiRejimi != null) QMenQatorUi(QMenQator("haydovchi_rejimi", SiteI18n.t("Haydovchi rejimi", til), SiteI18n.t("Faqat yuk, reys va daromad", til), QIcons.Truck), onClick = haydovchiRejimi)
        if (kabinet != null) QMenQatorUi(QMenQator("kabinet", stringResource(R.string.ws_cabinet_switch), kabinet, QIcons.Users), onClick = onKabinet)
        bolimlar.forEach { b ->
            QMenQatorUi(QMenQator(b.kod, SiteI18n.t(b.nom, til), b.izoh?.let { SiteI18n.t(it, til) }, menBelgi(b.kod))) { onOch(QobiqNishon.Sozlama("men", b.kod)) }
        }
        QDivider()
        Column(Modifier.padding(horizontal = Q.layout.gutter)) {
            if (uz.anncorp.smeta.core.data.Features.USERNAME) {
                Spacer(Modifier.height(16.dp))
                uz.anncorp.smeta.feature.people.UsernameSection(onInvite = onInvite, onInvites = onInvites)
            }
            Spacer(Modifier.height(20.dp))
            if (chiqish) Button(
                onClick = onSignOut, modifier = Modifier.fillMaxWidth().height(52.dp), shape = MaterialTheme.shapes.medium,
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.errorContainer, contentColor = MaterialTheme.colorScheme.onErrorContainer),
            ) { Text(stringResource(R.string.profile_logout), style = MaterialTheme.typography.titleMedium) }
            Spacer(Modifier.height(12.dp))
            Text(stringResource(R.string.profile_version, BuildConfig.VERSION_NAME), style = MaterialTheme.typography.bodySmall, color = Q.colors.textDim, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(16.dp))
        }
    }
}
