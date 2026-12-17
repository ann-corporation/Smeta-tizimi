package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import uz.anncorp.qurai.ui.aosr.*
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

/** AOSR native: request bodies equal the site's (t2-ijro / t2-aosr-imzo / t2-aosr-tahrir / t2-tomon), answers are read defensively, rules equal aosr-sana / aosr-zanjir / aosr-qoralama. */
class AosrTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject
    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var method = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.method = method; this.body = body; return answer }
    }
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))
    private fun api(f: Fake) = AosrApi(f, 7, { "op-1" })
    private fun akt(id: Long, raqam: String, holat: String = "yangi", sana: String? = null) = AosrAkt(
        id, 3, "aosr", raqam, sana, "Ish", "", null, null, "subpudratchisiz", "", "", "", "", "", emptyList(), null, "", holat, 1, null, null, emptyList(), null, null,
    )

    @Test fun register_read_body_and_row_shape() = runBlocking {
        val f = Fake(ok("""{"ok":true,"qatorlar":[{"id":5,"obyekt_id":3,"tur":"aosr","raqam":"12","sana":"2026-12-01T00:00:00","ish_nomi":"Armatura","holat":"qogoz","versiya":2,"komissiya":[{"rol":"texnadzor","fio":"A B"}],"boglangan_ish_soni":4,"materiallar_json":[{"nomi":"Beton","soni":2.5}]}]}"""))
        val l = (api(f).akts(3) as KOut.Ok).v
        assertEquals("/api/sb", f.path)
        assertEquals("t2_aosr_reestr_v2", f.body!!["jadval"]!!.jsonPrimitive.content)
        assertEquals("kompaniya_id=eq.7&obyekt_id=eq.3", f.body!!["filtr"]!!.jsonPrimitive.content)
        assertEquals("yaratildi.desc", f.body!!["tartib"]!!.jsonPrimitive.content)
        assertEquals("2026-12-01", l[0].sana); assertEquals("qogoz", l[0].holat); assertEquals(4, l[0].boglanganIsh); assertEquals(2.5, l[0].materialJson[0].soni)
        assertEquals("texnadzor", l[0].komissiya[0].rol)
    }

    @Test fun new_act_body_is_aosr_yoz_v2_with_operation_id_and_never_sends_tasdiqlangan() = runBlocking {
        val f = Fake(ok("""{"ok":true,"id":44,"versiya":1}"""))
        val form = AosrForma(raqam = "5", sana = "2026-12-01", ishNomi = "Beton", komissiya = listOf(AosrKom("texnadzor", "A B"), AosrKom("loyihachi")), holat = "tasdiqlangan")
        val id = (api(f).saqla(3, form) as KOut.Ok).v
        assertEquals(44L, id)
        val b = f.body!!
        assertEquals("/api/sb-yoz", f.path)
        assertEquals("aosr_yoz_v2", b["amal"]!!.jsonPrimitive.content); assertEquals("op-1", b["operation_id"]!!.jsonPrimitive.content)
        assertNull(b["id"]); assertNull(b["kutilgan_versiya"])
        val m = b["malumot"]!!.jsonObject
        assertNull(m["holat"]); assertNull(m["ish_tavsifi"]) // blank text is omitted on create
        assertEquals("Beton", m["ish_nomi"]!!.jsonPrimitive.content)
        assertEquals(2, m["komissiya"]!!.jsonArray.size)
        assertNull(m["komissiya"]!!.jsonArray[1].jsonObject["fio"])
    }

    @Test fun edit_sends_version_no_operation_id_and_clears_blank_fields() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"id":9}}"""))
        val form = AosrForma(id = 9, versiya = 3, raqam = "9", ishNomi = "X", holat = "qogoz")
        assertEquals(9L, (api(f).saqla(3, form) as KOut.Ok).v)
        val b = f.body!!
        assertEquals("3", b["kutilgan_versiya"]!!.jsonPrimitive.content); assertNull(b["operation_id"])
        val m = b["malumot"]!!.jsonObject
        assertEquals("qogoz", m["holat"]!!.jsonPrimitive.content); assertEquals("", m["ish_tavsifi"]!!.jsonPrimitive.content)
        assertTrue(m["boshlanish_sana"] is kotlinx.serialization.json.JsonNull)
    }

    @Test fun stale_version_is_reported_as_stale() = runBlocking {
        val f = Fake(ok("""{"ok":false,"sabab":"versiya","bordagi_versiya":5}"""))
        val r = api(f).saqla(3, AosrForma(id = 1, versiya = 1, ishNomi = "X"))
        assertEquals(KFail.STALE, (r as KOut.Fail).kind)
    }

    @Test fun step_up_cancelled_is_step_up_and_offline_is_offline() = runBlocking {
        val su = Fake(KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"STEP_UP_KERAK"}"""), "STEP_UP_KERAK"))
        assertEquals(KFail.STEP_UP, (api(su).faylBiriktir(1, 2, "skan") as KOut.Fail).kind)
        assertEquals(KFail.OFFLINE, (api(Fake(KRes(0, null))).bekorQil(akt(1, "1")) as KOut.Fail).kind)
        assertEquals(KFail.FORBIDDEN, (api(Fake(KRes(403, null))).bekorQil(akt(1, "1")) as KOut.Fail).kind)
    }

    @Test fun file_attach_scan_is_signed_pdf_is_not() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"holat":"qogoz"}}"""))
        assertEquals("qogoz", (api(f).faylBiriktir(11, 99, "skan") as KOut.Ok).v)
        val b = f.body!!
        assertEquals("aosr_fayl_biriktir_v1", b["amal"]!!.jsonPrimitive.content); assertEquals("99", b["document_id"]!!.jsonPrimitive.content)
        assertEquals("skan", b["fayl_tur"]!!.jsonPrimitive.content); assertEquals("true", b["imzolangan"]!!.jsonPrimitive.content); assertEquals("op-1", b["operation_id"]!!.jsonPrimitive.content)
        api(f).faylBiriktir(11, 99, "pdf")
        assertEquals("false", f.body!!["imzolangan"]!!.jsonPrimitive.content)
    }

    @Test fun commission_autofill_previews_first_then_writes_with_operation_id() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"toldirildi":3,"otkazildi":[{"aosr_id":1,"sabab":"x"}]}}"""))
        val pre = (api(f).komissiyaToldir(3, true) as KOut.Ok).v
        assertEquals(3, pre.toldirildi); assertEquals(1, pre.otkazildi)
        assertEquals("true", f.body!!["dry_run"]!!.jsonPrimitive.content); assertNull(f.body!!["operation_id"])
        api(f).komissiyaToldir(3, false)
        assertEquals("false", f.body!!["dry_run"]!!.jsonPrimitive.content); assertEquals("op-1", f.body!!["operation_id"]!!.jsonPrimitive.content)
        assertEquals("aosr_komissiya_toldir_v1", f.body!!["amal"]!!.jsonPrimitive.content)
    }

    @Test fun materials_preview_then_save_use_aosr_tahrir_v1() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"dry_run":true,"ozgargan_soni":1,"ozgaradi":{"materiallar":{"eski":[],"yangi":[]}}}}"""))
        val r = (api(f).materiallar(akt(5, "1"), listOf(AosrMat("Beton", marka = "M300", soni = 2.0), AosrMat("  ")), true) as KOut.Ok).v
        assertEquals(1, r.ozgargan); assertEquals(listOf("materiallar"), r.maydonlar)
        val b = f.body!!
        assertEquals("aosr_tahrir_v1", b["amal"]!!.jsonPrimitive.content); assertEquals("true", b["dry_run"]!!.jsonPrimitive.content)
        assertEquals(1, b["maydon"]!!.jsonObject["materiallar"]!!.jsonArray.size) // the blank row is dropped, like the site
        assertEquals("1", b["kutilgan_versiya"]!!.jsonPrimitive.content)
    }

    @Test fun send_to_customer_body_is_the_site_taqdim_yarat_for_aosr() = runBlocking {
        val f = Fake(ok("""{"ok":true}"""))
        assertIs<KOut.Ok<*>>(api(f).yubor(4, 55, " "))
        assertEquals("/api/tomon", f.path)
        val b = f.body!!
        assertEquals("taqdim_yarat", b["amal"]!!.jsonPrimitive.content); assertEquals("aosr", b["resurs"]!!.jsonPrimitive.content)
        assertEquals("55", b["manba_id"]!!.jsonPrimitive.content); assertEquals("4", b["aloqa_id"]!!.jsonPrimitive.content)
        assertTrue(b["izoh"] is kotlinx.serialization.json.JsonNull)
    }

    @Test fun contacts_and_submissions_are_read_from_tomon_get_paths() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":[{"id":1,"holat":"faol","qarshi_rol":"zakazchik","qarshi_nom":"Buyurtmachi"},{"id":2,"holat":"yopilgan","qarshi_rol":"zakazchik","qarshi_nom":"Eski"}]}"""))
        val l = (api(f).aloqalar() as KOut.Ok).v
        assertEquals("/api/tomon?bolim=aloqalar&kompaniya_id=7", f.path); assertEquals("GET", f.method); assertNull(f.body)
        assertEquals(listOf(1L), l.map { it.id })
        val g = Fake(ok("""{"ok":true,"natija":[{"id":10,"resurs":"aosr","manba_id":5,"holat":"yuborilgan"},{"id":12,"resurs":"aosr","manba_id":5,"holat":"qabul"},{"id":13,"resurs":"f2","manba_id":5,"holat":"rad"},{"id":14,"resurs":"aosr","manba_id":6,"holat":"qaytarilgan"}]}"""))
        val m = (api(g).taqdimlar() as KOut.Ok).v
        assertEquals("/api/tomon?bolim=taqdimlar&kompaniya_id=7&yonalish=yuborilgan", g.path)
        assertEquals("qabul", m[5]!!.holat) // the newest submission wins; f2 is ignored
        assertNull(m[6]) // taken back = a draft again
    }

    @Test fun coverage_joins_the_status_view_and_unknown_volume_stays_null() = runBlocking {
        val f = object : KTransport {
            override suspend fun call(path: String, method: String, body: JsonObject?): KRes = if (body!!["jadval"]!!.jsonPrimitive.content == "t2_aosr_coverage")
                ok("""{"ok":true,"qatorlar":[{"qator_id":1,"nom":"Beton","kat":null,"fakt_hajm":12.5,"birlik":"m3","yashirin":true,"akt_bor":false},{"qator_id":2,"nom":"Sement","kat":"МАТ","fakt_hajm":null}]}""")
            else ok("""{"ok":true,"qatorlar":[{"qator_id":1,"akt_holat":"tasdiqlangan"}]}""")
        }
        val l = (AosrApi(f, 7) { "x" }.ishlar(3) as KOut.Ok).v
        assertEquals("tasdiqlangan", l[0].aktHolat); assertNull(l[1].aktHolat); assertNull(l[1].faktHajm); assertTrue(l[0].yashirin)
    }

    @Test fun date_rule_equals_the_db_trigger() {
        assertEquals("teskari", aosrSanaXatosi("2026-12-10", "2026-12-05", "2026-12-01", "2026-12-17"))
        assertEquals("teskari", aosrSanaXatosi("2026-12-01", "2026-12-05", null, "2026-12-17"))
        assertEquals("kelajak", aosrSanaXatosi("2027-01-01", null, null, "2026-12-17"))
        assertNull(aosrSanaXatosi("2026-12-17", "2026-12-01", "2026-12-17", "2026-12-17"))
        assertNull(aosrSanaXatosi(null, null, null, "2026-12-17"))
    }

    @Test fun today_in_tashkent_and_epoch_day_roundtrip() {
        assertEquals("1970-01-01", epochDayIso(0)); assertEquals("2026-12-17", epochDayIso(20804))
        // 2026-12-16 20:00 UTC is already 2026-12-17 in Tashkent (UTC+5).
        assertEquals("2026-12-17", bugunToshkent(20803L * 86_400_000L + 20L * 3_600_000L))
        assertEquals("2026-12-16", bugunToshkent(20803L * 86_400_000L + 18L * 3_600_000L))
    }

    @Test fun numbering_skips_cancelled_and_takes_the_largest() {
        assertEquals(1L, keyingiAosrRaqam(emptyList()))
        assertEquals(8L, keyingiAosrRaqam(listOf(akt(1, "3"), akt(2, "AOSR-7"), akt(3, "50", "bekor"))))
    }

    @Test fun draft_from_chosen_works_puts_works_in_section_1_and_materials_in_3() {
        val d = aosrQoralamaTanlangandan(listOf(
            AosrIsh(1, "Armatura o'rnatish", null, "t", null, 1234.5, true, false, null), AosrIsh(2, "Sement", null, null, "МАТ", null, false, false, null),
            AosrIsh(3, "Beton quyish", null, "m3", "ish", 10.0, true, false, null),
        ))
        assertEquals("Armatura o'rnatish", d.ishNomi)
        assertEquals("Armatura o'rnatish — 1 234,5 t\nBeton quyish — 10 m3", d.ishTavsifi)
        assertEquals("Sement", d.materiallar) // no volume from the server -> none written
        assertTrue(aosrResursKatmi("ob")); assertFalse(aosrResursKatmi(null))
    }

    @Test fun new_form_reuses_last_commission_and_filters_work() {
        val a = akt(1, "4").copy(komissiya = listOf(AosrKom("texnadzor", "A")), loyihaTashkiloti = "Loyiha MChJ", blank = "subpudratchili")
        val f = aosrYangiForma(listOf(a), "2026-12-17")
        assertEquals("5", f.raqam); assertEquals("2026-12-17", f.sana); assertEquals("subpudratchili", f.blank); assertEquals("A", f.komissiya[0].fio)
        assertEquals(listOf("smo", "texnadzor", "loyihachi"), aosrYangiForma(emptyList(), "2026-12-17").komissiya.map { it.rol })
        assertEquals("nom", aosrTekshir(f, "2026-12-17"))
        assertEquals("kelajak", aosrTekshir(f.copy(ishNomi = "X", sana = "2027-01-01"), "2026-12-17"))
        val l = listOf(akt(1, "1", "yangi"), akt(2, "2", "qogoz"), akt(3, "3", "bekor"))
        assertEquals(listOf(1L, 2L), aosrFiltr(l, "", "", false).map { it.id })
        assertEquals(listOf(2L), aosrFiltr(l, "qogoz", "", false).map { it.id })
        assertEquals(listOf(3L), aosrFiltr(l, "bekor", "", false).map { it.id })
    }

    @Test fun role_hint_and_receivers() {
        assertTrue(aosrYozaOladi("pto")); assertFalse(aosrYozaOladi("kuzatuvchi")); assertTrue(aosrYozaOladi(null))
        assertEquals(listOf(1L), aosrQabulQiluvchilar(listOf(AosrAloqa(1, "A", "zakazchik"), AosrAloqa(2, "B", "pudratchi"))).map { it.id })
    }
}
