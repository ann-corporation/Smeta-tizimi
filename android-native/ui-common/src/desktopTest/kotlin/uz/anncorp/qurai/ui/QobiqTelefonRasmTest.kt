package uz.anncorp.qurai.ui

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Test
import uz.anncorp.qurai.ui.components.QIconButton
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QBoshRoyxat
import uz.anncorp.qurai.ui.nav.QQobiqChip
import uz.anncorp.qurai.ui.nav.QQobiqTelefon
import uz.anncorp.qurai.ui.nav.QRailItem
import uz.anncorp.qurai.ui.nav.QTepaQator
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.QSuhbatQator
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QuraiTheme
import java.io.File
import kotlin.test.assertTrue

/**
 * Telefon qobig'ining rasmi (390x844, tun va ganch): Android ilovasi chizadigan AYNI composable'lar ([QQobiqTelefon], [QBoshRoyxat]) namunaviy ma'lumot bilan.
 * Bu haqiqiy telefon emas (shrift va tizim panellari boshqacha bo'lishi mumkin) — tartib va ranglarni ko'rish uchun. Papka: `QOBIQ_RASM_DIR`, bo'lmasa `build/qobiq-ekran`.
 */
class QobiqTelefonRasmTest {
    private val papka = File(System.getenv("QOBIQ_RASM_DIR") ?: "build/qobiq-ekran")

    private fun chiz(tun: Boolean): File {
        val zichlik = 2f
        val sahna = ImageComposeScene((390 * zichlik).toInt(), (844 * zichlik).toInt(), Density(zichlik)) {
            QuraiTheme(dark = tun, variantA = true) {
                QQobiqTelefon(
                    tablar = listOf(
                        QRailItem("bosh", "Bosh", QIcons.House), QRailItem("suhbat", "Suhbat", QIcons.MessageSquare), QRailItem("asboblar", "Asboblar", QIcons.Wrench),
                        QRailItem("ai", "AI", QIcons.Sparkles), QRailItem("men", "Men", QIcons.User),
                    ),
                    tanlangan = "bosh", onTanla = {}, nishonlar = mapOf("bosh" to 3, "suhbat" to 12),
                    topBar = {
                        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("QURAI", Modifier.weight(1f), style = Q.type.titleLarge, fontWeight = FontWeight.Bold, color = Q.colors.text)
                            QIconButton(QIcons.Search, "Qidirish", {}, tint = Q.colors.text)
                            QIconButton(QIcons.Plus, "Qo‘shish", {}, tint = Q.colors.text)
                        }
                    },
                ) {
                    QBoshRoyxat(
                        tepa = listOf(
                            QTepaQator("kut", "Kutilmoqda", QIcons.Inbox, 3), QTepaQator("ai", "QURAI AI", QIcons.Sparkles),
                            QTepaQator("obyektlar", "Barcha obyektlar", QIcons.Building2), QTepaQator("bugun", "Bugun", QIcons.CalendarCheck),
                        ),
                        onTepa = {},
                        chiplar = listOf(QQobiqChip("hammasi", "Hammasi", 6), QQobiqChip("obyektlar", "Obyektlar", 3), QQobiqChip("odamlar", "Odamlar", 3)),
                        chip = "hammasi", onChip = {},
                        qatorlar = listOf(
                            QSuhbatQator("o:1", "Navoiy bog‘i, 1-bosqich", "Smeta tayyor · F-2: 4 ta", "14:20", 0, obyekt = true),
                            QSuhbatQator("c:1", "Texnadzor guruhi", "Akt №12 bo‘yicha izoh qoldirildi", "13:05", 4, guruh = true),
                            QSuhbatQator("o:2", "Maktab 12, kapital ta’mir", "Fakt kiritilmoqda", "kecha", 0, obyekt = true),
                            QSuhbatQator("c:2", "Aziz Karimov", "Beton ertaga soat 9 da keladi", "kecha", 8),
                            QSuhbatQator("o:3", "Yo‘l ta’miri, 3-uchastka", "Narxsiz qatorlar: 6", "12.12", 0, obyekt = true),
                            QSuhbatQator("c:3", "Ta’minot bo‘limi", "Zayavka tasdiqlandi", "11.12", 0, guruh = true),
                        ),
                        holat = QSuhbatHolat.Tayyor, onOch = {},
                    )
                }
            }
        }
        val fayl = File(papka, "qobiq-bosh-" + (if (tun) "tun" else "ganch") + "-390.png")
        try {
            papka.mkdirs()
            fayl.writeBytes(sahna.render().encodeToData(EncodedImageFormat.PNG)!!.bytes)
        } finally { sahna.close() }
        return fayl
    }

    @Test fun qobiq_bosh_tun_va_ganch_chiziladi() {
        val tun = chiz(true); val ganch = chiz(false)
        assertTrue(tun.length() > 10_000, "tun rasmi bo'sh")
        assertTrue(ganch.length() > 10_000, "ganch rasmi bo'sh")
        assertTrue(!tun.readBytes().contentEquals(ganch.readBytes()), "tun va ganch bir xil chiqdi")
    }
}
