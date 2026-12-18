package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.theme.Q

// ---------------------------------------------------------------- buyurtmachi kabineti

/** Sayt kiritmasi kabi: bo'shliq/vergul bilan yozilgan summa -> son (o'qib bo'lmasa yoki <= 0 bo'lsa null). */
fun kbSummaOqi(s: String): Double? = s.replace(" ", "").replace(',', '.').toDoubleOrNull()?.takeIf { it > 0 }

@Composable
internal fun ZakazchikEkran(ctx: KbContext) {
    val t = ctx.t
    var bolim by remember { mutableStateOf("bugun") }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QButton(t("Bugun"), { bolim = "bugun" }, kind = if (bolim == "bugun") QButtonKind.Primary else QButtonKind.Secondary)
            QButton(t("Hujjatlar qabuli"), { bolim = "qabul" }, kind = if (bolim == "qabul") QButtonKind.Primary else QButtonKind.Secondary)
        }
        if (bolim == "qabul") QabulEkran(ctx, buyurtmachi = true) else BugunBolim(ctx)
        KbSaytda(ctx, "zakazchik", if (ctx.hujjat != null) "Nazoratchi tayinlash va vakolat — saytda" else "Nazoratchi tayinlash, vakolat va hisobotlar — saytda")
    }
}

@Composable
private fun BugunBolim(ctx: KbContext) {
    val t = ctx.t
    KbYukla(ctx, ctx.api.kompaniyaId, { ctx.api.bugun() }) { b, reload ->
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            KbSarlavha(t("Buyurtmachi kabineti"), b.sana?.take(10))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                QChip(t("Sizdan javob kutilmoqda") + ": ${b.kutish.jami}", tone = if (b.kutish.jami > 0) QTone.Warn else QTone.Neutral)
                QChip(t("Kechikkan") + ": ${b.kutish.kechikkan}", tone = if (b.kutish.kechikkan > 0) QTone.Danger else QTone.Neutral)
                QChip(t("To‘lov xabari kutilmoqda") + ": ${b.kutish.tolovXabar}")
            }
            ctx.hujjat?.let { h ->
                val sana = b.sana?.take(10) ?: ctx.bugun()
                uz.anncorp.qurai.ui.hujjat.HujjatTugma(
                    t, h, t("Oylik hisobot (Excel)"), t("Oylik hisobot yuklab olinsinmi?"), listOf((ctx.kompaniyaNom ?: "") + " · " + sana),
                    { dz -> ZakazchikHisobot.spec(b.obyektlar, ctx.kompaniyaNom ?: "", sana, ctx.api.kompaniyaId, dz) },
                )
            }
            if (b.obyektlar.isEmpty()) QHint(t("Sizga ochilgan obyekt yo‘q."))
            b.obyektlar.forEach { o -> key(o.aloqaId to o.obyektId) { ObyektKarta(ctx, o, reload) } }
        }
    }
}

@Composable
private fun ObyektKarta(ctx: KbContext, o: KbBugunObyekt, reload: () -> Unit) {
    val t = ctx.t
    var dialog by remember { mutableStateOf(false) }
    QPanel {
        Text(o.obyektNom, style = Q.type.titleSmall, color = Q.colors.text)
        QHint(o.qarshiNom + (o.shartnomaRaqam?.let { " · № $it" } ?: ""))
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            QKv(t("Shartnoma"), kbPul(o.shartnoma)); QKv(t("Smeta"), kbPul(o.smeta)); QKv(t("Fakt"), kbPul(o.fakt))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            QKv(t("F-2"), kbPul(o.f2)); QKv(t("F-3"), kbPul(o.f3)); QKv(t("To‘langan"), kbPul(o.tolangan))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            QKv(t("Qarz"), kbPul(o.qarz)); QKv(t("To‘lov xabari kutilmoqda"), kbPul(o.xabarKutilmoqda))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QChip(t("Hujjat") + ": ${o.kutayotgan}", tone = if (o.kutayotgan > 0) QTone.Warn else QTone.Neutral)
            QChip(t("Murojaat") + ": ${o.ochiqMurojaat}")
        }
        QButton(t("To‘lov xabari yuborish"), { dialog = true }, kind = QButtonKind.Secondary)
    }
    if (dialog) TolovXabarDialog(ctx, o) { dialog = false; reload() }
}

@Composable
private fun TolovXabarDialog(ctx: KbContext, o: KbBugunObyekt, yop: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KbAmal() }
    val opId = remember { ctx.api.yangiOp() }
    var summa by remember { mutableStateOf("") }
    var sana by remember { mutableStateOf(ctx.bugun()) }
    var raqam by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    val son = kbSummaOqi(summa)
    var yuborildi by remember { mutableStateOf(false) }
    QDialog(
        title = t("To‘lov xabari") + ": " + o.obyektNom, onDismiss = { if (yuborildi) yop() else if (!amal.busy) yop() },
        confirm = if (yuborildi) null else t("Yuborish"), confirmEnabled = son != null && !amal.busy,
        onConfirm = {
            val s = son ?: return@QDialog
            amal.bajar(scope, ctx, "To‘lov xabari yuborildi", { ctx.api.tolovXabarYoz(o.obyektId, s, sana, raqam.trim().ifEmpty { null }, izoh.trim().ifEmpty { null }, opId) }) { yuborildi = true }
        },
        dismissText = if (yuborildi) t("Yopish") else t("Bekor qilish"),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QHint(t("Pudratchiga to‘lagan summangizni xabar qiling. Tasdiqlash serverda."))
            QInput(summa, { summa = it }, Modifier.fillMaxWidth(), label = t("Summa"), enabled = !yuborildi, error = if (summa.isNotBlank() && son == null) t("Musbat son kiriting") else null)
            QDateField(sana, { sana = it }, Modifier.fillMaxWidth(), label = t("Sana"))
            QInput(raqam, { raqam = it }, Modifier.fillMaxWidth(), label = t("Hujjat raqami"), enabled = !yuborildi)
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2, enabled = !yuborildi)
            KbXabar(amal)
        }
    }
}

// ---------------------------------------------------------------- laboratoriya

private val STOL_FILTRLAR = listOf("hammasi" to "Hammasi", "kutayotgan" to "Qaror kutayotgan", "tuzatish" to "Tuzatish kerak", "nomos" to "Mos emas / noma‘lum", "kutilmoqda" to "So‘rov (natija kutilmoqda)")

@Composable
internal fun LabEkran(ctx: KbContext) {
    val t = ctx.t
    var bolim by remember { mutableStateOf("kelgan") }
    var tanlangan by remember { mutableStateOf<Long?>(null) }
    var tick by remember { mutableStateOf(0) }
    var yangi by remember { mutableStateOf<SorovKontekst?>(null) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        KbSarlavha(t("Laboratoriya"), t("Sinov so‘rovlari va protokollar."))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("kelgan" to "Menga kelgan", "yuborilgan" to "Men yuborgan", "stol" to "Laboratoriya stoli", "yuklash" to "Protokol yuklash").forEach { (k, nom) ->
                QButton(t(nom), { bolim = k; tanlangan = null; yangi = null }, kind = if (bolim == k) QButtonKind.Primary else QButtonKind.Secondary)
            }
        }
        val tn = tanlangan
        val yk = yangi
        when {
            yk != null -> key(yk) { SorovYuborForma(ctx, yk, { yangi = null; tick++ }, { yangi = null }) }
            tn != null -> {
                QButton(t("← Ro‘yxat"), { tanlangan = null }, kind = QButtonKind.Ghost)
                key(tn, tick) { SorovTafsilotEkran(ctx, tn) { tick++; tanlangan = null } }
            }
            bolim == "stol" -> StolEkran(ctx, tick) { tanlangan = it }
            bolim == "yuklash" -> key(tick) { ProtokolYuklashForma(ctx) { tick++; bolim = "stol" } }
            else -> {
                if (bolim == "yuborilgan") QButton(t("Yangi sinov so‘rovi"), { yangi = SorovKontekst() }, kind = QButtonKind.Primary)
                key(bolim, tick) { SorovRoyxati(ctx, bolim, { tanlangan = it }, if (bolim == "yuborilgan") ({ s -> yangi = s.qaytaKontekst() }) else null) }
            }
        }
    }
}

/** Sayt `SorovKontekst`: so'rov qayerdan (obyekt / АОСР / ish qatori) va qayta sinov bo'lsa asl so'rov. Bo'sh = mustaqil yangi so'rov (obyekt formada tanlanadi). */
internal data class SorovKontekst(
    val obyektId: Long? = null, val obyektNom: String? = null, val aosrId: Long? = null, val aosrRaqam: String? = null, val qatorId: Long? = null, val aslSorovId: Long? = null, val konstruksiya: String = "",
)

/** Sayt `LabKabinet`: «Qayta sinov so'rash» kontekst = (obyekt, АОСР, ish qatori, asl so'rov id). */
internal fun KbSorov.qaytaKontekst() = SorovKontekst(obyektId.takeIf { it > 0 }, obyektNom, aosrId, aosrRaqam, qatorId, id, konstruksiya.orEmpty())

/** Sayt `SorovlarRoyxati`: «Qayta sinov so'rash» faqat yuborgan tomonga, natija «mos emas» va so'rov majburiy bo'lsa. */
internal fun kbQaytaMumkin(s: KbSorov): Boolean = s.natija == "mos_emas" && s.majburiy

@Composable
private fun SorovYuborForma(ctx: KbContext, k: SorovKontekst, tayyor: () -> Unit, yopish: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KbAmal() }
    val opId = remember { ctx.api.yangiOp() }
    val qayta = k.aslSorovId != null
    var aloqa by remember { mutableStateOf<KbAloqa?>(null) }
    var obyekt by remember { mutableStateOf<KbSorovObyekt?>(k.obyektId?.let { KbSorovObyekt(it, k.obyektNom ?: "#$it") }) }
    var tur by remember { mutableStateOf<KbSinovTuri?>(null) }
    var konstruksiya by remember { mutableStateOf(k.konstruksiya) }
    var joy by remember { mutableStateOf("") }
    var namuna by remember { mutableStateOf("") }
    var muddat by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    var majburiy by remember { mutableStateOf(true) }
    KbYukla(ctx, "sorov-forma", { ctx.api.sorovForma() }) { f, _ ->
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (qayta) t("Qayta sinov so‘rovi") else t("Sinov so‘rovi"), style = Q.type.titleSmall, color = Q.colors.text)
                if (k.aosrRaqam != null) QHint("АОСР: ${k.aosrRaqam}")
                if (f.aloqalar.isEmpty()) QHint(t("Laboratoriya bilan faol aloqa yo‘q. «Tomonlar aloqasi» sahifasida laboratoriyani taklif qiling (rol: laboratoriya)."))
                QSelect(aloqa, f.aloqalar, { it.qarshiNom }, { aloqa = it }, title = t("Laboratoriya"), placeholder = t("— tanlang —"), fill = true)
                if (k.obyektId == null) QSelect(obyekt, f.obyektlar, { it.nom }, { obyekt = it }, title = t("Obyekt"), placeholder = t("— tanlang —"), fill = true)
                else QKv(t("Obyekt"), k.obyektNom ?: "—")
                if (!qayta) {
                    QSelect(tur, f.turlar, { it.nom }, { tur = it }, title = t("Sinov turi"), placeholder = t("— tanlang —"), fill = true)
                    tur?.standart?.let { QHint(t("Norma") + ": " + it) }
                }
                QInput(konstruksiya, { konstruksiya = it.take(300) }, Modifier.fillMaxWidth(), label = t("Konstruksiya / qism"))
                QInput(joy, { joy = it.take(300) }, Modifier.fillMaxWidth(), label = t("Joy (qavat, o‘q)"))
                QInput(namuna, { namuna = it.filter { c -> c.isDigit() }.take(4) }, Modifier.fillMaxWidth(), label = t("Namuna soni"))
                QDateField(muddat.ifEmpty { null }, { muddat = it }, Modifier.fillMaxWidth(), label = t("Muddat"))
                QInput(izoh, { izoh = it.take(1500) }, Modifier.fillMaxWidth(), label = t("Izoh"))
                QButton((if (majburiy) "● " else "○ ") + t("Majburiy sinov (mos emas bo‘lsa АОСР yuborilmaydi)"), { majburiy = !majburiy }, Modifier.fillMaxWidth(), kind = if (majburiy) QButtonKind.Primary else QButtonKind.Secondary)
                KbXabar(amal)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(t("So‘rov yuborish"), {
                        val a = aloqa ?: return@QButton
                        val ob = obyekt ?: return@QButton
                        val p = KbSorovYuborish(a.id, tur?.kalit, ob.id, k.aosrId, k.qatorId, konstruksiya.trim(), joy.trim(), namuna.toIntOrNull(), muddat, izoh.trim(), majburiy, k.aslSorovId)
                        amal.bajar(scope, ctx, if (qayta) "Qayta sinov so‘rovi yuborildi" else "Sinov so‘rovi laboratoriyaga yuborildi", { ctx.api.sorovYubor(p, opId) }, { tayyor() })
                    }, kind = QButtonKind.Primary, enabled = !amal.busy && kbSorovTayyor(aloqa?.id, obyekt?.id, tur?.kalit, qayta), loading = amal.busy)
                    QButton(t("Yopish"), yopish, kind = QButtonKind.Ghost)
                }
            }
        }
    }
}

@Composable
private fun SorovRoyxati(ctx: KbContext, yonalish: String, tanla: (Long) -> Unit, qayta: ((KbSorov) -> Unit)? = null) {
    val t = ctx.t
    // Yuborgan tomon uchun sayt hamma so'rovni ko'rsatadi (natijasi «mos emas» bo'lgan, yopilgan so'rovdan qayta sinov so'raladi); kelganlar — faqat ochiq.
    KbYukla(ctx, yonalish, { ctx.api.sorovlar(yonalish, if (qayta != null) null else "ochiq") }) { royxat, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (royxat.isEmpty()) QHint(t("Ochiq so‘rov yo‘q."))
            royxat.forEach { s ->
                QPanel {
                    Text(s.sinovNom, style = Q.type.titleSmall, color = Q.colors.text)
                    QHint((s.obyektNom ?: "—") + (s.qarshiNom?.let { " · $it" } ?: "") + (s.aosrRaqam?.let { " · АОСР № $it" } ?: ""))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        QChip(natijaNomi(t, s.natija), tone = natijaTone(s.natija))
                        if (s.kechikkan) QChip(t("Kechikkan"), tone = QTone.Danger)
                        if (s.qayta) QChip(t("Qayta sinov"), tone = QTone.Warn)
                        s.muddat?.let { QChip(t("Muddat") + ": " + it.take(10)) }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        QButton(t("Ochish"), { tanla(s.id) }, kind = QButtonKind.Ghost)
                        if (qayta != null && kbQaytaMumkin(s)) QButton(t("Qayta sinov so‘rash"), { qayta(s) }, kind = QButtonKind.Secondary)
                    }
                }
            }
        }
    }
}

@Composable
private fun SorovTafsilotEkran(ctx: KbContext, id: Long, tayyor: () -> Unit) {
    val t = ctx.t
    KbYukla(ctx, id, { ctx.api.sorovTafsilot(id) }) { s, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            KbSarlavha(s.sinovNom, s.standart)
            QPanel {
                QKv(t("Obyekt"), s.obyektNom ?: "—")
                QKv(t("Natija"), natijaNomi(t, s.natija) + (s.protokolRaqam?.let { " · № $it" } ?: "") + (s.protokolSana?.let { " · ${it.take(10)}" } ?: ""))
                s.konstruksiya?.let { QKv(t("Konstruksiya"), it) }
                s.beruvchiNom?.let { QKv(t("So‘rov yuborgan"), it) }
                s.maydonlar.filter { s.natijaMaydon[it.kalit] != null }.forEach { m -> QHint(m.nom + ": " + s.natijaMaydon[m.kalit] + (m.birlik?.let { " $it" } ?: "")) }
                if (!s.xulosa.isNullOrBlank()) QHint(t("Xulosa") + ": " + s.xulosa)
            }
            if (s.menLaboratoriyaman && !s.yopiq) ProtokolForma(ctx, s, tayyor)
            else if (s.yopiq) QHint(t("So‘rov yopilgan."))
            else QHint(t("Protokolni laboratoriya to‘ldiradi."))
        }
    }
}

@Composable
private fun ProtokolForma(ctx: KbContext, s: KbSorovTafsilot, tayyor: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KbAmal() }
    var qiymat by remember(s.id) { mutableStateOf(s.natijaMaydon) }
    var natija by remember(s.id) { mutableStateOf(if (s.natija == "kutilmoqda") "" else s.natija) }
    var raqam by remember(s.id) { mutableStateOf(s.protokolRaqam.orEmpty()) }
    var sana by remember(s.id) { mutableStateOf(s.protokolSana?.take(10) ?: ctx.bugun()) }
    var xulosa by remember(s.id) { mutableStateOf(s.xulosa.orEmpty()) }
    var summa by remember(s.id) { mutableStateOf("") }
    var invRaqam by remember(s.id) { mutableStateOf("") }
    var invSana by remember(s.id) { mutableStateOf("") }
    var muddat by remember(s.id) { mutableStateOf(kbKunOldin(ctx.bugun(), -7)) }
    var hujjatlar by remember(s.id) { mutableStateOf(emptyList<Long>()) }
    var fotoBand by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    var qarzXabar by remember { mutableStateOf<String?>(null) }
    val turlar = s.maydonlar.associate { it.kalit to it.tur }
    QPanel {
        Text(if (s.natija == "kutilmoqda") t("Protokolni to‘ldirish") else t("Protokolni yangilash"), style = Q.type.titleSmall, color = Q.colors.text)
        s.maydonlar.forEach { m ->
            QInput(qiymat[m.kalit].orEmpty(), { v -> qiymat = qiymat + (m.kalit to v) }, Modifier.fillMaxWidth(),
                label = m.nom + (m.birlik?.let { " ($it)" } ?: "") + if (m.majburiy) " *" else "")
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("mos" to "Mos", "mos_emas" to "Mos emas", "nomalum" to "Noma‘lum").forEach { (k, nom) ->
                QButton(t(nom), { natija = k }, kind = if (natija == k) QButtonKind.Primary else QButtonKind.Secondary)
            }
        }
        if (natija == "nomalum") QNote(t("Noma‘lum natija «mos» hisoblanmaydi: akt tasdiqlanmaydi, qayta sinov kerak bo‘ladi."), tone = QTone.Warn)
        QInput(raqam, { raqam = it }, Modifier.fillMaxWidth(), label = t("Protokol raqami") + " *")
        QDateField(sana, { sana = it }, Modifier.fillMaxWidth(), label = t("Protokol sanasi"))
        if (natija != "mos" && natija != "") QDateField(muddat, { muddat = it }, Modifier.fillMaxWidth(), label = t("Bartaraf etish muddati"))
        QInput(xulosa, { xulosa = it }, Modifier.fillMaxWidth(), label = t("Xulosa") + if (natija == "mos_emas" || natija == "nomalum") " *" else "", singleLine = false, minLines = 2)
        QInput(summa, { summa = it }, Modifier.fillMaxWidth(), label = t("Hisob summasi (QQS bilan)"))
        QInput(invRaqam, { invRaqam = it }, Modifier.fillMaxWidth(), label = t("Hisob-faktura raqami"))
        QDateField(invSana.ifEmpty { null }, { invSana = it }, Modifier.fillMaxWidth(), label = t("Hisob-faktura sanasi"))
        val fayl = ctx.fayl
        val obyektId = s.obyektId
        if (fayl != null && obyektId != null) QButton(t("Protokol fayli") + " (${hujjatlar.size})", {
            if (fotoBand) return@QButton
            fotoBand = true; xato = null
            scope.launch {
                val r = fayl.tanlaVaYukla(obyektId, KbTuri.LAB_PROTOKOL, false)
                fotoBand = false
                when (r) { null -> Unit; is KOut.Ok -> hujjatlar = hujjatlar + r.v; is KOut.Fail -> xato = r.matn(t) }
            }
        }, loading = fotoBand)
        xato?.let { QNote(it, tone = QTone.Danger) }
        KbXabar(amal)
        qarzXabar?.let { QHint(it) }
        QButton(if (s.natija == "kutilmoqda") t("Protokolni yuborish") else t("Protokolni yangilash"), {
            val mx = if (natija == "nomalum") null else kbMaydonXatosi(s.maydonlar, qiymat)
            when {
                mx != null -> xato = mx
                natija.isEmpty() -> xato = t("Natijani tanlang: mos yoki mos emas")
                raqam.isBlank() -> xato = t("Protokol raqamini kiriting")
                else -> {
                    xato = null
                    val p = KbLabNatijaYuborish(s.id, s.versiya, natija, raqam, sana, qiymat, turlar, xulosa, summa, invRaqam, invSana, if (natija != "mos") muddat else "", hujjatlar)
                    amal.bajar(scope, ctx, if (natija != "mos") "Protokol yuborildi — pudratchiga predpisaniya ochildi" else "Protokol yuborildi va АОСР ga ilova qilindi", { ctx.api.labNatijaYubor(p) }) { qarz ->
                        qarzXabar = when (qarz) {
                            "yozildi" -> t("Hisob pudratchining qarzdorligiga yozildi")
                            "shartnoma_yoq" -> t("Pudratchida laboratoriya shartnomasi yo‘q — qarzga yozilmadi")
                            "shartnoma_noaniq" -> t("Pudratchida bir nechta laboratoriya shartnomasi — qarzga yozilmadi")
                            else -> null
                        }
                        if (qarzXabar == null) tayyor()
                    }
                }
            }
        }, kind = QButtonKind.Primary, enabled = !amal.busy, loading = amal.busy)
        if (qarzXabar != null) QButton(t("Ro‘yxatga qaytish"), tayyor, kind = QButtonKind.Ghost)
    }
}

@Composable
private fun StolEkran(ctx: KbContext, tick: Int, tanla: (Long) -> Unit) {
    val t = ctx.t
    var filtr by remember { mutableStateOf("hammasi") }
    val scope = rememberCoroutineScope()
    val amal = remember { KbAmal() }
    var reloadKey by remember { mutableStateOf(0) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            STOL_FILTRLAR.take(3).forEach { (k, nom) -> QButton(t(nom), { filtr = k }, kind = if (filtr == k) QButtonKind.Primary else QButtonKind.Secondary) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            STOL_FILTRLAR.drop(3).forEach { (k, nom) -> QButton(t(nom), { filtr = k }, kind = if (filtr == k) QButtonKind.Primary else QButtonKind.Secondary) }
        }
        KbXabar(amal)
        KbYukla(ctx, Triple(filtr, tick, reloadKey), { ctx.api.stol(filtr) }) { d, _ ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QHint(STOL_FILTRLAR.joinToString(" · ") { (k, nom) -> t(nom) + ": " + (d.jami[k]?.toString() ?: "—") })
                if (d.qatorlar.isEmpty()) QHint(t("Bu filtr bo‘yicha qator yo‘q."))
                d.qatorlar.forEach { q ->
                    QPanel {
                        Text(q.sinovNom, style = Q.type.titleSmall, color = Q.colors.text)
                        QHint((q.obyektNom ?: "—") + (q.aosrRaqam?.let { " · АОСР № $it" } ?: "") + (q.protokolRaqam?.let { " · № $it" } ?: ""))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            QChip(natijaNomi(t, q.natija), tone = natijaTone(q.natija))
                            if (q.qayta) QChip(t("Qayta sinov"), tone = QTone.Warn)
                            q.taqdimHolat?.let { QChip(it) }
                        }
                        if (!q.qarorIzoh.isNullOrBlank()) QHint(t("Qaror izohi") + ": " + q.qarorIzoh)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            QButton(t("Ochish"), { tanla(q.id) }, kind = QButtonKind.Ghost)
                            if (q.taqdimHolat == "tuzatish") QButton(t("Qayta yuborish"), {
                                amal.bajar(scope, ctx, "Protokol qayta yuborildi", { ctx.api.protokolQayta(q.id) }) { reloadKey++ }
                            }, enabled = !amal.busy)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ProtokolYuklashForma(ctx: KbContext, tayyor: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KbAmal() }
    val opId = remember { ctx.api.yangiOp() }
    var obyekt by remember { mutableStateOf<KbLabObyekt?>(null) }
    var aosr by remember { mutableStateOf<KbLabAosr?>(null) }
    var tur by remember { mutableStateOf<KbSinovTuri?>(null) }
    var namuna by remember { mutableStateOf("") }
    var namunaSoni by remember { mutableStateOf("") }
    var natija by remember { mutableStateOf("") }
    var raqam by remember { mutableStateOf("") }
    var sana by remember { mutableStateOf(ctx.bugun()) }
    var xulosa by remember { mutableStateOf("") }
    var qiymat by remember { mutableStateOf(emptyMap<String, String>()) }
    var hujjatlar by remember { mutableStateOf(emptyList<Long>()) }
    var fotoBand by remember { mutableStateOf(false) }
    var xato by remember { mutableStateOf<String?>(null) }
    KbYukla(ctx, ctx.api.kompaniyaId, { kbBirga(ctx.api.labObyektlar(), ctx.api.turlar()) }) { (obyektlar, turlar), _ ->
        QPanel {
            Text(t("Protokol yuklash"), style = Q.type.titleSmall, color = Q.colors.text)
            QHint(t("Laboratoriya protokolni o‘zi yuklaydi va pudratchiga taqdim qiladi."))
            QSelect(obyekt, obyektlar, { it.obyektNom + " — " + it.pudratchiNom }, { obyekt = it; aosr = null }, title = t("Obyekt"), placeholder = t("Tanlang…"), fill = true)
            obyekt?.let { ob -> if (ob.aosrlar.isNotEmpty()) QSelect(aosr, ob.aosrlar, { "№ " + (it.raqam ?: it.id.toString()) + (it.ishNomi?.let { n -> " — $n" } ?: "") }, { aosr = it }, title = t("АОСР (ixtiyoriy)"), placeholder = "—", fill = true) }
            QSelect(tur, turlar, { it.nom }, { tur = it; qiymat = emptyMap() }, title = t("Sinov turi"), placeholder = t("Tanlang…"), fill = true)
            QInput(namuna, { namuna = it.take(300) }, Modifier.fillMaxWidth(), label = t("Namuna (belgisi)"))
            QInput(namunaSoni, { namunaSoni = it.filter { c -> c.isDigit() } }, Modifier.fillMaxWidth(), label = t("Namuna soni"))
            val tr = tur
            if (tr != null && natija != "nomalum") tr.maydonlar.forEach { m ->
                QInput(qiymat[m.kalit].orEmpty(), { v -> qiymat = qiymat + (m.kalit to v) }, Modifier.fillMaxWidth(), label = m.nom + (m.birlik?.let { " ($it)" } ?: "") + if (m.majburiy) " *" else "")
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("mos" to "Mos", "mos_emas" to "Mos emas", "nomalum" to "Noma‘lum").forEach { (k, nom) ->
                    QButton(t(nom), { natija = k }, kind = if (natija == k) QButtonKind.Primary else QButtonKind.Secondary)
                }
            }
            if (natija == "nomalum") QNote(t("Noma‘lum natija «mos» hisoblanmaydi: akt tasdiqlanmaydi, qayta sinov kerak bo‘ladi."), tone = QTone.Warn)
            QInput(raqam, { raqam = it }, Modifier.fillMaxWidth(), label = t("Protokol raqami") + " *")
            QDateField(sana, { sana = it }, Modifier.fillMaxWidth(), label = t("Protokol sanasi"))
            QInput(xulosa, { xulosa = it }, Modifier.fillMaxWidth(), label = t("Xulosa") + if (natija.isNotEmpty() && natija != "mos") " *" else "", singleLine = false, minLines = 2)
            val fayl = ctx.fayl
            val ob = obyekt
            if (fayl != null && ob != null) QButton(t("Protokol fayli (PDF / skan)") + " (${hujjatlar.size})", {
                if (fotoBand) return@QButton
                fotoBand = true; xato = null
                scope.launch {
                    val r = fayl.tanlaVaYukla(ob.obyektId, KbTuri.LAB_PROTOKOL, false)
                    fotoBand = false
                    when (r) { null -> Unit; is KOut.Ok -> hujjatlar = hujjatlar + r.v; is KOut.Fail -> xato = r.matn(t) }
                }
            }, loading = fotoBand)
            xato?.let { QNote(it, tone = QTone.Danger) }
            KbXabar(amal)
            QButton(t("Yuklash va taqdim qilish"), {
                val o = obyekt
                when {
                    o == null -> xato = t("Obyektni tanlang")
                    tur == null -> xato = t("Sinov turini tanlang")
                    natija.isEmpty() -> xato = t("Natijani tanlang")
                    raqam.isBlank() -> xato = t("Protokol raqamini kiriting")
                    hujjatlar.isEmpty() -> xato = t("Protokol faylini (PDF / skan) biriktiring")
                    natija != "nomalum" && kbMaydonXatosi(tur!!.maydonlar, qiymat) != null -> xato = kbMaydonXatosi(tur!!.maydonlar, qiymat)
                    natija != "mos" && xulosa.trim().length < 3 -> xato = t("«Mos emas» yoki «noma‘lum» uchun xulosa yozing")
                    else -> {
                        xato = null
                        val turlarMap = tur!!.maydonlar.associate { it.kalit to it.tur }
                        val p = KbProtokolYuklash(o.aloqaId, o.obyektId, tur!!.kalit, aosr?.id, namuna, natija, raqam, sana, xulosa, if (natija != "nomalum") qiymat else emptyMap(), turlarMap,
                            namunaSoni.toLongOrNull()?.toInt(), null, hujjatlar, null)
                        amal.bajar(scope, ctx, if (natija == "mos") "Protokol yuborildi — pudratchiga taqdim qilindi" else "Protokol yuborildi — pudratchiga predpisaniya ochildi, akt tasdiqlanmaydi", { ctx.api.protokolYukla(p, opId) }) { tayyor() }
                    }
                }
            }, kind = QButtonKind.Primary, enabled = !amal.busy, loading = amal.busy)
        }
    }
}
