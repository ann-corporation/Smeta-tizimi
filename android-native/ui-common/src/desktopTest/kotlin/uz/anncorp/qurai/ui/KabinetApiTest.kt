package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import uz.anncorp.qurai.ui.kabinet.BuyurtmaHolatlar
import uz.anncorp.qurai.ui.kabinet.KABINET_NATIV
import uz.anncorp.qurai.ui.kabinet.KabBody
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.TQatorYozuv
import uz.anncorp.qurai.ui.kabinet.TTaklifShart
import uz.anncorp.qurai.ui.kabinet.TTaklifYozuvQator
import uz.anncorp.qurai.ui.kabinet.TenderHolatlar
import uz.anncorp.qurai.ui.kabinet.epochKunIso
import uz.anncorp.qurai.ui.kabinet.kabMatn
import uz.anncorp.qurai.ui.kabinet.muddatIso
import uz.anncorp.qurai.ui.kabinet.son
import uz.anncorp.qurai.ui.kabinet.sonOqi
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Bitim kabinetlari: so'rov tanalari saytdagi bilan bir xil, javoblar saytdagidek o'qiladi, xato turlari aniq, holat mashinalari saytdagi jadval. */
class KabinetApiTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var method = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.method = method; this.body = body; return answer }
    }
    private fun api(f: Fake) = KabinetApi(f, 7, { "op-x" })
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))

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
            obj("""{"amal":"tender_saqla_v1","kompaniya_id":7,"operation_id":"o","rfq_id":null,"kutilgan_versiya":null,"tur":"material","doira":"ochiq","qabul_kompaniya_idlar":null,"obyekt_id":null,"muddat":null,"maydonlar":{"sarlavha":"Sement"},"qatorlar":[{"nom":"Sement","birlik":"t","miqdor":5.0}]}"""),
            KabBody.tenderSaqla(7, null, null, "material", "ochiq", null, "Sement", "", "", null, listOf(TQatorYozuv("Sement", "t", 5.0)), "o"),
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
            obj("""{"amal":"lot_smetadan","kompaniya_id":7,"data":{"obyekt_id":9,"tur":"material","doira":"ochiq","muddat":"2026-12-30T23:59:00+05:00","nom":"Lot"},"operation_id":"o"}"""),
            KabBody.p1("lot_smetadan", 7, KabBody.lotSmetadan(9, "material", "ochiq", "2026-12-30T23:59:00+05:00", "Lot", ""), "o"),
        )
        assertEquals(obj("""{"amal":"ish_qadam","kompaniya_id":7,"data":{"rfq_id":3,"qadam":"topshiriq"},"operation_id":"o"}"""),
            KabBody.p1("ish_qadam", 7, obj("""{"rfq_id":3,"qadam":"topshiriq"}"""), "o"))
    }

    // ---- yo'llar va javoblar
    @Test fun tomon_reads_use_the_bolim_query_and_read_both_answer_shapes() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":[{"id":3,"holat":"faol","men_rol":"bosh_pudratchi","qarshi_rol":"subpudratchi","qarshi_nom":"Sub MChJ","qarshi_kompaniya_id":21}]}"""))
        val a = (api(f).aloqalar() as KOut.Ok).v
        assertEquals("/api/tomon?bolim=aloqalar&kompaniya_id=7", f.path); assertEquals("GET", f.method)
        assertEquals("subpudratchi", a[0].qarshiRol); assertEquals(21L, a[0].qarshiKompaniyaId)

        val g = Fake(ok("""{"ok":true,"aktlar":[{"id":5,"aloqa_id":3,"obyekt_id":9,"obyekt_nom":"Bog","oy":"2026-12-01","holat":"tuzatish","taqdim_id":4,"qaror_izoh":"hajm","sub_nom":"S","gc_nom":"G","qator_soni":2,"jami_qqs_siz":null}]}"""))
        val ak = (api(g).subAktlar("yuborilgan") as KOut.Ok).v
        assertEquals("/api/tomon?bolim=sub_aktlar&kompaniya_id=7&yonalish=yuborilgan", g.path)
        assertEquals("tuzatish", ak[0].holat); assertNull(ak[0].jamiQqsSiz) // noma'lum summa 0 emas
    }

    @Test fun tender_detail_is_read_from_natija_and_unknown_money_stays_null() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"egasi":true,"ochilgan":true,"ruxsat":{"yoz":true,"tasdiq":false},
            "rfq":{"id":3,"raqam":"T-3","nom":"Sement","tur":"material","holat":"elon","effektiv_holat":"takliflar_yopildi","doira":"ochiq","muddat":"2026-12-20T18:59:00+00:00","versiya":6,"raund":1,"valyuta":"UZS","qqs_foiz":12,"byudjet_qqs_bilan":null,"baholash_usuli":"narx"},
            "qatorlar":[{"id":1,"qator_no":1,"lot_no":1,"nom":"M400","birlik":"t","miqdor":5}],"takliflar_soni":1,
            "takliflar":[{"id":4,"yetkazuvchi_nom":"Yet","holat":"berildi","versiya":2,"qqs_foiz":12,"yetkazish_narx":null,"qatorlar":[{"rfq_qator_id":1,"taklif_qator_id":9,"narx":950000,"muddat_kun":5}]}],
            "savollar":[{"id":2,"savol":"Qachon?","javob":null,"ommaviy":true,"meniki":false}],"buyurtmalar":[]}}"""))
        val td = (api(f).tenderTafsilot(3) as KOut.Ok).v
        assertEquals("/api/sb", f.path); assertEquals("POST", f.method)
        assertEquals("takliflar_yopildi", td.effektivHolat); assertEquals(6L, td.versiya); assertNull(td.byudjetQqsBilan)
        assertTrue(td.ruxsatYoz); assertFalse(td.ruxsatTasdiq)
        assertEquals(950000.0, td.takliflar[0].qatorlar[0].narx); assertNull(td.takliflar[0].yetkazishNarx)
        assertEquals(1, td.savollar.size); assertNull(td.savollar[0].javob)
    }

    @Test fun tender_list_reads_natija_and_cursor() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"keyingi_id":12,"qatorlar":[{"id":13,"nom":"X","tur":"xizmat","holat":"elon","doira":"ochiq","versiya":1,"egasi":false,"qator_soni":2,"mening_taklifim":{"id":1,"holat":"berildi","versiya":1,"raund":1}}]}}"""))
        val s = (api(f).tenderRoyxat("ochiq") as KOut.Ok).v
        assertEquals(12L, s.keyingiId); assertEquals("elon", s.qatorlar[0].effektivHolat); assertEquals("berildi", s.qatorlar[0].meningTaklifHolat)
    }

    @Test fun buyurtma_list_is_flat_and_a_code_on_a_flat_write_is_a_failure_like_on_the_site() = runBlocking {
        val f = Fake(ok("""{"ok":true,"qatorlar":[{"id":1,"holat":"yuborildi","versiya":3,"xaridor_kompaniya_id":5,"ijrochi_kompaniya_id":7,"qator_soni":2,"summa_nds_siz":null}],"keyingi_id":null}"""))
        val b = (api(f).buyurtmalar("menga") as KOut.Ok).v
        assertEquals("/api/sb-yoz", f.path); assertNull(b[0].summaNdsSiz)

        val w = Fake(ok("""{"ok":true,"code":"OLISH_KERAK"}"""))
        val r = api(w).buyurtmaOtish(1, 3, "tayyor")
        assertIs<KOut.Fail>(r); assertEquals("OLISH_KERAK", r.code)
        assertEquals("Qayerdan olib ketilishini kiriting.", r.kabMatn { it })
    }

    @Test fun failures_are_typed_offline_stale_stepup_forbidden() = runBlocking {
        assertEquals(KFail.OFFLINE, (api(Fake(KRes(0, null))).tenderTafsilot(1) as KOut.Fail).kind)
        val stale = api(Fake(KRes(200, Json.parseToJsonElement("""{"ok":false,"code":"VERSIYA_ESKI"}""")))).tenderOtish(1, 1, "elon", null, null) as KOut.Fail
        assertEquals(KFail.STALE, stale.kind); assertEquals("Ma’lumot boshqa joyda o‘zgartirilgan. Sahifani yangilang.", stale.kabMatn { it })
        val up = api(Fake(KRes(403, Json.parseToJsonElement("""{"ok":false}"""), "STEP_UP_KERAK"))).tenderOtish(1, 1, "elon", null, null) as KOut.Fail
        assertEquals(KFail.STEP_UP, up.kind)
        val denied = api(Fake(KRes(200, Json.parseToJsonElement("""{"ok":true,"natija":{"ok":false,"code":"PERMISSION_DENIED"}}""")))).tenderTafsilot(1) as KOut.Fail
        assertEquals(KFail.FORBIDDEN, denied.kind)
    }

    @Test fun every_write_is_one_post_to_the_site_path() = runBlocking {
        val f = Fake(ok("""{"ok":true,"id":5,"versiya":2}"""))
        val r = api(f).subAktYubor(5, "izoh")
        assertEquals("/api/tomon", f.path); assertEquals("POST", f.method); assertEquals("op-x", f.body!!["operation_id"]!!.toString().trim('"'))
        assertEquals(5L, (r as KOut.Ok).v.id)
        api(f).tenderTaklifQaytar(4, 2); assertEquals("/api/sb-yoz", f.path)
        api(f).korsatish(3, true); assertEquals("/api/tender-p1", f.path)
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
