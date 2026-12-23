package uz.anncorp.smeta.feature.web

import org.junit.Assert.assertEquals
import org.junit.Test
import uz.anncorp.smeta.feature.web.VebManba.FAYL
import uz.anncorp.smeta.feature.web.VebManba.GALEREYA
import uz.anncorp.smeta.feature.web.VebManba.KAMERA

/** File inputs of the site inside the app; the `accept` / `capture` pairs are the ones the site really uses. */
class VebFaylTest {
    @Test fun photoInputOffersCameraAndGalleryEvenWithCapture() {
        assertEquals(listOf(KAMERA, GALEREYA), VebFayl.manbalar(listOf("image/*"), capture = true))
        assertEquals(listOf(KAMERA, GALEREYA), VebFayl.manbalar(listOf("image/jpeg", "image/png"), capture = false))
    }

    @Test fun mixedInputAlsoOffersFiles() {
        assertEquals(listOf(KAMERA, GALEREYA, FAYL), VebFayl.manbalar(listOf(".pdf,image/*"), capture = false))
        assertEquals(listOf(KAMERA, GALEREYA, FAYL), VebFayl.manbalar(emptyList(), capture = true))
    }

    @Test fun documentInputOpensFilesOnly() {
        assertEquals(listOf(FAYL), VebFayl.manbalar(listOf(".xlsx,.xls"), capture = false))
        assertEquals(listOf(FAYL), VebFayl.manbalar(listOf(""), capture = false))
    }

    @Test fun extensionsBecomeMimeTypes() {
        assertEquals(
            listOf("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-excel"), VebFayl.mimeTurlari(listOf(".xlsx, .xls")),
        )
        assertEquals(listOf("application/pdf", "image/*"), VebFayl.mimeTurlari(listOf(".pdf", ".jpg", ".png")))
        assertEquals("an unknown extension must not hide files", listOf("*/*"), VebFayl.mimeTurlari(listOf(".dwg,.pdf")))
        assertEquals(listOf("*/*"), VebFayl.mimeTurlari(listOf("")))
    }

    @Test fun everyChosenPhotoIsPassedOn() {
        assertEquals(listOf("a", "b"), VebFayl.natija(listOf("a", "b"), data = null, kamera = null))
        assertEquals(listOf("a"), VebFayl.natija(emptyList(), data = "a", kamera = null))
        assertEquals(listOf("k"), VebFayl.natija(emptyList(), data = null, kamera = "k"))
        assertEquals(emptyList<String>(), VebFayl.natija(emptyList<String>(), null, null))
    }
}
