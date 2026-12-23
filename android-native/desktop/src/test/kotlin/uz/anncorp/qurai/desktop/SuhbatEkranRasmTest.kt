package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assume.assumeTrue
import org.junit.Test
import uz.anncorp.qurai.ui.nazorat.SuhbatOynaEkran
import uz.anncorp.qurai.ui.nazorat.SuhbatPlatforma
import uz.anncorp.qurai.ui.nazorat.SuhbatRoyxatEkran
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.SecretCipher
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.suhbat.BoshObyekt
import uz.anncorp.smeta.core.suhbat.RoyxatElement
import uz.anncorp.smeta.core.suhbat.SuhbatFayl
import uz.anncorp.smeta.core.suhbat.SuhbatMediaYol
import uz.anncorp.smeta.core.suhbat.SuhbatNatija
import uz.anncorp.smeta.core.suhbat.SuhbatNavbat
import uz.anncorp.smeta.core.suhbat.SuhbatProfil
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxatHolat
import uz.anncorp.smeta.core.suhbat.SuhbatSozlama
import uz.anncorp.smeta.core.suhbat.SuhbatXabar
import uz.anncorp.smeta.core.suhbat.SuhbatXabarKlient
import java.io.File

/**
 * Off-screen renders of the native chat (synthetic data, no window, no account). Runs only when QURAI_SUHBAT_SKRIN names a folder.
 * Phone 390x844 dp and desktop 1100x760 dp, light / dark, uz / ru.
 */
class SuhbatEkranRasmTest {
    private val cipher = object : SecretCipher {
        override fun encrypt(plain: ByteArray) = plain
        override fun decrypt(data: ByteArray) = data
    }
    private val hozir = System.currentTimeMillis()

    private fun surat(): ByteArray {
        val s = org.jetbrains.skia.Surface.makeRasterN32Premul(640, 480)
        s.canvas.clear(0xFF8FB7D9.toInt())
        val p = org.jetbrains.skia.Paint()
        p.color = 0xFF9A8C78.toInt(); s.canvas.drawRect(org.jetbrains.skia.Rect.makeXYWH(0f, 320f, 640f, 160f), p)
        p.color = 0xFFD9D4C9.toInt(); s.canvas.drawRect(org.jetbrains.skia.Rect.makeXYWH(120f, 120f, 400f, 220f), p)
        p.color = 0xFF5B5348.toInt(); for (i in 0..4) s.canvas.drawRect(org.jetbrains.skia.Rect.makeXYWH(145f + i * 75f, 150f, 40f, 60f), p)
        return s.makeImageSnapshot().encodeToData(EncodedImageFormat.PNG, 100)!!.bytes
    }

    private fun x(seq: Long, m: Long, daq: Long, matn: String?, turi: String = "matn", javob: Long? = null) =
        SuhbatXabar("dm-1-2", seq, "k$seq", m, hozir - daq * 60_000, turi, matn, javob)

    private val xabarlar get() = listOf(
        x(1, 2, 1600, "Assalomu alaykum. Bugun 2-qavat plitasiga beton quyamiz."),
        x(2, 1, 1590, "Va alaykum assalom. Armatura aktini texnadzor imzoladimi?"),
        x(3, 2, 60, null, "media").copy(media = buildJsonObject { put("mime", "image/jpeg"); put("nom", "plita.jpg"); put("bayt", 420_000) }),
        x(4, 2, 55, "📄 F-2\nShu oyning akti, tasdiqlab bering").copy(karta = buildJsonObject { put("jadval", "t2_akt"); put("id", 7) }),
        x(5, 1, 30, "Ko‘rib chiqaman.", javob = 4),
        x(6, 2, 25, null, "media").copy(media = buildJsonObject { put("mime", "application/pdf"); put("nom", "AOSR-12 armatura.pdf"); put("bayt", 1_300_000) }),
    )

    private fun klient() = SuhbatXabarKlient({ b ->
        val json = SUHBAT_TEST_JSON
        val javob = when (b["amal"].toString().trim('"')) {
            "tarix" -> """{"ok":true,"yana":false,"xabarlar":${json.encodeToString(kotlinx.serialization.builtins.ListSerializer(SuhbatXabar.serializer()), xabarlar)}}"""
            "info" -> """{"ok":true,"info":{"id":"dm-1-2","turi":"dm","azolar":[{"u":1,"oqilgan":6},{"u":2,"oqilgan":6}]}}"""
            "kartalar" -> """{"ok":true,"kartalar":[{"jadval":"t2_akt","id":7,"ochiq":true,"obyekt_id":3,"obyekt":"Maktab, 2-blok","raqam":"4","nom":"Bajarilgan ishlar akti","oy":"2026-12-01","ichki_holat":"submitted","holat":"qoralama","amal":{"kalit":"zanjir","id":5}}]}"""
            else -> """{"ok":true}"""
        }
        SuhbatXabarKlient.javob(200, javob)
    })

    private val media = object : SuhbatMediaYol {
        override suspend fun yukla(suhbat: String, klientId: String, fayl: SuhbatFayl, matn: String?, javobSeq: Long?): SuhbatNatija<SuhbatXabar> = SuhbatNatija.Tarmoq
        override suspend fun ol(suhbat: String, seq: Long): SuhbatNatija<ByteArray> = SuhbatNatija.Tayyor(surat())
    }

    private fun j(s: String) = kotlinx.serialization.json.Json.parseToJsonElement(s)

    /** [boglangan]=false: havolalar o'qilmaydi (eski server) -> oddiy bo'limlar; true: saytdagidek loyiha › shartnoma › obyekt guruhlari. */
    private fun soxtaApi(boglangan: Boolean) = java.lang.reflect.Proxy.newProxyInstance(BffApi::class.java.classLoader, arrayOf(BffApi::class.java)) { _, _, a ->
        when {
            !boglangan -> ApiResult(503, null)
            a[0] == "/api/suhbat-bog" -> ApiResult(200, j("""{"ok":true,"boglar":[{"suhbat":"dm-1-3","loyiha_id":null,"shartnoma_id":null,"obyekt_id":3},{"suhbat":"g-00000000-0000-0000-0000-000000000001","loyiha_id":null,"shartnoma_id":10,"obyekt_id":null}]}"""))
            a[0] == "/api/kesh" -> ApiResult(200, j("""{"ok":true,"natija":{"ok":true,"loyihalar":[{"id":1,"nom":"Navoiy bog‘i","holat":"faol"}],"shartnomalar":[{"id":10,"nom":"Bosh pudrat","raqam":"17","loyiha_id":1}],"obyektlar":[{"id":3,"loyiha_id":1,"shartnoma_id":10}],"razdellar":{}}}"""))
            else -> ApiResult(503, null)
        }
    } as BffApi

    private val api = soxtaApi(false)
    private val guruh = "g-00000000-0000-0000-0000-000000000001"
    private val holat = SuhbatRoyxatHolat(
        men = 1,
        royxat = listOf(
            RoyxatElement("dm-1-2", "dm", null, null, 2, 6, hozir - 25 * 60_000, 2, "📎 AOSR-12 armatura.pdf", 4, 2),
            RoyxatElement(guruh, "guruh", "Maktab qurilishi: brigada", 7, null, 3, hozir - 100 * 60_000, 3, "Ertaga soat 8:00 da yig‘ilish.", 3, 0),
            RoyxatElement("dm-1-3", "dm", null, null, 3, 1, hozir - 26 * 3_600_000, 1, "F-2 qoralamasi tayyor, ko‘rib chiqing.", 1, 0),
            RoyxatElement("dm-1-4", "dm", null, null, 4, 9, hozir - 50 * 3_600_000, 4, "Sement kelishi kechikadi.", 0, 9),
        ),
        profillar = mapOf("2" to SuhbatProfil(2, "Aziz Karimov", "aziz_prorab"), "3" to SuhbatProfil(3, "Dilnoza (PTO)"), "4" to SuhbatProfil(4, "Sardor (ta’minot)")),
        sozlama = mapOf("dm-1-2" to SuhbatSozlama(qadalgan = true), "dm-1-4" to SuhbatSozlama(ovozsiz = true)),
    )

    private fun yoz(dir: File, nom: String, w: Int, h: Int, dark: Boolean, content: @androidx.compose.runtime.Composable () -> Unit) {
        val scene = ImageComposeScene(w * 2, h * 2, Density(2f)) { QuraiTheme(dark, variantA = true) { content() } }
        try {
            var t = 0L
            repeat(30) { scene.render(t); t += 100_000_000; Thread.sleep(20) }
            File(dir, "$nom.png").writeBytes(scene.render(t).encodeToData(EncodedImageFormat.PNG, 100)!!.bytes)
        } finally { scene.close() }
    }

    @Test fun rasmlar() {
        val dir = System.getenv("QURAI_SUHBAT_SKRIN")?.let(::File)
        assumeTrue(dir != null)
        dir!!.mkdirs()
        val papka = kotlin.io.path.createTempDirectory("suhbat-skrin").toFile()
        val navbat = SuhbatNavbat({ klient() }, { media }, papka, cipher, { "demo" })
        navbat.qoralamaYoz("dm-1-3", "Ertaga yuboraman")
        val platforma = SuhbatPlatforma({ b, px -> rasmOch(b, px) }, { _, _, _ -> true })
        for ((dark, lang) in listOf(false to Lang.Uz, true to Lang.Ru)) {
            val q = "${if (dark) "dark" else "light"}-${lang.code}"
            yoz(dir, "telefon-royxat-$q", 390, 844, dark) {
                SuhbatRoyxatEkran(holat, QSuhbatHolat.Tayyor, lang, navbat, klient(), true, api, null, listOf(BoshObyekt(3, "Maktab, 2-blok")), { _, _ -> }, { _, _ -> }, {}, onBitim = {}, onYangi = {})
            }
            yoz(dir, "telefon-oyna-$q", 390, 844, dark) {
                SuhbatOynaEkran("dm-1-2", "Aziz Karimov", holat, lang, klient(), media, navbat, null, true, platforma, {}, {}, {}, biriktirish = listOf("Rasm" to {}))
            }
            yoz(dir, "kompyuter-$q", 1100, 760, dark) {
                androidx.compose.foundation.layout.Row(Modifier.fillMaxSize()) {
                    SuhbatRoyxatEkran(holat, QSuhbatHolat.Tayyor, lang, navbat, klient(), true, api, null, listOf(BoshObyekt(3, "Maktab, 2-blok")), { _, _ -> }, { _, _ -> }, {}, Modifier.weight(0.32f), tanlangan = "dm-1-2")
                    androidx.compose.foundation.layout.Box(Modifier.weight(0.68f)) {
                        SuhbatOynaEkran("dm-1-2", "Aziz Karimov", holat, lang, klient(), media, navbat, null, true, platforma, null, {}, {})
                    }
                }
            }
        }
        for ((dark, lang) in listOf(false to Lang.Uz, true to Lang.Ru)) {
            yoz(dir, "telefon-boglangan-${if (dark) "dark" else "light"}-${lang.code}", 390, 844, dark) {
                SuhbatRoyxatEkran(holat, QSuhbatHolat.Tayyor, lang, navbat, klient(), true, soxtaApi(true), 7L, listOf(BoshObyekt(3, "Maktab, 2-blok")), { _, _ -> }, { _, _ -> }, {}, onBitim = {}, onYangi = {})
            }
        }
        // Offline: a message that did not go out stays with «retry».
        val oflayn = SuhbatXabarKlient({ b -> if (b["amal"].toString().contains("tarix")) SuhbatXabarKlient.javob(200, """{"ok":true,"xabarlar":[]}""") else SuhbatNatija.Tarmoq })
        val navbat2 = SuhbatNavbat({ oflayn }, { media }, kotlin.io.path.createTempDirectory("suhbat-skrin2").toFile(), cipher, { "demo" })
        navbat2.qosh("dm-1-2", "Beton 14:00 da keladi, nasos tayyor turing.", null)
        yoz(dir, "telefon-yuborilmadi-light-uz", 390, 844, false) {
            SuhbatOynaEkran("dm-1-2", "Aziz Karimov", holat, Lang.Uz, oflayn, media, navbat2, null, false, platforma, {}, {}, {})
        }
    }
}

private val SUHBAT_TEST_JSON = kotlinx.serialization.json.Json { ignoreUnknownKeys = true; encodeDefaults = true }
