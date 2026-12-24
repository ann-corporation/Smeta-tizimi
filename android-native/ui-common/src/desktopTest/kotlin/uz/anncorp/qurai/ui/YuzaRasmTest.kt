package uz.anncorp.qurai.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.components.QAmal
import uz.anncorp.qurai.ui.components.QAmalTur
import uz.anncorp.qurai.ui.components.QBoshHarf
import uz.anncorp.qurai.ui.components.QInput
import uz.anncorp.qurai.ui.components.QLiniya
import uz.anncorp.qurai.ui.components.QNarx
import uz.anncorp.qurai.ui.components.QPlitka
import uz.anncorp.qurai.ui.components.QQadamlar
import uz.anncorp.qurai.ui.components.QTaymer
import uz.anncorp.qurai.ui.components.QVaraq
import uz.anncorp.qurai.ui.components.QYolChizigi
import uz.anncorp.qurai.ui.components.QYuza
import uz.anncorp.qurai.ui.components.QYuzaKarta
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertTrue

/** Yuza bo'laklarining rasmi (390x844, tun va ganch), namunaviy ma'lumot bilan. Papka: `YUZA_RASM_DIR`, bo'lmasa `build/yuza-ekran`. */
class YuzaRasmTest {
    private val papka = File(System.getenv("YUZA_RASM_DIR") ?: "build/yuza-ekran")

    @Composable private fun taklif() = Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Bottom) {
        QVaraq(pastki = { QAmal("Olaman", {}); QAmal("O‘tkazib yuborish", {}, tur = QAmalTur.Sokin, ikon = QIcons.X) }) {
            Row(verticalAlignment = Alignment.CenterVertically) { QNarx("2 600 000", "so‘m · QQS siz", Modifier.weight(1f)); QTaymer(21, 30, "21 s") }
            QYolChizigi("Navoiy", "Qarshi", aIzoh = "Yuklash joyigacha: 6 km", bIzoh = "Yo‘l: 190 km")
            Text("Armatura · 10 t", style = QYuza.matn, color = Q.colors.text)
            Row(verticalAlignment = Alignment.CenterVertically) { QBoshHarf("Sinov Qurilish MChJ"); Text("Sinov Qurilish MChJ", Modifier.padding(start = 12.dp), style = QYuza.matn, color = Q.colors.text) }
        }
    }

    @Composable private fun reys() = Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        QLiniya("Liniyadaman", "Yaqin yuk chiqsa, o‘zi ekranga keladi.", true, {})
        QLiniya("Liniya", "O‘chiq", false, {})
        Text("Tushirishga: Buxoro", style = QYuza.narxKichik, color = Q.colors.text)
        QQadamlar(listOf("Keldim", "Yukladim", "Yo‘lda", "Yetkazdim"), 2)
        QAmal("Navigatorda ochish", {}, tur = QAmalTur.Yumshoq, ikon = QIcons.MapPin)
        QYuzaKarta { QNarx("1 800 000", "so‘m · QQS siz", kichik = true); QYolChizigi("Navoiy", "Buxoro") }
        Box(Modifier.weight(1f)); QAmal("Yetkazib berdim", {}); QAmal("Yuklarni ko‘rish", {}, yoqilgan = false)
    }

    @Composable private fun tanlov() = Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Mashinangiz qanday?", style = QYuza.sarlavha, color = Q.colors.text)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QPlitka("Bortli", false, {}, Modifier.weight(1f), "Ochiq kuzov") { Icon(QIcons.Truck, null, Modifier.size(36.dp), tint = it) }
            QPlitka("Samosval", true, {}, Modifier.weight(1f), "Qum, shag‘al") { Icon(QIcons.Truck, null, Modifier.size(36.dp), tint = it) }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) { listOf("5 t", "10 t", "20 t").forEach { QPlitka(it, it == "10 t", {}, Modifier.weight(1f)) } }
        QInput("", {}, Modifier.fillMaxWidth(), label = "Telefon", placeholder = "+998 90 123 45 67")
    }

    @Test fun rasm() {
        papka.mkdirs()
        val ekranlar: Map<String, @Composable () -> Unit> = mapOf("taklif" to { taklif() }, "reys" to { reys() }, "tanlov" to { tanlov() })
        for ((nom, ekran) in ekranlar) for (tun in listOf(true, false)) {
            val sahna = ImageComposeScene(390 * 2, 844 * 2, Density(2f)) { QuraiTheme(tun, variantA = true) { ekran() } }
            try {
                sahna.render(0L)
                val bayt = requireNotNull(sahna.render(1_500_000_000L).encodeToData(EncodedImageFormat.PNG)).bytes
                File(papka, "yuza-$nom-${if (tun) "tungi" else "yorug"}.png").writeBytes(bayt)
                assertTrue(bayt.size > 5_000, "$nom bo‘sh chizildi")
            } finally { sahna.close() }
        }
    }
}
