package uz.anncorp.qurai.ui.aosr

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.Text
import uz.anncorp.qurai.ui.theme.Q
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.components.QListRow
import uz.anncorp.qurai.ui.components.QLoading
import uz.anncorp.qurai.ui.components.QNote
import uz.anncorp.qurai.ui.components.QSectionLabel
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.matn

/** «Hujjat qarzi»: debt by document kind, suspicious pairs, done work without an act and acts without done work. Object or whole company. */
@Composable
internal fun AosrQarzEkran(c: AosrContext, o: AosrObyekt) {
    val t = c.t
    var butun by remember { mutableStateOf(false) }
    var nonce by remember { mutableStateOf(0) }
    var javob by remember { mutableStateOf<KOut<PtoQarzJavob>?>(null) }
    LaunchedEffect(o.id, butun, nonce) { javob = null; javob = c.api.ptoQarz(if (butun) null else o.id) }
    fun son(v: Long?) = v?.toString() ?: "—"
    fun hajm(v: Double?, b: String?) = (v?.let { aosrHajmMatni(it) } ?: "—") + (b?.let { " $it" } ?: "")
    fun boshi(obyekt: String?) = if (butun && obyekt != null) "$obyekt · " else ""

    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        QButton(t("Shu obyekt"), { butun = false }, kind = if (!butun) QButtonKind.Primary else QButtonKind.Secondary)
        QButton(t("Butun kompaniya"), { butun = true }, kind = if (butun) QButtonKind.Primary else QButtonKind.Secondary)
        QButton(t("Yangilash"), { nonce++ }, kind = QButtonKind.Ghost)
    }
    when (val r = javob) {
        null -> QLoading()
        is KOut.Fail -> QNote(r.matn(t), tone = QTone.Warn)
        is KOut.Ok -> {
            val q = r.v
            if ((q.hisoblanmoqda ?: 0) > 0) QNote(t("{n} ta obyekt hali hisoblanmagan").replace("{n}", q.hisoblanmoqda.toString()), tone = QTone.Warn)
            // Conclusion first. A missing count is unknown, not zero: then the total is only a lower bound.
            val yoqlar = QARZ_TURLAR.map { (tur, _) -> qarzJamla(q.obyektlar, tur) { it.yoq } }
            val yetishmaydi = yoqlar.filterNotNull().takeIf { it.isNotEmpty() }?.sum()
            val toliqEmas = yoqlar.any { it == null } || (q.hisoblanmoqda ?: 0) > 0
            if (yetishmaydi != null && (yetishmaydi > 0 || !toliqEmas)) Text(
                t(if (toliqEmas) "Kamida {n} ta hujjat yetishmayapti." else "{n} ta hujjat yetishmayapti.").replace("{n}", yetishmaydi.toString()),
                style = Q.type.titleLarge, color = Q.colors.text,
            )
            QSectionLabel(t("Hujjat qarzi"))
            QARZ_TURLAR.forEach { (tur, nom) ->
                fun j(ol: (QarzSon) -> Long?) = son(qarzJamla(q.obyektlar, tur, ol))
                QListRow(
                    t(nom),
                    sub = "${t("Kerak")}: ${j { it.kerak }} · ${t("Bor")}: ${j { it.bor }} · ${t("Yo‘q")}: ${j { it.yoq }} · " +
                        "${t("Sanasiz")}: ${j { it.sanasiz }} · ${t("Imzosiz")}: ${j { it.imzosiz }} · ${t("Skansiz")}: ${j { it.skansiz }}",
                )
            }
            QHint(t("«—» — tizim bu sonni bilmaydi (0 emas)."))
            if (!q.royxatBor) QHint(t("Bu obyekt hali hisoblanmagan."))
            else {
                QSectionLabel(t("Fakt bor, akt yo‘q"))
                if (q.faktAktYoq.isEmpty()) QHint(t("Topilmadi"))
                q.faktAktYoq.take(50).forEach { x -> QListRow(boshi(x.obyekt) + x.nom, sub = hajm(x.hajm, x.birlik)) }
                QSectionLabel(t("Akt bor, fakt yo‘q"))
                if (q.aktFaktYoq.isEmpty()) QHint(t("Topilmadi"))
                q.aktFaktYoq.take(50).forEach { x -> QListRow(boshi(x.obyekt) + t("Akt") + " № " + (x.raqam ?: "—"), sub = x.nom) }
                QSectionLabel(t("Shubhali juft"))
                if (q.juftlar.isEmpty()) QHint(t("Topilmadi"))
                q.juftlar.take(30).forEach { x ->
                    QListRow(boshi(x.obyekt) + listOfNotNull(x.aKod, x.aNom).joinToString(" "), sub = listOfNotNull(x.bKod, x.bNom).joinToString(" ") + " · " + hajm(x.hajm, x.birlik))
                }
                if (q.faktAktYoq.size > 50 || q.aktFaktYoq.size > 50 || q.juftlar.size > 30) QHint(t("Ro‘yxat qisqartirildi — to‘liqini saytda ko‘ring"))
            }
        }
    }
    c.openWeb?.let { w -> QButton(t("Belgilash va obyekt nomlari (saytda)"), { w("/admin/hujjat-nazorat") }, kind = QButtonKind.Secondary) }
}
