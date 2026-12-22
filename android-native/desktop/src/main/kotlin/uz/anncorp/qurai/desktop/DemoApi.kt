package uz.anncorp.qurai.desktop

import uz.anncorp.smeta.core.fakt.PodvalTexts
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi

/**
 * "Demo" mode of the Windows app (like the Android debug demo): canned server answers for the main screens, NO network and NO real data.
 * The fixtures are the same files as the Android demo (`resources/demo`). Entering the demo never touches the saved real session.
 */
class DesktopDemoApi(private val json: Json) : BffApi {
    private fun asset(name: String): String =
        (DesktopDemoApi::class.java.getResourceAsStream("/demo/$name.json") ?: error("demo fixture $name")).bufferedReader().use { it.readText() }
    private fun ok(text: String) = ApiResult(200, json.parseToJsonElement(text))
    private fun denied() = ApiResult(403, buildJsonObject { put("ok", false); put("code", "PERMISSION_DENIED") }, "PERMISSION_DENIED")

    override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult = ok("""{"ok":true}""")
    override suspend fun diskUpload(body: okhttp3.RequestBody): ApiResult = ok("""{"ok":true,"fayl_id":99}""")

    /** /api/f2-buyruq in the demo: the draft sheet, a preview built from the edit request (old -> new), and the confirmation. Nothing is stored. */
    private fun demoF2(o: JsonObject?): ApiResult {
        fun s(k: String) = (o?.get(k) as? JsonPrimitive)?.content
        if (s("amal") == "tasdiq") return ok("""{"ok":true,"holat":"yozildi"}""")
        if (s("nom") == "f2") return ok(asset("f2draft"))
        val args = o?.get("args") as? JsonObject
        val rows = (json.parseToJsonElement(asset("f2draft")).jsonObject["qatorlar"] as kotlinx.serialization.json.JsonArray).map { it.jsonObject }
        fun txt(r: JsonObject, k: String) = (r[k] as JsonPrimitive).content
        fun row(qid: Long) = rows.first { txt(it, "qator_id").toLong() == qid }
        val edits = (args?.get("ozgartir") as? kotlinx.serialization.json.JsonArray).orEmpty().map { it.jsonObject }.joinToString(",") { e ->
            val r = row(txt(e, "qator_id").toLong())
            val ch = listOf("hajm", "narx").filter { e[it] != null }.joinToString(",") { f -> """{"maydon":"$f","oldin":${txt(r, f)},"keyin":${txt(e, f)}}""" }
            """{"qator_id":${txt(r, "qator_id")},"kod":"${txt(r, "kod")}","nom":"${txt(r, "nom")}","birlik":"${txt(r, "birlik")}","ozgarish":[$ch]}"""
        }
        val removed = (args?.get("olib_tashla") as? kotlinx.serialization.json.JsonArray).orEmpty().joinToString(",") { q ->
            val r = row((q as JsonPrimitive).content.toLong()); """{"qator_id":${txt(r, "qator_id")},"kod":"${txt(r, "kod")}","nom":"${txt(r, "nom")}","ozgarish":[],"olib_tashlandi":true}"""
        }
        val all = listOf(edits, removed).filter { it.isNotEmpty() }.joinToString(",")
        return ok("""{"ok":true,"holat":"tasdiq_kerak","token":"demo-f2-token","tavsif":"Demo: F-2 qoralama tahriri","ogohlantirish":["Demo rejimi: hech narsa saqlanmaydi"],"preview":{"qatorlar":[$all],"jami":{"oldin":{"qqs_bilan":415520000,"ustamali":371000000,"ustamasiz":330000000},"keyin":{"qqs_bilan":401200000,"ustamali":358200000,"ustamasiz":318400000},"farq":{"qqs_bilan":-14320000,"ustamali":-12800000,"ustamasiz":-11600000}},"natijalar":[{"rpc":"t2_f2_qoralama_yangila_v1","ok":true}]}}""")
    }
    /** Server act sum package (synthetic): acts 499/500 have none (unknown, shown as a dash), the rest carry the three separate figures. */
    private fun demoActSumma(aktId: Long?): ApiResult = when (aktId) {
        503L -> ok("""{"ok":true,"natija":{"ok":true,"akt_id":503,"paket":{"qqs_bilan":197712000,"ustamali":176528571,"ustamasiz":140700000,"narxsiz_soni":2}}}""")
        502L -> ok("""{"ok":true,"natija":{"ok":true,"akt_id":502,"paket":{"qqs_bilan":96300000,"ustamali":85982143,"ustamasiz":68500000,"narxsiz_soni":0}}}""")
        501L -> ok("""{"ok":true,"natija":{"ok":true,"akt_id":501,"paket":{"qqs_bilan":554954000,"ustamali":495494643,"ustamasiz":394800000,"narxsiz_soni":0}}}""")
        else -> ok("""{"ok":true,"natija":{"ok":false,"code":"NO_PRICED_ROWS"}}""")
    }

    override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
        val session = json.parseToJsonElement(asset("session")).jsonObject
        return when {
            path.startsWith("/api/sessiya") -> ApiResult(200, session["sessiya"])
            path.startsWith("/api/ish-joyi") -> ok(session["ish_joyi"].toString())
            path.startsWith("/api/profil") -> ok("""{"ok":true,"profil":{"ism":"Demo foydalanuvchi","telefon":"+998 90 000 00 00","email":"demo@example.test"}}""")
            path.startsWith("/api/obyekt-paket") -> ok(asset("paket"))
            path.startsWith("/api/obyekt-tugun-summa") -> ok(asset("tugun"))   // F-2 daraxt: server node sums (synthetic)
            path.startsWith("/api/foto-dalil") -> ok(asset("foto"))
            path.startsWith("/api/sb-yoz") && ((body as? JsonObject)?.get("amal") as? JsonPrimitive)?.content == "obyekt_yarat" -> ok("""{"ok":true,"obyekt_id":901}""")
            path.startsWith("/api/sb-yoz") -> ok(asset("fakt_ok"))
            // Object page «Bitimlar» tab (synthetic deal, no real party).
            path.startsWith("/api/bitim") && path.contains("obyekt_id=") -> ok("""{"ok":true,"bitimlar":[{"id":71,"turi":"pudrat","nom":"Demo pudrat bitimi","mening_rolim":"pudratchi","holat":"faol","qarshi_tomon":"Demo buyurtmachi","obyektlar":[]}]}""")
            path.startsWith("/api/agent-ish") && (((body as? JsonObject)?.get("savol") as? JsonPrimitive)?.content.orEmpty().lowercase().let { it.contains("hajmini") || it.contains("kirim qil") }) ->
                ok("""{"ok":true,"provider":"demo","javob":"**Yozishdan oldin ko\u2018rib chiqing** (hali saqlanmagan)\n\n- Demo qator: hajm 10 \u2192 2","f2_preview":{"ok":true,"holat":"tasdiq_kerak","token":"demo-preview-token"}}""")
            path.startsWith("/api/f2-buyruq") -> demoF2(body as? JsonObject)
            path.startsWith("/api/hujjat-royxat") -> ok(asset("hujjatlar"))
            path.startsWith("/api/tekshiruv") -> if (method == "POST") ok("""{"ok":true,"qaror":"qabul"}""") else ok(asset("f2taklif"))
            path.startsWith("/api/hujjat-nazorat") && method == "GET" && path.contains("amal=nakopitelniy") -> ok(asset("nakop_qator"))
            path.startsWith("/api/hujjat-yarat") -> ok(asset("gen_list"))
            path.startsWith("/api/ombor-ovoz") -> ok("""{"ok":true,"text":"817 F-2 da 1074871 hajmini 2 qil","draft_only":true}""")
            (path.startsWith("/api/agent-ish") || path.startsWith("/api/ai-savol")) -> ok("""{"ok":true,"agent":"Jarvis","javob":"**Demo rejimi.** Bugun 3 ta ish bor:\n\n- 2 ta fakt kiritish\n- 1 ta tasdiqlash\n\nBirinchi navbatda **tasdiqlashni** ko'rib chiqing.","provider":"demo"}""")
            path.startsWith("/api/ombor-buyruq") -> when (((body as? JsonObject)?.get("amal") as? JsonPrimitive)?.content) {
                "hisobot" -> ok(asset("ombor_hisobot")); "qoldiq" -> ok(asset("ombor_qoldiq_sana")); else -> ok("""{"ok":true,"holat":"javob","matn":"Demo rejimi: buyruq yuborilmaydi","nomzodlar":[]}""")
            }
            // «Hujjatlar paketi» (synthetic rows; the demo never builds a file: «yig» is refused as on a server without the engine).
            path.startsWith("/api/hujjat-maydoni") && path.contains("amal=paket_royxat") -> ok("""{"ok":true,"jami":3,"offset":0,"barcha_kalitlar":["f2:501","f2:502","m29:31"],"nomzodlar":[{"kalit":"f2:501","tur":"f2","sarlavha":"F-2 №1","holat":"tasdiqlangan","obyekt_nom":"Demo obyekt","oy":"2026-10","obyekt_id":101,"akt_id":501,"fayl_id":11,"versiya":2},{"kalit":"f2:502","tur":"f2","sarlavha":"F-2 №2","holat":"qoralama","obyekt_nom":"Demo obyekt","oy":"2026-11","obyekt_id":101,"akt_id":502},{"kalit":"m29:31","tur":"m29","sarlavha":"M-29","holat":"tasdiqlangan","obyekt_nom":"Demo obyekt","oy":"2026-11","obyekt_id":101}],"variantlar":{"shartnomalar":[],"obyektlar":[{"id":101,"nom":"Demo obyekt"}]}}""")
            path.startsWith("/api/hujjat-paket") && ((body as? JsonObject)?.get("amal") as? JsonPrimitive)?.content == "baho" -> ok("""{"ok":true,"tanlangan":2,"tolanadigan":1,"bepul":1,"token":null}""")
            path.startsWith("/api/hujjat-paket") -> ApiResult(503, null, "DEMO")
            path.startsWith("/api/hujjat-maydoni") && method == "POST" -> ok("""{"ok":true}""")
            path.startsWith("/api/hujjat-maydoni") -> when {
                path.contains("amal=ulashilgan") -> ok("""{"ok":true,"royxat":[{"turi":"fayl","id":31,"nom":"Shartnoma ilovasi.pdf","mime":"application/pdf","bergan":"Demo hamkor","daraja":"korish","tugaydi":null}]}""")
                path.contains("savat=1") -> ok("""{"ok":true,"daraja":4,"shaxsiy":true,"yol":[],"papkalar":[],"fayllar":[{"id":21,"nom":"Eski reja.xlsx","mime":"application/vnd.ms-excel","bayt":48210,"versiya":2,"yangilandi":"2026-11-10T09:00:00+00:00","savatda":"2026-11-12T09:00:00+00:00","izohlar":0}]}""")
                path.contains("kompaniya_id") -> ok("""{"ok":true,"daraja":3,"shaxsiy":false,"kompaniya_id":1,"yol":[],"papkalar":[{"id":2,"nom":"Shartnomalar","tizim":false},{"id":3,"nom":"Tizim hujjatlari","tizim":true}],"fayllar":[{"id":11,"nom":"Obyekt qoidalari.docx","mime":"application/msword","bayt":184320,"versiya":1,"yangilandi":"2026-11-14T08:10:00+00:00","savatda":null,"izohlar":1}]}""")
                else -> ok("""{"ok":true,"daraja":4,"shaxsiy":true,"yol":[],"papkalar":[{"id":1,"nom":"Rasmlar","tizim":false}],"fayllar":[{"id":10,"nom":"Mening rejam.pdf","mime":"application/pdf","bayt":2097152,"versiya":3,"yangilandi":"2026-11-16T07:30:00+00:00","savatda":null,"izohlar":0}]}""")
            }
            path.startsWith("/api/hujjat-aylanish") && method == "GET" -> when {
                path.contains("bolim=kiruvchi") -> ok(asset("inbox")); path.contains("bolim=bildirishnomalar") -> ok(uz.anncorp.smeta.core.data.DemoNotifications.page(path)); else -> ApiResult(400, null)
            }
            path.startsWith("/api/sb") -> {
                val o = body as? JsonObject
                fun s(k: String) = (o?.get(k) as? JsonPrimitive)?.content
                val jadval = s("jadval")
                when {
                    // «Qurilish maydoni» (synthetic names and volumes).
                    s("soro") == "hr_xodimlar_v1" -> ok("""{"ok":true,"natija":{"ok":true,"xodimlar":[{"kadr_id":1,"ism":"Demo usta","obyektlar":[{"obyekt_id":101}]},{"kadr_id":2,"ism":"Demo ishchi","obyektlar":[{"obyekt_id":101}]}]}}""")
                    s("soro") == "hr_oy_v1" -> ok("""{"ok":true,"natija":{"ok":true,"tabel":[{"kadr_id":1,"kunlar":{"${java.time.LocalDate.now().dayOfMonth}":"K"}}],"tatillar":[]}}""")
                    jadval == "t2_zayavka_royxat" && s("filtr")?.contains("obyekt_id=eq.") == true -> ok("""{"ok":true,"qatorlar":[{"id":1,"item_text":"Demo sement","unit":"t","status":"ordered","required_date":"${java.time.LocalDate.now()}","remaining_qty":12}]}""")
                    jadval == "t2_aosr_reestr_v2" -> ok("""{"ok":true,"qatorlar":[{"id":10,"raqam":"1","ish_nomi":"Demo poydevor","holat":"yangi","sana":"2026-11-10"}]}""")
                    jadval == "t2_lab_protokol_reestr" -> ok("""{"ok":true,"qatorlar":[]}""")
                    jadval == "t2_aosr_coverage" -> ok("""{"ok":true,"qatorlar":[{"qator_id":1001,"kod":"E6-1","nom":"Demo beton quyish","birlik":"m3","fakt_hajm":12.5,"yashirin":true,"akt_bor":false},{"qator_id":1002,"kod":"E8-2","nom":"Demo g'isht terish","birlik":"m3","fakt_hajm":4,"yashirin":false,"akt_bor":false}]}""")
                    jadval == "t2_aosr_qator_holat" || jadval == "t2_aosr_bog" -> ok("""{"ok":true,"qatorlar":[]}""")
                    s("soro") == "naryad_ol_v1" -> ok("""{"ok":true,"natija":{"ok":true,"naryadlar":[]}}""")
                    s("soro") == "rahbar_panel_v1" -> ok(asset("panel"))
                    s("soro") == "akt_reestr_obyekt_v1" -> ok(asset("f2list"))
                    s("soro") == "akt_summa_paket_v1" -> demoActSumma((o?.get("akt_id") as? JsonPrimitive)?.content?.toLongOrNull())
                    s("soro") == "akt_reestr_kompaniya_v1" -> ok(asset("f2reestr"))
                    s("soro") == "qarz_svod_v1" -> ok(asset("qarz_svod"))
                    // Demo markup context (synthetic coefficients, no real object): the same shape as the server's obyekt_nakrutka_v1 / podval list.
                    s("soro") == "obyekt_nakrutka_v1" -> ok("""{"ok":true,"natija":{"ok":true,"koeffitsientlar":{${PodvalTexts.Koef.all.joinToString(",") { "\"$it\":" + (if (it == PodvalTexts.Koef.NDS) "12" else if (it == PodvalTexts.Koef.PROCHIE_PODRYADCHIK) "18" else if (it == PodvalTexts.Koef.TRANSPORT_MATERIAL) "5" else "1") }}}}}""")
                    s("soro") == "bajarilmadi_royxat_v1" -> ok("""{"ok":true,"natija":{"ok":true,"qatorlar":[]}}""")
                    jadval == "t2_nakrutka_podval_royxat" -> ok("""{"ok":true,"toliq":true,"qatorlar":[]}""")
                    s("soro") == "sklad_markaziy_qoldiq_v1" -> ok(asset("ombor_central"))
                    jadval == "t2_m29_hujjat" -> ok(asset("m29_docs"))
                    jadval == "t2_sklad_harakat" && s("filtr")?.contains("m29_hujjat_id=") == true -> ok(asset("m29_lines"))
                    jadval == "t2_sklad_harakat" -> ok(asset("ombor_moves"))
                    jadval == "t2_sklad_qoldiq" -> ok(asset("ombor_stock"))
                    jadval == "t2_sklad_royxat" -> ok(asset("ombor_warehouses"))
                    jadval == "t2_loyiha_royxat" -> ok(asset("ier_loyiha"))
                    jadval == "t2_shartnoma" -> ok(asset("ier_shartnoma"))
                    jadval == "t2_shartnoma_bog_kompaniya" -> ok(asset("ier_bog"))
                    jadval == "t2_obyekt_jami" -> ok(asset("objects"))
                    jadval == "t2_qator_holat" -> ok(asset("resurs_rows"))
                    // "Fakt = F2" sources (approved F2 acts / live fakt documents and their rows): demo has one approved F2 and no fakt documents.
                    jadval == "t2_akt" && s("filtr")?.contains("tur=eq.f2") == true -> ok("""{"ok":true,"qatorlar":[{"id":501}]}""")
                    jadval == "t2_akt" && s("filtr")?.contains("tur=eq.fakt") == true -> ok("""{"ok":true,"qatorlar":[]}""")
                    jadval == "t2_akt_qator" && s("filtr")?.contains("=eq.503") == true -> ok("""{"ok":true,"qatorlar":[{"id":9101,"akt_id":503,"qator_id":1002,"hajm":60.25,"narx":650000,"summa":39162500},{"id":9102,"akt_id":503,"qator_id":1003,"hajm":10.74,"narx":9800000,"summa":105252000},{"id":9103,"akt_id":503,"qator_id":1004,"hajm":410,"narx":820000,"summa":336200000},{"id":9104,"akt_id":503,"qator_id":1005,"hajm":120,"narx":null,"summa":null}]}""")
                    jadval == "t2_akt_qator" && s("filtr")?.contains("=eq.502") == true -> ok("""{"ok":true,"qatorlar":[{"id":9201,"akt_id":502,"qator_id":1007,"hajm":129.45,"narx":1450000,"summa":187702500},{"id":9202,"akt_id":502,"qator_id":1008,"hajm":-4,"narx":210000,"summa":-840000}]}""")
                    jadval == "t2_akt_qator" && s("filtr")?.contains("501") == true -> ok("""{"ok":true,"qatorlar":[{"id":9001,"akt_id":501,"qator_id":1008,"hajm":60,"narx":215000,"summa":12900000,"certified_quantity":null,"certified_unit_price":null,"certified_amount":null}]}""")
                    jadval == "t2_akt_qator" -> ok("""{"ok":true,"qatorlar":[]}""")
                    jadval == "t2_akt" -> ok(asset("akt501"))
                    else -> denied()
                }
            }
            else -> ApiResult(404, null)
        }
    }
}