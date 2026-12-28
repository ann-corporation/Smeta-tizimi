package uz.anncorp.smeta.core.media

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A raw camera photo (bigger than the upload limit) used to be refused; images are now re-encoded before upload. */
class SuratTayyorlashTest {
    private val chegara = 100
    private val katta = ByteArray(500)
    private val kichik = ByteArray(50)

    private fun tayyorla(nomi: String, mime: String?, kichraytirilgan: ByteArray?, xom: ByteArray?) =
        runBlocking { yuklanadiganFayl(nomi, mime, chegara, { kichraytirilgan }, { xom }) }

    @Test fun camera_photo_over_the_limit_is_uploaded_reencoded() {
        val r = tayyorla("kb-1.jpg", "image/jpeg", kichik, katta)!!
        assertEquals("kb-1.jpg", r.first); assertEquals(50, r.second.size)
        assertEquals("IMG_2.jpg", tayyorla("IMG_2.HEIC", null, kichik, katta)!!.first)
    }

    @Test fun documents_go_as_they_are_and_keep_the_limit() {
        assertEquals("akt.pdf", tayyorla("akt.pdf", "application/pdf", kichik, kichik)!!.first)
        assertNull(tayyorla("akt.pdf", "application/pdf", kichik, katta))
    }

    @Test fun undecodable_image_falls_back_to_the_original_only_when_it_fits() {
        assertEquals(50, tayyorla("a.png", "image/png", null, kichik)!!.second.size)
        assertNull(tayyorla("a.png", "image/png", null, katta))
    }
}