package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlin.math.roundToInt
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.theme.Q

/*
 * «Eski aktlarni smeta qatoriga bog‘lash» (site: test02/AosrTaklif.tsx): per unlinked act 1–3 suggested smeta works; NOTHING links without a tap
 * (single confirm, per-section confirm, or «accept all above the threshold» after a dialog). One write per act: `aosr_bog_hajm_v1` with the act's own
 * volume (null = not shown). The suggestions are computed on the device by the same rules as the site (AosrTartib.kt); the server decides every write.
 */

private const val KO_RSAT = 25

private sealed interface Satr {
    data class Bosh(val g: AosrRazdelGuruhi) : Satr
    data class Akt(val id: Long) : Satr
    data class Yana(val kalit: String, val qoldi: Int) : Satr
    data object TaklifsizBosh : Satr
}

private fun foiz(b: Double) = "${(b * 100).roundToInt()}%"

@Composable
internal fun AosrTaklifEkran(c: AosrContext, akts: List<AosrAkt>, meta: List<AosrQatorMeta>, ishlar: List<AosrIsh>, onBack: () -> Unit, onDone: (String) -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    val eskiIds = remember(akts) { aosrBoglanmaganAktlar(akts) }
    val aktXarita = remember(akts) { akts.associateBy { it.id } }
    val nomzodlar = remember(meta, ishlar) { aosrIshNomzodlari(meta, ishlar.filter { (it.faktHajm ?: 0.0) > 0 }.map { it.qatorId }.toSet()) }
    val ishXarita = remember(nomzodlar) { nomzodlar.associateBy { it.id } }
    val takliflar = remember(eskiIds, aktXarita, nomzodlar) { aosrTakliflarQur(eskiIds.mapNotNull { aktXarita[it] }, nomzodlar) }
    val guruhlar = remember(eskiIds, takliflar) { aosrRazdelBoyicha(eskiIds, takliflar) }
    val qatorFakt = remember(ishlar) { ishlar.associate { it.qatorId to AosrQatorFakt(it.faktHajm?.takeIf { v -> v > 0 }, it.birlik) } }
    var tanlov by remember { mutableStateOf(mapOf<Long, Long>()) }
    var chegaraFoiz by remember { mutableStateOf(70) }
    var hajmTahrir by remember { mutableStateOf(mapOf<Long, String>()) }
    var ko by remember { mutableStateOf(mapOf<String, Int>()) }
    var busy by remember { mutableStateOf(false) }
    var xabar by remember { mutableStateOf<String?>(null) }
    var tasdiq by remember { mutableStateOf<Pair<String, List<Pair<Long, Long>>>?>(null) }

    val hajmReja = remember(aktXarita, takliflar, qatorFakt, tanlov) { aosrOmmaviyReja(aktXarita, takliflar, qatorFakt, 0.0, tanlov).juftlar.associateBy { it.aktId } }
    val ommaviy = remember(aktXarita, takliflar, qatorFakt, chegaraFoiz) { aosrOmmaviyReja(aktXarita, takliflar, qatorFakt, chegaraFoiz / 100.0) }

    fun tanlangan(aktId: Long): Long? = tanlov[aktId] ?: takliflar[aktId]?.firstOrNull()?.qatorId
    fun hajmOf(aktId: Long): Double? {
        val k = hajmTahrir[aktId]
        if (k != null && k.isNotBlank()) return k.replace(',', '.').toDoubleOrNull()?.takeIf { it >= 0 }
        return hajmReja[aktId]?.hajm
    }
    fun bogla(juftlar: List<Pair<Long, Long>>) {
        if (juftlar.isEmpty() || busy) return
        busy = true; xabar = null
        scope.launch {
            var n = 0; var xato: String? = null
            for ((aktId, qatorId) in juftlar) {
                val r = c.api.bogHajm(aktId, qatorId, hajmOf(aktId))
                if (r is KOut.Fail) { xato = r.matn(t); break }
                n++
            }
            busy = false
            val m = buildList {
                if (n > 0) add(t("✓ {n} ta akt smeta qatoriga bog‘landi").replace("{n}", n.toString()))
                if (xato != null) add(t("Bog‘lanmadi: {x}").replace("{x}", xato))
            }.joinToString(" ")
            xabar = m
            onDone(m)
        }
    }

    QButton(t("Orqaga"), onBack, kind = QButtonKind.Ghost)
    if (eskiIds.isEmpty() || nomzodlar.isEmpty()) {
        QEmpty(if (eskiIds.isEmpty()) t("Bog‘lanmagan akt yo‘q") else t("Smetada faol ish topilmadi"))
        return
    }
    Text(t("Aktlarni smeta qatoriga bog‘lash: {n} ta").replace("{n}", eskiIds.size.toString()), style = Q.type.titleMedium, color = Q.colors.text)
    QHint(t("Har akt uchun mos smeta ishi taklif qilinadi. Hech narsa o‘zi bog‘lanmaydi — siz tasdiqlaysiz."))
    xabar?.let { QNote(it, tone = QTone.Info) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        QInput(chegaraFoiz.toString(), { s -> s.filter { ch -> ch.isDigit() }.take(3).toIntOrNull()?.let { chegaraFoiz = it.coerceIn(30, 100) } }, Modifier.weight(1f), label = t("Ishonch chegarasi, %"))
        QButton(t("Hammasini qabul qil (ishonch ≥ {x} %): {n}").replace("{x}", chegaraFoiz.toString()).replace("{n}", ommaviy.juftlar.size.toString()), {
            tasdiq = t("Ishonch {x} % va undan yuqori {n} ta aktni taklif qilingan smeta qatorlariga bog‘laysizmi? Qolgan {q} tasi qo‘lda ko‘rib chiqiladi.")
                .replace("{x}", chegaraFoiz.toString()).replace("{n}", ommaviy.juftlar.size.toString()).replace("{q}", (ommaviy.qolda.size + guruhlar.second.size).toString()) to
                ommaviy.juftlar.map { it.aktId to it.qatorId }
        }, kind = QButtonKind.Primary, enabled = !busy && ommaviy.juftlar.isNotEmpty())
    }
    QChip(t("Qo‘lda ko‘rib chiqiladi") + ": " + (ommaviy.qolda.size + guruhlar.second.size), tone = QTone.Warn)

    val satrlar = buildList {
        for (g in guruhlar.first) {
            val k = (g.razdelId ?: "razdelsiz").toString(); val kol = ko[k] ?: KO_RSAT
            add(Satr.Bosh(g)); g.aktlar.take(kol).forEach { add(Satr.Akt(it)) }
            if (g.aktlar.size > kol) add(Satr.Yana(k, g.aktlar.size - kol))
        }
        if (guruhlar.second.isNotEmpty()) {
            val kol = ko["taklifsiz"] ?: KO_RSAT
            add(Satr.TaklifsizBosh); guruhlar.second.take(kol).forEach { add(Satr.Akt(it)) }
            if (guruhlar.second.size > kol) add(Satr.Yana("taklifsiz", guruhlar.second.size - kol))
        }
    }
    LazyColumn(Modifier.heightIn(max = 620.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        items(satrlar, key = { s -> when (s) { is Satr.Bosh -> "g${s.g.razdelId}"; is Satr.Akt -> "a${s.id}"; is Satr.Yana -> "y${s.kalit}"; Satr.TaklifsizBosh -> "t" } }) { s ->
            when (s) {
                is Satr.Bosh -> Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(s.g.razdelNom.ifBlank { t("Razdelsiz ishlar") }, style = Q.type.titleSmall, color = Q.colors.text, modifier = Modifier.weight(1f), maxLines = 2)
                    QChip(t("{n} akt").replace("{n}", s.g.aktlar.size.toString()), tone = QTone.Warn)
                    QButton(t("Razdelni tasdiqlash ({n})").replace("{n}", s.g.aktlar.size.toString()), {
                        val j = s.g.aktlar.mapNotNull { id -> tanlangan(id)?.let { id to it } }
                        if (j.isNotEmpty()) tasdiq = t("«{nom}» razdeli: {n} ta aktni ko‘rsatilgan smeta qatorlariga bog‘laysizmi?").replace("{nom}", s.g.razdelNom.ifBlank { t("Razdelsiz") }).replace("{n}", j.size.toString()) to j
                    }, enabled = !busy)
                }
                Satr.TaklifsizBosh -> Text(t("Taklifsiz aktlar — qatorni o‘zingiz tanlang"), style = Q.type.titleSmall, color = Q.colors.text)
                is Satr.Yana -> QButton(t("Yana ko‘rsatish ({n})").replace("{n}", s.qoldi.toString()), { ko = ko + (s.kalit to ((ko[s.kalit] ?: KO_RSAT) + KO_RSAT)) }, kind = QButtonKind.Ghost)
                is Satr.Akt -> AktSatri(
                    c, aktXarita[s.id], takliflar[s.id].orEmpty(), tanlangan(s.id), ishXarita, nomzodlar, hajmTahrir[s.id] ?: hajmReja[s.id]?.hajm?.let { aosrHajmMatni(it).replace(" ", "") }.orEmpty(),
                    hajmReja[s.id]?.hajmManba, busy,
                    onTanla = { q -> tanlov = tanlov + (s.id to q) },
                    onHajm = { v -> hajmTahrir = hajmTahrir + (s.id to v) },
                    onTasdiq = { tanlangan(s.id)?.let { q -> bogla(listOf(s.id to q)) } },
                )
            }
        }
    }
    tasdiq?.let { (matn, juftlar) ->
        QDialog(t("Bog‘lashni tasdiqlang"), { tasdiq = null }, confirm = t("Bog‘lash"), onConfirm = { tasdiq = null; bogla(juftlar) }) { QHint(matn) }
    }
}

@Composable
private fun AktSatri(
    c: AosrContext, a: AosrAkt?, tk: List<AosrTaklif>, tan: Long?, ishXarita: Map<Long, AosrTaklifIsh>, ishlar: List<AosrTaklifIsh>, hajm: String, hajmManba: String?,
    busy: Boolean, onTanla: (Long) -> Unit, onHajm: (String) -> Unit, onTasdiq: () -> Unit,
) {
    if (a == null) return
    val t = c.t
    var qidiruv by remember { mutableStateOf("") }
    val boshqa = if (tan != null && tk.none { it.qatorId == tan }) ishXarita[tan] else null
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("№ ${a.raqam.ifBlank { "—" }} · ${a.ishNomi.ifBlank { t("(nomsiz akt)") }}", style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 2, modifier = Modifier.weight(1f))
            QButton(t("Tasdiqlash"), onTasdiq, kind = QButtonKind.Primary, enabled = !busy && tan != null)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QInput(hajm, onHajm, Modifier.weight(1f), label = t("Hajm"), placeholder = "—")
            when (hajmManba) { "matn" -> QChip(t("aktdan")); "fakt" -> QChip(t("fakt qoldig‘i")); else -> Unit }
        }
        tk.forEach { x ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                RadioButton(tan == x.qatorId, { onTanla(x.qatorId) })
                Column(Modifier.weight(1f)) {
                    Text(x.nom, style = Q.type.bodySmall, color = Q.colors.text, maxLines = 2)
                    Text(x.razdelNom, style = Q.type.bodySmall, color = Q.colors.textMute, maxLines = 1)
                }
                QChip(foiz(x.ball) + if (x.faktBor) " · ${t("fakt bor")}" else "", tone = when (aosrIshonch(x.ball)) { "yuqori" -> QTone.Ok; "orta" -> QTone.Warn; else -> QTone.Neutral })
            }
        }
        if (boshqa != null) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            RadioButton(true, {})
            Text(boshqa.nom, style = Q.type.bodySmall, color = Q.colors.text, maxLines = 2, modifier = Modifier.weight(1f))
            QChip(t("o‘zingiz tanladingiz"))
        }
        if (tk.isEmpty() && boshqa == null) QHint(t("Mos smeta ishi topilmadi — qatorni o‘zingiz tanlang."))
        QSearchField(qidiruv, { qidiruv = it }, Modifier.fillMaxWidth(), t("Smeta ishi nomidan qidiring…"))
        val k = qidiruv.trim().lowercase()
        if (k.length >= 2) ishlar.filter { it.nom.lowercase().contains(k) }.take(10).forEach { i ->
            QButton("${i.nom} — ${i.razdelNom}", { onTanla(i.id); qidiruv = "" }, kind = QButtonKind.Ghost)
        }
    }
}
