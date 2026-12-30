package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.util.UUID
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.*
import uz.anncorp.qurai.ui.kadr.KADR_BOLIMLAR
import uz.anncorp.qurai.ui.kadr.KadrApi
import uz.anncorp.qurai.ui.kadr.KadrBolimi
import uz.anncorp.qurai.ui.kadr.KadrContext
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.data.Xodim
import uz.anncorp.smeta.core.data.XODIM_BAZA_TURLARI
import uz.anncorp.smeta.core.data.XODIM_ROLLAR
import uz.anncorp.smeta.core.data.XodimForma
import uz.anncorp.smeta.core.data.XodimJavob
import uz.anncorp.smeta.core.data.XodimRepository
import uz.anncorp.smeta.core.data.XodimYozNatija
import uz.anncorp.smeta.core.data.filterXodim
import uz.anncorp.smeta.core.data.formatDate
import uz.anncorp.smeta.core.data.xodimBazaNomi
import uz.anncorp.smeta.core.data.xodimBazaSukut
import uz.anncorp.smeta.core.data.xodimRolNomi
import uz.anncorp.smeta.core.data.xodimXatoMatni

/*
 * «Xodimlar» (kadrlar): the employee list and card of the site's HR page (frontend/src/admin/hr/HrXodimlar.tsx): `hr_xodimlar_v1` read, `hr_xodim_saqla_v1` write
 * through /api/sb-yoz (online only, idempotent operation_id). The wage base is the server's value; when the server hides it (`maosh_yopiq`) the field is not shown and not
 * sent; PII (PINFL, passport, phone, address) likewise (`pii_yopiq`). Tabel, KPI and ish haqi stay on the site (Kadrlar sahifasi).
 */

/** Tabel / KPI / Jarima va bonus / Ish haqi (ui-common `KadrBolimi`): the app's BFF transport (step-up included), the site's request bodies, the server calculates. */
private fun kadrContext(sv: Services, companyId: Long, nom: String, lang: String, openWeb: () -> Unit): KadrContext {
    val tr = KTransport { path, method, body -> sv.api.bff(path, method, body).let { KRes(it.status, it.body, it.code) } }
    return KadrContext(
        api = KadrApi(tr, companyId) { UUID.randomUUID().toString() }, kompaniyaNom = nom, t = { SiteI18n.t(it, lang) },
        bugunOy = { java.time.YearMonth.now().toString() }, openWeb = openWeb,
        hujjat = uz.anncorp.qurai.ui.kadr.KadrHujjat.yarat(tr, companyId, { UUID.randomUUID().toString() }, DesktopHujjatPlatforma()),
        fayl = windowsKbFayl(sv, companyId, lang),
    )
}

private fun bazaMatn(x: Xodim): String = when {
    x.bazaTuri == "donabay" -> T("Donabay (naryad)")
    x.bazaSumma == null -> Tx.dash
    else -> money(x.bazaSumma) + if (x.bazaTuri == "kunlik") " " + T("/kun") else " " + T("/oy")
}

@Composable
fun XodimScreen(c: Ctx, boshla: String = "xodim") {
    val cid = c.place.companyId
    var reload by remember { mutableStateOf(0) }
    val res = load(cid, c.tick to reload) { c.repo.xodimlar(cid) }
    var q by remember { mutableStateOf("") }
    var sel by remember { mutableStateOf<Long?>(null) }
    var forma by remember { mutableStateOf<XodimForma?>(null) }
    var xabar by remember { mutableStateOf<Pair<String, Boolean>?>(null) }
    var band by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val repo = remember(c.sv) { XodimRepository(c.sv.api) }
    var kadrTab by remember(boshla) { mutableStateOf(boshla) }
    Page(T("Xodimlar"), T("Ro'yxat, lavozim va obyektga biriktirish. Maosh bazasi serverdan; tabel, KPI va ish haqi — yonidagi bo'limlarda.")) {
        val lang = I18n.lang
        QTabs(listOf("xodim") + KADR_BOLIMLAR.map { it.first }, kadrTab, { k -> SiteI18n.t(if (k == "xodim") "Xodimlar" else KADR_BOLIMLAR.first { it.first == k }.second, lang) }, { kadrTab = it })
        if (kadrTab != "xodim") {
            val kctx = remember(c.sv, cid, lang) { kadrContext(c.sv, cid, c.place.nom, lang) { scope.launch { openWebSigned(c.sv, "hr") } } }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) { key(cid, c.tick, kadrTab) { KadrBolimi(kadrTab, kctx) } }
            return@Page
        }
        if (res == null) { QLoading(); return@Page }
        res.Banner()
        val d: XodimJavob = res.valueOrNull() ?: return@Page
        val rows = remember(d, q) { filterXodim(d.xodimlar, q) }
        val sxemaNom = d.sxemalar.associate { it.id to it.nom }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(q, { q = it }, label = T("F.I.O yoki lavozim bo'yicha qidirish"), singleLine = true, modifier = Modifier.width(380.dp))
            QPrimaryButton(onClick = { forma = XodimForma.yangi(); sel = null; xabar = null }) { Text(T("Xodim qo'shish")) }
        }
        if (d.maoshYopiq) QHint(T("Maosh bazasi sizga yopiq."))
        xabar?.let { (m, ok) -> QNote(m, tone = if (ok) QTone.Info else QTone.Warn) }
        QHint(T("Xodim") + ": ${rows.size}")
        SplitView(
            master = {
                GridTable(
                    rows, listOf(
                        QCol(T("F.I.O"), 240.dp, sort = { it.ism.lowercase() }) { it.ism },
                        QCol(T("Lavozim"), 160.dp, sort = { it.lavozim?.lowercase() }) { it.lavozim ?: Tx.dash },
                        QCol(T("Rol"), 110.dp, sort = { it.rol }) { if (it.hrBor) xodimRolNomi(it.rol) else T("HR kartasi yo'q") },
                        QCol(T("Grafik"), 90.dp, true, { it.grafik }) { it.grafik?.let { g -> "$g " + T("kunlik") } ?: Tx.dash },
                        QCol(T("Maosh bazasi"), 190.dp, true, { it.bazaSumma }) { if (d.maoshYopiq) Tx.dash else bazaMatn(it) },
                        QCol(T("KPI sxemasi"), 150.dp, sort = { it.sxemaId }) { it.sxemaId?.let { s -> sxemaNom[s] } ?: Tx.dash },
                        QCol(T("Obyektlar"), 260.dp) { x -> x.obyektlar.joinToString(", ") { o -> o.obyekt + (o.ulushFoiz?.takeIf { u -> u < 100 }?.let { u -> " ${u.toInt()}%" } ?: "") }.ifEmpty { Tx.dash } },
                    ), modifier = Modifier.fillMaxSize(), key = { it.kadrId },
                    onClick = { sel = it.kadrId; forma = null; xabar = null }, selected = { it.kadrId == sel },
                )
            },
            detail = {
                val f = forma
                val x = d.xodimlar.firstOrNull { it.kadrId == sel }
                when {
                    f != null -> XodimFormaPanel(f, d, band, { forma = it }, { forma = null }) {
                        band = true
                        scope.launch {
                            val r = repo.saqla(cid, f, d.maoshYopiq, d.piiYopiq, UUID.randomUUID().toString())
                            band = false
                            when (r) {
                                is XodimYozNatija.Saqlandi -> { xabar = T("Xodim saqlandi") to true; sel = r.kadrId ?: sel; forma = null; reload++ }
                                is XodimYozNatija.Xato -> xabar = xodimXatoMatni(r.kod, r.offline) to false
                            }
                        }
                    }
                    x != null -> XodimKarta(x, d, sxemaNom[x.sxemaId]) { forma = XodimForma.of(x); xabar = null }
                    else -> QHint(T("Xodimni tanlang yoki yangisini qo'shing."))
                }
            },
            showDetail = true, detailWidth = 440,
        )
    }
}

@Composable
private fun XodimKarta(x: Xodim, d: XodimJavob, sxema: String?, onEdit: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(x.ism, style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
        QHint(listOfNotNull(x.lavozim, if (x.hrBor) xodimRolNomi(x.rol) else T("HR kartasi yo'q")).joinToString(" · "))
        QPanel {
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("Grafik"), x.grafik?.let { "$it " + T("kunlik") } ?: Tx.dash); QKv(T("KPI sxemasi"), sxema ?: Tx.dash) }
            if (!d.maoshYopiq) Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("Maosh turi"), xodimBazaNomi(x.bazaTuri)); QKv(T("Maosh bazasi"), bazaMatn(x)) }
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("Qabul sanasi"), formatDate(x.qabulSana)); QKv(T("Bo'shagan sanasi"), formatDate(x.boshSana)) }
        }
        QSectionLabel(T("Biriktirilgan obyektlar"))
        if (x.obyektlar.isEmpty()) QHint(T("Obyekt biriktirilmagan."))
        x.obyektlar.forEach { o -> Text(o.obyekt + (o.ulushFoiz?.let { " · ${it.toInt()}%" } ?: "") + (o.dan?.let { " · ${formatDate(it)}" } ?: "") + (o.gacha?.let { " – ${formatDate(it)}" } ?: ""), style = Q.type.bodyMedium, color = Q.colors.text) }
        if (d.piiYopiq) QHint(T("Shaxsiy ma'lumotlar (PINFL, pasport, telefon) sizga yopiq."))
        else x.pii?.let { p -> QPanel { Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("PINFL"), p.pinfl ?: Tx.dash); QKv(T("Pasport"), p.pasport ?: Tx.dash) }; Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { QKv(T("Telefon"), p.telefon ?: Tx.dash); QKv(T("Manzil"), p.manzil ?: Tx.dash) } } }
        QPrimaryButton(onClick = onEdit) { Text(T("Tahrirlash")) }
    }
}

@Composable
private fun XodimFormaPanel(f: XodimForma, d: XodimJavob, band: Boolean, onChange: (XodimForma) -> Unit, onCancel: () -> Unit, onSave: () -> Unit) {
    Column(Modifier.fillMaxSize().ctrlS(f.toldirilgan && !band, onSave).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(if (f.yangi) T("Yangi xodim") else T("Xodim kartasi"), style = Q.type.titleMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
        QInput(f.ism, { onChange(f.copy(ism = it)) }, label = T("F.I.O") + " *", singleLine = true)
        QInput(f.lavozim, { onChange(f.copy(lavozim = it)) }, label = T("Lavozim"), singleLine = true)
        QSelect(f.rol, XODIM_ROLLAR.map { it.first }, { xodimRolNomi(it) }, { r -> onChange(f.copy(rol = r, bazaTuri = if (f.yangi) xodimBazaSukut(r) else f.bazaTuri)) }, title = T("Rol"), fill = true)
        if (!d.maoshYopiq) {
            QSelect(f.bazaTuri, XODIM_BAZA_TURLARI.map { it.first }, { xodimBazaNomi(it) }, { onChange(f.copy(bazaTuri = it)) }, title = T("Maosh turi"), fill = true)
            if (f.bazaTuri != "donabay") QInput(f.bazaSumma, { onChange(f.copy(bazaSumma = it)) }, label = if (f.bazaTuri == "kunlik") T("Kunlik stavka (so'm)") else T("Oklad (so'm/oy)"), singleLine = true)
            else QHint(T("Donabay: pul naryad orqali to'lanadi, tabel bilan takror to'lanmaydi."))
        }
        QSelect(f.grafik, listOf(5, 6), { "$it " + T("kunlik") }, { onChange(f.copy(grafik = it)) }, title = T("Ish grafigi"), fill = true)
        QSelect(f.sxemaId, listOf<Long?>(null) + d.sxemalar.filter { it.faol || it.id == f.sxemaId }.map { it.id }, { id -> d.sxemalar.firstOrNull { it.id == id }?.nom ?: T("— yo'q —") }, { onChange(f.copy(sxemaId = it)) }, title = T("KPI sxemasi"), placeholder = T("— yo'q —"), fill = true)
        QInput(f.qabulSana, { onChange(f.copy(qabulSana = it)) }, label = T("Qabul sanasi"), placeholder = "2026-01-31", singleLine = true)
        QInput(f.boshSana, { onChange(f.copy(boshSana = it)) }, label = T("Bo'shagan sanasi"), placeholder = "2026-01-31", singleLine = true)
        if (d.piiYopiq) QHint(T("Shaxsiy ma'lumotlar (PINFL, pasport, telefon) sizga yopiq."))
        else {
            QInput(f.pinfl, { onChange(f.copy(pinfl = it)) }, label = T("PINFL"), singleLine = true)
            QInput(f.pasport, { onChange(f.copy(pasport = it)) }, label = T("Pasport"), singleLine = true)
            QInput(f.telefon, { onChange(f.copy(telefon = it)) }, label = T("Telefon (+998…)"), singleLine = true)
            QInput(f.manzil, { onChange(f.copy(manzil = it)) }, label = T("Manzil"), singleLine = true)
        }
        if (!f.yangi && f.obyektlar.isNotEmpty()) QHint(T("Biriktirilgan obyektlar o'zgarishsiz saqlanadi (ularni saytda tahrirlang)."))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QPrimaryButton(onClick = onSave, enabled = f.toldirilgan && !band) { Text(if (band) T("Saqlanmoqda…") else T("Saqlash")) }
            QSecondaryButton(onClick = onCancel, enabled = !band) { Text(T("Bekor qilish")) }
        }
    }
}
