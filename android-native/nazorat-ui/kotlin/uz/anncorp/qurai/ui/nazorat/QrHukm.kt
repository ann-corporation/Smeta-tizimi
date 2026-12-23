package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QCard
import uz.anncorp.qurai.ui.components.QDivider
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.data.formatMoney
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.skaner.QadamHolat
import uz.anncorp.smeta.core.skaner.QrAmal
import uz.anncorp.smeta.core.skaner.QrImzo
import uz.anncorp.smeta.core.skaner.QrNatija
import uz.anncorp.smeta.core.skaner.QrQadam
import uz.anncorp.smeta.core.skaner.QrXulosa
import uz.anncorp.smeta.core.skaner.qrSanaMatn
import uz.anncorp.smeta.core.skaner.qrVaqt

/*
 * The one QR verdict page of both apps: the conclusion, the document, who signed and when (and who has not), who issued the copy, one action.
 * All wording comes from the site dictionary, so the phone, Windows and the website say the same thing about the same paper.
 */

/** Own wording for the answers that carry no server text (unreachable server, unknown QR, older endpoint): headline and what to do. */
private fun ozMatn(x: QrXulosa): Pair<String, String> = when (x) {
    QrXulosa.HAQIQIY -> "Imzo haqiqiy" to "Elektron imzo haqiqiy va imzolangan fayl o‘zgarmagan. Hujjat keyin bekor qilinganmi — kuzatilmaydi."
    QrXulosa.IMZOSIZ -> "Haqiqiy, lekin hali tasdiqlanmagan" to "Hujjat tizimda hali tasdiqlanmagan. Tasdiqlanmaguncha bu qog‘oz bo‘yicha to‘lov qilmang."
    QrXulosa.ESKIRGAN -> "Yangi tahriri bor — bu nusxa eskirgan" to "Shu hujjatning keyinroq chiqarilgan nusxasi bor. Yangi nusxadan foydalaning."
    QrXulosa.OZGARGAN -> "Nashrdan keyin o‘zgartirilgan — qog‘ozdagi bilan mos emas" to "Qog‘oz chiqarilgandan keyin tizimdagi hujjat o‘zgartirilgan. Yangi nusxasini chiqarish kerak."
    QrXulosa.BEKOR -> "Haqiqiy, lekin bekor qilingan (storno)" to "Hujjat chiqarilgandan keyin tizimda bekor qilingan. Bu qog‘oz bo‘yicha ish yoki to‘lov qilmang."
    QrXulosa.NOTOGRI -> "Imzo tekshiruvdan o‘tmadi — bu hujjatga ishonmang" to "Elektron imzo hujjatga mos kelmadi. Asl nusxani so‘rang."
    QrXulosa.TOPILMADI -> "Topilmadi yoki soxta" to "Bu QR tizimdan chiqmagan yoki havola buzilgan. Hujjatni bergan odamdan asl nusxani so‘rang."
    QrXulosa.ANIQLANMADI -> "Hozir tekshirib bo‘lmadi" to "Internet yoki server javob bermadi. Bu hujjat soxta degani emas: birozdan so‘ng qayta tekshiring."
}

private fun imzodan(i: QrImzo): QrQadam {
    val yaxshi = i.holat == QrXulosa.HAQIQIY || i.holat == QrXulosa.ESKIRGAN
    return QrQadam("Elektron imzo", if (yaxshi) QadamHolat.BAJARILDI else QadamHolat.YAROQSIZ, "Imzo tekshiruvdan o‘tmadi", i.kim, i.rol, i.kompaniya, i.vaqt)
}

@Composable
fun QrHukm(n: QrNatija, lang: Lang, onAmal: () -> Unit) {
    val t: (String) -> String = { SiteI18n.t(it, lang) }
    val c = Q.colors
    val (fon, rang, ikon) = when (n.xulosa) {
        QrXulosa.HAQIQIY -> Triple(c.okSoft, c.ok, QIcons.CircleCheck)
        QrXulosa.IMZOSIZ, QrXulosa.ESKIRGAN, QrXulosa.ANIQLANMADI -> Triple(c.warnSoft, c.warn, QIcons.CircleAlert)
        QrXulosa.OZGARGAN, QrXulosa.BEKOR, QrXulosa.NOTOGRI, QrXulosa.TOPILMADI -> Triple(c.dangerSoft, c.danger, QIcons.TriangleAlert)
    }
    val oz = ozMatn(n.xulosa)
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // 1. the conclusion
        Column(Modifier.fillMaxWidth().background(fon, Q.shape.medium).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(ikon, null, Modifier.padding(top = 2.dp).size(24.dp), tint = rang)
                Text(t(n.sarlavha ?: oz.first), Modifier.weight(1f).semantics { heading() }, style = Q.type.titleLarge, fontWeight = FontWeight.SemiBold, color = rang)
            }
            (n.izoh ?: oz.second.takeIf { n.sarlavha == null })?.let { Text(t(it), style = Q.type.bodyMedium, color = c.text) }
            if (n.ozgargan.isNotEmpty()) Text(t("Nima o‘zgargan") + ": " + n.ozgargan.joinToString(", ", transform = t), style = Q.type.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.text)
        }
        // 2. the document
        if (n.turi != null || n.kompaniya != null) QCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(listOfNotNull(n.turi?.let(t) ?: t("Hujjat"), n.tahrir).joinToString(" "), style = Q.type.titleMedium, fontWeight = FontWeight.SemiBold, color = c.text)
                Qator(t("Sana"), qrVaqt(n.sana))
                Qator(t("Davr"), qrVaqt(n.davr)?.substring(3))
                Qator(t("Kim chiqargan"), n.kompaniya)
                Qator(t("Qayerga tegishli"), n.yoli?.yol?.joinToString(" › ")?.takeIf { it.isNotEmpty() })
                n.yoli?.summa?.let { Qator(t(n.yoli?.summaNom ?: "Summa"), formatMoney(it, 2)) }
                if (n.bogliq.isNotEmpty()) Qator(t("Bog‘liq hujjatlar"), n.bogliq.joinToString(", ") { qrSanaMatn(it.nom) })
            }
        }
        // 3. who and when
        val y = n.yoli
        val qadamlar = y?.qadamlar ?: n.imzolar.map(::imzodan)
        val topildi = n.xulosa != QrXulosa.TOPILMADI && (y != null || qadamlar.isNotEmpty() || n.turi != null)
        if (topildi) QCard(Modifier.fillMaxWidth()) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(t("Kim va qachon imzolagan"), Modifier.semantics { heading() }, style = Q.type.titleMedium, fontWeight = FontWeight.SemiBold, color = c.text)
                val matn = y?.matn ?: "Imzo va tasdiqlar tarixini hozir o‘qib bo‘lmadi. Bu imzo yo‘q degani emas.".takeIf { qadamlar.isEmpty() }
                matn?.let { Text(t(it), style = Q.type.bodyMedium, color = c.textDim) }
                qadamlar.forEach { Qadam(it, t) }
                val chiqargan = listOfNotNull(y?.chiqarganKim, y?.chiqarganTashkilot, qrVaqt(y?.chiqarilgan)).takeIf { y?.chiqarilgan != null }
                if (chiqargan != null) {
                    QDivider()
                    Qator(t("Nusxani chiqargan"), chiqargan.joinToString(" · "))
                }
            }
        }
        // 4. one action
        n.korishIzoh?.let { Text(t(it), style = Q.type.bodySmall, color = c.textMute) }
        n.amal.izoh?.let { Text(t(it), style = Q.type.bodyMedium, color = c.text) }
        val asosiy = n.amal.tur != QrAmal.Tur.SAYTDA
        QButton(
            t(n.amal.nom ?: when (n.amal.tur) { QrAmal.Tur.JORIY_NUSXA -> "Joriy nusxani ko‘rish"; QrAmal.Tur.QAYTA -> "Qayta tekshirish"; else -> "Tekshiruv sahifasini ochish" }),
            onAmal, kind = if (asosiy) QButtonKind.Primary else QButtonKind.Secondary, fill = true,
        )
    }
}

@Composable
private fun Qator(nom: String, qiymat: String?) {
    if (qiymat.isNullOrBlank()) return
    Column {
        Text(nom, style = Q.type.labelMedium, color = Q.colors.textMute)
        Text(qiymat, style = Q.type.bodyMedium, color = Q.colors.text)
    }
}

@Composable
private fun Qadam(q: QrQadam, t: (String) -> String) {
    val c = Q.colors
    val (ikon, rang) = belgi(q.holat)
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(ikon, null, Modifier.padding(top = 1.dp).size(20.dp), tint = rang)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(t(q.nom), style = Q.type.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.text)
            if (q.holat != QadamHolat.BAJARILDI) Text(t(q.holatNom), style = Q.type.bodyMedium, color = rang)
            val kim = listOfNotNull(q.kim, q.rol?.let(t), q.tashkilot).filter { it.isNotBlank() }.joinToString(" · ")
            if (kim.isNotEmpty()) Text(kim, style = Q.type.bodyMedium, color = c.text)
            val tugagan = q.holat == QadamHolat.BAJARILDI || q.holat == QadamHolat.RAD || q.holat == QadamHolat.YAROQSIZ
            val vaqt = qrVaqt(q.vaqt) ?: qrVaqt(q.sana)?.let { it + ", " + t("soati yozilmagan") } ?: t("vaqti yozilmagan").takeIf { tugagan }
            vaqt?.let { Text(it, style = Q.type.bodyMedium, color = c.text) }
            if (!tugagan) qrVaqt(q.muddat)?.let { Text(t("Muddat") + ": " + it, style = Q.type.bodySmall, color = c.textDim) }
            q.usul?.let { Text(t(it), style = Q.type.bodySmall, color = c.textMute) }
        }
    }
}

@Composable
private fun belgi(h: QadamHolat): Pair<ImageVector, Color> = when (h) {
    QadamHolat.BAJARILDI -> QIcons.CircleCheck to Q.colors.ok
    QadamHolat.NAVBATDA -> QIcons.PenLine to Q.colors.warn
    QadamHolat.KUTILMOQDA -> QIcons.CircleAlert to Q.colors.textMute
    QadamHolat.QOGOZDA -> QIcons.FileText to Q.colors.textMute
    QadamHolat.RAD, QadamHolat.YAROQSIZ -> QIcons.TriangleAlert to Q.colors.danger
}
