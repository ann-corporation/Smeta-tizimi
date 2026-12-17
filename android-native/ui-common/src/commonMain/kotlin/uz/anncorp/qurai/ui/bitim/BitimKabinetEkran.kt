package uz.anncorp.qurai.ui.bitim

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
import uz.anncorp.qurai.ui.kompaniya.Amal
import uz.anncorp.qurai.ui.kompaniya.AmalXabar
import uz.anncorp.qurai.ui.kompaniya.KContext
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.Yukla
import uz.anncorp.qurai.ui.theme.Q

/** The bitim cabinets that have a native screen here (key = `QobiqBitimKabinet.sahifa`). */
val BITIM_KABINET_NATIV = setOf("taqdimlar", "murojaatlar", "loyihachi")

/** [api] = the cabinet API; [t] = the app translator (the key is the Uzbek text). The KContext of Kompaniya is reused only for its Yukla/Amal helpers. */
class BContext(tr: uz.anncorp.qurai.ui.kompaniya.KTransport, kompaniyaId: Long, newOp: () -> String, val t: (String) -> String) {
    val api = BitimKabinetApi(tr, kompaniyaId, newOp)
    internal val kctx = KContext(uz.anncorp.qurai.ui.kompaniya.KompaniyaApi(tr, kompaniyaId, newOp), "", false, false, t, { 0L })
}

@Composable
fun BitimKabinetEkran(sahifa: String, ctx: BContext) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        when (sahifa) {
            "taqdimlar" -> TaqdimlarEkran(ctx)
            "murojaatlar" -> MurojaatlarEkran(ctx)
            "loyihachi" -> LoyihachiEkran(ctx)
            else -> QHint(ctx.t("Bu bo‘lim hozircha ilovada yo‘q."))
        }
    }
}

private fun holatNomi(t: (String) -> String, h: String) = when (h) {
    "yuborilgan" -> t("Yuborilgan"); "ko_rilmoqda" -> t("Ko‘rilmoqda"); "qabul" -> t("Qabul qilingan"); "rad" -> t("Rad etilgan"); "tuzatish" -> t("Tuzatish kerak")
    "qaytarilgan" -> t("Qaytarib olingan"); "ochiq" -> t("Ochiq"); "yopilgan" -> t("Yopilgan"); "bajarildi" -> t("Bajarildi"); "bekor" -> t("Bekor"); "" -> "—"; else -> h
}
private fun tone(h: String) = when (h) { "qabul", "yopilgan", "bajarildi" -> QTone.Ok; "rad", "bekor" -> QTone.Danger; "tuzatish", "kritik" -> QTone.Warn; else -> QTone.Neutral }
private fun qarorNomi(t: (String) -> String, q: String) = when (q) { "korilmoqda" -> t("Ko‘rilmoqda"); "qabul" -> t("Qabul qilish"); "tuzatish" -> t("Tuzatishga qaytarish"); "rad" -> t("Rad etish"); else -> q }
private fun muhimNomi(t: (String) -> String, m: String) = when (m) { "past" -> t("Past"); "oddiy" -> t("Oddiy"); "yuqori" -> t("Yuqori"); "kritik" -> t("Kritik"); else -> m }
private fun taklifNomi(t: (String) -> String, m: String) = when (m) { "qoshimcha" -> t("Qo‘shimcha ish"); "zamena" -> t("Almashtirish"); "olib_tashlash" -> t("Olib tashlash"); "hajm" -> t("Hajm o‘zgarishi"); else -> m }

// ------------------------------------------------------------------ taqdimlar

@Composable
private fun TaqdimlarEkran(ctx: BContext) {
    val t = ctx.t
    var kelgan by remember { mutableStateOf(true) }
    var tanlangan by remember { mutableStateOf<Long?>(null) }
    var yangi by remember { mutableStateOf(false) }
    var nonce by remember { mutableStateOf(0) }
    Text(t("Taqdimlar"), style = Q.type.titleMedium, color = Q.colors.text)
    QTabs(listOf(true, false), kelgan, { if (it) t("Kelgan") else t("Yuborilgan") }, { kelgan = it; tanlangan = null; yangi = false })
    if (!kelgan) QButton(if (yangi) t("Yopish") else t("Hujjat yuborish"), { yangi = !yangi }, kind = QButtonKind.Secondary)
    if (yangi && !kelgan) TaqdimYuborForma(ctx) { yangi = false; nonce++ }
    val id = tanlangan
    if (id != null) {
        QButton(t("Orqaga"), { tanlangan = null }, kind = QButtonKind.Ghost)
        Yukla(ctx.kctx, listOf(id, nonce), { ctx.api.taqdim(id, kelgan) }) { d, reload -> TaqdimTafsilotKo(ctx, d) { reload(); nonce++ } }
    } else {
        Yukla(ctx.kctx, listOf(kelgan, nonce), { ctx.api.taqdimlar(kelgan) }) { list, _ ->
            if (list.isEmpty()) QEmpty(t("Taqdimlar yo‘q"))
            list.forEach { x ->
                QPanel(Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("${x.resurs.uppercase()} #${x.manbaId ?: x.id}", style = Q.type.titleSmall, color = Q.colors.text)
                            QChip(holatNomi(t, x.holat), tone = tone(x.holat))
                        }
                        if (x.tomon.isNotBlank()) QHint(x.tomon)
                        if (x.izoh.isNotBlank()) Text(x.izoh, style = Q.type.bodySmall, color = Q.colors.textDim)
                        QButton(t("Ochish"), { tanlangan = x.id }, kind = QButtonKind.Ghost)
                    }
                }
            }
        }
    }
}

@Composable
private fun TaqdimTafsilotKo(ctx: BContext, d: BTaqdimTafsilot, onChanged: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var izoh by remember { mutableStateOf("") }
    var xabar by remember { mutableStateOf("") }
    val x = d.taqdim
    QKv(t("Hujjat"), "${x.resurs.uppercase()} #${x.manbaId ?: x.id}")
    QKv(t("Holat"), holatNomi(t, x.holat))
    if (x.tomon.isNotBlank()) QKv(t("Tomon"), x.tomon)
    if (x.izoh.isNotBlank()) QKv(t("Izoh"), x.izoh)
    if (x.butunlikOk == false) QNote(t("Hujjat yaxlitligi tekshiruvidan o‘tmagan: qabul qilib bo‘lmaydi."), tone = QTone.Warn)
    d.izohlar.forEach { QHint("${it.kim}: ${it.matn}") }
    AmalXabar(amal)
    val qarorlar = taqdimQarorlari(x)
    if (qarorlar.isNotEmpty()) {
        QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh (rad / tuzatish uchun majburiy)"), singleLine = false, minLines = 2)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            qarorlar.forEach { q ->
                val kerak = qarorIzohKerak(q) && izoh.trim().length < 3
                QButton(qarorNomi(t, q), { amal.bajar(scope, ctx.kctx, "Qaror yuborildi.", { ctx.api.taqdimQaror(x.id, q, izoh) }, { onChanged() }) },
                    kind = if (q == "qabul") QButtonKind.Primary else QButtonKind.Secondary, enabled = !amal.busy && !kerak, loading = amal.busy)
            }
        }
    }
    if (taqdimQaytarishMumkin(x)) QButton(t("Qaytarib olish"), { amal.bajar(scope, ctx.kctx, "Taqdim qaytarib olindi.", { ctx.api.taqdimQaytar(x.id, izoh.ifBlank { null }) }, { onChanged() }) }, enabled = !amal.busy)
    QInput(xabar, { xabar = it }, Modifier.fillMaxWidth(), label = t("Izoh qo‘shish"), singleLine = false, minLines = 2)
    QButton(t("Izoh yuborish"), { amal.bajar(scope, ctx.kctx, "Izoh yuborildi.", { ctx.api.taqdimIzoh(x.id, xabar) }, { xabar = ""; onChanged() }) }, enabled = !amal.busy && xabar.isNotBlank())
}

@Composable
private fun TaqdimYuborForma(ctx: BContext, onDone: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var aloqa by remember { mutableStateOf<BAloqa?>(null) }
    var resurs by remember { mutableStateOf(TAQDIM_RESURS.first()) }
    var manba by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    QPanel(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Yukla(ctx.kctx, "aloqalar", { ctx.api.aloqalar() }) { list, _ ->
                QSelect(aloqa, list.filter { it.holat.isEmpty() || it.holat == "faol" }, { it.nom }, { aloqa = it }, title = t("Tomon"), fill = true)
            }
            QSelect(resurs, TAQDIM_RESURS, { it.uppercase() }, { resurs = it }, title = t("Hujjat turi"), fill = true)
            QInput(manba, { manba = it.filter(Char::isDigit) }, Modifier.fillMaxWidth(), label = t("Hujjat raqami (ID)"))
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh"), singleLine = false, minLines = 2)
            AmalXabar(amal)
            val a = aloqa; val m = manba.toLongOrNull()
            QButton(t("Yuborish"), { if (a != null && m != null) amal.bajar(scope, ctx.kctx, "Hujjat tomonga yuborildi.", { ctx.api.taqdimYubor(a.id, resurs, m, izoh) }, { onDone() }) },
                kind = QButtonKind.Primary, enabled = !amal.busy && a != null && m != null && m > 0, loading = amal.busy)
        }
    }
}

// ------------------------------------------------------------------ murojaatlar

@Composable
private fun MurojaatlarEkran(ctx: BContext) {
    val t = ctx.t
    var menga by remember { mutableStateOf(true) }
    var tanlangan by remember { mutableStateOf<Long?>(null) }
    var yangi by remember { mutableStateOf(false) }
    var nonce by remember { mutableStateOf(0) }
    Text(t("Murojaatlar"), style = Q.type.titleMedium, color = Q.colors.text)
    QTabs(listOf(true, false), menga, { if (it) t("Menga") else t("Mendan") }, { menga = it; tanlangan = null })
    QButton(if (yangi) t("Yopish") else t("Yangi murojaat"), { yangi = !yangi })
    if (yangi) MurojaatYaratForma(ctx) { yangi = false; nonce++ }
    val id = tanlangan
    if (id != null) {
        QButton(t("Orqaga"), { tanlangan = null }, kind = QButtonKind.Ghost)
        Yukla(ctx.kctx, listOf(id, nonce), { ctx.api.murojaat(id) }) { d, reload -> MurojaatTafsilotKo(ctx, d) { reload(); nonce++ } }
    } else {
        Yukla(ctx.kctx, listOf(menga, nonce), { ctx.api.murojaatlar(menga) }) { list, _ ->
            if (list.isEmpty()) QEmpty(t("Murojaatlar yo‘q"))
            list.forEach { x ->
                QPanel(Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(x.sarlavha, style = Q.type.titleSmall, color = Q.colors.text)
                            QChip(holatNomi(t, x.holat), tone = tone(x.holat))
                            QChip(muhimNomi(t, x.muhimlik), tone = tone(x.muhimlik))
                        }
                        if (x.tomon.isNotBlank()) QHint(x.tomon)
                        x.muddat?.let { QHint(t("Muddat") + ": " + it) }
                        QButton(t("Ochish"), { tanlangan = x.id }, kind = QButtonKind.Ghost)
                    }
                }
            }
        }
    }
}

@Composable
private fun MurojaatTafsilotKo(ctx: BContext, d: BMurojaatTafsilot, onChanged: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var javob by remember { mutableStateOf("") }
    var sabab by remember { mutableStateOf("") }
    val m = d.m
    Text(m.sarlavha, style = Q.type.titleSmall, color = Q.colors.text)
    QKv(t("Holat"), holatNomi(t, m.holat)); QKv(t("Muhimlik"), muhimNomi(t, m.muhimlik))
    if (m.tomon.isNotBlank()) QKv(t("Tomon"), m.tomon)
    m.muddat?.let { QKv(t("Muddat"), it) }
    if (m.joy.isNotBlank()) QKv(t("Joy"), m.joy)
    if (m.matn.isNotBlank()) Text(m.matn, style = Q.type.bodyMedium, color = Q.colors.text)
    d.javoblar.forEach { QHint("${it.kim}: ${it.matn}") }
    AmalXabar(amal)
    val ochiq = m.holat != "yopilgan" && m.holat != "bekor"
    if (ochiq && m.menga != false) {
        QInput(javob, { javob = it }, Modifier.fillMaxWidth(), label = t("Javob"), singleLine = false, minLines = 2)
        QButton(t("Bajarildi"), { amal.bajar(scope, ctx.kctx, "Javob yuborildi.", { ctx.api.murojaatJavob(m.id, javob) }, { javob = ""; onChanged() }) },
            kind = QButtonKind.Primary, enabled = !amal.busy && BTekshir.javob(javob) == null, loading = amal.busy)
    }
    if (ochiq && m.beruvchi == true) {
        QButton(t("Yopish"), { amal.bajar(scope, ctx.kctx, "Murojaat yopildi.", { ctx.api.murojaatQaror(m.id, "yopish", null) }, { onChanged() }) }, enabled = !amal.busy)
    }
    if (m.holat == "yopilgan" && m.beruvchi == true || m.holat == "bajarildi" && m.beruvchi == true) {
        QInput(sabab, { sabab = it }, Modifier.fillMaxWidth(), label = t("Qayta ochish sababi"))
        QButton(t("Qayta ochish"), { amal.bajar(scope, ctx.kctx, "Murojaat qayta ochildi.", { ctx.api.murojaatQaror(m.id, "qayta_ochish", sabab) }, { onChanged() }) }, enabled = !amal.busy && BTekshir.sabab(sabab) == null)
    }
    if (ochiq && m.beruvchi == true) {
        QInput(sabab, { sabab = it }, Modifier.fillMaxWidth(), label = t("Bekor qilish sababi"))
        QButton(t("Bekor qilish"), { amal.bajar(scope, ctx.kctx, "Murojaat bekor qilindi.", { ctx.api.murojaatBekor(m.id, sabab) }, { onChanged() }) }, kind = QButtonKind.Danger, enabled = !amal.busy && BTekshir.sabab(sabab) == null)
    }
}

@Composable
private fun MurojaatYaratForma(ctx: BContext, onDone: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var aloqa by remember { mutableStateOf<BAloqa?>(null) }
    var tur by remember { mutableStateOf<BTur?>(null) }
    var obyekt by remember { mutableStateOf<BObyekt?>(null) }
    var muhim by remember { mutableStateOf("oddiy") }
    var muddat by remember { mutableStateOf<String?>(null) }
    var sarlavha by remember { mutableStateOf("") }
    var matn by remember { mutableStateOf("") }
    var joy by remember { mutableStateOf("") }
    QPanel(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Yukla(ctx.kctx, "aloqalar", { ctx.api.aloqalar() }) { list, _ -> QSelect(aloqa, list.filter { it.holat.isEmpty() || it.holat == "faol" }, { it.nom }, { aloqa = it }, title = t("Tomon"), fill = true) }
            Yukla(ctx.kctx, "turlar", { ctx.api.turlar() }) { list, _ -> QSelect(tur, list, { it.nom }, { tur = it }, title = t("Turi"), fill = true) }
            QSelect(muhim, MUHIMLIK, { muhimNomi(t, it) }, { muhim = it }, title = t("Muhimlik"), fill = true)
            QDateField(muddat, { muddat = it }, label = t("Muddat"))
            Yukla(ctx.kctx, "obyektlar", { ctx.api.obyektlar() }) { list, _ -> QSelect(obyekt, list, { it.nom }, { obyekt = it }, title = t("Obyekt"), placeholder = "—", fill = true) }
            QInput(sarlavha, { sarlavha = it }, Modifier.fillMaxWidth(), label = t("Sarlavha"), error = if (sarlavha.isNotEmpty()) BTekshir.sarlavha(sarlavha)?.let(t) else null)
            QInput(joy, { joy = it }, Modifier.fillMaxWidth(), label = t("Joy"))
            QInput(matn, { matn = it }, Modifier.fillMaxWidth(), label = t("Matn"), singleLine = false, minLines = 3)
            AmalXabar(amal)
            val a = aloqa; val tu = tur
            QButton(t("Yuborish"), { if (a != null && tu != null) amal.bajar(scope, ctx.kctx, "Murojaat yuborildi.", { ctx.api.murojaatYarat(a.id, tu.kod, sarlavha, matn, muhim, muddat, obyekt?.id, joy) }, { onDone() }) },
                kind = QButtonKind.Primary, enabled = !amal.busy && a != null && tu != null && BTekshir.sarlavha(sarlavha) == null, loading = amal.busy)
        }
    }
}

// ------------------------------------------------------------------ loyihachi

@Composable
private fun LoyihachiEkran(ctx: BContext) {
    val t = ctx.t
    var nonce by remember { mutableStateOf(0) }
    var yangi by remember { mutableStateOf(false) }
    Text(t("Loyihachi"), style = Q.type.titleMedium, color = Q.colors.text)
    Yukla(ctx.kctx, listOf("bugun", nonce), { ctx.api.bugun() }) { b, _ ->
        if (b.sanoq.isNotEmpty()) QPanel(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) { b.sanoq.forEach { QKv(it.kalit.replace('_', ' '), it.son?.toString() ?: "—") } }
        }
    }
    QButton(if (yangi) t("Yopish") else t("Yangi chizma varag‘i"), { yangi = !yangi })
    if (yangi) ToplamForma(ctx) { yangi = false; nonce++ }
    Yukla(ctx.kctx, listOf("royxat", nonce), { ctx.api.toplamlar() }) { list, _ ->
        if (list.isEmpty()) QEmpty(t("Chizmalar yo‘q"))
        list.forEach { x -> ToplamKarta(ctx, x) { nonce++ } }
    }
}

@Composable
private fun ToplamKarta(ctx: BContext, x: BToplam, onChanged: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var izoh by remember { mutableStateOf("") }
    var taklifNom by remember { mutableStateOf("") }
    var taklifTur by remember { mutableStateOf(TAKLIF_TURI.first()) }
    var hajm by remember { mutableStateOf("") }
    var birlik by remember { mutableStateOf("") }
    var ochiq by remember { mutableStateOf(false) }
    QPanel(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("${x.bosqich} · ${x.marka} · ${x.varaq}", style = Q.type.titleSmall, color = Q.colors.text)
            }
            if (x.nom.isNotBlank()) QHint(x.nom)
            x.revizyalar.forEach { r ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(t("Revizya") + " " + (r.raqam?.toString() ?: "—"), style = Q.type.bodyMedium, color = Q.colors.text)
                    QChip(holatNomi(t, r.holat), tone = tone(r.holat))
                    if (r.holat == "qoralama") {
                        QButton(t("Chiqarish"), { amal.bajar(scope, ctx.kctx, "Revizya chiqarildi.", { ctx.api.chiqar(r.id, emptyList(), null) }, { onChanged() }) }, kind = QButtonKind.Ghost, enabled = !amal.busy)
                        QButton(t("Bekor"), { amal.bajar(scope, ctx.kctx, "Revizya bekor qilindi.", { ctx.api.revizyaBekor(r.id, null) }, { onChanged() }) }, kind = QButtonKind.Ghost, enabled = !amal.busy)
                    }
                }
                if (r.holat == "qoralama" && ochiq) {
                    QSelect(taklifTur, TAKLIF_TURI, { taklifNomi(t, it) }, { taklifTur = it }, title = t("Taklif turi"), fill = true)
                    QInput(taklifNom, { taklifNom = it }, Modifier.fillMaxWidth(), label = t("Ish nomi"))
                    QInput(birlik, { birlik = it }, Modifier.fillMaxWidth(), label = t("Birlik"))
                    QInput(hajm, { hajm = it }, Modifier.fillMaxWidth(), label = t("Hajm"))
                    QButton(t("Taklif yozish"), { amal.bajar(scope, ctx.kctx, "Taklif yozildi.", { ctx.api.taklifYoz(r.id, taklifTur, taklifNom, birlik, hajm.replace(',', '.').toDoubleOrNull(), null) }, { taklifNom = ""; onChanged() }) },
                        enabled = !amal.busy && taklifNom.trim().length >= 2)
                }
            }
            if (x.revizyalar.any { it.holat == "qoralama" }) QButton(if (ochiq) t("Taklifni yopish") else t("Smeta taklifi"), { ochiq = !ochiq }, kind = QButtonKind.Ghost)
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("O‘zgarish izohi"))
            QButton(t("Yangi revizya (qoralama)"), { amal.bajar(scope, ctx.kctx, "Revizya qoralamasi yaratildi.", { ctx.api.revizyaYarat(x.id, izoh, null) }, { izoh = ""; onChanged() }) }, enabled = !amal.busy)
            AmalXabar(amal)
        }
    }
}

@Composable
private fun ToplamForma(ctx: BContext, onDone: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var aloqa by remember { mutableStateOf<BAloqa?>(null) }
    var obyekt by remember { mutableStateOf<BObyekt?>(null) }
    var bosqich by remember { mutableStateOf("RD") }
    var marka by remember { mutableStateOf("") }
    var varaq by remember { mutableStateOf("") }
    var nom by remember { mutableStateOf("") }
    QPanel(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Yukla(ctx.kctx, "aloqalar", { ctx.api.aloqalar() }) { list, _ -> QSelect(aloqa, list.filter { it.holat.isEmpty() || it.holat == "faol" }, { it.nom }, { aloqa = it }, title = t("Tomon"), fill = true) }
            Yukla(ctx.kctx, "obyektlar", { ctx.api.obyektlar() }) { list, _ -> QSelect(obyekt, list, { it.nom }, { obyekt = it }, title = t("Obyekt"), fill = true) }
            QSelect(bosqich, CHIZMA_BOSQICH, { it }, { bosqich = it }, title = t("Bosqich"), fill = true)
            QInput(marka, { marka = it }, Modifier.fillMaxWidth(), label = t("Marka"))
            QInput(varaq, { varaq = it }, Modifier.fillMaxWidth(), label = t("Varaq raqami"))
            QInput(nom, { nom = it }, Modifier.fillMaxWidth(), label = t("Nomi"))
            AmalXabar(amal)
            val a = aloqa; val o = obyekt
            QButton(t("Saqlash"), { if (a != null && o != null) amal.bajar(scope, ctx.kctx, "Varaq saqlandi.", { ctx.api.toplamSaqla(a.id, o.id, bosqich, marka, varaq, nom) }, { onDone() }) },
                kind = QButtonKind.Primary, enabled = !amal.busy && a != null && o != null && BTekshir.toplam(marka, varaq) == null, loading = amal.busy)
        }
    }
}
