package uz.anncorp.smeta.feature.skaner

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.data.ApiResult
import uz.anncorp.smeta.core.data.BffApi
import uz.anncorp.smeta.core.skaner.SkanManzil
import uz.anncorp.smeta.core.suhbat.RoyxatElement
import uz.anncorp.smeta.core.suhbat.RoyxatJavob
import java.time.LocalDate

/** Scanner screen decisions; every name and number here is invented. */
class SkanOqimiTest {
    private class Fake(val javob: (JsonObject) -> String?) : BffApi {
        override suspend fun bff(path: String, method: String, body: JsonElement?, etag: String?): ApiResult {
            val s = javob(body as JsonObject) ?: return ApiResult(0, null)
            return ApiResult(200, Json.parseToJsonElement(s))
        }
        override suspend fun upload(companyId: Long, obyektId: Long, body: okhttp3.RequestBody) = ApiResult(0, null)
    }

    private val bugun = LocalDate.parse("2026-02-10")
    private fun jadval(b: JsonObject) = b["jadval"]?.jsonPrimitive?.content

    private val javoblar = Fake { b ->
        when (jadval(b)) {
            "t2_aosr_reestr_v2" -> """{"ok":true,"qatorlar":[{"id":1,"obyekt_id":5,"raqam":"A-1","holat":"yangi"},
                {"id":2,"obyekt_id":5,"raqam":"A-2","holat":"bekor"},{"id":3,"obyekt_id":5,"raqam":"A-3","holat":"yangi","pdf_url":"x.pdf"}]}"""
            "t2_sklad_harakat" -> """{"ok":true,"qatorlar":[
                {"id":10,"operatsiya":"kirim","sana":"2026-02-10","nomi":"Sinov sement","postavshik":"Sinov MCHJ"},
                {"id":11,"operatsiya":"kirim","sana":"2026-02-10","nomi":"Sinov qum","postavshik":"Sinov MCHJ"},
                {"id":12,"operatsiya":"chiqim","sana":"2026-02-10","nomi":"Sinov"},
                {"id":13,"operatsiya":"kirim","sana":"2026-01-01","nomi":"Eski"},
                {"id":14,"operatsiya":"kirim","holat":"storno","sana":"2026-02-10","nomi":"Bekor"}]}"""
            "t2_shartnoma" -> """{"ok":true,"qatorlar":[{"id":20,"nom":"Birinchi","raqam":"1"},{"id":21,"nom":"Ikkinchi","raqam":"2"}]}"""
            "t2_shartnoma_bog_kompaniya" -> """{"ok":true,"qatorlar":[{"obyekt_id":5,"shartnoma_id":21}]}"""
            else -> null
        }
    }

    @Test fun onlyWaitingThingsAreOffered() = runTest {
        val l = skanNomzodlari(javoblar, 8, 5, bugun)
        assertEquals(listOf(1L), l.filter { it.manzil == SkanManzil.AOSR }.map { it.id })
        // Two material rows of one delivery note are one candidate; issues, old and reversed rows are not receipts.
        assertEquals(listOf(10L), l.filter { it.manzil == SkanManzil.KIRIM }.map { it.id })
        assertEquals("Sinov MCHJ", l.first { it.manzil == SkanManzil.KIRIM }.yetkazuvchi)
        // The object is linked to one contract: only it is offered.
        assertEquals(listOf(21L), l.filter { it.manzil == SkanManzil.SHARTNOMA }.map { it.id })
    }

    @Test fun withoutObjectOnlyContractsAndOfflineNothing() = runTest {
        assertEquals(setOf(SkanManzil.SHARTNOMA), skanNomzodlari(javoblar, 8, null, bugun).map { it.manzil }.toSet())
        assertTrue(skanNomzodlari(Fake { null }, 8, 5, bugun).isEmpty())
    }

    @Test fun objectChoiceFallsBackInOrder() {
        val l = listOf(3L, 4L, 5L)
        assertEquals(5L, obyektTanlovi(l, { it }, 5L, 4L))
        assertEquals(4L, obyektTanlovi(l, { it }, null, 4L))
        assertEquals(3L, obyektTanlovi(l, { it }, 99L, 4L))
        assertNull(obyektTanlovi(emptyList<Long>(), { it }, 5L, 4L))
    }

    @Test fun sendGuard() {
        assertTrue(yuborsaBoladi(false, true, SkanManzil.AOSR))
        assertTrue(yuborsaBoladi(false, false, SkanManzil.SHARTNOMA))
        assertFalse(yuborsaBoladi(false, false, SkanManzil.FAYL))
        assertFalse(yuborsaBoladi(true, true, SkanManzil.AOSR))
    }

    @Test fun chatsAreScopedToTheCompany() {
        val r = RoyxatJavob(royxat = listOf(
            RoyxatElement(suhbat = "a", turi = "guruh", nom = "Guruh", kompaniyaId = 8),
            RoyxatElement(suhbat = "b", turi = "guruh", nom = "Boshqa", kompaniyaId = 9),
            RoyxatElement(suhbat = "abcdefghij", turi = "dm"),
        ))
        assertEquals(listOf("Guruh", "abcdefgh"), suhbatlar(r, 8).map { it.nom })
    }
}
