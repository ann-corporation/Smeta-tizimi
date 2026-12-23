package uz.anncorp.qurai.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import java.io.File
import kotlin.test.Test
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import uz.anncorp.qurai.ui.aosr.AosrApi
import uz.anncorp.qurai.ui.aosr.AosrBolimi
import uz.anncorp.qurai.ui.aosr.AosrContext
import uz.anncorp.qurai.ui.aosr.AosrHayotAmallari
import uz.anncorp.qurai.ui.aosr.AosrObyekt
import uz.anncorp.qurai.ui.aosr.AosrQarzEkran
import uz.anncorp.qurai.ui.aosr.AosrSifatEkran
import uz.anncorp.qurai.ui.aosr.AosrUploader
import uz.anncorp.qurai.ui.aosr.parseAkt
import uz.anncorp.qurai.ui.components.QIconButton
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.nav.QBoshRoyxat
import uz.anncorp.qurai.ui.nav.QMarkaz
import uz.anncorp.qurai.ui.nav.QQobiqChip
import uz.anncorp.qurai.ui.nav.QQobiqTelefon
import uz.anncorp.qurai.ui.nav.QRailItem
import uz.anncorp.qurai.ui.nav.QTepaQator
import uz.anncorp.qurai.ui.screens.QSuhbatHolat
import uz.anncorp.qurai.ui.screens.QSuhbatQator
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QuraiTheme

/**
 * Eyes-on harness for the ui-common screens (AOSR register and life cycle, document debt, quality and geodesy, phone home with the centre
 * scanner button): SYNTHETIC answers only, PNG at phone 390x844 and desktop 1280x800, dark and light, uz and ru. Runs only with KOZ_DIR.
 */
class KozAosrRasmTest {
    private val json = Json
    private val obyektNomi = "Namunaviy 45-sonli umumta’lim maktabi binosini kapital ta’mirlash"

    private val ruLugat: Map<String, String> by lazy {
        json.parseToJsonElement(File("../shared/src/main/resources/site-i18n/ru.json").readText()).jsonObject.mapValues { it.value.jsonPrimitive.content }
    }

    private fun javob(path: String, body: JsonObject?): String? {
        fun s(k: String) = (body?.get(k) as? JsonPrimitive)?.content
        return when {
            path.startsWith("/api/hujjat-nazorat") -> QARZ
            path.startsWith("/api/tomon") -> """{"ok":true,"qatorlar":[]}"""
            s("soro") == "sklad_kirish_nazorat_royxat_v1" -> NAZORAT
            s("soro") == "aosr_ijro_royxat_v1" -> IJRO
            s("soro") == "aosr_sana_muammo_v1" -> """{"ok":true,"natija":{"ok":true,"jami":{"teskari":1,"kelajak":0,"sanasiz":2},"aktlar":[]}}"""
            s("jadval") == "t2_aosr_reestr_v2" -> """{"ok":true,"qatorlar":[$AKT1,$AKT2,$AKT3]}"""
            s("jadval") != null -> """{"ok":true,"qatorlar":[]}"""
            else -> null
        }
    }

    private fun ctx(t: (String) -> String): AosrContext {
        val tr = KTransport { path, _, body ->
            val j = javob(path, body as? JsonObject)
            if (j == null) KRes(404, null, null) else KRes(200, json.parseToJsonElement(j), null)
        }
        return AosrContext(
            api = AosrApi(tr, 1L) { "00000000-0000-4000-8000-000000000001" },
            obyektlar = listOf(AosrObyekt(101, obyektNomi), AosrObyekt(102, "Namuna bog‘cha binosi")), obyektBoshlang = 101, role = "boss",
            t = t, nowMillis = { 1_797_753_600_000L }, uploader = AosrUploader { _, _, _, _ -> KOut.Ok(1L) }, pickFile = { null }, openWeb = {},
        )
    }

    @Composable private fun Sahifa(content: @Composable () -> Unit) = Box(Modifier.fillMaxSize()) {
        Column(Modifier.widthIn(max = 900.dp).verticalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
    }

    @Composable private fun Bosh() = QQobiqTelefon(
        tablar = listOf(
            QRailItem("bosh", "Bosh", QIcons.House), QRailItem("suhbat", "Suhbat", QIcons.MessageSquare), QRailItem("asboblar", "Asboblar", QIcons.Wrench),
            QRailItem("ai", "AI", QIcons.Sparkles), QRailItem("men", "Men", QIcons.User),
        ),
        tanlangan = "bosh", onTanla = {}, nishonlar = mapOf("bosh" to 3), markaz = QMarkaz(QIcons.Camera, "Skaner", {}),
        topBar = {
            androidx.compose.foundation.layout.Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("QURAI", Modifier.weight(1f), style = Q.type.titleLarge, fontWeight = FontWeight.Bold, color = Q.colors.text)
                QIconButton(QIcons.Search, "Qidirish", {}, tint = Q.colors.text)
                QIconButton(QIcons.Plus, "Qo‘shish", {}, tint = Q.colors.text)
                QIconButton(QIcons.Bell, "Bildirishnomalar", {}, tint = Q.colors.text)
            }
        },
    ) {
        QBoshRoyxat(
            tepa = listOf(QTepaQator("kutilmoqda", "Kutilmoqda", QIcons.History, 3), QTepaQator("ai", "QURAI AI", QIcons.Bot)),
            onTepa = {}, chiplar = listOf(QQobiqChip("hammasi", "Hammasi", 4), QQobiqChip("obyektlar", "Obyektlar", 2)), chip = "hammasi", onChip = {},
            qatorlar = listOf(
                QSuhbatQator("o:1", obyektNomi, "Smeta tayyor · F-2: 4 ta", "14:20", 0, obyekt = true),
                QSuhbatQator("c:1", "Texnadzor guruhi", "Akt №12 bo‘yicha izoh qoldirildi", "13:05", 4, guruh = true),
                QSuhbatQator("o:2", "Namuna bog‘cha binosi", "Fakt kiritilmoqda", "kecha", 0, obyekt = true),
                QSuhbatQator("c:2", "Sinov Xodimov", "Beton ertaga soat 9 da keladi", "kecha", 8),
            ),
            holat = QSuhbatHolat.Tayyor, onOch = {},
        )
    }

    @Test fun rasmlar() {
        val papka = System.getenv("KOZ_DIR")?.takeIf { it.isNotBlank() } ?: return
        val out = File(papka).also { it.mkdirs() }
        val filtr = System.getenv("KOZ_FILTR").orEmpty()
        val telBoy = System.getenv("KOZ_BOY")?.toIntOrNull() ?: 844
        fun rasm(nom: String, desk: Boolean, dark: Boolean, boy: Int, content: @Composable () -> Unit) {
            val zich = if (desk) 1f else 2f
            val w = if (desk) 1280 else 390
            val h = if (desk) 800 else boy
            val scene = ImageComposeScene((w * zich).toInt(), (h * zich).toInt(), Density(zich)) { QuraiTheme(dark, variantA = true) { content() } }
            try {
                var oldin: ByteArray? = null; var barqaror = 0; var vaqt = 0L; var png = ByteArray(0)
                for (i in 0 until 40) {
                    Thread.sleep(25); vaqt += 100_000_000L
                    png = scene.render(vaqt).encodeToData(org.jetbrains.skia.EncodedImageFormat.PNG)!!.bytes
                    barqaror = if (oldin != null && oldin.contentEquals(png)) barqaror + 1 else 0
                    oldin = png
                    if (i > 6 && barqaror >= 3) break
                }
                File(out, "$nom-${if (desk) "desk" else "tel"}-${if (dark) "tun" else "kun"}.png").writeBytes(png)
            } finally { scene.close() }
        }
        for (lang in listOf("uz", "ru")) {
            val t: (String) -> String = { k -> if (lang == "uz") k else ruLugat[k] ?: k }
            val akt = parseAkt(json.parseToJsonElement(AKT1).jsonObject)!!
            val kadrlar: List<Pair<String, @Composable () -> Unit>> = listOf(
                "aosr-reestr" to { AosrBolimi(ctx(t)) },
                "aosr-hayot" to { val c = ctx(t); AosrHayotAmallari(c, akt, listOf(akt), true) {} },
                "hujjat-qarzi" to { val c = ctx(t); AosrQarzEkran(c, c.obyektlar.first()) },
                "sifat-geodeziya" to { val c = ctx(t); AosrSifatEkran(c, c.obyektlar.first()) },
            )
            for (desk in listOf(false, true)) for (dark in listOf(true, false)) {
                for ((nom, k) in kadrlar) if (nom.contains(filtr)) rasm("$lang-$nom", desk, dark, telBoy) { Sahifa { k() } }
                if (!desk && lang == "uz" && "bosh".contains(filtr)) rasm("uz-bosh-skaner", false, dark, 844) { Bosh() }
            }
        }
    }

    private companion object {
        const val AKT1 = """{"id":1,"kompaniya_id":1,"obyekt_id":101,"raqam":"1","sana":"2026-12-10","tur":"aosr","holat":"yangi","versiya":1,"ish_nomi":"Poydevor ostiga shag‘al yostig‘ini yotqizish va zichlash","ish_tavsifi":"Qalinligi 100 mm","boglangan_qator_soni":2,"skan_bor":false}"""
        const val AKT2 = """{"id":2,"kompaniya_id":1,"obyekt_id":101,"raqam":"3","sana":"2026-12-12","tur":"aosr","holat":"qogoz","versiya":2,"ish_nomi":"Monolit temirbeton poydevor armaturasini o‘rnatish","boglangan_qator_soni":1,"skan_bor":true}"""
        const val AKT3 = """{"id":3,"kompaniya_id":1,"obyekt_id":101,"raqam":"4","tur":"aosr","holat":"tasdiqlangan","versiya":1,"ish_nomi":"Gidroizolyatsiya ishlari","boglangan_qator_soni":0}"""
        const val NAZORAT = """{"ok":true,"natija":{"ok":true,"yozuvlar":[{"id":1,"harakat_id":11,"kirim_sana":"2026-12-15","nomi":"Sement portland M500 D0 qoplarda, 50 kg","birligi":"t","miqdor":12.5,"yetkazuvchi":"Namuna yetkazib beruvchi MChJ","natija":"izohli","tekshiruv_sana":"2026-12-16","holat":"faol","sertifikat_raqam":"SF-100","sertifikat_amal_gacha":"2027-06-01","izoh":"2 qop namlangan"},
          {"id":2,"harakat_id":12,"kirim_sana":"2026-12-18","nomi":"Armatura A500C 12 mm","birligi":"t","miqdor":3,"natija":"rad","tekshiruv_sana":"2026-12-18","holat":"faol"}],"karantin":[{"nomi":"Armatura A500C 12 mm","birligi":"t","miqdor":3,"sabab":"Sertifikat yo‘q"}]}}"""
        const val IJRO = """{"ok":true,"natija":{"ok":true,"sxemalar":[{"id":1,"nom":"Poydevor ijro sxemasi, A-D o‘qlari bo‘yicha","raqam":"5","sana":"2026-12-11","aosr_raqam":"1","chizdi_fio":"Sinov Muhandisov","olchov_soni":24,"chetda_soni":2}],
          "geodez":[{"id":1,"tur":"razbivka","raqam":"2","sana":"2026-12-01","joy":"A o‘qi","asbob_nom":"Taxeometr","bajardi_fio":"Namuna Geodezist","nuqta_soni":18,"chetda_soni":0}]}}"""
        const val QARZ = """{"ok":true,"hisoblanmoqda_soni":1,"obyektlar":[{"obyekt_id":101,"obyekt_nom":"Namuna maktab","holat":"tayyor","hujjatlar":[{"tur":"aosr","kerak":42,"bor":30,"yoq":12,"sanasiz":3,"imzosiz":7,"skansiz":9},{"tur":"ijro_sxema","kerak":20,"bor":11,"yoq":9,"sanasiz":0,"imzosiz":2,"skansiz":4},{"tur":"laboratoriya","kerak":null,"bor":5,"yoq":null,"sanasiz":1,"imzosiz":null,"skansiz":null}]}],
          "natija":{"juftlar":[{"obyekt_nom":"Namuna maktab","a_kod":"Е06-01","a_nom":"Beton quyish","b_kod":"Е06-02","b_nom":"Beton quyish (qo‘shimcha)","birlik":"m3","hajm":12.5}],"fakt_akt_yoq":[{"obyekt_nom":"Namuna maktab","nom":"G‘isht devor terish, qalinligi 380 mm","birlik":"m3","fakt_hajm":44.2}],"akt_fakt_yoq":[{"obyekt_nom":"Namuna maktab","raqam":"9","qator_nom":"Tom yopish"}]}}"""
    }
}
