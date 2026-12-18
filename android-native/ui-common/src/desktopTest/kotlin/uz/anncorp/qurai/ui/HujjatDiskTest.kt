package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive
import uz.anncorp.qurai.ui.hujjat.DiskJoy
import uz.anncorp.qurai.ui.hujjat.HujjatDisk
import uz.anncorp.qurai.ui.hujjat.HujjatNatija
import uz.anncorp.qurai.ui.hujjat.HujjatPlatforma
import uz.anncorp.qurai.ui.hujjat.HujjatSaqlash
import uz.anncorp.qurai.ui.hujjat.HujjatToken
import uz.anncorp.qurai.ui.hujjat.HujjatXlsx
import uz.anncorp.qurai.ui.hujjat.ddmmyyyy
import uz.anncorp.qurai.ui.hujjat.faylQismi
import uz.anncorp.qurai.ui.hujjat.hujjatFaylNomi
import uz.anncorp.qurai.ui.hujjat.nullJami
import uz.anncorp.qurai.ui.hujjat.yaxlit2Sayt
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Disk identity (key/name) as the site's disk-joy/disk-hujjat, the Disk save step of the token flow, and the small site helpers the native documents rely on. */
class HujjatDiskTest {
    @Test fun slugAndKeysFollowTheSite() {
        assertEquals("q-1-ўзбек-тест", DiskJoy.slug("  Q-1 / Ўзбек  тест!! "))
        assertEquals("01-11-2026", DiskJoy.slug("01.11.2026"))
        assertEquals(60, DiskJoy.slug("a".repeat(100)).length)
        assertEquals("esf:21:2026-11:77", DiskJoy.kalit("esf", 21, 8, "2026-11", 77))
        assertEquals("kompaniya_zakazchik_hisobot:k8:-", DiskJoy.kalit("kompaniya_zakazchik_hisobot", null, 8, null))
    }

    @Test fun diskJoyCompanyLevelAndObjectLevel() {
        val z = DiskJoy.yarat("zakazchik_hisobot", 8, "f.xlsx", oy = "2026-11-11")
        assertEquals("kompaniya_zakazchik_hisobot", z.turi); assertEquals("2026-11", z.davr)
        assertEquals("kompaniya_zakazchik_hisobot:k8:2026-11", z.manba.kalit); assertEquals("Buyurtmachi hisoboti — 2026-11", z.manba.nom)
        assertNull(z.obyektId)
        val o = DiskJoy.yarat("esf", 8, "f.xlsx", obyektId = 21, obyekt = "Bog‘", oy = "2026-11")
        assertEquals("esf", o.turi); assertEquals(21L, o.obyektId); assertEquals("esf:21:2026-11", o.manba.kalit); assertEquals("ESF (Forma 3) — Bog‘ — 2026-11", o.manba.nom)
        assertEquals(40, DiskJoy.yarat("x".repeat(60), 1, "f").turi.length)
        // a month-less date is not a month
        assertNull(DiskJoy.yarat("tekshiruv_jurnal", 8, "f", oy = "30.11.2026").davr)
    }

    // ------------------------------------------------------------------ token flow + disk
    private class Tr(val charge: KRes) : KTransport {
        val amallar = mutableListOf<String>()
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes {
            val a = body?.get("amal")?.jsonPrimitive?.content ?: body?.get("soro")?.jsonPrimitive?.content ?: ""
            amallar.add(a)
            return when (a) { "token_sarfla_v1" -> charge; else -> KRes(200, JsonObject(mapOf("ok" to JsonPrimitive(true)))) }
        }
    }
    private class Pl(val saqlash: HujjatSaqlash = HujjatSaqlash.Saqlandi, val disk: Boolean = true, val diskXato: Boolean = false) : HujjatPlatforma {
        val tartib = mutableListOf<String>(); var diskBytes: ByteArray? = null
        override suspend fun xlsxYasa(tavsif: JsonObject) = HujjatXlsx(byteArrayOf(1, 2, 3), 5, "abc123")
        override suspend fun saqla(faylNomi: String, bytes: ByteArray): HujjatSaqlash { tartib.add("saqla"); return saqlash }
        override suspend fun diskkaSaqla(disk: HujjatDisk, bytes: ByteArray): Boolean { tartib.add("disk"); diskBytes = bytes; if (diskXato) error("net"); return this.disk }
    }
    private fun res(s: String, status: Int = 200) = KRes(status, Json.parseToJsonElement(s))
    private val okCharge = res("""{"ok":true,"sarflandi":3,"balans":47}""")
    private val disk = DiskJoy.yarat("tender_bayonnoma", 9, "f.xlsx", qism = 77, qismNom = "№")

    private fun tayyor(tr: Tr, pl: Pl, d: HujjatDisk? = disk) = runBlocking { HujjatToken(tr, 9) { "op" }.tayyorla(pl, JsonObject(emptyMap()), "TENDER_BAYONNOMA", "sabab", "f.xlsx", d) }

    @Test fun diskSaveHappensOnlyAfterChargeAndFileSave() = runBlocking {
        val tr = Tr(okCharge); val pl = Pl()
        val r = HujjatToken(tr, 9) { "op" }.bajar(tayyor(tr, pl)) { pl.saqla("f.xlsx", it.bytes) }
        assertIs<HujjatNatija.Berildi>(r); assertEquals(true, r.disk)
        assertEquals(listOf("saqla", "disk"), pl.tartib)
        assertEquals(listOf("token_sarfla_v1", "token_yakunla_v1"), tr.amallar.filter { it.startsWith("token_") && it != "token_holat_v1" })
        assertEquals(listOf<Byte>(1, 2, 3), pl.diskBytes!!.toList())
    }

    @Test fun diskFailureNeverBlocksOrRefunds() = runBlocking {
        for (pl in listOf(Pl(disk = false), Pl(diskXato = true))) {
            val tr = Tr(okCharge)
            val r = HujjatToken(tr, 9) { "op" }.bajar(tayyor(tr, pl)) { pl.saqla("f.xlsx", it.bytes) }
            assertIs<HujjatNatija.Berildi>(r); assertEquals(false, r.disk)     // the UI shows the site's warning text
            assertFalse(tr.amallar.contains("token_qaytar_v1"))
        }
    }

    @Test fun noDiskRequestedMeansNoDiskCallAndNoDiskStatus() = runBlocking {
        val tr = Tr(okCharge); val pl = Pl()
        val r = HujjatToken(tr, 9) { "op" }.bajar(tayyor(tr, pl, null)) { pl.saqla("f.xlsx", it.bytes) }
        assertIs<HujjatNatija.Berildi>(r); assertNull(r.disk); assertEquals(listOf("saqla"), pl.tartib)
    }

    @Test fun noDiskWhenChargeFailsOrSaveIsCancelled() = runBlocking {
        val tr = Tr(res("""{"ok":false,"code":"TOKEN_YETMAYDI","kerak":8,"balans":2}""", 402)); val pl = Pl()
        assertIs<HujjatNatija.Xato>(HujjatToken(tr, 9) { "op" }.bajar(tayyor(tr, pl)) { pl.saqla("f.xlsx", it.bytes) })
        assertTrue(pl.tartib.isEmpty())
        val tr2 = Tr(okCharge); val pl2 = Pl(HujjatSaqlash.Bekor)
        assertIs<HujjatNatija.Bekor>(HujjatToken(tr2, 9) { "op" }.bajar(tayyor(tr2, pl2)) { pl2.saqla("f.xlsx", it.bytes) })
        assertEquals(listOf("saqla"), pl2.tartib)
        assertTrue(tr2.amallar.contains("token_qaytar_v1"))
    }

    // ------------------------------------------------------------------ site helpers
    @Test fun yaxlitMatchesTheSitesYaxlit2() {
        // vectors from node: yaxlit2([1.005, 2.675, 0.1+0.2, 1234.565, -0.004, -1.005, 1e-7, 99999999.995, 10.075])
        val got = listOf(1.005, 2.675, 0.1 + 0.2, 1234.565, -0.004, -1.005, 1e-7, 99999999.995, 10.075).map { yaxlit2Sayt(it) }
        assertEquals(listOf(1.01, 2.68, 0.3, 1234.57, 0.0, -1.01, 0.0, 100000000.0, 10.08), got)
    }

    @Test fun nullJamiIsNullWhenEverythingIsUnknown() {
        assertNull(nullJami(listOf(null, null)).summa); assertEquals(2, nullJami(listOf(null, null)).nomalum)
        assertEquals(0.3, nullJami(listOf(0.1, 0.2, null)).summa); assertEquals(1, nullJami(listOf(0.1, 0.2, null)).nomalum)
    }

    @Test fun fileNameHelpers() {
        assertEquals("12.11.2026", ddmmyyyy("2026-11-12T08:00:00Z")); assertNull(ddmmyyyy(null)); assertNull(ddmmyyyy(""))
        assertEquals("TEXNADZOR_ZHURNAL_PROVEROK_01.11.2026 - 30.11.2026.xlsx", hujjatFaylNomi("ZHURNAL_PROVEROK", obyekt = "TEXNADZOR", davr = "01.11.2026 - 30.11.2026"))
        assertEquals("a_b.xlsx", hujjatFaylNomi("a?b", davr = null))
        assertEquals("ДОКУМЕНТ.xlsx", hujjatFaylNomi(""))
        assertEquals("a b", faylQismi("  a   b  ")); assertEquals("a_b", faylQismi("a\tb"))   // sayt: boshqaruv belgisi `_`, so'ng bo'shliqlar bitta
    }
}
