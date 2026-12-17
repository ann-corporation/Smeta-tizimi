package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.XATO_UMUMIY
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.theme.Q

/*
 * «AOSR» of the site (`/admin/aosr`, TestAosr.tsx) as ONE Compose screen for Windows and Android: register of the object's acts, create / edit (work picker,
 * dates, materials, commission), commission autofill, signature status (draft / sent to the counterparty / signed on paper / approved), attaching the PDF or
 * the signed scan (native file picker), sending to the customer. The act's PDF / Excel blank is built by the site (client-side); the app does not
 * lay out documents. Every write is online only; a step-up is the app's existing confirm inside the transport.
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
        if (o != null) androidx.compose.runtime.key(o.id) { AosrObyektEkran(c, o) }
    }
}

private sealed interface Rejim {
    data object Royxat : Rejim
    data class Forma(val f: AosrForma, val tanlangan: List<AosrIsh>) : Rejim
    data object Ishlar : Rejim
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
    LaunchedEffect(o.id, nonce) {
        akts = null
        akts = c.api.akts(o.id)
        sana = (c.api.sana(o.id) as? KOut.Ok)?.v
        taqdim = (c.api.taqdimlar() as? KOut.Ok)?.v.orEmpty()
    }
    val yoza = aosrYozaOladi(c.role)
    val bugun = bugunToshkent(c.nowMillis())
    val reload = { nonce++ }
    val list = (akts as? KOut.Ok)?.v.orEmpty()

    xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
    when (val r = rejim) {
        Rejim.Ishlar -> {
            LaunchedEffect(o.id) { if (ishlar == null) ishlar = c.api.ishlar(o.id) }
            AosrIshTanlash(c, ishlar, onBack = { rejim = Rejim.Royxat }) { sel -> rejim = Rejim.Forma(aosrYangiForma(list, bugun, sel), sel) }
        }
        is Rejim.Forma -> AosrFormaEkran(c, o, r.f, r.tanlangan, list, r.f.id?.let { taqdim[it] }, bugun, yoza, onBack = { rejim = Rejim.Royxat }) { msg -> xabar = true to msg; rejim = Rejim.Royxat; reload() }
        Rejim.Royxat -> {
            var holat by remember { mutableStateOf("") }
            var query by remember { mutableStateOf("") }
            var bekorKorsat by remember { mutableStateOf(false) }
            var sanaOchiq by remember { mutableStateOf(false) }
            var toldirTasdiq by remember { mutableStateOf<AosrToldir?>(null) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (yoza) {
                    QButton(t("Yangi akt"), { rejim = Rejim.Forma(aosrYangiForma(list, bugun), emptyList()) }, kind = QButtonKind.Primary)
                    QButton(t("Ishlardan akt"), { rejim = Rejim.Ishlar })
                }
                QButton(t("Yangilash"), { reload() }, kind = QButtonKind.Ghost)
            }
            sana?.let { s ->
                if (s.jami != null) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                        onClick = akt?.let { x -> { rejim = Rejim.Forma(aosrFormaFrom(x), emptyList()) } },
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
            QSearchField(query, { query = it }, Modifier.fillMaxWidth(), t("Raqam yoki ish nomi"))
            val cnt = aosrHolatlarSoni(list)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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
                    val shown = aosrTartibla(aosrFiltr(a.v, holat, query, bekorKorsat))
                    if (shown.isEmpty()) QEmpty(t("Akt yo‘q — «Ishlardan akt» bilan yarating"))
                    else LazyColumn(Modifier.heightIn(max = 560.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        items(shown, key = { it.id }) { akt ->
                            val tq = taqdim[akt.id]
                            QListRow(
                                "№ ${akt.raqam.ifBlank { "—" }} · ${akt.ishNomi.ifBlank { "—" }}",
                                sub = listOfNotNull(akt.sana, aosrTurNomi(t, akt.tur), akt.boglanganIsh?.let { "${t("Ishlar")}: $it" }).joinToString(" · "),
                                trailing = {
                                    // A draft that was sent shows the counterparty's status instead of «Qoralama».
                                    if (akt.holat == "yangi" && tq != null) QChip(aosrTaqdimNomi(t, tq.holat), tone = if (tq.holat == "qabul") QTone.Ok else if (tq.holat == "rad" || tq.holat == "tuzatish") QTone.Warn else QTone.Accent)
                                    else QChip(aosrHolatNomi(t, akt.holat), tone = holatTone(akt.holat))
                                },
                                onClick = { rejim = Rejim.Forma(aosrFormaFrom(akt), emptyList()) },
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
private fun AosrIshTanlash(c: AosrContext, ishlar: KOut<List<AosrIsh>>?, onBack: () -> Unit, onTanla: (List<AosrIsh>) -> Unit) {
    val t = c.t
    var query by remember { mutableStateOf("") }
    var aktsiz by remember { mutableStateOf(true) }
    var sel by remember { mutableStateOf(setOf<Long>()) }
    QButton(t("Orqaga"), onBack, kind = QButtonKind.Ghost)
    QHint(t("Bajarilgan ishlarni belgilang — ularning nomi va hajmidan akt qoralamasi tuziladi (hajm serverdan)."))
    when (ishlar) {
        null -> QLoading()
        is KOut.Fail -> QNote(ishlar.matn(t), tone = QTone.Danger)
        is KOut.Ok -> {
            QSearchField(query, { query = it }, Modifier.fillMaxWidth(), t("Ish nomi yoki kodi"))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                QButton(t("Aktsiz ishlar"), { aktsiz = true }, kind = if (aktsiz) QButtonKind.Primary else QButtonKind.Secondary)
                QButton(t("Hammasi"), { aktsiz = false }, kind = if (!aktsiz) QButtonKind.Primary else QButtonKind.Secondary)
                QButton("${t("Tanlash")} (${sel.size})", { onTanla(ishlar.v.filter { it.qatorId in sel }) }, kind = QButtonKind.Primary, enabled = sel.isNotEmpty())
            }
            val shown = aosrIshFiltr(ishlar.v, query, aktsiz).take(400)
            LazyColumn(Modifier.heightIn(max = 560.dp)) {
                items(shown, key = { it.qatorId }) { w ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Checkbox(w.qatorId in sel, { on -> sel = if (on) sel + w.qatorId else sel - w.qatorId })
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
    c: AosrContext, o: AosrObyekt, boshlang: AosrForma, tanlangan: List<AosrIsh>, hamma: List<AosrAkt>, taqdim: AosrTaqdim?, bugun: String, yoza: Boolean,
    onBack: () -> Unit, onSaved: (String) -> Unit,
) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var f by remember { mutableStateOf(boshlang) }
    var busy by remember { mutableStateOf(false) }
    var xabar by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
    var yuborOchiq by remember { mutableStateOf(false) }
    var matOchiq by remember { mutableStateOf(false) }
    var bekorOchiq by remember { mutableStateOf(false) }
    val akt = hamma.firstOrNull { it.id == f.id }
    val locked = !yoza

    fun run(okMatn: String?, blok: suspend () -> KOut<*>) {
        if (busy) return
        busy = true; xabar = null
        scope.launch {
            val r = blok()
            busy = false
            r.fail(c)?.let { xabar = false to it; return@launch }
            if (okMatn != null) onSaved(okMatn)
        }
    }

    QButton(t("Orqaga"), onBack, kind = QButtonKind.Ghost)
    Text(if (f.id != null) t("Akt № {r}").replace("{r}", f.raqam) else t("Yangi akt"), style = Q.type.titleMedium, color = Q.colors.text)
    xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
    if (locked) QNote(t("Bu rol aktni faqat ko‘ra oladi."), tone = QTone.Info)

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

    // ---- signature status
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(t("Imzo holati"), style = Q.type.titleSmall, color = Q.colors.text)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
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

    // ---- actions
    if (!locked) QButton(t("Saqlash"), {
        val bad = aosrTekshir(f, bugun)
        if (bad != null) { xabar = false to (if (bad == "nom") t("Ish nomini kiriting") else aosrSanaXatoMatni(t, bad)); return@QButton }
        run(t("✓ Akt saqlandi")) {
            val r = c.api.saqla(o.id, f)
            // A new act made from chosen works links them at once (the site does the same).
            if (r is KOut.Ok && f.id == null && tanlangan.isNotEmpty() && r.v != null) c.api.boglash(r.v, tanlangan.map { it.qatorId }) else r
        }
    }, kind = QButtonKind.Primary, loading = busy)

    if (akt != null && !locked) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QButton(t("Materiallar (tuzilgan)"), { matOchiq = true })
            QButton(t("PDF biriktirish"), { run(t("✓ PDF biriktirildi")) { yukla(c, o, akt, "pdf") } })
            QButton(t("Imzolangan skan"), { run(t("✓ Imzolangan skan biriktirildi")) { yukla(c, o, akt, "skan") } })
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            if (akt.holat == "yangi" && (taqdim == null)) QButton(t("Zakazchikka yuborish"), { yuborOchiq = true })
            if (taqdim != null && (taqdim.holat == "tuzatish" || taqdim.holat == "rad")) QButton(t("Qayta yuborish"), { yuborOchiq = true })
            if (akt.holat != "bekor") QButton(t("Bekor qilish"), { bekorOchiq = true }, kind = QButtonKind.Danger)
        }
        QHint(t("Akt blankasi (PDF / Excel) saytda tayyorlanadi; tayyor faylni shu yerdan biriktiring."))
    }

    if (matOchiq && akt != null) AosrMateriallarDialog(c, akt, { matOchiq = false }) { matOchiq = false; onSaved(t("✓ Akt yangilandi")) }
    if (yuborOchiq && akt != null) AosrYuborDialog(c, akt, { yuborOchiq = false }) { yuborOchiq = false; onSaved(t("АОСР yuborildi — buyurtmachi / texnadzor qarori kutilmoqda")) }
    if (bekorOchiq && akt != null) QDialog(t("Aktni bekor qilish"), { bekorOchiq = false }, confirm = t("Bekor qilish"), danger = true, onConfirm = {
        bekorOchiq = false; run(t("Akt bekor qilindi")) { c.api.bekorQil(akt) }
    }) { QHint(t("Akt o‘chirilmaydi — tarixda qoladi.")) }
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

@Composable
private fun AosrYuborDialog(c: AosrContext, akt: AosrAkt, onClose: () -> Unit, onDone: () -> Unit) {
    val t = c.t
    val scope = rememberCoroutineScope()
    var aloqalar by remember { mutableStateOf<KOut<List<AosrAloqa>>?>(null) }
    var tanlov by remember { mutableStateOf<AosrAloqa?>(null) }
    var izoh by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(akt.id) {
        aloqalar = c.api.aloqalar()
        (aloqalar as? KOut.Ok)?.v?.let { aosrQabulQiluvchilar(it).singleOrNull()?.let { x -> tanlov = x } }
    }
    val list = (aloqalar as? KOut.Ok)?.v?.let { aosrQabulQiluvchilar(it) }.orEmpty()
    QDialog(t("Zakazchikka yuborish"), onClose, confirm = t("Yuborish"), confirmEnabled = !busy && tanlov != null, onConfirm = {
        val a = tanlov ?: return@QDialog
        busy = true; err = null
        scope.launch {
            val r = c.api.yubor(a.id, akt.id, izoh)
            busy = false
            if (r is KOut.Fail) err = r.matn(t) else onDone()
        }
    }) {
        when (val a = aloqalar) {
            null -> QLoading()
            is KOut.Fail -> QNote(a.matn(t), tone = QTone.Danger)
            is KOut.Ok -> if (list.isEmpty()) QHint(t("Yuborib bo‘lmaydi: bu hujjatni qabul qiladigan tomon (buyurtmachi yoki texnadzor) bilan faol aloqa yo‘q. Aloqani saytda o‘rnating."))
            else {
                QSelect(tanlov, list, { "${it.nom} (${it.rol})" }, { tanlov = it }, title = t("Kimga"), placeholder = t("— tanlang —"), fill = true)
                QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
                QHint(t("Yuborilgach hujjat zakazchikka ochiladi va tahrirlanmaydi; qaror — zakazchikda."))
            }
        }
        err?.let { QNote(it, tone = QTone.Danger) }
    }
}
