package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.TaminotNazoratApi
import uz.anncorp.qurai.ui.asbob.TaminotNazoratEkran
import uz.anncorp.qurai.ui.asbob.TnSabab
import uz.anncorp.qurai.ui.asbob.tnFoiz
import uz.anncorp.qurai.ui.asbob.tnSabab
import uz.anncorp.qurai.ui.asbob.tnTaminotchi
import uz.anncorp.qurai.ui.asbob.tnTort
import uz.anncorp.qurai.ui.kompaniya.KOut
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** «Ta'minot nazorati»: the server computes; here the requests, the reading of the answer and the sentences are checked. */
class TaminotNazoratTest {
    private val material = """"kalit":"a|т","nomi":"Sinov material","birligi":"t","kirimSoni":4,"narxliSoni":3,"taminotchiSoni":2,"oxirgi":{"sana":"2026-03-01","narx":120,"taminotchi":"Alfa"},"min":95,"mediana":100,"max":120,
        "smeta":110,"smetaFarq":9.1,"summa":1200,"ortiqcha":40,"solishtirilgan":3,"xavf":40,"xulosa":{"daraja":"shubhali","sabablar":[{"kod":"OY_BOSHQA","foiz":20,"narx":100,"nom":"Beta"},{"kod":"YANGI_KOD"}]}"""
    private fun taminot(ruxsat: Boolean = true) = """{"ok":true,"natija":{"ok":true,"narxRuxsat":$ruxsat,"kirimSoni":10,"narxliSoni":6,"chetda":0,"nomalum":1,"taxminiy":0,"tashlangan":0,"materialSoni":1,"taminotchiSoni":2,
        "darajalar":{"shubhali":1,"kuzatuv":0,"normal":2,"kam":0},"ortiqcha":{"summa":null,"solishtirilgan":3,"kerak":5},"sabab":{"nomsiz":0,"nomTopilmadi":3,"yozilmagan":0,"sanaUzoq":1},"materiallar":[{$material}],
        "taminotchilar":[{"kalit":"alfa","nom":"Alfa","kirimSoni":5,"summa":5000,"ulush":60,"solishtirilgan":4,"qimmatSoni":3,"ortachaFarq":18.4,"ortiqcha":1500,"trend":12,"yagona":[{"kalit":"b","nomi":"Beton","birligi":"m3"}],"xulosa":{"daraja":"shubhali","kod":"MUNTAZAM_QIMMAT"}},
          {"kalit":"beta","nom":"Beta","kirimSoni":4,"summa":null,"ulush":null,"solishtirilgan":4,"qimmatSoni":0,"ortachaFarq":-9,"ortiqcha":0,"trend":null,"yagona":[],"xulosa":{"daraja":"normal","kod":"ARZON"}}]}}"""
    private val toliq = """{"ok":true,"natija":{"ok":true,"material":{$material,"taminotchilar":[{"kalit":"alfa","nom":"Alfa","soni":2},{"kalit":"beta","nom":"Beta","soni":1}],
        "oylik":[{"oy":"2026-02","min":95,"max":95,"mediana":95,"soni":1,"taminotchi":{"beta":95}},{"oy":"2026-03","min":100,"max":120,"mediana":110,"soni":2,"taminotchi":{"alfa":120,"beta":100}}],
        "tarqoqlik":[{"oy":"2026-03","tur":"taminotchi","arzon":"Beta","arzonNarx":100,"qimmat":"Alfa","qimmatNarx":120,"foiz":20}],
        "kirimlar":[{"id":4,"sana":"2026-03-05","nomi":"Sinov material","birligi":"t","miqdor":2,"narx":null,"taminotchi":null,"obyektId":null,"hujjat":null,"ortiqcha":null},
          {"id":3,"sana":"2026-03-01","nomi":"Sinov material","birligi":"t","miqdor":2,"narx":120,"taminotchi":"Alfa","obyektId":10,"hujjat":"SF-1","ishonch":"taxminiy","ortiqcha":40}],
        "tort":{"smeta":110,"katalog":{"narx":105,"chorak":"2026-Q1","soni":1},"faktura":null,"kirim":{"narx":120,"sana":"2026-03-01","taminotchi":"Alfa"}},"tortXulosa":[{"kod":"SMETA_PAST","foiz":8.3}]}}}"""
    private val yopilgan = """{"ok":true,"natija":{"ok":true,"narxBor":true,"tekshirildi":3,"nomalum":1,"zarar":40,"foyda":0,"qimmat":[],"arzon":[{"kalit":"1","ref":1,"nomi":"Sinov material","birligi":"t","akt":"SINOV-1","obyektId":10,
        "narx":80,"hajm":2,"foiz":-20,"zarar":40,"real":{"manba":"kirim","sana":"2026-03-01","taminotchi":"Alfa","narx":100,"hujjat":null,"nds":"nomalum","ishonch":"kuzatilgan"}}]}}"""

    private fun tr(ruxsat: Boolean = true) = MoliyaTr { _, b -> b.toString().let { if ("taminot_material" in it) toliq else if ("yopilgan_narx" in it) yopilgan else if (ruxsat) taminot() else narxsiz(taminot(false)) } }
    private fun narxsiz(s: String) = s.replace(Regex("\"(narx|min|mediana|max|smeta|smetaFarq|summa|ortiqcha|xavf|ulush|ortachaFarq|trend|foiz)\":-?[0-9.]+"), "\"$1\":null")
    private val t: (String) -> String = { it }

    @Test fun every_call_is_one_the_device_may_make() = runBlocking {
        val tr = tr()
        val a = TaminotNazoratApi(tr, 7)
        a.xulosa("12", null); a.xulosa("3", 10); a.toliq("a|т", "hammasi", 10); a.yopilgan(null); a.yopilgan(10)
        assertEquals(
            listOf(
                """POST /api/kesh {"rpc":"t2_kesh_pul_taminot_v1","kompaniya_id":7,"davr":"12"}""",
                """POST /api/kesh {"rpc":"t2_kesh_pul_taminot_v1","kompaniya_id":7,"davr":"3","obyekt_id":10}""",
                """POST /api/kesh {"rpc":"t2_kesh_pul_taminot_material_v1","kompaniya_id":7,"kalit":"a|т","davr":"hammasi","obyekt_id":10}""",
                """POST /api/kesh {"rpc":"t2_kesh_pul_yopilgan_narx_v1","kompaniya_id":7}""",
                """POST /api/kesh {"rpc":"t2_kesh_pul_yopilgan_narx_v1","kompaniya_id":7,"obyekt_id":10}""",
            ),
            tr.calls,
        )
        assertTrue("'/api/kesh': { POST: keshPost }" in moliyaRepo("frontend/functions/api/mobil/bff.ts"))
        val rpc = moliyaRepo("frontend/functions/_shared/kesh-rpc.ts")
        listOf("t2_kesh_pul_taminot_v1", "t2_kesh_pul_taminot_material_v1", "t2_kesh_pul_yopilgan_narx_v1").forEach { assertTrue("'$it'" in rpc.substringBefore("] as const"), it) }
        listOf("['3', '6', '12', 'hammasi']", "b.kalit", "b.davr", "b.obyekt_id").forEach { assertTrue(it in rpc, it) }
    }

    @Test fun the_answer_is_read_and_unknown_stays_unknown() = runBlocking {
        val a = TaminotNazoratApi(tr(), 7)
        val x = (a.xulosa("12", null) as KOut.Ok).v
        assertEquals(null, x.ortiqcha); assertEquals(listOf("nomTopilmadi" to 3L, "sanaUzoq" to 1L), x.sabab); assertEquals(120.0, x.materiallar.single().oxirgi?.narx)
        assertEquals(null, x.taminotchilar[1].ulush); assertEquals(listOf("Beton (m3)"), x.taminotchilar[0].yagona)
        val m = (a.toliq("a|т", "12", null) as KOut.Ok).v
        assertEquals(listOf("Beta" to 100.0, "Alfa" to 120.0), m.oylik[1].taminotchi)     // the cheapest supplier of the month first
        assertEquals(null, m.kirimlar[0].narx); assertTrue(m.kirimlar[1].taxminiy); assertEquals(null, m.tort.faktura); assertEquals("2026-Q1", m.tort.katalogChorak)
        val y = (a.yopilgan(null) as KOut.Ok).v
        assertEquals(40.0, y.zarar); assertTrue(y.arzon.single().qqsNomalum); assertTrue(y.arzon.single().kirimdan)
        // Without `narx.read` the server sends no prices; the screen then says so in one line.
        assertTrue(!(TaminotNazoratApi(tr(ruxsat = false), 7).xulosa("12", null) as KOut.Ok).v.narxRuxsat)
        // A half answer is an error, not an empty list.
        assertTrue(TaminotNazoratApi(MoliyaTr { _, _ -> """{"ok":true,"natija":{"ok":true,"narxRuxsat":true,"materiallar":[]}}""" }, 7).xulosa("12", null) is KOut.Fail)
        assertTrue(TaminotNazoratApi(MoliyaTr { _, _ -> """{"ok":true,"natija":{"ok":false,"code":"TOPILMADI"}}""" }, 7).toliq("a", "12", null) is KOut.Fail)
    }

    /** Sentences are the site's keys; every code of the site has one here. */
    @Test fun sentences_mirror_the_site() = runBlocking {
        val x = (TaminotNazoratApi(tr(), 7).xulosa("12", null) as KOut.Ok).v
        assertEquals("Oxirgi kirim shu oydagi boshqa ta’minotchilardan 20% qimmat: Beta 100 dan bergan.", tnSabab(t, x.materiallar.single().sabablar[0]))
        assertEquals(null, tnSabab(t, x.materiallar.single().sabablar[1]))
        assertEquals("Muntazam qimmat: 4 ta kirimdan 3 tasi boshqalardan qimmat, o‘rtacha 18%.", tnTaminotchi(t, x.taminotchilar[0]))
        assertEquals("Smeta narxi haqiqiy narxdan 8,3% past: shu narxda yopilsa zarar.", tnTort(t, "SMETA_PAST", 8.3))
        assertEquals("+23%", tnFoiz(t, 23.4, true)); assertEquals("0,4%", tnFoiz(t, 0.4)); assertEquals("noma’lum", tnFoiz(t, null))
        assertEquals("Oxirgi narx odatdagidan 7% arzon.", tnSabab(t, TnSabab("ODATDA", -7.0, null, null, null))); assertEquals("Oxirgi narx odatdagi chegarada.", tnSabab(t, TnSabab("ODATDA", -5.0, null, null, null)))
        val hisob = moliyaRepo("frontend/src/lib/taminot-nazorat/hisob.ts")
        assertTrue("kuzatuvFoiz: 5," in hisob); assertTrue("minKirim: 2," in hisob)
        Regex("'([A-Z_]+)'").findAll(hisob.substringAfter("export type SababKod =").substringBefore(";")).forEach { assertTrue(tnSabab(t, TnSabab(it.groupValues[1], 1.0, 1.0, 1, null)) != null, it.value) }
        val tort = moliyaRepo("frontend/src/lib/taminot-nazorat/solishtirma.ts").substringAfter("export type TortXulosa = { kod:").substringBefore(";")
        Regex("'([A-Z_]+)'").findAll(tort).forEach { assertTrue(tnTort(t, it.groupValues[1], 1.0) != null, it.value) }
    }

    @Test fun screen_is_drawn() {
        moliyaRasm("taminot-nazorat") { keng -> TaminotNazoratEkran(moliyaCtx(tr(), keng)) }
        moliyaRasm("taminot-nazorat-ruxsatsiz") { keng -> TaminotNazoratEkran(moliyaCtx(tr(ruxsat = false), keng)) }
    }
}
