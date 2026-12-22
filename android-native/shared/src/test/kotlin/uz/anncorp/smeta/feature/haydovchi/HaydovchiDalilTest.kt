package uz.anncorp.smeta.feature.haydovchi

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.Buffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.db.OutboxState

/** Proof photo upload (/api/mobil/yuk-dalil) and in-app delivery: synthetic values only. */
class HaydovchiDalilTest {
    private fun j(s: String) = Json.parseToJsonElement(s)
    private fun reys(qadam: String, holat: String = if (qadam == "bron" || qadam == "keldi") "bron" else "yolda") = YtReys(7, 10, holat, qadam, null, "Yuk", "A", "B", null, true)
    private fun nv(amal: String, qadam: String?, holat: String = OutboxState.PENDING) = YtNavbat("op", amal, 7, qadam, holat, null)
    private val sha = "a".repeat(64)

    @Test fun upload_answer_is_checked_at_the_boundary() {
        assertEquals(YtFayl("yb/u12/abc.jpg", sha), parseYukDalil(j("""{"ok":true,"r2_kalit":"yb/u12/abc.jpg","sha256":"${"A".repeat(64)}"}""")))
        // `{ok:true}` only (rule 16): no key, no hash -> not a file, never forwarded
        assertNull(parseYukDalil(j("""{"ok":true}""")))
        assertNull(parseYukDalil(j("""{"ok":false,"code":"FAYL_KATTA"}""")))
        assertNull(parseYukDalil(j("""{"ok":true,"r2_kalit":"boshqa/abc.jpg","sha256":"$sha"}""")))
        assertNull(parseYukDalil(j("""{"ok":true,"r2_kalit":"yb/u12/../u13/x.jpg","sha256":"$sha"}""")))
        assertNull(parseYukDalil(j("""{"ok":true,"r2_kalit":"yb/u12/x.jpg","sha256":"xyz"}""")))
        assertNull(parseYukDalil(null))
    }

    @Test fun upload_rejection_codes() {
        assertEquals("NETWORK", yukDalilRadKodi(ApiResult(0, null)))
        assertEquals("FAYL_KATTA", yukDalilRadKodi(ApiResult(413, null)))
        assertEquals("MIME_NOTOGRI", yukDalilRadKodi(ApiResult(400, j("""{"ok":false,"code":"MIME_NOTOGRI"}"""))))
        assertEquals("XATO", yukDalilRadKodi(ApiResult(500, null)))
    }

    @Test fun multipart_has_the_two_server_fields_and_refuses_bad_files() {
        val op = "123e4567-e89b-42d3-a456-426614174000"
        val m = yukDalilMultipart(byteArrayOf(1, 2, 3), "image/jpeg", op)!!
        assertTrue(m.contentType().toString().startsWith("multipart/form-data; boundary="))
        val text = Buffer().also { m.writeTo(it) }.readUtf8()
        assertTrue(text.contains("name=\"fayl\"; filename=\"dalil.jpg\""))
        assertTrue(text.contains("Content-Type: image/jpeg"))
        assertTrue(text.contains("name=\"operation_id\""))
        assertTrue(text.contains(op))
        assertNull(yukDalilMultipart(byteArrayOf(1), "application/pdf", op))
        assertNull(yukDalilMultipart(ByteArray(0), "image/jpeg", op))
        assertNull(yukDalilMultipart(ByteArray(YT_DALIL_MAX_BYTES + 1), "image/png", op))
        assertNotNull(yukDalilMultipart(ByteArray(YT_DALIL_MAX_BYTES), "image/png", op))
    }

    @Test fun dalil_and_yetkazdi_bodies_match_the_web_client() {
        val f = YtFayl("yb/u12/abc.jpg", sha)
        val d = dalilBody(7, "yetkazish", f)
        assertEquals("dalil", d["amal"]!!.jsonPrimitive.content)
        val dd = d["data"]!!.jsonObject
        assertEquals("7", dd["bron_id"]!!.jsonPrimitive.content); assertEquals("yetkazish", dd["tur"]!!.jsonPrimitive.content)
        assertEquals("yb/u12/abc.jpg", dd["r2_kalit"]!!.jsonPrimitive.content); assertEquals(sha, dd["sha256"]!!.jsonPrimitive.content)
        // same file, same trip, same kind -> same id; another file -> another id
        assertEquals(d["operation_id"], dalilBody(7, "yetkazish", f)["operation_id"])
        assertNotEquals(d["operation_id"], dalilBody(7, "yetkazish", f.copy(r2Kalit = "yb/u12/b.jpg"))["operation_id"])
        val y = yetkazdiBody(7, "  Sintetik Qabul  ", "yb/u12/imzo.png")
        val yd = y["data"]!!.jsonObject
        assertEquals("yetkazdi", yd["qadam"]!!.jsonPrimitive.content)
        assertEquals("Sintetik Qabul", yd["qabul_nom"]!!.jsonPrimitive.content)
        assertEquals("yb/u12/imzo.png", yd["imzo_r2_kalit"]!!.jsonPrimitive.content)
        assertEquals(qadamOperationId(7, "yetkazdi"), y["operation_id"]!!.jsonPrimitive.content)
        assertFalse(yetkazdiBody(7, "X", null)["data"]!!.jsonObject.containsKey("imzo_r2_kalit"))
        assertEquals(YT_QABUL_NOM_MAX, yetkazdiBody(7, "x".repeat(500), null)["data"]!!.jsonObject["qabul_nom"]!!.jsonPrimitive.content.length)
    }

    @Test fun upload_ids_are_fresh_per_capture() {
        assertNotEquals(faylOperationId(), faylOperationId())
    }

    @Test fun delivery_form_rules() {
        val r = reys("yolda")
        assertEquals(YetkazishRad.FotoKerak, yetkazishTekshir(r, emptyList(), fotoBor = false, qabulNom = "Ali"))
        assertEquals(YetkazishRad.QabulNomKerak, yetkazishTekshir(r, emptyList(), fotoBor = true, qabulNom = "  "))
        assertNull(yetkazishTekshir(r, emptyList(), fotoBor = true, qabulNom = "Ali")) // signature optional, like the web
        assertEquals(YetkazishRad.TartibYoq, yetkazishTekshir(reys("yuklandi"), emptyList(), true, "Ali"))
        // a queued «yolda» makes delivery the next step
        assertNull(yetkazishTekshir(reys("yuklandi"), listOf(nv("qadam", "yolda")), true, "Ali"))
        assertEquals(YetkazishRad.Kutilmoqda, yetkazishTekshir(r, listOf(nv("qadam", "yetkazdi")), true, "Ali"))
        assertEquals(YetkazishRad.TartibYoq, yetkazishTekshir(r, listOf(nv("bekor", null)), true, "Ali"))
        assertEquals(YetkazishRad.TartibYoq, yetkazishTekshir(r.copy(mening = false), emptyList(), true, "Ali"))
    }

    @Test fun loading_photo_is_offered_before_yuklandi_and_yolda_only() {
        assertFalse(yuklashFotoKerak(reys("bron"), emptyList()))
        assertTrue(yuklashFotoKerak(reys("keldi"), emptyList()))
        assertTrue(yuklashFotoKerak(reys("yuklandi"), emptyList()))
        assertFalse(yuklashFotoKerak(reys("yolda"), emptyList()))
    }

    @Test fun the_old_one_press_rule_is_unchanged() {
        // the big button still never sends `yetkazdi`; the delivery form does
        assertEquals("yetkazdi" to QadamRad.SaytdaYakunlash, qadamTekshir(reys("yolda"), emptyList()))
        assertEquals("Qabul qiluvchi nomini kiriting.", ytXatoKaliti("QABUL_NOM_KERAK"))
    }
}
