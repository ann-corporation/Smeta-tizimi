package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kabinet.BallNatija
import uz.anncorp.qurai.ui.kabinet.Bolinma
import uz.anncorp.qurai.ui.kabinet.DaraxtBolim
import uz.anncorp.qurai.ui.kabinet.Jadval
import uz.anncorp.qurai.ui.kabinet.KabBody
import uz.anncorp.qurai.ui.kabinet.KabinetApi
import uz.anncorp.qurai.ui.kabinet.MEZONLAR
import uz.anncorp.qurai.ui.kabinet.Mezon
import uz.anncorp.qurai.ui.kabinet.TSaqla
import uz.anncorp.qurai.ui.kabinet.TaqQator
import uz.anncorp.qurai.ui.kabinet.TaqTaklif
import uz.anncorp.qurai.ui.kabinet.TaqTaklifQator
import uz.anncorp.qurai.ui.kabinet.TahrirForma
import uz.anncorp.qurai.ui.kabinet.TahrirQator
import uz.anncorp.qurai.ui.kabinet.TQatorYozuv
import uz.anncorp.qurai.ui.kabinet.ZayavkaManba
import uz.anncorp.qurai.ui.kabinet.ballMatni
import uz.anncorp.qurai.ui.kabinet.ballSaqlashYuki
import uz.anncorp.qurai.ui.kabinet.ballashtir
import uz.anncorp.qurai.ui.kabinet.bolimMatni
import uz.anncorp.qurai.ui.kabinet.bolimlarTartibi
import uz.anncorp.qurai.ui.kabinet.engArzonBolinma
import uz.anncorp.qurai.ui.kabinet.engArzonEmas
import uz.anncorp.qurai.ui.kabinet.lotNomiBolimdan
import uz.anncorp.qurai.ui.kabinet.meyorXato
import uz.anncorp.qurai.ui.kabinet.pulJuft
import uz.anncorp.qurai.ui.kabinet.tahrirFormasi
import uz.anncorp.qurai.ui.kabinet.tahrirSaqla
import uz.anncorp.qurai.ui.kabinet.tahrirXatosi
import uz.anncorp.qurai.ui.kabinet.tartibla
import uz.anncorp.qurai.ui.kabinet.taqqoslashJadvali
import uz.anncorp.qurai.ui.kabinet.tafsilotTaqqoslashga
import uz.anncorp.qurai.ui.kabinet.tanlovGuruhi
import uz.anncorp.qurai.ui.kabinet.tolovBallari
import uz.anncorp.qurai.ui.kabinet.yaxlit2
import uz.anncorp.qurai.ui.kabinet.zayavkaQosh
import uz.anncorp.qurai.ui.kabinet.zayavkadanQatorlar
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Ball bilan baholash va taqqoslash: SAYTNING o'z kodi (frontend/src/lib/tender/taqqoslash.ts, pul.ts, zayavka.ts, hisob-yadro/yaxlit.ts) bilan bir xil natija.
 * `tender_sayt_natijalari.json` — shu saytdagi funksiyalarni (vitest) 11 stsenariyda (sayt testlaridagi misollar + kasr/yaxlitlash qiyin holatlar) ishga tushirib olingan:
 * kirish ma'lumoti ham, sayt chiqargan natija ham fayl ichida. Bu yerda Kotlin ko'chirmasi o'sha kirishdan hisoblaydi va HAR BIR son aynan teng bo'lishi shart (taxminiy emas).
 */
class TenderHisobTest {
    private val fayl: JsonObject = Json.parseToJsonElement(javaClass.getResource("/tender_sayt_natijalari.json")!!.readText()).jsonObject

    // ------------------------------------------------------------------ yassilash: JSON -> {yo'l: qiymat}; sonlar Double, massivlar uzunligi bilan
    private fun yassi(e: JsonElement?, yol: String, out: MutableMap<String, Any?>) {
        when (e) {
            null, JsonNull -> out[yol] = null
            is JsonObject -> e.forEach { (k, v) -> yassi(v, if (yol.isEmpty()) k else "$yol.$k", out) }
            is JsonArray -> { out["$yol.len"] = e.size.toDouble(); e.forEachIndexed { i, v -> yassi(v, "$yol[$i]", out) } }
            is JsonPrimitive -> out[yol] = if (e.isString) e.content else e.content.toBooleanStrictOrNull() ?: e.content.toDouble()
        }
    }
    private fun yassi(e: JsonElement): Map<String, Any?> = LinkedHashMap<String, Any?>().also { yassi(e, "", it) }

    // ------------------------------------------------------------------ Kotlin natijani sayt shaklidagi JSON'ga o'tkazish
    private fun JsonObjectBuilderPut(b: kotlinx.serialization.json.JsonObjectBuilder, k: String, v: Double?) { if (v == null) b.put(k, null as String?) else b.put(k, v) }

    private fun jadvalJson(j: Jadval): JsonElement = buildJsonObject {
        put("satrlar", buildJsonArray { j.satrlar.forEach { s -> add(buildJsonObject {
            put("qator", buildJsonObject { put("id", s.qator.id); put("qatorNo", s.qator.qatorNo); put("lotNo", s.qator.lotNo); put("nom", s.qator.nom); put("birlik", s.qator.birlik); put("miqdor", s.qator.miqdor) })
            put("kataklar", buildJsonArray { s.kataklar.forEach { k -> add(buildJsonObject {
                put("taklifId", k.taklifId); put("narx", k.narx); JsonObjectBuilderPut(this, "narxQqsBilan", k.narxQqsBilan); put("miqdor", k.miqdor)
                JsonObjectBuilderPut(this, "summaQqsBilan", k.summaQqsBilan); JsonObjectBuilderPut(this, "summaNdsSiz", k.summaNdsSiz); put("muddatKun", k.muddatKun); put("eng", k.eng); put("qisman", k.qisman)
            }) } })
            put("engTaklifIdlar", buildJsonArray { s.engTaklifIdlar.forEach { add(JsonPrimitive(it)) } })
        }) } })
        put("jami", buildJsonArray { j.jami.forEach { x -> add(buildJsonObject {
            put("taklifId", x.taklifId); put("nom", x.nom); put("yetkazuvchiId", x.yetkazuvchiId); JsonObjectBuilderPut(this, "jamiNdsSiz", x.jamiNdsSiz); JsonObjectBuilderPut(this, "jamiQqsBilan", x.jamiQqsBilan)
            JsonObjectBuilderPut(this, "qqsSumma", x.qqsSumma); JsonObjectBuilderPut(this, "yetkazishQqsBilan", x.yetkazishQqsBilan); put("yopilgan", x.yopilgan); put("jamiQator", x.jamiQator)
            put("toliq", x.toliq); put("maxMuddatKun", x.maxMuddatKun); put("qqsNomalum", x.qqsNomalum)
        }) } })
        put("engArzonToliqId", j.engArzonToliqId)
    }
    private fun ballarJson(b: List<BallNatija>): JsonElement = buildJsonArray { b.forEach { x -> add(buildJsonObject {
        put("taklifId", x.taklifId)
        put("ballar", buildJsonObject { x.ballar.forEach { (m, v) -> JsonObjectBuilderPut(this, m.kod, v) } })
        JsonObjectBuilderPut(this, "jami", x.jami)
        put("yetishmaydi", buildJsonArray { x.yetishmaydi.forEach { add(JsonPrimitive(it.kod)) } }); put("toliq", x.toliq)
    }) } }
    private fun bolinmaJson(b: List<Bolinma>): JsonElement = buildJsonArray { b.forEach { x -> add(buildJsonObject { put("taklifId", x.taklifId); put("qatorIdlar", buildJsonArray { x.qatorIdlar.forEach { add(JsonPrimitive(it)) } }) }) } }
    private fun idlar(x: List<Long>): JsonElement = buildJsonArray { x.forEach { add(JsonPrimitive(it)) } }

    // ------------------------------------------------------------------ kirish: fayl -> modellar
    private fun dbl(e: JsonElement?): Double? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content?.toDouble()
    private fun qatorlar(a: JsonArray) = a.map { it.jsonObject.let { o -> TaqQator(dbl(o["id"])!!.toLong(), dbl(o["qatorNo"])!!.toLong(), dbl(o["lotNo"])!!.toLong(), (o["nom"] as JsonPrimitive).content, (o["birlik"] as JsonPrimitive).content, dbl(o["miqdor"])!!) } }
    private fun takliflar(a: JsonArray) = a.map { it.jsonObject.let { o ->
        TaqTaklif(dbl(o["id"])!!.toLong(), dbl(o["yetkazuvchiId"])!!.toLong(), (o["nom"] as JsonPrimitive).content, dbl(o["qqsFoiz"]), dbl(o["yetkazishNarx"]), dbl(o["amalKun"])?.toInt(), dbl(o["kafolatOy"])?.toInt(), dbl(o["reyting"]),
            o["qatorlar"]!!.jsonArray.map { x -> x.jsonObject.let { q -> TaqTaklifQator(dbl(q["rfqQatorId"])!!.toLong(), dbl(q["narx"])!!, dbl(q["muddatKun"])?.toInt(), dbl(q["mavjudMiqdor"])) } })
    } }
    private fun meyor(o: JsonObject): Map<Mezon, Double> = o.mapNotNull { (k, v) -> MEZONLAR.firstOrNull { it.kod == k }?.let { m -> m to dbl(v)!! } }.toMap()
    private fun qolda(o: JsonObject): Map<Long, Map<Mezon, Double>> = o.map { (id, v) -> id.toLong() to meyor(v.jsonObject) }.toMap()

    @Test fun taqqoslash_va_ball_sayt_bilan_aynan_teng() {
        val stsenariylar = fayl["scen"]!!.jsonArray
        assertEquals(11, stsenariylar.size)
        for (s in stsenariylar) {
            val nom = (s.jsonObject["nom"] as JsonPrimitive).content
            val inp = s.jsonObject["inputs"]!!.jsonObject; val out = s.jsonObject["out"]!!.jsonObject
            val q = qatorlar(inp["qatorlar"]!!.jsonArray); val t = takliflar(inp["takliflar"]!!.jsonArray)
            val m = meyor(inp["meyor"]!!.jsonObject); val ql = qolda(inp["qolda"]!!.jsonObject)
            val j = taqqoslashJadvali(q, t)
            val usul = if (m.isNotEmpty()) "ball" else "narx"
            val b = if (m.isNotEmpty()) ballashtir(j, t, m, ql) else emptyList()
            val bol = engArzonBolinma(j)
            val tanlov = if (bol.isNotEmpty()) listOf(Bolinma(t.last().id, q.map { it.id })) else emptyList()
            val kutilgan = yassi(out["jadval"]!!); val haqiqiy = yassi(jadvalJson(j))
            assertEquals(kutilgan, haqiqiy, "$nom: jadval")
            assertEquals(yassi(out["ballar"]!!), yassi(ballarJson(b)), "$nom: ballar")
            assertEquals(yassi(out["bolinma"]!!), yassi(bolinmaJson(bol)), "$nom: bolinma")
            assertEquals(yassi(out["arzonEmas"]!!), yassi(idlar(engArzonEmas(j, tanlov))), "$nom: arzonEmas")
            assertEquals(yassi(out["tartib"]!!), yassi(idlar(tartibla(usul, j, b))), "$nom: tartib")
            assertEquals(yassi(out["tartibNarx"]!!), yassi(idlar(tartibla("narx", j, emptyList()))), "$nom: tartibNarx")
        }
    }

    @Test fun yaxlit_pul_va_meyor_sayt_bilan_teng() {
        for (e in fayl["yaxlit"]!!.jsonArray) { val o = e.jsonObject; assertEquals(dbl(o["y"]), yaxlit2(dbl(o["x"])!!), "yaxlit2(${o["x"]})") }
        for (e in fayl["pul"]!!.jsonArray) {
            val o = e.jsonObject; val r = o["r"]!!.jsonObject; val p = pulJuft(dbl(o["a"]), dbl(o["f"]))
            assertEquals(dbl(r["qqsBilan"]), p.qqsBilan, "pul $o"); assertEquals(dbl(r["qqsSiz"]), p.qqsSiz, "pul $o")
            assertEquals(dbl(r["qqs"]), p.qqs, "pul $o"); assertEquals(dbl(r["foiz"]), p.foiz, "pul $o")
        }
        for (e in fayl["meyorTek"]!!.jsonArray) {
            val o = e.jsonObject
            assertEquals((o["r"] as JsonPrimitive).takeIf { it !is JsonNull }?.content, meyorXato((o["u"] as JsonPrimitive).content, meyor(o["m"]!!.jsonObject)), "meyorXato $o")
        }
    }

    @Test fun zayavkadan_qatorlar_sayt_bilan_teng() {
        val z = fayl["zay"]!!.jsonObject
        val inp = z["inp"]!!.jsonArray.map { it.jsonObject.let { o ->
            ZayavkaManba(dbl(o["id"])!!.toLong(), (o["itemText"] as JsonPrimitive).content, dbl(o["requestedQty"])!!, (o["unit"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content,
                (o["requiredDate"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content, dbl(o["deliveredQty"]) ?: 0.0, dbl(o["remainingQty"]),
                (o["status"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content, (o["note"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content)
        } }
        val (qat, otk) = zayavkadanQatorlar(inp)
        val haqiqiy = buildJsonObject {
            put("qatorlar", buildJsonArray { qat.forEach { q -> add(buildJsonObject {
                put("nom", q.nom); put("birlik", q.birlik); put("miqdor", q.miqdor); put("lot_no", q.lotNo); put("zayavka_id", q.zayavkaId)
                q.talabSana?.let { put("talab_sana", it) }; q.izoh?.let { put("izoh", it) }
            }) } })
            put("otkazildi", buildJsonArray { otk.forEach { add(buildJsonObject { put("id", it.id); put("sabab", it.sabab) }) } })
        }
        assertEquals(yassi(z["out"]!!), yassi(haqiqiy))
        assertEquals(4, qat.size); assertEquals(4, otk.size)   // 4 qator bo'ldi; qolgani sababi bilan o'tkazib yuborildi
    }

    // ------------------------------------------------------------------ sayt testlaridagi aniq qiymatlar (taqqoslash.test.ts)
    private val sq = listOf(TaqQator(1, 1, 1, "Sement M400", "tonna", 10.0), TaqQator(2, 2, 1, "Armatura d12", "tonna", 2.0))
    private fun mk(id: Long, nom: String, qqs: Double?, kafolat: Int?, reyting: Double?, vararg q: Triple<Long, Double, Int?>) =
        TaqTaklif(id, id * 10, nom, qqs, null, 30, kafolat, reyting, q.map { TaqTaklifQator(it.first, it.second, it.third, null) })

    @Test fun sayt_testidagi_qiymatlar() {
        val a = mk(1, "A", 12.0, 12, 5.0, Triple(1, 1000000.0, 10), Triple(2, 8000000.0, 10))
        val b = mk(2, "B", 12.0, 6, 3.0, Triple(1, 950000.0, 20), Triple(2, 8500000.0, 20))
        val c = mk(3, "C", 0.0, null, null, Triple(1, 900000.0, null))
        val j = taqqoslashJadvali(sq, listOf(a, b, c))
        assertEquals(listOf(3L), j.satrlar[0].engTaklifIdlar); assertEquals(listOf(1L), j.satrlar[1].engTaklifIdlar)
        val ja = j.jami.first { it.taklifId == 1L }
        assertEquals(26000000.0, ja.jamiNdsSiz); assertEquals(29120000.0, ja.jamiQqsBilan); assertEquals(3120000.0, ja.qqsSumma)
        val jc = j.jami.first { it.taklifId == 3L }
        assertEquals(false, jc.toliq); assertEquals(1, jc.yopilgan); assertEquals(9000000.0, jc.jamiQqsBilan)
        assertEquals(1L, j.engArzonToliqId)
        assertEquals(listOf(Bolinma(1, listOf(2)), Bolinma(3, listOf(1))), engArzonBolinma(j))
        assertEquals(listOf(1L, 2L), engArzonEmas(j, listOf(Bolinma(2, listOf(1, 2)))))
        assertEquals(emptyList(), engArzonEmas(j, listOf(Bolinma(3, listOf(1)), Bolinma(1, listOf(2)))))

        val bb = ballashtir(taqqoslashJadvali(sq, listOf(a, b)), listOf(a, b), mapOf(Mezon.Narx to 50.0, Mezon.Muddat to 20.0, Mezon.Kafolat to 15.0, Mezon.Reyting to 15.0))
        val x = bb.first { it.taklifId == 1L }; val y = bb.first { it.taklifId == 2L }
        assertEquals(100.0, x.ballar[Mezon.Narx]); assertEquals(98.11, y.ballar[Mezon.Narx]); assertEquals(50.0, y.ballar[Mezon.Muddat])
        assertEquals(100.0, x.jami); assertTrue(x.toliq && y.toliq)
        // to'lov — faqat qo'lda; bo'lmasa jami null (0 emas)
        val tj = taqqoslashJadvali(sq, listOf(a, b))
        assertTrue(ballashtir(tj, listOf(a, b), mapOf(Mezon.Narx to 60.0, Mezon.Tolov to 40.0)).all { it.jami == null && !it.toliq })
        val ql = ballashtir(tj, listOf(a, b), mapOf(Mezon.Narx to 60.0, Mezon.Tolov to 40.0), mapOf(1L to mapOf(Mezon.Tolov to 80.0), 2L to mapOf(Mezon.Tolov to 100.0)))
        assertEquals(92.0, ql.first { it.taklifId == 1L }.jami); assertEquals(98.87, ql.first { it.taklifId == 2L }.jami)
        assertEquals(listOf(1L, 2L), tartibla("ball", tj, ballashtir(tj, listOf(a, b), mapOf(Mezon.Narx to 50.0, Mezon.Muddat to 20.0, Mezon.Kafolat to 15.0, Mezon.Reyting to 15.0))))
        assertEquals(null, meyorXato("narx", emptyMap())); assertEquals("MEYOR_YIGINDI", meyorXato("ball", mapOf(Mezon.Narx to 60.0, Mezon.Muddat to 30.0)))
        assertEquals("MEYOR_YIGINDI", meyorXato("ball", mapOf(Mezon.Muddat to 100.0))); assertEquals("MEYOR_NOTOGRI", meyorXato("narx", mapOf(Mezon.Narx to 101.0)))
    }

    @Test fun bolimlar_tartibi_va_matni() {
        val b = listOf(DaraxtBolim(5, null, 0, "1", "Asos", 2.0), DaraxtBolim(3, 5, 1, "1.1", "Beton", 2.0), DaraxtBolim(9, 5, 6, null, null, 1.0), DaraxtBolim(4, null, 0, "2", "Tom", null))
        assertEquals(listOf(9L, 3L, 5L, 4L), bolimlarTartibi(b).map { it.id })   // tartib o'sish, teng bo'lsa id, tartibsiz — oxirida
        assertEquals("· 1.1 Beton", bolimMatni(b[1])); assertEquals("· · · ·  ", bolimMatni(b[2]))   // daraja eng ko'pi 4 ta nuqta
        assertEquals("1.1 Beton", lotNomiBolimdan("  ", b[1])); assertEquals("Mening lotim", lotNomiBolimdan("Mening lotim", b[1])); assertEquals("", lotNomiBolimdan("", null))
    }

    // ------------------------------------------------------------------ forma mantig'i (saytdagi TenderTahrir.saqla)
    private fun forma() = TahrirForma(sarlavha = "Sement va armatura", doira = "ochiq", muddat = "2026-12-30", qatorlar = listOf(TahrirQator("Sement", "t", "10", "1")))

    @Test fun tahrir_tekshiruvi_sayt_xabarlari_bilan() {
        assertNull(tahrirXatosi(forma()))
        assertEquals("Tender nomini yozing.", tahrirXatosi(forma().copy(sarlavha = "ab")))
        assertEquals("Kamida bitta pozitsiya kiriting.", tahrirXatosi(forma().copy(qatorlar = listOf(TahrirQator()))))
        assertEquals("Har pozitsiyada nom, birlik va miqdor (0 dan katta) bo‘lishi kerak.", tahrirXatosi(forma().copy(qatorlar = listOf(TahrirQator("Sement", "t", "0")))))
        assertEquals("Har pozitsiyada nom, birlik va miqdor (0 dan katta) bo‘lishi kerak.", tahrirXatosi(forma().copy(qatorlar = listOf(TahrirQator("Sement", "", "5")))))
        assertEquals("Ball usulida mezon vaznlari yig‘indisi 100 bo‘lishi va narx mezoni bo‘lishi kerak.", tahrirXatosi(forma().copy(usuli = "ball", meyor = mapOf(Mezon.Narx to "60", Mezon.Muddat to "30"))))
        assertEquals("Taklif qilinadigan yetkazuvchilarni tanlang yoki «Ochiq» ni belgilang.", tahrirXatosi(forma().copy(doira = "taklif")))
        assertNull(tahrirXatosi(forma().copy(doira = "taklif", qabul = setOf(31L))))
        assertEquals("QQS stavkasi 0–100 bo‘lsin.", tahrirXatosi(forma().copy(qqs = "101")))
        assertEquals("QQS stavkasi 0–100 bo‘lsin.", tahrirXatosi(forma().copy(qqs = "")))
    }

    @Test fun tahrir_saqlash_tanasi_sayt_shaklida() {
        val f = forma().copy(
            tur = "subpudrat", doira = "taklif", qabul = setOf(31L, 32L), muddat = "2026-12-30", savolMuddat = "2026-12-20", byudjet = "1250000,5", byudjetKorsat = true, tolovSharti = " 30% oldindan ",
            usuli = "ball", meyor = mapOf(Mezon.Narx to "60", Mezon.Muddat to "20", Mezon.Reyting to "20", Mezon.Kafolat to "0"), izoh = "  ", obyektId = 9,
            qatorlar = listOf(TahrirQator(" Sement ", "t", "10,5", "2", "2027-01-15", "Ombor", " M400 ", 77L, "R-1"), TahrirQator(), TahrirQator("Armatura", "t", "2", "")),
        )
        val s = tahrirSaqla(f, 5, 3)
        assertEquals(listOf(31L, 32L), s.qabul); assertEquals("2026-12-30T23:59:00+05:00", s.muddat); assertEquals("2026-12-20T23:59:00+05:00", s.savolMuddat)
        assertEquals(1250000.5, s.byudjet); assertEquals("30% oldindan", s.tolovSharti); assertNull(s.izoh)
        assertEquals(mapOf(Mezon.Narx to 60.0, Mezon.Muddat to 20.0, Mezon.Reyting to 20.0), s.meyor)     // 0 vazn tashlanadi
        assertEquals(listOf(TQatorYozuv("Sement", "t", 10.5, 2, "2027-01-15", "Ombor", "M400", 77L, "R-1"), TQatorYozuv("Armatura", "t", 2.0, 1)), s.qatorlar)   // bo'sh qator tashlanadi, lot 1 dan kam bo'lmaydi
        val body = KabBody.tenderSaqla(7, s, "o")
        assertEquals(
            Json.parseToJsonElement("""{"amal":"tender_saqla_v1","kompaniya_id":7,"operation_id":"o","rfq_id":5,"kutilgan_versiya":3,"tur":"subpudrat","doira":"taklif","qabul_kompaniya_idlar":[31,32],"obyekt_id":9,"muddat":"2026-12-30T23:59:00+05:00",
                "maydonlar":{"sarlavha":"Sement va armatura","byudjet_qqs_bilan":1250000.5,"byudjet_korsatish":true,"qqs_foiz":12.0,"valyuta":"UZS","baholash_usuli":"ball","meyor":{"narx":60.0,"muddat":20.0,"reyting":20.0},"savol_muddat":"2026-12-20T23:59:00+05:00","tolov_sharti":"30% oldindan"},
                "qatorlar":[{"nom":"Sement","birlik":"t","miqdor":10.5,"lot_no":2,"talab_sana":"2027-01-15","yetkazish_joyi":"Ombor","spets":"M400","zayavka_id":77,"resurs_kodi":"R-1"},{"nom":"Armatura","birlik":"t","miqdor":2.0,"lot_no":1}]}""").jsonObject,
            body,
        )
        // ochiq doirada qabul ro'yxati yuborilmaydi (null)
        assertNull(tahrirSaqla(f.copy(doira = "ochiq"), null, null).qabul)
    }

    @Test fun tahrirda_vaqt_ozgarmasa_serverdagi_aniq_vaqt_yuboriladi() {
        val td = tafsilotNamuna()
        val f = tahrirFormasi(td)
        assertEquals("2026-12-30", f.muddat); assertEquals(mapOf(Mezon.Narx to "60", Mezon.Muddat to "40"), f.meyor); assertEquals(setOf(31L), f.qabul)
        val s = tahrirSaqla(f, td.id, td.versiya)
        assertEquals("2026-12-30T13:59:00+00:00", s.muddat)                         // o'zgarmagan — aynan serverdagi
        assertEquals("2026-12-31T23:59:00+05:00", tahrirSaqla(f.copy(muddat = "2026-12-31"), 1, 1).muddat)   // o'zgargan — yangi sana
        assertEquals(TQatorYozuv("Sement", "t", 5.0, 1, "2027-01-15", "Navoiy", "M400", 12L, "R-5"), s.qatorlar[0])
    }

    @Test fun zayavka_qoshish_takrorlamaydi_va_bosh_qatorni_tashlaydi() {
        val mavjud = listOf(TahrirQator(), TahrirQator("Sement", "t", "10", zayavkaId = 1))
        val (yangi, _) = zayavkadanQatorlar(listOf(ZayavkaManba(1, "Sement", 10.0, "t", null, status = "approved"), ZayavkaManba(2, "Qum", 5.0, "m3", "2027-01-15T00:00:00Z", status = "procurement")))
        val q = zayavkaQosh(mavjud, yangi)
        assertEquals(listOf("Sement", "Qum"), q.map { it.nom }); assertEquals(listOf<Long?>(1L, 2L), q.map { it.zayavkaId }); assertEquals("2027-01-15", q[1].talabSana)
    }

    // ------------------------------------------------------------------ so'rov tanalari
    private fun obj(s: String) = Json.parseToJsonElement(s).jsonObject

    @Test fun baholash_va_oqish_bodylari_sayt_bilan_bir_xil() {
        assertEquals(obj("""{"soro":"tender_yetkazuvchilar_v1","kompaniya_id":7}"""), KabBody.tenderYetkazuvchilar(7))
        assertEquals(obj("""{"jadval":"t2_zayavka_royxat","filtr":"kompaniya_id=eq.7","tartib":"created_at.desc","limit":1000}"""), KabBody.zayavkalar(7))
        assertEquals(obj("""{"jadval":"t2_daraxt","filtr":"obyekt_id=eq.9&tur=eq.rz","tartib":"tartib.asc,id.asc","limit":5000,"ustunlar":"id,ota_id,daraja,tur,kod,nom,tartib"}"""), KabBody.daraxtBolimlar(9))
        assertEquals(
            obj("""{"amal":"tender_baholash_saqla_v1","kompaniya_id":7,"operation_id":"o","rfq_id":3,"kutilgan_versiya":6,"ballar":[{"taklif_id":1,"ballar":{"narx":100.0,"tolov":80.0}},{"taklif_id":2,"ballar":{"narx":98.87,"tolov":100.0}}]}"""),
            KabBody.tenderBaholashSaqla(7, 3, 6, listOf(1L to mapOf(Mezon.Narx to 100.0, Mezon.Tolov to 80.0), 2L to mapOf(Mezon.Narx to 98.87, Mezon.Tolov to 100.0)), "o"),
        )
    }

    @Test fun ball_saqlash_yuki_va_qolda_matn() {
        val a = mk(1, "A", 12.0, 12, 5.0, Triple(1, 1000000.0, 10), Triple(2, 8000000.0, 10)); val b = mk(2, "B", 12.0, 6, 3.0, Triple(1, 950000.0, 20), Triple(2, 8500000.0, 20))
        val j = taqqoslashJadvali(sq, listOf(a, b)); val m = mapOf(Mezon.Narx to 60.0, Mezon.Tolov to 40.0)
        assertNull(ballSaqlashYuki(ballashtir(j, listOf(a, b), m), m))                       // to'lov balli yo'q — saqlab bo'lmaydi
        val yuk = ballSaqlashYuki(ballashtir(j, listOf(a, b), m, mapOf(1L to mapOf(Mezon.Tolov to 80.0), 2L to mapOf(Mezon.Tolov to 100.0))), m)!!
        assertEquals(listOf(1L to mapOf(Mezon.Narx to 100.0, Mezon.Tolov to 80.0), 2L to mapOf(Mezon.Narx to 98.11, Mezon.Tolov to 100.0)), yuk)
        assertEquals(100.0, ballMatni("150")); assertEquals(0.0, ballMatni("-3")); assertEquals(77.5, ballMatni("77,5")); assertNull(ballMatni("")); assertNull(ballMatni("abc"))
        assertEquals(listOf(Bolinma(4, listOf(1L, 2L)), Bolinma(5, listOf(3L))), tanlovGuruhi(linkedMapOf(1L to 4L, 2L to 4L, 3L to 5L)))
    }

    // ------------------------------------------------------------------ javoblarni o'qish
    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.body = body; return answer }
    }
    private fun api(f: Fake) = KabinetApi(f, 7, { "op" })
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))

    private fun tafsilotNamuna() = runBlocking {
        val f = Fake(ok("""{"ok":true,"natija":{"ok":true,"egasi":true,"ochilgan":true,"ruxsat":{"yoz":true,"tasdiq":true},
            "rfq":{"id":3,"raqam":"T-3","nom":"Sement va armatura","tur":"material","holat":"baholash","effektiv_holat":"baholash","doira":"taklif","muddat":"2026-12-30T13:59:00+00:00","savol_muddat":"2026-12-20T13:59:00+00:00","versiya":6,"raund":2,
                "valyuta":"UZS","qqs_foiz":12,"baholash_usuli":"ball","meyor":{"narx":60,"muddat":40},"byudjet_qqs_bilan":1000000.5,"byudjet_korsatish":true,"obyekt_id":9,"qabul_kompaniya_idlar":[31]},
            "qatorlar":[{"id":1,"qator_no":1,"lot_no":1,"nom":"Sement","birlik":"t","miqdor":5,"talab_sana":"2027-01-15","yetkazish_joyi":"Navoiy","spets":"M400","zayavka_id":12,"resurs_kodi":"R-5"}],
            "takliflar_soni":2,"takliflar":[
              {"id":4,"yetkazuvchi_kompaniya_id":31,"yetkazuvchi_nom":"Yet","holat":"berildi","versiya":2,"qqs_foiz":12,"reyting":{"ball":4.5,"soni":3},"qatorlar":[{"rfq_qator_id":1,"taklif_qator_id":9,"narx":950000,"muddat_kun":5,"mavjud_miqdor":4}]},
              {"id":5,"yetkazuvchi_kompaniya_id":32,"yetkazuvchi_nom":"Yet2","holat":"rad","versiya":1,"qatorlar":[]}],
            "savollar":[],"buyurtmalar":[],"baholar":[{"taklif_id":4,"raund":2,"jami_ball":90,"ballar":{"narx":100,"tolov":80}},{"taklif_id":4,"raund":1,"ballar":{"tolov":10}}]}}"""))
        (api(f).tenderTafsilot(3) as KOut.Ok).v
    }

    @Test fun tafsilot_yangi_maydonlari_oqiladi() {
        val td = tafsilotNamuna()
        assertEquals("2026-12-20T13:59:00+00:00", td.savolMuddat); assertEquals(true, td.byudjetKorsatish); assertEquals(mapOf("narx" to 60.0, "muddat" to 40.0), td.meyor); assertEquals(listOf(31L), td.qabulKompaniyaIdlar)
        assertEquals(31L, td.takliflar[0].yetkazuvchiKompaniyaId); assertEquals(4.5, td.takliflar[0].reyting); assertNull(td.takliflar[1].reyting); assertEquals(4.0, td.takliflar[0].qatorlar[0].mavjudMiqdor)
        assertEquals(listOf(80.0), tolovBallari(td).values.toList()); assertEquals(setOf(4L), tolovBallari(td).keys)   // faqat joriy raund (2): 4-taklif to'lov balli 80
        // saytdagi tafsilotTaqqoslashga: faqat berilgan/faol/g'olib/yutqazgan takliflar ("rad" tushmaydi)
        val (qq, tt) = tafsilotTaqqoslashga(td)
        assertEquals(1, qq.size); assertEquals(listOf(4L), tt.map { it.id }); assertEquals(31L, tt[0].yetkazuvchiId); assertEquals(4.0, tt[0].qatorlar[0].mavjudMiqdor)
    }

    @Test fun yetkazuvchilar_zayavkalar_va_bolimlar_oqiladi() = runBlocking {
        val a = Fake(ok("""{"ok":true,"natija":{"ok":true,"qatorlar":[{"kompaniya_id":31,"nom":"Yet","reyting_ball":4.5,"baho_soni":3,"buyurtma_soni":1},{"kompaniya_id":32,"nom":"Yet2","reyting_ball":null}]}}"""))
        val y = (api(a).tenderYetkazuvchilar() as KOut.Ok).v
        assertEquals("/api/sb", a.path); assertEquals(31L, y[0].kompaniyaId); assertEquals(4.5, y[0].reytingBall); assertNull(y[1].reytingBall)

        val z = Fake(ok("""{"ok":true,"qatorlar":[{"id":1,"item_text":"Sement","requested_qty":10,"unit":"t","required_date":"2027-01-15T00:00:00Z","status":"tasdiqlandi","delivered_qty":3,"remaining_qty":7},
            {"id":2,"maxsulot":"Qum","miqdor":5,"birlik":"m3","holat":"noma'lum"}]}"""))
        val zr = (api(z).zayavkalar() as KOut.Ok).v
        assertEquals("approved", zr[0].status); assertEquals(7.0, zr[0].remainingQty); assertEquals("draft", zr[1].status); assertEquals("Qum", zr[1].itemText); assertEquals(5.0, zr[1].requestedQty)

        val d = Fake(ok("""{"ok":true,"qatorlar":[{"id":8,"ota_id":null,"daraja":0,"tur":"rz","kod":"1","nom":"Asos","tartib":2},{"id":9,"ota_id":8,"daraja":1,"tur":"bl","kod":"1.1","nom":"Ish","tartib":1},{"id":7,"ota_id":null,"daraja":0,"tur":"rz","kod":"2","nom":"Tom","tartib":1}]}"""))
        val b = (api(d).daraxtBolimlar(9) as KOut.Ok).v
        assertEquals(listOf(7L, 8L), b.map { it.id })    // faqat bo'limlar (rz), tartib bo'yicha
        assertNotNull(d.body); assertEquals("t2_daraxt", d.body!!["jadval"].toString().trim('"'))
    }
}
