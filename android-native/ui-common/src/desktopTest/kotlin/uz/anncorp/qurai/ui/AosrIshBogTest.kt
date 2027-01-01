package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import uz.anncorp.qurai.ui.aosr.*
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** A new act is not saved silently without an estimate work (the rule of the site, TestAosr.ishsiz.test.tsx), and a bad network makes neither a second act nor a lost link. */
class AosrIshBogTest {
    /** Behaves like the server: an operation id makes one act; the version moves with every edit; a link can be repeated. */
    private class Server : KTransport {
        class Akt(var nom: String, var versiya: Int = 1, val ishlar: MutableSet<Long> = LinkedHashSet())
        val aktlar = LinkedHashMap<Long, Akt>(); private val oplar = HashMap<String, Long>(); val amallar = ArrayList<String>()
        /** What the network does with the next calls: null = works, false = the request never arrives, true = it arrives, the answer is lost. */
        val uzilish = ArrayDeque<Boolean?>()
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes {
            val u = if (uzilish.isEmpty()) null else uzilish.removeFirst()
            if (u == false) return KRes(0, null)
            val j = bajar(body!!)
            return if (u == true) KRes(0, null) else KRes(200, Json.parseToJsonElement(j))
        }
        private fun JsonObject.s(k: String) = (this[k] as? JsonPrimitive)?.content
        private fun bajar(b: JsonObject): String {
            if (b.s("jadval") != null) return """{"ok":true,"qatorlar":[${aktlar.entries.joinToString(",") { (id, a) -> """{"id":$id,"versiya":${a.versiya},"ish_nomi":"${a.nom}","boglangan_ish_soni":${a.ishlar.size}}""" }}]}"""
            amallar += b.s("amal")!!
            return when (b.s("amal")) {
                "aosr_yoz_v2" -> {
                    val nom = b["malumot"]!!.jsonObject.s("ish_nomi")!!; val id = b.s("id")?.toLong()
                    if (id != null) {
                        val a = aktlar.getValue(id)
                        if (b.s("kutilgan_versiya")?.toInt() != a.versiya) """{"ok":false,"sabab":"versiya","bordagi_versiya":${a.versiya}}"""
                        else { a.nom = nom; a.versiya++; """{"ok":true,"id":$id,"versiya":${a.versiya},"takror":false}""" }
                    } else {
                        val op = b.s("operation_id")!!; val bor = oplar[op]
                        if (bor != null) """{"ok":true,"id":$bor,"takror":true}"""
                        else { val y = 80L + aktlar.size; aktlar[y] = Akt(nom); oplar[op] = y; """{"ok":true,"id":$y,"versiya":1,"takror":false}""" }
                    }
                }
                "aosr_bog_saqla" -> { b["aosr_ids"]!!.jsonArray.forEach { a -> aktlar.getValue((a as JsonPrimitive).content.toLong()).ishlar += b["qator_ids"]!!.jsonArray.map { (it as JsonPrimitive).content.toLong() } }; """{"ok":true}""" }
                else -> error("kutilmagan amal")
            }
        }
    }
    private val server = Server()
    private var son = 0
    private val api = AosrApi(server, 7) { "op-${++son}" }
    private val f = AosrForma(raqam = "5", ishNomi = "Montaj")
    private fun ish(id: Long, nom: String, kat: String? = null) = AosrIsh(id, nom, "K$id", "m3", kat, 7.0, true, false, null)
    private fun akt(ishSoni: Int?, holat: String = "yangi") = parseAkt(Json.parseToJsonElement("""{"id":71,"raqam":"71","holat":"$holat","ish_nomi":"Eski","boglangan_ish_soni":$ishSoni}""").jsonObject)!!

    @Test fun a_new_act_without_a_work_is_asked_first_an_existing_one_never() {
        assertTrue(aosrIshSoraladi(f, emptySet(), false))
        assertFalse(aosrIshSoraladi(f, setOf(1), false)); assertFalse(aosrIshSoraladi(f, emptySet(), true))
        assertFalse(aosrIshSoraladi(f.copy(id = 71, versiya = 1), emptySet(), false))
    }

    @Test fun ticks_survive_a_reread_and_a_failed_read() {
        val l = listOf(ish(1, "Kolonna"), ish(2, "Plita"), ish(3, "Sement", "МАТ"))
        assertEquals(setOf(1L, 2L), aosrBelgiSaqla(setOf(1, 2, 9), KOut.Ok(l)))
        assertEquals(setOf(1L, 9L), aosrBelgiSaqla(setOf(1, 9), KOut.Fail(KFail.OFFLINE))); assertEquals(setOf(1L), aosrBelgiSaqla(setOf(1), null))
        assertEquals(listOf(2L), aosrFormaIshlari(l, setOf(1), "").map { it.qatorId }); assertEquals(listOf(1L), aosrFormaIshlari(l, emptySet(), "k1").map { it.qatorId })
    }

    @Test fun saved_act_is_linked_to_the_ticked_works() = runBlocking {
        assertEquals(AosrSaqlandi.Bogli(80), AosrYangiYozuv("a").saqla(api, 3, f, setOf(1, 2)))
        assertEquals(setOf(1L, 2L), server.aktlar.getValue(80).ishlar.toSet()); assertEquals(listOf("aosr_yoz_v2", "aosr_bog_saqla"), server.amallar)
    }

    @Test fun without_network_nothing_is_written_and_the_next_press_makes_one_linked_act() = runBlocking {
        val y = AosrYangiYozuv("a"); server.uzilish += false
        assertEquals(KFail.OFFLINE, assertIs<AosrSaqlandi.Xato>(y.saqla(api, 3, f, setOf(1))).xato.kind)
        assertTrue(server.aktlar.isEmpty()); assertNull(y.aktId)
        assertEquals(AosrSaqlandi.Bogli(80), y.saqla(api, 3, f, setOf(1))); assertEquals(1, server.aktlar.size)
    }

    @Test fun a_lost_answer_makes_no_second_act_and_the_newer_text_wins() = runBlocking {
        val y = AosrYangiYozuv("a"); server.uzilish += true
        assertIs<AosrSaqlandi.Xato>(y.saqla(api, 3, f, setOf(1)))
        // The correction's own answer is lost too, then everything works.
        server.uzilish += listOf(null, true)
        assertIs<AosrSaqlandi.Xato>(y.saqla(api, 3, f.copy(ishNomi = "Montaj 2"), setOf(1)))
        assertEquals(AosrSaqlandi.Bogli(80), y.saqla(api, 3, f.copy(ishNomi = "Montaj 3"), setOf(1)))
        assertEquals("Montaj 3", server.aktlar.values.single().nom); assertEquals(setOf(1L), server.aktlar.values.single().ishlar.toSet())
    }

    @Test fun a_link_that_failed_is_not_called_saved_and_the_next_press_only_links() = runBlocking {
        val y = AosrYangiYozuv("a"); server.uzilish += listOf(null, false)
        assertEquals(KFail.OFFLINE, assertIs<AosrSaqlandi.Bogsiz>(y.saqla(api, 3, f, setOf(1))).xato?.kind); assertEquals(80L, y.aktId)
        assertEquals(AosrSaqlandi.Bogli(80), y.saqla(api, 3, f, setOf(1)))
        assertEquals(listOf("aosr_yoz_v2", "aosr_bog_saqla"), server.amallar); assertEquals(1, server.aktlar.size)
    }

    @Test fun saving_unlinked_on_purpose_links_nothing_and_says_so() = runBlocking {
        assertEquals(AosrSaqlandi.Bogsiz(80, null), AosrYangiYozuv("a").saqla(api, 3, f, emptySet())); assertEquals(listOf("aosr_yoz_v2"), server.amallar)
    }

    @Test fun old_unlinked_acts_are_only_marked() {
        assertTrue(aosrBogsiz(akt(0))); assertFalse(aosrBogsiz(akt(2))); assertFalse(aosrBogsiz(akt(0, "bekor"))); assertFalse(aosrBogsiz(akt(null))) // unknown is not «unlinked»
        assertTrue(aosrUlasaBoladi(akt(0), null)); assertFalse(aosrUlasaBoladi(akt(0, "tasdiqlangan"), null)); assertFalse(aosrUlasaBoladi(akt(2), null))
        assertFalse(aosrUlasaBoladi(akt(0), AosrTaqdim(1, 71, "yuborilgan", null, null))); assertTrue(aosrUlasaBoladi(akt(0), AosrTaqdim(1, 71, "rad", null, null)))
    }
}
