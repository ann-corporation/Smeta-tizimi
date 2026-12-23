package uz.anncorp.qurai.ui.nazorat

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import uz.anncorp.qurai.ui.components.QButton
import uz.anncorp.qurai.ui.components.QButtonKind
import uz.anncorp.qurai.ui.components.QDialog
import uz.anncorp.qurai.ui.components.QHint
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.nazorat.Yangilik
import uz.anncorp.smeta.core.nazorat.YangilikXotira
import uz.anncorp.smeta.core.nazorat.yangiliklarKorildi
import uz.anncorp.smeta.core.nazorat.yangiliklarKutilgan

/** The «What is new» sheet: shown once after an update, closed with one tap. Nothing is shown when there is nothing to tell. */
@Composable
fun NimaYangiOyna(lang: Lang, versiya: String, xotira: YangilikXotira, olish: suspend () -> String?) {
    val t = remember(lang) { NMatn(lang) }
    var yozuvlar by remember { mutableStateOf<List<Yangilik>>(emptyList()) }
    LaunchedEffect(versiya) { yozuvlar = yangiliklarKutilgan(versiya, xotira, olish) }
    if (yozuvlar.isEmpty()) return
    val yop = { yangiliklarKorildi(versiya, xotira, yozuvlar); yozuvlar = emptyList() }
    QDialog(t("Nima yangi"), yop, buttons = { QButton(t("Tushundim"), yop, kind = QButtonKind.Primary) }) {
        Column(Modifier.fillMaxWidth().heightIn(max = 420.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            yozuvlar.forEach { y ->
                Text(y.sarlavha, style = Q.type.bodyMedium, color = Q.colors.text, fontWeight = FontWeight.SemiBold)
                y.bandlar.forEach { b -> Text("• $b", style = Q.type.bodySmall, color = Q.colors.textDim) }
                QHint(t.sana(y.sana) ?: "")
            }
        }
    }
}
