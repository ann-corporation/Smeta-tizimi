package uz.anncorp.smeta.core.skaner

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.data.sha256Hex

/** All texts, names and numbers here are invented. */
class SkanerTest {
    @Test fun readsNumberDateSupplier() {
        val m = skanMaydonlari("Yuk xati № 45/A\nSana: 03.02.2026\nYetkazib beruvchi: Sinov Qurilish MCHJ\n")
        assertEquals("45/A", m.raqam)
        assertEquals("2026-02-03", m.sana)
        assertEquals("Sinov Qurilish MCHJ", m.yetkazuvchi)
    }

    @Test fun unknownStaysNull() {
        val m = skanMaydonlari("qandaydir matn 99.99.2026 raqami yo'q")
        assertNull(m.raqam); assertNull(m.sana); assertNull(m.yetkazuvchi)
    }

    @Test fun rankingPrefersNumberThenKindWords() {
        val list = listOf(
            SkanNomzod(SkanManzil.AOSR, 1, "AOSR 7", raqam = "7"),
            SkanNomzod(SkanManzil.KIRIM, 2, "Sement", yetkazuvchi = "Sinov Qurilish"),
            SkanNomzod(SkanManzil.SHARTNOMA, 3, "Shartnoma 45/A", raqam = "45/A"),
        )
        val kind = skanTakliflari(list, "Накладная", SkanMaydon(), "2026-02-03")
        assertEquals(2L, kind.first().nomzod.id)
        val num = skanTakliflari(list, "", SkanMaydon(raqam = "45a"), "2026-02-03")
        assertEquals(3L, num.first().nomzod.id)
        assertTrue(num.first().raqamMos)
    }

    @Test fun onlyOwnVerificationLinksOpen() {
        val base = "https://app.example.test"
        assertEquals("$base/t/abcDEF123456", quraiQrHavola("$base/t/abcDEF123456", base))
        assertEquals("$base/tekshir/AB-12", quraiQrHavola("$base/tekshir/AB-12", base))
        assertNull(quraiQrHavola("https://evil.example.test/t/abcDEF123456", base))
        assertNull(quraiQrHavola("http://app.example.test/t/abcDEF123456", base))
        assertNull(quraiQrHavola("$base/admin/x", base))
        assertNull(quraiQrHavola("salom", base))
        assertNull(quraiQrHavola(null, base))
    }

    @Test fun qrVerdictIsTheWorstFinding() {
        val link = "https://app.example.test/t/abcDEF123456"
        fun n(s: String, status: Int = 200) = qrNatija(status, Json.parseToJsonElement(s).jsonObject, link)
        assertEquals(QrXulosa.HAQIQIY, n("""{"ok":true,"imzolar":[{"holat":"haqiqiy"}]}""").xulosa)
        assertEquals(QrXulosa.NOTOGRI, n("""{"ok":true,"imzolar":[{"holat":"haqiqiy"},{"holat":"imzo_yaroqsiz"}]}""").xulosa)
        assertEquals(QrXulosa.OZGARGAN, n("""{"ok":true,"imzolar":[{"holat":"hujjat_ozgargan"}]}""").xulosa)
        assertEquals(QrXulosa.BEKOR, n("""{"ok":true,"imzolar":[{"holat":"hujjat_ochirilgan"}]}""").xulosa)
        assertEquals(QrXulosa.IMZOSIZ, n("""{"ok":true,"imzolar":[]}""").xulosa)
        assertEquals(QrXulosa.ANIQLANMADI, n("""{"ok":true,"imzolar":[{"holat":"yangi_holat"}]}""").xulosa)
        val old = n("""{"ok":true,"nashr":{"joriy":false,"joriy_token":"newTOKEN123"},"imzolar":[]}""")
        assertEquals(QrXulosa.ESKIRGAN, old.xulosa)
        assertEquals("https://app.example.test/t/newTOKEN123", old.amal.havola)
        assertEquals(QrXulosa.TOPILMADI, n("""{"ok":false}""", 404).xulosa)
        assertEquals(QrXulosa.ANIQLANMADI, n("""{"ok":false}""", 500).xulosa)
    }

    @Test fun pdfEmbedsEveryPage() {
        val pdf = String(skanPdf(listOf(SkanBet(byteArrayOf(1, 2, 3), 100, 200), SkanBet(byteArrayOf(4), 100, 50))), Charsets.ISO_8859_1)
        assertTrue(pdf.startsWith("%PDF-1.4"))
        assertTrue("/Count 2" in pdf)
        assertTrue("/MediaBox [0 0 595.00 1190.00]" in pdf)
        assertTrue(pdf.trimEnd().endsWith("%%EOF"))
        val xref = pdf.substringAfter("startxref\n").substringBefore('\n').toInt()
        assertTrue(pdf.substring(xref).startsWith("xref"))
    }

    private class Fake(var javob: (String) -> ApiResult) : BffApi {
        val calls = mutableListOf<String>()
        val bodies = mutableListOf<JsonObject>()
        private var doc = 100L
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            calls += "$method $path ${(body as? JsonObject)?.get("amal")?.jsonPrimitive?.content.orEmpty()}".trim()
            (body as? JsonObject)?.let { bodies += it }
            return javob(path)
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody): ApiResult {
            calls += "UPLOAD $obyektId"
            return ok("""{"ok":true,"document_id":${doc++}}""")
        }
        override suspend fun tizimUpload(companyId: Long, obyektId: Long?, body: okhttp3.RequestBody): ApiResult {
            calls += "UPLOAD company"
            return ok("""{"ok":true,"document_id":${doc++}}""")
        }
        fun ok(s: String) = ApiResult(200, Json.parseToJsonElement(s).jsonObject)
    }

    private val bytes = byteArrayOf(9, 8, 7)
    private val file = SkanFayl("a.pdf", sha256Hex(bytes))
    private fun job(manzil: SkanManzil, obj: Long? = 5, id: Long? = 11, pages: List<SkanFayl> = emptyList()) =
        SkanIsh(1, obj, manzil, id, "s-1", "Skan", file, pages, "2026-02-03")

    private fun sender(api: Fake, saved: MutableList<String> = mutableListOf(), chat: MutableList<String> = mutableListOf()) =
        SkanYuboruvchi(api, { bytes }, { _, p -> saved += p }, { s, k, _ -> chat += "$s $k"; ApiResult(200, null) })

    @Test fun aosrLinkIsAPaperCopyNeverSigned() = runTest {
        val api = Fake { ApiResult(200, Json.parseToJsonElement("""{"ok":true}""")) }
        assertTrue(sender(api).yubor("id-1", job(SkanManzil.AOSR).json()).ok)
        assertEquals(listOf("UPLOAD 5", "POST /api/sb-yoz aosr_fayl_biriktir_v1"), api.calls)
        val b = api.bodies.single()
        assertEquals("skan", b["fayl_tur"]!!.jsonPrimitive.content)
        assertFalse(b.containsKey("imzolangan"))
    }

    @Test fun retryResumesWithoutSecondUpload() = runTest {
        var fail = true
        val api = Fake { if (fail) ApiResult(0, null) else ApiResult(200, Json.parseToJsonElement("""{"ok":true}""")) }
        val saved = mutableListOf<String>()
        assertFalse(sender(api, saved).yubor("id-2", job(SkanManzil.SHARTNOMA, obj = null).json()).ok)
        fail = false; api.calls.clear()
        assertTrue(sender(api, saved).yubor("id-2", saved.last()).ok)
        assertEquals(listOf("POST /api/sb-yoz shartnoma_hujjat_bogla_v1"), api.calls)
    }

    @Test fun f2KeepsAnExistingScan() = runTest {
        val api = Fake { ApiResult(200, Json.parseToJsonElement("""{"ok":true,"versiya":2,"rekvizit":{"skan_ref":"fayl:boshqa"}}""")) }
        val r = sender(api).yubor("id-3", job(SkanManzil.F2).json())
        assertEquals("SKAN_BOR", r.code)
        assertEquals(2, api.calls.size) // upload + read; nothing written
    }

    @Test fun f2WritesReferenceWithTheReadVersion() = runTest {
        val api = Fake { p -> ApiResult(200, Json.parseToJsonElement(if (p.startsWith("/api/hujjat-nazorat")) """{"ok":true,"versiya":3,"rekvizit":null}""" else """{"ok":true}""")) }
        assertTrue(sender(api).yubor("id-4", job(SkanManzil.F2).json()).ok)
        val b = api.bodies.single()
        assertEquals("3", b["kutilgan_versiya"]!!.jsonPrimitive.content)
        assertEquals("hujjat:100", b["maydonlar"]!!.jsonObject["skan_ref"]!!.jsonPrimitive.content)
    }

    @Test fun receiptPagesBecomeLinkedPhotos() = runTest {
        val api = Fake { ApiResult(200, Json.parseToJsonElement("""{"ok":true,"id":1}""")) }
        assertTrue(sender(api).yubor("id-5", job(SkanManzil.KIRIM, pages = listOf(file, file)).json()).ok)
        assertEquals(3, api.calls.count { it.startsWith("UPLOAD") })
        assertEquals(2, api.bodies.count { it["manba_turi"]?.jsonPrimitive?.content == "ombor_kirim" })
        assertEquals(2, api.bodies.map { it["operation_id"]!!.jsonPrimitive.content }.toSet().size)
    }

    @Test fun chatGetsOneStableMessageId() = runTest {
        val api = Fake { ApiResult(200, null) }
        val chat = mutableListOf<String>()
        sender(api, chat = chat).yubor("id-6", job(SkanManzil.CHAT).json())
        assertEquals("s-1 ${skanOp("id-6", "chat")}", chat.single())
        assertNotEquals(skanOp("id-6", "chat"), skanOp("id-7", "chat"))
    }

    @Test fun corruptFileIsNotSent() = runTest {
        val api = Fake { ApiResult(200, null) }
        val r = sender(api).yubor("id-8", job(SkanManzil.FAYL).copy(pdf = SkanFayl("a.pdf", "00")).json())
        assertEquals("FILE_CORRUPT", r.code)
        assertTrue(api.calls.isEmpty())
    }
}
