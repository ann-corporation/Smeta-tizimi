package uz.anncorp.qurai.ui.dala

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QError
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kabinet.kbPul
import uz.anncorp.qurai.ui.theme.Q

/* Each screen takes the API and the translator (the key is the Uzbek text), so Android and Windows draw the same thing. */

@Composable
private fun Ustun(content: @Composable ColumnScope.() -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(8.dp), content = content)

@Composable
private fun Sahifa(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = content)

private fun xatoMatni(f: KOut.Fail, t: (String) -> String): String = when {
    f.kind == uz.anncorp.qurai.ui.kompaniya.KFail.OFFLINE -> t("Tarmoq yo‘q.")
    f.kind == uz.anncorp.qurai.ui.kompaniya.KFail.FORBIDDEN -> t("Bu bo‘limga ruxsatingiz yo‘q.")
    else -> f.message ?: t("O‘qib bo‘lmadi.")
}

/** null = loading. */
@Composable
private fun <T> yukla(kalit: Any?, t: (String) -> String, oqi: suspend () -> KOut<T>, chiz: @Composable (T) -> Unit) {
    var javob by remember(kalit) { mutableStateOf<KOut<T>?>(null) }
    var urinish by remember(kalit) { mutableStateOf(0) }
    LaunchedEffect(kalit, urinish) { javob = oqi() }
    when (val j = javob) {
        null -> QLoading()
        is KOut.Fail -> QError(xatoMatni(j, t), onRetry = { javob = null; urinish++ })
        is KOut.Ok -> chiz(j.v)
    }
}

private val HOLAT = mapOf("yuborilgan" to "Yuborilgan", "korilmoqda" to "Ko‘rilmoqda", "qabul" to "Qabul qilindi", "rad" to "Rad etildi", "tuzatish" to "Tuzatishga qaytdi")

@Composable
fun F2IzohEkran(api: DalaApi, t: (String) -> String, boshlangich: DTaqdim? = null) {
    var tanlangan by remember { mutableStateOf(boshlangich) }
    Sahifa {
        val tq = tanlangan
        if (tq == null) {
            yukla(api.kompaniyaId, t, { api.taqdimlar() }) { royxat ->
                if (royxat.isEmpty()) QEmpty(t("F-2 taqdimi yo‘q."))
                royxat.forEach { x ->
                    QListRow(
                        "F-2 " + (x.raqam ?: "#${x.aktId}"), sub = listOfNotNull(x.obyekt, x.kimdan).joinToString(" · "),
                        trailing = { QChip(t(HOLAT[x.holat] ?: x.holat), tone = if (x.holat == "qabul") QTone.Ok else if (x.holat == "rad") QTone.Danger else QTone.Info) },
                        onClick = { tanlangan = x },
                    )
                }
            }
        } else {
            QButton(t("Orqaga"), { tanlangan = null }, kind = QButtonKind.Ghost)
            F2Qatorlar(api, tq, t)
        }
    }
}

@Composable
private fun F2Qatorlar(api: DalaApi, tq: DTaqdim, t: (String) -> String) {
    var yangilash by remember { mutableStateOf(0) }
    var faqatIzohli by remember { mutableStateOf(false) }
    yukla(tq.id, t, { api.qatorlar(tq.id) }) { qatorlar ->
        yukla(tq.id to yangilash, t, { api.izohlar(tq) }) { izohlar ->
            val boyicha = izohlar.groupBy { it.qatorId }
            QButton(if (faqatIzohli) t("Hamma qatorlar") else t("Faqat izohli qatorlar"), { faqatIzohli = !faqatIzohli })
            val korinadi = qatorlar.filter { !faqatIzohli || boyicha[it.aktQatorId] != null }
            if (korinadi.isEmpty()) QEmpty(t("Izohli qator yo‘q."))
            korinadi.forEach { q -> QatorKarta(api, tq, q, boyicha[q.aktQatorId].orEmpty(), t) { yangilash++ } }
        }
    }
}

@Composable
private fun QatorKarta(api: DalaApi, tq: DTaqdim, q: DQator, izohlar: List<DIzoh>, t: (String) -> String, yozildi: () -> Unit) {
    var ochiq by rememberSaveable(q.aktQatorId) { mutableStateOf(false) }
    var matn by rememberSaveable(q.aktQatorId) { mutableStateOf("") }
    var xato by remember { mutableStateOf<String?>(null) }
    var band by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    QCard(title = q.nom, sub = listOfNotNull(q.hajm?.let { kbPul(it) }, q.birlik).joinToString(" ")) {
        Ustun {
        izohlar.forEach { i ->
            Column(Modifier.fillMaxWidth().padding(start = if (i.otaId != null) 16.dp else 0.dp, bottom = 6.dp)) {
                QHint((if (i.meniki) t("Siz") else i.kim ?: "—") + if (i.halQilingan) " · " + t("hal qilingan") else "")
                Text(i.matn, style = Q.type.bodySmall, color = Q.colors.text)
            }
        }
        if (!ochiq) QButton(if (izohlar.isEmpty()) t("Izoh yozish") else t("Javob yozish"), { ochiq = true })
        else {
            QInput(matn, { matn = it.take(4000) }, singleLine = false, minLines = 2, placeholder = t("Izoh matni"))
            xato?.let { QNote(it, tone = QTone.Danger) }
            QButton(t("Yuborish"), {
                scope.launch {
                    band = true
                    val r = api.izohYoz(tq.aloqaId, q.aktQatorId, matn, izohlar.firstOrNull { it.otaId == null && !it.halQilingan }?.id)
                    band = false
                    if (r is KOut.Fail) xato = xatoMatni(r, t) else { matn = ""; ochiq = false; xato = null; yozildi() }
                }
            }, kind = QButtonKind.Primary, enabled = matn.isNotBlank() && !band, loading = band)
        }
        }
    }
}

/** [bugun] = `yyyy-mm-dd`. Nothing is written until the person presses «Yozish» and confirms. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun KassaEkran(api: DalaApi, bugun: String, t: (String) -> String, newOp: () -> String) {
    val dan = bugun.take(8) + "01"
    var kirim by rememberSaveable { mutableStateOf(true) }
    var summa by rememberSaveable { mutableStateOf("") }
    var qarshi by rememberSaveable { mutableStateOf("4010") }
    var taraf by rememberSaveable { mutableStateOf<Long?>(null) }
    var asos by rememberSaveable { mutableStateOf("") }
    var op by rememberSaveable { mutableStateOf(newOp()) }
    var soraladi by remember { mutableStateOf<String?>(null) }
    var tasdiqli by remember { mutableStateOf(false) }
    var natija by remember { mutableStateOf<String?>(null) }
    var band by remember { mutableStateOf(false) }
    var yangilash by remember { mutableStateOf(0) }
    val scope = rememberCoroutineScope()
    val son = summa.replace(" ", "").replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }
    // A changed form is a new operation; the same form keeps its id so a repeated press cannot write twice.
    fun ozgardi() { op = newOp(); natija = null }
    fun yoz(tasdiq: Boolean) {
        val s = son ?: return
        scope.launch {
            band = true
            when (val r = api.kassaYoz(DKassaYozuv(kirim, bugun, s, qarshi, taraf, asos), tasdiq, op)) {
                is DKassaNatija.Yozildi -> { natija = t("Saqlandi."); summa = ""; asos = ""; taraf = null; op = newOp(); yangilash++ }
                is DKassaNatija.Tasdiq -> { tasdiqli = true; soraladi = t(r.matn) }
                is DKassaNatija.Rad -> natija = t(r.matn)
            }
            band = false
        }
    }
    Sahifa {
        yukla(yangilash, t, { api.kitob(dan, bugun) }) { k ->
            QKv(t("Kassa qoldig‘i"), kbPul(k.yopilish))
            val takror = son != null && k.orderlar.any { !it.bekor && it.kirim == kirim && it.sana == bugun && it.summa == son }
            QCard(title = t("Yangi order")) {
                Ustun {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(t("Kirim"), { kirim = true; qarshi = "4010"; taraf = null; ozgardi() }, kind = if (kirim) QButtonKind.Primary else QButtonKind.Secondary)
                    QButton(t("Chiqim"), { kirim = false; qarshi = "6010"; taraf = null; ozgardi() }, kind = if (!kirim) QButtonKind.Primary else QButtonKind.Secondary)
                }
                QInput(summa, { summa = it; ozgardi() }, label = t("Summa, so‘m"), keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Decimal))
                QInput(qarshi, { qarshi = it.filter(Char::isDigit).take(4); taraf = null; ozgardi() }, label = t("Qarshi hisob"))
                yukla(Triple(kirim, qarshi, yangilash), t, { api.taraflar(dan, bugun, kirim, qarshi) }) { taraflar ->
                    val qarzli = taraflar.filter { it.qarz != null }.take(6)
                    if (qarzli.isNotEmpty()) QHint(if (kirim) t("Ochiq qarzdorlar") else t("Biz qarzdormiz"))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        qarzli.forEach { x ->
                            QButton(x.nom + " · " + kbPul(x.qarz), { taraf = x.id; if (summa.isBlank()) summa = x.qarz.toString().removeSuffix(".0"); ozgardi() },
                                kind = if (taraf == x.id) QButtonKind.Primary else QButtonKind.Secondary)
                        }
                    }
                }
                QInput(asos, { asos = it.take(300); natija = null }, label = t("Asos (hujjat raqami yoki sabab)"))
                if (takror) QNote(t("Bugun shunday summali order allaqachon bor."), tone = QTone.Warn)
                val yetmaydi = !kirim && son != null && k.yopilish != null && son > k.yopilish
                if (yetmaydi) QNote(t("Kassada buncha pul yo‘q."), tone = QTone.Danger)
                natija?.let { QNote(it) }
                QButton(t("Yozish"), {
                    tasdiqli = false
                    soraladi = t(if (kirim) "Kirim orderi yozilsinmi?" else "Chiqim orderi yozilsinmi?") + " " + kbPul(son)
                }, kind = QButtonKind.Primary, enabled = son != null && qarshi.length == 4 && asos.isNotBlank() && !band && !yetmaydi, loading = band)
                }
            }
            if (k.orderlar.isEmpty()) QEmpty(t("Bu oyda order yo‘q."))
            k.orderlar.sortedByDescending { it.sana }.forEach { o ->
                QListRow(
                    (if (o.kirim) "+ " else "− ") + kbPul(o.summa), sub = listOfNotNull(o.sana, o.kontragent, o.asos).joinToString(" · "),
                    meta = if (o.bekor) t("bekor") else null,
                )
            }
        }
    }
    soraladi?.let { m ->
        QDialog(t("Tasdiqlang"), { soraladi = null }, confirm = t(if (tasdiqli) "Baribir saqlash" else "Yozish"), onConfirm = { soraladi = null; yoz(tasdiqli) }) {
            Text(m, style = Q.type.bodySmall, color = Q.colors.text)
        }
    }
}

/** «Keyingi qadam»: the role's free questions as buttons; the answer is computed by the server, no tokens. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun KeyingiQadamKarta(api: DalaApi, rol: String?, til: String, t: (String) -> String, modifier: Modifier = Modifier, onBolim: ((DalaBolim) -> Unit)? = null) {
    var savol by rememberSaveable(api.kompaniyaId) { mutableStateOf<String?>(null) }
    var javob by remember(api.kompaniyaId) { mutableStateOf<KOut<String>?>(null) }
    var urinish by remember { mutableStateOf(0) }
    LaunchedEffect(api.kompaniyaId, savol, urinish) {
        val s = savol ?: return@LaunchedEffect
        javob = null
        javob = api.savol(s, til)
    }
    QCard(modifier = modifier, title = t("Keyingi qadam")) {
        Ustun {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            rolSavollari(rol).forEach { s ->
                QButton(t(s).replaceFirstChar { it.uppercase() }, { savol = s; urinish++ }, kind = if (savol == s) QButtonKind.Primary else QButtonKind.Secondary)
            }
        }
        if (onBolim != null) FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            dalaBolimlar(rol).forEach { b -> QButton(t(b.nom), { onBolim(b) }, kind = QButtonKind.Ghost) }
        }
        if (savol != null) when (val j = javob) {
            null -> QLoading()
            is KOut.Fail -> QNote(xatoMatni(j, t), tone = QTone.Warn)
            is KOut.Ok -> Text(j.v, Modifier.padding(top = 8.dp), style = Q.type.bodySmall, color = Q.colors.text)
        }
        }
    }
}

/** Company purchase thresholds (read only here; the site edits them). */
@Composable
fun ChegaraEkran(api: DalaApi, t: (String) -> String) = Sahifa {
    yukla(api.kompaniyaId, t, { api.chegara() }) { c ->
        QCard(title = t("Xarid narxi chegarasi"), sub = t("Chegaradan oshgan kirim saqlashdan oldin ogohlantiradi.")) {
            Ustun {
            QKv(t("Narx oshishi"), c.narxFoiz?.let { "${kbPul(it)} %" } ?: t("belgilanmagan"))
            QKv(t("Miqdor farqi"), c.miqdorFoiz?.let { "${kbPul(it)} %" } ?: t("belgilanmagan"))
            }
        }
        QHint(t("O‘zgartirish saytda."))
    }
}
private val SVERKA_HOLAT = mapOf("mos" to "Mos", "sana_farq" to "Sana farqi", "summa_farq" to "Summa farqi", "faqat_men" to "Faqat bizda", "faqat_ular" to "Faqat ularda")

/** Akt-sverka on screen (read only); [bugun] = `yyyy-mm-dd`, the period is from 1 January. [onSayt] opens the site page (export, printing). */
@Composable
fun SverkaEkran(api: DalaApi, bugun: String, t: (String) -> String, boshlangich: DTomon? = null, onSayt: (() -> Unit)? = null) {
    var tomon by remember { mutableStateOf(boshlangich) }
    val dan = bugun.take(4) + "-01-01"
    Sahifa {
        val q = tomon
        if (q == null) {
            yukla(api.kompaniyaId, t, { api.sverkaTomonlar() }) { royxat ->
                if (royxat.isEmpty()) QEmpty(t("Solishtiradigan kontragent yo‘q."))
                royxat.forEach { x -> QListRow(x.nom, onClick = { tomon = x }) }
            }
        } else {
            QButton(t("Orqaga"), { tomon = null }, kind = QButtonKind.Ghost)
            yukla(q.id, t, { api.sverka(q.id, dan, bugun) }) { s ->
                QCard(title = q.nom, sub = "$dan — $bugun") {
                    Ustun {
                        when (s.holat) {
                            "mos" -> QNote(t("Hisoblar mos."), tone = QTone.Ok)
                            "farq" -> QNote(t("Hisoblar farq qiladi:") + " " + kbPul(s.farq), tone = QTone.Warn)
                            "tekshirib_bolmadi" -> QNote(t("Tekshirib bo‘lmadi: qarshi tomon yozuvi topilmadi."))
                        }
                        QKv(t("Bizda qoldiq"), kbPul(s.bizda))
                        QKv(t("Ularda qoldiq"), kbPul(s.ularda))
                        s.ogohlantirish.forEach { QHint(it) }
                    }
                }
                if (s.qatorlar.isEmpty()) QEmpty(t("Bu davrda hujjat yo‘q."))
                // Differences first.
                s.qatorlar.sortedBy { it.holat == "mos" }.forEach { r ->
                    QListRow(
                        r.hujjat ?: t("Hujjat raqamsiz"), sub = listOfNotNull(r.sana, t("bizda") + " " + kbPul(r.bizda), t("ularda") + " " + kbPul(r.ularda)).joinToString(" · "),
                        trailing = { QChip(t(SVERKA_HOLAT[r.holat] ?: r.holat), tone = if (r.holat == "mos") QTone.Ok else QTone.Warn) },
                    )
                }
            }
        }
        if (onSayt != null) QButton(t("Saytda ochish"), onSayt, kind = QButtonKind.Ghost)
    }
}
