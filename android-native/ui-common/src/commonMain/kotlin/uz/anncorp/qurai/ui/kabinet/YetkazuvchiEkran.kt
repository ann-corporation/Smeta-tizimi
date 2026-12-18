package uz.anncorp.qurai.ui.kabinet

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QTabs
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.theme.Q

private enum class YTab(val nom: String) { Buyurtma("Menga kelgan buyurtmalar"), Sorov("So‘rovlar (tender)") }

private fun <T> KOut<List<T>>.okYokiBosh(): List<T> = if (this is KOut.Ok) v else emptyList()

/** «Yetkazuvchi: bugun» (saytdagi YetkazuvchiBugun + BuyurtmaKabinet): buyurtmalarni qabul/bajarish/tayyor/topshirdim, so'rovlarga taklif berish. */
@Composable
fun YetkazuvchiEkran(ctx: KabCtx) {
    val t = ctx.t
    var tab by remember { mutableStateOf(YTab.Buyurtma) }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        QTabs(YTab.values().toList(), tab, { t(it.nom) }, { tab = it })
        when (tab) {
            YTab.Buyurtma -> YBuyurtmalar(ctx)
            YTab.Sorov -> YSorovlar(ctx)
        }
    }
}

@Composable
private fun YSorovlar(ctx: KabCtx) {
    val t = ctx.t
    var tanlangan by remember { mutableStateOf<Long?>(null) }
    var yon by remember { mutableStateOf("menga") }
    val id = tanlangan
    if (id != null) { TenderTafsilotEkran(ctx, id, false) { tanlangan = null }; return }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        QTabs(listOf("menga", "ochiq"), yon, { if (it == "menga") t("Menga yuborilgan") else t("Ochiq tenderlar") }, { yon = it })
        QHint(t("Narx va muddatni kiritib taklif bering. Taklif muddat tugaguncha xaridorga ko‘rinmaydi."))
        TenderSahifalar(ctx, yon, null) { tanlangan = it }
    }
}

@Composable
private fun YBuyurtmalar(ctx: KabCtx) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    KYukla(ctx, "y-buyurtma", {
        val b = ctx.api.buyurtmalar("menga")
        if (b is KOut.Fail) b else KOut.Ok(Triple((b as KOut.Ok).v, ctx.api.aloqalarSavdo().okYokiBosh(), ctx.api.buyurtmaTolov().okYokiBosh()))
    }) { (royxat, aloqalar, tolov), reload ->
        var band by remember { mutableStateOf<Long?>(null) }
        var xabar by remember { mutableStateOf<Pair<Boolean, String>?>(null) }
        var olishId by remember { mutableStateOf<Long?>(null) }
        var manzil by remember { mutableStateOf("") }
        var ochiq by remember { mutableStateOf<Long?>(null) }
        var tarkib by remember { mutableStateOf<List<BQator>?>(null) }
        LaunchedEffect(ochiq) {
            tarkib = null
            val id = ochiq
            if (id != null) { val r = ctx.api.buyurtmaQatorlari(id); if (r is KOut.Ok) tarkib = r.v else { xabar = false to (r as KOut.Fail).kabMatn(t); ochiq = null } }
        }
        fun xaridorNomi(id: Long) = aloqalar.firstOrNull { it.qarshiKompaniyaId == id }?.qarshiNom ?: "#$id"
        fun qadam(b: BRoyxat, ga: String) {
            band = b.id; xabar = null
            scope.launch {
                when (val r = ctx.api.buyurtmaOtish(b.id, b.versiya, ga)) {
                    is KOut.Ok -> { xabar = true to t("Saqlandi"); olishId = null; reload() }
                    is KOut.Fail -> if (r.code == "OLISH_KERAK") { olishId = b.id; manzil = "" } else { xabar = false to r.kabMatn(t); if (r.kind == KFail.STALE) reload() }
                }
                band = null
            }
        }
        fun olishVaTayyor(b: BRoyxat) {
            band = b.id; xabar = null
            scope.launch {
                when (val o = ctx.api.buyurtmaOlish(b.id, b.versiya, manzil.trim())) {
                    is KOut.Fail -> { xabar = false to o.kabMatn(t); if (o.kind == KFail.STALE) reload() }
                    is KOut.Ok -> when (val r = ctx.api.buyurtmaOtish(b.id, o.v.versiya ?: (b.versiya + 1), "tayyor")) {
                        is KOut.Ok -> { xabar = true to t("Saqlandi"); olishId = null; reload() }
                        is KOut.Fail -> { xabar = false to r.kabMatn(t); reload() }
                    }
                }
                band = null
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (royxat.isEmpty()) QEmpty(t("Hozircha sizga buyurtma kelmagan."))
            royxat.forEach { b ->
                val q = BuyurtmaHolatlar.IJROCHI_QADAM[b.holat]
                val tl = tolov.firstOrNull { it.buyurtmaId == b.id }
                QPanel {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("#${b.id} · " + xaridorNomi(b.xaridorId), Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                        QChip(t(BuyurtmaHolatlar.NOMI[b.holat] ?: b.holat), tone = when (b.holat) { "rad", "nizo", "bekor" -> QTone.Danger; "qabul_qilindi_yakuniy" -> QTone.Ok; "yuborildi", "topshirildi" -> QTone.Warn; else -> QTone.Info })
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        QKv(t("Qatorlar"), b.qatorSoni.toString()); QKv(t("Summa (QQS siz)"), son(b.summaNdsSiz))
                    }
                    if (tl != null) QHint(
                        if (!tl.ruxsat) t("To‘lov: xaridor ko‘rsatmagan")
                        else when (tl.tolovHolati) { "tolangan" -> t("To‘langan"); "qisman" -> t("Qisman to‘langan"); "tolanmagan" -> t("To‘lanmagan"); else -> t("To‘lov: ma’lumot yo‘q") },
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        QButton(if (ochiq == b.id) t("Yashirish") else t("Tarkibi"), { ochiq = if (ochiq == b.id) null else b.id }, kind = QButtonKind.Ghost)
                        if (q != null) {
                            if (b.holat == "yuborildi") QButton(t("Rad etish"), { qadam(b, "rad") }, kind = QButtonKind.Ghost, enabled = band == null)
                            QButton(t(q.second), { qadam(b, q.first) }, kind = QButtonKind.Primary, loading = band == b.id, enabled = band == null)
                        } else if (b.holat == "topshirildi") QHint(t("Xaridor qabul qilishini kutmoqda"))
                    }
                    if (olishId == b.id) {
                        QInput(manzil, { manzil = it }, Modifier.fillMaxWidth(), label = t("Qayerdan olib ketiladi (ombor, manzil)"))
                        QButton(t("Saqlash va tayyor"), { olishVaTayyor(b) }, kind = QButtonKind.Primary, enabled = manzil.isNotBlank() && band == null, loading = band == b.id)
                    }
                    if (ochiq == b.id) {
                        val tk = tarkib
                        if (tk == null) QHint(t("Yuklanmoqda…")) else tk.forEach { x ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(x.nom, Modifier.weight(1f), style = Q.type.bodySmall, color = Q.colors.text)
                                Text(son(x.miqdor) + " " + x.birlik, style = Q.type.bodySmall, color = Q.colors.textDim)
                            }
                        }
                    }
                }
            }
            xabar?.let { (ok, m) -> QNote(m, tone = if (ok) QTone.Ok else QTone.Danger) }
        }
    }
}
