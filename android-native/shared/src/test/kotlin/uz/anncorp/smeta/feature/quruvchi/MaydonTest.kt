package uz.anncorp.smeta.feature.quruvchi

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Synthetic data only; expected values are worked out by hand from the web rules (lib/quruvchi). */
class MaydonTest {
    private fun rows(s: String) = Json.parseToJsonElement(s).jsonArray.map { it.jsonObject }

    @Test fun materialWindowAndStatuses() {
        val m = materialKutish(
            rows(
                """[{"id":1,"item_text":"A","status":"approved","required_date":"2026-05-12","remaining_qty":5},
                {"id":2,"item_text":"B","status":"ordered","required_date":"2026-05-08"},
                {"id":3,"item_text":"C","status":"delivered","required_date":"2026-05-09"},
                {"id":4,"item_text":"D","status":"approved","required_date":"2026-05-13"},
                {"id":5,"item_text":"E","status":"boshqa","required_date":"2026-05-09"}]""",
            ),
            "2026-05-10",
        )
        assertEquals(listOf(2L, 1L), m.map { it.id })
        assertTrue(m[0].muddatOtgan)
        assertNull("unknown remaining stays unknown", m[0].qoldi)
    }

    @Test fun attendanceUsesTabelThenLeave() {
        val xodim = rows(
            """[{"kadr_id":1,"ism":"A","obyektlar":[{"obyekt_id":7}]},{"kadr_id":2,"ism":"B","obyektlar":[{"obyekt_id":7}]},
            {"kadr_id":3,"ism":"C","obyektlar":[{"obyekt_id":7}]},{"kadr_id":4,"ism":"D","obyektlar":[{"obyekt_id":8}]},
            {"kadr_id":5,"ism":"E","obyektlar":[{"obyekt_id":7,"gacha":"2026-05-01"}]}]""",
        )
        val d = davomat(
            xodim, rows("""[{"kadr_id":1,"kunlar":{"10":"K"}}]"""),
            rows("""[{"kadr_id":2,"tur":"kasal","holat":"tasdiqlangan","dan":"2026-05-09","gacha":"2026-05-11"}]"""), 7, "2026-05-10",
        )
        assertEquals(1, d.keldi)
        assertEquals(listOf(YoqOdam("B", "Kasal")), d.kelmadi)
        assertEquals(1, d.belgilanmagan)
    }

    @Test fun waitingActsPartialAndUnknown() {
        val a = kutayotganAktlar(rows("""[{"holat":"yangi","raqam":"1"},{"holat":"tasdiqlangan"}]"""), null) as Manba.Bor
        assertEquals(1, a.qatorlar.size); assertTrue(a.toliqEmas)
        assertTrue(kutayotganAktlar(null, null) is Manba.Yoq)
    }

    @Test fun brigadeAttributionOnlyThroughNaryad() {
        fun ish(id: Long, h: Double) = FaktIsh(id, "K$id", "n$id", "m3", h)
        fun n(r: String, ids: List<Long>?) = NaryadKirish(r, "u", null, "2026-05-01", "2026-05-31", null, ids)
        val h = brigadaHisoboti("2026-05-10", listOf(ish(1, 1.1), ish(1, 2.2), ish(2, 4.0), ish(3, 5.0)), listOf(n("N1", listOf(1, 2)), n("N2", listOf(2)), n("N3", null)))
        assertEquals(listOf(3.3), h.brigadalar[0].ishlar.map { it.hajm })
        assertEquals(listOf("N1", "N2"), h.ikkilangan.single().naryadlar)
        assertEquals(listOf(3L), h.brigadasiz.map { it.qatorId })
        assertTrue(h.brigadalar[2].tafsilotYoq)
        assertEquals(listOf(BirlikJami("m3", 12.3)), h.jami)
    }

    @Test fun naryadWithoutPeriodIsActiveOnCreationDayOnly() {
        val n = NaryadKirish("N", "u", null, null, null, "2026-05-10T08:00:00Z", emptyList())
        assertTrue(naryadFaolmi(n, "2026-05-10"))
        assertTrue(!naryadFaolmi(n, "2026-05-11"))
    }

    @Test fun ijroStatesAndGaps() {
        fun c(id: Long, yashirin: Boolean, akt: Boolean = false) = QamrovKirish(id, "K$id", "n", "m", 1.0, yashirin, akt, null)
        val t = ijroToliqlik(
            listOf(c(1, true), c(2, true), c(3, false), c(4, true, akt = true), c(5, true).copy(faktHajm = 0.0)),
            listOf(AosrKirish(10, "1", "yangi"), AosrKirish(11, "2", "tasdiqlangan"), AosrKirish(12, "3", "bekor")),
            mapOf(10L to listOf(2L), 11L to listOf(2L), 12L to listOf(1L)),
            listOf(LabKirish("mos_emas", "faol", listOf(11), emptyList())),
        )
        val by = t.qatorlar.associateBy { it.qatorId }
        assertEquals(AosrHolati.YOQ, by.getValue(1).aosr)
        assertEquals("best state of the linked acts wins", AosrHolati.TASDIQLANGAN, by.getValue(2).aosr)
        assertEquals(listOf(Kamchilik.LAB_MOS_EMAS), by.getValue(2).kamchilik)
        assertEquals(AosrHolati.KERAK_EMAS, by.getValue(3).aosr)
        assertEquals(AosrHolati.HOLAT_NOMALUM, by.getValue(4).aosr)
        assertEquals(4, t.jami)
        assertEquals(1, t.aosrYoq)
        assertEquals(1, t.malumToliq)
    }
}
