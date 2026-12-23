package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import java.io.File
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.nazorat.QrHukm
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.skaner.QadamHolat
import uz.anncorp.smeta.core.skaner.QrAmal
import uz.anncorp.smeta.core.skaner.QrBogliq
import uz.anncorp.smeta.core.skaner.QrNatija
import uz.anncorp.smeta.core.skaner.QrQadam
import uz.anncorp.smeta.core.skaner.QrXulosa
import uz.anncorp.smeta.core.skaner.QrYoli

/** Every QR verdict drawn off-screen with SYNTHETIC data (no login, no network). PNG files are written only when KOZ_DIR names a folder. */
class QrRasmTest {
    private val pudrat = "Namuna qurilish-montaj MChJ"
    private val saytda = QrAmal(QrAmal.Tur.SAYTDA, "https://example.test/t/x")
    private val korishOchiq = "Hujjat qayerda turganini va sizdan nima kutilayotganini ko‘rish uchun tizimga kiring."
    private val korishBegona = "Bu hujjat sizning kompaniyangizga tegishli emas. Tafsilotlar faqat hujjat tomonlariga ochiladi."
    private fun q(nom: String, h: QadamHolat = QadamHolat.BAJARILDI, hn: String = "Bajarilgan", kim: String? = null, rol: String? = null, t: String? = null, vaqt: String? = null, sana: String? = null, usul: String? = null, muddat: String? = null) =
        QrQadam(nom, h, hn, kim, rol, t, vaqt, sana, muddat, usul)
    private fun asos(x: QrXulosa, s: String, i: String, yoli: QrYoli?, amal: QrAmal = saytda, korish: String? = null) =
        QrNatija(x, "Forma-2 (bajarilgan ishlar akti)", pudrat, "2026-12-18", "№ 4", amal = amal, sarlavha = s, izoh = i, korishIzoh = korish, yoli = yoli, davr = "2026-12-01")

    private fun yoli(tomon: Boolean) = QrYoli(
        "Bir qismi imzolagan yoki tasdiqlagan, qolganlari hali yo‘q.",
        listOf(
            q("Tasdiqlashga topshirdi", kim = "Sinov Muhandisov".takeIf { tomon }, rol = "PTO", t = pudrat, vaqt = "2026-12-17T11:20:00Z", usul = "Tizimda, o‘z hisobi bilan"),
            q("Tasdiqladi", kim = "Namuna Rahbarov".takeIf { tomon }, rol = "Rahbar", t = pudrat, vaqt = "2026-12-18T04:05:00Z", usul = "Tizimda, o‘z hisobi bilan"),
            q("Tasdiqlash", QadamHolat.NAVBATDA, "Hozir navbat unda", rol = "Buyurtmachi", t = "Namuna buyurtmachi DUK".takeIf { tomon }, muddat = "2026-12-25T13:00:00Z"),
        ),
        "Sinov Muhandisov".takeIf { tomon }, pudrat, "2026-12-18T04:30:00Z",
        if (tomon) listOf("Namuna loyihasi", "№ 12/2026", "45-sonli maktab binosi") else emptyList(), if (tomon) 1234567.5 else null, "Qatorlar jami (ustamasiz, QQSsiz)",
    )

    private val kadrlar: Map<String, QrNatija> = mapOf(
        "amalda-tomon" to asos(QrXulosa.HAQIQIY, "Haqiqiy va amalda", "Hujjat tizimda tasdiqlangan, nashrdan keyin raqami va mazmuni o‘zgarmagan.", yoli(true),
            QrAmal(QrAmal.Tur.SERVER, "https://example.test/admin/moliya", "Forma-3 tuzish", "Akt tasdiqlangan, lekin Forma-3 ga kirmagan.")).copy(bogliq = listOf(QrBogliq("Forma-3 № 3 2026-11-30", "x"))),
        "amalda-kirmagan" to asos(QrXulosa.HAQIQIY, "Haqiqiy va amalda", "Hujjat tizimda tasdiqlangan, nashrdan keyin raqami va mazmuni o‘zgarmagan.", yoli(false), korish = korishOchiq),
        "amalda-begona" to asos(QrXulosa.HAQIQIY, "Haqiqiy va amalda", "Hujjat tizimda tasdiqlangan, nashrdan keyin raqami va mazmuni o‘zgarmagan.", yoli(false), korish = korishBegona),
        "ozgargan" to asos(QrXulosa.OZGARGAN, "Nashrdan keyin o‘zgartirilgan — qog‘ozdagi bilan mos emas", "Qog‘oz chiqarilgandan keyin tizimdagi hujjat o‘zgartirilgan. Yangi nusxasini chiqarish kerak.", yoli(true),
            QrAmal(QrAmal.Tur.SERVER, "https://example.test/admin/f2", "Yangi nusxa chiqarish", "Qog‘ozdagi nusxa tizimdagi hujjatga mos emas.")).copy(ozgargan = listOf("Ish qatorlari va hajmlari", "Sanasi")),
        "bekor" to asos(QrXulosa.BEKOR, "Haqiqiy, lekin bekor qilingan (storno)", "Hujjat chiqarilgandan keyin tizimda bekor qilingan. Bu qog‘oz bo‘yicha ish yoki to‘lov qilmang.",
            QrYoli("Tizimda yozilgan imzo va tasdiqlar.", listOf(q("Tasdiqladi", kim = "Namuna Rahbarov", rol = "Rahbar", t = pudrat, vaqt = "2026-12-18T04:05:00Z", usul = "Tizimda, o‘z hisobi bilan"),
                q("Bekor qildi", QadamHolat.RAD, "Qaytarilgan yoki rad etilgan", "Namuna Rahbarov", "Rahbar", pudrat, "2026-12-20T09:40:00Z")), null, pudrat, "2026-12-18T04:30:00Z")),
        "eskirgan" to asos(QrXulosa.ESKIRGAN, "Yangi tahriri bor — bu nusxa eskirgan", "Shu hujjatning keyinroq chiqarilgan nusxasi bor. Yangi nusxadan foydalaning.", yoli(false), QrAmal(QrAmal.Tur.JORIY_NUSXA, "https://example.test/t/y")),
        "eski-hujjat" to asos(QrXulosa.ANIQLANMADI, "Tizimdan chiqqan, lekin hozirgi holati noma’lum", "QR haqiqiy, lekin bu hujjatning keyin bekor qilingani yoki o‘zgargani kuzatilmaydi. Chiqargan kompaniyadan aniqlang.",
            QrYoli("Bu nusxa tekshiruv tizimidan oldin chiqarilgan yoki tizimdagi yozuvga bog‘lanmagan: kim va qachon imzolagani yozilmagan.", emptyList(), null, pudrat, "2026-09-02T06:10:00Z")).copy(sana = null, tahrir = null, davr = null),
        "eski-tasdiq" to asos(QrXulosa.HAQIQIY, "Haqiqiy va amalda", "Hujjat tizimda tasdiqlangan, nashrdan keyin raqami va mazmuni o‘zgarmagan.",
            QrYoli("Tizimda yozilgan imzo va tasdiqlar.", listOf(q("Qog‘ozda imzolangan", sana = "2026-12-19", usul = "Qog‘ozda, skani tizimda bor"), q("Tasdiqladi", t = pudrat, usul = "Kim va qachon tasdiqlagani yozilmagan (eski akt)")), null, pudrat, "2026-12-18T04:30:00Z")),
        "imzosiz" to asos(QrXulosa.IMZOSIZ, "Haqiqiy, lekin hali tasdiqlanmagan", "Hujjat tizimda hali tasdiqlanmagan. Tasdiqlanmaguncha bu qog‘oz bo‘yicha to‘lov qilmang.",
            QrYoli("Hali hech kim imzolamagan yoki tasdiqlamagan.", listOf(q("Tasdiqlash", QadamHolat.KUTILMOQDA, "Hali yo‘q", rol = "Rahbar", t = pudrat)), null, pudrat, "2026-12-18T04:30:00Z")),
        "imzo-yaroqsiz" to asos(QrXulosa.NOTOGRI, "Imzo tekshiruvdan o‘tmadi — bu hujjatga ishonmang", "Elektron imzo hujjatga mos kelmadi. Asl nusxani so‘rang.",
            QrYoli("Hali hech kim imzolamagan yoki tasdiqlamagan.", listOf(q("Elektron imzo", QadamHolat.YAROQSIZ, "Imzo tekshiruvdan o‘tmadi", "Namuna Rahbarov", "Rahbar", pudrat, "2026-12-18T04:05:00Z")), null, pudrat, "2026-12-18T04:30:00Z")),
        "topilmadi" to QrNatija(QrXulosa.TOPILMADI, amal = saytda),
        "aloqa-yoq" to QrNatija(QrXulosa.ANIQLANMADI, amal = QrAmal(QrAmal.Tur.QAYTA, "https://example.test/t/x")),
    )

    private fun chiz(n: QrNatija, lang: Lang, dark: Boolean): ByteArray {
        val scene = ImageComposeScene(780, 1688, Density(2f)) {
            QuraiTheme(dark, variantA = true) { Box(Modifier.fillMaxSize().background(Q.colors.bg)) { Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp)) { QrHukm(n, lang) {} } } }
        }
        try {
            var png = ByteArray(0)
            for (i in 1..12) { Thread.sleep(10); png = scene.render(i * 100_000_000L).encodeToData(EncodedImageFormat.PNG)!!.bytes }
            return png
        } finally { scene.close() }
    }

    @Test fun everyVerdictIsDrawn() {
        val out = System.getenv("KOZ_DIR")?.takeIf { it.isNotBlank() }?.let { File(it).apply { mkdirs() } }
        assertEquals("every verdict has a picture", QrXulosa.entries.toSet(), kadrlar.values.map { it.xulosa }.toSet())
        for ((nom, n) in kadrlar) for (lang in listOf(Lang.Uz, Lang.Ru)) for (dark in listOf(false, true)) {
            if (out == null && (dark || lang == Lang.Ru)) continue
            val png = chiz(n, lang, dark)
            assertTrue(nom, png.size > 10_000)
            out?.let { File(it, "qr-$nom-${lang.code}-${if (dark) "tun" else "kun"}.png").writeBytes(png) }
        }
    }

    @Test fun everyTextOfTheVerdictPageIsTranslated() {
        val matnlar = kadrlar.values.flatMap { n ->
            listOfNotNull(n.turi, n.sarlavha, n.izoh, n.korishIzoh, n.amal.nom, n.amal.izoh, n.yoli?.matn, n.yoli?.summaNom) + n.ozgargan + n.yoli?.qadamlar.orEmpty().flatMap { listOfNotNull(it.nom, it.holatNom, it.rol, it.usul) }
        } + listOf("Kim va qachon imzolagan", "Nusxani chiqargan", "Qayerga tegishli", "Sana", "Davr", "Kim chiqargan", "Muddat", "Hujjat", "Nima o‘zgargan", "Bog‘liq hujjatlar", "soati yozilmagan", "vaqti yozilmagan",
            "Hozir tekshirib bo‘lmadi", "Topilmadi yoki soxta", "Joriy nusxani ko‘rish", "Qayta tekshirish", "Tekshiruv sahifasini ochish")
        for (l in listOf(Lang.Ru, Lang.En)) assertEquals(l.code, emptyList<String>(), matnlar.distinct().filterNot { SiteI18n.has(it, l) })
    }
}
