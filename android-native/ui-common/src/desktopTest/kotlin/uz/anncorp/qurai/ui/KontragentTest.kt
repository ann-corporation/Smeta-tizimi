package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import org.junit.Test
import uz.anncorp.qurai.ui.asbob.KgForma
import uz.anncorp.qurai.ui.asbob.KontragentApi
import uz.anncorp.qurai.ui.asbob.KontragentEkran
import uz.anncorp.qurai.ui.kompaniya.KOut
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** «Kontragentlar»: every request pinned against the server sources; synthetic companies only. */
class KontragentTest {
    private val royxat = """{"ok":true,"qatorlar":[
        {"id":1,"kompaniya_id":7,"inn":"123456789","nom":"Sinov MChJ","rahbar":"Sinov Rahbar","manzil":"Sinov ko‘chasi 1","mfo":"00000","hisob_raqam":null,"qqs_tolovchi":true,"mavqe":"taminotchi","versiya":1},
        {"id":2,"kompaniya_id":7,"inn":null,"nom":"Boshqa sinov","rahbar":null,"manzil":null,"mfo":null,"hisob_raqam":null,"qqs_tolovchi":null,"mavqe":null,"versiya":1}]}"""
    private val aloqalar = """{"ok":true,"natija":[{"id":5,"holat":"faol","turi":"shartnoma","men_taklif_qildim":true,"men_rol":"pudratchi","qarshi_rol":"bosh_pudratchi","qarshi_kompaniya_id":12,"qarshi_nom":"Sinov Buyurtmachi",
        "qarshi_inn":"987654321","kod_kutilmoqda":false,"taklif_vaqti":"2026-11-01T10:00:00Z","javob_vaqti":"2026-11-02T10:00:00Z","berilgan_grant_soni":3,"olingan_grant_soni":0,"kelgan_ochiq_taqdim":1,"yuborilgan_ochiq_taqdim":2},
        {"id":6,"holat":"taklif","men_taklif_qildim":false,"qarshi_nom":"Yangi sinov","kod_kutilmoqda":false}]}"""

    private fun tr() = MoliyaTr { path, b -> if ("aloqalar" in path) aloqalar else if ("kontragent_saqla" in b.toString()) """{"ok":true,"id":3}""" else royxat }

    @Test fun every_argument_matches_the_server() = runBlocking {
        val tr = tr()
        val a = KontragentApi(tr, 7)
        a.royxat(); a.aloqalar()
        a.saqla(KgForma("123456789", " Sinov MChJ ", "R", "M", "00000", "20208000", true, "taminotchi")); a.saqla(KgForma(nom = "Boshqa"))
        assertEquals(
            listOf(
                """POST /api/sb {"jadval":"t2_kontragent_royxat","filtr":"kompaniya_id=eq.7","tartib":"nom.asc","limit":1000}""",
                "GET /api/tomon?bolim=aloqalar&kompaniya_id=7",
                """POST /api/sb-yoz {"amal":"kontragent_saqla","kompaniya_id":7,"inn":"123456789","nom":"Sinov MChJ","rahbar":"R","manzil":"M","mfo":"00000","hisob_raqam":"20208000","qqs_tolovchi":true,"mavqe":"taminotchi"}""",
                """POST /api/sb-yoz {"amal":"kontragent_saqla","kompaniya_id":7,"nom":"Boshqa","rahbar":"","manzil":"","mfo":"","hisob_raqam":"","qqs_tolovchi":false,"mavqe":"subpudratchi"}""",
            ),
            tr.calls,
        )
        val bff = moliyaRepo("frontend/functions/api/mobil/bff.ts")
        assertTrue("'/api/sb-yoz': { POST: writePost }" in bff); assertTrue("'aloqalar'" in bff.substringAfter("MOBIL_TOMON_OQISH").substringBefore("]);"))
        assertTrue("'t2_kontragent_royxat'" in moliyaRepo("frontend/functions/api/sb.ts"))
        val yoz = moliyaRepo("frontend/functions/api/sb-yoz.ts")
        assertTrue("kontragent_saqla: { rpc: 't2_kontragent_saqla' }" in yoz)
        val qism = yoz.substringAfter("} else if (amal === 'kontragent_saqla') {").substringBefore("} else if")
        a.saqlaBody(KgForma("123456789", "x")).keys.filter { it != "amal" }.forEach { assertTrue("so.$it" in qism, it) }
        // The roles offered here are the ones the server keeps; any other would be dropped silently.
        listOf("buyurtmachi", "pudratchi", "subpudratchi", "loyihachi", "taminotchi", "laboratoriya").forEach { assertTrue("'$it'" in qism, it) }
    }

    @Test fun unknown_stays_unknown_and_a_typed_value_is_never_overwritten() = runBlocking {
        val x = (KontragentApi(tr(), 7).royxat() as KOut.Ok).v
        assertEquals(null, x[1].qqs); assertEquals(null, x[1].mavqe); assertEquals(null, x[0].hisobRaqam)
        // Editing a record whose role and QQS are not stated keeps them unstated.
        val f = KontragentApi.forma(x[1])
        assertEquals(null, f.qqs); assertEquals("", f.mavqe)
        val t = KontragentApi.toldir(KgForma("123456789", nom = "O‘zim yozdim"), x[0])
        assertEquals("O‘zim yozdim", t.nom); assertEquals("Sinov Rahbar", t.rahbar); assertEquals("", t.hisobRaqam)
        assertTrue(KgForma().innYaroqli); assertTrue(!KgForma("12345").innYaroqli)
        val a = (KontragentApi(tr(), 7).aloqalar() as KOut.Ok).v
        assertEquals(3L, a[0].bergan); assertEquals(null, a[1].bergan)
    }

    @Test fun screen_is_drawn() {
        moliyaRasm("kontragent") { keng -> KontragentEkran(moliyaCtx(tr(), keng)) }
    }
}
