package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import uz.anncorp.qurai.ui.kabinet.BuyurtmaHolatlar
import uz.anncorp.qurai.ui.kabinet.epochKunIso
import uz.anncorp.qurai.ui.kabinet.KabBody
import uz.anncorp.qurai.ui.kabinet.KABINET_NATIV
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.kabMatn
import uz.anncorp.qurai.ui.kabinet.KbAloqa
import uz.anncorp.qurai.ui.kabinet.KbSorovYuborish
import uz.anncorp.qurai.ui.kabinet.kbLabAloqalari
import uz.anncorp.qurai.ui.kabinet.kbSorovTayyor
import uz.anncorp.qurai.ui.kabinet.KbBand
import uz.anncorp.qurai.ui.kabinet.KbBody
import uz.anncorp.qurai.ui.kabinet.kbJami
import uz.anncorp.qurai.ui.kabinet.kbKundan
import uz.anncorp.qurai.ui.kabinet.kbKunOldin
import uz.anncorp.qurai.ui.kabinet.KbLabNatijaYuborish
import uz.anncorp.qurai.ui.kabinet.KbMaydon
import uz.anncorp.qurai.ui.kabinet.kbMaydonXatosi
import uz.anncorp.qurai.ui.kabinet.kbMuddatTaklif
import uz.anncorp.qurai.ui.kabinet.KbProtokolYuklash
import uz.anncorp.qurai.ui.kabinet.kbPul
import uz.anncorp.qurai.ui.kabinet.KbShablonlar
import uz.anncorp.qurai.ui.kabinet.kbSummaOqi
import uz.anncorp.qurai.ui.kabinet.KbTekshiruvYozuv
import uz.anncorp.qurai.ui.kabinet.kbXulosa
import uz.anncorp.qurai.ui.kabinet.muddatIso
import uz.anncorp.qurai.ui.kabinet.son
import uz.anncorp.qurai.ui.kabinet.sonOqi
import uz.anncorp.qurai.ui.kabinet.TenderHolatlar
import uz.anncorp.qurai.ui.kabinet.TQatorYozuv
import uz.anncorp.qurai.ui.kabinet.TTaklifShart
import uz.anncorp.qurai.ui.kabinet.TTaklifYozuvQator
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.isoEpochDay
import uz.anncorp.qurai.ui.kompaniya.matn
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Bitim kabinetlari (nazorat, tekshiruv, jurnal, zakazchik, laboratoriya + subpudratchi, subpudrat, yetkazuvchi, tender, tender-ochiq): so'rov tanalari saytdagi bilan bir xil, javoblar saytdagidek o'qiladi, null = «—», xato turlari aniq, holat mashinalari saytdagi jadval. */
class KabinetApiTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var method = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.method = method; this.body = body; return answer }
    }
    private fun apiS(f: Fake) = KabinetApi(f, 7, { "op-x" })
    private fun api(f: Fake) = KabinetApi(f, 7, { "op-1" })
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))

    @Test fun sorov_yarat_body_is_the_sites_body_and_retest_omits_the_test_type() = runBlocking {
        val p = KbSorovYuborish(4, "beton_kub", 22, 9, null, "Plita", "2-qavat", 6, "2026-12-30", "tez", true, null)
        assertEquals(
            obj("""{"amal":"sorov_yarat","kompaniya_id":7,"aloqa_id":4,"sinov_turi":"beton_kub","obyekt_id":22,"aosr_id":9,"qator_id":null,"konstruksiya":"Plita","joy":"2-qavat",
              "namuna_soni":6,"muddat":"2026-12-30","izoh":"tez","majburiy":true,"asl_sorov_id":null,"operation_id":"o"}"""),
            KbBody.sorovYarat(7, p, "o"),
        )
        val q = KbBody.sorovYarat(7, p.copy(aslSorovId = 55, konstruksiya = "", joy = "", izoh = "", muddat = "", namunaSoni = null), "o")
        assertEquals(obj("""{"sinov_turi":null,"asl_sorov_id":55,"konstruksiya":null,"joy":null,"izoh":null,"muddat":null,"namuna_soni":null}""").entries.all { (k, v) -> q[k] == v }, true)
        val f = Fake(ok("""{"ok":true,"natija":{"id":91}}"""))
        assertEquals(91L, (api(f).sorovYubor(p) as KOut.Ok).v)
        assertEquals("/api/laboratoriya", f.path); assertEquals("POST", f.method); assertEquals("op-1", f.body!!["operation_id"].toString().trim('"'))
        assertIs<KOut.Fail>(api(Fake(KRes(0, null))).sorovYubor(p))
        Unit
    }

    @Test fun sorov_yuborish_rules_match_the_site() {
        val royxat = listOf(KbAloqa(1, "faol", "Lab A", "laboratoriya"), KbAloqa(2, "faol", "Lab B", " Laboratoriya "), KbAloqa(3, "kutilmoqda", "Lab C", "laboratoriya"), KbAloqa(4, "faol", "Texnadzor", "nazorat"))
        assertEquals(listOf(1L, 2L), kbLabAloqalari(royxat).map { it.id })
        assertTrue(kbSorovTayyor(1, 5, "beton_kub", false)); assertFalse(kbSorovTayyor(1, 5, null, false)); assertTrue(kbSorovTayyor(1, 5, null, true))
        assertFalse(kbSorovTayyor(null, 5, "x", false)); assertFalse(kbSorovTayyor(1, null, "x", false))
    }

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


    // ---- so'rov tanalari
    @Test fun subpudrat_act_bodies_match_the_site() {
        assertEquals(
            obj("""{"amal":"sub_akt_yoz","kompaniya_id":7,"aloqa_id":3,"obyekt_id":9,"oy":"2026-12-01","qatorlar":[{"topshiriq_id":11,"hajm":2.5}],"akt_id":null,"raqam":null,"izoh":null,"operation_id":"o"}"""),
            KabBody.subAktYoz(7, 3, 9, "2026-12-01", null, "", listOf(11L to 2.5), "o"),
        )
        assertEquals(obj("""{"amal":"sub_akt_yubor","kompaniya_id":7,"sub_akt_id":5,"izoh":"ok","operation_id":"o"}"""), KabBody.subAktYubor(7, 5, "ok", "o"))
        assertEquals(obj("""{"amal":"sub_akt_qaytar","kompaniya_id":7,"sub_akt_id":5,"sabab":null}"""), KabBody.subAktQaytar(7, 5, null))
        assertEquals(obj("""{"amal":"sub_qaror","kompaniya_id":7,"taqdim_id":4,"qaror":"tuzatish","izoh":"nega"}"""), KabBody.subQaror(7, 4, "tuzatish", "nega"))
        assertEquals(obj("""{"amal":"sub_topshiriq_bekor","kompaniya_id":7,"topshiriq_id":8}"""), KabBody.subTopshiriqBekor(7, 8))
        assertEquals(
            obj("""{"amal":"sub_kun_hisobot","kompaniya_id":7,"topshiriq_id":8,"sana":"2026-12-17","hajm":4.0,"izoh":null,"foto_idlar":[],"operation_id":"o"}"""),
            KabBody.subKunHisobot(7, 8, "2026-12-17", 4.0, "", "o"),
        )
        assertEquals(obj("""{"amal":"sub_kun_qaror","kompaniya_id":7,"qator_id":2,"kun_operation_id":"k","qaror":"rad","sabab":"xato hajm"}"""), KabBody.subKunQaror(7, 2, "k", "rad", "xato hajm"))
    }

    @Test fun tender_bodies_match_the_site() {
        assertEquals(obj("""{"soro":"tender_royxat_v1","kompaniya_id":7,"yonalish":"menga","holat":"elon","keyin_id":40}"""), KabBody.tenderRoyxat(7, "menga", null, "elon", null, 40))
        assertEquals(obj("""{"soro":"tender_tafsilot_v2","kompaniya_id":7,"rfq_id":3}"""), KabBody.tenderTafsilot(7, 3))
        assertEquals(
            obj("""{"amal":"tender_otish_v1","kompaniya_id":7,"operation_id":"o","rfq_id":3,"kutilgan_versiya":6,"ga":"bekor","izoh":"sabab","shartnoma_id":null}"""),
            KabBody.tenderOtish(7, 3, 6, "bekor", "sabab", null, "o"),
        )
        assertEquals(
            obj("""{"amal":"tender_raund_v1","kompaniya_id":7,"operation_id":"o","rfq_id":3,"kutilgan_versiya":6,"muddat":"2026-12-30T23:59:00+05:00","izoh":"BAFO"}"""),
            KabBody.tenderRaund(7, 3, 6, "2026-12-30T23:59:00+05:00", "BAFO", "o"),
        )
        assertEquals(
            obj("""{"amal":"tender_taklif_v2","kompaniya_id":7,"operation_id":"o","rfq_id":3,"qatorlar":[{"rfq_qator_id":1,"narx":100.5,"muddat_kun":7}],"izoh":null,"shart":{"qqs_foiz":12.0,"yetkazish_narx":null,"amal_kun":30,"kafolat_oy":null}}"""),
            KabBody.tenderTaklif(7, 3, listOf(TTaklifYozuvQator(1, 100.5, 7)), "", TTaklifShart(12.0, null, "", 30, null), "o"),
        )
        assertEquals(obj("""{"amal":"tender_taklif_qaytar_v2","kompaniya_id":7,"operation_id":"o","taklif_id":4,"kutilgan_versiya":2}"""), KabBody.tenderTaklifQaytar(7, 4, 2, "o"))
        assertEquals(obj("""{"amal":"tender_savol_ber_v1","kompaniya_id":7,"operation_id":"o","rfq_id":3,"savol":"Qachon?"}"""), KabBody.tenderSavolBer(7, 3, "Qachon?", "o"))
        assertEquals(obj("""{"amal":"tender_javob_v1","kompaniya_id":7,"operation_id":"o","savol_id":2,"javob":"Ertaga","ommaviy":true}"""), KabBody.tenderJavob(7, 2, "Ertaga", true, "o"))
        assertEquals(
            obj("""{"amal":"tender_golib_v2","kompaniya_id":7,"operation_id":"o","rfq_id":3,"kutilgan_versiya":6,"tanlov":[{"taklif_id":4,"qator_idlar":[1,2]}],"asos":"eng yaxshi narx","yakun":true}"""),
            KabBody.tenderGolib(7, 3, 6, listOf(4L to listOf(1L, 2L)), "eng yaxshi narx", true, "o"),
        )
        assertEquals(
            obj("""{"amal":"tender_saqla_v1","kompaniya_id":7,"operation_id":"o","rfq_id":null,"kutilgan_versiya":null,"tur":"material","doira":"ochiq","qabul_kompaniya_idlar":null,"obyekt_id":null,"muddat":null,
                "maydonlar":{"sarlavha":"Sement","byudjet_qqs_bilan":null,"byudjet_korsatish":false,"qqs_foiz":12.0,"valyuta":"UZS","baholash_usuli":"narx","meyor":{},"savol_muddat":null},
                "qatorlar":[{"nom":"Sement","birlik":"t","miqdor":5.0}]}"""),
            KabBody.tenderSaqla(7, uz.anncorp.qurai.ui.kabinet.TSaqla(null, null, "material", "ochiq", null, null, null, "Sement", null, null, false, 12.0, "UZS", "narx", emptyMap(), null, null,
                listOf(TQatorYozuv("Sement", "t", 5.0))), "o"),
        )
    }

    @Test fun buyurtma_and_ochiq_bodies_match_the_site() {
        assertEquals(obj("""{"amal":"buyurtma_royxat_v1","kompaniya_id":7,"yonalish":"menga"}"""), KabBody.buyurtmaRoyxat(7, "menga"))
        assertEquals(
            obj("""{"amal":"buyurtma_otish_v1","kompaniya_id":7,"operation_id":"o","buyurtma_id":1,"kutilgan_versiya":3,"holat":"qabul_qilindi","bosqich":null,"izoh":null}"""),
            KabBody.buyurtmaOtish(7, 1, 3, "qabul_qilindi", "o"),
        )
        assertEquals(
            obj("""{"amal":"buyurtma_olish_yoz_v1","kompaniya_id":7,"operation_id":"o","buyurtma_id":1,"kutilgan_versiya":3,"olish":{"manzil":"Ombor 2"}}"""),
            KabBody.buyurtmaOlish(7, 1, 3, "Ombor 2", "o"),
        )
        assertEquals(
            obj("""{"amal":"lot_smetadan","kompaniya_id":7,"data":{"obyekt_id":9,"bolim_id":null,"tur":"material","doira":"ochiq","muddat":"2026-12-30T23:59:00+05:00","nom":"Lot"},"operation_id":"o"}"""),
            KabBody.p1("lot_smetadan", 7, KabBody.lotSmetadan(9, null, "material", "ochiq", "2026-12-30T23:59:00+05:00", "Lot", ""), "o"),
        )
        assertEquals(
            obj("""{"amal":"lot_smetadan","kompaniya_id":7,"data":{"obyekt_id":9,"bolim_id":41,"tur":"subpudrat","doira":"taklif","muddat":"2026-12-30T23:59:00+05:00","nom":"Lot"},"operation_id":"o"}"""),
            KabBody.p1("lot_smetadan", 7, KabBody.lotSmetadan(9, 41, "subpudrat", "taklif", "2026-12-30T23:59:00+05:00", "Lot", ""), "o"),
        )
        assertEquals(obj("""{"amal":"ish_qadam","kompaniya_id":7,"data":{"rfq_id":3,"qadam":"topshiriq"},"operation_id":"o"}"""),
            KabBody.p1("ish_qadam", 7, obj("""{"rfq_id":3,"qadam":"topshiriq"}"""), "o"))
    }

    // ---- yo'llar va javoblar
    @Test fun tomon_reads_use_the_bolim_query_and_read_both_answer_shapes() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":[{"id":3,"holat":"faol","men_rol":"bosh_pudratchi","qarshi_rol":"subpudratchi","qarshi_nom":"Sub MChJ","qarshi_kompaniya_id":21}]}"""))
        val a = (apiS(f).aloqalarSavdo() as KOut.Ok).v
        assertEquals("/api/tomon?bolim=aloqalar&kompaniya_id=7", f.path); assertEquals("GET", f.method)
        assertEquals("subpudratchi", a[0].qarshiRol); assertEquals(21L, a[0].qarshiKompaniyaId)

        val g = Fake(ok("""{"ok":true,"aktlar":[{"id":5,"aloqa_id":3,"obyekt_id":9,"obyekt_nom":"Bog","oy":"2026-12-01","holat":"tuzatish","taqdim_id":4,"qaror_izoh":"hajm","sub_nom":"S","gc_nom":"G","qator_soni":2,"jami_qqs_siz":null}]}"""))
        val ak = (apiS(g).subAktlar("yuborilgan") as KOut.Ok).v
        assertEquals("/api/tomon?bolim=sub_aktlar&kompaniya_id=7&yonalish=yuborilgan", g.path)
        assertEquals("tuzatish", ak[0].holat); assertNull(ak[0].jamiQqsSiz) // noma'lum summa 0 emas
    }

    @Test fun tender_detail_is_read_from_natija_and_unknown_money_stays_null() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"egasi":true,"ochilgan":true,"ruxsat":{"yoz":true,"tasdiq":false},
            "rfq":{"id":3,"raqam":"T-3","nom":"Sement","tur":"material","holat":"elon","effektiv_holat":"takliflar_yopildi","doira":"ochiq","muddat":"2026-12-20T18:59:00+00:00","versiya":6,"raund":1,"valyuta":"UZS","qqs_foiz":12,"byudjet_qqs_bilan":null,"baholash_usuli":"narx"},
            "qatorlar":[{"id":1,"qator_no":1,"lot_no":1,"nom":"M400","birlik":"t","miqdor":5}],"takliflar_soni":1,
            "takliflar":[{"id":4,"yetkazuvchi_nom":"Yet","holat":"berildi","versiya":2,"qqs_foiz":12,"yetkazish_narx":null,"qatorlar":[{"rfq_qator_id":1,"taklif_qator_id":9,"narx":950000,"muddat_kun":5}]}],
            "savollar":[{"id":2,"savol":"Qachon?","javob":null,"ommaviy":true,"meniki":false}],"buyurtmalar":[]}}"""))
        val td = (apiS(f).tenderTafsilot(3) as KOut.Ok).v
        assertEquals("/api/sb", f.path); assertEquals("POST", f.method)
        assertEquals("takliflar_yopildi", td.effektivHolat); assertEquals(6L, td.versiya); assertNull(td.byudjetQqsBilan)
        assertTrue(td.ruxsatYoz); assertFalse(td.ruxsatTasdiq)
        assertEquals(950000.0, td.takliflar[0].qatorlar[0].narx); assertNull(td.takliflar[0].yetkazishNarx)
        assertEquals(1, td.savollar.size); assertNull(td.savollar[0].javob)
    }

    @Test fun tender_list_reads_natija_and_cursor() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"keyingi_id":12,"qatorlar":[{"id":13,"nom":"X","tur":"xizmat","holat":"elon","doira":"ochiq","versiya":1,"egasi":false,"qator_soni":2,"mening_taklifim":{"id":1,"holat":"berildi","versiya":1,"raund":1}}]}}"""))
        val s = (apiS(f).tenderRoyxat("ochiq") as KOut.Ok).v
        assertEquals(12L, s.keyingiId); assertEquals("elon", s.qatorlar[0].effektivHolat); assertEquals("berildi", s.qatorlar[0].meningTaklifHolat)
    }

    @Test fun buyurtma_list_is_flat_and_a_code_on_a_flat_write_is_a_failure_like_on_the_site() = runBlocking {
        val f = Fake(ok("""{"ok":true,"qatorlar":[{"id":1,"holat":"yuborildi","versiya":3,"xaridor_kompaniya_id":5,"ijrochi_kompaniya_id":7,"qator_soni":2,"summa_nds_siz":null}],"keyingi_id":null}"""))
        val b = (apiS(f).buyurtmalar("menga") as KOut.Ok).v
        assertEquals("/api/sb-yoz", f.path); assertNull(b[0].summaNdsSiz)

        val w = Fake(ok("""{"ok":true,"code":"OLISH_KERAK"}"""))
        val r = apiS(w).buyurtmaOtish(1, 3, "tayyor")
        assertIs<KOut.Fail>(r); assertEquals("OLISH_KERAK", r.code)
        assertEquals("Qayerdan olib ketilishini kiriting.", r.kabMatn { it })
    }

    @Test fun failures_are_typed_offline_stale_stepup_forbidden() = runBlocking {
        assertEquals(KFail.OFFLINE, (apiS(Fake(KRes(0, null))).tenderTafsilot(1) as KOut.Fail).kind)
        val stale = apiS(Fake(KRes(200, Json.parseToJsonElement("""{"ok":false,"code":"VERSIYA_ESKI"}""")))).tenderOtish(1, 1, "elon", null, null) as KOut.Fail
        assertEquals(KFail.STALE, stale.kind); assertEquals("Ma’lumot boshqa joyda o‘zgartirilgan. Sahifani yangilang.", stale.kabMatn { it })
        val up = apiS(Fake(KRes(403, Json.parseToJsonElement("""{"ok":false}"""), "STEP_UP_KERAK"))).tenderOtish(1, 1, "elon", null, null) as KOut.Fail
        assertEquals(KFail.STEP_UP, up.kind)
        val denied = apiS(Fake(KRes(200, Json.parseToJsonElement("""{"ok":true,"natija":{"ok":false,"code":"PERMISSION_DENIED"}}""")))).tenderTafsilot(1) as KOut.Fail
        assertEquals(KFail.FORBIDDEN, denied.kind)
    }

    @Test fun every_write_is_one_post_to_the_site_path() = runBlocking {
        val f = Fake(ok("""{"ok":true,"id":5,"versiya":2}"""))
        val r = apiS(f).subAktYubor(5, "izoh")
        assertEquals("/api/tomon", f.path); assertEquals("POST", f.method); assertEquals("op-x", f.body!!["operation_id"]!!.toString().trim('"'))
        assertEquals(5L, (r as KOut.Ok).v.id)
        apiS(f).tenderTaklifQaytar(4, 2); assertEquals("/api/sb-yoz", f.path)
        apiS(f).korsatish(3, true); assertEquals("/api/tender-p1", f.path)
    }

    // ---- holat mashinalari
    @Test fun tender_state_machine_is_the_site_table() {
        assertEquals(22, TenderHolatlar.OTISHLAR.size)
        assertTrue(TenderHolatlar.otishMumkin("elon", "baholash")); assertFalse(TenderHolatlar.otishMumkin("elon", "yopildi"))
        assertTrue(TenderHolatlar.izohKerak("elon", "bekor")); assertTrue(TenderHolatlar.izohKerak("baholash", "yopildi")); assertFalse(TenderHolatlar.izohKerak("bajarilmoqda", "yopildi"))
        assertEquals(listOf("elon", "qaytarish", "bekor"), TenderHolatlar.harakatlar("tasdiqlashda", true, true, false).sortedBy { listOf("elon", "qaytarish", "bekor").indexOf(it) })
        assertEquals(listOf("tahrir", "tasdiqga"), TenderHolatlar.harakatlar("qoralama", true, false, false))
        assertEquals(listOf("ochish", "bekor"), TenderHolatlar.harakatlar("elon", false, true, true))
        assertEquals(listOf("erta_yopish", "bekor"), TenderHolatlar.harakatlar("elon", false, true, false))
        assertEquals(emptyList(), TenderHolatlar.harakatlar("yopildi", true, true, false))
        assertEquals(emptyList(), TenderHolatlar.harakatlar("baholash", false, false, false)) // ruxsatsiz tugma yo'q
        assertTrue(TenderHolatlar.taklifBerishMumkin("elon", false)); assertFalse(TenderHolatlar.taklifBerishMumkin("elon", true)); assertFalse(TenderHolatlar.taklifBerishMumkin("baholash", false))
        // har bir otish-harakat jadvalda bor
        TenderHolatlar.HARAKAT_GA.forEach { (h, ga) -> assertTrue(TenderHolatlar.OTISHLAR.any { it.second == ga }, h) }
    }

    @Test fun supplier_order_steps_are_one_button_per_state() {
        assertEquals("qabul_qilindi" to "Qabul qilish", BuyurtmaHolatlar.IJROCHI_QADAM["yuborildi"])
        assertEquals("topshirildi", BuyurtmaHolatlar.IJROCHI_QADAM["tayyor"]!!.first)
        assertNull(BuyurtmaHolatlar.IJROCHI_QADAM["topshirildi"]); assertNull(BuyurtmaHolatlar.IJROCHI_QADAM["rad"])
    }

    // ---- ko'rsatish
    @Test fun display_helpers_never_turn_unknown_into_zero() {
        assertEquals("—", son(null)); assertEquals("0", son(0.0)); assertEquals("1 234 567,5", son(1234567.5)); assertEquals("-12", son(-12.0)); assertEquals("999", son(999.0))
        assertEquals("2026-12-17", epochKunIso(20804)); assertEquals("1970-01-01", epochKunIso(0)); assertEquals("2024-02-29", epochKunIso(19782))
        assertEquals("2026-12-30T23:59:00+05:00", muddatIso("2026-12-30")); assertNull(muddatIso("30.12.2026"))
        assertEquals(1.5, sonOqi(" 1,5 ")); assertNull(sonOqi("")); assertNull(sonOqi("-3")); assertNull(sonOqi("abc"))
        assertEquals(setOf("subpudratchi", "subpudrat", "yetkazuvchi", "tender", "tender-ochiq"), KABINET_NATIV)
    }
}
