package uz.anncorp.qurai.ui.asbob

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QCol
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QFilterBar
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QSearchField
import uz.anncorp.qurai.ui.components.QSectionLabel
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.components.QTable
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.hujjat.ddmmyyyy
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.kabinet.kbHajm
import uz.anncorp.qurai.ui.theme.Q

private val KORINISH = mapOf(
    ChKorinish.JORIY to "Joriy", ChKorinish.ESKIRGAN to "Eskirgan", ChKorinish.RUXSATSIZ to "Qoralama (ruxsatsiz)", ChKorinish.BEKOR to "Bekor qilingan",
)
private val TAQDIM = mapOf(
    "yuborilgan" to "Yuborildi — javob kutilmoqda", "ko_rilmoqda" to "Ko‘rib chiqilmoqda", "qabul" to "Qabul qilindi", "rad" to "Rad etildi",
    "tuzatish" to "Tuzatish so‘ralgan", "qaytarilgan" to "Qaytarib olindi",
)
private val TAKLIF_TURI = mapOf("qoshimcha" to "Qo‘shimcha ish", "zamena" to "Zamena (almashtirish)", "olib_tashlash" to "Olib tashlash", "hajm" to "Hajm o‘zgarishi")
private val TAKLIF_HOLATI = mapOf("yangi" to "Kutilmoqda", "ozgarishga" to "Smeta o‘zgarishiga aylandi", "rad" to "Rad etildi")

private fun bosqichNomi(b: String, t: (String) -> String): String = when (b) { "RD" -> t("RD — ishchi hujjat"); "PD" -> t("PD — loyiha hujjati"); else -> b }
private fun kun(iso: String?): String = ddmmyyyy(iso) ?: "—"

/** Sheet 2 before sheet 10. */
private fun raqamliKalit(s: String): String = Regex("[0-9]+").replace(s) { it.value.padStart(8, '0') }

private fun holatMatni(v: ChVaraq, t: (String) -> String): String {
    val j = chJoriy(v)
    return if (j != null) t("Joriy") + ": rev. " + j.raqam else if (chSizdan(v)) t("Ishga ruxsatingiz kutilmoqda") else t("Hali chiqarilmagan")
}

/** Who allowed the revision for work: the stamp for the recipient, the customer's approval for the owner; null = no such record. */
private fun ruxsatMatni(r: ChRevizya, t: (String) -> String): String? {
    val z = r.zanjir
    return when {
        r.ruxsat != null -> t("Ishga ruxsat: {kim}, {sana}").replace("{kim}", r.ruxsat.kompaniya ?: "—").replace("{sana}", kun(r.ruxsat.vaqt))
        z != null && z.holat == "qabul" ->
            t("Ishga ruxsat berildi: {kim}, {sana}").replace("{kim}", listOfNotNull(z.buyurtmachi, z.kim).joinToString(" · ").ifBlank { "—" }).replace("{sana}", kun(z.vaqt))
        else -> null
    }
}

/** Where a revision sent to the customer is now (site `ZanjirIzoh`). */
private fun zanjirMatni(z: ChZanjir, t: (String) -> String): String {
    val kim = z.pudratchilar.joinToString(", ") { it.first ?: "—" }.ifBlank { "—" }
    val matn = when {
        z.holat == "tuzatish" || z.holat == "rad" -> "{bm} qaytardi: {izoh}. Pudratchiga yetmadi — yangi revizya chiqaring."
        z.holat == "qaytarilgan" -> "So‘rov qaytarib olingan — pudratchiga yetmadi."
        z.holat == "ko_rilmoqda" -> "{bm} ko‘rib chiqmoqda. Pudratchiga hali ko‘rinmaydi: {kim}"
        z.holat != "qabul" -> "{bm} javobi kutilmoqda. Pudratchiga hali ko‘rinmaydi: {kim}"
        z.pudratchilar.isEmpty() || z.pudratchilar.any { it.second == null } -> "Pudratchiga yetmadi (aloqa faol emas): {kim}"
        z.pudratchilar.any { it.second != "yuborilgan" && it.second != "qaytarilgan" } -> "Pudratchi ko‘rdi: {kim}"
        else -> "Pudratchiga yetdi: {kim}"
    }
    return t(matn).replace("{bm}", z.buyurtmachi ?: "—").replace("{izoh}", z.izoh ?: "—").replace("{kim}", kim)
}

/** «Chizmalar»: the register of sheets with their revisions, read only. Files, acceptance and new revisions stay on the site. */
@Composable
fun ChizmaEkran(ctx: AsbobCtx) {
    val t = ctx.t
    val api = remember(ctx.tr, ctx.kompaniyaId) { ChizmaApi(ctx.tr, ctx.kompaniyaId) }
    var obyekt by remember(ctx.kompaniyaId) { mutableStateOf(ctx.obyektId) }
    var nomlar by remember(ctx.kompaniyaId) { mutableStateOf(ctx.obyektlar.associate { it.id to it.nom }) }
    Column(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        val obyektlar: List<Long?> = listOf<Long?>(null) + nomlar.keys
        QSelect(
            obyekt, obyektlar, { id -> if (id == null) t("Barcha obyektlar") else nomlar[id] ?: "#$id" }, { obyekt = it }, Modifier.fillMaxWidth(),
            placeholder = t("Barcha obyektlar"), title = t("Obyekt"), fill = !ctx.keng, minWidth = 240,
        )
        AYukla(ctx, "chizma" to obyekt, { api.reestr(obyekt) }) { reestr, _ ->
            // A sheet can belong to an object of another company: such objects get into the filter from the answer, as on the site.
            LaunchedEffect(reestr) { nomlar = nomlar + reestr.varaqlar.mapNotNull { v -> v.obyektId?.takeIf { it !in nomlar }?.let { it to (v.obyektNom ?: "#$it") } } }
            Reestr(ctx, api, reestr, obyekt == null, Modifier.weight(1f).fillMaxWidth())
        }
    }
}

@Composable
private fun Reestr(ctx: AsbobCtx, api: ChizmaApi, reestr: ChReestr, hammaObyekt: Boolean, modifier: Modifier) {
    val t = ctx.t
    var qidiruv by remember { mutableStateOf("") }
    var filtr by remember { mutableStateOf(ChFiltr.HAMMASI) }
    var tanlangan by remember(reestr) { mutableStateOf<Long?>(null) }
    val boglar = reestr.boglar
    val kalit = ajKalit(qidiruv)
    val royxat = remember(reestr, filtr, kalit) {
        chFiltrla(reestr.varaqlar, filtr, boglar.orEmpty())
            .filter { v -> kalit.isEmpty() || kalit in ajKalit(listOfNotNull(v.belgi, v.nom, v.obyektNom, v.egasiNom).joinToString(" ")) }
            .sortedWith(compareBy<ChVaraq>({ it.obyektNom ?: "" }, { it.bosqich }, { it.marka }, { raqamliKalit(it.varaq) }))
    }
    val varaq = reestr.varaqlar.firstOrNull { it.id == tanlangan }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (varaq != null && !ctx.keng) {
            QButton(t("Orqaga"), { tanlangan = null }, kind = QButtonKind.Ghost, icon = QIcons.ArrowLeft)
            VaraqTafsiloti(ctx, api, varaq, boglar, Modifier.weight(1f).fillMaxWidth())
        } else {
            QSearchField(qidiruv, { qidiruv = it }, Modifier.fillMaxWidth(), placeholder = t("Marka, varaq yoki nom bo‘yicha qidirish"))
            // Without the links the «outdated» filter cannot be counted, so it is not offered.
            QFilterBar(ChFiltr.values().filter { it != ChFiltr.ESKIRGAN || boglar != null }, filtr, { t(it.nom) }, { filtr = it })
            if (boglar == null) QHint(t("Bog‘langan ishlar ro‘yxati o‘qilmadi."))
            if (hammaObyekt && reestr.varaqlar.size >= CH_CHEGARA) QNote(t("Birinchi 400 ta varaq ko‘rsatildi: qolganini ko‘rish uchun obyektni tanlang."), tone = QTone.Warn)
            if (ctx.keng) Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Jadval(ctx, royxat, tanlangan, Modifier.weight(1.5f).fillMaxHeight()) { tanlangan = if (tanlangan == it) null else it }
                if (varaq != null) VaraqTafsiloti(ctx, api, varaq, boglar, Modifier.weight(1f).fillMaxHeight())
            } else TelefonRoyxati(ctx, royxat, Modifier.weight(1f).fillMaxWidth()) { tanlangan = it }
        }
        ctx.openWeb?.let { och -> QButton(t("Faylni ochish, qabul qilish, yangi revizya — saytda"), { och("chizmalar") }, kind = QButtonKind.Ghost) }
    }
}

@Composable
private fun Jadval(ctx: AsbobCtx, royxat: List<ChVaraq>, tanlangan: Long?, modifier: Modifier, onTanla: (Long) -> Unit) {
    val t = ctx.t
    val ustunlar = listOf<QCol<ChVaraq>>(
        QCol(t("Obyekt"), 180.dp, sort = { it.obyektNom }) { it.obyektNom ?: "—" },
        QCol(t("Bosqich"), 80.dp, sort = { it.bosqich }) { it.bosqich },
        QCol(t("Marka"), 70.dp, sort = { it.marka }) { it.marka },
        QCol(t("Varaq"), 70.dp, sort = { raqamliKalit(it.varaq) }) { it.varaq },
        QCol(t("Nomi"), 220.dp, sort = { it.nom }) { it.nom ?: "—" },
        QCol(t("Joriy"), 80.dp, sort = { chJoriy(it)?.raqam }) { v -> chJoriy(v)?.let { "rev. ${it.raqam}" } ?: "—" },
        QCol(t("Holat"), 260.dp) { v -> chJoriy(v)?.let { ruxsatMatni(it, t) ?: kun(it.ruxsatVaqti) } ?: holatMatni(v, t) },
        QCol(t("Tashkilot"), 160.dp, sort = { it.egasiNom }) { it.egasiNom ?: "—" },
    )
    QTable(royxat, ustunlar, modifier, key = { it.id }, onClick = { onTanla(it.id) }, selected = { it.id == tanlangan }, empty = t("Chizma yo‘q"))
}

@Composable
private fun TelefonRoyxati(ctx: AsbobCtx, royxat: List<ChVaraq>, modifier: Modifier, onTanla: (Long) -> Unit) {
    val t = ctx.t
    if (royxat.isEmpty()) { QEmpty(t("Chizma yo‘q"), modifier); return }
    val guruhlar = remember(royxat) { royxat.groupBy { Triple(it.obyektNom ?: "—", it.bosqich, it.marka) } }
    LazyColumn(modifier) {
        guruhlar.forEach { (g, varaqlar) ->
            item(key = "${g.first}|${g.second}|${g.third}") {
                QSectionLabel(listOf(g.first, bosqichNomi(g.second, t), g.third).joinToString(" · "), Modifier.padding(top = 10.dp, bottom = 4.dp))
            }
            items(varaqlar, key = { it.id }) { v ->
                QListRow(
                    listOfNotNull(v.belgi, v.nom).joinToString(" · "), sub = listOfNotNull(holatMatni(v, t), v.egasiNom?.takeIf { !v.egasi }).joinToString(" · "),
                    trailing = {
                        if (chJoriy(v) != null) QChip(t("Joriy"), tone = QTone.Ok) else if (chSizdan(v)) QChip(t("Kutilmoqda"), tone = QTone.Warn) else QChip(t("Qoralama"))
                    },
                    onClick = { onTanla(v.id) },
                )
            }
        }
    }
}

@Composable
private fun VaraqTafsiloti(ctx: AsbobCtx, api: ChizmaApi, v: ChVaraq, boglar: List<ChBog>?, modifier: Modifier) {
    val t = ctx.t
    Column(modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(listOfNotNull(v.belgi, v.nom).joinToString(" · "), style = Q.type.titleMedium, color = Q.colors.text)
        QHint(listOfNotNull(v.obyektNom, bosqichNomi(v.bosqich, t), v.egasiNom).joinToString(" · "))
        QHint(holatMatni(v, t))
        if (v.revizyalar.isEmpty()) QEmpty(t("Hali chiqarilmagan"))
        // The newest revision first: that is the one people look for on a phone.
        v.revizyalar.sortedByDescending { it.raqam }.forEach { r -> RevizyaKartasi(ctx, api, v, r) }
        val mening = boglar.orEmpty().filter { it.varaqId == v.id }
        if (mening.isNotEmpty()) QPanel {
            Text(t("Bu chizmaga tayangan ishlar"), style = Q.type.titleSmall, color = Q.colors.text)
            mening.forEach { b ->
                val nom = if (b.qatorNom != null || b.qatorKod != null) listOfNotNull(b.qatorKod, b.qatorNom).joinToString(" ") else "АОСР № " + (b.aosrRaqam ?: "—")
                QHint(nom + " · rev. " + b.ishlatilgan)
                if (b.eskirgan) QNote(t("Eskirgan: joriy") + " rev. " + b.joriy, tone = QTone.Warn)
            }
        }
    }
}

@Composable
private fun RevizyaKartasi(ctx: AsbobCtx, api: ChizmaApi, v: ChVaraq, r: ChRevizya) {
    val t = ctx.t
    var taklifOchiq by remember(r.id) { mutableStateOf(false) }
    val korinish = chKorinish(v, r)
    val kutmoqda = r.holat == "ruxsat" && !chAmaldami(r, v.egasi)
    val javob = if (v.egasi) r.zanjir?.holat else r.taqdimHolat
    QPanel {
        Text("rev. " + r.raqam + (r.ruxsatVaqti?.let { " · " + kun(it) } ?: ""), style = Q.type.titleSmall, color = Q.colors.text)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            if (kutmoqda) QChip(t(if (javob == "tuzatish" || javob == "rad") "Buyurtmachi qaytardi" else "Buyurtmachi tasdig‘i kutilmoqda"), tone = QTone.Warn)
            else QChip(t(KORINISH.getValue(korinish)), tone = when (korinish) { ChKorinish.JORIY -> QTone.Ok; ChKorinish.ESKIRGAN -> QTone.Warn; else -> QTone.Neutral })
            if (r.taqdimHolat != null && !kutmoqda && r.zanjir == null) QChip(t(TAQDIM[r.taqdimHolat] ?: r.taqdimHolat), tone = QTone.Info)
        }
        if (korinish == ChKorinish.ESKIRGAN) QHint(t("Almashtirilgan: amaldagisi") + " rev. " + (chJoriy(v)?.raqam ?: "—"))
        ruxsatMatni(r, t)?.let { QNote(it, tone = QTone.Ok) }
        if (r.zanjir != null && r.holat != "bekor") QHint(zanjirMatni(r.zanjir, t))
        r.ozgarish?.let { QKv(t("Nima o‘zgardi"), it) }
        r.taasir?.let { QKv(t("Smetaga ta’siri"), it) }
        r.qarorIzoh?.let { QKv(t("Qaror izohi"), it) }
        QKv(t("Fayl"), r.fayl ?: r.documentId?.let { "#$it" } ?: "—")
        if (r.taklifSoni > 0) {
            QButton(t("Smeta takliflari") + " (" + r.taklifSoni + ")", { taklifOchiq = !taklifOchiq }, kind = QButtonKind.Ghost)
            if (taklifOchiq) AYukla(ctx, r.id, { api.takliflar(r.id) }) { takliflar, _ ->
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (takliflar.isEmpty()) QHint(t("Smeta o‘zgarish takliflari yo‘q"))
                    takliflar.forEach { k ->
                        QHint(
                            listOfNotNull(
                                t(TAKLIF_TURI[k.tur] ?: k.tur) + ": " + k.nom, k.hajm?.let { h -> kbHajm(h) + (k.birlik?.let { " $it" } ?: "") }, k.izoh,
                                t(TAKLIF_HOLATI[k.holat] ?: k.holat), k.ptoIzoh,
                            ).joinToString(" · "),
                        )
                    }
                }
            }
        }
    }
}
