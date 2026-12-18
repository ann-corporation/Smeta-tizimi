package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import uz.anncorp.qurai.ui.hujjat.HujjatNatija
import uz.anncorp.qurai.ui.hujjat.HujjatPlatforma
import uz.anncorp.qurai.ui.hujjat.HujjatSaqlash
import uz.anncorp.qurai.ui.hujjat.HujjatToken
import uz.anncorp.qurai.ui.hujjat.HujjatTokenHolat
import uz.anncorp.qurai.ui.hujjat.HujjatXlsx
import uz.anncorp.qurai.ui.hujjat.hujjatNarxHisob
import uz.anncorp.qurai.ui.hujjat.parseHujjatTokenHolat
import uz.anncorp.qurai.ui.kadr.KadrKpi
import uz.anncorp.qurai.ui.kadr.KadrVedomost
import uz.anncorp.qurai.ui.kadr.parseKadrKpi
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertTrue

/** Native Excel vedomost: ustunlar / formulalar / ИТОГО saytdagi `ishHaqiVedomosti` bilan bir xil, token oqimi: yechish bo'lmasa fayl YO'Q. */
class KadrVedomostTest {
    private val kpiJson = """{"ok":true,"natija":{"ok":true,"oy":"2026-11","qatorlar":[
        {"kadr_id":1,"ism":"Bobur","lavozim":"Prorab","f2_foiz":5,"norma_kun":20,"kun_ishlagan":18,"baza_summa":6000000,"baza":5400000,"kpi_f2":500.5,"bonus":100,"jarima":0,"hisoblangan":5400600.5,"ndfl":648072,"inps":0,"sof":4752528.5,"toliq":true,"ogohlantirish":["tabel_yoq","yangi_kod"]},
        {"kadr_id":2,"ism":"Anvar","norma_kun":20,"kun_ishlagan":20,"baza_summa":null,"baza":null,"kpi_f2":null,"bonus":0,"jarima":50,"hisoblangan":null,"ndfl":null,"inps":null,"sof":null,"toliq":false,"ogohlantirish":["baza_nomalum"]}],
        "saqlangan":[{"kadr_id":1,"holat":"tasdiqlangan"}]}}"""

    private fun kpi(): KadrKpi = parseKadrKpi(Json.parseToJsonElement(kpiJson).jsonObject)!!

    private val varaq get() = KadrVedomost.tavsif(kpi(), "ООО Тест", null)["varaqlar"]!!.jsonArray[0].jsonObject

    @Test fun columns_equal_the_sites_vedomost() {
        val u = varaq["ustunlar"]!!.jsonArray.map { Triple(it.jsonObject["sarlavha"]!!.jsonPrimitive.content, it.jsonObject["kenglik"]!!.jsonPrimitive.doubleOrNull, it.jsonObject["tur"]!!.jsonPrimitive.content) }
        assertEquals(
            listOf(
                Triple("№", 5.0, "tartib"), Triple("Ф.И.О.", 30.0, "matn"), Triple("Должность", 18.0, "matn"), Triple("Норма, дн.", 9.0, "tartib"), Triple("Отработано, дн.", 11.0, "tartib"),
                Triple("Оклад / ставка", 15.0, "pul"), Triple("По дням", 15.0, "pul"), Triple("КПИ (Ф-2)", 15.0, "pul"), Triple("Премии", 14.0, "pul"), Triple("Штрафы", 14.0, "pul"),
                Triple("Начислено", 16.0, "pul"), Triple("НДФЛ", 14.0, "pul"), Triple("ИНПС", 13.0, "pul"), Triple("К выплате", 16.0, "pul"), Triple("Примечание", 38.0, "matn"),
            ), u,
        )
        assertEquals("Ведомость", varaq["nom"]!!.jsonPrimitive.content)
        assertEquals("ВЕДОМОСТЬ НАЧИСЛЕНИЯ ЗАРАБОТНОЙ ПЛАТЫ (ЧЕРНОВИК)", varaq["sarlavha"]!!.jsonPrimitive.content)   // 1 of 2 confirmed -> draft
        assertEquals(false, varaq["kattaHarf"]!!.jsonPrimitive.content.toBoolean())
        assertEquals("ВЕДОМОСТЬ_ЗП_2026-11_ЧЕРНОВИК.xlsx", KadrVedomost.faylNomi("2026-11", false))
        assertEquals("ВЕДОМОСТЬ_ЗП_2026-11.xlsx", KadrVedomost.faylNomi("2026-11", true))
    }

    @Test fun rows_carry_server_numbers_formulas_only_when_all_parts_known() {
        val a = varaq["amallar"]!!.jsonArray.map { it.jsonObject }
        assertEquals(3, a.size)                             // 2 employees + ИТОГО
        val r1 = a[0]["q"]!!.jsonArray
        assertEquals(15, r1.size)
        assertEquals("6000000.0", r1[5].jsonPrimitive.content.let { it.toDouble().toString() })   // Оклад / ставка = baza_summa
        assertEquals(5400000.0, r1[6].jsonPrimitive.doubleOrNull)                                 // По дням = baza
        assertEquals("{c6}{r}+{c7}{r}+{c8}{r}-{c9}{r}", r1[10].jsonObject["f"]!!.jsonPrimitive.content)
        assertEquals(5400600.5, r1[10].jsonObject["v"]!!.jsonPrimitive.doubleOrNull)
        assertEquals("{c10}{r}-{c11}{r}-{c12}{r}", r1[13].jsonObject["f"]!!.jsonPrimitive.content)
        assertEquals("нет табеля; yangi_kod", r1[14].jsonPrimitive.content)                       // unknown code shows itself
        assertEquals("Prorab", r1[2].jsonPrimitive.content)
        val r2 = a[1]["q"]!!.jsonArray
        assertEquals("", r2[2].jsonPrimitive.content)                                             // no lavozim
        assertTrue(r2[5] is JsonNull && r2[6] is JsonNull && r2[10] is JsonNull && r2[13] is JsonNull)   // unknown stays empty, never 0
        assertEquals("не задан оклад/ставка", r2[14].jsonPrimitive.content)
    }

    @Test fun total_row_is_the_sum_of_server_values_with_unknown_note() {
        val j = varaq["amallar"]!!.jsonArray.last().jsonObject
        assertEquals("jami", j["tur"]!!.jsonPrimitive.content)
        val q = j["q"]!!.jsonArray
        assertEquals("ИТОГО", q[1].jsonPrimitive.content)
        assertEquals(5400000.0, q[6].jsonObject["v"]!!.jsonPrimitive.doubleOrNull)
        assertEquals(6, q[6].jsonObject["jamiSum"]!!.jsonPrimitive.content.toInt())
        assertEquals(5400600.5, q[10].jsonObject["v"]!!.jsonPrimitive.doubleOrNull)
        assertEquals(4752528.5, q[13].jsonObject["v"]!!.jsonPrimitive.doubleOrNull)
        assertEquals("Неизвестно (не вошло в итог): 1", q[14].jsonPrimitive.content)
        assertTrue(q[3] is JsonNull && q[5] is JsonNull)
    }

    @Test fun no_rows_means_no_total_row() {
        val k = KadrKpi("2026-11", emptyList(), emptyList())
        val a = KadrVedomost.tavsif(k, "X", null)["varaqlar"]!!.jsonArray[0].jsonObject["amallar"]!!.jsonArray
        assertEquals(0, a.size)
    }

    @Test fun all_confirmed_drops_the_draft_mark_and_dizayn_uslub_is_passed() {
        val ok = kpi().let { KadrKpi(it.oy, it.qatorlar.take(1), it.saqlangan) }
        assertTrue(KadrVedomost.tasdiqlangan(ok))
        val d = Json.parseToJsonElement("""{"_uslub":{"preset":"minimal"},"x":1}""").jsonObject
        val t = KadrVedomost.tavsif(ok, "X", d)
        assertEquals("ВЕДОМОСТЬ НАЧИСЛЕНИЯ ЗАРАБОТНОЙ ПЛАТЫ", t["varaqlar"]!!.jsonArray[0].jsonObject["sarlavha"]!!.jsonPrimitive.content)
        assertEquals("minimal", t["dizayn"]!!.jsonObject["preset"]!!.jsonPrimitive.content)
    }

    // ------------------------------------------------------------------ token flow

    private class Tr(val charge: KRes, val holat: KRes? = null, val refund: KRes = KRes(200, JsonObject(mapOf("ok" to JsonPrimitive(true))))) : KTransport {
        val calls = mutableListOf<Pair<String, JsonObject?>>()
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes {
            calls.add(path to body)
            return when (body?.get("amal")?.jsonPrimitive?.content ?: body?.get("soro")?.jsonPrimitive?.content) {
                "token_holat_v1" -> holat ?: KRes(0, null)
                "token_sarfla_v1" -> charge
                "token_qaytar_v1" -> refund
                else -> KRes(200, JsonObject(mapOf("ok" to JsonPrimitive(true))))
            }
        }
        fun amallar() = calls.mapNotNull { it.second?.get("amal")?.jsonPrimitive?.content }
    }

    private class Pl(val saqlash: HujjatSaqlash = HujjatSaqlash.Saqlandi) : HujjatPlatforma {
        var saqlandi = 0
        override suspend fun xlsxYasa(tavsif: JsonObject) = HujjatXlsx(byteArrayOf(1, 2, 3), 5, "abc123")
        override suspend fun saqla(faylNomi: String, bytes: ByteArray): HujjatSaqlash { saqlandi++; return saqlash }
    }

    private fun res(s: String, status: Int = 200) = KRes(status, Json.parseToJsonElement(s))
    private val okCharge = res("""{"ok":true,"sarflandi":3,"balans":47,"hisob":{"yakuniy_som":30000},"qqs_foiz":12}""")

    private fun tayyor(tr: Tr, pl: Pl) = runBlocking { HujjatToken(tr, 9) { "op" }.tayyorla(pl, JsonObject(emptyMap()), "ISH_HAQI_VEDOMOST", "sabab", "f.xlsx") }

    @Test fun charge_body_matches_the_sites_tokenSarfla_meta() = runBlocking {
        val tr = Tr(okCharge); val pl = Pl()
        val tok = HujjatToken(tr, 9) { "op-1" }
        val r = tok.bajar(tayyor(tr, pl)) { pl.saqla("f.xlsx", it.bytes) }
        assertIs<HujjatNatija.Berildi>(r)
        val b = tr.calls.first { it.second?.get("amal")?.jsonPrimitive?.content == "token_sarfla_v1" }
        assertEquals("/api/sb-yoz", b.first)
        val o = b.second!!
        assertEquals("hujjat", o["tur_amal"]!!.jsonPrimitive.content); assertEquals(5, o["birlik_soni"]!!.jsonPrimitive.content.toInt()); assertEquals("op-1", o["operation_id"]!!.jsonPrimitive.content)
        val m = o["meta"]!!.jsonObject
        assertEquals("ISH_HAQI_VEDOMOST", m["hujjat"]!!.jsonPrimitive.content); assertEquals("formula", m["sanoq"]!!.jsonPrimitive.content); assertEquals("abc123", m["xesh"]!!.jsonPrimitive.content)
        assertEquals(5, m["yacheyka"]!!.jsonPrimitive.content.toInt())
        assertEquals(3L, (r as HujjatNatija.Berildi).sarflandi)
        assertEquals(33600.0, r.jamiSom)                                                          // 30000 + QQS 12%
        assertEquals(listOf("token_sarfla_v1", "token_yakunla_v1"), tr.amallar())
        assertEquals(1, pl.saqlandi)
    }

    @Test fun failed_charge_gives_no_file() = runBlocking {
        for (c in listOf(
            res("""{"ok":false,"code":"TOKEN_YETMAYDI","kerak":8,"balans":2}""", 402), KRes(0, null), KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"STEP_UP_KERAK"}"""), "STEP_UP_KERAK"),
            res("""{"ok":true,"code":"X_XATO"}"""),
        )) {
            val tr = Tr(c); val pl = Pl()
            val r = HujjatToken(tr, 9) { "op" }.bajar(tayyor(tr, pl)) { pl.saqla("f.xlsx", it.bytes) }
            assertIs<HujjatNatija.Xato>(r)
            assertEquals(0, pl.saqlandi)                                                          // NO file
            assertFalse(tr.amallar().contains("token_qaytar_v1")); assertFalse(tr.amallar().contains("token_yakunla_v1"))
        }
        val y = Tr(res("""{"ok":false,"code":"TOKEN_YETMAYDI","kerak":8,"balans":2}""", 402))
        val x = HujjatToken(y, 9) { "op" }.bajar(tayyor(y, Pl())) { error("must not run") } as HujjatNatija.Xato
        assertEquals(8.0, x.kerak); assertEquals(2.0, x.balans)
        assertEquals(KFail.OFFLINE, (HujjatToken(Tr(KRes(0, null)), 9) { "op" }.bajar(tayyor(Tr(KRes(0, null)), Pl())) { error("no") } as HujjatNatija.Xato).fail)
        assertEquals(KFail.STEP_UP, (HujjatToken(Tr(KRes(403, Json.parseToJsonElement("""{"ok":false,"code":"STEP_UP_KERAK"}"""), "STEP_UP_KERAK")), 9) { "op" }.bajar(tayyor(Tr(okCharge), Pl())) { error("no") } as HujjatNatija.Xato).fail)
    }

    @Test fun cancelled_or_failed_save_refunds_the_charge() = runBlocking {
        val tr = Tr(okCharge); val pl = Pl(HujjatSaqlash.Bekor)
        val r = HujjatToken(tr, 9) { "op" }.bajar(tayyor(tr, pl)) { pl.saqla("f.xlsx", it.bytes) }
        assertEquals(HujjatNatija.Bekor(true), r)
        assertEquals(listOf("token_sarfla_v1", "token_qaytar_v1"), tr.amallar())
        val q = tr.calls.last().second!!
        assertEquals("op", q["sarf_operation_id"]!!.jsonPrimitive.content)

        val tr2 = Tr(okCharge, refund = res("""{"ok":false}""", 500)); val pl2 = Pl(HujjatSaqlash.Xato("disk to‘la"))
        val r2 = HujjatToken(tr2, 9) { "op" }.bajar(tayyor(tr2, pl2)) { pl2.saqla("f.xlsx", it.bytes) } as HujjatNatija.Xato
        assertTrue(r2.yechilgan); assertFalse(r2.qaytarildi)
        assertEquals(3, tr2.amallar().count { it == "token_qaytar_v1" })                          // 3 tries like the site
    }

    @Test fun free_redownload_is_not_charged_and_not_refunded() = runBlocking {
        val tr = Tr(res("""{"ok":true,"sarflandi":0,"bepul_takror":true,"balans":50}""")); val pl = Pl(HujjatSaqlash.Bekor)
        val r = HujjatToken(tr, 9) { "op" }.bajar(tayyor(tr, pl)) { pl.saqla("f.xlsx", it.bytes) }
        assertEquals(HujjatNatija.Bekor(true), r)
        assertEquals(listOf("token_sarfla_v1"), tr.amallar())
    }

    @Test fun price_preview_uses_the_sites_formula() {
        val h = parseHujjatTokenHolat(Json.parseToJsonElement("""{"ok":true,"natija":{"balans":10,"narxlar":[{"amal":"hujjat","tur":"yacheyka","birlik":10,"asos_som":1000,"birlik_som":500,"min_som":0,"max_som":null,"foyda_foiz":null,"faol":true}],"sozlama":{"token_som":1000,"foyda_foiz":50}}}""").jsonObject)!!
        // 25 cells -> ceil(25/10)=3 -> 1000+1500=2500 -> +50% = 3750 -> ceil(3.75)=4 tokens
        val n = hujjatNarxHisob(h, 25)!!
        assertEquals(3750.0, n.som); assertEquals(4L, n.token)
        assertEquals(10.0, h.balans)
        assertEquals(null, hujjatNarxHisob(HujjatTokenHolat(1.0, null, 1000.0, 0.0), 5))
    }

    @Test fun tayyorla_keeps_going_when_balance_cannot_be_read() {
        val t = tayyor(Tr(okCharge), Pl())
        assertEquals(null, t.narx); assertEquals(null, t.balans); assertEquals("f.xlsx", t.faylNomi)
    }

    @Suppress("unused") private val unused: JsonArray = JsonArray(emptyList())
}
