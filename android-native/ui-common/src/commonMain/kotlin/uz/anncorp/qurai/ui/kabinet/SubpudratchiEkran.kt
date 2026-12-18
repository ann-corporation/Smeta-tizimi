package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.theme.Q

private enum class SubTab(val nom: String) { Bugun("Bugun"), Kun("Kunlik hisobot"), Aktlar("Aktlar"), Tolov("To‘lovlar") }

internal fun aktHolatNomi(h: String) = when (h) {
    "qoralama" -> "Qoralama"; "yuborilgan" -> "Yuborilgan"; "qabul" -> "Qabul qilindi"; "tuzatish" -> "Tuzatish kerak"; "bekor" -> "Bekor"; else -> h
}
internal fun aktHolatTone(h: String) = when (h) {
    "qabul" -> QTone.Ok; "tuzatish" -> QTone.Warn; "yuborilgan" -> QTone.Info; "bekor" -> QTone.Neutral; else -> QTone.Neutral
}

/** Maydon uchun xom son (5.0 -> "5"): serverdan kelgan qiymatni qayta kiritish uchun, hisob emas. */
internal fun xomSon(d: Double?): String = when {
    d == null -> ""
    d == d.toLong().toDouble() -> d.toLong().toString()
    else -> d.toString()
}

private fun ishNomi(i: SubIsh) = listOfNotNull(i.kod, i.nom).joinToString(" ").ifBlank { "#${i.id}" } + (i.birlik?.let { " ($it)" } ?: "")

/** «Subpudratchi: bugun» (saytdagi SubpudratchiBugun + SubKunKiritish): oylik akt yozish/yuborish/qaytarib olish, kunlik hisobot, to'lov holati. */
@Composable
fun SubpudratchiEkran(ctx: KabCtx) {
    val t = ctx.t
    var tab by remember { mutableStateOf(SubTab.Bugun) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        QTabs(SubTab.values().toList(), tab, { t(it.nom) }, { tab = it })
        if (tab == SubTab.Tolov) SubTolovTab(ctx)
        else KYukla(ctx, "ishlar", { zip(ctx.api.subIshlarim(), ctx.api.subAktlar("yuborilgan")) }) { (ishlar, aktlar), reload ->
            when (tab) {
                SubTab.Bugun -> SubBugunTab(ctx, ishlar, aktlar, reload)
                SubTab.Kun -> SubKunTab(ctx, ishlar, reload)
                else -> SubAktlarTab(ctx, aktlar, reload)
            }
        }
    }
}

@Composable
private fun SubBugunTab(ctx: KabCtx, ishlar: List<SubIsh>, aktlar: List<SubAkt>, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    val juftlar = remember(ishlar) { ishlar.map { it.aloqaId to it.obyektId }.distinct() }
    var sel by remember(juftlar) { mutableStateOf(juftlar.firstOrNull()) }
    var oy by remember { mutableStateOf(ctx.oy) }
    var izoh by remember { mutableStateOf("") }
    val oyYaroqli = Regex("^\\d{4}-(0[1-9]|1[0-2])$").matches(oy)
    val qatorlar = remember(ishlar, sel) { ishlar.filter { sel != null && it.aloqaId == sel!!.first && it.obyektId == sel!!.second } }
    val joriy = remember(aktlar, sel, oy) { aktlar.firstOrNull { sel != null && it.aloqaId == sel!!.first && it.obyektId == sel!!.second && it.oy.take(7) == oy && it.holat != "bekor" } }
    // Yangi akt native yoziladi. Mavjud qoralama/tuzatish aktining qatorlari qurilmaga ochilmagan (sub_akt yopiq): qatorlarni saytda tahrirlang, yuborish native.
    val yangi = joriy == null
    val mavjudTahrir = joriy != null && (joriy.holat == "qoralama" || joriy.holat == "tuzatish")
    val tahrir = yangi
    var kir by remember(sel, oy, joriy?.id) { mutableStateOf<Map<Long, String>>(emptyMap()) }
    val kiritilgan = qatorlar.mapNotNull { q -> sonOqi(kir[q.id].orEmpty())?.takeIf { it > 0 }?.let { q.id to it } }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            QChip(t("{n} ta pozitsiya").replace("{n}", ishlar.size.toString()))
            listOf("qoralama", "tuzatish", "yuborilgan", "qabul").forEach { h ->
                val n = aktlar.count { it.holat == h }
                if (n > 0) QChip(t(aktHolatNomi(h)) + ": " + n, tone = aktHolatTone(h))
            }
        }
        if (ishlar.isEmpty()) { QEmpty(t("Sizga hali ish topshirilmagan.")); return@Column }
        QSelect(sel, juftlar, { j -> ishlar.first { it.aloqaId == j.first && it.obyektId == j.second }.let { it.gcNom + " — " + it.obyektNom } }, { sel = it }, title = t("Shartnoma va obyekt"), fill = true)
        QInput(oy, { oy = it }, Modifier.fillMaxWidth(), label = t("Oy (YYYY-MM)"), isError = !oyYaroqli)
        if (joriy != null) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            QChip(t(aktHolatNomi(joriy.holat)), tone = aktHolatTone(joriy.holat))
            QKv(t("Jami (QQS siz)"), son(joriy.jamiQqsSiz))
        }
        if (joriy?.holat == "tuzatish" && !joriy.qarorIzoh.isNullOrBlank()) QNote(t("Bosh pudratchi izohi") + ": " + joriy.qarorIzoh, tone = QTone.Warn)
        if (joriy?.holat == "yuborilgan") QNote(t("Bu oy akti yuborilgan - o‘zgartirib bo‘lmaydi. Javobni kuting."))
        if (mavjudTahrir) QNote(t("Bu oy uchun akt qoralamasi bor. Qatorlarini saytda tahrirlang; yuborishni shu yerda bajarish mumkin."))
        qatorlar.forEach { q ->
            QPanel {
                Text(ishNomi(q), style = Q.type.bodyMedium, color = Q.colors.text)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    QKv(t("Shartnoma hajmi"), son(q.hajm)); QKv(t("Qabul qilingan"), son(q.qabulHajm)); QKv(t("Kutilayotgan"), son(q.kutilayotgan))
                    QKv(t("Narx (QQS siz)"), son(q.narx))
                }
                val v = kir[q.id].orEmpty()
                QInput(v, { x -> kir = kir + (q.id to x) }, Modifier.fillMaxWidth(), label = t("Shu oy hajmi"), enabled = tahrir, isError = v.isNotBlank() && sonOqi(v) == null)
            }
        }
        if (tahrir) {
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val s = sel
                val yoz: suspend () -> KOut<YozNatija> = { ctx.api.subAktYoz(s!!.first, s.second, "$oy-01", joriy?.id, izoh, kiritilgan) }
                QButton(t("Qoralamani saqlash"), { amal.bajar(scope, ctx, "Qoralama saqlandi.", yoz, { reload() }) }, enabled = s != null && oyYaroqli && kiritilgan.isNotEmpty(), loading = amal.busy)
                QButton(t("Saqlash va yuborish"), {
                    amal.bajar(scope, ctx, "Akt bosh pudratchiga yuborildi.", {
                        when (val r = yoz()) {
                            is KOut.Ok -> {
                                val id = r.v.id
                                if (id == null) KOut.Fail(KFail.OTHER, "BAD_ANSWER") else ctx.api.subAktYubor(id, izoh).also { if (it is KOut.Fail) reload() }
                            }
                            is KOut.Fail -> r
                        }
                    }, { reload() })
                }, kind = QButtonKind.Primary, enabled = s != null && oyYaroqli && kiritilgan.isNotEmpty(), loading = amal.busy)
            }
        } else if (mavjudTahrir) {
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ctx.openWeb?.let { och -> QButton(t("Saytda tahrirlash"), { och("subpudratchi") }, kind = QButtonKind.Ghost) }
                QButton(t("Yuborish"), { amal.bajar(scope, ctx, "Akt bosh pudratchiga yuborildi.", { ctx.api.subAktYubor(joriy!!.id, izoh) }, { reload() }) }, kind = QButtonKind.Primary, loading = amal.busy)
            }
        } else if (joriy?.holat == "yuborilgan") {
            QButton(t("Qaytarib olish"), { amal.bajar(scope, ctx, "Akt qaytarib olindi.", { ctx.api.subAktQaytar(joriy.id) }, { reload() }) }, loading = amal.busy)
        }
        KAmalXabar(amal)
    }
}

@Composable
private fun SubKunTab(ctx: KabCtx, ishlar: List<SubIsh>, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var ish by remember(ishlar) { mutableStateOf(ishlar.firstOrNull()) }
    var sana by remember { mutableStateOf(ctx.bugun) }
    var hajm by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    var op by remember { mutableStateOf(ctx.newOp()) }
    val h = sonOqi(hajm)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        QHint(t("Har kuni bajarilgan hajmni yozing. Bosh pudratchi har bir yozuvni qabul qiladi yoki rad etadi."))
        if (ishlar.isEmpty()) { QEmpty(t("Sizga hali ish topshirilmagan.")); return@Column }
        QSelect(ish, ishlar, { ishNomi(it) + " · " + it.obyektNom }, { ish = it }, title = t("Pozitsiya"), fill = true)
        QDateField(sana, { sana = it }, label = t("Sana"))
        QInput(hajm, { hajm = it }, Modifier.fillMaxWidth(), label = t("Hajm"), isError = hajm.isNotBlank() && h == null)
        QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
        QButton(t("Yozish"), {
            amal.bajar(scope, ctx, "Kunlik hisobot yozildi.", { ctx.api.subKunHisobot(ish!!.id, sana, h!!, izoh, op) }, { op = ctx.newOp(); hajm = ""; izoh = ""; reload() })
        }, kind = QButtonKind.Primary, enabled = ish != null && h != null && h > 0 && sana.isNotBlank(), loading = amal.busy)
        KAmalXabar(amal)
    }
}

@Composable
private fun SubAktlarTab(ctx: KabCtx, aktlar: List<SubAkt>, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (aktlar.isEmpty()) QEmpty(t("Hali akt yo‘q."))
        aktlar.forEach { a ->
            QPanel {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(a.oy.take(7) + " · " + a.gcNom + " — " + a.obyektNom, Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                    QChip(t(aktHolatNomi(a.holat)), tone = aktHolatTone(a.holat))
                }
                QKv(t("Jami (QQS siz)"), son(a.jamiQqsSiz))
                if (a.holat == "tuzatish" && !a.qarorIzoh.isNullOrBlank()) QNote(a.qarorIzoh, tone = QTone.Warn)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (a.holat == "yuborilgan") QButton(t("Qaytarib olish"), { amal.bajar(scope, ctx, "Akt qaytarib olindi.", { ctx.api.subAktQaytar(a.id) }, { reload() }) }, loading = amal.busy)
                    if (a.holat == "qoralama" || a.holat == "tuzatish") QButton(t("Qabul qilingan kunlardan to‘ldirish"), { amal.bajar(scope, ctx, "Akt kunlik yozuvlardan to‘ldirildi.", { ctx.api.subAktQabulli(a.id) }, { reload() }) }, loading = amal.busy)
                }
            }
        }
        KAmalXabar(amal)
    }
}

@Composable
private fun SubTolovTab(ctx: KabCtx) {
    val t = ctx.t
    KYukla(ctx, "tolov", { ctx.api.subTolov() }) { royxat, _ ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QHint(t("Summalar QQS siz, server hisoblagan qiymat."))
            if (royxat.isEmpty()) QEmpty(t("To‘lov ma’lumoti yo‘q."))
            royxat.forEach { r ->
                QPanel {
                    Text(r.oy.take(7) + " · " + r.gcNom + " — " + r.obyektNom, style = Q.type.bodyMedium, color = Q.colors.text)
                    if (!r.ruxsat) QHint(t("Bosh pudratchi to‘lov ma’lumotini ko‘rsatmagan."))
                    else Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        QKv(t("Akt jami"), son(r.jamiQqsSiz)); QKv(t("Qabul qilingan"), son(r.shartnomaQabulQqsSiz)); QKv(t("To‘langan"), son(r.tolangan))
                    }
                }
            }
        }
    }
}
