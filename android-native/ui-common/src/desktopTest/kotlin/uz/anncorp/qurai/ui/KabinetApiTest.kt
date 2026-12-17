package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.KbBand
import uz.anncorp.qurai.ui.kabinet.KbBody
import uz.anncorp.qurai.ui.kabinet.KbLabNatijaYuborish
import uz.anncorp.qurai.ui.kabinet.KbMaydon
import uz.anncorp.qurai.ui.kabinet.KbProtokolYuklash
import uz.anncorp.qurai.ui.kabinet.KbShablonlar
import uz.anncorp.qurai.ui.kabinet.KbTekshiruvYozuv
import uz.anncorp.qurai.ui.kabinet.kbJami
import uz.anncorp.qurai.ui.kabinet.kbKunOldin
import uz.anncorp.qurai.ui.kabinet.kbKundan
import uz.anncorp.qurai.ui.kabinet.kbMaydonXatosi
import uz.anncorp.qurai.ui.kabinet.kbMuddatTaklif
import uz.anncorp.qurai.ui.kabinet.kbPul
import uz.anncorp.qurai.ui.kabinet.kbSummaOqi
import uz.anncorp.qurai.ui.kabinet.kbXulosa
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.isoEpochDay
import uz.anncorp.qurai.ui.kompaniya.matn
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Bitim kabinetlari: so'rov tanalari saytdagi (t2-nazorat.ts / t2-tomon.ts / t2-lab-sorov.ts) bilan bir xil, javoblar saytdagidek o'qiladi, null = «—». */
class KabinetApiTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var method = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.method = method; this.body = body; return answer }
    }
    private fun api(f: Fake) = KabinetApi(f, 7, { "op-1" })
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))

    @Test fun tekshiruv_yoz_body_is_the_sites_body() {
        val y = KbTekshiruvYozuv(
            null, 11, 22, "2026-12-17", "Beton ishlari", "", listOf(KbBand("b1", "Qolip", "mos_emas", "yoriq", "kritik", listOf(5L, 6L))), "", true, 3,
        )
        assertEquals(
            obj("""{"amal":"tekshiruv_yoz","kompaniya_id":7,"id":null,"aloqa_id":11,"obyekt_id":22,"sana":"2026-12-17","ish_turi":"Beton ishlari","joy":null,
              "bandlar":[{"kod":"b1","nom":"Qolip","natija":"mos_emas","izoh":"yoriq","muhimlik":"kritik","document_ids":[5,6]}],"izoh":null,"yakunla":true,"muddat_kun":3,"operation_id":"o"}"""),
            KbBody.tekshiruvYoz(7, y, "o"),
        )
        val q = KbBody.tekshiruvYoz(7, y.copy(id = 9, aloqaId = null, muddatKun = null, yakunla = false, joy = "2-qavat", izoh = "ok"), "o")
        assertEquals(obj("""{"id":9,"aloqa_id":null,"muddat_kun":null,"yakunla":false,"joy":"2-qavat","izoh":"ok"}""").entries.all { (k, v) -> q[k] == v }, true)
    }

    @Test fun decision_bodies_match_the_site() {
        assertEquals(obj("""{"amal":"nazorat_qaror","kompaniya_id":7,"taqdim_id":4,"qaror":"rad","izoh":"sabab","operation_id":"o"}"""), KbBody.nazoratQaror(7, 4, "rad", " sabab ", "o"))
        assertEquals(obj("""{"amal":"nazorat_qaror","kompaniya_id":7,"taqdim_id":4,"qaror":"qabul"}"""), KbBody.nazoratQaror(7, 4, "qabul", "  "))
        assertEquals(obj("""{"amal":"qaror","kompaniya_id":7,"taqdim_id":4,"qaror":"tuzatish","izoh":"x"}"""), KbBody.buyurtmachiQaror(7, 4, "tuzatish", "x"))
        assertEquals(obj("""{"amal":"qaror","kompaniya_id":7,"taqdim_id":4,"qaror":"qabul","izoh":null}"""), KbBody.buyurtmachiQaror(7, 4, "qabul", null))
        assertEquals(
            obj("""{"amal":"tolov_xabar","kompaniya_id":7,"obyekt_id":22,"summa":1500000.5,"sana":"2026-12-17","forma3_id":null,"hujjat_raqam":"12","izoh":null,"operation_id":"o"}"""),
            KbBody.tolovXabar(7, 22, 1500000.5, "2026-12-17", null, "12", null, "o"),
        )
    }

    @Test fun lab_bodies_match_the_site() {
        val p = KbLabNatijaYuborish(3, 5, "mos", "P-1", "2026-12-17", mapOf("a" to " 12,5 ", "b" to "", "c" to "matn"), mapOf("a" to "son", "b" to "son", "c" to "matn"), "", "", "", "", "", listOf(8L))
        assertEquals(
            obj("""{"amal":"natija","kompaniya_id":7,"murojaat_id":3,"versiya":5,"natija":"mos","protokol_raqam":"P-1","protokol_sana":"2026-12-17","maydon":{"a":12.5,"c":"matn"},
              "xulosa":null,"summa":null,"invoys_raqam":null,"invoys_sana":null,"bartaraf_muddati":null,"document_ids":[8]}"""),
            KbBody.labNatija(7, p),
        )
        val y = KbProtokolYuklash(1, 2, "beton", null, "N1", "nomalum", "R-9", "2026-12-17", "sabab", emptyMap(), emptyMap(), 3, null, listOf(4L), null)
        assertEquals(
            obj("""{"amal":"protokol_yukla","kompaniya_id":7,"aloqa_id":1,"obyekt_id":2,"sinov_turi":"beton","aosr_id":null,"qator_id":null,"namuna":"N1","natija":"nomalum","protokol_raqam":"R-9",
              "protokol_sana":"2026-12-17","xulosa":"sabab","maydon":{},"namuna_soni":3,"bartaraf_muddati":null,"document_ids":[4],"asl_sorov_id":null,"izoh":null,"operation_id":"o"}"""),
            KbBody.protokolYukla(7, y, "o"),
        )
        assertEquals(obj("""{"amal":"protokol_qayta_yubor","kompaniya_id":7,"murojaat_id":9,"izoh":null,"operation_id":"o"}"""), KbBody.protokolQayta(7, 9, "o"))
    }

    @Test fun nazorat_uy_keeps_unknown_as_null_not_zero() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"jami":{"aosr_kutayotgan":2,"f2_kutayotgan":null,"pred_ochiq":5},"obyektlar":[{"obyekt_id":22,"ochiq_pred":1,"oxirgi_tekshiruv":"2026-12-01T10:00:00Z"},{"x":1}]}}"""))
        val uy = (api(f).nazoratUy() as KOut.Ok).v
        assertEquals("/api/tomon?bolim=nazorat_uy&kompaniya_id=7", f.path); assertEquals("GET", f.method)
        assertEquals(2, uy.jami?.aosrKutayotgan); assertNull(uy.jami?.f2Kutayotgan); assertNull(uy.jami?.predKechikkan)
        assertEquals(1, uy.obyektlar.size); assertEquals(1, uy.obyektlar[0].ochiqPred); assertNull(uy.obyektlar[0].kechikkan)
        assertEquals(2, kbJami(uy.jami?.aosrKutayotgan, uy.jami?.f2Kutayotgan)); assertNull(kbJami(null, null))
    }

    @Test fun bugun_reads_money_as_server_gave_it_and_null_stays_dash() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"sana":"2026-12-17","obyektlar":[{"aloqa_id":1,"obyekt_id":2,"obyekt_nom":"Bog","qarshi_nom":"NT","shartnoma_summa":1000.5,"smeta":{"qqs_bilan":null},"fakt":{"qqs_bilan":200},"f3":{"summa":0},"qarz":null,"kutayotgan_taqdim":3}],
            "kutayotgan":{"taqdim":{"hujjat":2,"x":1},"murojaat_menga_ochiq":4,"murojaat_tekshiruv":1,"murojaat_kechikkan":2}}}"""))
        val b = (api(f).bugun() as KOut.Ok).v
        assertEquals("/api/tomon?bolim=bugun&kompaniya_id=7", f.path)
        val o = b.obyektlar.single()
        assertEquals("—", kbPul(o.smeta)); assertEquals("200", kbPul(o.fakt)); assertEquals("0", kbPul(o.f3)); assertEquals("—", kbPul(o.qarz)); assertEquals("1 000,5", kbPul(o.shartnoma))
        assertEquals(3, o.kutayotgan); assertEquals(3 + 4 + 1, b.kutish.jami); assertEquals(2, b.kutish.kechikkan)
    }

    @Test fun money_formatting() {
        assertEquals("—", kbPul(null)); assertEquals("0", kbPul(0.0)); assertEquals("1 234 567", kbPul(1234567.0)); assertEquals("-12,25", kbPul(-12.25)); assertEquals("999", kbPul(999.0))
        assertEquals(1500.0, kbSummaOqi("1 500")); assertEquals(1500.5, kbSummaOqi("1500,5")); assertNull(kbSummaOqi("0")); assertNull(kbSummaOqi("abc")); assertNull(kbSummaOqi("-5"))
    }

    @Test fun finishing_rules_match_the_server_rule() {
        fun b(n: String, iz: String = "", d: List<Long> = emptyList()) = KbBand("k", "nom", n, iz, "yuqori", d)
        assertTrue(!kbXulosa(listOf(b("yoq"))).tayyor)
        assertTrue(kbXulosa(listOf(b("mos"), b("yoq"))).tayyor)
        val x = kbXulosa(listOf(b("mos_emas", "yo", emptyList())))
        assertEquals(2, x.muammolar.size); assertEquals(1, x.mosEmas)
        assertTrue(kbXulosa(listOf(b("mos_emas", "yoriq bor", listOf(1L)))).tayyor)
        assertEquals(3, kbMuddatTaklif("kritik")); assertEquals(7, kbMuddatTaklif("yuqori")); assertEquals(7, kbMuddatTaklif(null))
    }

    @Test fun lab_field_validation() {
        val m = listOf(KbMaydon("a", "Mustahkamlik", "son", "MPa", true), KbMaydon("b", "Izoh", "matn", null, false))
        assertEquals("To‘ldirilmagan: Mustahkamlik", kbMaydonXatosi(m, emptyMap()))
        assertEquals("Son kerak: Mustahkamlik", kbMaydonXatosi(m, mapOf("a" to "x")))
        assertNull(kbMaydonXatosi(m, mapOf("a" to "25,5")))
    }

    @Test fun checklist_templates_are_the_sites_templates() {
        assertEquals(12, KbShablonlar.HAMMASI.size)
        assertEquals("Beton ishlari", KbShablonlar.top("beton")?.nom); assertEquals(6, KbShablonlar.top("beton")?.bandlar?.size)
        assertEquals(emptyList(), KbShablonlar.top("boshqa")?.bandlar); assertEquals("boshqa", KbShablonlar.kalitiNomdan("noma'lum"))
        assertEquals("elektr", KbShablonlar.kalitiNomdan("Elektr ishlari"))
    }

    @Test fun dates_round_trip() {
        assertEquals("2026-12-17", kbKundan(isoEpochDay("2026-12-17")!!))
        assertEquals("2026-11-17", kbKunOldin("2026-12-17", 30)); assertEquals("2026-12-24", kbKunOldin("2026-12-17", -7)); assertEquals("2026-02-28", kbKunOldin("2026-03-01", 1))
        assertEquals("zzz", kbKunOldin("zzz", 3))
    }

    @Test fun failures_have_clear_kinds_and_texts() = runBlocking {
        val offline = api(Fake(KRes(0, null))).nazoratUy()
        assertEquals(KFail.OFFLINE, (offline as KOut.Fail).kind)
        val t: (String) -> String = { it }
        assertTrue((offline as KOut.Fail).matn(t).contains("onlayn"))
        val foto = api(Fake(KRes(400, Json.parseToJsonElement("""{"ok":false,"code":"FOTO_KERAK"}""")))).tekshiruvYoz(
            KbTekshiruvYozuv(null, null, 1, "2026-12-17", "x", "", emptyList(), "", true, null), "o",
        )
        assertIs<KOut.Fail>(foto)
        assertEquals("Nomuvofiq band uchun foto va izoh shart", foto.matn(t))
        val stale = api(Fake(KRes(409, Json.parseToJsonElement("""{"ok":false,"code":"STALE_VERSION"}""")))).labNatijaYubor(
            KbLabNatijaYuborish(1, 1, "mos", "r", "", emptyMap(), emptyMap(), "", "", "", "", "", emptyList()),
        )
        assertEquals(KFail.STALE, (stale as KOut.Fail).kind)
        val forb = api(Fake(KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"AUTHORIZATION_DENIED"}""")))).taqdimlar()
        assertEquals(KFail.FORBIDDEN, (forb as KOut.Fail).kind)
        val stepUp = api(Fake(KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"STEP_UP_KERAK"}""")))).nazoratQaror(1, "qabul", null)
        assertEquals(KFail.STEP_UP, (stepUp as KOut.Fail).kind)
    }

    @Test fun taqdimlar_and_f2_check_read_the_site_fields() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":[{"id":4,"resurs":"f2","nom":"F-2 noyabr","oy":"2026-11-01","summa":null,"holat":"yuborilgan","qarshi_nom":"NT","obyekt_nom":"Bog","obyekt_id":22},{"foo":1}]}"""))
        val t = (api(f).taqdimlar() as KOut.Ok).v.single()
        assertEquals("/api/tomon?bolim=taqdimlar&kompaniya_id=7&yonalish=kelgan&limit=100", f.path)
        assertTrue(t.kutmoqda); assertNull(t.summa); assertEquals("—", kbPul(t.summa))
        val f2 = Fake(ok("""{"ok":true,"xulosa":{"jami_qator":10,"yashirin_qator":2,"akt_yoq":1,"akt_kutmoqda":0,"hajm_oshgan":null},"muammolar":[{"kod":"1.1","nom":"Qazish","birlik":"m3","f2_hajm":10,"fakt_hajm":8,"muammo":"hajm_oshgan"}]}"""))
        val c = (api(f2).f2Tekshiruv(4) as KOut.Ok).v
        assertEquals("/api/tomon?bolim=f2_tekshiruv&kompaniya_id=7&taqdim_id=4", f2.path)
        assertEquals(10, c.qator); assertNull(c.hajmOshgan); assertTrue(!c.toza); assertEquals(1, c.muammolar.size)
    }

    @Test fun lab_reads_and_stol_filter_go_through_the_lab_endpoint() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"filtr":"nomos","jami":{"hammasi":5,"nomos":2},"qatorlar":[{"id":3,"sinov_nom":"Beton","natija":"mos_emas","obyekt_id":22,"qayta_sinov":true,"taqdim_holat":"tuzatish"}]}}"""))
        val s = (api(f).stol("nomos") as KOut.Ok).v
        assertEquals("/api/laboratoriya?bolim=stol&kompaniya_id=7&filtr=nomos", f.path)
        assertEquals(2, s.jami["nomos"]); assertEquals("tuzatish", s.qatorlar.single().taqdimHolat); assertTrue(s.qatorlar.single().qayta)
        val g = Fake(ok("""{"ok":true,"natija":[{"id":8,"sinov_nom":"Zichlik","holat":"ochiq","natija":"kutilmoqda","kechikkan":true,"obyekt_id":22}]}"""))
        val r = (api(g).sorovlar("kelgan", "ochiq") as KOut.Ok).v.single()
        assertEquals("/api/laboratoriya?bolim=royxat&kompaniya_id=7&yonalish=kelgan&holat=ochiq", g.path)
        assertTrue(r.kechikkan); assertEquals("kutilmoqda", r.natija)
    }
}
