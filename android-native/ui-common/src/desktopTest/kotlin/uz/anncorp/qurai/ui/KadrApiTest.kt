package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import uz.anncorp.qurai.ui.kadr.KadrApi
import uz.anncorp.qurai.ui.kadr.KadrBody
import uz.anncorp.qurai.ui.kadr.KadrKun
import uz.anncorp.qurai.ui.kadr.KadrMezon
import uz.anncorp.qurai.ui.kadr.KadrTatil
import uz.anncorp.qurai.ui.kadr.ishKunlariK
import uz.anncorp.qurai.ui.kadr.kadrJamlari
import uz.anncorp.qurai.ui.kadr.kadrMatn
import uz.anncorp.qurai.ui.kadr.kadrReyting
import uz.anncorp.qurai.ui.kadr.kadrSon
import uz.anncorp.qurai.ui.kadr.kadrXatoKaliti
import uz.anncorp.qurai.ui.kadr.oyOffset
import uz.anncorp.qurai.ui.kadr.tabelJamlari
import uz.anncorp.qurai.ui.kadr.tabelKeyingi
import uz.anncorp.qurai.ui.kadr.tatildanTaklif
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Kadrlar (Tabel / KPI / Jarima va bonus / Ish haqi): same request bodies as the site, answers read as sent (null stays null), nothing computed here. */
class KadrApiTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject
    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.body = body; return answer }
    }
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))
    private fun api(f: Fake) = KadrApi(f, 7) { "op-1" }
    private val t: (String) -> String = { it }

    @Test fun read_requests_are_the_sites_soro_bodies() {
        assertEquals(obj("""{"soro":"hr_xodimlar_v1","kompaniya_id":7}"""), KadrBody.xodimlar(7))
        assertEquals(obj("""{"soro":"hr_oy_v1","kompaniya_id":7,"oy":"2026-11"}"""), KadrBody.oy(7, "2026-11"))
        assertEquals(obj("""{"soro":"hr_kpi_v1","kompaniya_id":7,"oy":"2026-11"}"""), KadrBody.kpi(7, "2026-11"))
    }

    @Test fun tabel_write_body_matches_hrTabelSaqla() {
        val b = KadrBody.tabel(7, "2026-11", listOf(Triple(5L, mapOf("1" to "K", "2" to "N"), "qoralama"), Triple(6L, emptyMap(), "tasdiqlangan")), "op")
        assertEquals(obj("""{"amal":"hr_tabel_saqla_v1","kompaniya_id":7,"oy":"2026-11","qatorlar":[{"kadr_id":5,"kunlar":{"1":"K","2":"N"},"holat":"qoralama"},{"kadr_id":6,"kunlar":{},"holat":"tasdiqlangan"}],"operation_id":"op"}"""), b)
    }

    @Test fun tuzatma_bodies_match_the_site() {
        assertEquals(
            obj("""{"amal":"hr_tuzatma_saqla_v1","kompaniya_id":7,"kutilgan_versiya":null,"tuzatma":{"kadr_id":5,"oy":"2026-11","tur":"jarima","sabab":"nuqson","izoh":"x","summa":150000.0,"foiz":null,"obyekt_id":null,"akt_id":9,"sifat_id":null,"fayl_id":null},"operation_id":"o"}"""),
            KadrBody.tuzatmaYarat(7, "2026-11", 5, "jarima", "nuqson", "x", 150000.0, null, null, 9, null, null, "o"),
        )
        assertEquals(obj("""{"amal":"hr_tuzatma_saqla_v1","kompaniya_id":7,"kutilgan_versiya":3,"tuzatma":{"id":11,"bekor":true},"operation_id":"o"}"""), KadrBody.tuzatmaBekor(7, 11, 3, "o"))
        assertEquals(obj("""{"amal":"hr_tuzatma_qaror_v1","kompaniya_id":7,"id":11,"qaror":"tasdiqlangan","izoh":null,"kutilgan_versiya":3,"operation_id":"o"}"""), KadrBody.tuzatmaQaror(7, 11, "tasdiqlangan", null, 3, "o"))
    }

    @Test fun oylik_sends_only_the_command_the_server_calculates() {
        assertEquals(obj("""{"amal":"hr_oylik_v1","kompaniya_id":7,"oy":"2026-11","oylik_amal":"tasdiqla","kadr_ids":null,"operation_id":"o"}"""), KadrBody.oylik(7, "2026-11", "tasdiqla", "o"))
    }

    @Test fun xodimlar_keep_only_hr_card_holders_for_lists() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"maosh_yopiq":true,"xodimlar":[{"kadr_id":1,"ism":"A","hr_bor":true,"grafik":6,"baza_summa":null},{"kadr_id":2,"ism":"B","hr_bor":false}],"obyektlar":[{"id":4,"nom":"O"}]}}"""))
        val x = (api(f).xodimlar() as KOut.Ok).v
        assertEquals("/api/sb", f.path)
        assertEquals(listOf(1L), x.hrXodimlar.map { it.kadrId }); assertEquals(6, x.hrXodimlar[0].grafik); assertEquals("#9", x.nom(9)); assertEquals("O", x.obyektlar[0].nom)
    }

    private val oyJson = """{"ok":true,"natija":{"ok":true,"oy":"2026-11","kun_soat":8,"kunlar":[
        {"sana":"2026-11-02","hafta":1,"tur5":"ish","tur6":"ish","nom":null},{"sana":"2026-11-07","hafta":6,"tur5":"dam","tur6":"ish","nom":null},{"sana":"2026-11-08","hafta":7,"tur5":"dam","tur6":"dam","nom":"d"}],
        "norma":{"5":{"kun":20,"soat":160},"6":{"kun":24,"soat":192}},
        "tabel":[{"kadr_id":1,"kunlar":{"2":"K"},"holat":"qoralama","versiya":2,"yopiq":true}],
        "tatillar":[{"id":3,"kadr_id":1,"tur":"otpusk","dan":"2026-11-01","gacha":"2026-11-30","holat":"tasdiqlangan","izoh":null}],
        "tuzatmalar":[{"id":8,"kadr_id":1,"tur":"jarima","sabab":"nuqson","izoh":"i","summa":null,"foiz":10,"akt_id":null,"sifat_id":null,"holat":"qoralama","versiya":1}]}}"""

    @Test fun oy_is_read_as_sent() = runBlocking {
        val f = Fake(ok(oyJson))
        val o = (api(f).oy("2026-11") as KOut.Ok).v
        assertEquals(3, o.kunlar.size); assertEquals(20, o.norma5.kun); assertEquals(192.0, o.norma6.soat)
        assertEquals(true, o.tabelOf(1)!!.yopiq); assertEquals(mapOf("2" to "K"), o.tabelOf(1)!!.kunlar); assertNull(o.tabelOf(2))
        assertNull(o.tuzatmalar[0].summa); assertEquals(10.0, o.tuzatmalar[0].foiz)
    }

    @Test fun tabel_helpers_follow_the_site() = runBlocking {
        val o = (api(Fake(ok(oyJson))).oy("2026-11") as KOut.Ok).v
        // site cycle: empty -> K -> N -> O -> B -> D -> empty
        assertEquals("K", tabelKeyingi(null)); assertEquals("N", tabelKeyingi("K")); assertEquals("D", tabelKeyingi("B")); assertNull(tabelKeyingi("D"))
        assertEquals(mapOf("K" to 2, "N" to 1, "O" to 0, "B" to 0, "D" to 0), tabelJamlari(mapOf("1" to "K", "2" to "K", "3" to "N", "4" to "?")))
        assertEquals(mapOf("2" to "K"), ishKunlariK(o.kunlar, 5)); assertEquals(mapOf("2" to "K", "7" to "K"), ishKunlariK(o.kunlar, 6))
        // confirmed leave fills only working days that have no mark yet
        val tatil = o.tatillar
        assertEquals(mapOf("2" to "O"), tatildanTaklif(tatil, 1, o.kunlar, 5, emptyMap()))
        assertEquals(emptyMap(), tatildanTaklif(tatil, 1, o.kunlar, 5, mapOf("2" to "K")))
        assertEquals(emptyMap(), tatildanTaklif(tatil, 2, o.kunlar, 5, emptyMap()))
        assertEquals(emptyMap(), tatildanTaklif(listOf(KadrTatil(1, 1, "otpusk", "2026-11-01", "2026-11-30", "reja", null)), 1, o.kunlar, 5, emptyMap()))
        assertEquals("2026-12", oyOffset("2026-11", 1)); assertEquals("2025-12", oyOffset("2026-01", -1)); assertEquals(KadrKun("2026-11-02", 1, "ish", "ish", null).kun, 2)
    }

    private val kpiJson = """{"ok":true,"natija":{"ok":true,"oy":"2026-11","qatorlar":[
        {"kadr_id":1,"ism":"Bobur","rol":"prorab","norma_kun":20,"kun_ishlagan":18,"baza":null,"naryad_summa":null,"kpi_f2":500.5,"f2_summa":10000,"f2_soni":2,"f2_nomalum_soni":1,"bonus":100,"jarima":0,"hisoblangan":null,"ndfl":null,"inps":null,"sof":null,"toliq":false,
         "ogohlantirish":["baza_nomalum"],"kpi_pulga_tasir":true,"kpi":{"korsatkichlar":[{"kod":"davomat","ogirlik":100,"qiymat":90,"maqsad":null,"ball":null,"birlik":"%"}],"ball":null,"qamrov":100},"aktlar":[{"akt_id":4,"raqam":"F-1","obyekt":"O","sana":"2026-11-03","ulush":50,"summa":null,"kpi":null}],"tuzatmalar":[]},
        {"kadr_id":2,"ism":"Anvar","rol":"usta","kpi_f2":900,"f2_summa":null,"f2_soni":0,"f2_nomalum_soni":0,"bonus":0,"jarima":50,"hisoblangan":1000.25,"ndfl":100.1,"inps":10,"sof":890.15,"toliq":true,"ogohlantirish":[]}],
        "saqlangan":[{"kadr_id":2,"holat":"tasdiqlangan"}]}}"""

    @Test fun kpi_keeps_unknown_as_null_and_never_invents_numbers() = runBlocking {
        val f = Fake(ok(kpiJson))
        val k = (api(f).kpi("2026-11") as KOut.Ok).v
        assertEquals(obj("""{"soro":"hr_kpi_v1","kompaniya_id":7,"oy":"2026-11"}"""), f.body)
        val b = k.qatorlar[0]
        assertNull(b.baza); assertNull(b.hisoblangan); assertNull(b.sof); assertEquals(false, b.toliq); assertEquals(listOf("baza_nomalum"), b.ogohlantirish)
        assertNull(b.kpi!!.ball); assertEquals(90.0, b.kpi!!.korsatkichlar[0].qiymat); assertNull(b.kpi!!.korsatkichlar[0].maqsad); assertNull(b.aktlar[0].summa)
        assertEquals(1, k.tasdiqlanganSoni); assertEquals("tasdiqlangan", k.saqlanganOf(2)!!.holat); assertNull(k.saqlanganOf(1))
    }

    @Test fun totals_sum_the_servers_numbers_and_count_unknown_apart() = runBlocking {
        val k = (api(Fake(ok(kpiJson))).kpi("2026-11") as KOut.Ok).v
        val j = kadrJamlari(k.qatorlar)
        assertEquals(1000.25, j.hisoblangan); assertEquals(1, j.nomalumHisoblangan); assertEquals(1, j.toliqEmas); assertEquals(0.0, j.baza); assertEquals(1400.5, j.kpi)
        // ranking: unknown last, ties by name; never treats unknown as 0
        assertEquals(listOf("Anvar", "Bobur"), kadrReyting(k.qatorlar, KadrMezon.HISOBLANGAN).map { it.ism })
        assertEquals(listOf("Bobur", "Anvar"), kadrReyting(k.qatorlar, KadrMezon.F2).map { it.ism })
    }

    @Test fun write_answers_map_to_the_sites_sentences_and_failure_kinds() = runBlocking {
        assertIs<KOut.Ok<Unit>>(api(Fake(ok("""{"ok":true}"""))).tabelSaqla("2026-11", emptyList()))
        // a code in an ok answer is a failure (site: `r.ok && r.code == null`)
        val c = api(Fake(ok("""{"ok":true,"code":"KUN_INVALID"}"""))).tabelSaqla("2026-11", emptyList()) as KOut.Fail
        assertEquals("Tabel kunlari noto‘g‘ri.", c.kadrMatn(t))
        assertEquals(KFail.OFFLINE, (api(Fake(KRes(0, null))).oylik("2026-11", "hisobla") as KOut.Fail).kind)
        assertTrue((api(Fake(KRes(0, null))).oylik("2026-11", "hisobla") as KOut.Fail).kadrMatn(t).contains("onlayn"))
        val su = api(Fake(KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"STEP_UP_KERAK"}"""), "STEP_UP_KERAK"))).oylik("2026-11", "tasdiqla") as KOut.Fail
        assertEquals(KFail.STEP_UP, su.kind); assertTrue(su.kadrMatn(t).contains("Amal yuborilmadi"))
        val st = api(Fake(ok("""{"ok":false,"error":"STALE_VERSION"}"""))).tuzatmaBekor(uz.anncorp.qurai.ui.kadr.KadrTuzatma(1, 1, "jarima", "x", null, null, null, null, null, "qoralama", 1)) as KOut.Fail
        assertEquals(KFail.STALE, st.kind)
        val r = api(Fake(ok("""{"ok":true,"rad_etilgan":[{"kadr_id":1,"sabab":"x"},{"kadr_id":2,"sabab":"y"}]}"""))).oylik("2026-11", "tasdiqla") as KOut.Ok
        assertEquals(2, r.v.radEtilgan)
        assertEquals("Bu oy uchun ish haqi tasdiqlangan — avval «Qaytarish» kerak.", kadrXatoKaliti("ISH_HAQI_TASDIQLANGAN"))
        assertNull(kadrXatoKaliti("WHATEVER"))
    }

    @Test fun typed_numbers_follow_the_sites_num() {
        assertEquals(1500000.0, kadrSon("1 500 000")); assertEquals(12.5, kadrSon("12,5")); assertNull(kadrSon("")); assertNull(kadrSon("abc"))
    }
}
