package uz.anncorp.smeta.feature.maydon

import uz.anncorp.smeta.feature.naryad.canAcceptNaryad

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import uz.anncorp.smeta.core.i18n.SiteI18n

/*
 * «Obyektda» — the on-site quick actions at the top of Bugun: the foreman, master, PTO engineer, storekeeper and driver reach each of their
 * daily actions in at most three taps from Bosh (Bugun -> action -> the action's own screen). Only actions the user can see are drawn (the same
 * module gate as the hub; the server re-checks every write), ordered by the role's day. Labels are the site's own Uzbek keys (SiteI18n).
 */

enum class MaydonAmal(val kalit: String, val modul: String?) {
    KUTILMOQDA("Sizdan kutilmoqda", null),
    FAKT("Fakt kiritish", "fakt"),
    FOTO("Foto-dalil", "foto"),
    JURNAL("Ish jurnali", null),
    KIRIM("Kirim", "ombor"),
    ZAYAVKA("Zayavka", null),
    AOSR("AOSR", "aosr"),
    HSE("Mehnat muhofazasi", null),
    REYS("Haydovchi", "haydovchi"),
    AI("AI yordamchi", "jarvis"),
    BILDIRISH("Bildirishnomalar", null),
    HOLAT("Bugungi holat", null),
    NARYAD("Naryad qabuli", "naryad"),
}

private val RAHBARLAR = setOf("superadmin", "admin", "boss", "rahbar", "director")
private val ISH_BOSHI = setOf("prorab", "usta", "brigadir", "muhandis")
private val HSE_ROLLAR = RAHBARLAR + ISH_BOSHI + setOf("pto", "mehnat_muhofaza")
private val JURNAL_ROLLAR = RAHBARLAR + setOf("prorab", "pto", "muhandis")
private val ZAYAVKA_ROLLAR = RAHBARLAR + setOf("prorab", "pto", "taminotchi", "omborchi")

/** Role's day order: the first actions are the ones that role does most on site. Unlisted actions follow in the enum order. */
private fun tartib(rol: String): List<MaydonAmal> = when (rol) {
    "omborchi", "taminotchi" -> listOf(MaydonAmal.KIRIM, MaydonAmal.ZAYAVKA, MaydonAmal.FOTO)
    "pto" -> listOf(MaydonAmal.AOSR, MaydonAmal.FAKT, MaydonAmal.JURNAL, MaydonAmal.FOTO, MaydonAmal.HSE)
    "haydovchi" -> listOf(MaydonAmal.REYS)
    in ISH_BOSHI -> listOf(MaydonAmal.FAKT, MaydonAmal.FOTO, MaydonAmal.JURNAL, MaydonAmal.HSE, MaydonAmal.ZAYAVKA, MaydonAmal.HOLAT, MaydonAmal.NARYAD, MaydonAmal.AOSR, MaydonAmal.KIRIM)
    else -> listOf(MaydonAmal.FAKT,MaydonAmal.FOTO, MaydonAmal.JURNAL, MaydonAmal.HSE, MaydonAmal.ZAYAVKA, MaydonAmal.AOSR, MaydonAmal.KIRIM)
}

/**
 * Actions to draw for [rol] given the visible native module codes [korinadi] (hub gate). «Sizdan kutilmoqda» is always first; AI and
 * notifications are always last. Role-gated actions (journal, request, HSE) follow the same role lists as their screens.
 */
fun maydonAmallari(rol: String?, korinadi: Set<String>): List<MaydonAmal> {
    val r = rol.orEmpty().trim().lowercase()
    fun mumkin(a: MaydonAmal): Boolean = when (a) {
        MaydonAmal.KUTILMOQDA, MaydonAmal.BILDIRISH -> true
        MaydonAmal.JURNAL -> r in JURNAL_ROLLAR
        MaydonAmal.ZAYAVKA -> r in ZAYAVKA_ROLLAR
        MaydonAmal.HSE -> r in HSE_ROLLAR
        MaydonAmal.HOLAT -> r in ISH_BOSHI || r in RAHBARLAR
        MaydonAmal.NARYAD -> canAcceptNaryad(r) && a.modul in korinadi
        else -> a.modul != null && a.modul in korinadi
    }
    val orta = (tartib(r) + MaydonAmal.entries).distinct().filter { it != MaydonAmal.KUTILMOQDA && it != MaydonAmal.AI && it != MaydonAmal.BILDIRISH }
    return (listOf(MaydonAmal.KUTILMOQDA) + orta + listOf(MaydonAmal.AI, MaydonAmal.BILDIRISH)).filter(::mumkin)
}

/** Two big buttons per row (390 dp phone: ~170 dp each, 56 dp high), so every action is a thumb-sized target. */
@Composable
fun MaydonPanel(amallar: List<MaydonAmal>, onAmal: (MaydonAmal) -> Unit) {
    val til = LocalConfiguration.current.locales[0].language
    Column(Modifier.fillMaxWidth().padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(SiteI18n.t("Obyektda", til), style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        amallar.chunked(2).forEach { juft ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                juft.forEach { a ->
                    FilledTonalButton(onClick = { onAmal(a) }, modifier = Modifier.weight(1f).heightIn(min = 56.dp)) {
                        Text(SiteI18n.t(a.kalit, til), textAlign = TextAlign.Center, maxLines = 2, style = MaterialTheme.typography.labelLarge)
                    }
                }
                if (juft.size == 1) androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** Every site key the panel shows (unit test: each has Russian and English in site-i18n). */
val MAYDON_KALITLARI: List<String> = MaydonAmal.entries.map { it.kalit } + "Obyektda"
