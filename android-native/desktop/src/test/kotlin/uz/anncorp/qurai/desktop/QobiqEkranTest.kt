package uz.anncorp.qurai.desktop

import androidx.compose.ui.ImageComposeScene
import androidx.compose.ui.unit.Density
import java.io.File
import org.jetbrains.skia.EncodedImageFormat
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/**
 * Real render of the shell with the DEMO data (no login, no network): the whole [MainScreen] is composed off-screen and saved as PNG, light and
 * dark, so the frame can be compared with the site's `/q`. Runs only when QURAI_EKRAN names the output folder (and APPDATA a scratch folder, so
 * the developer's own app data is not touched): `$env:QURAI_EKRAN='D:\out'; $env:APPDATA='<scratch>'; gradlew :desktop:test --tests *QobiqEkranTest`.
 */
class QobiqEkranTest {
    private class Kadr(val nom: String, val bolim: String? = null, val mod: String? = null, val sahifa: String? = null, val en: Int = 1360, val boy: Int = 820)

    @Test fun qobiq_yorug_va_tun_rasmlari() {
        val papka = System.getenv("QURAI_EKRAN")
        assumeTrue("QURAI_EKRAN berilmagan: rasm olinmaydi", !papka.isNullOrBlank())
        val out = File(papka!!).also { it.mkdirs() }
        val kadrlar = listOf(
            Kadr("bosh"), Kadr("suhbat", bolim = "suhbat"), Kadr("asboblar", bolim = "asboblar"), Kadr("ai", bolim = "ai"), Kadr("men", bolim = "men"),
            Kadr("asbob-fakt", mod = "fakt"), Kadr("veb-sahifa-smeta-studio", sahifa = "smeta-studio"), Kadr("barcha-obyektlar", mod = "obyektlar"),
            Kadr("tor-bosh", en = 420, boy = 820),
        )
        val sv = Services().also { it.enterDemo() }
        val men = SessionUser(1L, "demo@example.test", "admin", offline = false)
        for (dark in listOf(false, true)) for (k in kadrlar) {
            val scene = ImageComposeScene(k.en, k.boy, Density(1f)) { QobiqATheme(dark) { MainScreen(sv, men, k.bolim, k.mod, k.sahifa) } }
            try {
                // Demo reads finish on background threads: keep composing until the picture stops changing.
                var oldin: ByteArray? = null; var barqaror = 0; var vaqt = 0L
                var png = ByteArray(0)
                for (i in 0 until 80) {
                    Thread.sleep(60); vaqt += 60_000_000L
                    png = scene.render(vaqt).encodeToData(EncodedImageFormat.PNG)!!.bytes
                    barqaror = if (oldin != null && oldin.contentEquals(png)) barqaror + 1 else 0
                    oldin = png
                    if (i > 12 && barqaror >= 6) break
                }
                val f = File(out, "win-${k.nom}-${if (dark) "tun" else "ganch"}.png")
                f.writeBytes(png)
                assertTrue("${f.name}: bo'sh rasm", png.size > 4_000)
            } finally { scene.close() }
        }
    }
}
