@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.XATO_UMUMIY
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.theme.Q

/*
 * «AOSR» of the site (`/admin/aosr`, TestAosr.tsx) as ONE Compose screen for Windows and Android: register of the object's acts, create / edit (work picker,
 * dates, materials, commission), commission autofill, signature status (draft / sent to the counterparty / signed on paper / approved), attaching the PDF or
 * the signed scan (native file picker), sending to the customer; the register in the site's smeta-section order; bulk linking suggestions; lab test
 * requests; the object's signers; the drawings of an act; the act blank / print book as PDF (token flow of the site). The Excel template is not here
 * (the xlsx writer comes with the generator branch). Every write is online only; a step-up is the app's existing confirm inside the transport.
 */

class AosrObyekt(val id: Long, val nom: String)
class AosrFayl(val nom: String, val bytes: ByteArray)

@Stable
class AosrContext(
    val api: AosrApi,
    val obyektlar: List<AosrObyekt>,
    val obyektBoshlang: Long?,
    val role: String?,
    val t: (String) -> String,
    val nowMillis: () -> Long,
    val uploader: AosrUploader,
    /** Opens the platform file chooser (Windows FileDialog / Android SAF); null = cancelled. */
    val pickFile: suspend () -> AosrFayl?,
    /** Opens a site page (signed one-time link) by its /admin/... path: the customer submission stays on the site. */
    val openWeb: ((String) -> Unit)? = null,
    /** Company name: the blank's organisation when the commission has none (`smoNomi` of the site). */
    val kompaniyaNom: String = "",
    /** Lays out and writes the act blank / print book PDF (platform code: `:shared` layout + Android PdfDocument or the JVM writer); null = not available. */
    val pdf: AosrPdfYasovchi? = null,
    /** Saves the file for the user and opens / shares it (Windows: Documents\QURAI + open; Android: share sheet); false = not delivered. */
    val saveFile: (suspend (name: String, mime: String, bytes: ByteArray) -> Boolean)? = null,
    /**
     * The device BFF opens the lab `aosr_holat` read and the `sorov_yarat` write. They are on the BFF's rejected list (mobil-bff.test.ts) and are NOT opened by this
     * change: while false the screen lists the requests already sent (`royxat`, open) and the «Sinov so‘rovi» button opens the site page.
     */
    val labSorov: Boolean = false,
)

private fun holatTone(h: String) = when (h) { "tasdiqlangan" -> QTone.Ok; "qogoz" -> QTone.Info; "bekor" -> QTone.Danger; else -> QTone.Neutral }

private fun <T> KOut<T>.fail(c: AosrContext): String? = (this as? KOut.Fail)?.let { it.matn(c.t) }

@Composable
fun AosrBolimi(c: AosrContext) {
    val t = c.t
    var obyekt by remember { mutableStateOf(c.obyektlar.firstOrNull { it.id == c.obyektBoshlang } ?: c.obyektlar.firstOrNull()) }
    val o = obyekt
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (c.obyektlar.isEmpty()) { QHint(t("Obyekt yo‘q")); return@Column }
        QSelect(o, c.obyektlar, { it.nom }, { obyekt = it }, title = t("Obyekt"), fill = true)
        var bolim by remember { mutableStateOf(AosrBolimTur.AKTLAR) }
        QTabs(AosrBolimTur.entries, bolim, { t(it.nom) }, { bolim = it })
        if (o != null) androidx.compose.runtime.key(o.id) {
            when (bolim) {
                AosrBolimTur.AKTLAR -> AosrObyektEkran(c, o)
                AosrBolimTur.QARZ -> AosrQarzEkran(c, o)
                AosrBolimTur.SIFAT -> AosrSifatEkran(c, o)
            }
        }
    }
}

private enum class AosrBolimTur(val nom: String) { AKTLAR("Aktlar"), QARZ("Hujjat qarzi"), SIFAT("Sifat va geodeziya") }

private sealed interface Rejim {
    data object Royxat : Rejim
    data class Forma(val f: AosrForma) : Rejim
    data object Ishlar : Rejim
    data object Taklif : Rejim
}

@Composable
private fun AosrObyektEkran(c: AosrContext, o: AosrObyekt) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var nonce by remember { mutableStateOf(0) }
    var akts by remember { mutableStateOf<KOut<List<AosrAkt>>?>(null) }
    var sana by remember { mutableStateOf<AosrSana?>(null) }
    var taqdim by remember { mutableStateOf<Map<Long, AosrTaqdim>>(emptyMap()) }
    var ishlar by remember { mutableStateOf<KOut<List<AosrIsh>>?>(null) }
    var rejim by remember { mutableStateOf<Rejim>(Rejim.Royxat) }
    var xabar by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var busy by remember { mutableStateOf(false) }
    var tartibMeta by remember { mutableStateOf<Map<Long, AosrTartibMeta>>(emptyMap()) }
    var tartibXato by remember { mutableStateOf(false) }
    var qatorMeta by remember { mutableStateOf<List<AosrQatorMeta>>(emptyList()) }
    var sinov by remember { mutableStateOf<Map<Long, AosrSinovHolati>>(emptyMap()) }
    // Ticked works live here, not in one screen: going back, a re-read of the lists or a failed link does not lose them. Cleared only once they are linked.
    var belgi by remember { mutableStateOf<Set<Long>>(emptySet()) }
    var ogoh by remember { mutableStateOf<String?>(null) }
    suspend fun ishlarniOl() { val r = c.api.ishlar(o.id); ishlar = r; belgi = aosrBelgiSaqla(belgi, r) }
    LaunchedEffect(o.id, nonce) {
        akts = null
        val a = c.api.akts(o.id)
        akts = a
        // Register order of the site: smeta section (from the section tree and the acts' linked rows) -> work date -> number. Without the tree it is by date.
        tartibMeta = emptyMap(); tartibXato = false
        if (a is KOut.Ok && a.v.isNotEmpty()) {
            val m = c.api.qatorMeta(o.id)
            val b = c.api.aktQatorlari(a.v.map { it.id })
            if (m is KOut.Ok && b is KOut.Ok) {
                qatorMeta = m.v
                val rz = aosrRazdelXaritasi(m.v)
                tartibMeta = a.v.associate { x -> x.id to aosrTartibMeta(x, b.v[x.id]?.keys?.toList().orEmpty(), rz) }
            } else tartibXato = true
        }
        sana = (c.api.sana(o.id) as? KOut.Ok)?.v
        taqdim = (c.api.taqdimlar() as? KOut.Ok)?.v.orEmpty()
        sinov = if (c.labSorov) (c.api.sinovHolatlari(o.id) as? KOut.Ok)?.v.orEmpty() else emptyMap()
    }
    val yoza = aosrYozaOladi(c.role)
    val bugun = bugunToshkent(c.nowMillis())
    val reload = { nonce++ }
    val list = (akts as? KOut.Ok)?.v.orEmpty()
    fun yangiAkt() { rejim = Rejim.Forma(aosrYangiForma(list, bugun, (ishlar as? KOut.Ok)?.v.orEmpty().filter { it.qatorId in belgi })) }

    ogoh?.let { QNote(it, tone = QTone.Warn) }
    xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
    when (val r = rejim) {
        Rejim.Ishlar -> {
            LaunchedEffect(o.id) { if (ishlar == null) ishlarniOl() }
            AosrIshTanlash(c, ishlar, belgi, { belgi = it }, onBack = { rejim = Rejim.Royxat }) { yangiAkt() }
        }
        Rejim.Taklif -> {
            LaunchedEffect(o.id, nonce) { if (ishlar == null) ishlarniOl() }
            when (val w = ishlar) {
                null -> QLoading()
                is KOut.Fail -> { QButton(t("Orqaga"), { rejim = Rejim.Royxat }, kind = QButtonKind.Ghost); QNote(w.matn(t), tone = QTone.Danger) }
                is KOut.Ok -> AosrTaklifEkran(c, list, qatorMeta, w.v, onBack = { rejim = Rejim.Royxat }) { msg -> xabar = true to msg; ogoh = null; ishlar = null; reload() }
            }
        }
        is Rejim.Forma -> {
            // The works are read only where they can be ticked: a new act, or an older one that is not linked yet.
            val ishKerak = r.f.id == null || list.any { it.id == r.f.id && aosrBogsiz(it) }
            LaunchedEffect(ishKerak, ishlar == null) { if (ishKerak && ishlar == null) ishlarniOl() }
            AosrFormaEkran(
                c, o, r.f, ishlar, belgi, { belgi = it }, { ishlar = null }, list, r.f.id?.let { taqdim[it] }, bugun, yoza, r.f.id?.let { sinov[it] },
                onBack = { yozildi -> rejim = Rejim.Royxat; if (yozildi) { ishlar = null; reload() } },
            ) { ok, msg -> if (ok) { xabar = true to msg; ogoh = null } else { xabar = null; ogoh = msg }; rejim = Rejim.Royxat; ishlar = null; reload() }
        }
        Rejim.Royxat -> {
            var holat by remember { mutableStateOf("") }
            var query by remember { mutableStateOf("") }
            var bekorKorsat by remember { mutableStateOf(false) }
            var sanaOchiq by remember { mutableStateOf(false) }
            var toldirTasdiq by remember { mutableStateOf<AosrToldir?>(null) }
            var imzochiOchiq by remember { mutableStateOf(false) }
            var kitobOchiq by remember { mutableStateOf(false) }
            var sanasizKitob by remember { mutableStateOf(false) }
            var kamchilik by remember { mutableStateOf<AosrKamchilik?>(null) }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (yoza) {
                    QButton(t("Yangi akt"), { yangiAkt() }, kind = QButtonKind.Primary)
                    QButton(t("Ishlardan akt"), { rejim = Rejim.Ishlar })
                }
                QButton(t("Yangilash"), { reload() }, kind = QButtonKind.Ghost)
            }
            val boglanmagan = aosrBoglanmaganAktlar(list).size
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (yoza && boglanmagan > 0) QButton(t("Smeta qatoriga bog‘lash ({n})").replace("{n}", boglanmagan.toString()), { rejim = Rejim.Taklif })
                if (yoza) QButton(t("Imzochilar"), { imzochiOchiq = true }, kind = QButtonKind.Secondary)
                if (c.pdf != null && list.isNotEmpty()) QButton(t("Pechat kitobi (PDF)"), { kitobOchiq = true }, kind = QButtonKind.Secondary, loading = busy)
            }
            val raqamlar = aosrRaqamTekshiruv(list.filter { it.holat != "bekor" })
            if (raqamlar.yoq.isNotEmpty() || raqamlar.takror.isNotEmpty()) QHint(
                listOfNotNull(
                    raqamlar.yoq.takeIf { it.isNotEmpty() }?.let { t("Raqam oraliqlari yo‘q") + ": " + it.take(30).joinToString(", ") },
                    raqamlar.takror.takeIf { it.isNotEmpty() }?.let { t("Takroriy raqamlar") + ": " + it.joinToString(", ") },
                ).joinToString(" · "),
            )
            if (tartibXato) QHint(t("Smeta bo‘limlari tartibi yuklanmadi — akt sanasi bo‘yicha ko‘rsatilmoqda."))
            sana?.let { s ->
                if (s.jami != null) FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(t("Sana tekshiruvi:"), style = Q.type.bodySmall, color = Q.colors.textMute)
                    QChip(t("teskari: {n}").replace("{n}", (s.teskari ?: 0).toString()), tone = if ((s.teskari ?: 0) > 0) QTone.Warn else QTone.Neutral)
                    QChip(t("kelajak: {n}").replace("{n}", (s.kelajak ?: 0).toString()), tone = if ((s.kelajak ?: 0) > 0) QTone.Warn else QTone.Neutral)
                    QChip(t("sanasiz: {n}").replace("{n}", (s.sanasiz ?: 0).toString()), tone = if ((s.sanasiz ?: 0) > 0) QTone.Warn else QTone.Neutral)
                    if (s.aktlar.isNotEmpty()) QButton(if (sanaOchiq) t("Yopish") else t("Ro‘yxat"), { sanaOchiq = !sanaOchiq }, kind = QButtonKind.Ghost)
                }
                if (sanaOchiq) s.aktlar.forEach { a ->
                    val akt = list.firstOrNull { it.id == a.id }
                    QListRow(
                        "№ ${a.raqam.ifBlank { "—" }} · ${a.sana ?: "—"} (${a.boshlanish ?: "—"} → ${a.tugash ?: "—"})",
                        sub = a.muammo.joinToString(", ") { m -> t(if (m == "teskari") "teskari sana" else if (m == "kelajak") "kelajak sanasi" else "sanasiz") },
                        onClick = akt?.let { x -> { rejim = Rejim.Forma(aosrFormaFrom(x)) } },
                    )
                }
            }
            if (yoza) QButton(t("Komissiyani to‘ldirish"), {
                if (busy) return@QButton
                busy = true; xabar = null
                scope.launch {
                    val pre = c.api.komissiyaToldir(o.id, true)
                    busy = false
                    pre.fail(c)?.let { xabar = false to it; return@launch }
                    val n = (pre as KOut.Ok).v
                    xabar = if (n.toldirildi == 0) false to (if (n.otkazildi > 0) t("Imzochilar kiritilmagan — {n} aktni to‘ldirib bo‘lmadi").replace("{n}", n.otkazildi.toString()) else t("Komissiyasi bo‘sh akt yo‘q"))
                    else null
                    if (n.toldirildi > 0) toldirTasdiq = n
                }
            }, kind = QButtonKind.Secondary, loading = busy)
            toldirTasdiq?.let { n ->
                QDialog(t("Komissiyani imzochilardan to‘ldirish"), { toldirTasdiq = null }, confirm = t("To‘ldirish"), onConfirm = {
                    toldirTasdiq = null; busy = true
                    scope.launch {
                        val w = c.api.komissiyaToldir(o.id, false)
                        busy = false
                        xabar = w.fail(c)?.let { false to it } ?: (true to t("✓ {n} ta aktning komissiyasi to‘ldirildi").replace("{n}", ((w as KOut.Ok).v.toldirildi).toString()))
                        reload()
                    }
                }) { QHint(t("{n} ta aktning bo‘sh komissiyasi obyekt imzochilari bilan to‘ldiriladi (mavjud komissiya o‘zgarmaydi, tasdiqlangan aktlarga tegilmaydi).").replace("{n}", n.toldirildi.toString())) }
            }
            if (imzochiOchiq) AosrImzochiDialog(c, o, { imzochiOchiq = false }) { _, _, _ -> imzochiOchiq = false; xabar = true to t("✓ Imzochi obyekt uchun saqlandi") }
            if (kitobOchiq) QDialog(t("Pechat kitobi (PDF)"), { kitobOchiq = false }, confirm = t("Yuklab olish"), confirmEnabled = !busy, onConfirm = {
                kitobOchiq = false; busy = true; xabar = null
                scope.launch {
                    val royxat = aosrKitobAktlari(list, tartibMeta)
                    xabar = if (royxat.isEmpty()) false to t("Paket uchun akt yo‘q") else pdfBer(c, o, royxat, true, sanasizKitob, bugun, null)
                    busy = false
                }
            }) {
                QHint(t("Bitta PDF: har akt alohida sahifada, smeta bo‘limlari tartibida (avto-qoralamalar kirmaydi)."))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Checkbox(sanasizKitob, { sanasizKitob = it })
                    Text(t("Sanasiz chop (sanalar bo‘sh qoladi)"), style = Q.type.bodySmall, color = Q.colors.text)
                }
            }
            AosrQoralamaPanel(c, list, yoza) { ok, m -> xabar = ok to m; reload() }
            AosrToliqlikQatori(c, list, kamchilik) { kamchilik = it }
            QSearchField(query, { query = it }, Modifier.fillMaxWidth(), t("Raqam yoki ish nomi"))
            val cnt = aosrHolatlarSoni(list)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                QButton(t("Hammasi"), { holat = "" }, kind = if (holat.isEmpty()) QButtonKind.Primary else QButtonKind.Secondary)
                listOf("yangi", "qogoz", "tasdiqlangan").forEach { h ->
                    QButton("${aosrHolatNomi(t, h)} (${cnt[h] ?: 0})", { holat = h }, kind = if (holat == h) QButtonKind.Primary else QButtonKind.Secondary)
                }
                QButton(if (bekorKorsat) t("Bekorlarni yashirish") else t("Bekorlarni ko‘rsatish"), { bekorKorsat = !bekorKorsat }, kind = QButtonKind.Ghost)
            }
            when (val a = akts) {
                null -> QLoading()
                is KOut.Fail -> QNote(a.matn(t), tone = if (a.kind == KFail.OFFLINE) QTone.Warn else QTone.Danger)
                is KOut.Ok -> {
                    val k = kamchilik
                    val shown = aosrTartibla(aosrFiltr(a.v, holat, query, bekorKorsat), tartibMeta)
                        .filter { k == null || (it.holat != "bekor" && !aosrAvtoQoralama(it) && k in aosrKamchiliklari(it)) }
                    if (shown.isEmpty()) QEmpty(t("Akt yo‘q — «Ishlardan akt» bilan yarating"))
                    else LazyColumn(Modifier.heightIn(max = 560.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        items(shown, key = { it.id }) { akt ->
                            val tq = taqdim[akt.id]
                            QListRow(
                                "№ ${akt.raqam.ifBlank { "—" }} · ${akt.ishNomi.ifBlank { "—" }}",
                                sub = listOfNotNull(
                                    akt.sana, aosrTurNomi(t, akt.tur), if (aosrBogsiz(akt)) t("Smeta ishiga bog‘lanmagan") else akt.boglanganIsh?.let { "${t("Ishlar")}: $it" }, tartibMeta[akt.id]?.razdel?.nom?.takeIf { it.isNotBlank() },
                                    aosrSinovMatni(sinov[akt.id]), if (aosrAvtoQoralama(akt)) t("avto-qoralama") else null,
                                ).joinToString(" · "),
                                trailing = {
                                    // A draft that was sent shows the counterparty's status instead of «Qoralama».
                                    if (akt.holat == "yangi" && tq != null) QChip(aosrTaqdimNomi(t, tq.holat), tone = if (tq.holat == "qabul") QTone.Ok else if (tq.holat == "rad" || tq.holat == "tuzatish") QTone.Warn else QTone.Accent)
                                    else QChip(aosrHolatNomi(t, akt.holat), tone = holatTone(akt.holat))
                                },
                                onClick = { rejim = Rejim.Forma(aosrFormaFrom(akt)) },
                            )
                        }
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------- works picker

@Composable
private fun AosrIshTanlash(c: AosrContext, ishlar: KOut<List<AosrIsh>>?, sel: Set<Long>, onSel: (Set<Long>) -> Unit, onBack: () -> Unit, onTanla: () -> Unit) {
    val t = c.t
    var query by remember { mutableStateOf("") }
    var aktsiz by remember { mutableStateOf(true) }
    QButton(t("Orqaga"), onBack, kind = QButtonKind.Ghost)
    QHint(t("Bajarilgan ishlarni belgilang — ularning nomi va hajmidan akt qoralamasi tuziladi (hajm serverdan)."))
    when (ishlar) {
        null -> QLoading()
        is KOut.Fail -> QNote(ishlar.matn(t), tone = QTone.Danger)
        is KOut.Ok -> {
            QSearchField(query, { query = it }, Modifier.fillMaxWidth(), t("Ish nomi yoki kodi"))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                QButton(t("Aktsiz ishlar"), { aktsiz = true }, kind = if (aktsiz) QButtonKind.Primary else QButtonKind.Secondary)
                QButton(t("Hammasi"), { aktsiz = false }, kind = if (!aktsiz) QButtonKind.Primary else QButtonKind.Secondary)
                QButton("${t("Tanlash")} (${sel.size})", onTanla, kind = QButtonKind.Primary, enabled = sel.isNotEmpty())
            }
            val shown = aosrIshFiltr(ishlar.v, query, aktsiz).take(400)
            LazyColumn(Modifier.heightIn(max = 560.dp)) {
                items(shown, key = { it.qatorId }) { w ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Checkbox(w.qatorId in sel, { on -> onSel(if (on) sel + w.qatorId else sel - w.qatorId) })
                        Column(Modifier.weight(1f)) {
                            Text(w.nom, style = Q.type.bodyMedium, color = Q.colors.text, maxLines = 2)
                            Text(
                                listOfNotNull(w.kod, w.faktHajm?.let { aosrHajmMatni(it) + (w.birlik?.let { b -> " $b" } ?: "") } ?: "—", if (w.aktBor) t("Akt bor") else null).joinToString(" · "),
                                style = Q.type.bodySmall, color = Q.colors.textMute,
                            )
                        }
                    }
                }
            }
            if (ishlar.v.size > shown.size) QHint(t("Ro‘yxat qisqartirildi — qidiruvdan foydalaning"))
        }
    }
}

// ---------------------------------------------------------------- form + signature + files

@Composable
private fun AosrFormaEkran(
    c: AosrContext, o: AosrObyekt, boshlang: AosrForma, ishlar: KOut<List<AosrIsh>>?, belgi: Set<Long>, onBelgi: (Set<Long>) -> Unit, onIshlarQayta: () -> Unit,
    hamma: List<AosrAkt>, taqdim: AosrTaqdim?, bugun: String, yoza: Boolean,
    /** onBack(true): the act was written meanwhile, the register must be read again. onSaved(false, ...): saved, but not linked to a work. */
    sinovHolati: AosrSinovHolati?, onBack: (Boolean) -> Unit, onSaved: (Boolean, String) -> Unit,
) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var f by remember { mutableStateOf(boshlang) }
    var busy by remember { mutableStateOf(false) }
    var xabar by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var matOchiq by remember { mutableStateOf(false) }
    var bekorOchiq by remember { mutableStateOf(false) }
    var imzochiOchiq by remember { mutableStateOf(false) }
    var pdfOchiq by remember { mutableStateOf(false) }
    var sanasiz by remember { mutableStateOf(false) }
    val akt = hamma.firstOrNull { it.id == f.id }
    // One operation id per form: a lost answer and a second press never make a second act.
    val yangi = remember { AosrYangiYozuv(c.api.newId()) }
    var ishSoraldi by remember { mutableStateOf(false) }
    var ishsizTasdiq by remember { mutableStateOf(false) }
    // The act is already saved and only its link is missing: the text is not edited any more here, the next press only links.
    var ulanmadi by remember { mutableStateOf(false) }
    val locked = !yoza || ulanmadi

    fun run(okMatn: String?, blok: suspend () -> KOut<*>) {
        if (busy) return
        busy = true; xabar = null
        scope.launch {
            val r = blok()
            busy = false
            r.fail(c)?.let { xabar = false to it; return@launch }
            if (okMatn != null) onSaved(true, okMatn)
        }
    }
    fun yangiSaqla(ishsiz: Boolean) {
        if (busy) return
        if (aosrIshSoraladi(f, belgi, ishsiz)) { ishSoraldi = true; xabar = null; return }
        busy = true; xabar = null
        val ishIds = belgi
        scope.launch {
            val r = yangi.saqla(c.api, o.id, f, ishIds)
            busy = false
            when (r) {
                is AosrSaqlandi.Xato -> xabar = false to r.xato.matn(t)
                is AosrSaqlandi.Bogli -> { onBelgi(emptySet()); onSaved(true, t("✓ Akt saqlandi")) }
                is AosrSaqlandi.Bogsiz -> if (r.xato == null) onSaved(false, t("Akt № {r} saqlandi, lekin smeta ishiga bog‘lanmagan. Ishni belgilab, «Ochiq aktga ulash»ni bosing.").replace("{r}", f.raqam))
                else { ulanmadi = true; xabar = false to t("Akt saqlandi, lekin ishlar bog‘lanmadi: {x}").replace("{x}", r.xato.matn(t)) }
            }
        }
    }

    QButton(t("Orqaga"), { onBack(yangi.aktId != null) }, kind = QButtonKind.Ghost)
    Text(if (f.id != null) t("Akt № {r}").replace("{r}", f.raqam) else t("Yangi akt"), style = Q.type.titleMedium, color = Q.colors.text)
    xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
    if (!yoza) QNote(t("Bu rol aktni faqat ko‘ra oladi."), tone = QTone.Info)

    QSelect(f.tur, AOSR_TURLAR, { aosrTurNomi(t, it) }, { f = f.copy(tur = it) }, title = t("Turi"), fill = true, enabled = !locked)
    QInput(f.raqam, { f = f.copy(raqam = it) }, Modifier.fillMaxWidth(), label = t("Raqam"), enabled = !locked)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        QDateField(f.sana.ifBlank { null }, { f = f.copy(sana = it) }, Modifier.weight(1f), label = t("Akt sanasi"))
        QDateField(f.boshlanish.ifBlank { null }, { f = f.copy(boshlanish = it) }, Modifier.weight(1f), label = t("5. Boshlanish"))
        QDateField(f.tugash.ifBlank { null }, { f = f.copy(tugash = it) }, Modifier.weight(1f), label = t("Tugash"))
    }
    if (!locked && (f.sana.isNotBlank() || f.boshlanish.isNotBlank() || f.tugash.isNotBlank())) {
        QButton(t("Sanalarni tozalash"), { f = f.copy(sana = "", boshlanish = "", tugash = "") }, kind = QButtonKind.Ghost)
    }
    QSelect(f.blank, listOf("subpudratchisiz", "subpudratchili"), { if (it == "subpudratchili") t("Subpudratchili") else t("Subpudratchisiz") }, { f = f.copy(blank = it) }, title = t("Blank"), fill = true, enabled = !locked)
    QInput(f.ishNomi, { f = f.copy(ishNomi = it) }, Modifier.fillMaxWidth(), label = t("Ish nomi (sarlavha) *"), enabled = !locked)
    QInput(f.ishTavsifi, { f = f.copy(ishTavsifi = it) }, Modifier.fillMaxWidth(), label = t("1. Taqdim etilgan ishlar (har qator — alohida band)"), singleLine = false, minLines = 3, enabled = !locked)
    QInput(f.loyihaTashkiloti, { f = f.copy(loyihaTashkiloti = it) }, Modifier.fillMaxWidth(), label = t("2. Loyiha tashkiloti"), enabled = !locked)
    QInput(f.loyihaHujjati, { f = f.copy(loyihaHujjati = it) }, Modifier.fillMaxWidth(), label = t("Chizmalar № / sana"), enabled = !locked)
    QInput(f.materiallar, { f = f.copy(materiallar = it) }, Modifier.fillMaxWidth(), label = t("3. Qo‘llangan materiallar (sertifikat/hujjat havolasi bilan)"), singleLine = false, minLines = 2, enabled = !locked)
    QInput(f.chetlanishlar, { f = f.copy(chetlanishlar = it) }, Modifier.fillMaxWidth(), label = t("4. Loyihadan chetlanishlar"), enabled = !locked)
    QInput(f.keyingiIshlar, { f = f.copy(keyingiIshlar = it) }, Modifier.fillMaxWidth(), label = t("Keyingi ishlarga ruxsat (ishlar va konstruksiyalar)"), enabled = !locked)

    // ---- commission
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(t("Komissiya va imzolar"), style = Q.type.titleSmall, color = Q.colors.text, modifier = Modifier.weight(1f))
                if (!locked) QButton(t("a’zo"), { f = f.copy(komissiya = f.komissiya + AosrKom("boshqa")) }, kind = QButtonKind.Ghost)
            }
            if (f.komissiya.isEmpty()) QHint(t("Imzochilar kiritilmagan."))
            if (!locked && aosrImzochiTaklifi(f)) {
                QNote(t("Bu obyekt uchun imzochilar kiritilmagan. Bir marta kiriting — keyingi barcha aktlar va hujjatlarda o‘zi chiqadi."), tone = QTone.Warn)
                QButton(t("Obyekt uchun saqlash"), { imzochiOchiq = true }, kind = QButtonKind.Secondary)
            }
            f.komissiya.forEachIndexed { i, k ->
                fun set(n: AosrKom) { f = f.copy(komissiya = f.komissiya.mapIndexed { j, x -> if (j == i) n else x }) }
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    QSelect(k.rol, AOSR_ROLLAR, { aosrRolNomi(t, it) }, { set(k.copy(rol = it)) }, fill = true, enabled = !locked)
                    QInput(k.fio, { set(k.copy(fio = it)) }, Modifier.fillMaxWidth(), placeholder = t("F.I.Sh."), enabled = !locked)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        QInput(k.lavozim, { set(k.copy(lavozim = it)) }, Modifier.weight(1f), placeholder = t("Lavozim"), enabled = !locked)
                        QInput(k.tashkilot, { set(k.copy(tashkilot = it)) }, Modifier.weight(1f), placeholder = t("Tashkilot"), enabled = !locked)
                    }
                    if (!locked) QButton(t("A’zoni olib tashlash"), { f = f.copy(komissiya = f.komissiya.filterIndexed { j, _ -> j != i }) }, kind = QButtonKind.Ghost)
                }
            }
        }
    }

    if (imzochiOchiq) AosrImzochiDialog(c, o, { imzochiOchiq = false }) { rol, fio, lavozim ->
        imzochiOchiq = false
        f = f.copy(komissiya = aosrKomissiyagaImzochi(f.komissiya, rol, fio, lavozim))
        xabar = true to t("✓ Imzochi obyekt uchun saqlandi")
    }

    // ---- drawings and laboratory of a saved act
    if (akt != null) {
        AosrChizmaPanel(c, o, akt, !locked) { matn -> f = f.copy(loyihaHujjati = matn) }
        AosrLabPanel(c, o, akt, sinovHolati, !locked) { m -> xabar = true to m }
    }

    // ---- signature status
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(t("Imzo holati"), style = Q.type.titleSmall, color = Q.colors.text)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                QChip(aosrHolatNomi(t, f.holat), tone = holatTone(f.holat))
                if (taqdim != null) QChip(aosrTaqdimNomi(t, taqdim.holat), tone = if (taqdim.holat == "qabul") QTone.Ok else QTone.Accent)
                if (akt?.pdfUrl != null) QChip(t("Fayl biriktirilgan"), tone = QTone.Info)
            }
            taqdim?.qaror?.takeIf { it.isNotBlank() }?.let { QHint(t("Qaror izohi") + ": " + it) }
            if (f.holat == "tasdiqlangan") QHint(t("Tasdiqlangan holatni buyurtmachi / texnadzor qarori qo‘yadi"))
            else if (!locked) {
                QSelect(f.holat, listOf("yangi", "qogoz"), { aosrHolatNomi(t, it) }, { f = f.copy(holat = it) }, title = t("Akt holati"), fill = true)
                QHint(t("«Tasdiqlangan» — buyurtmachi / texnadzor qarori: «Zakazchikka yuborish»"))
            }
        }
    }

    if (akt != null) AosrHayotAmallari(c, akt, hamma, !locked) { m -> onSaved(true, m) }

    // ---- actions
    val ulasaBoladi = akt != null && aosrUlasaBoladi(akt, taqdim)
    if (yoza && (f.id == null || ulasaBoladi)) AosrIshBlok(c, ishlar, belgi, { onBelgi(it); if (it.isNotEmpty()) ishSoraldi = false }, ishSoraldi, onIshlarQayta, busy) { ishsizTasdiq = true }
    if (ishsizTasdiq) QDialog(t("Ishga bog‘lamasdan saqlash"), { ishsizTasdiq = false }, confirm = t("Bog‘lamasdan saqlash"), onConfirm = { ishsizTasdiq = false; yangiSaqla(true) }) {
        QHint(t("Akt reestrda «Smeta ishiga bog‘lanmagan» bo‘lib turadi va hech qaysi ishni yopmaydi. Keyin ulash mumkin."))
    }
    if (yoza && ulanmadi) QButton(t("Ochiq aktga ulash"), { yangiSaqla(false) }, kind = QButtonKind.Primary, loading = busy, enabled = belgi.isNotEmpty())
    // An older unlinked act changes only by this deliberate press; «Saqlash» below never asks for it and never links.
    if (yoza && akt != null && ulasaBoladi) QButton(t("Ochiq aktga ulash"), {
        val ids = belgi.toList()
        run(null) { c.api.boglash(akt.id, ids).also { if (it is KOut.Ok) { onBelgi(emptySet()); onSaved(true, t("✓ {n} ta ish ulandi").replace("{n}", ids.size.toString())) } } }
    }, kind = QButtonKind.Secondary, loading = busy, enabled = belgi.isNotEmpty())
    if (!locked) QButton(t("Saqlash"), {
        val bad = aosrTekshir(f, bugun)
        if (bad != null) { xabar = false to (if (bad == "nom") t("Ish nomini kiriting") else aosrSanaXatoMatni(t, bad)); return@QButton }
        if (f.id == null) yangiSaqla(false) else run(t("✓ Akt saqlandi")) { c.api.saqla(o.id, f) }
    }, kind = QButtonKind.Primary, loading = busy)

    if (akt != null && !locked) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            QButton(t("Materiallar (tuzilgan)"), { matOchiq = true })
            QButton(t("PDF biriktirish"), { run(t("✓ PDF biriktirildi")) { yukla(c, o, akt, "pdf") } })
            QButton(t("Imzolangan skan"), { run(t("✓ Imzolangan skan biriktirildi")) { yukla(c, o, akt, "skan") } })
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (akt.holat == "yangi" && (taqdim == null)) c.openWeb?.let { w -> QButton(t("Zakazchikka yuborish (saytda)"), { w("/admin/aosr?obyekt=${o.id}") }) }
            if (taqdim != null && (taqdim.holat == "tuzatish" || taqdim.holat == "rad")) c.openWeb?.let { w -> QButton(t("Qayta yuborish (saytda)"), { w("/admin/aosr?obyekt=${o.id}") }) }
            if (akt.holat != "bekor") QButton(t("Bekor qilish"), { bekorOchiq = true }, kind = QButtonKind.Danger)
        }
        if (c.pdf != null) QButton(t("Blank (PDF)"), { pdfOchiq = true }, kind = QButtonKind.Secondary, loading = busy)
        else QHint(t("Akt blankasi (PDF) bu qurilmada yaratilmaydi; tayyor faylni shu yerdan biriktiring."))
    }
    if (pdfOchiq && akt != null) QDialog(t("Akt blankasi (PDF)"), { pdfOchiq = false }, confirm = t("Yuklab olish"), confirmEnabled = !busy, onConfirm = {
        pdfOchiq = false
        if (!busy) {
            busy = true; xabar = null
            scope.launch {
                val r = pdfBer(c, o, listOf(akt), false, sanasiz, bugun, akt)
                busy = false
                xabar = r
            }
        }
    }) {
        QHint(t("ШНК 3.01.01-22, 6-ilova shakli. Akt ma’lumotlari bo‘yicha PDF yasaladi, yuklab olinadi va aktga biriktiriladi."))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Checkbox(sanasiz, { sanasiz = it })
            Text(t("Sanasiz chop (sanalar bo‘sh qoladi)"), style = Q.type.bodySmall, color = Q.colors.text)
        }
    }

    if (matOchiq && akt != null) AosrMateriallarDialog(c, akt, { matOchiq = false }) { matOchiq = false; onSaved(true, t("✓ Akt yangilandi")) }
    if (bekorOchiq && akt != null) QDialog(t("Aktni bekor qilish"), { bekorOchiq = false }, confirm = t("Bekor qilish"), danger = true, onConfirm = {
        bekorOchiq = false; run(t("Akt bekor qilindi")) { c.api.bekorQil(akt) }
    }) { QHint(t("Akt o‘chirilmaydi — tarixda qoladi.")) }
}

/**
 * The blank / print book: lay out + write the PDF (host), spend the token like the site (`hujjatTokenBilan`), deliver the file, finish the spend; a single act's
 * PDF is then attached to the act (the site does the same). Returns (ok, message). Offline / token / delivery failures are shown as they are.
 */
internal suspend fun pdfBer(c: AosrContext, o: AosrObyekt, akts: List<AosrAkt>, kitob: Boolean, sanasiz: Boolean, bugun: String, biriktir: AosrAkt?): Pair<Boolean, String> {
    val t = c.t
    val yasa = c.pdf; val saqla = c.saveFile
    if (yasa == null || saqla == null) return false to t("Bu qurilmada PDF yaratib bo‘lmaydi")
    val natija = try {
        yasa.yasa(akts.map { aosrPdfAkt(it, o.nom, c.kompaniyaNom) }, kitob, sanasiz, bugun)
    } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) {
        return false to t("PDF yasalmadi: {x}").replace("{x}", e.message.orEmpty())
    }
    val sabab = if (kitob) aosrKitobSabab(o.nom, akts.size) else aosrPdfSabab(akts.first(), o.nom)
    val r = c.api.hujjatTokenBilan(sabab, natija.xesh, o.id) { saqla(natija.faylNomi, "application/pdf", natija.bytes) }
    if (r is KOut.Fail) return false to (if (aosrTokenYetmaydi(r)) t("Token yetmaydi. Hisobni to‘ldirib, qayta bosing.") else r.matn(t))
    val tk = (r as KOut.Ok).v
    val tokenMatn = if (tk.bepulTakror) t("Bu hujjat avval to‘langan — qayta yuklash bepul") else if (tk.sarflandi > 0) t("{n} token yechildi").replace("{n}", tk.sarflandi.toString()) else ""
    if (kitob || biriktir == null) return true to (t("✓ Pechat kitobi tayyor: {n} akt").replace("{n}", akts.size.toString()) + (if (tokenMatn.isNotEmpty()) " · $tokenMatn" else ""))
    val up = c.uploader.upload(o.id, "aosr_pdf", natija.faylNomi, natija.bytes)
    val att = if (up is KOut.Ok) c.api.faylBiriktir(biriktir.id, up.v, "pdf") else up
    return if (att is KOut.Fail) true to (t("PDF yuklab olindi, lekin aktga biriktirilmadi: {x}").replace("{x}", att.matn(t)))
    else true to (t("✓ PDF tayyor va aktga biriktirildi") + (if (tokenMatn.isNotEmpty()) " · $tokenMatn" else ""))
}

/** Choose a file with the platform picker, upload it to the object's documents and attach the document to the act. */
private suspend fun yukla(c: AosrContext, o: AosrObyekt, akt: AosrAkt, tur: String): KOut<*> {
    val fayl = c.pickFile() ?: return KOut.Ok(Unit)
    val up = c.uploader.upload(o.id, if (tur == "pdf") "aosr_pdf" else "aosr_skan", fayl.nom, fayl.bytes)
    if (up !is KOut.Ok) return up
    return c.api.faylBiriktir(akt.id, up.v, tur)
}

@Composable
private fun AosrMateriallarDialog(c: AosrContext, akt: AosrAkt, onClose: () -> Unit, onDone: () -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var rows by remember { mutableStateOf(akt.materialJson) }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var farq by remember { mutableStateOf<AosrTahrirNatija?>(null) }
    QDialog(t("Materiallar"), onClose, confirm = if (farq == null) t("Farqni ko‘rish") else t("Saqlash"), confirmEnabled = !busy, onConfirm = {
        busy = true; err = null
        scope.launch {
            val r = c.api.materiallar(akt, rows, quruq = farq == null)
            busy = false
            when (r) {
                is KOut.Fail -> err = r.matn(t)
                is KOut.Ok -> if (farq == null) { if (r.v.ozgargan == 0) err = t("O‘zgarish yo‘q") else farq = r.v } else onDone()
            }
        }
    }) {
        rows.forEachIndexed { i, m ->
            fun set(n: AosrMat) { rows = rows.mapIndexed { j, x -> if (j == i) n else x }; farq = null }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                QInput(m.nomi, { set(m.copy(nomi = it)) }, Modifier.fillMaxWidth(), placeholder = t("Nomi"))
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    QInput(m.marka, { set(m.copy(marka = it)) }, Modifier.weight(1f), placeholder = t("Marka"))
                    QInput(m.birlik, { set(m.copy(birlik = it)) }, Modifier.weight(1f), placeholder = t("Birlik"))
                }
                QInput(m.xarakteristika, { set(m.copy(xarakteristika = it)) }, Modifier.fillMaxWidth(), placeholder = t("Xarakteristika"))
                QInput(m.soni?.let { aosrHajmMatni(it).replace(" ", "") } ?: "", { s -> set(m.copy(soni = s.replace(',', '.').toDoubleOrNull())) }, Modifier.fillMaxWidth(), placeholder = t("Soni"))
                QButton(t("O‘chirish"), { rows = rows.filterIndexed { j, _ -> j != i }; farq = null }, kind = QButtonKind.Ghost)
            }
        }
        QButton(t("Material qo‘shish"), { rows = rows + AosrMat(""); farq = null }, kind = QButtonKind.Ghost)
        farq?.let { QNote(t("{n} ta maydon o‘zgaradi: {royxat}").replace("{n}", it.ozgargan.toString()).replace("{royxat}", it.maydonlar.joinToString(", ")), tone = QTone.Info) }
        err?.let { QNote(it, tone = QTone.Danger) }
    }
}
