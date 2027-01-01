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
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.theme.Q

private enum class GcTab(val nom: String) { Topshiriq("Topshiriqlar"), Aktlar("Kelgan aktlar"), Kun("Kunlik qabul"), Oy("Oy xulosasi") }

/**
 * «Subpudrat boshqaruvi» (saytdagi SubpudratBoshqaruv + SubKunQabul): topshiriqlar, kelgan aktlarga qaror, kunlik yozuvlarni qabul/rad, oy xulosasi.
 * [ajratish] — «Ishlarni ajratish» ekrani shu joyda (kompaniya obyektlari va tanlangan obyekt beriladi); null = o'rniga «saytda» tugmasi.
 */
@Composable
fun SubpudratEkran(ctx: KabCtx, ajratish: (@Composable (obyektlar: List<Obyekt>, obyektId: Long?) -> Unit)? = null) {
    val t = ctx.t
    var tab by remember { mutableStateOf(GcTab.Topshiriq) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        QTabs(GcTab.values().toList(), tab, { t(it.nom) }, { tab = it })
        when (tab) {
            GcTab.Topshiriq -> GcTopshiriqTab(ctx, ajratish)
            GcTab.Aktlar -> GcAktlarTab(ctx)
            GcTab.Kun -> GcKunTab(ctx)
            GcTab.Oy -> GcOyTab(ctx)
        }
    }
}

@Composable
private fun GcTopshiriqTab(ctx: KabCtx, ajratish: (@Composable (List<Obyekt>, Long?) -> Unit)?) {
    val t = ctx.t
    KYukla(ctx, "gc-obyekt", { zip(ctx.api.aloqalarSavdo(), ctx.api.obyektlarSavdo()) }) { (aloqalar, obyektlar), _ ->
        val subs = aloqalar.filter { it.qarshiRol.lowercase() == "subpudratchi" && it.holat == "faol" }
        var obyekt by remember(obyektlar) { mutableStateOf(obyektlar.firstOrNull()) }
        var yangi by remember { mutableStateOf(false) }
        // Ajratish ochiq paytda ro'yxat chizilmaydi: «Orqaga» bosilganda u serverdan qayta o'qiladi va yangi topshiriqlar ko'rinadi.
        if (yangi && ajratish != null) Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            QButton(t("Orqaga"), { yangi = false }, kind = QButtonKind.Ghost)
            ajratish(obyektlar, obyekt?.id)
        } else Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (subs.isEmpty()) QNote(t("Faol subpudratchi aloqasi yo‘q. Avval «Tomonlar» bo‘limida subpudratchini taklif qiling."))
            QSelect(obyekt, obyektlar, { it.nom }, { obyekt = it }, title = t("Obyekt"), fill = true)
            if (ajratish != null) QButton(t("Yangi topshiriq (smeta daraxtidan)"), { yangi = true }, kind = QButtonKind.Primary)
            else ctx.openWeb?.let { web -> QButton(t("Yangi topshiriq (smeta daraxtidan) — saytda"), { web("subpudrat") }, kind = QButtonKind.Ghost) }
            val o = obyekt
            if (o != null) GcTopshiriqlar(ctx, o)
        }
    }
}

@Composable
private fun GcTopshiriqlar(ctx: KabCtx, o: Obyekt) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var bekor by remember { mutableStateOf<SubTopshiriq?>(null) }
    KYukla(ctx, o.id, { ctx.api.subBoshqaruv(o.id) }) { royxat, reload ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (royxat.isEmpty()) QEmpty(t("Bu obyektda subpudratchiga topshirilgan ish yo‘q."))
            royxat.groupBy { it.subNom }.forEach { (nom, qatorlar) ->
                Text(nom, style = Q.type.titleSmall, color = Q.colors.text)
                qatorlar.forEach { q ->
                    QPanel {
                        Text(listOfNotNull(q.kod, q.nom).joinToString(" ") + (q.birlik?.let { " ($it)" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text)
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            QKv(t("Hajm"), son(q.hajm)); QKv(t("Kelishilgan narx (QQS siz)"), son(q.narx)); QKv(t("Qabul qilingan"), son(q.qabulHajm)); QKv(t("Kutilayotgan"), son(q.kutilayotgan))
                        }
                        QButton(t("Topshiriqni bekor qilish"), { bekor = q }, kind = QButtonKind.Danger)
                    }
                }
            }
            KAmalXabar(amal)
        }
        bekor?.let { q ->
            QDialog(t("Topshiriqni bekor qilasizmi?"), { bekor = null }, confirm = t("Bekor qilish"), dismissText = t("Yopish"), danger = true,
                onConfirm = { bekor = null; amal.bajar(scope, ctx, "Topshiriq bekor qilindi.", { ctx.api.subTopshiriqBekor(q.id) }, { reload() }) }) {
                Text(listOfNotNull(q.kod, q.nom).joinToString(" "), style = Q.type.bodyMedium, color = Q.colors.text)
            }
        }
    }
}

@Composable
private fun GcAktlarTab(ctx: KabCtx) {
    val t = ctx.t
    var ochiq by remember { mutableStateOf<SubAkt?>(null) }
    KYukla(ctx, "gc-aktlar", { ctx.api.subAktlar("kelgan") }) { aktlar, reload ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (aktlar.isEmpty()) QEmpty(t("Kelgan akt yo‘q."))
            aktlar.forEach { a ->
                QPanel {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(a.oy.take(7) + " · " + a.subNom + " — " + a.obyektNom, Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                        QChip(t(aktHolatNomi(a.holat)), tone = aktHolatTone(a.holat))
                    }
                    QKv(t("Jami (QQS siz)"), son(a.jamiQqsSiz))
                    QButton(if (ochiq?.id == a.id) t("Yopish") else t("Ko‘rish va qaror"), { ochiq = if (ochiq?.id == a.id) null else a }, kind = QButtonKind.Ghost)
                    if (ochiq?.id == a.id) GcAktQaror(ctx, a) { ochiq = null; reload() }
                }
            }
        }
    }
}

@Composable
private fun GcAktQaror(ctx: KabCtx, a: SubAkt, tugadi: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var izoh by remember(a.id) { mutableStateOf("") }
    run {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            // Qatorlar tafsiloti (sub_akt) qurilmaga ochilmagan: ro'yxatdagi ma'lumot + «saytda ochish».
            a.qatorSoni?.let { QKv(t("Qatorlar soni"), it.toString()) }
            ctx.openWeb?.let { och -> QButton(t("Qatorlarni saytda ochish"), { och("subpudrat") }, kind = QButtonKind.Ghost) }
            val tid = a.taqdimId
            if (tid != null && a.holat == "yuborilgan") {
                QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh (tuzatish va rad uchun majburiy)"), singleLine = false, minLines = 2)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(t("Qabul"), { amal.bajar(scope, ctx, "Qaror yozildi.", { ctx.api.subQaror(tid, "qabul", izoh) }, { tugadi() }) }, kind = QButtonKind.Primary, loading = amal.busy)
                    QButton(t("Tuzatishga"), { amal.bajar(scope, ctx, "Qaror yozildi.", { ctx.api.subQaror(tid, "tuzatish", izoh) }, { tugadi() }) }, enabled = izoh.isNotBlank(), loading = amal.busy)
                    QButton(t("Rad"), { amal.bajar(scope, ctx, "Qaror yozildi.", { ctx.api.subQaror(tid, "rad", izoh) }, { tugadi() }) }, kind = QButtonKind.Danger, enabled = izoh.isNotBlank(), loading = amal.busy)
                }
            }
            KAmalXabar(amal)
        }
    }
}

@Composable
private fun GcKunTab(ctx: KabCtx) {
    val t = ctx.t
    var ochiq by remember { mutableStateOf<SubKunAkt?>(null) }
    KYukla(ctx, "gc-kun", { ctx.api.subKunNavbat() }) { aktlar, _ ->
        val royxat = aktlar.filter { it.tomon == "bosh_pudratchi" }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QHint(t("Subpudratchi kunlik yozuvlari: har birini qabul qiling yoki sababi bilan rad eting."))
            if (royxat.isEmpty()) QEmpty(t("Ko‘rib chiqiladigan kunlik yozuv yo‘q."))
            royxat.forEach { a ->
                QPanel {
                    Text(a.oy.take(7) + " · " + a.subNom + " — " + a.obyektNom, style = Q.type.bodyMedium, color = Q.colors.text)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        QChip(t("Kutilmoqda") + ": " + a.kutilmoqda, tone = if (a.kutilmoqda > 0) QTone.Warn else QTone.Neutral)
                        QChip(t("Qabul") + ": " + a.qabul, tone = QTone.Ok); QChip(t("Rad") + ": " + a.rad, tone = QTone.Danger)
                    }
                    QButton(if (ochiq?.aktId == a.aktId) t("Yopish") else t("Yozuvlarni ochish"), { ochiq = if (ochiq?.aktId == a.aktId) null else a }, kind = QButtonKind.Ghost)
                    if (ochiq?.aktId == a.aktId) GcKunYozuvlar(ctx, a.aktId)
                }
            }
        }
    }
}

@Composable
private fun GcKunYozuvlar(ctx: KabCtx, aktId: Long) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var rad by remember { mutableStateOf<Pair<SubKunQator, SubKunYozuv>?>(null) }
    var sabab by remember { mutableStateOf("") }
    KYukla(ctx, aktId, { ctx.api.subKunAkt(aktId) }) { qatorlar, reload ->
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            qatorlar.forEach { q ->
                Text(listOfNotNull(q.kod, q.nom).joinToString(" ") + (q.birlik?.let { " ($it)" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text)
                q.kunlar.forEach { k ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(k.sana + " · " + son(k.hajm) + (k.izoh?.let { " · $it" } ?: ""), Modifier.weight(1f), style = Q.type.bodySmall, color = Q.colors.textDim)
                        when (k.qaror) {
                            "kutilmoqda" -> {
                                QButton(t("Qabul"), { amal.bajar(scope, ctx, "Qaror yozildi.", { ctx.api.subKunQaror(q.id, k.operationId, "qabul", null) }, { reload() }) }, kind = QButtonKind.Primary, loading = amal.busy)
                                QButton(t("Rad"), { sabab = ""; rad = q to k }, kind = QButtonKind.Danger)
                            }
                            "qabul" -> QChip(t("Qabul"), tone = QTone.Ok)
                            "rad" -> QChip(t("Rad") + (k.sabab?.let { ": $it" } ?: ""), tone = QTone.Danger)
                            else -> QChip(k.qaror)
                        }
                    }
                }
            }
            KAmalXabar(amal)
        }
        rad?.let { (q, k) ->
            QDialog(t("Yozuvni rad etish"), { rad = null }, confirm = t("Rad etish"), dismissText = t("Yopish"), danger = true, confirmEnabled = sabab.trim().length >= 3,
                onConfirm = { rad = null; amal.bajar(scope, ctx, "Qaror yozildi.", { ctx.api.subKunQaror(q.id, k.operationId, "rad", sabab.trim()) }, { reload() }) }) {
                QInput(sabab, { sabab = it }, Modifier.fillMaxWidth(), label = t("Sabab (kamida 3 belgi)"), singleLine = false, minLines = 2)
            }
        }
    }
}

@Composable
private fun GcOyTab(ctx: KabCtx) {
    val t = ctx.t
    var oy by remember { mutableStateOf(ctx.oy) }
    val yaroqli = Regex("^\\d{4}-(0[1-9]|1[0-2])$").matches(oy)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QInput(oy, { oy = it }, Modifier.fillMaxWidth(), label = t("Oy (YYYY-MM)"), isError = !yaroqli)
        if (yaroqli) KYukla(ctx, oy, { ctx.api.subOyXulosa("$oy-01") }) { x, _ ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QHint(t("Summalar QQS siz, server hisoblagan qiymat."))
                if (x.pudratchilar.isEmpty() && x.aktlar.isEmpty()) QEmpty(t("Bu oy uchun ma’lumot yo‘q."))
                x.pudratchilar.forEach { (nom, soni, summa) ->
                    QPanel { Text(nom, style = Q.type.bodyMedium, color = Q.colors.text); Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { QKv(t("Aktlar"), soni.toString()); QKv(t("Jami (QQS siz)"), son(summa)) } }
                }
                x.aktlar.forEach { a ->
                    QPanel {
                        Text(a.subNom + " — " + a.obyektNom, style = Q.type.bodyMedium, color = Q.colors.text)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            QChip(t(aktHolatNomi(a.holat)), tone = aktHolatTone(a.holat)); QChip(t("Kutilmoqda") + ": " + a.kutilmoqda); QChip(t("Qabul") + ": " + a.qabul, tone = QTone.Ok); QChip(t("Rad") + ": " + a.rad, tone = QTone.Danger)
                        }
                    }
                }
            }
        }
    }
}
