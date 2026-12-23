package uz.anncorp.smeta.core.media

import android.graphics.BitmapFactory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.InputStream

/**
 * The owner's bug (app 0.4.0): no photo could be added anywhere. `BitmapFactory.decodeStream` returns null BY CONTRACT when
 * `inJustDecodeBounds` is set («if true, the decoder will return null (no bitmap), but the out... fields will still be set»);
 * that null was taken for «the file cannot be read», so every photo was refused before it reached the network.
 */
class RasmOlchamiTest {
    private class Oqim(b: ByteArray) : ByteArrayInputStream(b) { var yopildi = false; override fun close() { yopildi = true } }

    /** Behaves like Android: fills the size, returns no bitmap. */
    private fun android(w: Int, h: Int): (InputStream, BitmapFactory.Options) -> Any? = { _, o ->
        assertTrue("only the size is read here", o.inJustDecodeBounds)
        o.outWidth = w; o.outHeight = h; null
    }

    @Test fun goodPhotoIsNotRefused() {
        val s = Oqim(ByteArray(8))
        assertEquals(4000 to 3000, rasmOlchami({ s }, android(4000, 3000)))
        assertTrue(s.yopildi)
    }

    @Test fun unreadableFileIsRefused() {
        assertNull("the provider gave no stream", rasmOlchami({ null }, android(4000, 3000)))
        assertNull("not an image", rasmOlchami({ Oqim(ByteArray(8)) }, android(-1, -1)))
    }
}
