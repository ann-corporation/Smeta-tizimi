package uz.anncorp.smeta.feature.maydon

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi

/** Hand-computed synthetic fixtures; the expected values follow the site models (lib/ish-jurnali/yigish.ts, lib/quruvchi, lib/grafik/reja.ts). */
class MaydonTest {
    private fun bos(): ManbaToplam = ManbaToplam(Manba.Bor(emptyList()), Manba.Bor(emptyList()), Manba.Bor(emptyList()), Manba.Bor(emptyList()), Manba.Bor(emptyList()),
        Manba.Bor(emptyList()), Manba.Bor(emptyList()), Manba.Bor(emptyList()), Manba.Bor(emptyList()))

    @Test fun jurnalSplitsByDayAndSumsTheSameRow() {
        val m = bos().copy(
            fakt = Manba.Bor(listOf(
                FaktYozuv("2026-12-01", 10, "K1", "Kladka", "m3", 1.2), FaktYozuv("2026-12-01", 10, "K1", "Kladka", "m3", 0.3),
                FaktYozuv("2026-12-02", 11, "K2", "Shtukaturka", "m2", 5.0), FaktYozuv("2026-12-09", 11, "K2", "Shtukaturka", "m2", 2.0),
            )),
            odam = Manba.Bor(listOf(OdamYozuv("2026-12-01", "B"), OdamYozuv("2026-12-01", "A"), OdamYozuv("2026-12-01", "B"))),
            naryad = Manba.Bor(listOf(NaryadYozuv("N-1", "Usta", "Br-1", "2026-12-01", "2026-12-02", null))),
            foto = Manba.Bor(listOf(FotoYozuv("2026-12-02", 3))),
            texnika = Manba.Yoq("Reyslar o‘qilmadi (ruxsat yoki tarmoq)"),
        )
        val j = jurnalYigish(m, "2026-12-01", "2026-12-07")
        assertEquals(listOf("2026-12-01", "2026-12-02"), j.kunlar.map { it.sana })
        assertEquals(listOf(KunIsh("K1", "Kladka", "m3", 1.5)), j.kunlar[0].ishlar)
        assertEquals(listOf("B", "A"), j.kunlar[0].odamlar)
        assertEquals(listOf(Brigada("Usta", "Br-1")), j.kunlar[1].brigadalar)
        assertNull(j.kunlar[0].fotoSoni); assertEquals(3, j.kunlar[1].fotoSoni)
        assertEquals(listOf(BirlikJami("m2", 5.0), BirlikJami("m3", 1.5)), j.jami)
        assertEquals(listOf("texnika" to "Reyslar o‘qilmadi (ruxsat yoki tarmoq)"), j.yoq)
        assertTrue(kunBoshmi(j.kunlar.firstOrNull { it.sana == "2026-12-05" }))
    }

    @Test fun grafikPlacesSectionsOnWorkingDaysSkippingSunday() {
        // 2026-12-05 is a Saturday. 160 chel-soat / (10 x 8) = 2 days -> Sat 05, Mon 07 (Sunday 06 skipped); next 80 -> 1 day Tue 08.
        val m = GrafikMalumot("2026-12-07", "Obyekt", listOf(
            GrafikRazdel(2, null, 2, "Ikkinchi", "R2", 80.0, null, null),
            GrafikRazdel(1, null, 1, "Birinchi", "R1", 160.0, "2026-12-05", "2026-12-07"),
            GrafikRazdel(3, null, 3, "Mehnatsiz", null, 0.0, null, null),
        ), "2026-12-05", emptyList())
        val j = grafikJadval(m)
        assertEquals(listOf(1L, 2L), j.ishlar.map { it.id })
        assertEquals("2026-12-05" to "2026-12-07", j.ishlar[0].bosh to j.ishlar[0].tugash)
        assertEquals("2026-12-08" to "2026-12-08", j.ishlar[1].bosh to j.ishlar[1].tugash)
        assertEquals("shartnoma", j.boshManba)
        assertEquals(listOf(1L), bugungiReja(j, "2026-12-07").map { it.id })
        assertEquals(listOf(1L, 2L), haftaRejasi(j, "2026-12-07", "2026-12-13").map { it.id })
        // Override of the object (razdel 0): 20 people -> 160/(20x8) = 1 day.
        val o = grafikJadval(m.copy(sozlama = listOf(GrafikSozlama(0, 20.0, null, "2026-12-07", null))))
        assertEquals("override", o.boshManba)
        assertEquals("2026-12-07" to "2026-12-07", o.ishlar[0].bosh to o.ishlar[0].tugash)
        // No start date at all: nothing is placed (no invented dates).
        assertEquals(0, grafikJadval(m.copy(shartnomaSana = null)).ishlar.size)
    }

    @Test fun bugunTaxtaKeepsUnreadSourcesAsUnknown() {
        val b = bugunTaxta(
            "2026-12-07", Manba.Yoq("Grafik o‘qilmadi"),
            Manba.Bor(listOf(
                ZayavkaQator(1, "Sement", "t", 2.0, "2026-12-06", "approved"), ZayavkaQator(2, "Qum", "m3", null, "2026-12-09", "ordered"),
                ZayavkaQator(3, "Shag'al", "m3", 1.0, "2026-12-10", "ordered"), ZayavkaQator(4, "G'isht", "dona", 1.0, "2026-12-07", "delivered"),
            )),
            Manba.Bor(listOf(OdamHolat("Bek", "K", null), OdamHolat("Ali", null, "kasal"), OdamHolat("Vali", null, null), OdamHolat("Gani", "N", null))),
            Manba.Bor(listOf(BugunAosr("A-1", "Armatura", "yangi", "2026-12-05"), BugunAosr("A-2", "Beton", "imzolandi", null))),
            Manba.Yoq("Laboratoriya protokollari o‘qilmadi"),
        )
        assertEquals(Manba.Yoq("Grafik o‘qilmadi"), b.reja)
        val mat = (b.material as Manba.Bor).qatorlar
        assertEquals(listOf(1L, 2L), mat.map { it.id }); assertTrue(mat[0].muddatOtgan); assertNull(mat[1].qoldi)
        val od = (b.odam as Manba.Bor).qatorlar.single()
        assertEquals(1, od.keldi); assertEquals(1, od.belgilanmagan); assertEquals(listOf(YoqOdam("Ali", "Kasal"), YoqOdam("Gani", "Kelmadi")), od.kelmadi)
        val akt = b.aktlar as Manba.Bor
        assertEquals(listOf("A-1"), akt.qatorlar.map { it.raqam }); assertTrue(akt.toliqEmas)
    }

    @Test fun brigadaTiesWorkOnlyThroughAnActiveWorkOrder() {
        val fakt = listOf(FaktYozuv("2026-12-07", 1, "K1", "a", "m3", 2.0), FaktYozuv("2026-12-07", 2, "K2", "b", "m2", 3.0),
            FaktYozuv("2026-12-07", 3, "K3", "c", "m2", 1.0), FaktYozuv("2026-12-06", 1, "K1", "a", "m3", 9.0))
        val naryad = listOf(
            NaryadYozuv("N-1", "Usta 1", null, "2026-12-01", "2026-12-10", null, listOf(1L, 2L)),
            NaryadYozuv("N-2", "Usta 2", "Br", "2026-12-07", null, null, listOf(2L)),
            NaryadYozuv("N-3", "Usta 3", null, "2026-11-01", "2026-11-30", null, listOf(3L)),
            NaryadYozuv("N-4", "Usta 4", null, null, null, "2026-12-07T10:00:00Z", null),
        )
        val h = brigadaHisoboti("2026-12-07", fakt, listOf(OdamYozuv("2026-12-07", "Z"), OdamYozuv("2026-12-07", "A")), naryad)
        assertEquals(listOf("N-1", "N-2", "N-4"), h.brigadalar.map { it.raqam })
        assertEquals(listOf(1L), h.brigadalar[0].ishlar.map { it.qatorId })
        assertTrue(h.brigadalar[2].tafsilotYoq)
        assertEquals(listOf(2L), h.ikkilangan.map { it.ish.qatorId }); assertEquals(listOf("N-1", "N-2"), h.ikkilangan[0].naryadlar)
        assertEquals(listOf(3L), h.brigadasiz.map { it.qatorId })
        assertEquals(listOf("A", "Z"), h.odamlar)
        assertEquals(listOf(BirlikJami("m2", 4.0), BirlikJami("m3", 2.0)), h.jami)
    }

    @Test fun kuzatuvOrdersOverdueFirstAndCounts() {
        val e = listOf(
            Eslatma(1, "remark", "Yoriq", "ochiq", "2026-12-01", 5, "1-qavat", "K1", "Kladka", null, true, "2026-11-20"),
            Eslatma(2, "predpisaniya", "Armatura", "bajarildi", "2026-12-10", 5, null, null, null, null, false, null),
            Eslatma(3, "remark", "Lab", "ochiq", null, 5, null, null, null, "lab_avto", null, null),
            Eslatma(4, "remark", "Yopilgan", "yopildi", "2026-11-01", 5, null, null, null, null, true, null),
        )
        val k = kuzatuv("2026-12-07", e, listOf(KuzatuvHse(9, "Ali", "usta", "2026-12-09", false)))
        assertEquals(listOf("murojaat:1", "hse:9", "murojaat:2", "murojaat:3"), k.qatorlar.map { it.kalit })
        assertEquals("1-qavat / K1 Kladka", k.qatorlar[0].joy); assertEquals(-6, k.qatorlar[0].qolganKun)
        assertEquals(listOf("remark", "hse", "predpisaniya", "lab"), k.qatorlar.map { it.manba })
        assertEquals(KuzatuvSon(4, 1, 2, 1, 1), k.son)
        assertEquals("/admin/murojaatlar?id=2&yonalish=mendan", k.qatorlar[2].havola)
    }

    @Test fun paginationShowsPagesOfForty() {
        val l = (1..95).toList()
        assertEquals(40, sahifala(l, 1).size); assertEquals(95, sahifala(l, 3).size)
        assertTrue(yanaBormi(l, 2)); assertFalse(yanaBormi(l, 3))
        assertEquals("2026-12-07" to "2026-12-13", haftaOraligi("2026-12-10"))
    }

    // ---------- readers: the bodies the site sends; a non-array answer is «no data» ----------

    private class Fake(val javob: (String, JsonElement?) -> JsonElement?) : BffApi {
        val calls = ArrayList<Pair<String, JsonElement?>>()
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            calls.add(path to body); val j = javob(path, body); return if (j == null) ApiResult(0, null) else ApiResult(200, j)
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(0, null)
    }
    private fun j(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    @Test fun faktReaderSendsTheSiteTableReads() = runBlocking {
        val f = Fake { _, b ->
            when (b?.jsonObject?.get("jadval")?.toString()?.trim('"')) {
                "t2_akt" -> j("""{"ok":true,"qatorlar":[{"id":7,"sana":"2026-12-02T00:00:00"},{"id":8,"sana":"2026-11-01"}]}""")
                "t2_akt_qator" -> j("""{"ok":true,"qatorlar":[{"id":70,"akt_id":7,"qator_id":100,"hajm":2.5},{"id":71,"akt_id":7,"qator_id":101,"hajm":1}]}""")
                "t2_qator" -> j("""{"ok":true,"qatorlar":[{"id":100,"kod":"K1","nom":"Kladka","birlik":"m3","tur":"bl"},{"id":101,"kod":"R","nom":"Sement","birlik":"t","tur":"mat"}]}""")
                else -> null
            }
        }
        val r = MaydonManba(f).fakt(5, "2026-12-01", "2026-12-07") as Manba.Bor
        assertEquals(listOf(FaktYozuv("2026-12-02", 100, "K1", "Kladka", "m3", 2.5, 70)), r.qatorlar)
        assertEquals(j("""{"jadval":"t2_akt","filtr":"obyekt_id=eq.5&tur=eq.fakt&holat=neq.bekor","ustunlar":"id,sana","limit":20000}"""), f.calls[0].second)
        assertEquals(j("""{"jadval":"t2_akt_qator","filtr":"obyekt_id=eq.5&akt_id=in.(7)&hajm=neq.0","ustunlar":"id,akt_id,qator_id,hajm","limit":200000}"""), f.calls[1].second)
        assertEquals(j("""{"jadval":"t2_qator","filtr":"obyekt_id=eq.5&id=in.(100,101)","ustunlar":"id,kod,nom,birlik,tur","limit":1000,"versiya":"tarix"}"""), f.calls[2].second)
        // A page the server marks incomplete is «not read», never a short list.
        val g = Fake { _, _ -> j("""{"ok":true,"toliq":false,"qatorlar":[]}""") }
        assertTrue(MaydonManba(g).fakt(5, "2026-12-01", "2026-12-07") is Manba.Yoq)
    }

    @Test fun readersAnswerOkTrueOnlyAsNoData() = runBlocking {
        val f = Fake { _, _ -> buildJsonObject { put("ok", true) } }
        val m = MaydonManba(f)
        assertTrue(m.zayavka(8, 5) is Manba.Yoq)
        assertTrue(m.lab(8, 5) is Manba.Yoq)
        assertTrue(m.aosr(8, 5) is Manba.Yoq)
        assertTrue(m.eslatmalar(8, 5) is Manba.Yoq)
        assertTrue(m.murojaat(8, "Obyekt") is Manba.Yoq)
        assertTrue(m.foto(8, 5, "2026-12-01", "2026-12-07") is Manba.Yoq)
        assertTrue(m.naryad(8, 5) is Manba.Yoq)
        assertTrue(m.texnika(8, 5, "2026-12-01", "2026-12-07") is Manba.Yoq)
        assertTrue(m.material(8, 5, "Obyekt", "2026-12-01", "2026-12-07") is Manba.Yoq)
        assertTrue(m.odam(8, 5, "2026-12-01", "2026-12-07") is Manba.Yoq)
        assertTrue(m.bugungiOdamlar(8, 5, "2026-12-07") is Manba.Yoq)
        assertTrue(m.grafik(8, 5) is Manba.Yoq)
        // Offline (status 0) is also «no data» for every source of the journal.
        val off = MaydonManba(Fake { _, _ -> null }).jurnal(8, 5, "Obyekt", "2026-12-01", "2026-12-07")
        assertEquals(9, jurnalYigish(off, "2026-12-01", "2026-12-07").yoq.size)
    }

    @Test fun otherReaderBodiesMatchTheSite() = runBlocking {
        val f = Fake { p, b ->
            when {
                p.startsWith("/api/tomon?bolim=eslatmalar") -> j("""{"ok":true,"natija":{"jami":{},"eslatmalar":[{"id":3,"turi":"remark","sarlavha":"S","holat":"ochiq","muddat":"2026-12-09","menga":true}]}}""")
                p.startsWith("/api/grafik") -> j("""{"ok":true,"bugun":"2026-12-07","obyekt":{"id":5,"nom":"O"},"razdellar":[{"id":1,"tartib":1,"nom":"R","chel_soat":80,"summa":1000}],"shartnoma_sana":"2026-12-07","sozlama":[]}""")
                b?.jsonObject?.get("soro")?.toString() == "\"naryad_ol_v1\"" -> j("""{"ok":true,"natija":{"ok":true,"naryadlar":[{"id":4,"raqam":"N-4","usta_nom":"U","holat":"berildi","davr_dan":"2026-12-07"},{"id":5,"raqam":"N-5","usta_nom":"U","holat":"bekor"}]}}""")
                else -> null
            }
        }
        val m = MaydonManba(f)
        val e = m.eslatmalar(8, 5) as Manba.Bor
        assertEquals("/api/tomon?bolim=eslatmalar&kompaniya_id=8&obyekt_id=5", f.calls.last().first)
        assertEquals(true, e.qatorlar.single().menga)
        val g = m.grafik(8, 5) as Manba.Bor
        assertEquals("/api/grafik?kompaniya_id=8&obyekt_id=5", f.calls.last().first)
        assertEquals("2026-12-07", g.qatorlar.single().ishlar.single().bosh)
        val n = m.naryad(8, 5) as Manba.Bor
        assertEquals(j("""{"soro":"naryad_ol_v1","kompaniya_id":8,"bolim":"royxat","filtr":{"obyekt_id":5,"limit":500}}"""), f.calls.last().second)
        assertEquals(listOf("N-4"), n.qatorlar.map { it.raqam })
        m.zayavka(8, 5)
        assertEquals(j("""{"jadval":"t2_zayavka_royxat","filtr":"kompaniya_id=eq.8&obyekt_id=eq.5","tartib":"created_at.desc","limit":1000}"""), f.calls.last().second)
        m.lab(8, 5)
        assertEquals(j("""{"jadval":"t2_lab_protokol_reestr","filtr":"kompaniya_id=eq.8&obyekt_id=eq.5&holat=eq.faol","tartib":"yaratildi.desc","limit":5000}"""), f.calls.last().second)
        m.foto(8, 5, "2026-12-01", "2026-12-07")
        assertEquals("/api/foto-dalil?kompaniya_id=8&obyekt_id=5&dan=2026-12-01&gacha=2026-12-07&limit=1", f.calls.last().first)
    }
}
