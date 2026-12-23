package uz.anncorp.smeta.feature.maydon

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.NotifGroup
import uz.anncorp.smeta.core.data.PhotoJob
import uz.anncorp.smeta.core.data.linkPayload
import uz.anncorp.smeta.core.data.parsePhotoJob
import uz.anncorp.smeta.core.eslatma.sozlama
import uz.anncorp.smeta.core.i18n.Lang
import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.feature.photo.FOTO_QOSHIMCHA_KALITLARI

class MaydonKalitTest {
    /** Keys of the reminder channel and the notification opt-in card. */
    private val ESLATMA_KALITLARI = listOf("Eslatmalar", "Sizdan kutilmoqda", "Eslatmalarni yoqish", "Kechikkan remark va sizdan kutilayotgan ishlar haqida telefon eslatib tursinmi?")

    @Test fun everyNewKeyHasRussianAndEnglish() {
        val yoq = (MAYDON_EKRAN_KALITLARI + FOTO_QOSHIMCHA_KALITLARI + ESLATMA_KALITLARI).distinct().filter { !SiteI18n.has(it, Lang.Ru) || !SiteI18n.has(it, Lang.En) }
        assertEquals(emptyList<String>(), yoq)
    }

    @Test fun reminderGroupsFollowTheStoredSettings() {
        assertEquals(NotifGroup.APPROVALS, EslatmaGuruh.TASDIQ.sozlama())
        assertEquals(NotifGroup.LETTERS, EslatmaGuruh.XAT.sozlama())
        assertEquals(NotifGroup.DEADLINES, EslatmaGuruh.MUDDAT.sozlama())
        assertEquals(NotifGroup.OTHER, EslatmaGuruh.BOSHQA.sozlama())
    }

    @Test fun photoOfAFactEntryLinksAsFakt() {
        val job = PhotoJob("f.jpg", "ab", 10, 8, 5, null, "2026-12-05", null, null, null, documentId = 77, aktQatorId = 701)
        val p = linkPayload(job, "op-1")
        assertEquals("\"fakt\"", p["manba_turi"].toString()); assertEquals("701", p["manba_id"].toString()); assertEquals("\"2026-12-05\"", p["sana"].toString())
        assertEquals(job, parsePhotoJob(job.toJson().toString()))
        // Without a fact entry nothing changes: a general object photo, no manba_id.
        val u = linkPayload(job.copy(aktQatorId = null), "op-1")
        assertEquals("\"umumiy\"", u["manba_turi"].toString()); assertTrue("manba_id" !in u)
    }
}
