package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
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
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * The rest of the AOSR page on the device: razdel order, bulk-link suggestions (ported rules), lab request, signers, drawings, token saga.
 * Request bodies are the ones the site sends (see the file header of AosrIjro.kt).
 */
class AosrIjroTest {
    private class Call(val path: String, val method: String, val body: JsonObject?)
    private class Fake(val answer: (Call) -> KRes) : KTransport {
        val calls = ArrayList<Call>()
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { val c = Call(path, method, body); calls.add(c); return answer(c) }
    }
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))
    private var n = 0
    private fun api(f: Fake) = AosrApi(f, 7, { "op-${++n}" })
    private fun akt(id: Long, raqam: String, ish: String = "Ish", tavsif: String = "", holat: String = "yangi", sana: String? = null, bosh: String? = null, boglangan: Int? = 0, izoh: String = "", bajarilgan: String = "") = AosrAkt(
        id, 3, "aosr", raqam, sana, ish, tavsif, bosh, null, "subpudratchisiz", "", "", "", "", "", emptyList(), null, izoh, holat, 1, boglangan, null, emptyList(), null, null, bajarilgan,
    )

    // ------------------------------------------------------------------ razdel order (razdel-xaritasi.ts / ijro-tayyorla.ts)
    private val meta = listOf(
        AosrQatorMeta(1, null, 2, "rz", "Poydevor"), AosrQatorMeta(2, null, 1, "rz", "Yer ishlari"), AosrQatorMeta(3, 1, 1, "bl", "Armirovka"),
        AosrQatorMeta(4, 2, 1, "bl", "Kotlovan"), AosrQatorMeta(5, 1, 5, "rz", "Plita"), AosrQatorMeta(6, 5, 1, "bl", "Beton plita"), AosrQatorMeta(9, null, 9, "bl", "Razdelsiz"),
    )

    @Test fun razdel_map_nearest_ancestor_and_path() {
        val rz = aosrRazdelXaritasi(meta)
        assertEquals(1L, rz.getValue(3).id); assertEquals(listOf(2L), rz.getValue(3).yol)
        assertEquals(5L, rz.getValue(6).id); assertEquals(listOf(2L, 5L), rz.getValue(6).yol) // path = tartib of each ancestor from the root
        assertNull(rz.getValue(9).id); assertEquals(AOSR_RAZDELSIZ.yol, rz.getValue(9).yol)
        assertEquals(1L, rz.getValue(1).id) // a section is its own section
    }

    @Test fun register_order_is_razdel_then_work_date_then_number_then_id() {
        val rz = aosrRazdelXaritasi(meta)
        val a1 = akt(1, "5", sana = "2026-03-01"); val a2 = akt(2, "6", sana = "2026-01-01"); val a3 = akt(3, "7", sana = "2026-01-01")
        val a4 = akt(4, "8", sana = "2026-02-01", bosh = "2025-12-01"); val a5 = akt(5, "9", sana = "2025-01-01")
        val m = mapOf(
            1L to aosrTartibMeta(a1, listOf(4), rz), // Yer ishlari (path [1])
            2L to aosrTartibMeta(a2, listOf(3), rz), // Poydevor (path [2])
            3L to aosrTartibMeta(a3, listOf(6, 3), rz), // smallest path among linked rows: Poydevor [2] < Plita [2,5]
            4L to aosrTartibMeta(a4, listOf(4), rz), // Yer ishlari; work date = start date 2025-12-01
            5L to aosrTartibMeta(a5, emptyList(), rz), // no rows -> razdelsiz, last
        )
        val order = aosrTartibla(listOf(a1, a2, a3, a4, a5), m).map { it.id }
        assertEquals(listOf(4L, 1L, 2L, 3L, 5L), order)
        assertEquals("2025-12-01", m.getValue(4).ishSana)
        // without the tree: by work date, number, id
        assertEquals(listOf(5L, 4L, 2L, 3L, 1L), aosrTartibla(listOf(a1, a2, a3, a4, a5)).map { it.id })
    }

    @Test fun number_check_finds_gaps_and_duplicates_and_print_book_skips_cancelled_and_auto() {
        val r = aosrRaqamTekshiruv(listOf(akt(1, "1"), akt(2, "2"), akt(3, "5"), akt(4, "5"), akt(5, "x")))
        assertEquals(listOf(3L, 4L), r.yoq); assertEquals(listOf(5L), r.takror)
        assertTrue(aosrAvtoQoralama(akt(1, "1", izoh = "  Avto: yaratildi")))
        assertFalse(aosrAvtoQoralama(akt(1, "1", holat = "qogoz", izoh = "avto: x")))
        val kitob = aosrKitobAktlari(listOf(akt(1, "1"), akt(2, "2", holat = "bekor"), akt(3, "3", izoh = "avto: x"), akt(4, "4")), emptyMap()).map { it.id }
        assertEquals(listOf(1L, 4L), kitob)
    }

    @Test fun razdel_reads_use_the_sites_filters() = runBlocking {
        val f = Fake { c -> if (c.body?.get("jadval")?.jsonPrimitive?.content == "t2_qator") ok("""{"ok":true,"qatorlar":[{"id":1,"ota_id":null,"tartib":3,"tur":"rz","nom":"A"}]}""") else ok("""{"ok":true,"qatorlar":[{"aosr_id":10,"qator_id":1,"hajm":2.5},{"aosr_id":10,"qator_id":2,"hajm":null}]}""") }
        val m = (api(f).qatorMeta(3) as KOut.Ok).v
        assertEquals(AosrQatorMeta(1, null, 3, "rz", "A"), m[0])
        val b = f.calls[0].body!!
        assertEquals("obyekt_id=eq.3", b["filtr"]!!.jsonPrimitive.content); assertEquals("id,ota_id,tartib,tur,nom", b["ustunlar"]!!.jsonPrimitive.content)
        assertEquals("id.asc", b["tartib"]!!.jsonPrimitive.content); assertEquals("200000", b["limit"]!!.jsonPrimitive.content)
        val ids = (1L..250L).toList()
        val bog = (api(f).aktQatorlari(ids) as KOut.Ok).v
        assertEquals(3, f.calls.size - 1) // 3 batches of <= 100 acts
        val first = f.calls[1].body!!
        assertEquals("kompaniya_id=eq.7&aosr_id=in.(${ids.take(100).joinToString(",")})", first["filtr"]!!.jsonPrimitive.content)
        assertEquals("t2_aosr_bog", first["jadval"]!!.jsonPrimitive.content); assertEquals("aosr_id,qator_id,hajm", first["ustunlar"]!!.jsonPrimitive.content)
        assertEquals(2.5, bog.getValue(10)[1]); assertNull(bog.getValue(10)[2])
    }

    @Test fun incomplete_link_read_is_an_error_not_a_guess() = runBlocking {
        val f = Fake { KRes(500, Json.parseToJsonElement("""{"ok":false,"error":"x"}""")) }
        assertTrue(api(f).aktQatorlari(listOf(1)) is KOut.Fail)
    }

    // ------------------------------------------------------------------ suggestions (aosr-taklif.ts)
    @Test fun stems_drop_stopwords_and_cut_to_five_letters() {
        assertEquals(listOf("армир", "фунда", "плиты"), aosrIldizlar("Армирование фундаментной плиты"))
        assertEquals(listOf("beton", "quyis"), aosrIldizlar("Beton quyish ishlari uchun").take(2))
        assertEquals(listOf("плита"), aosrIldizlar("Устройство плита")) // «устройство» is a stop word
    }

    private val smeta = listOf(
        AosrQatorMeta(1, null, 1, "rz", "Фундаменты"), AosrQatorMeta(2, 1, 1, "bl", "Армирование фундаментной плиты"), AosrQatorMeta(3, 1, 2, "bl", "Бетонирование фундаментной плиты"),
        AosrQatorMeta(4, null, 2, "rz", "Стены"), AosrQatorMeta(5, 4, 1, "bl", "Кладка стен из кирпича"),
    )

    @Test fun suggestions_rank_by_work_type_element_and_fact_and_respect_the_threshold() {
        val nomz = aosrIshNomzodlari(smeta, setOf(3L))
        assertEquals(listOf(2L, 3L, 5L), nomz.map { it.id })
        val a1 = akt(10, "1", "Армирование плиты Пм-1"); val a2 = akt(11, "2", "Устройство основания под полы")
        val t = aosrTakliflarQur(listOf(a1, a2), nomz)
        assertEquals(2L, t.getValue(10)[0].qatorId) // work type + element match beat the concrete row
        assertTrue(t.getValue(10)[0].sabab.containsAll(listOf("nom o‘xshash", "ish turi mos", "element mos")))
        assertTrue(t.getValue(10).all { it.ball >= 0.3 && it.ball <= 1.0 })
        assertTrue(t.getValue(10).size <= 3)
        val (guruh, taklifsiz) = aosrRazdelBoyicha(listOf(10, 11), t)
        assertEquals(listOf(10L), guruh.single().aktlar); assertEquals(listOf(11L), taklifsiz)
        assertEquals("yuqori", aosrIshonch(0.7)); assertEquals("orta", aosrIshonch(0.5)); assertEquals("past", aosrIshonch(0.4))
        // an empty text or no candidates suggests nothing (never guessed)
        assertTrue(aosrTakliflarQur(listOf(akt(12, "3", "")), nomz).isEmpty()); assertTrue(aosrTakliflarQur(listOf(a1), emptyList()).isEmpty())
    }

    @Test fun volume_from_text_only_when_the_unit_equals_the_rows_unit() {
        val a = akt(1, "1", "Бетон плиты 12,5 м3", "толщина 200 мм", bajarilgan = "")
        assertEquals(12.5, aosrMatndanHajm(a, "м3"))
        assertEquals(12.5, aosrMatndanHajm(a, "м³"))
        assertNull(aosrMatndanHajm(a, "м2")); assertNull(aosrMatndanHajm(a, "")); assertNull(aosrMatndanHajm(a, null))
        assertEquals(100.0, aosrMatndanHajm(akt(2, "2", "Армирование 100 кг"), "кг"))
        assertNull(aosrMatndanHajm(akt(3, "3", "Слой 200 мм"), "м")) // mm is a thickness
    }

    @Test fun bulk_plan_threshold_text_volume_fact_remainder_split_and_unknown_is_null() {
        val aktlar = mapOf(1L to akt(1, "1", "Бетон 10 м3"), 2L to akt(2, "2", "Бетон плита"), 3L to akt(3, "3", "Бетон колонны"), 4L to akt(4, "4", "Прочее"))
        fun tk(q: Long, b: Double) = listOf(AosrTaklif(q, b, "n", null, "", false, emptyList()))
        val takl = mapOf(1L to tk(100, 0.9), 2L to tk(100, 0.8), 3L to tk(100, 0.75), 4L to tk(200, 0.5))
        val rej = aosrOmmaviyReja(aktlar, takl, mapOf(100L to AosrQatorFakt(40.0, "м3", 5.0), 200L to AosrQatorFakt(null, "м3")))
        assertEquals(listOf(4L), rej.qolda) // 0.5 < 0.7 -> by hand
        val j = rej.juftlar.associateBy { it.aktId }
        assertEquals(10.0, j.getValue(1).hajm); assertEquals("matn", j.getValue(1).hajmManba)
        // remainder = 40 - 5 - 10 = 25, split over the two acts without text volume
        assertEquals(12.5, j.getValue(2).hajm); assertEquals("fakt", j.getValue(2).hajmManba); assertEquals(12.5, j.getValue(3).hajm)
        // threshold 0 sends the low one too; its fact is unknown -> volume null, never 0
        val all = aosrOmmaviyReja(aktlar, takl, mapOf(100L to AosrQatorFakt(40.0, "м3"), 200L to AosrQatorFakt(null, "м3")), 0.0).juftlar.associateBy { it.aktId }
        assertNull(all.getValue(4).hajm); assertEquals("yoq", all.getValue(4).hajmManba)
        // the user's own choice is taken even below the threshold
        val own = aosrOmmaviyReja(aktlar, takl, emptyMap(), 0.9, mapOf(4L to 300L)).juftlar.associateBy { it.aktId }
        assertEquals(300L, own.getValue(4).qatorId)
        // remainder <= 0 leaves the volume unknown
        val zero = aosrOmmaviyReja(mapOf(2L to aktlar.getValue(2)), mapOf(2L to takl.getValue(2)), mapOf(100L to AosrQatorFakt(5.0, "м3", 5.0))).juftlar.single()
        assertNull(zero.hajm)
        assertEquals(listOf(2L), aosrBoglanmaganAktlar(listOf(akt(1, "1", boglangan = 3), akt(2, "2", boglangan = 0), akt(3, "3", holat = "bekor", boglangan = 0))))
    }

    @Test fun link_write_body_is_aosr_bog_hajm_v1_with_one_row_and_null_volume() = runBlocking {
        val f = Fake { ok("""{"ok":true}""") }
        assertTrue(api(f).bogHajm(10, 4, 12.5) is KOut.Ok); assertTrue(api(f).bogHajm(11, 5, null) is KOut.Ok)
        val b = f.calls[0].body!!; assertEquals("/api/sb-yoz", f.calls[0].path); assertEquals("POST", f.calls[0].method)
        assertEquals("aosr_bog_hajm_v1", b["amal"]!!.jsonPrimitive.content); assertEquals("7", b["kompaniya_id"]!!.jsonPrimitive.content); assertEquals("10", b["aosr_id"]!!.jsonPrimitive.content)
        assertEquals("4", b["bog"]!!.jsonArray[0].jsonObject["qator_id"]!!.jsonPrimitive.content); assertEquals("12.5", b["bog"]!!.jsonArray[0].jsonObject["hajm"]!!.jsonPrimitive.content)
        assertTrue(b["operation_id"]!!.jsonPrimitive.content.startsWith("op-"))
        assertTrue(f.calls[1].body!!["bog"]!!.jsonArray[0].jsonObject["hajm"] is JsonNull)
    }

    // ------------------------------------------------------------------ lab (SinovSorovYubor / t2-lab-sorov)
    @Test fun lab_reads_filter_active_laboratories_and_read_act_blocks() = runBlocking {
        val f = Fake { c ->
            when {
                c.path.contains("bolim=aloqalar") -> ok("""{"ok":true,"natija":[{"id":1,"holat":"faol","qarshi_rol":" Laboratoriya ","qarshi_nom":"Lab A"},{"id":2,"holat":"yopiq","qarshi_rol":"laboratoriya","qarshi_nom":"Lab B"},{"id":3,"holat":"faol","qarshi_rol":"texnadzor","qarshi_nom":"TN"}]}""")
                c.path.contains("bolim=turlar") -> ok("""{"ok":true,"natija":[{"kalit":"beton_kub","nom":"Beton kub","standart":"ГОСТ 10180"}]}""")
                c.path.contains("bolim=aosr_holat") -> ok("""{"ok":true,"aktlar":[{"aosr_id":10,"bloklangan":true,"holat":{"nomos":[{"murojaat_id":1,"nom":"Beton"}],"kutilmoqda":[{"murojaat_id":2,"nom":"Grunt"}]}},{"aosr_id":11,"bloklangan":false,"holat":{"nomos":[],"kutilmoqda":[{"murojaat_id":3,"nom":"Grunt"}]}}]}""")
                else -> ok("""{"ok":true,"natija":[{"id":5,"sinov_turi":"beton_kub","sinov_nom":"Beton kub","holat":"ochiq","natija":"mos_emas","majburiy":true,"qayta_sinov":false}]}""")
            }
        }
        val a = api(f)
        assertEquals(listOf(AosrLabAloqa(1, "Lab A")), (a.labAloqalar() as KOut.Ok).v)
        assertEquals("/api/tomon?bolim=aloqalar&kompaniya_id=7", f.calls[0].path); assertEquals("GET", f.calls[0].method); assertNull(f.calls[0].body)
        assertEquals("beton_kub", (a.sinovTurlari() as KOut.Ok).v[0].kalit); assertEquals("/api/laboratoriya?bolim=turlar&kompaniya_id=7", f.calls[1].path)
        val h = (a.sinovHolatlari(3) as KOut.Ok).v
        assertEquals("/api/laboratoriya?bolim=aosr_holat&kompaniya_id=7&obyekt_id=3", f.calls[2].path)
        assertEquals("Sinov mos emas: Beton", aosrSinovMatni(h[10])); assertEquals("Sinov natijasi kutilmoqda: Grunt", aosrSinovMatni(h[11])); assertNull(aosrSinovMatni(null))
        val s = (a.sorovlar(3, 10) as KOut.Ok).v
        assertEquals("/api/laboratoriya?bolim=royxat&kompaniya_id=7&yonalish=yuborilgan&obyekt_id=3&aosr_id=10", f.calls[3].path); assertEquals("mos_emas", s[0].natija)
    }

    @Test fun lab_request_body_equals_sorov_yarat_and_retest_sends_no_type() = runBlocking {
        val f = Fake { ok("""{"ok":true,"id":77,"holat":"ochiq"}""") }
        val id = (api(f).sorovYubor(AosrSorovForma(1, "beton_kub", 3, 10, null, "Fm-1", "", 6, "2026-12-20", "", true)) as KOut.Ok).v
        assertEquals(77L, id)
        val b = f.calls[0].body!!; assertEquals("/api/laboratoriya", f.calls[0].path); assertEquals("POST", f.calls[0].method)
        assertEquals("sorov_yarat", b["amal"]!!.jsonPrimitive.content); assertEquals("7", b["kompaniya_id"]!!.jsonPrimitive.content); assertEquals("1", b["aloqa_id"]!!.jsonPrimitive.content)
        assertEquals("beton_kub", b["sinov_turi"]!!.jsonPrimitive.content); assertEquals("3", b["obyekt_id"]!!.jsonPrimitive.content); assertEquals("10", b["aosr_id"]!!.jsonPrimitive.content)
        assertEquals("Fm-1", b["konstruksiya"]!!.jsonPrimitive.content); assertTrue(b["joy"] is JsonNull); assertEquals("6", b["namuna_soni"]!!.jsonPrimitive.content)
        assertEquals("2026-12-20", b["muddat"]!!.jsonPrimitive.content); assertTrue(b["izoh"] is JsonNull); assertEquals("true", b["majburiy"]!!.jsonPrimitive.content)
        assertTrue(b["asl_sorov_id"] is JsonNull); assertTrue(b["qator_id"] is JsonNull); assertTrue(b["operation_id"]!!.jsonPrimitive.content.isNotEmpty())
        api(f).sorovYubor(AosrSorovForma(1, "beton_kub", 3, 10, null, aslSorovId = 5, majburiy = false))
        val r = f.calls[1].body!!; assertTrue(r["sinov_turi"] is JsonNull); assertEquals("5", r["asl_sorov_id"]!!.jsonPrimitive.content); assertEquals("false", r["majburiy"]!!.jsonPrimitive.content)
    }

    @Test fun required_tests_come_from_the_act_text() {
        assertEquals(listOf("beton"), aosrLabTalablari("Устройство монолитной плиты"))
        assertEquals(listOf("beton"), aosrLabTalablari("Beton quyish ishlari"))
        assertEquals(listOf("grunt"), aosrLabTalablari("Послойное уплотнение грунта")); assertEquals(listOf("grunt"), aosrLabTalablari("Обратная засыпка пазух"))
        assertEquals(listOf("payvand"), aosrLabTalablari("Сварка закладных деталей")); assertEquals(listOf("payvand"), aosrLabTalablari("Payvand ishlari"))
        assertEquals(listOf("beton", "payvand"), aosrLabTalablari("Монолитный каркас", "сварные соединения арматуры"))
        assertEquals(emptyList(), aosrLabTalablari("Штукатурка стен", null, "")); assertEquals(emptyList(), aosrLabTalablari("", null))
        assertEquals("beton_kub", AOSR_LAB_SOROV_TURI["beton"]); assertEquals("grunt_zichlik", AOSR_LAB_SOROV_TURI["grunt"]); assertNull(AOSR_LAB_SOROV_TURI["payvand"])
    }

    // ------------------------------------------------------------------ signers (obyekt-imzochi.ts)
    @Test fun signers_read_and_save_bodies() = runBlocking {
        val f = Fake { c ->
            if (c.method == "GET") ok("""{"ok":true,"natija":{"obyekt_id":3,"imzochilar":[{"rol":"texnadzor","effektiv":{"fio":"A B","lavozim":"inj","tashkilot":null},"yozish":{"obyekt":true}},{"rol":"loyihachi","effektiv":null,"yozish":{"obyekt":false}}]}}""")
            else ok("""{"ok":true}""")
        }
        val l = (api(f).imzochilar(3) as KOut.Ok).v
        assertEquals("/api/tomon?bolim=imzochilar&kompaniya_id=7&obyekt_id=3", f.calls[0].path)
        assertEquals("A B", l[0].fio); assertTrue(l[0].yozishObyekt); assertNull(l[1].fio)
        assertTrue(api(f).imzochiSaqla(3, "texnadzor", "", "inj", " A B ") is KOut.Ok)
        val b = f.calls[1].body!!; assertEquals("/api/tomon", f.calls[1].path); assertEquals("POST", f.calls[1].method)
        assertEquals("imzochi_saqla", b["amal"]!!.jsonPrimitive.content); assertEquals("7", b["kompaniya_id"]!!.jsonPrimitive.content); assertEquals("3", b["obyekt_id"]!!.jsonPrimitive.content)
        assertEquals("texnadzor", b["rol"]!!.jsonPrimitive.content); assertEquals("obyekt", b["daraja"]!!.jsonPrimitive.content); assertTrue(b["razdel_id"] is JsonNull)
        assertEquals("A B", b["fio"]!!.jsonPrimitive.content); assertEquals("inj", b["lavozim"]!!.jsonPrimitive.content); assertTrue(b["tashkilot"] is JsonNull)
        assertTrue(b["operation_id"]!!.jsonPrimitive.content.isNotEmpty())
    }

    @Test fun saved_signer_fills_only_the_empty_member_of_the_same_role_and_is_offered_on_new_empty_forms() {
        val kom = listOf(AosrKom("texnadzor"), AosrKom("loyihachi", "Zzz"), AosrKom("smo", lavozim = "prorab"))
        val r = aosrKomissiyagaImzochi(kom, "texnadzor", " A B ", " inj ")
        assertEquals(AosrKom("texnadzor", "A B", "inj"), r[0]); assertEquals(kom[1], r[1])
        assertEquals("prorab", aosrKomissiyagaImzochi(kom, "smo", "Q", "x")[2].lavozim) // an existing position stays
        assertEquals(kom, aosrKomissiyagaImzochi(kom, "zakazchik", "Q", "x")) // the site matches the role name literally
        assertTrue(aosrImzochiTaklifi(AosrForma(komissiya = listOf(AosrKom("smo"))))); assertFalse(aosrImzochiTaklifi(AosrForma(id = 4)))
        assertFalse(aosrImzochiTaklifi(AosrForma(komissiya = listOf(AosrKom("smo", "X")))))
    }

    // ------------------------------------------------------------------ drawings (AosrChizmaTanlash)
    @Test fun drawings_read_paths_and_field_text() = runBlocking {
        val f = Fake { c ->
            if (c.path.contains("bolim=royxat")) ok("""{"ok":true,"toplamlar":[{"id":1,"marka":"КЖ","varaq":"12","bosqich":"РД","egasi":false,"revizyalar":[{"revizya":2,"holat":"ruxsat","ruxsat_vaqti":"2026-11-12T10:00:00"},{"revizya":3,"holat":"qoralama","ruxsat_vaqti":null}]},{"id":2,"marka":"АР","varaq":"3","bosqich":"РД","egasi":false,"revizyalar":[{"revizya":1,"holat":"ruxsat","ruxsat_vaqti":"2026-10-01T00:00:00"}]},{"id":3,"marka":"КЖ","varaq":"2","bosqich":"РД","egasi":false,"revizyalar":[{"revizya":1,"holat":"ruxsat","ruxsat_vaqti":null}]}]}""")
            else ok("""{"ok":true,"boglanishlar":[{"toplam_id":1,"marka":"КЖ","varaq":"12","bosqich":"РД","ishlatilgan":1,"joriy":2,"aosr_id":10},{"toplam_id":2,"marka":"АР","varaq":"3","bosqich":"РД","ishlatilgan":1,"joriy":1,"aosr_id":10},{"toplam_id":3,"marka":"КЖ","varaq":"2","bosqich":"РД","ishlatilgan":1,"joriy":1,"aosr_id":10},{"toplam_id":3,"marka":"КЖ","varaq":"2","bosqich":"РД","ishlatilgan":1,"joriy":1,"aosr_id":99}]}""")
        }
        val c = (api(f).chizmalar(3) as KOut.Ok).v
        assertEquals("/api/loyihachi?bolim=royxat&kompaniya_id=7&obyekt_id=3", f.calls[0].path); assertEquals("/api/loyihachi?bolim=taasir&kompaniya_id=7&obyekt_id=3", f.calls[1].path)
        assertEquals(2, c.varaqlar[0].joriy) // the highest `ruxsat` revision
        // joriy revision used (КЖ-12 rev 2 with its date), sorted by mark then numeric sheet: АР before КЖ, КЖ-2 before КЖ-12
        assertEquals("АР-3 (РД), рев. 1 от 01.10.2026; КЖ-2 (РД), рев. 1; КЖ-12 (РД), рев. 2 от 12.11.2026", aosrLoyihaHujjatiMatni(c, 10))
        assertEquals("", aosrLoyihaHujjatiMatni(c, 55))
    }

    // ------------------------------------------------------------------ token saga (hujjatTokenBilan / tokenBilan)
    private fun tokenFake(sarfla: KRes, onYakun: () -> Unit = {}): Fake = Fake { c ->
        when (c.body?.get("amal")?.jsonPrimitive?.content) { "token_sarfla_v1" -> sarfla; "token_yakunla_v1" -> { onYakun(); ok("""{"ok":true}""") }; else -> ok("""{"ok":true}""") }
    }
    private fun amallar(f: Fake) = f.calls.map { it.body?.get("amal")?.jsonPrimitive?.content }

    @Test fun token_spend_body_equals_the_sites_for_the_blank() = runBlocking {
        val f = tokenFake(ok("""{"ok":true,"sarflandi":3,"bepul_takror":false}"""))
        val r = api(f).hujjatTokenBilan("АОСР PDF № 5 · Obyekt", "ab12", 3) { true } as KOut.Ok
        assertEquals(3L, r.v.sarflandi); assertFalse(r.v.bepulTakror)
        val b = f.calls[0].body!!; assertEquals("/api/sb-yoz", f.calls[0].path)
        assertEquals("token_sarfla_v1", b["amal"]!!.jsonPrimitive.content); assertEquals("7", b["kompaniya_id"]!!.jsonPrimitive.content); assertEquals("hujjat", b["tur_amal"]!!.jsonPrimitive.content)
        assertEquals("0", b["birlik_soni"]!!.jsonPrimitive.content); assertEquals(r.v.sarfOpId, b["operation_id"]!!.jsonPrimitive.content)
        val m = b["meta"]!!.jsonObject
        assertEquals("AOSR", m["hujjat"]!!.jsonPrimitive.content); assertEquals("АОСР PDF № 5 · Obyekt", m["sabab"]!!.jsonPrimitive.content); assertEquals("0", m["yacheyka"]!!.jsonPrimitive.content)
        assertEquals("formula", m["sanoq"]!!.jsonPrimitive.content); assertEquals("ab12", m["xesh"]!!.jsonPrimitive.content); assertEquals("3", m["obyekt"]!!.jsonPrimitive.content)
        assertTrue(m.size <= 10 && m.values.all { it.jsonPrimitive.content.length <= 200 })
        assertEquals(listOf("token_sarfla_v1", "token_yakunla_v1"), amallar(f)) // delivered, then finished
        val y = f.calls[1].body!!; assertEquals(r.v.sarfOpId, y["sarf_operation_id"]!!.jsonPrimitive.content); assertEquals("7", y["kompaniya_id"]!!.jsonPrimitive.content)
    }

    @Test fun repeat_of_the_same_content_is_free_and_not_finished() = runBlocking {
        val f = tokenFake(ok("""{"ok":true,"natija":{"sarflandi":0,"bepul_takror":true}}"""))
        val r = api(f).hujjatTokenBilan("x", "h", null) { true } as KOut.Ok
        assertTrue(r.v.bepulTakror); assertEquals(0L, r.v.sarflandi)
        assertEquals(listOf("token_sarfla_v1"), amallar(f))
        assertNull(f.calls[0].body!!["meta"]!!.jsonObject["obyekt"])
    }

    @Test fun failed_delivery_refunds_the_spent_token_with_a_new_operation_id() = runBlocking {
        val f = tokenFake(ok("""{"ok":true,"sarflandi":2}"""))
        val r = api(f).hujjatTokenBilan("x", "h", 3) { false }
        assertTrue(r is KOut.Fail && r.code == "YETKAZILMADI")
        assertEquals(listOf("token_sarfla_v1", "token_qaytar_v1"), amallar(f))
        val q = f.calls[1].body!!; val sarfOp = f.calls[0].body!!["operation_id"]!!.jsonPrimitive.content
        assertEquals(sarfOp, q["sarf_operation_id"]!!.jsonPrimitive.content); assertTrue(q["operation_id"]!!.jsonPrimitive.content != sarfOp); assertTrue(q["sabab"]!!.jsonPrimitive.content.isNotBlank())
        // an exception while delivering is a failed delivery too
        val g = tokenFake(ok("""{"ok":true,"sarflandi":2}"""))
        assertTrue(api(g).hujjatTokenBilan("x", "h", 3) { error("disk") } is KOut.Fail); assertEquals(listOf("token_sarfla_v1", "token_qaytar_v1"), amallar(g))
        // nothing was spent: nothing to refund
        val z = tokenFake(ok("""{"ok":true,"sarflandi":0,"bepul_takror":true}"""))
        api(z).hujjatTokenBilan("x", "h", 3) { false }; assertEquals(listOf("token_sarfla_v1"), amallar(z))
    }

    @Test fun not_enough_tokens_or_offline_never_delivers() = runBlocking {
        var delivered = false
        val f = tokenFake(KRes(402, Json.parseToJsonElement("""{"ok":false,"code":"TOKEN_YETMAYDI","kerak":5,"balans":1}"""), "TOKEN_YETMAYDI"))
        val r = api(f).hujjatTokenBilan("x", "h", 3) { delivered = true; true }
        assertTrue(r is KOut.Fail && aosrTokenYetmaydi(r)); assertFalse(delivered); assertEquals(listOf("token_sarfla_v1"), amallar(f))
        val off = Fake { KRes(0, null) }
        val o = api(off).hujjatTokenBilan("x", "h", 3) { delivered = true; true }
        assertEquals(KFail.OFFLINE, (o as KOut.Fail).kind); assertFalse(delivered)
    }
}
