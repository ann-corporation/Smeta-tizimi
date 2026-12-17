package uz.anncorp.smeta.core.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Contract of the Svod (shartnoma svodi) and Xodim (kadrlar) native screens: the site's /api/sb reads and the one write. */
class SvodXodimTest {
    private fun j(s: String) = Json.parseToJsonElement(s)

    // ---------- Svod ----------
    private val liniya = j("""{"ok":true,"natija":{"ok":true,
      "loyihalar":[{"id":1,"nom":"Bog'"},{"id":2,"nom":"Ombor"}],
      "shartnomalar":[
        {"id":10,"loyiha_id":1,"raqam":"A-1","nom":"Bosh","turi":"Bosh shartnoma","asosiy":true,"holat":"faol","summa_bez_nds":100,"nds":12,"jami_nds_bilan":112,"tomonlar":[{"rol":"Buyurtmachi","nom":"MCHJ Zakaz","inn":"123"}],"obyektlar":[5]},
        {"id":11,"loyiha_id":1,"raqam":"S-2","nom":null,"turi":"Subpudrat","asosiy":false,"holat":"faol","summa_bez_nds":null,"nds":null,"jami_nds_bilan":null,"tomonlar":[],"obyektlar":[]},
        {"id":12,"loyiha_id":null,"raqam":"X-3","asosiy":true,"obyektlar":[]}],
      "obyektlar":[{"id":5,"nom":"Bog' 1","loyiha_id":1,"asosiy_shartnoma_id":10},{"id":6,"nom":"Bog' 2","loyiha_id":1,"asosiy_shartnoma_id":null}]}}""")

    @Test fun liniyaParsesAndGroupsByProject() {
        val l = parseLiniya(liniya)!!
        assertEquals(3, l.shartnomalar.size)
        assertNull(l.shartnomalar[1].jamiNdsBilan)
        val d = liniyaDaraxt(l)
        assertEquals(listOf("Bog'", "Ombor", "Loyihasiz shartnomalar"), d.map { it.nom })
        assertEquals(listOf(10L), d[0].asosiy.map { it.id }); assertEquals(listOf(11L), d[0].qoshimcha.map { it.id })
        assertEquals(2, d[0].obyektSoni); assertTrue(d[1].shartnomalar.isEmpty())
        assertEquals(listOf(12L), d[2].asosiy.map { it.id })
        assertEquals(listOf(6L), shartnomasizObyektlar(l).map { it.id })
    }

    @Test fun wrongShapesAreNullNeverThrow() {
        assertNull(parseLiniya(null)); assertNull(parseLiniya(j("""{"ok":false}"""))); assertNull(parseLiniya(j("""{"ok":true,"natija":{"ok":false}}""")))
        assertNull(parseSvod(j("""{"ok":true,"natija":{"x":1}}""")))
        assertNull(parseXodimlar(j("""{"ok":true,"natija":{"xodimlar":"x"}}""")))
    }

    private val svod = parseSvod(j("""{"ok":true,"natija":{"ok":true,"shartnomalar":[
      {"id":10,"raqam":"A-1","jami_nds_bilan":112,
       "ds":[{"id":1,"raqam":"DS-1","sana":"2026-03-01","jami_nds_bilan":150},{"id":2,"raqam":"DS-2","sana":"2026-05-01","jami_nds_bilan":170},{"id":3,"raqam":"DS-0","sana":"2026-01-01","jami_nds_bilan":120}],
       "f2":[{"akt_id":7,"obyekt_id":5,"oy":"2026-06-30","raqam":"1","hujjat_jami":null}],
       "f3":[{"id":4,"manba":"sotuv","raqam":"3","sotuv_sana":"2026-07-01","sotuv_summa":90,"holat":"tayyor"},{"id":5,"manba":"f2","sotuv_sana":null,"sotuv_summa":null,"holat":"qoralama"}],
       "tolovlar":[{"id":9,"sana":"2026-07-02","summa":40,"tur":"avans","izoh":null}]},
      {"id":11,"raqam":"S-2","jami_nds_bilan":null,"ds":[],"f2":[],"f3":[],"tolovlar":[]}]}}"""))!!

    @Test fun currentSumPicksLatestDsThenContractThenUnknown() {
        val a = joriySumma(112.0, svod[10])
        assertEquals(170.0, a.summa!!, 0.0); assertEquals(SummaManba.DS, a.manba); assertEquals("DS-2", a.dsRaqam)
        val b = joriySumma(null, svod[11])
        assertNull(b.summa); assertEquals(SummaManba.NOMALUM, b.manba)          // unknown is a dash, not 0
        val c = joriySumma(55.0, null)                                          // svod unreadable -> the list's own sum
        assertEquals(55.0, c.summa!!, 0.0); assertEquals(SummaManba.SHARTNOMA, c.manba)
    }

    @Test fun svodKeepsServerRowsAsTheyAre() {
        assertNull(svod[10]!!.f2.single().hujjatJami)
        assertEquals(listOf(4L), sotuvF3lar(svod[10]!!).map { it.id })          // only dated sales with a sum
    }

    @Test fun rowsJoinDebtByContractId() {
        val l = parseLiniya(liniya)!!
        val debts = listOf(DebtLine(10, "A-1", null, "MCHJ Zakaz", 112.0, 90.0, 40.0, 50.0, null, emptyList()))
        val q = svodQatorlar(l, svod, debts)
        assertEquals(50.0, q[10]!!.qarz!!.debt!!, 0.0); assertNull(q[11]!!.qarz); assertEquals(170.0, q[10]!!.joriy.summa!!, 0.0)
    }

    @Test fun searchFindsByPartyAndObject() {
        val l = parseLiniya(liniya)!!
        val d = liniyaDaraxt(l)
        assertEquals(listOf(10L), filterSvod(d, l, "zakaz").flatMap { it.shartnomalar }.map { it.id })
        assertEquals(listOf(10L), filterSvod(d, l, "BOG' 1").flatMap { it.shartnomalar }.map { it.id })
        assertEquals(d, filterSvod(d, l, "  "))
    }

    // ---------- Xodim ----------
    private val xodimBody = j("""{"ok":true,"natija":{"ok":true,"maosh_yopiq":false,"pii_yopiq":true,
      "xodimlar":[
        {"kadr_id":3,"ism":"Aliyev Vali","lavozim":"Usta","holat":"faol","foydalanuvchi_id":null,"hr_bor":true,"rol":"usta","grafik":6,"baza_turi":"kunlik","baza_summa":250000,"sxema_id":2,"qabul_sana":"2026-01-05","bosh_sana":null,"versiya":4,
         "obyektlar":[{"obyekt_id":5,"obyekt":"Bog' 1","ulush_foiz":50,"rol":null,"dan":null,"gacha":null}],"pii":null},
        {"kadr_id":4,"ism":"Karimov","lavozim":null,"holat":null,"hr_bor":false,"rol":null,"grafik":null,"baza_turi":null,"baza_summa":null,"obyektlar":[]}],
      "sxemalar":[{"id":2,"nom":"Standart","faol":true}],"obyektlar":[{"id":5,"nom":"Bog' 1"}]}}""")

    @Test fun xodimParsesAndKeepsUnknownNull() {
        val r = parseXodimlar(xodimBody)!!
        assertFalse(r.maoshYopiq); assertTrue(r.piiYopiq)
        assertEquals(2, r.xodimlar.size)
        val a = r.xodimlar[0]
        assertEquals(250000.0, a.bazaSumma!!, 0.0); assertEquals(6, a.grafik); assertEquals(50.0, a.obyektlar.single().ulushFoiz!!, 0.0)
        val b = r.xodimlar[1]
        assertNull(b.bazaSumma); assertNull(b.grafik); assertFalse(b.hrBor)           // unknown stays null (not 0 / not 5)
        assertEquals("Usta", xodimRolNomi("usta")); assertEquals("—", xodimRolNomi(null))
        assertEquals(listOf("Aliyev Vali"), filterXodim(r.xodimlar, "ALIYEV").map { it.ism })
        assertEquals(2, filterXodim(r.xodimlar, "").size)
    }

    @Test fun defaultWageKindFollowsTheSite() {
        assertEquals("donabay", xodimBazaSukut("ishchi")); assertEquals("donabay", xodimBazaSukut("brigadir")); assertEquals("oylik", xodimBazaSukut("prorab")); assertEquals("oylik", xodimBazaSukut("pto"))
    }

    @Test fun amountParsing() {
        assertEquals(1500000.0, parseXodimSumma("1 500 000")!!, 0.0); assertEquals(1500.5, parseXodimSumma("1500,5")!!, 0.0)
        assertNull(parseXodimSumma("")); assertNull(parseXodimSumma("abc"))
    }

    @Test fun newEmployeePayloadMatchesTheSiteWrite() {
        val f = XodimForma.yangi().copy(ism = " Yangi Xodim ", lavozim = "Usta", rol = "usta", bazaTuri = "kunlik", bazaSumma = "200 000", telefon = "+998901112233")
        assertTrue(f.toldirilgan); assertTrue(f.yangi)
        val p = xodimSaqlaPayload(7, f, maoshYopiq = false, piiYopiq = false, operationId = "op-1")
        assertEquals("hr_xodim_saqla_v1", p["amal"]!!.jsonPrimitive().content)
        assertTrue(p["kadr_id"] is kotlinx.serialization.json.JsonNull); assertTrue(p["kutilgan_versiya"] is kotlinx.serialization.json.JsonNull)
        val profil = p["profil"]!!.jsonObject
        assertEquals("Yangi Xodim", profil["ism"]!!.jsonPrimitive().content); assertEquals(200000.0, profil["baza_summa"]!!.jsonPrimitive().content.toDouble(), 0.0)
        assertEquals("+998901112233", p["pii"]!!.jsonObject["telefon"]!!.jsonPrimitive().content); assertTrue(p["pii"]!!.jsonObject["pinfl"] is kotlinx.serialization.json.JsonNull)
        assertEquals("op-1", p["operation_id"]!!.jsonPrimitive().content); assertEquals(0, p["obyektlar"]!!.jsonArray.size)
    }

    @Test fun hiddenWageAndPiiAreNotSent() {
        val ex = parseXodimlar(xodimBody)!!.xodimlar[0]
        val f = XodimForma.of(ex)
        assertEquals(4, f.versiya); assertEquals("250000", f.bazaSumma); assertEquals(1, f.obyektlar.size)
        val p = xodimSaqlaPayload(7, f, maoshYopiq = true, piiYopiq = true, operationId = "op-2")
        assertFalse(p["profil"]!!.jsonObject.containsKey("baza_summa"))
        assertTrue(p["pii"] is kotlinx.serialization.json.JsonNull)
        assertEquals(4, p["kutilgan_versiya"]!!.jsonPrimitive().content.toInt()); assertEquals(3, p["kadr_id"]!!.jsonPrimitive().content.toInt())
        assertEquals(5, p["obyektlar"]!!.jsonArray[0].jsonObject["obyekt_id"]!!.jsonPrimitive().content.toInt())
    }

    @Test fun writeResultAndErrors() {
        assertEquals(XodimYozNatija.Saqlandi(9), xodimYozNatija(ApiResult(200, j("""{"ok":true,"kadr_id":9}"""))))
        assertEquals(XodimYozNatija.Xato(null, true), xodimYozNatija(ApiResult(0, null)))
        val e = xodimYozNatija(ApiResult(200, j("""{"ok":false,"code":"STALE_VERSION"}""")))
        assertTrue(e is XodimYozNatija.Xato)
        assertTrue(xodimXatoMatni("STALE_VERSION").contains("o'zgargan"))
        assertTrue(xodimXatoMatni(null, true).contains("onlayn"))
        assertNotNull(xodimXatoMatni("PERMISSION_DENIED"))
    }

    private fun kotlinx.serialization.json.JsonElement.jsonPrimitive(): JsonPrimitive = this as JsonPrimitive
}
