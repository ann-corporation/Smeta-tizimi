package uz.anncorp.qurai.desktop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import java.io.File
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assume.assumeTrue
import org.junit.Test
import uz.anncorp.qurai.ui.nazorat.HseBugunEkrani
import uz.anncorp.qurai.ui.nazorat.KunlikHisobotEkrani
import uz.anncorp.qurai.ui.nazorat.KunlikYozuvPaneli
import uz.anncorp.qurai.ui.nazorat.NazoratKorinishEkrani
import uz.anncorp.qurai.ui.nazorat.NazoratRoyxati
import uz.anncorp.qurai.ui.nazorat.NimaYangiOyna
import uz.anncorp.qurai.ui.nazorat.SizBerish
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.nazorat.HseBugunMalumot
import uz.anncorp.smeta.core.nazorat.HseOdam
import uz.anncorp.smeta.core.nazorat.NKorinish
import uz.anncorp.smeta.core.nazorat.NMatn
import uz.anncorp.smeta.core.nazorat.NazoratManba
import uz.anncorp.smeta.core.nazorat.NazoratTuri
import uz.anncorp.smeta.core.nazorat.YangilikXotira
import uz.anncorp.smeta.core.skaner.QrAmal
import uz.anncorp.smeta.core.skaner.QrImzo
import uz.anncorp.smeta.core.skaner.QrNatija
import uz.anncorp.smeta.core.skaner.QrXulosa
import uz.anncorp.smeta.feature.common.Obj

/**
 * Eyes-on harness: screens of the native waves rendered off-screen with SYNTHETIC data only (no login, no network) as PNG, phone 390x844 and
 * desktop 1280x800, dark and light, uz and ru. Runs only when KOZ_DIR names the output folder (and APPDATA a scratch folder, so the real app
 * data is never touched); KOZ_FILTR limits the screens, KOZ_BOY sets a taller phone viewport to see the whole page.
 */
class KozRasmTest {
    private val json = Json

    private fun js(s: String): JsonElement = json.parseToJsonElement(s)

    /** Canned answers by request; anything else is a 404. */
    private inner class Soxta : BffApi {
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            val o = body as? JsonObject
            fun s(k: String) = (o?.get(k) as? JsonPrimitive)?.content
            val javob = when {
                path == "/api/kesh" -> when (s("rpc")) {
                    "t2_kesh_pul_qotgan_v1" -> QOTGAN
                    "t2_kesh_pul_zarar_v1" -> ZARAR
                    "t2_kesh_pul_kechikish_v1" -> KECHIKISH
                    "t2_kesh_pul_material_farq_v1" -> MATERIAL
                    "t2_kesh_pul_grafik_v1" -> GRAFIK
                    "t2_kesh_pul_oy_kerak_v1" -> OY
                    else -> null
                }?.let { """{"ok":true,"natija":$it}""" }
                path.startsWith("/api/kutilmoqda") -> KUTILMOQDA
                path.startsWith("/api/imzo?amal=mening") -> MENING
                path.startsWith("/api/imzo?amal=nazorat") -> IMZO_NAZORAT
                path == "/api/sb" && s("soro") == "hse_kengaytma_v1" -> HSE
                path == "/api/sb" && s("soro") == "maydon_ol_v1" -> if (s("bolim") == "hisobotlar") HISOBOTLAR else HISOBOT
                else -> null
            }
            return if (javob == null) ApiResult(404, null) else ApiResult(200, js(javob))
        }
    }

    private class Kadr(val nom: String, val deskBody: Boolean = true, val content: @Composable (Lang) -> Unit)

    private fun kadrlar(): List<Kadr> {
        val api = Soxta()
        val views = NazoratTuri.entries.map { v ->
            Kadr("nazorat-${v.name.lowercase()}") { lang -> NazoratKorinishEkrani(v, 1L, NazoratManba(api, NMatn(lang)) { "2026-12-20" }, lang, openWeb = {}) }
        }
        val qr = listOf(
            "haqiqiy" to QrNatija(
                QrXulosa.HAQIQIY, "Bajarilgan ishlar akti (F-2)", "Namuna qurilish-montaj MChJ", "2026-12-18", "2",
                listOf(QrImzo("Sinov Rahbarov", "Rahbar", "Namuna qurilish-montaj MChJ", "2026-12-18T10:00:00Z", QrXulosa.HAQIQIY), QrImzo("Namuna Nazoratchi", "Texnik nazorat", "Namuna buyurtmachi DUK", "2026-12-19T10:00:00Z", QrXulosa.HAQIQIY)),
                amal = QrAmal(QrAmal.Tur.SAYTDA, "https://example.test/t/x"),
            ),
            "ozgargan" to QrNatija(
                QrXulosa.OZGARGAN, "Yashirin ishlar dalolatnomasi", "Namuna qurilish-montaj MChJ", "2026-12-01", "1",
                ozgargan = listOf("Ish qatorlari va hajmlari", "Sanasi"), amal = QrAmal(QrAmal.Tur.JORIY_NUSXA, "https://example.test/t/y"),
            ),
        ).map { (k, n) -> Kadr("qr-$k") { _ -> QrNatijaKorinishi(n) {} } }
        return views + listOf(
            Kadr("nazorat-royxat") { lang -> NazoratRoyxati(lang, "boss", {}, {}) },
        ) + qr + listOf(
            Kadr("kunlik-oqish") { lang -> KunlikHisobotEkrani(api, 1L, 101L, lang, openWeb = {}) },
            Kadr("kunlik-yozish") { lang -> KunlikYozuvPaneli(lang, false, "Hisobot saqlandi".let { NMatn(lang)(it) }, false, 0) {} },
            Kadr("hse-bugun") { lang -> HseBugunEkrani(api, 1L, lang, openWeb = {}) },
            Kadr("siz-berish") { lang ->
                SizBerish(api, NMatn(lang), 1L, HseBugunMalumot(listOf(HseOdam(1, "Sinov Xodimov Namunaviy o‘g‘li", "Balandlikda ishlovchi montajchi"), HseOdam(2, "Namuna Ishchiyev", "Payvandchi")), NKorinish("")), {}, {})
            },
            Kadr("nima-yangi") { lang ->
                val xotira = object : YangilikXotira { override var versiya: String? = null; override var korilgan: Long? = null }
                NimaYangiOyna(lang, "0.4.0", xotira) { YANGILIK }
            },
        )
    }

    /** The screens as the host shows them: page padding, vertical scroll, at most 900 dp wide. */
    @Composable private fun Sahifa(content: @Composable () -> Unit) = Box(Modifier.fillMaxSize()) {
        Column(Modifier.widthIn(max = 900.dp).verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
    }

    @Test fun rasmlar() {
        val papka = System.getenv("KOZ_DIR")
        assumeTrue("KOZ_DIR berilmagan: rasm olinmaydi", !papka.isNullOrBlank())
        assumeTrue("APPDATA vaqtinchalik papka bo'lishi shart", AppPaths.root.absolutePath.contains("Temp", ignoreCase = true))
        val out = File(papka!!).also { it.mkdirs() }
        val filtr = System.getenv("KOZ_FILTR").orEmpty()
        val telBoy = System.getenv("KOZ_BOY")?.toIntOrNull() ?: 844
        fun rasm(nom: String, desk: Boolean, dark: Boolean, content: @Composable () -> Unit) {
            val zich = if (desk) 1f else 2f
            val w = if (desk) 1280 else 390
            val h = if (desk) 800 else telBoy
            val scene = ImageComposeScene((w * zich).toInt(), (h * zich).toInt(), Density(zich)) {
                if (desk) QobiqATheme(dark) { content() } else QuraiTheme(dark, variantA = true) { content() }
            }
            try {
                var oldin: ByteArray? = null; var barqaror = 0; var vaqt = 0L; var png = ByteArray(0)
                for (i in 0 until 40) {
                    Thread.sleep(25); vaqt += 100_000_000L
                    png = scene.render(vaqt).encodeToData(EncodedImageFormat.PNG)!!.bytes
                    barqaror = if (oldin != null && oldin.contentEquals(png)) barqaror + 1 else 0
                    oldin = png
                    if (i > 6 && barqaror >= 3) break
                }
                File(out, "$nom-${if (desk) "desk" else "tel"}-${if (dark) "tun" else "kun"}.png").writeBytes(png)
            } finally { scene.close() }
        }
        val tillar = listOf(Lang.Uz, Lang.Ru)
        for (lang in tillar) {
            DesktopPrefs.chooseLang(lang.code)
            for (desk in listOf(false, true)) for (dark in listOf(true, false)) {
                for (k in kadrlar()) if (k.nom.contains(filtr)) rasm("${lang.code}-${k.nom}", desk, dark) { Sahifa { k.content(lang) } }
                if ("skaner".contains(filtr) || filtr == "skaner") {
                    val sv = Services("http://127.0.0.1:9")
                    val place = Workplace(1L, "Namuna qurilish-montaj MChJ", "pudratchi", "boss")
                    val obj = Obj(101, "Namunaviy 45-sonli umumta’lim maktabi binosini kapital ta’mirlash", null, null, null, null)
                    val ctx = Ctx(sv, Repo(sv), SessionUser(1L, "demo@example.test", "admin", false), place, listOf(obj), obj, 0)
                    rasm("${lang.code}-skaner", desk, dark) { Box(Modifier.fillMaxSize().padding(12.dp)) { SkanerEkran(ctx) } }
                }
            }
        }
        DesktopPrefs.chooseLang("uz")
    }

    private companion object {
        const val OBYEKT = "Namunaviy 45-sonli umumta’lim maktabi binosini kapital ta’mirlash"
        const val QOTGAN = """{"ok":true,
          "f2siz":{"soni":2,"nomalum_soni":1,"ustamali":245600000,"ustamasiz":198000000,"dan":"2026-11-02","narxsiz_qator_soni":3,"top":[{"nom":"$OBYEKT","ustamali":180000000,"qoralama_ustamali":20000000,"dan":"2026-11-02","obyekt_id":1},{"nom":"Namuna yo‘l ta’miri","ustamali":65600000,"dan":"2026-12-01","obyekt_id":2}]},
          "f3siz":{"soni":1,"nomalum_soni":0,"noaniq_soni":0,"ustamali":98000000,"ustamasiz":81000000,"dan":"2026-11-20","top":[{"nom":"Namuna bog‘cha binosi","ustamali":98000000,"akt_soni":2,"dan":"2026-11-20","obyekt_id":3}]},
          "tolanmagan":{"soni":1,"dan":"2026-10-15","shartnomalar":[{"raqam":"12/2026","kontragent":"Namuna buyurtmachi davlat unitar korxonasi","qarz_qqs_bilan":1120000000,"nds_foiz":12,"dan":"2026-10-15"}]},
          "material":{"soni":1,"summa":42000000,"dan":"2026-09-01","top":[{"nomi":"Armatura A500C diametri 12 mm issiq prokat","summa":42000000,"qoldiq":3.45,"birligi":"t","obyekt":"Namuna bog‘cha binosi","dan":"2026-09-01","obyekt_id":3}]},
          "avans":{"soni":1,"summa_qqs_bilan":56000000,"dan":"2026-11-01","top":[{"raqam":"7","kontragent":"Namuna subpudrat MChJ","summa_qqs_bilan":56000000,"dan":"2026-11-01"}]}}"""
        const val ZARAR = """{"ok":true,"obyektlar":[
          {"obyekt_id":1,"nom":"$OBYEKT","xarajat":{"jami":520000000,"kesim":{"ЧЕЛ":140000000,"МАШ":60000000,"МАТ":290000000,"ОБ":0,"SUB":30000000},"yetishmaydi":[]},"foyda":{"ustamali":-42000000},"fakt":{"ustamali":478000000,"ustamasiz":410000000,"kesim":{"chel":120000000,"mash":50000000,"mat":240000000,"ob":0,"subpudrat":0}},"f2":{"ustamali":430000000},"oylar":[],"narx_tasiri":{"summa":18000000,"top":[{"nomi":"Sement M500"}]}},
          {"obyekt_id":2,"nom":"Namuna yo‘l ta’miri","xarajat":{"jami":10000000,"kesim":{},"yetishmaydi":["ЧЕЛ"]},"foyda":{"ustamali":null,"sabab":"xarajat"},"oylar":[],"narx_tasiri":{"top":[]}},
          {"obyekt_id":3,"nom":"Namuna bog‘cha binosi","xarajat":{"jami":80000000,"kesim":{},"yetishmaydi":[]},"foyda":{"ustamali":12500000},"f2":{"ustamali":92500000},"oylar":[],"narx_tasiri":{"top":[]}}]}"""
        const val KECHIKISH = """{"ok":true,"jami":{"kechikkan":5,"sanasiz":2,"ochiq":9,"kim_soni":2},"normalar":{"m29":10,"f2_tasdiq":7},
          "kimlar":[{"kim_tur":"odam","kim":"Sinov Muhandisov Namunaviy","kechikkan":4,"ochiq":6,"sanasiz":1,"eng_kun":23,"ishlar":[{"bosqich":"f2_tasdiq","nom":"F-2 №4 ($OBYEKT)","kech":23,"obyekt_id":1,"summa":180000000},{"bosqich":"m29","nom":"M-29 noyabr","kech":8,"obyekt_id":1,"obyekt":"Namuna bog‘cha binosi"}]},
          {"kim_tur":"rol","kim":"bugalter","kechikkan":1,"ochiq":3,"sanasiz":1,"eng_kun":4,"ishlar":[{"bosqich":"buyurtmachi_tolov","nom":"12/2026 shartnoma qarzi","kech":4,"summa":1120000000}]}]}"""
        const val MATERIAL = """{"ok":true,"qamrov":{"solishtirildi":40,"narxsiz_kirim_soni":3,"kirimsiz_soni":2,"topilmadi_soni":5,"birlik_boshqa_soni":1},
          "royxat":{"ortiq_sarf":{"soni":2,"summa":34500000,"narxsiz_soni":0,"top":[{"nomi":"Sement portland M500 D0 qoplarda","obyekt":"$OBYEKT","asos":12.5,"haqiqiy":19.2,"birligi":"t","summa":21000000,"obyekt_id":1}]},
          "ortiq_olingan":{"soni":1,"summa":8200000,"top":[{"nomi":"G‘isht M150","obyekt":"Namuna bog‘cha binosi","asos":10000,"haqiqiy":12000,"birligi":"dona","summa":8200000,"obyekt_id":3}]},
          "kam_sarf":{"soni":0,"summa":0,"top":[]},"faktsiz":{"soni":1,"summa":null,"narxsiz_soni":1,"top":[{"nomi":"Ruberoid","asos":0,"haqiqiy":40,"birligi":"m2","obyekt_id":1}]}}}"""
        const val GRAFIK = """{"ok":true,"bugun":"2026-12-20","qolgan_soni":0,"obyektlar":[{"ok":true,"bugun":"2026-12-20","obyekt":{"id":1,"nom":"$OBYEKT"},"shartnoma_sana":"2026-12-14","sozlama":[],"razdellar":[{"id":1,"tartib":1,"chel_soat":960},{"id":2,"tartib":2,"chel_soat":0,"summa":5}]}]}"""
        const val OY = """{"ok":true,"material":{"top":[{"nomi":"Armatura A500C diametri 12 mm issiq prokat","olish":6.4,"birligi":"t","summa":76800000,"kech":true},{"nomi":"Beton B25","olish":120,"birligi":"m3","summa":84000000}],"summa":160800000,"narxsiz_soni":1,"smeta_narxli_soni":2,"nds_nomalum_soni":0},"ish_haqi":{"summa":95000000},"mashina":{"summa":31000000},"yetkazuvchi_qarz":{"summa":12000000},"katsiz_soni":0}"""
        const val KUTILMOQDA = """{"ok":true,"jami":2,"qatorlar":[{"tur":"imzo","sarlavha":"F-2 №4, $OBYEKT","kimdan":"Sinov Muhandisov","muddat":"2026-12-10","kechikkan":true,"sahifa":"/admin/f2-tarix"},{"tur":"tasdiq","sarlavha":"Zayavka №18","kimdan":"Ta’minot bo‘limi","muddat":"2026-12-28","sahifa":"/admin/xarid"}]}"""
        const val MENING = """{"ok":true,"imzolar":[{"fayl_nomi":"Akt-sverka_noyabr_Namuna_buyurtmachi_davlat_unitar_korxonasi.pdf","holat":"haqiqiy","vaqt":"2026-12-01T10:00:00Z","imzolovchi_kompaniya":"Namuna qurilish-montaj MChJ","token":"a"},{"fayl_nomi":"F-2 №3.pdf","holat":"hujjat_ozgargan","vaqt":"2026-11-25T10:00:00Z","token":"b"}]}"""
        const val IMZO_NAZORAT = """{"ok":true,"tekshirildi":30,"kutmoqda_jami":3,"kutmoqda":[{"tur":"f2","id":4,"nom":"F-2 №4, $OBYEKT","ozimiz":false,"kompaniya":"Namuna buyurtmachi davlat unitar korxonasi","kun":19,"muddat":"2026-12-05"},{"tur":"shartnoma","id":2,"nom":"Shartnoma 12/2026","ozimiz":true,"kim":"Sinov Rahbarov","kun":6},{"tur":"spisaniya","id":9,"nom":"Spisaniya akti №2","ozimiz":true,"rol":"mjsh","kun":0}],
          "nusxalar":[{"xulosa":"ozgargan","token":"z","hujjat":{"raqam":"3","oy":"2026-11","chiqarilgan":"2026-11-28"},"ozgargan":["qatorlar","narxlar"],"kim":"Sinov Muhandisov"}]}"""
        const val HSE = """{"ok":true,"natija":{"ok":true,"bugun":"2026-12-20","obyektlar":[{"id":1,"nom":"$OBYEKT"}],"odamlar":[{"kadr_id":1,"ism":"Sinov Xodimov Namunaviy o‘g‘li","lavozim":"Montajchi"}],
          "naryadlar":[{"id":1,"raqam":"14","holat":"ochiq","dan":"2026-12-19","gacha":"2026-12-22","ish_turi":"balandlik","obyekt_id":1,"ish_joyi":"3-qavat, A o‘qi","ishlab_chiqaruvchi":"Namuna Brigadir"},{"id":2,"raqam":"11","holat":"ochiq","dan":"2026-12-01","gacha":"2026-12-10","ish_turi":"olovli","obyekt_id":1}],
          "guvohnomalar":[{"id":1,"kadr_id":1,"tur":"tibbiy","amal_gacha":"2026-12-01","bekor":false},{"id":2,"kadr_id":1,"tur":"mm_bilim","amal_gacha":"2027-01-05","bekor":false}],
          "siz":[{"id":1,"kadr_id":1,"kod":"kaska","nom":"Каска защитная","keyingi":"2027-01-10","berildi":"2026-01-10"}]}}"""
        const val HISOBOTLAR = """{"ok":true,"natija":{"ok":true,"qatorlar":[{"id":7,"raqam":"7","sana":"2026-12-20","yaratildi":"2026-12-20T13:00:00Z"},{"id":6,"raqam":"6","sana":"2026-12-19","yaratildi":"2026-12-19T13:00:00Z"}]}}"""
        const val HISOBOT = """{"ok":true,"natija":{"ok":true,"hisobot":{"raqam":"7","sana":"2026-12-20","tarkib":{"izoh":"Beton quyish ob-havo sababli tushdan keyinga qoldi.","odamlar":[{"ism":"Sinov Xodimov Namunaviy o‘g‘li","brigada":"Betonchilar brigadasi","soat":8},{"ism":"Namuna Ishchiyev","soat":0,"sabab":"kasal"}],
          "fakt":[{"nom":"Monolit temirbeton plitalarni quyish, qalinligi 200 mm gacha","kod":"Е06-01-041-01","hajm":24.5,"birlik":"m3"}],"prostoy":[{"sabab":"ob_havo","soat":3,"ish":"Beton quyish"}],"material_sorov":[{"nomi":"Armatura A500C 12 mm","miqdor":2.4,"birlik":"t","kerak_sana":"2026-12-23"}],"texnika":[{"nom":"Avtokran 25 t","raqam":"01 A 000 AA","soat":6}]}}}}"""
        const val YANGILIK = """{"yozuvlar":[{"id":3,"sana":"2026-12-20","sarlavha":"Telefonda «HSE bugun» va SIZ berish","bandlar":["Ochiq naryad-dopusklar va muddati tugayotgan guvohnomalar bitta ekranda.","SIZ berishni ilovaning o‘zidan yozish mumkin."]},{"id":2,"sana":"2026-12-18","sarlavha":"Kunlik hisobotni ilovadan saqlash","bandlar":["Internet bo‘lmasa telefonda navbatda turadi."]}]}"""
    }
}
