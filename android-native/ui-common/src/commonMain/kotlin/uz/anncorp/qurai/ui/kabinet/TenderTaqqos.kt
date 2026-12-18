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
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QChip
import uz.anncorp.qurai.ui.components.QEmpty
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QKv
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QPanel
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.theme.Q

/** Server tafsilotini taqqoslash kutubxonasi turlariga o'tkazadi (saytdagi `tafsilotTaqqoslashga`): narxsiz qator taklifda yo'q, faqat berilgan/faol/g'olib/yutqazgan takliflar. */
fun tafsilotTaqqoslashga(td: TTafsilot): Pair<List<TaqQator>, List<TaqTaklif>> {
    val qatorlar = td.qatorlar.map { TaqQator(it.id, it.qatorNo, it.lotNo, it.nom, it.birlik, it.miqdor ?: 0.0) }
    val takliflar = td.takliflar.filter { it.holat == "berildi" || it.holat == "faol" || it.holat == "golib" || it.holat == "yutqazdi" }.map { x ->
        TaqTaklif(x.id, x.yetkazuvchiKompaniyaId, x.nom.orEmpty(), x.qqsFoiz, x.yetkazishNarx, x.amalKun?.toInt(), x.kafolatOy?.toInt(), x.reyting,
            x.qatorlar.mapNotNull { q -> q.narx?.let { TaqTaklifQator(q.rfqQatorId, it, q.muddatKun?.toInt(), q.mavjudMiqdor) } })
    }
    return qatorlar to takliflar
}

/** To'lov sharti balli (qo'lda) boshlang'ichi: shu raunddagi serverdagi baholardan (saytdagi TenderTaqqos `qolda`). */
fun tolovBallari(td: TTafsilot): Map<Long, Double> =
    td.baholar.filter { it.raund == td.raund }.mapNotNull { b -> b.ballar[Mezon.Tolov.kod]?.let { b.taklifId to it } }.toMap()

/** Qo'lda kiritilgan ball matni -> 0..100 (saytdagi `Math.min(100, Math.max(0, Number(v)))`); bo'sh/noto'g'ri — null. */
fun ballMatni(v: String): Double? = v.trim().replace(',', '.').takeIf { it.isNotEmpty() }?.toDoubleOrNull()?.takeIf { it.isFinite() }?.let { minOf(100.0, maxOf(0.0, it)) }

/** Ball usulida saqlash tanasi (saytdagi `ballSaqla`): faqat vaznli mezonlar. Biror taklifda to'liq emas — null (saqlab bo'lmaydi). */
fun ballSaqlashYuki(ballar: List<BallNatija>, meyor: Meyor): List<Pair<Long, Map<Mezon, Double>>>? {
    val vazn = MEZONLAR.filter { (meyor[it] ?: 0.0) > 0 }
    if (ballar.isEmpty() || ballar.any { !it.toliq }) return null
    return ballar.map { b -> b.taklifId to vazn.associateWith { b.ballar[it]!! } }
}

/** Pozitsiya bo'yicha (taklif -> qatorlar) guruhlash (saytdagi `guruh`). */
fun tanlovGuruhi(tanlov: Map<Long, Long>): List<Bolinma> = tanlov.entries.groupBy({ it.value }, { it.key }).map { (k, q) -> Bolinma(k, q) }

/** Takliflarni solishtirish: pozitsiya x yetkazuvchi, eng arzon belgisi, jami (QQS bilan asosiy), ball bilan baholash, bo'linma g'olib (saytdagi TenderTaqqos). */
@Composable
internal fun TenderTaqqos(ctx: KabCtx, td: TTafsilot, reload: () -> Unit) {
    val t = ctx.t
    val scope = rememberCoroutineScope()
    val amal = remember { KAmal() }
    val (qatorlar, takliflar) = remember(td) { tafsilotTaqqoslashga(td) }
    val jadval = remember(td) { taqqoslashJadvali(qatorlar, takliflar) }
    val meyor: Meyor = remember(td) { MEZONLAR.mapNotNull { m -> td.meyor[m.kod]?.let { m to it } }.toMap() }
    val ballUsul = td.baholashUsuli == "ball"
    var tolov by remember(td.id, td.versiya) { mutableStateOf(tolovBallari(td).mapValues { xomSon(it.value) }) }
    val qolda = tolov.mapNotNull { (k, v) -> ballMatni(v)?.let { k to mapOf(Mezon.Tolov to it) } }.toMap()
    val ballar = remember(td, qolda) { if (ballUsul) ballashtir(jadval, takliflar, meyor, qolda) else emptyList() }
    val tartib = remember(td, ballar) { tartibla(if (ballUsul) "ball" else "narx", jadval, ballar) }
    val baholashda = td.holat == "baholash"
    val mumkin = baholashda && td.ruxsatTasdiq
    val golibMap = remember(td) {
        td.qatorlar.mapNotNull { q ->
            val gid = q.golibTaklifQatorId ?: return@mapNotNull null
            td.takliflar.firstOrNull { x -> x.qatorlar.any { it.taklifQatorId == gid } }?.let { q.id to it.id }
        }.toMap()
    }
    var tanlov by remember(td.id, td.versiya) { mutableStateOf<Map<Long, Long>>(emptyMap()) }
    var asos by remember { mutableStateOf("") }
    var yakun by remember { mutableStateOf(true) }
    val nomi = { id: Long -> takliflar.firstOrNull { it.id == id }?.nom?.ifBlank { null } ?: t("Ishtirokchi") }
    val guruh = tanlovGuruhi(tanlov)
    val arzonEmas = engArzonEmas(jadval, guruh)

    if (takliflar.isEmpty()) { QEmpty(t("Taklif kelmagan.")); return }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(t("Takliflarni solishtirish"), style = Q.type.titleSmall, color = Q.colors.text)
        if (mumkin) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                QButton(t("Pozitsiya bo‘yicha eng arzon"), { tanlov = engArzonBolinma(jadval).flatMap { b -> b.qatorIdlar.map { it to b.taklifId } }.toMap() })
            }
            jadval.engArzonToliqId?.let { id ->
                QButton(t("Bitta g‘olib: umumiy eng arzon") + " — " + nomi(id), { tanlov = jadval.satrlar.filter { s -> s.kataklar.any { it.taklifId == id } }.associate { it.qator.id to id } })
            }
        }
        QHint(t("Narxlar QQS bilan solishtiriladi; eng arzoni belgilanadi."))

        jadval.satrlar.forEach { s ->
            QPanel {
                Text(s.qator.nom, style = Q.type.bodyMedium, color = Q.colors.text)
                Text((if (s.qator.lotNo > 1 || td.qatorlar.any { it.lotNo > 1 }) t("Lot") + " " + s.qator.lotNo + " · " else "") + son(s.qator.miqdor) + " " + s.qator.birlik, style = Q.type.bodySmall, color = Q.colors.textDim)
                tartib.forEachIndexed { i, id ->
                    val k = s.kataklar.firstOrNull { it.taklifId == id }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("#${i + 1} " + nomi(id), Modifier.weight(1f), style = Q.type.bodySmall, color = Q.colors.text)
                        if (k == null) Text(t("narx bermagan"), style = Q.type.bodySmall, color = Q.colors.textMute)
                        else Column {
                            Text(son(k.narxQqsBilan ?: k.narx), style = Q.type.bodyMedium, color = if (k.eng) Q.colors.ok else Q.colors.text)
                            Text(t("QQS siz") + ": " + son(k.narx) + (k.muddatKun?.let { " · $it " + t("kun") } ?: "") + (if (k.qisman) " · " + t("qisman") else ""), style = Q.type.bodySmall, color = Q.colors.textMute)
                        }
                        if (golibMap[s.qator.id] == id) QChip(t("G‘olib"), tone = QTone.Ok)
                    }
                    if (k != null && mumkin) KBelgi(t("tanlash"), tanlov[s.qator.id] == id) { on -> tanlov = if (on) tanlov + (s.qator.id to id) else tanlov - s.qator.id }
                }
            }
        }

        Text(t("Jami"), style = Q.type.titleSmall, color = Q.colors.text)
        tartib.forEach { id ->
            val j = jadval.jami.first { it.taklifId == id }; val tk = takliflar.first { it.id == id }
            QPanel {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(nomi(id), Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                    if (jadval.engArzonToliqId == id) QChip(t("Eng arzon"), tone = QTone.Ok)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    QKv(t("QQS bilan"), son(j.jamiQqsBilan)); QKv(t("QQS siz"), son(j.jamiNdsSiz)); QKv(t("QQS"), son(j.qqsSumma))
                }
                if (j.qqsNomalum) QHint(t("QQS stavkasi ko‘rsatilmagan."))
                if (!j.toliq) Text(t("To‘liq emas") + ": " + j.yopilgan + "/" + j.jamiQator, style = Q.type.bodySmall, color = Q.colors.warn)
                tk.yetkazishNarx?.let { QKv(t("shu jumladan yetkazish"), son(pulJuft(it, tk.qqsFoiz).qqsBilan)) }
                QKv(t("Yetkazish muddati (eng uzun)"), j.maxMuddatKun?.let { "$it " + t("kun") } ?: t("kiritilmagan"))
                QKv(t("To‘lov sharti"), td.takliflar.firstOrNull { it.id == id }?.tolovSharti?.takeIf { it.isNotBlank() } ?: t("kiritilmagan"))
                QKv(t("Kafolat"), tk.kafolatOy?.let { "$it " + t("oy") } ?: t("kiritilmagan"))
                QKv(t("Yetkazuvchi reytingi"), tk.reyting?.let { xomSon(kotlin.math.round(it * 10) / 10) + " / 5" } ?: t("baho yo‘q"))
                QKv(t("Taklif amal qiladi"), tk.amalKun?.let { "$it " + t("kun") } ?: t("kiritilmagan"))
            }
        }

        if (ballUsul) BallKarta(ctx, td, meyor, ballar, tartib, nomi, tolov, { tolov = it }, baholashda && td.ruxsatYoz, amal) {
            val yuk = ballSaqlashYuki(ballar, meyor)
            if (yuk == null) amal.xabar = false to t("Avval barcha mezonlar bo‘yicha ballarni to‘ldiring (to‘lov sharti — qo‘lda).")
            else amal.bajar(scope, ctx, "Ballar saqlandi.", { ctx.api.tenderBaholashSaqla(td.id, td.versiya, yuk) }, { reload() })
        }

        if (mumkin) QPanel {
            Text(t("G‘olibni tasdiqlash"), style = Q.type.titleSmall, color = Q.colors.text)
            Text(if (guruh.isNotEmpty()) guruh.joinToString(" · ") { "${nomi(it.taklifId)}: ${it.qatorIdlar.size} " + t("pozitsiya") } else t("Har pozitsiya uchun «tanlash» ni belgilang yoki yuqoridagi tugmalardan foydalaning."),
                style = Q.type.bodySmall, color = Q.colors.text)
            if (arzonEmas.isNotEmpty()) QNote(t("{n} ta pozitsiyada eng arzon taklif tanlanmagan — asosda sababini yozing.").replace("{n}", arzonEmas.size.toString()), tone = QTone.Warn)
            QInput(asos, { asos = it }, Modifier.fillMaxWidth(), label = t("Tanlash asosi (majburiy, kamida 10 belgi)"), hint = t("Bu matn audit jurnaliga yoziladi."), singleLine = false, minLines = 3)
            KBelgi(t("Tanlanmagan pozitsiyalar qolsa ham tenderni yakunlash"), yakun) { yakun = it }
            QButton(t("G‘olibni tasdiqlash va buyurtma yaratish"), {
                amal.bajar(scope, ctx, "G‘olib tanlandi, buyurtmalar yaratildi.", { ctx.api.tenderGolib(td.id, td.versiya, guruh.map { it.taklifId to it.qatorIdlar }, asos.trim(), yakun) }, { reload() })
            }, kind = QButtonKind.Primary, enabled = guruh.isNotEmpty() && asos.trim().length >= 10, loading = amal.busy)
        }
        KAmalXabar(amal)
        td.golibAsos?.takeIf { it.isNotBlank() }?.let { QKv(t("Tanlash asosi"), it) }
    }
}

@Composable
private fun BallKarta(
    ctx: KabCtx, td: TTafsilot, meyor: Meyor, ballar: List<BallNatija>, tartib: List<Long>, nomi: (Long) -> String, tolov: Map<Long, String>, onTolov: (Map<Long, String>) -> Unit,
    yozish: Boolean, amal: KAmal, saqla: () -> Unit,
) {
    val t = ctx.t
    val vazn = MEZONLAR.filter { (meyor[it] ?: 0.0) > 0 }
    QPanel {
        Text(t("Ball bilan baholash"), style = Q.type.titleSmall, color = Q.colors.text)
        Text(vazn.joinToString(" · ") { t(mezonNomi(it)) + " " + xomSon(meyor[it]) + "%" }, style = Q.type.bodySmall, color = Q.colors.textDim)
        tartib.forEach { id ->
            val b = ballar.firstOrNull { it.taklifId == id } ?: return@forEach
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(nomi(id), Modifier.weight(1f), style = Q.type.bodyMedium, color = Q.colors.text)
                    Text(b.jami?.let { son(it) } ?: t("hisoblanmadi"), style = Q.type.bodyMedium, color = if (b.jami == null) Q.colors.textMute else Q.colors.text)
                }
                vazn.forEach { m ->
                    if (m == Mezon.Tolov && yozish) {
                        QInput(tolov[id].orEmpty(), { v -> onTolov(if (v.isBlank()) tolov - id else tolov + (id to v)) }, Modifier.fillMaxWidth(), label = t("To‘lov sharti bali") + " (0–100)", isError = tolov[id]?.let { ballMatni(it) == null } == true)
                    } else {
                        QKv(t(mezonNomi(m)), (b.ballar[m]?.let { son(it) } ?: t("kiritilmagan")) + if (m in b.yetishmaydi) " *" else "")
                    }
                }
            }
        }
        QHint(t("* taklifda ko‘rsatilmagan ma’lumot: kafolat/muddat — 0 ball, reytingsiz — 50 (neytral). Narx balli faqat to‘liq takliflarga beriladi."))
        if (yozish) QButton(t("Ballarni saqlash"), saqla, loading = amal.busy)
    }
}
