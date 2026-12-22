package uz.anncorp.smeta.feature.haydovchi

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.SendVerdict
import uz.anncorp.smeta.core.data.judge
import uz.anncorp.smeta.core.db.OutboxState

class HaydovchiContractTest {
    private fun j(s: String) = Json.parseToJsonElement(s)
    private fun reys(id: Long = 1, qadam: String = "bron", holat: String = "bron", mening: Boolean = true, vaqt: String? = null) =
        YtReys(id, 10, holat, qadam, null, "Yuk", "A", "B", vaqt, mening)
    private fun nv(amal: String, bron: Long, qadam: String?, holat: String = OutboxState.PENDING) = YtNavbat("op", amal, bron, qadam, holat, null)

    @Test fun step_order_is_the_web_order() {
        assertEquals("keldi", keyingiQadam("bron")); assertEquals("yetkazdi", keyingiQadam("yolda"))
        assertNull(keyingiQadam("yetkazdi")); assertNull(keyingiQadam("xyz"))
    }

    @Test fun request_bodies_match_the_web_client() {
        val b = qadamBody(5, "keldi")
        assertEquals("qadam", b["amal"]!!.jsonPrimitive.content)
        assertEquals("5", b["data"]!!.jsonObject["bron_id"]!!.jsonPrimitive.content)
        assertEquals("keldi", b["data"]!!.jsonObject["qadam"]!!.jsonPrimitive.content)
        assertEquals(qadamOperationId(5, "keldi"), b["operation_id"]!!.jsonPrimitive.content)
        val k = bekorBody(5, "Shaxsiy sabab")
        assertEquals("Shaxsiy sabab", k["data"]!!.jsonObject["sabab"]!!.jsonPrimitive.content)
    }

    @Test fun operation_id_is_stable_valid_uuid_and_distinct_per_step() {
        val re = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$", RegexOption.IGNORE_CASE)
        assertEquals(qadamOperationId(5, "keldi"), qadamOperationId(5, "keldi"))
        assertTrue(re.matches(qadamOperationId(5, "keldi"))); assertTrue(re.matches(bekorOperationId(5)))
        assertTrue(qadamOperationId(5, "keldi") != qadamOperationId(5, "yuklandi"))
        assertTrue(qadamOperationId(5, "keldi") != qadamOperationId(6, "keldi"))
    }

    @Test fun parse_reys_checks_shape_and_keeps_unknown_price_null() {
        assertNull(parseReys(j("""{"ok":true}""")))
        assertNull(parseReys(j("""{"ok":true,"natija":{"ok":true,"bronlar":{}}}""")))
        val l = parseReys(j("""{"ok":true,"natija":{"ok":true,"bronlar":[{"id":3,"yuk_id":9,"holat":"bron","qadam":"keldi","yuk":"Qum","mening":true,"narx_qqs_siz":null},{"yuk":"id yoq"}]}}"""))!!
        assertEquals(1, l.size); assertNull(l[0].narx); assertTrue(l[0].faol); assertEquals("keldi", l[0].qadam)
    }

    @Test fun parse_profil() {
        assertNull(parseProfil(j("""{"ok":true,"natija":{"ok":true}}""")))
        assertNull(parseProfil(j("""{"ok":true,"natija":{"ok":true,"tashuvchi":null}}"""))!!.profil)
        assertEquals("Ali", parseProfil(j("""{"ok":true,"natija":{"ok":true,"tashuvchi":{"id":2,"ism":"Ali","tur":"yakka"}}}"""))!!.profil!!.ism)
    }

    @Test fun todays_trips_are_active_plus_delivered_today_in_tashkent() {
        val bugun = "2026-12-22"
        val l = listOf(
            reys(1), reys(2, "yolda", "yolda"), reys(3, "yetkazdi", "yetkazildi", vaqt = "2026-12-21T20:30:00+00:00"), // 01:30 on 22nd in Tashkent
            reys(4, "yetkazdi", "yetkazildi", vaqt = "2026-12-20T10:00:00+00:00"), reys(5, mening = false), reys(6, "yetkazdi", "yetkazildi", vaqt = null),
        )
        assertEquals(listOf(1L, 2L, 3L), bugungiReyslar(l, bugun).map { it.id })
    }

    @Test fun queued_step_moves_the_shown_step_but_rejected_does_not() {
        val r = reys(1, "bron")
        assertEquals("keldi", korinadiganQadam(r, listOf(nv("qadam", 1, "keldi"))))
        assertEquals("yuklandi", korinadiganQadam(r, listOf(nv("qadam", 1, "keldi"), nv("qadam", 1, "yuklandi", OutboxState.PAUSED))))
        assertEquals("bron", korinadiganQadam(r, listOf(nv("qadam", 1, "keldi", OutboxState.FAILED))))
        assertEquals("bron", korinadiganQadam(r, listOf(nv("qadam", 2, "keldi"))))
        assertEquals("yuklandi", korinadiganQadam(reys(1, "yuklandi"), listOf(nv("qadam", 1, "keldi"))))
    }

    @Test fun validation_next_step_duplicate_and_web_only_delivery() {
        assertEquals("keldi" to null, qadamTekshir(reys(1, "bron"), emptyList()))
        // «keldi» waits in the queue: the next press is «yuklandi», never «keldi» again (no second send of the same step)
        assertEquals("yuklandi" to null, qadamTekshir(reys(1, "bron"), listOf(nv("qadam", 1, "keldi"))))
        assertEquals("yolda" to null, qadamTekshir(reys(1, "bron"), listOf(nv("qadam", 1, "keldi"), nv("qadam", 1, "yuklandi"))))
        assertEquals("yetkazdi" to QadamRad.SaytdaYakunlash, qadamTekshir(reys(1, "yolda", "yolda"), emptyList()))
        assertEquals(null to QadamRad.TartibYoq, qadamTekshir(reys(1, "bron", mening = false), emptyList()))
        assertEquals(null to QadamRad.TartibYoq, qadamTekshir(reys(1, "bron"), listOf(nv("bekor", 1, null))))
    }

    @Test fun cancel_only_before_loading_with_a_listed_reason() {
        assertTrue(bekorMumkin(reys(1, "bron"), emptyList())); assertTrue(bekorMumkin(reys(1, "keldi"), emptyList()))
        assertFalse(bekorMumkin(reys(1, "yuklandi"), emptyList()))
        assertFalse(bekorMumkin(reys(1, "keldi"), listOf(nv("bekor", 1, null))))
        assertTrue(bekorTekshir("Boshqa")); assertFalse(bekorTekshir("")); assertFalse(bekorTekshir(null)); assertFalse(bekorTekshir("o'zim"))
    }

    @Test fun outbox_row_round_trip_and_state_helpers() {
        val n = navbatdan("op1", KIND_YT, qadamBody(7, "yolda").toString(), OutboxState.PENDING, null)!!
        assertEquals(7L, n.bronId); assertEquals("yolda", n.qadam); assertTrue(n.yuborilmagan()); assertFalse(n.radEtilgan())
        assertNull(navbatdan("x", "fakt_yoz_v2", "{}", OutboxState.PENDING, null))
        assertNull(navbatdan("x", KIND_YT, "not json", OutboxState.PENDING, null))
        assertTrue(navbatdan("x", KIND_YT, qadamBody(7, "yolda").toString(), OutboxState.FAILED, "HOLAT")!!.radEtilgan())
    }

    @Test fun business_rejection_becomes_a_rejected_outbox_verdict_and_replay_is_success() {
        val rad = yukNatijasi(ApiResult(200, j("""{"ok":true,"natija":{"ok":false,"code":"QADAM_TARTIB"}}""")))
        assertEquals(SendVerdict.REJECTED, judge(rad)); assertEquals("QADAM_TARTIB", rad.code)
        assertEquals(SendVerdict.SUCCESS, judge(yukNatijasi(ApiResult(200, j("""{"ok":true,"natija":{"ok":true,"qadam":"keldi"}}""")))))
        assertEquals(SendVerdict.RETRY, judge(yukNatijasi(ApiResult(0, null))))
        assertEquals(SendVerdict.RETRY, judge(yukNatijasi(ApiResult(503, null))))
        assertEquals(SendVerdict.UNAUTHORIZED, judge(yukNatijasi(ApiResult(401, null))))
        assertEquals(SendVerdict.REJECTED, judge(yukNatijasi(ApiResult(200, j("""{"ok":true}""")))))
    }

    @Test fun error_keys_fall_back_to_generic() {
        assertEquals("Qadam tartibi buzildi.", ytXatoKaliti("QADAM_TARTIB"))
        assertEquals("Xatolik yuz berdi. Qayta urining.", ytXatoKaliti("???"))
        assertNotNull(profilBody()); assertTrue(reysBody() is JsonObject)
    }
}
