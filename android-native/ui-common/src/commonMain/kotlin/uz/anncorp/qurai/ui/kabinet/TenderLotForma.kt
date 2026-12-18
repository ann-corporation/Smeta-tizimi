package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDateField
import uz.anncorp.qurai.ui.components.QFilterBar
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QSelect
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.theme.Q

val LOT_TURLARI = listOf("material", "subpudrat", "texnika_ijara")

/**
 * «Yangi tender lot» (saytdagi TenderOchiqBoshqaruv.Yangi, smeta rejimi): obyekt -> smeta BO'LIMI (daraxtdagi `rz`), tur, doira, muddat, nom.
 * Lotga smetadan faqat nom/birlik/HAJM olinadi (server shakllantiradi) — narx ko'rsatilmaydi.
 */
@Composable
internal fun LotForma(ctx: KabCtx, orqaga: () -> Unit, saqlandi: (Long) -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    var tur by remember { mutableStateOf("material") }
    var doira by remember { mutableStateOf("ochiq") }
    var muddat by remember { mutableStateOf("") }
    var nom by remember { mutableStateOf("") }
    var izoh by remember { mutableStateOf("") }
    var korsat by remember { mutableStateOf(false) }
    var op by remember { mutableStateOf(ctx.newOp()) }
    val muddatIsoVal = muddatIso(muddat)
    KYukla(ctx, "lot-obyekt", { ctx.api.obyektlarSavdo() }) { obyektlar, _ ->
        var obyekt by remember(obyektlar) { mutableStateOf(obyektlar.firstOrNull()) }
        var bolimlar by remember(obyekt?.id) { mutableStateOf<List<DaraxtBolim>?>(null) }
        var bolim by remember(obyekt?.id) { mutableStateOf<DaraxtBolim?>(null) }
        var bolimXato by remember(obyekt?.id) { mutableStateOf<String?>(null) }
        LaunchedEffect(obyekt?.id) {
            val id = obyekt?.id ?: return@LaunchedEffect
            when (val r = ctx.api.daraxtBolimlar(id)) { is KOut.Ok -> bolimlar = r.v; is KOut.Fail -> { bolimlar = emptyList(); bolimXato = r.kabMatn(t) } }
        }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            QButton(t("Ro‘yxatga"), orqaga, kind = QButtonKind.Ghost)
            Text(t("Yangi tender lot"), style = Q.type.titleMedium, color = Q.colors.text)
            QHint(t("Smeta bo‘limidan lotga faqat nom, birlik va HAJM olinadi — smeta narxi va ustama boshqalarga ko‘rinmaydi. Kompaniya nomi sukut bo‘yicha yashirin."))
            QFilterBar(LOT_TURLARI, tur, { t(if (it == "material") "Material" else if (it == "subpudrat") "Ish / subpudrat" else "Texnika ijarasi") }, { tur = it })
            QFilterBar(listOf("ochiq", "taklif"), doira, { t(if (it == "ochiq") "Ochiq (hamma ko‘radi)" else "Faqat taklif qilinganlar") }, { doira = it })
            QInput(nom, { nom = it }, Modifier.fillMaxWidth(), label = t("Lot nomi"))
            QSelect(obyekt, obyektlar, { it.nom }, { obyekt = it }, title = t("Obyekt (smeta bo‘limi uchun)"), fill = true)
            QSelect(bolim, bolimlar.orEmpty(), { bolimMatni(it) }, { bolim = it; nom = lotNomiBolimdan(nom, it) }, title = t("Smeta bo‘limi"), enabled = bolimlar != null,
                placeholder = if (bolimlar == null) t("Yuklanmoqda…") else t("Butun obyekt (barcha bo‘limlar)"), fill = true)
            if (bolim != null) QButton(t("Butun obyekt (barcha bo‘limlar)"), { bolim = null }, kind = QButtonKind.Ghost)
            bolimXato?.let { QHint(it) }
            QDateField(muddat.ifBlank { null }, { muddat = it }, label = t("Taklif qabul qilish muddati"))
            QInput(izoh, { izoh = it }, Modifier.fillMaxWidth(), label = t("Izoh (ixtiyoriy)"), singleLine = false, minLines = 2)
            KBelgi(t("Ochiq sahifada kompaniyam nomini ko‘rsatish"), korsat) { korsat = it }
            QButton(t("Lot yaratish"), {
                amal.bajar(scope, ctx, "Lot qoralama sifatida yaratildi. Tasdiqlab e’lon qiling.", {
                    val r = ctx.api.lotSmetadan(obyekt!!.id, bolim?.id, tur, doira, muddatIsoVal!!, nom.trim(), izoh, op)
                    if (r is KOut.Ok && korsat) r.v.id?.let { ctx.api.korsatish(it, true) }
                    r
                }, { r -> op = ctx.newOp(); r.id?.let(saqlandi) })
            }, kind = QButtonKind.Primary, enabled = obyekt != null && muddatIsoVal != null && nom.trim().length > 1, loading = amal.busy)
            KAmalXabar(amal)
        }
    }
}
