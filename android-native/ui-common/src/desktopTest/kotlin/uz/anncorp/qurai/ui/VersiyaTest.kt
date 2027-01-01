package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.AUstamali
import uz.anncorp.qurai.ui.asbob.VMoslik
import uz.anncorp.qurai.ui.asbob.VPoz
import uz.anncorp.qurai.ui.asbob.VQator
import uz.anncorp.qurai.ui.asbob.VRes
import uz.anncorp.qurai.ui.asbob.VVersiya
import uz.anncorp.qurai.ui.asbob.VersiyaApi
import uz.anncorp.qurai.ui.asbob.VersiyaEkran
import uz.anncorp.qurai.ui.asbob.VersiyaHisob
import uz.anncorp.qurai.ui.kompaniya.KOut
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** «Smeta versiyalari»: reads pinned to the gateway's table list; the comparison repeats the numbers of the site's lib/smeta-versiya tests. */
class VersiyaTest {
    private val versiyalar = """{"ok":true,"toliq":true,"jamiServerda":2,"qatorlar":[
        {"id":9,"nom":"Sinov versiya","tur":"ekspertizaga_topshirilgan","holat":"tayyor","manba_sana":"2026-10-01","manba_fayllar":[{"nom":"sinov.xls"}],"pozitsiya_soni":2,"izoh":null,"yaratildi":"2026-10-26T10:00:00Z"},
        {"id":8,"nom":"Chala versiya","tur":"boshqa","holat":"yuklanmoqda","manba_sana":null,"manba_fayllar":[],"pozitsiya_soni":0,"izoh":null,"yaratildi":"2026-10-25T10:00:00Z"}]}"""
    private val pozitsiyalar = """{"ok":true,"toliq":true,"jamiServerda":2,"qatorlar":[
        {"id":101,"versiya_id":9,"tartib":0,"ls_kod":"01-01","ls_nom":"СИНТЕТИКА","razdel":"РАЗДЕЛ: А","blok":"БЛОК","kod":"E1","nom":"ИШ А","birlik":"М3","hajm":100,
         "resurslar":[{"kod":"000001","nom":"ТРУД","birlik":"ЧЕЛ-Ч","norma":2,"hajm":200},{"kod":"M1","nom":"БЕТОН","birlik":"М3","norma":1,"hajm":100}]},
        {"id":102,"versiya_id":9,"tartib":1,"ls_kod":"01-01","ls_nom":"СИНТЕТИКА","razdel":null,"blok":null,"kod":"YOQ","nom":"НОМАЪЛУМ","birlik":"Т","hajm":3,"resurslar":[]}]}"""
    private val mosliklar = """{"ok":true,"toliq":true,"jamiServerda":3,"qatorlar":[
        {"id":1,"versiya_id":9,"pozitsiya_id":101,"qator_id":4,"holat":"kamaygan","ishonch":100,"usul":"kod_nom_birlik","birlik_farq":false,"eski_hajm":100,"joriy_hajm":80,"tasdiq":"avto","qaror":"qisman","qurilgan_hajm":95},
        {"id":2,"versiya_id":9,"pozitsiya_id":102,"qator_id":null,"holat":"ochirilgan","ishonch":null,"birlik_farq":false,"eski_hajm":3,"joriy_hajm":null,"tasdiq":"avto","qaror":"kutilmoqda","qurilgan_hajm":null},
        {"id":3,"versiya_id":9,"pozitsiya_id":null,"qator_id":7,"holat":"yangi","ishonch":null,"birlik_farq":false,"eski_hajm":null,"joriy_hajm":2,"joriy_kod":"M2","joriy_nom":"ПЛИТКА","joriy_birlik":"Т","tasdiq":"avto","qaror":"kutilmoqda"}]}"""
    private val dava = """{"ok":true,"toliq":true,"jamiServerda":1,"qatorlar":[{"moslik_id":1,"versiya_nom":"Sinov versiya","holat":"kamaygan","ls_kod":"01-01","ls_nom":"СИНТЕТИКА","kod":"E1","nom":"ИШ А","birlik":"М3",
        "eski_hajm":100,"joriy_hajm":80,"qurilgan_hajm":95,"dava_hajm":15,"qaror":"qisman","qaror_izoh":"Sinov","qaror_vaqt":"2026-10-27T10:00:00Z"}]}"""

    /** The rows of the site test `qatorlardanPozitsiyalar`. */
    private val rows = listOf(
        VQator(1, null, "rz", null, "РАЗДЕЛ: СМЕТА № 01-01 НА СИНТЕТИКА", null, null, null, null, null), VQator(2, 1, "rz", null, "РАЗДЕЛ: А", null, null, null, null, null),
        VQator(3, 2, "rz", null, "БЛОК", null, null, null, null, null), VQator(4, 3, "bl", "E1", "ИШ А", "М3", 80.0, null, null, null),
        VQator(5, 4, "rs", "000001", "ТРУД", "ЧЕЛ-Ч", 160.0, 10.0, null, null), VQator(6, 4, "mat", "M1", "БЕТОН", "М3", 80.0, 100.0, null, null),
        VQator(7, 3, "mat", "M2", "ПЛИТКА", "Т", 2.0, 50.0, null, null), VQator(8, null, "rz", null, "СУНЪИЙ КЎЛ (ekspertizagacha)", null, null, null, null, null),
        VQator(9, 8, "bl", "E1", "ИШ А", "М3", 100.0, null, null, null),
    )
    private fun q(x: Any?) = if (x == null) "null" else if (x is String) "\"$x\"" else x.toString()
    private fun qatorJson() = """{"ok":true,"toliq":true,"jamiServerda":${rows.size},"qatorlar":[""" +
        rows.joinToString(",") { """{"id":${it.id},"ota_id":${it.otaId},"tur":${q(it.tur)},"kod":${q(it.kod)},"nom":${q(it.nom)},"birlik":${q(it.birlik)},"hajm":${it.hajm},"narx":${it.narx},"summa":null,"norma":null}""" } + "]}"

    private fun tr(maxsus: ((JsonObject?) -> String?)? = null) = MoliyaTr { _, b ->
        val s = b.toString()
        maxsus?.invoke(b) ?: when {
            "t2_smeta_versiya_pozitsiya" in s -> pozitsiyalar
            "t2_smeta_versiya_moslik" in s -> mosliklar
            "t2_smeta_versiya_dava" in s -> dava
            "\"t2_smeta_versiya\"" in s -> versiyalar
            else -> qatorJson()
        }
    }

    private val v9 = VVersiya(9, "Sinov versiya", "boshqa", "tayyor", null, null, null, null, emptyList())

    private fun m(holat: String, qaror: String, eski: Double?, joriy: Double?, qurilgan: Double? = null, birlikFarq: Boolean = false, id: Long = 1, poz: Long? = null, qator: Long? = null, nom: String? = null) =
        VMoslik(id, poz, qator, holat, 100, null, birlikFarq, eski, joriy, null, nom, null, "avto", qaror, qurilgan, null)

    @Test fun every_read_is_one_the_gateway_allows() = runBlocking {
        val tr = tr()
        val a = VersiyaApi(tr, 7)
        a.versiyalar(10); a.dava(10); a.farq(10, v9)
        assertEquals(
            listOf(
                """POST /api/sb {"jadval":"t2_smeta_versiya","filtr":"obyekt_id=eq.10&holat=neq.bekor","tartib":"id.desc","limit":200}""",
                """POST /api/sb {"jadval":"t2_smeta_versiya_dava","filtr":"obyekt_id=eq.10","tartib":"moslik_id.asc","limit":20000}""",
                """POST /api/sb {"jadval":"t2_smeta_versiya_pozitsiya","filtr":"versiya_id=eq.9","ustunlar":"id,versiya_id,tartib,ls_kod,ls_nom,razdel,blok,raqam,kod,nom,birlik,hajm,resurslar","tartib":"id.asc","limit":50000}""",
                """POST /api/sb {"jadval":"t2_smeta_versiya_moslik","filtr":"versiya_id=eq.9","ustunlar":"id,versiya_id,pozitsiya_id,qator_id,holat,ishonch,usul,birlik_farq,eski_hajm,joriy_hajm,joriy_kod,joriy_nom,joriy_birlik,tasdiq,qaror,qurilgan_hajm,qaror_izoh,qaror_vaqt,versiya","tartib":"id.asc","limit":60000}""",
                // No version filter of our own: the gateway adds versiya_holat=eq.faol to every plain t2_qator read.
                """POST /api/sb {"jadval":"t2_qator","filtr":"obyekt_id=eq.10","ustunlar":"id,ota_id,tur,kat,kod,nom,birlik,hajm,narx,summa,norma","tartib":"id.asc","limit":200000}""",
            ),
            tr.calls,
        )
        val sb = moliyaRepo("frontend/functions/api/sb.ts").substringAfter("const RUXSAT_JADVALLAR = new Set([").substringBefore("\n]);")
        listOf("t2_smeta_versiya", "t2_smeta_versiya_pozitsiya", "t2_smeta_versiya_moslik", "t2_smeta_versiya_dava", "t2_qator").forEach { assertTrue("'$it'" in sb, it) }
        val versiya = moliyaRepo("frontend/functions/_shared/versiya-oqish.ts")
        listOf("new Set(['t2_qator'])", "FAOL_FILTR = 'versiya_holat=eq.faol'", "so.versiya === 'tarix'").forEach { assertTrue(it in versiya, it) }
        val sayt = moliyaRepo("frontend/src/api/t2-smeta-versiya.ts")
        listOf("holat=neq.bekor", "qaror_izoh,qaror_vaqt,versiya'", "almashtirgan_versiya_id=eq.", "versiya: 'tarix'").forEach { assertTrue(it in sayt, it) }
    }

    @Test fun an_activated_version_also_reads_its_replaced_rows() = runBlocking {
        val tr = tr()
        VersiyaApi(tr, 7).farq(10, v9.copy(tur = "dastlabki"))
        assertEquals("""POST /api/sb {"jadval":"t2_qator","filtr":"obyekt_id=eq.10&almashtirgan_versiya_id=eq.9","ustunlar":"id,ota_id,tur,kat,kod,nom,birlik,hajm,narx,summa,norma","tartib":"id.asc","limit":200000,"versiya":"tarix"}""", tr.calls.last())
        assertTrue(",hajm,manba\"" in tr.calls.first())
    }

    @Test fun a_long_table_is_continued_and_a_partial_one_is_an_error() = runBlocking {
        val tr = tr { b ->
            val s = b.toString()
            if ("t2_smeta_versiya_moslik" !in s) null
            else if ("id=gt.1" in s) """{"ok":true,"toliq":true,"jamiServerda":1,"qatorlar":[{"id":2,"holat":"yangi","joriy_hajm":1,"tasdiq":"avto","qaror":"kutilmoqda"}]}"""
            else """{"ok":true,"toliq":false,"jamiServerda":2,"qatorlar":[{"id":1,"holat":"yangi","joriy_hajm":1,"tasdiq":"avto","qaror":"kutilmoqda"}]}"""
        }
        assertEquals(2, (VersiyaApi(tr, 7).farq(10, v9) as KOut.Ok).v.qatorlar.size)
        assertTrue(tr.calls.any { "versiya_id=eq.9&id=gt.1" in it })
        val chala = VersiyaApi(tr { b -> if ("t2_smeta_versiya_moslik" in b.toString()) """{"ok":true,"toliq":true,"jamiServerda":5,"qatorlar":[{"id":1,"holat":"yangi"}]}""" else null }, 7).farq(10, v9)
        assertEquals("CHALA", (chala as KOut.Fail).code)
    }

    @Test fun positions_and_prices_repeat_the_site_example() {
        assertEquals("03-03" to "БЛОГОУСТРОЙСТВА(ЗАМЕН)", VersiyaHisob.lsAjrat("РАЗДЕЛ: СМЕТА № 03-03 НА БЛОГОУСТРОЙСТВА(ЗАМЕН)"))
        assertEquals(null, VersiyaHisob.lsAjrat("ПОЛ"))
        assertEquals(VersiyaHisob.razdelNorm("РАЗДЕЛ 1: БЛОГОУСТРОЙСТВО"), VersiyaHisob.razdelNorm("РАЗДЕЛ: БЛОГОУСТРОЙСТВО"))
        assertEquals(VersiyaHisob.kodNorm("Е27-13-8-3"), VersiyaHisob.kodNorm("E27-13-8-3"))
        val (p, chiqarildi) = VersiyaHisob.pozitsiyalar(rows)
        assertEquals(1, chiqarildi); assertEquals(listOf(4L, 7L), p.map { it.qatorId }); assertEquals("01-01" to "СИНТЕТИКА", p[0].lsKod to p[0].lsNom); assertEquals(2, p[0].resurslar.size)
        val k = VersiyaHisob.katalog(rows)
        assertEquals(VersiyaHisob.Pul(160.0 * 10 + 80 * 100, 0), VersiyaHisob.pul(p[0].kod, p[0].hajm, p[0].resurslar, k).copy(kesim = emptyMap()))
        val eski = listOf(VRes("000001", 2.0, 200.0), VRes("NOMALUM", 1.0, 5.0), VRes("M1", 1.0, null))
        assertEquals(VersiyaHisob.Pul(2000.0 + 100 * 100, 1), VersiyaHisob.pul("E1", 100.0, eski, k).copy(kesim = emptyMap()))
        assertEquals(VersiyaHisob.Pul(null, 1), VersiyaHisob.pul("YOQ", 3.0, emptyList(), k).copy(kesim = emptyMap())) // unknown, not 0
    }

    /** AGENTS 2b: every sum is also shown with the markup. The cut by category is the site's (`hisob.ts` kesim), the cascade is the platform's. */
    @Test fun sums_are_cut_by_category_for_the_markup() {
        val qatorlar = rows.map { if (it.id == 5L) it.copy(kat = "chel") else if (it.id == 6L) it.copy(kat = "mat") else it } // the tile (id 7) has no category
        val k = VersiyaHisob.katalog(qatorlar); val katlar = VersiyaHisob.katlar(qatorlar)
        assertEquals(mapOf("000001" to "chel", "M1" to "mat"), katlar)
        fun poz(id: Long, kod: String, hajm: Double, r: List<VRes>) = VPoz(id, id, "01-01", "СИНТЕТИКА", null, null, kod, "ИШ", "М3", hajm, r)
        val res = listOf(VRes("000001", 2.0, null), VRes("M1", 1.0, null))
        assertEquals(mapOf<String?, Double>("chel" to 2000.0, "mat" to 10000.0), VersiyaHisob.pul("E1", 100.0, res, k, katlar).kesim)
        val n = VersiyaHisob.solishtir(
            listOf(poz(101, "E1", 100.0, res)),
            listOf(m("kamaygan", "qisman", 100.0, 80.0, 95.0, id = 1, poz = 101, qator = 4), m("yangi", "kutilmoqda", null, 2.0, id = 3, qator = 7)), qatorlar,
        )
        val b = n.jami.kesim
        assertEquals(mapOf<String?, Double>("chel" to 2000.0, "mat" to 10000.0), b.eski); assertEquals(mapOf<String?, Double>("chel" to 1600.0, "mat" to 8000.0, null to 100.0), b.joriy)
        assertEquals(mapOf<String?, Double>("chel" to 400.0, "mat" to 2000.0), b.kesilgan); assertEquals(mapOf<String?, Double>(null to 100.0), b.oshgan)
        assertEquals(mapOf<String?, Double>("chel" to 300.0, "mat" to 1500.0), b.dava)
        // Every cut adds up to the sum shown beside it.
        listOf(b.eski to n.jami.eski, b.joriy to n.jami.joriy, b.kesilgan to n.jami.kesilgan, b.oshgan to n.jami.oshgan, b.dava to n.jami.dava, b.farq to n.farq)
            .forEach { (kesim, summa) -> assertEquals(summa, kesim.values.sum(), 0.001) }
        assertEquals(b.kesilgan, n.bolimlar.first { it.kesilgan > 0 }.kesim.kesilgan)
    }

    @Test fun claim_volume_and_sum_repeat_the_site_example() {
        assertEquals(15.0, VersiyaHisob.davaHajm(m("kamaygan", "qisman", 100.0, 80.0, 95.0))); assertEquals(20.0, VersiyaHisob.davaHajm(m("kamaygan", "qurilgan", 100.0, 80.0)))
        assertEquals(null, VersiyaHisob.davaHajm(m("kamaygan", "qurilmagan", 100.0, 80.0))); assertEquals(0.0, VersiyaHisob.davaHajm(m("kamaygan", "qisman", 100.0, 80.0, 70.0)))
        assertEquals(null, VersiyaHisob.davaHajm(m("kamaygan", "qurilgan", 100.0, null))); assertEquals(null, VersiyaHisob.davaHajm(m("noaniq", "qurilgan", 100.0, 80.0, birlikFarq = true)))
        assertEquals(100.0, VersiyaHisob.davaHajm(m("ochirilgan", "qurilgan", 100.0, null))); assertEquals(40.0, VersiyaHisob.davaHajm(m("almashtirilgan", "qisman", 100.0, 80.0, 40.0)))
        assertTrue(VersiyaHisob.qarorKerak(m("kamaygan", "kutilmoqda", 100.0, 80.0))); assertTrue(!VersiyaHisob.qarorKerak(m("oshgan", "kutilmoqda", 100.0, 80.0)))
        assertTrue(!VersiyaHisob.qarorKerak(m("noaniq", "kutilmoqda", 5.0, 10.0))); assertTrue(VersiyaHisob.qarorKerak(m("noaniq", "kutilmoqda", 5.0, 10.0, birlikFarq = true)))
        val k = mapOf("M" to 10.0)
        val e = VersiyaHisob.pul("M", 100.0, emptyList(), k)
        val p = VersiyaHisob.qatorPul(m("kamaygan", "qisman", 100.0, 80.0, 95.0), e, VersiyaHisob.pul("M", 80.0, emptyList(), k))
        assertEquals(-200.0, p.farq); assertEquals(150.0, p.dava)
        val o = VersiyaHisob.qatorPul(m("ochirilgan", "qurilgan", 100.0, null), e, null)
        assertEquals(-1000.0, o.farq); assertEquals(1000.0, o.dava)
        // hisob-signed.test.ts
        assertEquals(-20.0, VersiyaHisob.qatorPul(m("ochirilgan", "qurilgan", -2.0, null), VersiyaHisob.pul("M", -2.0, emptyList(), k), null).dava)
        assertEquals(null, VersiyaHisob.qatorPul(m("ochirilgan", "qurilgan", 2.0, null), VersiyaHisob.pul("X", 2.0, emptyList(), k), null).dava)
        assertEquals(null, VersiyaHisob.qatorPul(m("ochirilgan", "qisman", 0.0, null, 1.0), VersiyaHisob.pul("M", 0.0, emptyList(), k), null).dava)
        assertEquals(20.0, VersiyaHisob.qatorPul(m("oshgan", "qurilgan", -2.0, -3.0), VersiyaHisob.pul("M", -2.0, emptyList(), k), VersiyaHisob.pul("M", -3.0, emptyList(), mapOf("M" to 20.0))).dava)
    }

    @Test fun one_comparison_from_the_server_answers() = runBlocking {
        val n = (VersiyaApi(tr(), 7).farq(10, v9) as KOut.Ok).v
        val a = n.qatorlar.first { it.moslik.id == 1L }
        assertEquals(12000.0, a.eskiSumma); assertEquals(9600.0, a.joriySumma); assertEquals(-2400.0, a.farq); assertEquals(1800.0, a.dava); assertEquals("01-01 СИНТЕТИКА", a.bolim)
        val yoq = n.qatorlar.first { it.moslik.id == 2L }
        assertEquals(null, yoq.eskiSumma); assertEquals(null, yoq.farq); assertTrue(yoq.narxToliqEmas); assertTrue(yoq.kerak)
        val yangi = n.qatorlar.first { it.moslik.id == 3L }
        assertEquals(100.0, yangi.farq); assertEquals("ПЛИТКА", yangi.nom)
        assertEquals(2400.0, n.jami.kesilgan); assertEquals(100.0, n.jami.oshgan); assertEquals(1, n.jami.narxsiz); assertEquals(1, n.eskiChiqarildi)
    }

    /** faollashtirish-farq.test.ts: old rows with their own prices against the active ones. */
    @Test fun activated_version_repeats_the_site_example() {
        fun r(id: Long, ota: Long?, tur: String, hajm: Double?, narx: Double?, summa: Double?) = VQator(id, ota, tur, null, null, null, hajm, narx, summa, null)
        val eski = listOf(r(1, null, "rz", null, null, 1500.0), r(2, 1, "bl", 10.0, null, 1000.0), r(3, 2, "rs", 10.0, 100.0, 1000.0), r(4, 1, "bl", 5.0, null, 500.0), r(5, 4, "rs", 5.0, 100.0, 500.0), r(6, 4, "rs", 2.0, null, null))
        val yangi = listOf(r(11, null, "rz", null, null, 1100.0), r(12, 11, "bl", 8.0, null, 800.0), r(13, 12, "rs", 8.0, 100.0, 800.0), r(14, 11, "bl", 3.0, null, 300.0), r(15, 14, "rs", 3.0, 100.0, 300.0))
        fun p(id: Long, qator: Long, nom: String, hajm: Double) = VPoz(id, id, null, "ЭСКИ", "РАЗДЕЛ", null, "E", nom, "М3", hajm, eskiQatorId = qator)
        val mos = listOf(
            m("kamaygan", "kutilmoqda", 10.0, 8.0, id = 1, poz = 101, qator = 12), m("ochirilgan", "kutilmoqda", 5.0, null, id = 2, poz = 102),
            m("yangi", "kutilmoqda", null, 3.0, id = 3, qator = 14, nom = "ИШ УЧ"),
        )
        val n = VersiyaHisob.faollashtirish(listOf(p(101, 2, "ИШ БИР", 10.0), p(102, 4, "ИШ ИККИ", 5.0)), mos, eski, yangi)
        assertEquals(1500.0, n.jami.eski); assertEquals(1100.0, n.jami.joriy); assertEquals(-400.0, n.farq); assertEquals(1, n.jami.narxsiz)
        val x = n.qatorlar.associateBy { it.moslik.id }
        assertEquals(listOf(10.0, 100.0, 1000.0, 8.0, 100.0, 800.0, -200.0), x.getValue(1).let { listOf(it.eskiHajm, it.eskiNarx, it.eskiSumma, it.joriyHajm, it.joriyNarx, it.joriySumma, it.farq) })
        assertEquals(-500.0, x.getValue(2).farq); assertEquals(300.0, x.getValue(3).farq); assertEquals("ИШ УЧ", x.getValue(3).nom); assertEquals(null, x.getValue(3).eskiSumma)
        val nomalum = VersiyaHisob.faollashtirish(listOf(p(101, 2, "ИШ БИР", 10.0)), mos.take(1), eski, yangi.map { if (it.id == 12L) it.copy(summa = null) else it })
        assertEquals(null, nomalum.qatorlar.single().farq)
    }

    @Test fun screen_is_drawn() {
        moliyaRasm("versiya") { keng -> VersiyaEkran(moliyaCtx(tr(), keng) { k -> AUstamali(k.values.sum() * 1.2, taxminiy = null in k) }) }
        moliyaRasm("versiya-ustamasiz") { keng -> VersiyaEkran(moliyaCtx(tr(), keng)) }
    }
}
