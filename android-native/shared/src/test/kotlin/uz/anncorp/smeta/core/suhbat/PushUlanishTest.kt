package uz.anncorp.smeta.core.suhbat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** Push freymlarini ajratish va holatni yangilash (sof mantiq; ulanishning o'zi MockWebServer'siz sinalmaydi). Kontrakt: suhbat.schema.json `wsServer`. */
class PushUlanishTest {
    @Test fun `salom oqilmaganlar xaritasini beradi nolni tashlaydi`() {
        val f = pushFreym("""{"t":"salom","v":1,"u":5,"oq":{"dm-1-5":2,"dm-2-5":0,"dm-3-5":1}}""")
        assertEquals(PushFreym.Salom(mapOf("dm-1-5" to 2, "dm-3-5" to 1)), f)
        assertEquals(PushFreym.Salom(emptyMap()), pushFreym("""{"t":"salom","v":1,"u":5}"""))
    }

    @Test fun `signal faqat kontraktdagi turlar bilan`() {
        assertEquals(PushFreym.Signal("balans", 7L), pushFreym("""{"t":"signal","k":"balans","kompaniya_id":7}"""))
        assertEquals(PushFreym.Signal("bildirish", null), pushFreym("""{"t":"signal","k":"bildirish"}"""))
        assertNull(pushFreym("""{"t":"signal","k":"boshqa"}"""))
    }

    @Test fun `royxat va xabar freymlari`() {
        val el = """{"suhbat":"dm-1-5","turi":"dm","nom":null,"kompaniya_id":null,"hamroh":1,"oxirgi_seq":3,"oxirgi_vaqt":1,"oxirgi_muallif":1,"oxirgi_korinish":"x","oqilgan":1,"oqilmagan":2}"""
        assertEquals(PushFreym.Royxat("dm-1-5", 2), pushFreym("""{"t":"royxat","element":$el}"""))
        assertEquals(PushFreym.Xabar("dm-1-5"), pushFreym("""{"t":"xabar","xabar":{"suhbat":"dm-1-5","seq":3}}"""))
    }

    @Test fun `nomalum yoki buzuq freym null`() {
        assertNull(pushFreym("""{"t":"ack","klient_id":"x","suhbat":"dm-1-2","seq":1}"""))
        assertNull(pushFreym("not json"))
        assertNull(pushFreym("""{"t":"royxat"}"""))
        assertNull(pushFreym("[]"))
    }

    @Test fun `holat yigindisi salom va royxat bilan ozgaradi`() {
        var h = PushHolat()
        h = h.qollash(PushFreym.Salom(mapOf("a" to 2, "b" to 1)))
        assertEquals(3, h.oqilmagan)
        h = h.qollash(PushFreym.Royxat("a", 0))
        assertEquals(1, h.oqilmagan)
        h = h.qollash(PushFreym.Royxat("c", 4))
        assertEquals(5, h.oqilmagan)
        h = h.qollash(PushFreym.Signal("balans", null))
        assertEquals(5, h.oqilmagan)
        assertFalse(h.ochiq)
    }

    @Test fun `qayta ulanish kutishi ikki barobar osadi 5 daqiqada toxtaydi ochilsa 1 s`() {
        var k = 1_000L
        val qadamlar = (1..12).map { k = pushKutish(k, false); k }
        assertEquals(2_000L, qadamlar.first())
        assertEquals(300_000L, qadamlar.last())
        assertEquals(1_000L, pushKutish(300_000L, true))
    }
}