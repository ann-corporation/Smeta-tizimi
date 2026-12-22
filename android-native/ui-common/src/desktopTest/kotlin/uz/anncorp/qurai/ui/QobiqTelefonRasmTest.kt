package uz.anncorp.qurai.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import uz.anncorp.qurai.ui.nav.QAsbob
import uz.anncorp.qurai.ui.nav.QAsbobGuruhi
import uz.anncorp.qurai.ui.nav.QAsboblar
import uz.anncorp.qurai.ui.nav.QMenQator
import uz.anncorp.qurai.ui.nav.QMenQatorUi
import uz.anncorp.qurai.ui.nav.QTepaQatorUi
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
import uz.anncorp.qurai.ui.icons.QobiqIkon
import uz.anncorp.qurai.ui.nav.QBugunOyna
import uz.anncorp.qurai.ui.nav.QHolatKarta
import uz.anncorp.qurai.ui.nav.QKutilmoqdaKarta
import uz.anncorp.qurai.ui.nav.QOxirgi
import uz.anncorp.qurai.ui.nav.QTezAmal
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

    @Composable private fun suhbat() = QBoshRoyxat(
        tepa = listOf(QTepaQator("bitim", "Bitimlar", QIcons.FileSignature, 2)), onTepa = {},
        chiplar = listOf(QQobiqChip("hammasi", "Hammasi", 4), QQobiqChip("shaxsiy", "Shaxsiy", 2)), chip = "hammasi", onChip = {},
        qatorlar = listOf(
            QSuhbatQator("c:1", "Texnadzor guruhi", "Akt №12 bo‘yicha izoh qoldirildi", "13:05", 4, guruh = true),
            QSuhbatQator("c:2", "Aziz Karimov", "Beton ertaga soat 9 da keladi", "kecha", 8),
            QSuhbatQator("c:3", "Ta’minot bo‘limi", "Zayavka tasdiqlandi", "11.12", 0, guruh = true),
            QSuhbatQator("c:4", "Dilnoza Yusupova", "Sverka imzoga tayyor", "10.12", 0),
        ),
        holat = QSuhbatHolat.Tayyor, onOch = {},
    )

    @Composable private fun asboblar() = Box(Modifier.fillMaxSize().padding(12.dp)) {
        QAsboblar(
            listOf(
                QAsbobGuruhi("Smeta", listOf(
                    QAsbob("smeta", "Smeta", null, true, "Ishlar, resurslar, narxlar", false, "Calculator"),
                    QAsbob("ekspertiza", "Ekspertiza", null, false, "Smetani tekshirish", false, "ShieldCheck"),
                ), "Calculator", "accent"),
                QAsbobGuruhi("Fakt va akt", listOf(
                    QAsbob("fakt", "Fakt kiritish", null, true, "Bajarilgan hajmlar", false, "ClipboardList"),
                    QAsbob("f2", "F-2 tayyorlash", null, true, "Bajarilgan ishlar akti", false, "FileCheck"),
                    QAsbob("aosr", "AOSR", null, true, "Yashirin ishlar dalolatnomasi", false, "FileSignature"),
                ), "ClipboardList", "info"),
                QAsbobGuruhi("Ombor", listOf(
                    QAsbob("ombor", "Ombor qoldig‘i", null, true, "Material qoldig‘i", false, "Warehouse"),
                    QAsbob("transport", "Transport", null, false, "Tashish xarajatlari va marshrutlar", false, "Truck"),
                    QAsbob("narx", "Narx kuzatuvi", null, false, "Bozor narxlari", true, "Tag"),
                ), "Warehouse", "warn"),
            ),
            {}, webLabel = "Veb", keyinLabel = "Keyin", searchHint = "Asbob qidirish", emptyText = "Asbob topilmadi",
        )
    }

    @Composable private fun ai() = Column(Modifier.fillMaxSize()) {
        QTepaQatorUi(QTepaQator("ai", "QURAI AI", QIcons.Sparkles), onClick = {})
        Text("AI ishchilar", style = Q.type.labelLarge, color = Q.colors.textDim, modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 4.dp))
        listOf("AI smetachi" to "Smetani tuzadi va tekshiradi", "AI hisobchi" to "Sverka va to‘lovlar", "AI ta’minotchi" to "Narx va yetkazuvchi topadi").forEach { (n, t) ->
            QMenQatorUi(QMenQator(n, n, t, QIcons.Bot)) {}
        }
    }

    /** Bosh -> Bugun: the same QBugunOyna the Windows Bosh right pane draws (single column on a phone). */
    @Composable private fun bugun() = QBugunOyna(
        t = { it },
        holat = listOf(
            QHolatKarta("obyektlar", "Obyektlar", "HardHat", "accent", 3),
            QHolatKarta("kutilmoqda", "Sizdan kutilmoqda", "Clock", "warn", 2, "Kechikkan: 1", bosiladi = true),
            QHolatKarta("oqilmagan", "O‘qilmagan xabarlar", "MessageSquare", "accent", 12),
        ),
        kutilmoqda = listOf(
            QKutilmoqdaKarta("f2:1", "F-2 №4 imzosi", "Imzo", "Texnadzor", "Muddat: 20.12", true, true, "Ochish", "imzo"),
            QKutilmoqdaKarta("z:2", "Zayavka №18", "Tasdiq", "Ta’minot", null, false, false, "Ochish", "tasdiq"),
        ),
        kutHolat = QSuhbatHolat.Tayyor,
        oxirgi = listOf(QOxirgi("obyekt", "1", "Navoiy bog‘i, 1-bosqich", true), QOxirgi("asbob", "smeta", "Smeta", false)),
        tezAmallar = listOf(QTezAmal("t:fakt", "Fakt kiritish", true), QTezAmal("t:f2", "F-2 tayyorlash", true), QTezAmal("q:obyekt", "Yangi obyekt", false)),
        onHolat = {}, onKarta = {}, onKutYangila = {}, onOxirgi = {}, onTezAmal = {},
        sarlavha = false,
    )

    @Composable private fun men() = Column(Modifier.fillMaxSize()) {
        QMenQatorUi(QMenQator("kompaniya", "Kompaniya", "Namuna qurilish MChJ", QIcons.Building2)) {}
        listOf(
            Triple("Profil", "Ism, rasm, aloqa", QIcons.User), Triple("Kirish usullari", "Parol, Google, Telegram", QIcons.LogIn), Triple("PIN va qulf", null, QIcons.Lock),
            Triple("Seanslar", "Kirgan qurilmalar", QIcons.History), Triple("Bildirishnomalar", null, QIcons.Bell), Triple("Imzo", null, QIcons.PenLine),
            Triple("Ko‘rinish", "Til va mavzu", QIcons.Eye), Triple("Maxfiylik", null, QIcons.ShieldCheck), Triple("Kompaniyalarim", null, QIcons.Building2), Triple("Tokenlar", null, QIcons.Coins),
        ).forEach { (n, t, i) -> QMenQatorUi(QMenQator(n, n, t, i)) {} }
    }

    /** Qolgan bo'limlar: Android chizadigan AYNI ui-common composable'lari, namuna ma'lumot bilan (haqiqiy ro'yxat ilovada reestrdan keladi). */
    private fun chizBolim(kod: String, tun: Boolean): File {
        val zichlik = 2f
        val sahna = ImageComposeScene((390 * zichlik).toInt(), (844 * zichlik).toInt(), Density(zichlik)) {
            QuraiTheme(dark = tun, variantA = true) {
                QQobiqTelefon(
                    tablar = listOf(
                        QRailItem("bosh", "Bosh", QIcons.House), QRailItem("suhbat", "Suhbat", QIcons.MessageSquare), QRailItem("asboblar", "Asboblar", QIcons.Wrench),
                        QRailItem("ai", "AI", QIcons.Sparkles), QRailItem("men", "Men", QIcons.User),
                    ),
                    tanlangan = kod, onTanla = {}, nishonlar = mapOf("bosh" to 3),
                    topBar = {
                        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("QURAI", Modifier.weight(1f), style = Q.type.titleLarge, fontWeight = FontWeight.Bold, color = Q.colors.text)
                            QIconButton(QIcons.Search, "Qidirish", {}, tint = Q.colors.text)
                            QIconButton(QIcons.Plus, "Qo‘shish", {}, tint = Q.colors.text)
                            QIconButton(QIcons.Bell, "Bildirishnomalar", {}, tint = Q.colors.text)
                        }
                    },
                ) { when (kod) { "suhbat" -> suhbat(); "asboblar" -> asboblar(); "ai" -> ai(); "bugun" -> bugun(); else -> men() } }
            }
        }
        val fayl = File(papka, "qobiq-$kod-" + (if (tun) "tun" else "ganch") + "-390.png")
        try {
            papka.mkdirs()
            fayl.writeBytes(sahna.render().encodeToData(EncodedImageFormat.PNG)!!.bytes)
        } finally { sahna.close() }
        return fayl
    }

    @Test fun qolgan_bolimlar_tun_va_ganch_chiziladi() {
        for (kod in listOf("suhbat", "asboblar", "ai", "bugun", "men")) {
            val tun = chizBolim(kod, true); val ganch = chizBolim(kod, false)
            assertTrue(tun.length() > 10_000 && ganch.length() > 10_000, "$kod rasmi bo'sh")
            assertTrue(!tun.readBytes().contentEquals(ganch.readBytes()), "$kod: tun va ganch bir xil chiqdi")
        }
    }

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
                        // Same rows, names and icons as the shared QobiqBoshTarkib.tepa(birUstun = true) (ui-common has no :shared dependency, so spelled here).
                        tepa = listOf(
                            QTepaQator("kutilmoqda", "Kutilmoqda", QobiqIkon.Clock, 3), QTepaQator("ai", "QURAI AI", QIcons.Bot),
                            QTepaQator("tarmoq", "Tarmoq va hamkorlar", QobiqIkon.Handshake), QTepaQator("obyektlar", "Barcha obyektlar", QobiqIkon.ChartColumn),
                            QTepaQator("bugun", "Bugun", QIcons.CalendarCheck),
                        ),
                        pinlar = setOf("o:1"), onPin = {},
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
