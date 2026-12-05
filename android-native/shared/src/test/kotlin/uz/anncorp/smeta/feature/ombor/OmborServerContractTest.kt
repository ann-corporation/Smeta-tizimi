package uz.anncorp.smeta.feature.ombor

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.feature.common.OmborReply
import uz.anncorp.smeta.feature.common.omborEdited
import uz.anncorp.smeta.feature.common.omborText
import uz.anncorp.smeta.feature.common.parseOmborReply

/**
 * Pins the warehouse client (Android + Windows share this code) to the REAL server contract of POST /api/ombor-buyruq.
 * Server truth: frontend/functions/api/ombor-buyruq.ts (line numbers below refer to it at the time of writing), its tests
 * frontend/functions/api/ombor-buyruq.test.ts and ombor-buyruq-lugat.test.ts (fixtures copied from them, test name in each comment) and the mobile
 * BFF allow-list frontend/functions/api/mobil/bff.ts:91 (MOBIL_OMBOR_AMAL). The server is never changed from here: if it changes, these tests must fail first.
 */
class OmborServerContractTest {
    private fun j(s: String): JsonElement = Json.parseToJsonElement(s)
    private fun JsonObject.s(k: String) = this[k].str()

    /** bff.ts:91 MOBIL_OMBOR_AMAL, copied verbatim. `eksport` (binary, burns tokens) and `alias` are NOT in it: the device must never build them. */
    private val bffAllowed = setOf("kontekst", "qoldiq", "royxat", "tarix", "eslatma", "taklif", "hisobot", "vosita", "narx_qoy", "tahlil", "tasdiq", "yoz", "tuzat", "lugat_royxat", "lugat_tahrir")

    private val everyBody: List<JsonObject> = listOf(
        textCommandBody(7, 3, "sement 40 qop keldi", "uz"),
        audioCommandBody(7, 3, RecordedAudio(byteArrayOf(1, 2, 3), "audio/mp4", 900), "ru"),
        editedCommandBody(7, 3, CommandKind.RECEIVE, "Sement", "qop", 2.0, "Alfa", "", "Obyekt 1", 1120.0, "bilan"),
        confirmBody(7, 3, "T"),
        suggestBody(7, 3, "sem"), suggestBody(7, 3, "sem", issue = true),
        reportBody(7, 3, ReportPeriod.MONTH, null, null, null, null), stockOnDateBody(7, 3, "2026-10-31", null),
        lugatListBody(7, 3, LugatType.MATERIAL), lugatEditBody(7, 3, LugatAction.Delete(5)),
        askAnswerBody(7, 3, "uz", "10 m3 beton keldi", AskOption("Kirim", amal = "prixod")),
        omborText(7, 3, "x"), omborEdited(7, 3, "chiqim", "S", "m", 1.0, "", ""),
    )

    @Test fun everyAmalTheClientsBuildIsInTheBffAllowList() {
        for (b in everyBody) {
            assertTrue("amal ${b.s("amal")} is refused by the mobile BFF (bff.ts:91)", b.s("amal") in bffAllowed)
            assertEquals("kompaniya_id and sklad_id are required on every non-kontekst amal (ombor-buyruq.ts:213)", 7L, (b["kompaniya_id"] as JsonPrimitive).content.toLong())
            assertEquals(3L, (b["sklad_id"] as JsonPrimitive).content.toLong())
            assertFalse("the actor comes from the session, never from the body (ombor-buyruq.test.ts «aktor faqat sessiyadan olinadi»)", b.containsKey("actor_id") || b.containsKey("p_actor_id"))
        }
        assertEquals(setOf("tahlil", "tasdiq", "taklif", "hisobot", "qoldiq", "lugat_royxat", "lugat_tahrir"), everyBody.mapNotNull { it.s("amal") }.toSet())
    }

    // ---- tahlil (ombor-buyruq.ts:267, tahlil() 321-) ----

    @Test fun tahlilTextBodyAndRussianQuestionLanguage() {
        val t = textCommandBody(7, 3, "  50 kg mix keldi ", "uz") // ombor-buyruq.test.ts «tahlil: aniq matn LLM siz preview + token beradi» sends { amal, kompaniya_id, sklad_id, matn }
        assertEquals("50 kg mix keldi", t.s("matn")); assertEquals("uzb", t.s("til")); assertNull("no javob_til for Uzbek (default)", t["javob_til"])
        // ombor-buyruq.ts:330 `javob_til === 'ru'` is the ONLY switch that words the clarifying question in Russian; `til` is just the STT language.
        val ru = textCommandBody(7, 3, "x", "ru")
        assertEquals("rus", ru.s("til")); assertEquals("ru", ru.s("javob_til"))
        assertEquals("ru", askAnswerBody(7, 3, "ru", "x", AskOption("Kirim", amal = "prixod")).s("javob_til"))
        assertEquals("ru", audioCommandBody(7, 3, RecordedAudio(byteArrayOf(1), "audio/mp4", 900), "ru").s("javob_til"))
        assertEquals("ru", omborText(7, 3, "x", null, "ru").s("javob_til"))
    }

    @Test fun tahlilAudioIsBase64AndMimeAccepted() {
        // ombor-buyruq.ts:104-130 tanaOl: JSON `audio_b64` + `mime` (audio/(webm|ogg|mp4|mpeg|wav|x-wav|aac|flac)); ombor-buyruq.test.ts «ovoz JSON (audio_b64, Android BFF)».
        val a = audioCommandBody(7, 3, RecordedAudio(byteArrayOf(1, 2, 3), "audio/mp4", 900), "uz")
        assertEquals("AQID", a.s("audio_b64")); assertEquals("audio/mp4", a.s("mime")); assertNull(a["matn"])
    }

    @Test fun editedCardIsTheBuyruqObjectTheServerRechecks() {
        // ombor-buyruq.ts:334 `b.buyruq` -> buyruqTekshir (_shared/ombor-buyruq-yadro.ts:58): amal, nomi, miqdor, birlik, kontragent, obyekt, izoh, narx, narx_rejim.
        val b = editedCommandBody(7, 3, CommandKind.ISSUE, " Sement ", "qop", 2.5, "Brigada", "izoh", "Obyekt", 5.0, "bilan")["buyruq"] as JsonObject
        assertEquals("chiqim", b.s("amal")); assertEquals("Sement", b.s("nomi")); assertEquals("qop", b.s("birlik")); assertEquals("Brigada", b.s("kontragent"))
        assertEquals("Obyekt", b.s("obyekt")); assertEquals("izoh", b.s("izoh")); assertFalse("an issue never carries a price", b.containsKey("narx"))
        val r = editedCommandBody(7, 3, CommandKind.RECEIVE, "S", "m", 1.0, "", "", null, 1000.0, "siz")["buyruq"] as JsonObject
        assertEquals("prixod", r.s("amal")); assertEquals("siz", r.s("narx_rejim")); assertEquals(1000.0, (r["narx"] as JsonPrimitive).content.toDouble(), 0.0)
        // The Windows card must not lose the object when the user edits the quantity: the preview's `obyekt` is echoed.
        assertEquals("Obyekt 1", (omborEdited(7, 3, "chiqim", "S", "m", 1.0, "", "", "Obyekt 1")["buyruq"] as JsonObject).s("obyekt"))
        assertNull((omborEdited(7, 3, "chiqim", "S", "m", 1.0, "", "")["buyruq"] as JsonObject)["obyekt"])
    }

    @Test fun previewFixtureFromTheServerTest() {
        // ombor-buyruq.test.ts «tahlil: aniq matn LLM siz preview + token beradi» -> holat tasdiq_kerak, preview.tur/nomi/miqdor/qoldiq_hozir/qoldiq_keyin, token (ombor-buyruq.ts:512).
        val fixture = """{"ok":true,"manba":"matn","matn":"50 kg mix keldi","llm":false,"holat":"tasdiq_kerak","token":"E.T",
            "preview":{"yangi_element":false,"yangi_kontragent":false,"narx_taklif":null,"narx_sorov":true,"narx_rejim":null,"narx_rejim_sorov":false,"narx_kiritilgan":null,"narx_bilan":null,
            "tur":"prixod","nomi":"Тест миx","birligi":"кг","miqdor":50,"narx":null,"sana":"2026-12-05","kontragent":null,"obyekt_id":null,"obyekt":null,"izoh":null,"yangi_material":false,
            "qoldiq_hozir":120,"qoldiq_keyin":170,"ogohlantirish":["Narxi ma’lummi? (o‘tkazib yuborish mumkin)"]}}"""
        val p = (parseCommandReply(j(fixture)) as CommandOutcome.Preview).preview
        assertEquals(CommandKind.RECEIVE, p.kind); assertEquals("Тест миx", p.name); assertEquals("кг", p.unit); assertEquals(50.0, p.qty!!, 0.0); assertEquals("E.T", p.token)
        assertTrue(p.priceAsk); assertFalse(p.modeAsk)
        val w = parseOmborReply(ApiResult(200, j(fixture))) as OmborReply.Preview
        assertEquals("prixod", w.tur); assertEquals(120.0, w.before!!, 0.0); assertEquals(170.0, w.after!!, 0.0); assertTrue(w.priceAsk)
        // ombor-buyruq.test.ts «chiqim: qoldiq yetmasa token berilmaydi» -> holat qoldiq_yetmaydi, no token.
        assertEquals(CommandOutcome.LowStock, parseCommandReply(j("""{"ok":true,"holat":"qoldiq_yetmaydi","material":{"nomi":"Тест песок","birligi":"м3","qoldiq":5},"hozirgi_qoldiq":5,"sorlagan":9}""")))
    }

    // ---- savol: variant buttons and `tanlov` (ombor-buyruq.ts:331-339, lugat.ts lugatSavol) ----

    private val materialQuestion = """{"ok":true,"holat":"savol","kod":"material","savol":"«beton» — qaysi material?","yangi_element":false,"matn":"10 m3 beton keldi",
        "variantlar":[{"yorliq":"Beton M200 (B15) — m3, oxirgi kirim 12.11","tanlov":{"nomi":"Beton M200 (B15)","birligi":"m3","ibora":"beton"}},
        {"yorliq":"Beton M300 — m3","tanlov":{"nomi":"Beton M300","birligi":"m3","ibora":"beton"}},
        {"yorliq":"Yangi: «beton»","tanlov":{"nomi":"beton","yangi":true,"ibora":"beton"}}]}"""

    @Test fun newMaterialButtonKeepsItsYangiFlag() = runTest {
        // ombor-buyruq-lugat.test.ts «noaniq material: 3–5 variant + «Yangi» tugmasi» (last button `{nomi:'beton', yangi:true}`) and
        // ««Yangi» tugmasi: noaniq so'zga yangi element sifatida davom etadi» (the retry sends `tanlov: { nomi: 'beton', yangi: true }`).
        val q = (parseCommandReply(j(materialQuestion)) as CommandOutcome.Question).question
        assertEquals(3, q.options.size)
        val yangi = q.options.last()
        assertTrue("`Yangi` must be remembered, else the server records a synonym to a material that does not exist (ombor-buyruq.ts:424)", yangi.isNew)
        assertFalse(q.options.first().isNew)
        val body = askAnswerBody(7, 3, "uz", "10 m3 beton keldi", yangi)
        assertEquals(j("""{"nomi":"beton","yangi":true}"""), body["tanlov"])
        assertEquals(j("""{"nomi":"Beton M200 (B15)","birligi":"m3"}"""), askAnswerBody(7, 3, "uz", "10 m3 beton keldi", q.options.first())["tanlov"])
        assertEquals("10 m3 beton keldi", body.s("matn")); assertEquals("tahlil", body.s("amal"))
    }

    @Test fun newSupplierButtonAndObjectChoice() {
        // lugat.ts:195 lugatSavol('kontragent'): `{kontragent, kontragent_yangi:true}`; ombor-buyruq.ts:494 obyekt_tanlang: variants `{obyekt}`.
        val sup = """{"ok":true,"holat":"savol","kod":"kontragent","savol":"«aliga» — qaysi kontragent?","variantlar":[{"yorliq":"Ali MChJ","tanlov":{"kontragent":"Ali MChJ","ibora":"aliga"}},{"yorliq":"Yangi: «aliga»","tanlov":{"kontragent":"aliga","kontragent_yangi":true,"ibora":"aliga"}}]}"""
        val q = (parseCommandReply(j(sup)) as CommandOutcome.Question).question
        assertTrue(q.options.last().partyNew); assertFalse(q.options.first().partyNew)
        assertEquals(j("""{"kontragent":"aliga","kontragent_yangi":true}"""), askAnswerBody(7, 3, "uz", "x", q.options.last())["tanlov"])
        val obj = """{"ok":true,"holat":"obyekt_tanlang","matn":"sement 5 qop chiqdi","savol":"Qaysi obyekt?","nomzodlar_obyekt":[{"id":1,"nom":"Bog A"},{"id":2,"nom":"Bog B"}],
            "variantlar":[{"yorliq":"Bog A","tanlov":{"obyekt":"Bog A"}},{"yorliq":"Bog B","tanlov":{"obyekt":"Bog B"}}]}"""
        val o = (parseCommandReply(j(obj)) as CommandOutcome.Question).question
        assertEquals("Qaysi obyekt?", o.text); assertEquals(listOf("Bog A", "Bog B"), o.options.map { it.obyekt })
        assertEquals(j("""{"obyekt":"Bog B"}"""), askAnswerBody(7, 3, "uz", "sement 5 qop chiqdi", o.options[1])["tanlov"])
        // Windows: the same two answers are questions, not "Tushunilmadi"; the raw tanlov is sent back untouched.
        assertTrue(parseOmborReply(ApiResult(200, j(obj))) is OmborReply.Ask)
        assertEquals(2, (parseOmborReply(ApiResult(200, j(obj))) as OmborReply.Ask).variants.size)
    }

    @Test fun directionAndMissingFieldQuestions() {
        // tushun.ts savolYasa: kod 'yonalish' -> buttons `{amal:'prixod'|'chiqim'}`; ombor-buyruq.ts:487 toldirish_kerak carries savol + variantlar (material names `{nomi}`) or none (quantity).
        val dir = """{"ok":true,"holat":"savol","savol":"«beton» — kirimmi yoki chiqimmi?","variantlar":[{"yorliq":"Kirim","tanlov":{"amal":"prixod"}},{"yorliq":"Chiqim","tanlov":{"amal":"chiqim"}}]}"""
        assertEquals(listOf("prixod", "chiqim"), (parseCommandReply(j(dir)) as CommandOutcome.Question).question.options.map { it.amal })
        val miq = """{"ok":true,"holat":"toldirish_kerak","yetishmaydi":["miqdor"],"savol":"«Sement» qancha? Masalan: «10 qop».","variantlar":[]}"""
        val mq = parseCommandReply(j(miq)) as CommandOutcome.Question
        assertTrue(mq.question.options.isEmpty()); assertTrue(mq.question.text.startsWith("«Sement» qancha"))
        val nom = """{"ok":true,"holat":"toldirish_kerak","yetishmaydi":["nomi"],"savol":"Qaysi material? Nomini yozing.","variantlar":[{"yorliq":"Sement","tanlov":{"nomi":"Sement"}}]}"""
        assertEquals(listOf("Sement"), (parseCommandReply(j(nom)) as CommandOutcome.Question).question.options.map { it.nomi })
        // toldirish_kerak without any server text (birlik missing, ombor-buyruq.ts:487-ish `yetishmaydi:['birlik']`) is not invented into a question.
        assertEquals(CommandOutcome.NotUnderstood, parseCommandReply(j("""{"ok":true,"holat":"toldirish_kerak","yetishmaydi":["birlik"]}""")))
        assertEquals(CommandOutcome.NotUnderstood, parseCommandReply(j("""{"ok":true,"holat":"tushunilmadi","matn":"asdf","savol":null,"variantlar":[]}""")))
    }

    // ---- tasdiq (ombor-buyruq.ts:515-534) ----

    private fun api(status: Int, reply: String, code: String?) = object : BffApi {
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult = ApiResult(status, j(reply), code)
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult = ApiResult(404, null)
    }

    @Test fun confirmErrorCodesMapLikeTheServerSendsThem() = runTest {
        fun confirm(status: Int, body: String, code: String) = BffOmborCommandApi(api(status, body, code))
        // ombor-buyruq.test.ts «tasdiq: ...»: forged / other actor / other warehouse token -> 403 TOKEN_YAROQSIZ (ombor-buyruq.ts:519); expired -> 410 TOKEN_MUDDATI_OTGAN (:518).
        // TOKEN_YAROQSIZ shares HTTP 403 with PERMISSION_DENIED, so it must NOT show «no permission».
        assertEquals(ConfirmOutcome.TokenRejected, confirm(403, """{"ok":false,"code":"TOKEN_YAROQSIZ"}""", "TOKEN_YAROQSIZ").confirm(7, 3, "T"))
        assertEquals(ConfirmOutcome.TokenRejected, confirm(410, """{"ok":false,"code":"TOKEN_MUDDATI_OTGAN"}""", "TOKEN_MUDDATI_OTGAN").confirm(7, 3, "T"))
        assertEquals(ConfirmOutcome.Forbidden, confirm(403, """{"ok":false,"code":"PERMISSION_DENIED"}""", "PERMISSION_DENIED").confirm(7, 3, "T"))
        // rpcNatija (ombor-buyruq.ts:93): an RPC answer with ok:false is HTTP 409 with the RPC's code (supabase t2_ombor_chiqim_v1 -> QOLDIQ_YETMAYDI).
        assertEquals(ConfirmOutcome.LowStock, confirm(409, """{"ok":false,"code":"QOLDIQ_YETMAYDI"}""", "QOLDIQ_YETMAYDI").confirm(7, 3, "T"))
        assertEquals(ConfirmOutcome.Saved, confirm(200, """{"ok":true,"id":11}""", "").confirm(7, 3, "T"))
        assertTrue(isTokenRejected("TOKEN_YAROQSIZ") && isTokenRejected("TOKEN_MUDDATI_OTGAN") && !isTokenRejected("PERMISSION_DENIED"))
    }

    @Test fun tasdiqBodyIsOnlyTheToken() {
        // operation_id lives INSIDE the signed token (ombor-buyruq.ts: tokenYarat({... op ...})); re-pressing the same card re-sends the same token = same operation (test «tasdiq: ... qayta bosish»).
        val b = confirmBody(7, 3, "E.T")
        assertEquals(setOf("amal", "kompaniya_id", "sklad_id", "token"), b.keys)
    }

    // ---- taklif (ombor-buyruq.ts:584) ----

    @Test fun suggestRequestAndResponse() {
        val s = suggestBody(7, 3, " sem ")
        assertEquals("sem", s.s("q")); assertNull("default is the receipt history (tur prixod)", s["tur"])
        assertEquals("chiqim", suggestBody(7, 3, "sem", issue = true).s("tur")) // `b.tur === 'chiqim'` -> what is in stock
        // ombor-buyruq.test.ts «taklif: material + birlik + odatiy miqdor + narx (QQS siz/bilan) + eng ko'p yetkazuvchi»
        val t = parseSuggestions(j("""{"ok":true,"tur":"prixod","qqs_foiz":12,"takliflar":[{"nomi":"Sement","birligi":"kg","soni":4,"oxirgi_sana":"2026-11-02","miqdor_oxirgi":1000,"miqdor_median":1500,"narx_oxirgi":1000,"narx_ortacha":950,"narx_oxirgi_qqs":1120,"narx_ortacha_qqs":1064,"kontragent":"Alfa","kontragent_oxirgi":"Alfa","kontragentlar":["Alfa"],"ball":1}],"kontragentlar":["Alfa"]}"""))!!
        assertEquals(NameSuggestion("Sement", "kg", "Alfa", null, 1000.0, 1500.0, 1120.0), t[0])
    }

    // ---- hisobot / qoldiq(sana) / lugat ----

    @Test fun reportAndBalanceOnDate() {
        // ombor-buyruq.ts:653 hisobotJavob: filtr.davr|dan|gacha|qidir|operatsiya, limit 1..500; qoldiq `sana` (ISO, not in the future) :611.
        val r = reportBody(7, 3, ReportPeriod.LAST_MONTH, null, null, " sem ", true)
        assertEquals("hisobot", r.s("amal")); val f = r["filtr"] as JsonObject
        assertEquals("otgan_oy", f.s("davr")); assertEquals("sem", f.s("qidir")); assertEquals("chiqim", f.s("operatsiya"))
        val c = reportBody(7, 3, null, "2026-10-01", "2026-10-31", null, null)["filtr"] as JsonObject
        assertEquals("ixtiyoriy", c.s("davr")); assertEquals("2026-10-01", c.s("dan")); assertEquals("2026-10-31", c.s("gacha"))
        val lim = (reportBody(7, 3, ReportPeriod.TODAY, null, null, null, null)["limit"] as JsonPrimitive).content.toInt()
        assertTrue("PAGINATION_INVALID above 500 (ombor-buyruq.ts:220)", lim in 1..500)
        val q = stockOnDateBody(7, 3, "2026-10-31", "sem")
        assertEquals("2026-10-31", q.s("sana")); assertEquals("qoldiq", q.s("amal"))
        // ombor-buyruq.test.ts «hisobot: davr bo'yicha jadval va jami» / «qoldiq sana bilan»
        val rep = parseReport(j("""{"ok":true,"davr":{"belgi":"oy","dan":"2026-10-01","gacha":"2026-10-31"},"jami":{"kirim_soni":1,"chiqim_soni":1,"birliklar":[{"birligi":"kg","kirim":1000,"chiqim":300}],"kirim_summa":1000000,"kirim_summa_qqs":1120000,"narxsiz_soni":0},"chetlatilgan":0,"jami_qator":1,"limit":200,"offset":0,
            "qatorlar":[{"id":5,"sana":"2026-10-03","operatsiya":"prixod","nomi":"Sement","birligi":"kg","obyomi":1000,"kontragent":"Alfa","obyekt":null,"narx":1000,"summa":1000000,"summa_qqs":1120000,"izoh":null}]}"""))!!
        assertEquals(1, rep.rows.size); assertTrue(rep.rows[0].income); assertEquals(1120000.0, rep.totals.incomeSumVat!!, 0.0)
        val bal = parseStockOnDate(j("""{"ok":true,"sana":"2026-10-31","jami":1,"limit":300,"offset":0,"turlar":[],"qatorlar":[{"kalit":"sement","nomi":"Sement","birligi":"kg","kirim":1000,"chiqim":300,"qoldiq":700,"oxirgi_sana":"2026-10-30","harakatlar":2,"tur":null,"variantlar_soni":1,"ball":1}]}"""))!!
        assertEquals(700.0, bal[0].qty!!, 0.0)
    }

    @Test fun lugatRequests() {
        // ombor-buyruq.ts:235-247: lugat_royxat { tur }, lugat_tahrir { lugat_amal: qosh|nomla|birlashtir|ochir, yuk }; ombor-buyruq-lugat.test.ts «lug'at amallari».
        assertEquals("material", lugatListBody(7, 3, LugatType.MATERIAL).s("tur"))
        val add = lugatEditBody(7, 3, LugatAction.Add(LugatType.MATERIAL, "Betonchik", "Beton M200 (B15)"))
        assertEquals("qosh", add.s("lugat_amal")); assertEquals(j("""{"tur":"material","ibora":"Betonchik","kanonik":"Beton M200 (B15)"}"""), add["yuk"])
        assertEquals("nomla", lugatEditBody(7, 3, LugatAction.Rename(3, "X")).s("lugat_amal"))
        assertEquals(j("""{"ids":[1,2],"kanonik":"X"}"""), lugatEditBody(7, 3, LugatAction.Merge(listOf(1, 2), "X"))["yuk"])
        assertEquals(j("""{"id":3}"""), lugatEditBody(7, 3, LugatAction.Delete(3))["yuk"])
        assertEquals("MIGRATSIYA_YOQ", lugatError(ApiResult(501, j("""{"ok":false,"code":"MIGRATSIYA_YOQ"}"""), "MIGRATSIYA_YOQ")))
        assertEquals(true, (j("""{"ok":true}""").obj()?.get("ok") as JsonPrimitive).booleanOrNull)
    }
}
