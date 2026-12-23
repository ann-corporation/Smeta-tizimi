package uz.anncorp.smeta.core.skaner

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Every QR form and the signing timeline. Synthetic data only. */
class QrYoliTest {
    private val base = "https://qurai.uz"
    private fun j(s: String) = Json.parseToJsonElement(s).jsonObject

    @Test fun everyPrintedFormLeadsToTheSameDocument() {
        val t = "abcDEF123456_-abcDEF12"
        for (q in listOf("$base/t/$t", "$base/t/$t/", " $base/t/$t?utm=1 ", "https://QURAI.uz/t/$t", "https://www.qurai.uz/t/$t", "https://smeta-tizimi.pages.dev/t/$t", "$base/tekshiruv/$t", "https://smeta-tizimi.pages.dev/tekshiruv/$t?k=123456"))
            assertEquals(q, "$base/t/$t", quraiQrHavola(q, base))
        assertEquals("$base/tekshir/04HMA-SW9NF", quraiQrHavola("https://smeta-tizimi.pages.dev/tekshir/04HMA-SW9NF", "$base/"))
    }

    @Test fun foreignOrUnsafeLinksAreNeverAccepted() {
        for (q in listOf("https://qurai.uz.evil.test/t/abcDEF123456", "http://smeta-tizimi.pages.dev/t/abcDEF123456", "https://x.smeta-tizimi.pages.dev/t/abcDEF123456", "https://qurai.uz@evil.test/t/abcDEF123456",
            "https://a@qurai.uz/t/abcDEF123456", "https://qurai.uz:8443/t/abcDEF123456", "$base/tekshiruv", "$base/tekshiruv/a/b", "$base/t/../admin", "$base/admin/imzo", "javascript:alert(1)", ""))
            assertNull(q, quraiQrHavola(q, base))
    }

    @Test fun timeIsTashkentAndNeverInvented() {
        assertEquals("03.02.2027 12:15", qrVaqt("2027-02-03T07:15:00Z"))
        assertEquals("03.02.2027 12:15", qrVaqt("2027-02-03T07:15:00.123456+00:00"))
        assertEquals("01.02.2027 01:30", qrVaqt("2027-01-31T20:30:00Z"))
        assertEquals("05.02.2027", qrVaqt("2027-02-05"))
        assertNull(qrVaqt(null)); assertNull(qrVaqt("kecha"))
        assertEquals("Forma-3 № 3 31.01.2027", qrSanaMatn("Forma-3 № 3 2027-01-31"))
    }

    private val yoli = """{"holat":"qisman","matn":"Matn","qadamlar":[{"nom":"Tasdiqladi","holat":"bajarildi","holat_nom":"Bajarilgan","kim":"Sinov Boss","rol":"Rahbar","tashkilot":"SINOV","vaqt":"2027-02-03T07:15:00Z","usul":"U"},
        {"nom":"Tasdiqlash","holat":"navbatda","holat_nom":"Hozir navbat unda","kim":null,"rol":"Buyurtmachi","vaqt":null},{"nom":"X","holat":"yangi_kod"},"buzuq"],
        "chiqargan":{"kim":"Sinov Pto","tashkilot":"SINOV","vaqt":"2027-01-02T04:00:00Z"},"yol":[{"tur":"loyiha","nom":"L"},{"tur":"obyekt","nom":"O"}],"summa":{"qiymat":1050,"nom":"Jami"}}"""

    @Test fun theTimelineKeepsPeopleTimesAndWaitingSteps() {
        val y = qrYoli(j(yoli))!!
        assertEquals(listOf(QadamHolat.BAJARILDI, QadamHolat.NAVBATDA), y.qadamlar.map { it.holat })
        assertEquals("2027-02-03T07:15:00Z", y.qadamlar[0].vaqt); assertNull(y.qadamlar[1].kim)
        assertEquals(listOf("L", "O"), y.yol); assertEquals(1050.0, y.summa!!, 0.0); assertEquals("Sinov Pto", y.chiqarganKim)
        assertNull(qrYoli(j("""{"ok":true}"""))); assertNull(qrYoli(null))
        assertNull(qrYoli(j("""{"matn":"M","qadamlar":[],"summa":null}"""))!!.summa)
    }

    @Test fun theVerdictCarriesTheTimeline() {
        val n = qrHolatNatija(j("""{"ok":true,"xulosa":"amalda","sarlavha":"S","hujjat":{"turi_nom":"Forma-2","oy":"2027-01-01"},"imzo_yoli":$yoli}"""), "$base/t/abcDEF123456")!!
        assertEquals(2, n.yoli!!.qadamlar.size); assertEquals("2027-01-01", n.davr)
        // An older server sends no timeline: null, which the screen words as «could not read», not as «not signed».
        assertNull(qrHolatNatija(j("""{"ok":true,"xulosa":"amalda","sarlavha":"S","hujjat":{}}"""), "$base/t/abcDEF123456")!!.yoli)
        assertTrue(n.imzolar.isEmpty())
    }
}
