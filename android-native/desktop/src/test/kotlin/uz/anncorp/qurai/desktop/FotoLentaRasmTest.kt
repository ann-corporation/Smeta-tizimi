package uz.anncorp.qurai.desktop

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Density
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.nazorat.FotoLentaEkran
import uz.anncorp.qurai.ui.theme.Q
import uz.anncorp.qurai.ui.theme.QuraiTheme
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.BytesResult
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.AsbobKatalog
import uz.anncorp.smeta.feature.foto.FotoYuklagich

/** The phone photo feed drawn off-screen over a synthetic server: pictures really load, a failed one says so. */
class FotoLentaRasmTest {
    private fun surat(w: Int, h: Int, rang: Int): ByteArray {
        val s = org.jetbrains.skia.Surface.makeRasterN32Premul(w, h); s.canvas.clear(rang)
        return s.makeImageSnapshot().encodeToData(EncodedImageFormat.PNG)!!.bytes
    }
    private inner class Server(val royxat: ApiResult) : BffApi {
        val suralgan = CopyOnWriteArrayList<String>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?) = royxat
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(404, null)
        override suspend fun bffBytes(path: String, maxBytes: Long): BytesResult {
            suralgan += path
            return when { path.endsWith("=103") -> BytesResult(503, null); path.endsWith("=104") -> BytesResult(404, null); else -> BytesResult(200, surat(1600, 1200, if (path.endsWith("1")) 0xFF7A9E7E.toInt() else 0xFFB08D57.toInt())) }
        }
    }
    private fun json(s: String) = ApiResult(200, Json.parseToJsonElement(s))
    private val bor = json("""{"ok":true,"jami":6,"fotolar":[""" + (101..106).joinToString(",") {
        """{"id":$it,"document_id":$it,"manba_turi":"fakt","razdel_id":1,"razdel_nom":"Namuna razdel","sana":"2026-12-${if (it < 105) 20 else 19}","izoh":"Sinov"}"""
    } + """],"razdellar":[{"razdel_id":1,"nom":"Namuna razdel","soni":6}]}""")

    private fun chiz(nom: String, server: Server, lang: Lang, dark: Boolean): ByteArray {
        val y = FotoYuklagich(server, kutishMs = 1, ochuvchi = ::rasmOch)
        val scene = ImageComposeScene(780, 1688, Density(2f)) { QuraiTheme(dark, variantA = true) { Box(Modifier.fillMaxSize().background(Q.colors.bg)) { FotoLentaEkran(server, 1, 2, lang, y, {}) } } }
        try {
            var png = ByteArray(0)
            for (i in 1..40) { Thread.sleep(20); png = scene.render(i * 50_000_000L).encodeToData(EncodedImageFormat.PNG)!!.bytes }
            System.getenv("KOZ_DIR")?.takeIf { it.isNotBlank() }?.let { File(it).apply { mkdirs() }.resolve("foto-$nom-${lang.code}-${if (dark) "tun" else "kun"}.png").writeBytes(png) }
            return png
        } finally { scene.close() }
    }

    @Test fun lentadagi_har_rasm_soraladi_va_chiziladi() {
        for (dark in listOf(false, true)) {
            val s = Server(bor)
            assertTrue(chiz("lenta", s, if (dark) Lang.Ru else Lang.Uz, dark).size > 10_000)
            assertEquals((101..106).map { "/api/hujjat-ol?id=$it" }.toSet(), s.suralgan.toSet())
            assertEquals("503 bir marta qayta so'raladi", 2, s.suralgan.count { it.endsWith("=103") }); assertEquals(1, s.suralgan.count { it.endsWith("=104") })
        }
    }

    @Test fun royxat_ochilmasa_sabab_va_boshi_korinadi() {
        assertTrue(chiz("xato", Server(json("""{"ok":true}""")), Lang.Uz, false).size > 5_000)
        assertTrue(chiz("bosh", Server(json("""{"ok":true,"jami":0,"fotolar":[],"razdellar":[]}""")), Lang.Uz, false).size > 5_000)
    }

    @Test fun katta_surat_kichraytiriladi() {
        val b = rasmOch(surat(1600, 1200, -1), 360)!!
        assertEquals(360 to 270, b.width to b.height)
        assertEquals(100, rasmOch(surat(100, 50, -1), 360)!!.width)
    }

    @Test fun matnlar_tarjima_qilingan() {
        val m = listOf("Suratga olish", "Barcha oylar", "Barcha razdellar", "Sana bo‘yicha", "Razdel bo‘yicha", "Jami", "Oxirgi {n} ta foto ko‘rsatildi, jami {j}. Qolganini oy bo‘yicha tanlang.", "Internet yo‘q. Ulanganda qayta urining.",
            "Fotolar ro‘yxati ochilmadi.", "Qayta urinish", "Bu davrda foto yo‘q", "Razdelsiz", "Yuklanmadi. Qayta urinish uchun bosing", "Rasm ochilmadi", "Yopish", "Foto", "Smeta qatori", "Fakt yozuvi", "Predpisaniya", "Murojaat", "Umumiy")
        for (l in listOf(Lang.Ru, Lang.En)) assertEquals(l.code, emptyList<String>(), m.filterNot { SiteI18n.has(it, l) })
    }

    @Test fun maydon_tabel_ish_haqi_ikkala_ilovada_oz_ekrani() {
        for (k in listOf("maydon", "tabel", "ishhaqi", "foto")) { val n = AsbobKatalog.NATIV.getValue(k); assertTrue(k, n.ilovaId in Mod.ids && n.androidModul != null) }
    }
}
