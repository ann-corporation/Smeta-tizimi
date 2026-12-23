package uz.anncorp.qurai.desktop

import uz.anncorp.smeta.feature.skaner.qrKiritma
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import javax.imageio.ImageIO
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SkanerEkranTest {
    @Test fun a_picture_becomes_a_pdf_a_pdf_stays_and_other_bytes_are_refused() {
        val png = ByteArrayOutputStream().also { ImageIO.write(BufferedImage(3000, 1500, BufferedImage.TYPE_INT_ARGB), "png", it) }.toByteArray()
        val rasm = skanHujjat("Nakladnoy 1.png", png)!!
        assertEquals("Nakladnoy 1", rasm.nom); assertNotNull(rasm.jpeg)
        assertEquals("%PDF", String(rasm.pdf, 0, 4, Charsets.US_ASCII))
        assertEquals(2400, ImageIO.read(rasm.jpeg!!.inputStream()).width)
        val pdf = skanHujjat("a.pdf", "%PDF-1.4 x".toByteArray())!!
        assertNull(pdf.jpeg)
        assertNull(skanHujjat("a.pdf", "salom".toByteArray()))
        assertNull(skanHujjat("a.jpg", "salom".toByteArray()))
    }

    @Test fun a_bare_code_becomes_our_check_page_a_link_stays() {
        assertEquals("https://example.test/tekshir/AB12-CD", qrKiritma(" AB12-CD ", "https://example.test/"))
        assertTrue(qrKiritma("https://elsewhere.test/t/abc", "https://example.test").startsWith("https://elsewhere.test"))
    }
}
