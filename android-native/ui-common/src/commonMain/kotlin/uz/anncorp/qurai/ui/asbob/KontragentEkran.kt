package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTable
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.menyu.QBand

private val KG_ROL = linkedMapOf(
    "buyurtmachi" to "Buyurtmachi", "pudratchi" to "Bosh pudratchi", "subpudratchi" to "Subpudratchi", "loyihachi" to "Loyihachi", "taminotchi" to "Ta’minotchi", "laboratoriya" to "Laboratoriya",
)
private val KG_ALOQA = mapOf(
    "taklif" to "Taklif (javob kutilmoqda)", "faol" to "Faol", "toxtatilgan" to "To‘xtatilgan", "yopilgan" to "Yopilgan", "rad" to "Rad etilgan", "bekor" to "Bekor qilingan",
)
private const val KG_ROLSIZ = "-"
private const val KG_ROYXAT = "Kontragentlar"
private const val KG_TOMONLAR = "Platformadagi tomonlar"

private fun kgAloqaTon(holat: String): QTone = when (holat) { "faol" -> QTone.Ok; "taklif", "toxtatilgan" -> QTone.Warn; "rad" -> QTone.Danger; else -> QTone.Neutral }

/** The company's counterparties (with adding and editing) and the companies linked with it on the platform (read). */
@Composable
fun KontragentEkran(ctx: AsbobCtx) {
    val api = remember(ctx) { KontragentApi(ctx.tr, ctx.kompaniyaId) }
    var bolim by remember { mutableStateOf(KG_ROYXAT) }
    ASahifa {
        QTabs(listOf(KG_ROYXAT, KG_TOMONLAR), bolim, { ctx.t(it) }, { bolim = it })
        if (bolim == KG_ROYXAT) {
            AYukla(ctx, "kg-royxat" to ctx.kompaniyaId, { api.royxat() }) { x, yangila -> KgRoyxat(ctx, api, x, yangila) }
            MoliyaSaytda(ctx, "Korzinkaga yuborish, xatlar, loyiha ishtirokchilari va uy sotish xaridorlari — saytda.", "kontragentlar")
        } else {
            AYukla(ctx, "kg-aloqa" to ctx.kompaniyaId, { api.aloqalar() }) { x, _ -> KgAloqalar(ctx, x) }
            MoliyaSaytda(ctx, "Yangi aloqa o‘rnatish, taklifga javob va ruxsat berish — saytda.", "kontragentlar?tab=aloqa")
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun KgRoyxat(ctx: AsbobCtx, api: KontragentApi, royxat: List<KgKontragent>, yangila: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { AAmal() }
    var rol by remember { mutableStateOf<String?>(null) }
    var qidiruv by remember { mutableStateOf("") }
    var ochiq by remember { mutableStateOf<KgKontragent?>(null) }
    var forma by remember { mutableStateOf<KgForma?>(null) }
    var tahrir by remember { mutableStateOf(false) }
    fun rolNomi(k: String?) = if (k == null) t("Rol ko‘rsatilmagan") else t(KG_ROL[k] ?: k)
    // The server finds the record to change by its STIR, so one without a STIR can only be added, not edited.
    fun tahrirla(k: KgKontragent) { ochiq = null; amal.xabar = null; tahrir = true; forma = KontragentApi.forma(k) }

    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QSelect(
            rol, listOf<String?>(null) + KG_ROL.keys + KG_ROLSIZ,
            { r -> if (r == null) t("Barcha rollar") + " · " + royxat.size else if (r == KG_ROLSIZ) rolNomi(null) + " · " + royxat.count { it.mavqe == null } else rolNomi(r) + " · " + royxat.count { it.mavqe == r } },
            { rol = it }, placeholder = t("Barcha rollar") + " · " + royxat.size,
        )
        QButton(t("Yangi kontragent qo‘shish"), { amal.xabar = null; tahrir = false; forma = KgForma() }, kind = QButtonKind.Primary)
    }
    QSearchField(qidiruv, { qidiruv = it }, placeholder = t("Nom yoki STIR bo‘yicha qidirish"))
    if (forma == null) AAmalXabar(amal)
    val korinadi = remember(royxat, rol, qidiruv) {
        val q = moliyaKalit(qidiruv)
        royxat.filter { k -> (rol == null || k.mavqe == rol || (rol == KG_ROLSIZ && k.mavqe == null)) && (q.isEmpty() || q in moliyaKalit(k.nom) || q in k.inn.orEmpty()) }
    }
    if (korinadi.isEmpty()) QEmpty(t(if (royxat.isEmpty()) "Hozircha hech qanday kontragent qo‘shilmagan." else "Filtrga mos qator yo‘q."))
    else if (ctx.keng) QTable(
        korinadi.take(MOLIYA_CHEGARA),
        listOf<QCol<KgKontragent>>(
            QCol(t("Kompaniya"), 320.dp, sort = { it.nom }) { it.nom },
            QCol(t("STIR (INN)"), 120.dp, mono = true) { it.inn ?: "—" },
            QCol(t("MFO"), 80.dp, mono = true) { it.mfo ?: "—" },
            QCol(t("Roli"), 150.dp, sort = { it.mavqe }) { rolNomi(it.mavqe) },
            QCol(t("Rahbar F.I.O"), 220.dp) { it.rahbar ?: "—" },
            QCol("QQS", 160.dp) { t(kgQqs(it.qqs)) },
        ),
        Modifier.height(480.dp), key = { it.id }, onClick = { ochiq = it },
        menyu = { k -> if (k.inn == null) emptyList() else listOf(QBand(t("Tahrirlash")) { tahrirla(k) }) },
    )
    else korinadi.take(MOLIYA_CHEGARA).forEach { k ->
        QListRow(k.nom, sub = listOfNotNull(k.inn?.let { "STIR $it" }, k.rahbar).joinToString(" · ").ifBlank { null }, trailing = { QChip(rolNomi(k.mavqe)) }, onClick = { ochiq = k })
    }
    MoliyaYana(ctx, korinadi.size)

    ochiq?.let { k ->
        MoliyaTafsilot(ctx, k.nom, { ochiq = null }) {
            MoliyaRaqamlar(t("Roli") to rolNomi(k.mavqe), t("STIR (INN)") to (k.inn ?: "—"), "QQS" to t(kgQqs(k.qqs)))
            QKv(t("Rahbar F.I.O"), k.rahbar ?: "—")
            QKv(t("Yuridik manzil"), k.manzil ?: "—")
            MoliyaRaqamlar(t("Hisob raqami") to (k.hisobRaqam ?: "—"), t("MFO kodi") to (k.mfo ?: "—"))
            if (k.inn != null) QButton(t("Tahrirlash"), { tahrirla(k) }) else QHint(t("STIR yozilmagan yozuvni bu yerda o‘zgartirib bo‘lmaydi: server yozuvni STIR bo‘yicha topadi."))
        }
    }
    forma?.let { f ->
        KgFormaOyna(ctx, f, tahrir, royxat, amal, { forma = it }, { forma = null }) {
            amal.bajar<Unit>(scope, ctx, "Kontragent bazaga saqlandi!", {
                // Without a STIR a repeated save would add a second record, so an unknown outcome is said plainly.
                api.saqla(f).let { r ->
                    if (r is KOut.Fail && r.kind == KFail.OFFLINE && f.inn.isEmpty()) KOut.Fail(KFail.OTHER, r.code, t("Tarmoq uzildi: yozilgani noma’lum. Avval ro‘yxatni tekshiring, keyin qayta saqlang.")) else r
                }
            }) { forma = null; yangila() }
        }
    }
}

private fun kgQqs(q: Boolean?): String = if (q == null) "QQS holati noma’lum" else if (q) "QQS to‘lovchi" else "QQS siz"

/** The site's form: nine-digit STIR fills the empty fields from the company's own list. */
@Composable
private fun KgFormaOyna(ctx: AsbobCtx, f: KgForma, tahrir: Boolean, royxat: List<KgKontragent>, amal: AAmal, onForma: (KgForma) -> Unit, onYop: () -> Unit, onSaqla: () -> Unit) {
    val t = ctx.t
    val raqam = KeyboardOptions(keyboardType = KeyboardType.Number)
    val mavjud = if (f.inn.length == 9) royxat.firstOrNull { it.inn?.trim() == f.inn } else null
    QDialog(
        t(if (tahrir) "Kontragentni tahrirlash" else "Yangi kontragent qo‘shish"), { if (!amal.band) onYop() }, confirm = t("Saqlash"), onConfirm = onSaqla, dismissText = t("Bekor qilish"),
        confirmEnabled = f.nom.isNotBlank() && f.innYaroqli && !amal.band,
    ) {
        Column(Modifier.heightIn(max = 460.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            QInput(
                f.inn, { x ->
                    val inn = x.filter { it in '0'..'9' }.take(9)
                    onForma(KontragentApi.toldir(f.copy(inn = inn), if (inn.length == 9) royxat.firstOrNull { it.inn?.trim() == inn } else null))
                },
                label = t("STIR (INN)"), placeholder = t("9 xonali raqam"), enabled = !tahrir, keyboardOptions = raqam,
            )
            if (!tahrir && mavjud != null) QNote(t("Bu STIR ro‘yxatda bor: saqlansa, o‘sha yozuv yangilanadi."))
            QInput(f.nom, { onForma(f.copy(nom = it.take(300))) }, label = t("Kompaniya to‘liq nomi"))
            if (!tahrir && mavjud == null && f.nom.isNotBlank() && royxat.any { it.nom.trim().equals(f.nom.trim(), ignoreCase = true) }) QNote(t("Shu nomli kontragent ro‘yxatda allaqachon bor."), tone = QTone.Warn)
            QSelect(f.mavqe, (if (f.mavqe.isEmpty()) listOf("") else emptyList()) + KG_ROL.keys, { t(if (it.isEmpty()) "Rol ko‘rsatilmagan" else KG_ROL[it] ?: it) }, { onForma(f.copy(mavqe = it)) }, title = t("Roli"))
            QInput(f.rahbar, { onForma(f.copy(rahbar = it.take(200))) }, label = t("Rahbar F.I.O"))
            QInput(f.manzil, { onForma(f.copy(manzil = it.take(500))) }, label = t("Yuridik manzil"))
            QInput(f.hisobRaqam, { x -> onForma(f.copy(hisobRaqam = x.filter { it in '0'..'9' }.take(20))) }, label = t("Hisob raqami"), keyboardOptions = raqam)
            QInput(f.mfo, { x -> onForma(f.copy(mfo = x.filter { it in '0'..'9' }.take(5))) }, label = t("MFO kodi"), keyboardOptions = raqam)
            QSelect(f.qqs, listOf<Boolean?>(true, false), { t(kgQqs(it)) }, { onForma(f.copy(qqs = it)) }, title = "QQS", placeholder = t(kgQqs(null)))
            AAmalXabar(amal)
        }
    }
}

@Composable
private fun KgAloqalar(ctx: AsbobCtx, aloqalar: List<KgAloqa>) {
    val t = ctx.t
    var ochiq by remember { mutableStateOf<KgAloqa?>(null) }
    fun rol(r: String?): String = when (r?.trim()?.lowercase()) { null, "" -> "—"; "bosh_pudratchi" -> t("Bosh pudratchi"); "texnika_ijarachi" -> t("Texnika ijarachisi"); else -> r.orEmpty() }
    val kelgan = aloqalar.count { it.holat == "taklif" && !it.menTaklifQildim && !it.kodKutilmoqda }
    if (kelgan > 0) QNote(t("Sizga kelgan takliflar") + ": " + kelgan, tone = QTone.Warn)
    if (aloqalar.isEmpty()) { QEmpty(t("Hali boshqa kompaniya bilan aloqa yo‘q.")); return }
    if (ctx.keng) QTable(
        aloqalar.take(MOLIYA_CHEGARA),
        listOf<QCol<KgAloqa>>(
            QCol(t("Qarshi tomon"), 300.dp, sort = { it.qarshiNom }) { it.qarshiNom },
            QCol(t("STIR (INN)"), 120.dp, mono = true) { it.qarshiInn ?: "—" },
            QCol(t("Rollar (men → u)"), 240.dp) { rol(it.menRol) + " → " + rol(it.qarshiRol) },
            QCol(t("Holat"), 200.dp, sort = { it.holat }) { t(KG_ALOQA[it.holat] ?: it.holat) },
            QCol(t("Bergan / olgan ruxsat"), 170.dp, numeric = true) { (it.bergan?.toString() ?: "—") + " / " + (it.olgan?.toString() ?: "—") },
            QCol(t("Ochiq hujjat (kelgan / yuborilgan)"), 230.dp, numeric = true) { (it.kelganOchiq?.toString() ?: "—") + " / " + (it.yuborilganOchiq?.toString() ?: "—") },
        ),
        Modifier.height(480.dp), key = { it.id }, onClick = { ochiq = it },
    )
    else aloqalar.take(MOLIYA_CHEGARA).forEach { a ->
        QListRow(a.qarshiNom, sub = rol(a.menRol) + " → " + rol(a.qarshiRol), trailing = { QChip(t(KG_ALOQA[a.holat] ?: a.holat), tone = kgAloqaTon(a.holat)) }, onClick = { ochiq = a })
    }
    MoliyaYana(ctx, aloqalar.size)
    ochiq?.let { a ->
        MoliyaTafsilot(ctx, a.qarshiNom, { ochiq = null }) {
            MoliyaRaqamlar(t("Holat") to t(KG_ALOQA[a.holat] ?: a.holat), t("STIR (INN)") to (a.qarshiInn ?: "—"), t("Aloqa turi") to (a.turi ?: "—"))
            if (a.kodKutilmoqda) QNote(t("kod qabul qilinishi kutilmoqda"), tone = QTone.Warn)
            MoliyaRaqamlar(t("Mening rolim") to rol(a.menRol), t("Qarshi tomon roli") to rol(a.qarshiRol))
            MoliyaRaqamlar(t("Taklif yuborildi") to moliyaSana(a.taklifVaqti), t("Javob sanasi") to moliyaSana(a.javobVaqti))
            MoliyaRaqamlar(t("Men bergan ruxsatlar") to (a.bergan?.toString() ?: "—"), t("Menga ochilgan ruxsatlar") to (a.olgan?.toString() ?: "—"))
            MoliyaRaqamlar(t("Ochiq hujjat (kelgan / yuborilgan)") to (a.kelganOchiq?.toString() ?: "—") + " / " + (a.yuborilganOchiq?.toString() ?: "—"))
            a.yopishSababi?.takeIf { it.isNotBlank() }?.let { QKv(t("Yopish sababi"), it) }
            a.izoh?.takeIf { it.isNotBlank() }?.let { QKv(t("Izoh"), it) }
        }
    }
}
