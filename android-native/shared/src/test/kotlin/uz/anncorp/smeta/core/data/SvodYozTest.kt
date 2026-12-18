package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Test
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue

/** Svod writes send exactly the bodies the site sends (shartnomaSaqlaV2 + shaklYuk, sverkaYozuvYoz), compute nothing, and read failures like the site. */
class SvodYozTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    @Test fun new_contract_body_matches_the_site_and_drops_blank_parties() {
        val f = ShartnomaShakl(null, null, 4, " 12/A ", "", "qurilish", true, "1 000 000", "", "1 120 000,5", " ", listOf(TomonShakl("Buyurtmachi", " NT ", "123"), TomonShakl("Pudratchi", "", "")), listOf(9, 3, 9))
        assertEquals(
            obj("""{"amal":"shartnoma_saqla_v2","kompaniya_id":7,"id":null,"kutilgan_versiya":null,"malumot":{"loyiha_id":4,"raqam":"12/A","nom":null,"turi":"qurilish","asosiy":true,"summa_bez_nds":1000000.0,"nds":null,"jami_nds_bilan":1120000.5,"izoh":null},"tomonlar":[{"rol":"Buyurtmachi","nom":"NT","inn":"123"}],"obyektlar":[3,9],"operation_id":"op"}"""),
            shartnomaSaqlaPayload(7, f, "op"),
        )
    }

    @Test fun nothing_is_calculated_a_blank_nds_stays_null_even_with_the_other_two_filled() {
        val f = shartnomaShaklQur(null, 1).copy(raqam = "1", summaBezNds = "100", jamiNdsBilan = "")
        val m = shartnomaSaqlaPayload(7, f, "o")["malumot"]!!.jsonObject
        assertEquals("null", m["nds"].toString()); assertEquals("null", m["jami_nds_bilan"].toString()); assertEquals("100.0", m["summa_bez_nds"].toString())
    }

    @Test fun editing_sends_the_version_and_keeps_the_server_party_fields() {
        val lt = LiniyaTomon("Pudratchi", "NT", "1").also { it.extra = obj("""{"id":5,"rol":"Pudratchi","nom":"NT","inn":"1","kontragent_id":8,"tomon_kompaniya_id":2}""") }
        val s = LiniyaShartnoma(3, 4, "5", "n", null, true, "faol", 1.0, null, null, listOf(lt), listOf(2), 6, "iz")
        val f = shartnomaShaklQur(s)
        assertEquals(6L, f.versiya)
        val b = shartnomaSaqlaPayload(7, f.copy(nom = "yangi"), "o")
        assertEquals("3", b["id"].toString()); assertEquals("6", b["kutilgan_versiya"].toString())
        assertEquals(obj("""{"id":5,"rol":"Pudratchi","nom":"NT","inn":"1","kontragent_id":8,"tomon_kompaniya_id":2}"""), b["tomonlar"]!!.let { (it as kotlinx.serialization.json.JsonArray)[0].jsonObject })
    }

    @Test fun validation_follows_the_site() {
        val f = shartnomaShaklQur(null, null).copy(summaBezNds = "abc")
        assertEquals(listOf("loyiha", "raqam", "summa_bez_nds"), shartnomaShaklXatolari(f).map { it.first })
        assertTrue(shartnomaShaklXatolari(f.copy(loyihaId = 1, raqam = "1", summaBezNds = "1 5,5")).isEmpty())
        assertEquals(listOf("t0"), shartnomaShaklXatolari(shartnomaShaklQur(null, 1).copy(raqam = "1", tomonlar = listOf(TomonShakl(" ", "Nom", "")))).map { it.first })
    }

    @Test fun ds_body_and_check_follow_the_site() {
        assertEquals(
            obj("""{"amal":"sverka_yozuv_v1","kompaniya_id":7,"shartnoma_id":3,"tur":"ds","yozuv_id":null,"kutilgan_versiya":null,"malumot":{"sana":"2026-12-01","raqam":"DS-1","jami_nds_bilan":500.0,"izoh":null},"operation_id":"o"}"""),
            dsSaqlaPayload(7, 3, DsShakl("2026-12-01", "DS-1", "500", ""), "o"),
        )
        assertNull(dsShaklXato(DsShakl("2026-12-01", "", "-250,5", "")))
        assertEquals("Sana va summani kiriting", dsShaklXato(DsShakl("", "", "5", "")))
        assertEquals("Sana va summani kiriting", dsShaklXato(DsShakl("2026-12-01", "", "0", "")))
        assertEquals("Sana va summani kiriting", dsShaklXato(DsShakl("2026-12-01", "", "", "")))
    }

    @Test fun object_choice_rules_and_attach() {
        val f = shartnomaShaklQur(null, 4).copy(id = 3)
        assertTrue(obyektTanlashMumkin(LiniyaObyekt(1, "a", 4, null), f)); assertTrue(obyektTanlashMumkin(LiniyaObyekt(1, "a", null, null), f))
        assertTrue(!obyektTanlashMumkin(LiniyaObyekt(2, "b", 5, null), f)); assertTrue(!obyektTanlashMumkin(LiniyaObyekt(2, "b", 4, 99), f))
        assertTrue(obyektTanlashMumkin(LiniyaObyekt(2, "b", 4, 99), f.copy(asosiy = false)))
        assertEquals(5L, obyektBiriktir(shartnomaShaklQur(null, null), LiniyaObyekt(1, "a", 5, null)).loyihaId)
    }

    @Test fun answers_and_error_texts() {
        assertEquals(SvodYozNatija.Saqlandi(3, 2), svodYozNatija(ApiResult(200, obj("""{"ok":true,"id":3,"versiya":2}"""), null, null)))
        val x = svodYozNatija(ApiResult(409, obj("""{"ok":false,"code":"STALE_VERSION"}"""), "STALE_VERSION", null)) as SvodYozNatija.Xato
        assertEquals("Yozuv shu orada o‘zgargan - yangilab qayta urinib ko‘ring.", svodXatoMatni(x) { it })
        assertEquals("Obyekt boshqa asosiy shartnomada: 7/B. Obyektda faqat bitta asosiy (buyurtmachi ↔ pudratchi) shartnoma bo‘ladi.", svodXatoMatni(SvodYozNatija.Xato("OBYEKT_BOSHQA_ASOSIY: 7/B", null)) { it })
        assertEquals("Bu raqamli shartnoma allaqachon bor.", svodXatoMatni(SvodYozNatija.Xato("RAQAM_BAND", null)) { it })
        assertTrue(svodXatoMatni(SvodYozNatija.Xato(null, null, offline = true)) { it }.contains("onlayn"))
    }

    @Test fun parse_liniya_reads_version_note_and_keeps_party_rows() {
        val l = parseLiniya(obj("""{"ok":true,"natija":{"loyihalar":[{"id":1,"nom":"L"}],"obyektlar":[],"shartnomalar":[{"id":3,"loyiha_id":1,"raqam":"5","asosiy":true,"versiya":4,"izoh":"x","tomonlar":[{"rol":"Buyurtmachi","nom":"A","inn":null,"kontragent_id":9}],"obyektlar":[]}]}}"""))!!
        val s = l.shartnomalar[0]
        assertEquals(4L, s.versiya); assertEquals("x", s.izoh); assertEquals("9", s.tomonlar[0].extra!!["kontragent_id"].toString())
    }
}
