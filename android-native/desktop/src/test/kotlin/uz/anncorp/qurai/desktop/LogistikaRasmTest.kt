package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import java.io.File
import java.time.Instant
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.logistika.BekatRoyxati
import uz.anncorp.qurai.ui.logistika.BuyurtmaEkran
import uz.anncorp.qurai.ui.logistika.BuyurtmaHolat
import uz.anncorp.qurai.ui.logistika.DoskaEkran
import uz.anncorp.qurai.ui.logistika.KattaTugma
import uz.anncorp.qurai.ui.logistika.ManzilBlok
import uz.anncorp.qurai.ui.logistika.NavigatorTugma
import uz.anncorp.qurai.ui.logistika.QadamYoli
import uz.anncorp.qurai.ui.logistika.RuxsatKarta
import uz.anncorp.qurai.ui.logistika.YuborilmadiBlok
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.BytesResult
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.logistika.Bekat
import uz.anncorp.smeta.feature.logistika.Buyurtma
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import uz.anncorp.qurai.ui.logistika.HaydovchiMen
import uz.anncorp.qurai.ui.logistika.TorQobiqKorinish
import uz.anncorp.qurai.ui.logistika.UchQadam
import uz.anncorp.qurai.ui.logistika.YaqinKarta
import uz.anncorp.smeta.core.qobiq.TorRollar
import uz.anncorp.smeta.core.qobiq.TorTab
import uz.anncorp.smeta.feature.haydovchi.YtMashina
import uz.anncorp.smeta.feature.haydovchi.YtProfil
import uz.anncorp.smeta.feature.haydovchi.YtProfilJavob
import uz.anncorp.smeta.feature.logistika.YaqinYuk
import uz.anncorp.qurai.ui.logistika.DaromadBlok
import uz.anncorp.qurai.ui.logistika.BoshXabar
import uz.anncorp.qurai.ui.logistika.HaydovchiRoyxatForma
import uz.anncorp.smeta.feature.haydovchi.MashinaKirim
import uz.anncorp.qurai.ui.logistika.LiniyaKarta
import uz.anncorp.qurai.ui.logistika.TaklifKarta
import uz.anncorp.smeta.feature.logistika.Daromad
import uz.anncorp.smeta.feature.logistika.Taklif
import uz.anncorp.smeta.feature.logistika.Joy
import uz.anncorp.smeta.feature.logistika.LG_PATH
import uz.anncorp.smeta.feature.logistika.Nuqta
import uz.anncorp.smeta.feature.logistika.haydovchiAmal
import uz.anncorp.smeta.feature.logistika.haydovchiTugmaMatni
import uz.anncorp.smeta.feature.logistika.keyingiManzil

/** The logistics screens drawn off-screen over a synthetic server (no app, no session): phone and desktop, light and dark, uz and ru. */
class LogistikaRasmTest {
    private fun json(s: String, st: Int = 200) = ApiResult(st, Json.parseToJsonElement(s))

    private inner class Server(val toliq: Boolean) : BffApi {
        private fun yuk(id: Int, nom: String, holat: String, ob: Int, extra: String) =
            """{"id":$id,"nom":"$nom","holat":"$holat","tonna":20,"a_nom":"Namuna karyer","b_nom":"Namuna maktab","obyekt_id":$ob,$extra"takliflar":0}"""
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            val o = body?.jsonObject
            return when {
                path == LG_PATH && !toliq -> json("""{"ok":false,"code":"TARGET_INVALID"}""", 400)
                path == LG_PATH && o?.get("amal")?.jsonPrimitive?.content == "joylar_ol" -> json("""{"ok":true,"natija":{"ok":true,"joylar":[{"id":1,"tur":"sklad","nom":"Markaziy sklad","manzil":"Sanoat hududi","lat":40.1,"lng":65.3}]}}""")
                path == LG_PATH -> json(
                    """{"ok":true,"natija":{"ok":true,"yuklar":[""" + listOf(
                        yuk(1, "Qum", "yolda", 1, """"kerak_vaqt":"2026-12-22T10:00:00+05:00","bron":{"qadam":"yolda","haydovchi":"Namuna Haydovchi","mashina":"01 A 001 AA"},"bekat_jami":3,"bekat_tushirildi":1,"""),
                        yuk(2, "Sement", "elon", 1, ""),
                        yuk(3, "Armatura", "bron", 2, """"bron":{"qadam":"keldi","haydovchi":"Ikkinchi Haydovchi","mashina":"01 B 002 BB"},"""),
                        yuk(4, "G‘isht", "yetkazildi", 2, ""),
                    ).joinToString(",") + """],"mashinalar":[{"id":1,"raqam":"01 A 001 AA","holat":"band"},{"id":2,"raqam":"01 C 003 CC","holat":"bosh"},{"id":3,"raqam":"01 D 004 DD","holat":"remontda"}]}}""",
                )
                path == "/api/kesh" -> json(
                    """{"ok":true,"natija":{"loyihalar":[{"id":1,"nom":"Namuna loyiha"}],"shartnomalar":[{"id":1,"nom":"Qurilish ishlari","raqam":"7","loyiha_id":1}],"obyektlar":[{"id":1,"shartnoma_id":1,"loyiha_id":1},{"id":2,"shartnoma_id":1,"loyiha_id":1}],"razdellar":{}}}""",
                )
                o?.get("soro")?.jsonPrimitive?.content == "yb_ol_v1" -> json("""{"ok":true,"natija":{"ok":true,"yuklar":[{"id":1,"nom":"Qum","holat":"elon","a_nom":"Namuna karyer","b_nom":"Namuna maktab","b_obyekt_id":1,"tonna":20,"faol_takliflar":2}]}}""")
                o?.get("jadval")?.jsonPrimitive?.content == "t2_obyekt" -> json("""{"ok":true,"qatorlar":[{"id":1,"nom":"Namuna maktab","lat":40.1,"lng":65.3},{"id":2,"nom":"Namuna bog‘cha","lat":40.2,"lng":65.4}]}""")
                else -> json("""{"ok":false}""", 400)
            }
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
        override suspend fun bffBytes(path: String, maxBytes: Long) = BytesResult(404, null)
    }

    private fun chiz(nom: String, w: Int, h: Int, lang: Lang, dark: Boolean, body: @Composable () -> Unit): ByteArray {
        val scene = ImageComposeScene(w * 2, h * 2, Density(2f)) { QuraiTheme(dark, variantA = true) { Box(Modifier.fillMaxSize().background(Q.colors.bg)) { body() } } }
        try {
            var png = ByteArray(0)
            for (i in 1..30) { Thread.sleep(10); png = scene.render(i * 50_000_000L).encodeToData(EncodedImageFormat.PNG)!!.bytes }
            System.getenv("KOZ_DIR")?.takeIf { it.isNotBlank() }?.let { File(it).apply { mkdirs() }.resolve("$nom-${lang.code}-${if (dark) "tun" else "kun"}.png").writeBytes(png) }
            return png
        } finally { scene.close() }
    }

    private val bekatlar = listOf(
        Bekat(1, 1, 1, "Namuna maktab", 8.0, Nuqta(40.1, 65.3), true, true), Bekat(2, 1, 2, "Namuna bog‘cha", 7.0, Nuqta(40.2, 65.4), false, false),
        Bekat(3, 1, 3, "Markaziy sklad", 5.0, Nuqta(40.3, 65.5), false, false),
    )

    @Composable
    private fun Haydovchi(lang: Lang, joriy: String, ruxsat: Boolean, yuborilmadi: Boolean) {
        val bk = if (joriy == "yolda") bekatlar else emptyList()
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (ruxsat) RuxsatKarta(lang, {}, {})
            Text("Qum · 20 t", style = Q.type.titleMedium, color = Q.colors.text)
            QadamYoli(joriy, lang)
            val m = keyingiManzil(joriy, "Namuna karyer", Nuqta(40.0, 65.0), "Namuna maktab", Nuqta(40.1, 65.3), bk)
            ManzilBlok(m, lang)
            BekatRoyxati(bk, lang)
            if (joriy != "keldi") NavigatorTugma(lang, {})
            if (yuborilmadi) YuborilmadiBlok(lang, {})
            val amal = haydovchiAmal(joriy, if (joriy == "bron") "keldi" else "yetkazdi", bk)!!
            KattaTugma(SiteI18n.t(haydovchiTugmaMatni(amal), lang), {})
        }
    }

    @Test fun haydovchi_va_buyurtma_va_doska_chiziladi() {
        val hozir = { Instant.parse("2026-12-23T08:00:00Z") }
        val toldirilgan = BuyurtmaHolat().apply { b = Buyurtma("Qum", a = Joy("obyekt", "Namuna karyer", null, Nuqta(40.0, 65.0), null), tonna = "20", sana = "2026-12-24") }
        for (dark in listOf(false, true)) for (lang in listOf(Lang.Uz, Lang.Ru)) {
            assertTrue(chiz("haydovchi-bron", 390, 844, lang, dark) { Haydovchi(lang, "bron", ruxsat = true, yuborilmadi = false) }.size > 10_000)
            val q = TorRollar.HAYDOVCHI
            val profil = YtProfilJavob(YtProfil(1, "Namuna Haydovchi", "yakka", 4.8, "+998 90 000 00 00", 12), listOf(YtMashina(1, "01 A 001 AA", "Samosval", 20.0)))
            fun tab(nom: String, t: TorTab, mazmun: @Composable () -> Unit) = assertTrue(chiz("rejim-$nom", 390, 844, lang, dark) {
                TorQobiqKorinish(q, t, lang, {}) { mazmun() }
            }.size > 10_000)
            tab("yuklar", TorTab.YUKLAR) {
                Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    LiniyaKarta(true, false, lang, {})
                    TaklifKarta(Taklif(1, "Qum", "Namuna karyer", "Namuna maktab", 2.4, 18.0, 20.0, null, "2026-12-24", 450000.0, 60), lang, false, {}, {})
                    YaqinKarta(YaqinYuk(2, "Sement", "Namuna zavod", "Namuna bozor", 6.0, 32.0, 10.0, null, "2026-12-24", null, false), lang, false, {})
                }
            }
            tab("reys", TorTab.REYS) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    QadamYoli("yuklandi", lang)
                    ManzilBlok(keyingiManzil("yuklandi", "Namuna karyer", null, "Namuna maktab", null, emptyList()), lang)
                    NavigatorTugma(lang, {})
                    KattaTugma(SiteI18n.t("Yo‘lga chiqdim", lang), {})
                }
            }
            tab("daromad", TorTab.DAROMAD) {
                Column(Modifier.padding(16.dp)) { DaromadBlok(Daromad(1, 450000.0, 0), Daromad(6, 2_700_000.0, 1), lang) }
            }
            tab("men", TorTab.MEN) { HaydovchiMen(profil, lang, lang.code, if (dark) "DARK" else "LIGHT", {}, {}, {}, {}, {}, {}) }
            assertTrue(chiz("rejim-uch-qadam", 390, 844, lang, dark) { UchQadam(lang, {}) }.size > 10_000)
            tab("reys-bosh", TorTab.REYS) { BoshXabar("Hozir reys yo‘q.", lang, tugma = "Yuk topish", onTugma = {}) }
            fun forma(k: MashinaKirim, malum: Boolean): @Composable () -> Unit = { HaydovchiRoyxatForma(k, false, malum, false, null, lang, {}, {}, {}, {}, {}) }
            assertTrue(chiz("royxat-bosh", 390, 1100, lang, dark, forma(MashinaKirim(), false)).size > 10_000)
            val toliq = MashinaKirim("Namuna Haydovchi", "+998 90 000 00 00", "samosval", "20", "01A123BC")
            assertTrue(chiz("royxat-toliq", 390, 1000, lang, dark, forma(toliq, true)).size > 10_000)
            assertTrue(chiz("royxat-desktop", 1280, 900, lang, dark, forma(toliq, true)).size > 10_000)
            assertTrue(chiz("haydovchi-taklif", 390, 844, lang, dark) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    LiniyaKarta(true, false, lang, {})
                    TaklifKarta(Taklif(1, "Qum", "Namuna karyer", "Namuna maktab", 2.4, 18.0, 20.0, null, "2026-12-24", 450000.0, 60), lang, false, {}, {})
                }
            }.size > 10_000)
            assertTrue(chiz("haydovchi-oflayn", 390, 844, lang, dark) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { LiniyaKarta(false, false, lang, {}); DaromadBlok(null, Daromad(3, 900000.0, 1), lang) }
            }.size > 10_000)
            assertTrue(chiz("haydovchi-yolda", 390, 844, lang, dark) { Haydovchi(lang, "yolda", ruxsat = false, yuborilmadi = true) }.size > 10_000)
            assertTrue(chiz("buyurtma-telefon", 390, 844, lang, dark) { BuyurtmaEkran(Server(false), 1, lang, toldirilgan, joyHozir = { it(null) }) }.size > 10_000)
            assertTrue(chiz("doska-desktop", 1280, 900, lang, dark) { DoskaEkran(Server(true), 1, lang, hozir = hozir, onBuyurtma = {}, onXarita = {}) }.size > 10_000)
            assertTrue(chiz("doska-eski-server", 390, 844, lang, dark) { DoskaEkran(Server(false), 1, lang, hozir = hozir, onBuyurtma = {}, onXarita = {}) }.size > 10_000)
        }
    }

    @Test fun matnlar_tarjima_qilingan() {
        val m = File("../nazorat-ui/kotlin/uz/anncorp/qurai/ui/logistika").listFiles()!!.flatMap { f -> Regex("""\bt\("([^"]+)"""").findAll(f.readText()).map { it.groupValues[1] }.toList() }.distinct()
        assertTrue(m.size > 20)
        for (l in listOf(Lang.Ru, Lang.En)) assertEquals(l.code, emptyList<String>(), m.filterNot { SiteI18n.has(it, l) || it == "t" })
    }
}
