package uz.anncorp.qurai.ui.kompaniya

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q

/*
 * The pieces of «Kompaniya» that used to be one «saytda» button each: logo, activity (katalog), invite links, service offers, departments. Same endpoints and bodies as the
 * site's components (KompaniyaLogoYuklash, KompaniyaFaoliyat, TaklifHavolalari, XizmatTakliflari, BolimlarTab); online only; the server decides every permission.
 */

// ---------------------------------------------------------------- Logo

@Composable
internal fun KLogoBlok(ctx: KContext) {
    Yukla(ctx, "logo" + ctx.api.kompaniyaId, { ctx.api.logo() }) { h, reload -> LogoMazmun(ctx, h.logo, reload) }
}

@Composable
private fun LogoMazmun(ctx: KContext, logo: KLogo?, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var xato by remember { mutableStateOf<String?>(null) }
    var ochirish by remember { mutableStateOf(false) }
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Sarlavha(t("Kompaniya logosi"), t("АОСР, F2 va boshqa hujjatlarda ishlatiladi. PNG/JPEG, ≤ 300 KB."))
                QChip(if (logo != null) t("yuklangan") else t("logo yo‘q"), tone = if (logo != null) QTone.Ok else QTone.Neutral)
            }
            if (logo != null) {
                val bytes = remember(logo.dataB64) { base64Och(logo.dataB64) }
                val rasm = ctx.rasm
                if (bytes != null && rasm != null) rasm(bytes, Modifier.height(96.dp)) else QHint("${logo.mime} · ${logo.bayt / 1024} KB")
            }
            if (ctx.direktor) {
                val tanla = ctx.logoTanla
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (tanla != null) QButton(if (logo != null) t("Almashtirish") else t("Yuklash"), {
                        xato = null
                        tanla { f ->
                            if (f != null) when (val v = logoTekshir(f)) {
                                is KLogoTekshiruv.Xato -> xato = t(v.matn).replace("{n}", (v.kb ?: 0).toString())
                                is KLogoTekshiruv.Yaroqli -> amal.bajar(scope, ctx, "Saqlandi", { ctx.api.logoSaqla(v.mime, v.dataB64) }, { reload() })
                            }
                        }
                    }, kind = QButtonKind.Primary, loading = amal.busy)
                    if (logo != null) QButton(t("olib tashlash"), { ochirish = true }, kind = QButtonKind.Danger, enabled = !amal.busy)
                }
                if (tanla == null) QHint(t("Bu qurilmada fayl tanlash yo‘q."))
            } else QNote(t("Logoni faqat direktor (boss/admin) o‘zgartiradi."), tone = QTone.Warn)
            xato?.let { QNote(it, tone = QTone.Danger) }
            AmalXabar(amal)
        }
    }
    if (ochirish) QDialog(t("Logo olib tashlansinmi?"), { ochirish = false }, confirm = t("olib tashlash"), danger = true, dismissText = t("bekor"),
        onConfirm = { ochirish = false; amal.bajar(scope, ctx, "Saqlandi", { ctx.api.logoSaqla(null, null) }, { reload() }) }) {
        Text(t("Logo olib tashlansinmi?"), color = Q.colors.text, style = Q.type.bodyMedium)
    }
}

// ---------------------------------------------------------------- Faoliyat (katalog)

@Composable
internal fun KFaoliyatBlok(ctx: KContext) {
    Yukla(ctx, "faoliyat" + ctx.api.kompaniyaId, { ctx.api.faoliyat() }) { h, _ -> FaoliyatMazmun(ctx, h) }
}

@Composable
private fun FaoliyatMazmun(ctx: KContext, h: KFaoliyat) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    val ochiqAmal = remember { Amal() }
    var qatorlar by remember(h) { mutableStateOf(h.qatorlar) }
    var ochiq by remember(h) { mutableStateOf(h.ochiqProfil) }
    if (h.turi == "shaxsiy") {
        QPanel { QHint(t("Shaxsiy ish joyi katalogda faqat o‘zingiz «Mening xizmatlarim» profilida ruxsat bersangiz ko‘rinadi.")) }
        return
    }
    val variantlar = h.yonalishlar.filter { it.tashkilot }
    val nomi = variantlar.associate { it.kalit to it.nom }
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Sarlavha(t("Faoliyat (katalog uchun)"), t("Kompaniya nima bilan shug‘ullanishi — boshqa tomonlar sizni Tomonlar katalogida shu bo‘yicha topadi. Bu ruxsat bermaydi."))
            QButton((if (ochiq) "● " else "○ ") + t("Kompaniyam Tomonlar katalogida ko‘rinsin"), {
                val yangi = !ochiq
                ochiqAmal.bajar(scope, ctx, "Saqlandi", { ctx.api.ochiqProfil(yangi) }, { ochiq = yangi })
            }, Modifier.fillMaxWidth(), kind = if (ochiq) QButtonKind.Primary else QButtonKind.Secondary, enabled = ctx.direktor && !ochiqAmal.busy)
            AmalXabar(ochiqAmal)
            qatorlar.forEachIndexed { i, q ->
                val band = qatorlar.mapIndexedNotNull { j, x -> if (j != i) x.yonalish else null }.toSet()
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    QSelect(q.yonalish.ifBlank { null }, variantlar.map { it.kalit }.filter { it !in band }, { nomi[it] ?: it },
                        { v -> qatorlar = qatorlar.mapIndexed { j, x -> if (j == i) x.copy(yonalish = v) else x } }, title = t("Faoliyat"), placeholder = "—", enabled = ctx.direktor, fill = true)
                    QSelect(q.hudud, HUDUDLAR, { it }, { v -> qatorlar = qatorlar.mapIndexed { j, x -> if (j == i) x.copy(hudud = v) else x } }, title = t("Hudud"), placeholder = t("Hudud"), enabled = ctx.direktor, fill = true)
                    QInput(q.izoh.orEmpty(), { v -> qatorlar = qatorlar.mapIndexed { j, x -> if (j == i) x.copy(izoh = v.take(500).ifEmpty { null }) else x } }, Modifier.fillMaxWidth(), label = t("Izoh"), enabled = ctx.direktor)
                    if (ctx.direktor) QButton(t("Olib tashlash"), { qatorlar = qatorlar.filterIndexed { j, _ -> j != i } }, kind = QButtonKind.Ghost)
                }
            }
            if (ctx.direktor) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                QButton(t("Faoliyat qo‘shish"), { qatorlar = qatorlar + KFaoliyatQator("", null, null) }, enabled = qatorlar.size < FAOLIYAT_MAKS)
                QButton(t("Saqlash"), { amal.bajar(scope, ctx, "Faoliyat saqlandi", { ctx.api.faoliyatSaqla(qatorlar) }) }, kind = QButtonKind.Primary, loading = amal.busy)
            } else QHint(t("Faoliyatni faqat direktor tahrirlaydi."))
            AmalXabar(amal)
        }
    }
}

// ---------------------------------------------------------------- Taklif havolalari

@Composable
internal fun KTaklifHavolalari(ctx: KContext) {
    if (!ctx.direktor) return
    Yukla(ctx, "takliflar" + ctx.api.kompaniyaId, { ctx.api.takliflar() }) { royxat, reload -> TaklifMazmun(ctx, royxat, reload) }
}

@Composable
private fun TaklifMazmun(ctx: KContext, royxat: List<KTaklif>, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    val clip = LocalClipboardManager.current
    var rol by remember { mutableStateOf("pto") }
    var muddat by remember { mutableStateOf(72) }
    var soni by remember { mutableStateOf("1") }
    var yangi by remember { mutableStateOf<String?>(null) }
    var nusxa by remember { mutableStateOf(false) }
    var bekor by remember { mutableStateOf<KTaklif?>(null) }
    val n = (soni.toIntOrNull() ?: 1).coerceIn(1, TAKLIF_SONI_MAKS)
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Sarlavha(t("Taklif havolalari"), t("Havola yuboring — odam uni ochib, tasdiqsiz shu ish joyiga tanlangan rol bilan qo‘shiladi. Rahbar (boss) va admin havola orqali berilmaydi."))
            QSelect(rol, TAKLIF_ROLLARI, { t(ROL_NOMI_SAYT[it] ?: it) }, { rol = it }, title = t("Rol"), fill = true)
            QSelect(muddat, TAKLIF_MUDDATLAR.map { it.first }, { h -> t(TAKLIF_MUDDATLAR.first { it.first == h }.second) }, { muddat = it }, title = t("Muddat"), fill = true)
            QInput(soni, { v -> soni = v.filter { it.isDigit() }.take(3) }, Modifier.fillMaxWidth(), label = t("Necha kishi"))
            QButton(t("Havola yaratish"), {
                yangi = null; nusxa = false
                amal.bajar(scope, ctx, "Havola tayyor", { ctx.api.taklifYarat(rol, muddat, n) }, { r -> yangi = taklifHavolasi(r.kod, ctx.saytManzil); reload() })
            }, kind = QButtonKind.Primary, loading = amal.busy)
            yangi?.let { link ->
                QNote(t("Havola tayyor — hozir nusxalang, keyin qayta ko‘rsatilmaydi:"), tone = QTone.Ok)
                Text(link, style = Q.type.bodyMedium, color = Q.colors.text)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(if (nusxa) t("Nusxalandi") else t("Nusxalash"), { clip.setText(AnnotatedString(link)); nusxa = true })
                    QButton(t("yopish"), { yangi = null }, kind = QButtonKind.Ghost)
                }
            }
            AmalXabar(amal)
            royxat.forEach { x ->
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(t(ROL_NOMI_SAYT[x.rol] ?: x.rol), style = Q.type.titleSmall, color = Q.colors.text)
                        QChip(t(TAKLIF_HOLAT[x.holat] ?: x.holat), tone = if (x.holat == "faol") QTone.Ok else QTone.Neutral)
                    }
                    QHint("${x.foydalanildi}/${x.maxSoni} " + t("kishi") + " · " + t("muddat") + ": " + x.muddat.replace('T', ' ').take(16))
                    if (x.holat == "faol") QButton(t("Bekor qilish"), { bekor = x }, kind = QButtonKind.Ghost, enabled = !amal.busy)
                }
            }
        }
    }
    bekor?.let { x ->
        QDialog(t("Bekor qilish"), { bekor = null }, confirm = t("Bekor qilish"), danger = true, dismissText = t("bekor"),
            onConfirm = { bekor = null; amal.bajar(scope, ctx, "Saqlandi", { ctx.api.taklifBekor(x.id) }, { reload() }) }) {
            Text(t("Havola bekor qilinsinmi? U orqali endi hech kim qo‘shila olmaydi (qo‘shilganlar qoladi)."), color = Q.colors.text, style = Q.type.bodyMedium)
        }
    }
}

// ---------------------------------------------------------------- Xizmat takliflari

@Composable
internal fun KXizmatTakliflari(ctx: KContext) {
    if (!ctx.direktor) return
    Yukla(ctx, "xizmat" + ctx.api.kompaniyaId, { ctx.api.kelganTakliflar() }) { k, reload -> XizmatMazmun(ctx, k, reload) }
}

@Composable
private fun MutaxassisKarta(ctx: KContext, m: KMutaxassis, content: @Composable () -> Unit = {}) {
    val t = ctx.t
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(m.ism, style = Q.type.titleMedium, color = Q.colors.text)
            QHint(listOfNotNull(m.kasb?.let { t(KASB_NOMI[it] ?: it) } ?: t("Mutaxassis"), m.tajribaYil?.let { "$it " + t("yil tajriba") }, m.hudud).joinToString(" · "))
            val f2 = m.f2Soni
            if (f2 != null && f2 > 0) QNote(t("QURAI tasdiqlagan tajriba") + ": $f2 " + t("ta F2") + " (${m.tasdiqlanganF2 ?: "—"} " + t("tasdiqlangan") + ") · ${m.obyektlar ?: "—"} " + t("obyekt") + " · " + qisqaSumma(m.jamiSumma) + " " + t("so‘m"), tone = QTone.Ok)
            if (m.xizmatlar.isNotEmpty()) QHint(m.xizmatlar.joinToString(", "))
            m.haqida?.let { Text(it, style = Q.type.bodySmall, color = Q.colors.textDim) }
            content()
        }
    }
}

@Composable
private fun XizmatMazmun(ctx: KContext, k: KKelganlar, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    val ochiqAmal = remember { Amal() }
    var ochiq by remember(k) { mutableStateOf(k.ochiqProfil) }
    var rad by remember { mutableStateOf<KKelganTaklif?>(null) }
    var izoh by remember { mutableStateOf("") }
    var kasb by remember { mutableStateOf("") }
    var matn by remember { mutableStateOf("") }
    var topildi by remember { mutableStateOf<List<KMutaxassis>?>(null) }
    val qidirAmal = remember { Amal() }
    val kutilmoqda = k.takliflar.filter { it.holat == "yuborildi" }
    val javobli = k.takliflar.filter { it.holat != "yuborildi" }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Sarlavha(t("Xizmat takliflari"))
            if (kutilmoqda.isNotEmpty()) QChip(kutilmoqda.size.toString(), tone = QTone.Accent)
        }
        QButton((if (ochiq) "● " else "○ ") + t("Xizmat takliflarini qabul qilaman — mutaxassislar kompaniyamizni nomi bo‘yicha topadi (STIR bo‘yicha har doim topiladi)"), {
            val yangi = !ochiq
            ochiqAmal.bajar(scope, ctx, "Saqlandi", { ctx.api.ochiqProfil(yangi) }, { ochiq = yangi })
        }, Modifier.fillMaxWidth(), kind = if (ochiq) QButtonKind.Primary else QButtonKind.Secondary, enabled = !ochiqAmal.busy)
        AmalXabar(ochiqAmal)
        if (kutilmoqda.isEmpty()) QHint(t("Yangi taklif yo‘q."))
        kutilmoqda.forEach { x ->
            MutaxassisKarta(ctx, x.mutaxassis) {
                Text(t(ROL_NOMI_SAYT[x.rol] ?: x.rol) + " " + t("rolida ishlashni taklif qilmoqda") + (x.xabar?.let { ": «$it»" } ?: ""), style = Q.type.bodySmall, color = Q.colors.textDim)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(t("Qabul qilish"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.taklifJavob(x.id, true, null) }, { reload() }) }, kind = QButtonKind.Primary, enabled = !amal.busy)
                    QButton(t("Rad etish"), { izoh = ""; rad = x }, enabled = !amal.busy)
                }
            }
        }
        AmalXabar(amal)
        if (javobli.isNotEmpty()) {
            Sarlavha(t("Javob berilganlar") + " (${javobli.size})")
            javobli.forEach { x -> QHint(x.mutaxassis.ism + " · " + t(ROL_NOMI_SAYT[x.rol] ?: x.rol) + " · " + when (x.holat) { "qabul" -> t("Qabul qilindi"); "rad" -> t("Rad etildi"); else -> t("Bekor qilingan") }) }
        }
        QPanel {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Sarlavha(t("Mutaxassis qidirish"))
                QSelect(kasb, listOf("") + KASB_NOMI.keys, { if (it.isEmpty()) t("Barcha kasblar") else t(KASB_NOMI.getValue(it)) }, { kasb = it }, title = t("Kasb"), fill = true)
                QInput(matn, { matn = it }, Modifier.fillMaxWidth(), label = t("Mutaxassis qidirish"), placeholder = t("hudud, xizmat yoki ism…"))
                QButton(t("Qidirish"), { qidirAmal.bajar(scope, ctx, "Qidirildi", { ctx.api.mutaxassislarQidir(kasb, matn.trim()) }, { topildi = it }) }, loading = qidirAmal.busy)
                if (qidirAmal.xabar?.first == false) AmalXabar(qidirAmal)
                topildi?.let { l ->
                    if (l.isEmpty()) QHint(t("Ochiq profilli mutaxassis topilmadi."))
                    l.forEach { m -> MutaxassisKarta(ctx, m) { QHint(t("Taklif havolasini yuboring yoki mutaxassis sizga taklif yuborishini kuting.")) } }
                }
            }
        }
    }
    rad?.let { x ->
        QDialog(t("Rad etish"), { rad = null }, confirm = t("Rad etish"), danger = true, dismissText = t("bekor"),
            onConfirm = { rad = null; amal.bajar(scope, ctx, "Saqlandi", { ctx.api.taklifJavob(x.id, false, izoh.trim()) }, { reload() }) }) {
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Rad etish sababi (mutaxassisga ko‘rinadi, ixtiyoriy):"), singleLine = false)
        }
    }
}

// ---------------------------------------------------------------- Vaqtinchalik parol

/**
 * Temporary password for a member (site: `member_password_set`). Generated here with the platform's secure random source by the site's rule ([vaqtinchalikParol]),
 * shown ONCE after the server accepted it, and dropped when the dialog is closed. It is never written to logs, state saved to disk, or kept in a list.
 */
@Composable
internal fun KParolBtn(ctx: KContext, a: KAzo) {
    val rnd = ctx.tasodifiy ?: return
    if (!ctx.direktor) return
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    val clip = LocalClipboardManager.current
    var tasdiq by remember { mutableStateOf(false) }
    var parol by remember(a.azolikId) { mutableStateOf<String?>(null) }
    var nusxa by remember(a.azolikId) { mutableStateOf(false) }
    QButton(t("Vaqtinchalik parol"), { amal.xabar = null; tasdiq = true }, kind = QButtonKind.Ghost, enabled = !amal.busy)
    if (amal.xabar?.first == false) AmalXabar(amal)
    if (tasdiq) QDialog(t("Vaqtinchalik parol"), { tasdiq = false }, confirm = t("Parol berish"), danger = true, dismissText = t("bekor"),
        onConfirm = {
            tasdiq = false
            val yangi = runCatching { vaqtinchalikParol(rnd) }.getOrNull()
            if (yangi == null) amal.xabar = false to t("Xavfsiz tasodifiy manba mavjud emas — parol berilmadi.")
            else amal.bajar(scope, ctx, "Saqlandi", { ctx.api.parolBelgila(a.foydalanuvchiId, yangi) }, { parol = yangi; nusxa = false })
        }) {
        Text(t("«{n}» uchun yangi vaqtinchalik parol beriladi. Eski parol ishlamay qoladi. Yangi parol faqat bir marta ko‘rsatiladi.").replace("{n}", a.nom), color = Q.colors.text, style = Q.type.bodyMedium)
    }
    parol?.let { p ->
        QDialog(t("Vaqtinchalik parol"), { parol = null; nusxa = false }, confirm = t("Yopish"), onConfirm = { parol = null; nusxa = false }, dismissText = t("Yopish")) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                QNote(t("Parolni hozir nusxalab foydalanuvchiga bering — yopilgandan keyin qayta ko‘rsatilmaydi."), tone = QTone.Warn)
                Text(p, style = Q.type.titleMedium, color = Q.colors.text)
                QButton(if (nusxa) t("Nusxalandi") else t("Nusxalash"), { clip.setText(AnnotatedString(p)); nusxa = true })
            }
        }
    }
}

// ---------------------------------------------------------------- Bo'limlar

@Composable
internal fun KBolimlarBlok(ctx: KContext) {
    Yukla(ctx, "bolimlar" + ctx.api.kompaniyaId, { ctx.api.bolimlar() }) { b, reload -> BolimlarMazmun(ctx, b, reload) }
}

@Composable
private fun BolimlarMazmun(ctx: KContext, b: KBolimlar, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { Amal() }
    var nom by remember { mutableStateOf("") }
    var azolar by remember { mutableStateOf<List<KAzo>>(emptyList()) }
    LaunchedEffect(ctx.api.kompaniyaId, b) { (ctx.api.azolar() as? KOut.Ok)?.let { azolar = it.v.filter { a -> a.holat == "faol" } } }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Sarlavha(t("Bo‘limlar"), t("Kompaniya tayyor shablondan bo‘limlar oladi; o‘zgartirishingiz mumkin. Har bir bo‘limning rahbari va topshiriqlari bor. Ruxsat hali ham lavozim orqali beriladi."))
        if (b.boshqaruvchi) QButton(t("Shablondan to‘ldirish"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.bolimShablon() }, { reload() }) }, enabled = !amal.busy)
        if (b.bolimlar.isEmpty()) QHint(t("Hali bo‘lim yo‘q"))
        b.bolimlar.forEach { x -> BolimKarta(ctx, x, b.boshqaruvchi, azolar, amal, reload) }
        if (b.boshqaruvchi) {
            QInput(nom, { nom = it.take(80) }, Modifier.fillMaxWidth(), label = t("Yangi bo‘lim nomi"))
            QButton(t("Qo‘shish"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.bolimYarat(nom) }, { nom = ""; reload() }) }, kind = QButtonKind.Primary, enabled = nom.trim().length >= 2 && !amal.busy)
        }
        AmalXabar(amal)
    }
}

@Composable
private fun BolimKarta(ctx: KContext, x: KBolim, boshqaruvchi: Boolean, azolar: List<KAzo>, amal: Amal, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    var tahrir by remember(x.id, x.nom) { mutableStateOf<String?>(null) }
    var ochirish by remember { mutableStateOf(false) }
    var tanlov by remember { mutableStateOf<Long?>(null) }
    val bor = x.azolar.map { it.azolikId }.toSet()
    val qoshiladi = azolar.filter { it.azolikId !in bor }
    QPanel {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val ed = tahrir
            if (ed == null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(x.nom, style = Q.type.titleMedium, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                    if (x.men) QChip(t("Men shu bo‘limdaman"))
                }
                if (boshqaruvchi) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(t("Nomini o‘zgartirish"), { tahrir = x.nom }, kind = QButtonKind.Ghost)
                    QButton(t("Bo‘limni o‘chirish"), { ochirish = true }, kind = QButtonKind.Danger, enabled = !amal.busy)
                }
            } else {
                QInput(ed, { tahrir = it.take(80) }, Modifier.fillMaxWidth(), label = t("Bo‘lim nomi"))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(t("saqlash"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.bolimNom(x.id, ed) }, { tahrir = null; reload() }) }, kind = QButtonKind.Primary, enabled = ed.trim().length >= 2 && !amal.busy)
                    QButton(t("bekor"), { tahrir = null })
                }
            }
            if (x.azolar.isEmpty()) QHint(t("Bu bo‘limda hali a‘zo yo‘q"))
            x.azolar.forEach { z ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(z.nom, style = Q.type.bodyMedium, color = Q.colors.text, modifier = Modifier.weight(1f, fill = false))
                    if (z.rahbar) QChip(t("rahbar"), tone = QTone.Accent)
                }
                if (boshqaruvchi) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QButton(if (z.rahbar) t("Rahbarlikdan olish") else t("Rahbar qilish"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.bolimAzo(x.id, z.azolikId, if (z.rahbar) "rahbar_ol" else "rahbar") }, { reload() }) }, kind = QButtonKind.Ghost, enabled = !amal.busy)
                    QButton(t("Bo‘limdan chiqarish"), { amal.bajar(scope, ctx, "Saqlandi", { ctx.api.bolimAzo(x.id, z.azolikId, "ol") }, { reload() }) }, kind = QButtonKind.Ghost, enabled = !amal.busy)
                }
            }
            if (boshqaruvchi && qoshiladi.isNotEmpty()) {
                QSelect(tanlov, qoshiladi.map { it.azolikId }, { id -> qoshiladi.firstOrNull { it.azolikId == id }?.nom ?: "" }, { tanlov = it }, title = t("A‘zo qo‘shish"), placeholder = t("A‘zo tanlang…"), fill = true)
                QButton(t("Qo‘shish"), { tanlov?.let { id -> amal.bajar(scope, ctx, "Saqlandi", { ctx.api.bolimAzo(x.id, id, "qosh") }, { tanlov = null; reload() }) } }, enabled = tanlov != null && !amal.busy)
            }
        }
    }
    if (ochirish) QDialog(t("Bo‘limni o‘chirish"), { ochirish = false }, confirm = t("Bo‘limni o‘chirish"), danger = true, dismissText = t("bekor"),
        onConfirm = { ochirish = false; amal.bajar(scope, ctx, "Saqlandi", { ctx.api.bolimOchir(x.id) }, { reload() }) }) {
        Text(t("«{n}» bo‘limi o‘chirilsinmi? A‘zolar bog‘i olinadi; topshiriqlar tarixi saqlanadi.").replace("{n}", x.nom), color = Q.colors.text, style = Q.type.bodyMedium)
    }
}
