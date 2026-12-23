package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import uz.anncorp.qurai.ui.aosr.AosrAkt
import uz.anncorp.qurai.ui.aosr.AosrApi
import uz.anncorp.qurai.ui.aosr.AosrImzo
import uz.anncorp.qurai.ui.aosr.AosrKamchilik
import uz.anncorp.qurai.ui.aosr.AosrKom
import uz.anncorp.qurai.ui.aosr.NazoratForma
import uz.anncorp.qurai.ui.aosr.aosrAvtoQoralama
import uz.anncorp.qurai.ui.aosr.aosrHayotTayyor
import uz.anncorp.qurai.ui.aosr.aosrImzoHolati
import uz.anncorp.qurai.ui.aosr.aosrKamchiliklari
import uz.anncorp.qurai.ui.aosr.aosrQoralamaSababi
import uz.anncorp.qurai.ui.aosr.aosrToliqlik
import uz.anncorp.qurai.ui.aosr.ijroHujjatlari
import uz.anncorp.qurai.ui.aosr.kochir
import uz.anncorp.qurai.ui.aosr.nazorat
import uz.anncorp.qurai.ui.aosr.nazoratFormaXato
import uz.anncorp.qurai.ui.aosr.nazoratYop
import uz.anncorp.qurai.ui.aosr.nazoratYoz
import uz.anncorp.qurai.ui.aosr.nusxa
import uz.anncorp.qurai.ui.aosr.parseAkt
import uz.anncorp.qurai.ui.aosr.ptoQarz
import uz.anncorp.qurai.ui.aosr.qarzJamla
import uz.anncorp.qurai.ui.aosr.tasdiqla
import uz.anncorp.qurai.ui.aosr.tekshirilmaganKirimlar
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Act life cycle, completeness, PTO debt and quality screens: request bodies of the site, answer reading, «ok only» is never success. Synthetic data. */
class AosrHayotTest {
    private class Fake(val answer: String) : KTransport {
        var path = ""; var method = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes {
            this.path = path; this.method = method; this.body = body
            return KRes(200, Json.parseToJsonElement(answer))
        }
    }

    private fun api(f: Fake) = AosrApi(f, 7, { "op-1" })
    private fun akt(raqam: String = "1", holat: String = "yangi", izoh: String = "", skan: Boolean? = null, sabab: String? = null, sana: String? = "2026-05-02",
                    bog: Int? = 1, kom: List<AosrKom> = listOf(AosrKom("boshqa", "Test A.")), pdf: String? = "x") =
        AosrAkt(1, 3, "aosr", raqam, sana, "Ish", "", null, null, "subpudratchisiz", "", "", "", "", "", kom, pdf, izoh, holat, 4, bog, null, emptyList(), null, null,
            qoralamaSabab = sabab, skanBor = skan)

    private fun j(s: String) = Json.parseToJsonElement(s).jsonObject
    private fun JsonObject.s(k: String) = this[k]!!.jsonPrimitive.content

    @Test fun server_reason_wins_and_old_server_keeps_the_visible_marks() {
        assertEquals("belgilangan", aosrQoralamaSababi(akt(skan = false, sabab = "belgilangan")))
        assertFalse(aosrAvtoQoralama(akt(raqam = "A-0001", izoh = "avto: x", skan = false)))   // server says it is a real act
        assertEquals("avto_raqam", aosrQoralamaSababi(akt(raqam = "OQ-0012")))
        assertFalse(aosrAvtoQoralama(akt(raqam = "OQ-0012", holat = "qogoz")))
        val p = parseAkt(j("""{"id":1,"obyekt_id":3,"holat":"qogoz","skan_bor":false,"qoralama_sabab":null}"""))!!
        assertEquals(AosrImzo.SKAN_YOQ, aosrImzoHolati(p))
        assertEquals(AosrImzo.TEKSHIRILMAGAN, aosrImzoHolati(akt(holat = "qogoz")))
        assertEquals(AosrImzo.BELGISIZ, aosrImzoHolati(akt(skan = true)))
        assertFalse(aosrHayotTayyor(listOf(akt())))
        assertTrue(aosrHayotTayyor(listOf(akt(skan = false))))
    }

    @Test fun completeness_skips_cancelled_and_drafts() {
        assertEquals(AosrKamchilik.entries.toList(), aosrKamchiliklari(akt(bog = null, sana = null, kom = emptyList(), pdf = null)))
        val s = aosrToliqlik(listOf(akt(), akt(sana = null), akt(holat = "bekor", sana = null), akt(izoh = "avto: x", sana = null)))
        assertEquals(2, s.haqiqiy); assertEquals(1, s.toliq); assertEquals(1, s.qoralama); assertEquals(1, s.soni[AosrKamchilik.SANA])
    }

    @Test fun approve_move_copy_bodies_and_answers() = runBlocking {
        val t = Fake("""{"ok":true,"natija":{"ok":true,"aosr_ids":[1,2],"otkazildi":[{"aosr_id":3,"sabab":"BEKOR"}]}}""")
        val r = api(t).tasdiqla(listOf(1, 2, 3)) as KOut.Ok
        assertEquals("/api/sb-yoz", t.path)
        assertEquals("aosr_tasdiqla_v1", t.body!!.s("amal")); assertEquals("false", t.body!!.s("qoralama")); assertEquals("op-1", t.body!!.s("operation_id"))
        assertEquals(2, r.v.soni); assertEquals(listOf("BEKOR"), r.v.otkazildi)

        val m = Fake("""{"ok":true,"aosr_id":1,"obyekt_id":9,"raqam":"5"}""")
        assertEquals("5", (api(m).kochir(akt(), 9, " sabab ", "") as KOut.Ok).v)
        assertEquals("sabab", m.body!!.s("sabab")); assertEquals("4", m.body!!.s("kutilgan_versiya")); assertFalse("yangi_raqam" in m.body!!)
        assertTrue(api(Fake("""{"ok":true,"aosr_id":1,"obyekt_id":8}""")).kochir(akt(), 9, "s", "") is KOut.Fail)

        val n = Fake("""{"ok":true,"yaratildi":[{"id":11}],"otkazildi":[]}""")
        assertEquals(1, (api(n).nusxa(1, listOf(9, 10)) as KOut.Ok).v.soni)
        assertEquals(2, n.body!!["nusxalar"]!!.jsonArray.size); assertEquals("1", n.body!!.s("manba_aosr_id"))
    }

    @Test fun bare_ok_is_never_success() = runBlocking {
        val a = api(Fake("""{"ok":true}"""))
        assertTrue(a.tasdiqla(listOf(1)) is KOut.Fail)
        assertTrue(a.kochir(akt(), 9, "s", "") is KOut.Fail)
        assertTrue(a.nusxa(1, listOf(9)) is KOut.Fail)
        assertTrue(a.nazorat(3) is KOut.Fail)
        assertTrue(a.ijroHujjatlari(3) is KOut.Fail)
        assertTrue(a.tekshirilmaganKirimlar(3, emptySet()) is KOut.Fail)
        assertTrue(a.nazoratYoz(3, 5, NazoratForma("qabul"), "op") is KOut.Fail)
        assertTrue(a.nazoratYop(5, "bekor", "sabab", "op") is KOut.Fail)
        assertTrue(a.ptoQarz(3) is KOut.Fail)
    }

    @Test fun pto_debt_is_read_with_get_and_unknown_stays_null() = runBlocking {
        val f = Fake(
            """{"ok":true,"obyektlar":[{"obyekt_id":3,"holat":"tayyor","hujjatlar":[{"tur":"aosr","kerak":4,"bor":1,"yoq":3,"sanasiz":null}]},
               {"obyekt_id":4,"holat":"hisoblanmoqda"}],"natija":null,"hisoblanmoqda_soni":1}""",
        )
        val v = (api(f).ptoQarz(3) as KOut.Ok).v
        assertEquals("GET", f.method); assertEquals("/api/hujjat-nazorat?amal=pto-qarz&kompaniya_id=7&obyekt_id=3", f.path); assertNull(f.body)
        assertEquals(4, qarzJamla(v.obyektlar, "aosr") { it.kerak }); assertNull(qarzJamla(v.obyektlar, "aosr") { it.sanasiz })
        assertNull(qarzJamla(v.obyektlar, "sinov") { it.kerak }); assertFalse(v.royxatBor)
        val all = Fake("""{"ok":true,"obyektlar":[],"fakt_akt_yoq":[{"nom":"Beton","fakt_hajm":2.5}]}""")
        assertEquals("Beton", (api(all).ptoQarz(null) as KOut.Ok).v.faktAktYoq.single().nom)
        assertEquals("/api/hujjat-nazorat?amal=pto-qarz&kompaniya_id=7", all.path)
    }

    @Test fun inspection_journal_read_write_and_form_rules() = runBlocking {
        val f = Fake(
            """{"ok":true,"natija":{"ok":true,"yozuvlar":[{"id":1,"harakat_id":5,"natija":"rad","kirim_sana":"2026-05-01","tekshiruv_sana":"2026-05-02","holat":"faol","nomi":"Sement"},
               {"id":2}],"karantin":[{"nomi":"Sement","miqdor":null}]}}""",
        )
        val v = (api(f).nazorat(3) as KOut.Ok).v
        assertEquals("sklad_kirish_nazorat_royxat_v1", f.body!!.s("soro")); assertEquals(1, v.tashlandi); assertNull(v.karantin.single().miqdor)

        val k = Fake("""{"ok":true,"qatorlar":[{"id":5,"obyomi":3,"nomi":"A"},{"id":6,"obyomi":3,"nomi":"B","holat":"faol"},{"id":7,"obyomi":-1,"nomi":"C"}]}""")
        assertEquals(listOf(6L), (api(k).tekshirilmaganKirimlar(3, setOf(5)) as KOut.Ok).v.map { it.id })

        val w = Fake("""{"ok":true,"natija":{"ok":true,"id":12}}""")
        assertEquals(12, (api(w).nazoratYoz(3, 6, NazoratForma("rad", izoh = "yorilgan", radMiqdor = "1,5", tekshiruvSana = "2026-05-02"), "op-9") as KOut.Ok).v)
        val m = w.body!!["malumot"]!!.jsonObject
        assertEquals("sklad_kirish_nazorat_yoz_v1", w.body!!.s("amal")); assertEquals("1.5", m.s("rad_miqdor")); assertEquals("op-9", w.body!!.s("operation_id"))
        assertFalse("sertifikat_raqam" in m)
        assertTrue(api(Fake("""{"ok":true,"natija":{"ok":false,"code":"NAZORAT_BOR"}}""")).nazoratYoz(3, 6, NazoratForma("qabul"), "op") is KOut.Fail)

        val ok = NazoratForma("qabul", tekshiruvSana = "2026-05-02")
        assertNull(nazoratFormaXato(ok, "2026-05-03", "2026-05-01", 3.0))
        assertTrue(nazoratFormaXato(ok.copy(amalGacha = "2026-05-01"), "2026-05-03", "2026-05-01", 3.0) != null)
        assertTrue(nazoratFormaXato(ok.copy(natija = "izohli"), "2026-05-03", "2026-05-01", 3.0) != null)
        assertTrue(nazoratFormaXato(NazoratForma("rad", "sababi", "4", tekshiruvSana = "2026-05-02"), "2026-05-03", "2026-05-01", 3.0) != null)
        assertTrue(nazoratFormaXato(ok.copy(tekshiruvSana = "2026-04-30"), "2026-05-03", "2026-05-01", 3.0) != null)
    }
}
