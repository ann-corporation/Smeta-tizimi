package uz.anncorp.smeta.core.suhbat

import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Kotlin modellari `workers/suhbat/kontrakt/v1/suhbat.schema.json` bilan maydonma-maydon mos: sxemada maydon qo'shilsa / o'chsa
 * yoki majburiy bo'lsa — shu test qizil bo'ladi (Worker tomonida `test/kontrakt.test.ts` sxemani TS kontrakti bilan solishtiradi).
 * Sxemada misollar (`examples`) yo'q: qo'lda yozilgan namuna sxemaning BARCHA maydonlarini o'z ichiga olishi tekshiriladi va model orqali o'qiladi.
 */
class SuhbatKontraktTest {
    private val sxema: JsonObject by lazy {
        val f = listOf("../../workers/suhbat/kontrakt/v1/suhbat.schema.json", "../workers/suhbat/kontrakt/v1/suhbat.schema.json").map(::File).firstOrNull { it.isFile }
        assertNotNull("suhbat.schema.json topilmadi (test ishchi papkasi android-native/shared)", f)
        Json.parseToJsonElement(f!!.readText()).jsonObject
    }
    private fun def(nom: String): JsonObject = (sxema["\$defs"] as JsonObject)[nom] as JsonObject
    private fun maydonlar(nom: String): Set<String> = (def(nom)["properties"] as JsonObject).keys
    private fun majburiy(nom: String): Set<String> = (def(nom)["required"] as JsonArray).map { (it as JsonPrimitive).content }.toSet()
    private fun <T> serialNomlar(s: KSerializer<T>): Set<String> = (0 until s.descriptor.elementsCount).map { s.descriptor.getElementName(it) }.toSet()
    private fun <T> majburiyEmas(s: KSerializer<T>): Set<String> = (0 until s.descriptor.elementsCount).filter { s.descriptor.isElementOptional(it) }.map { s.descriptor.getElementName(it) }.toSet()

    @Test fun royxat_elementi_sxemadagi_maydonlar_bilan_aynan_mos() {
        assertEquals(maydonlar("royxatElement"), serialNomlar(RoyxatElement.serializer()))
        // Sxemada hammasi majburiy; Kotlin'da id va tur majburiy, qolganlari sukut bilan (eski/yangi server javobiga chidamli).
        assertEquals(majburiy("royxatElement"), maydonlar("royxatElement"))
        assertTrue(listOf("suhbat", "turi").all { it !in majburiyEmas(RoyxatElement.serializer()) })
    }

    @Test fun xabar_sxemadagi_maydonlar_bilan_aynan_mos() {
        assertEquals(maydonlar("xabar"), serialNomlar(SuhbatXabar.serializer()))
        assertTrue("sxemada media majburiy emas", "media" !in majburiy("xabar"))
    }

    @Test fun suhbat_id_naqshi_sxemadagidek() {
        assertEquals((def("suhbatId")["pattern"] as JsonPrimitive).content, SUHBAT_ID_NAQSH)
        assertTrue(suhbatIdYaroqli("dm-3-17"))
        assertTrue(suhbatIdYaroqli("g-0f8fad5b-d9cb-469f-a165-70867728950e"))
        listOf("dm-0-3", "dm-3", "g-XYZ", "dm-3-17&x=1", "../admin", "", "dm-3-17 ").forEach { assertFalse(it, suhbatIdYaroqli(it)) }
        assertFalse(suhbatIdYaroqli(null))
    }

    @Test fun suhbat_turi_enumi_sxemadagidek() {
        val tur = (def("suhbatTuri")["enum"] as JsonArray).map { (it as JsonPrimitive).content }.toSet()
        assertEquals(setOf("dm", "guruh"), tur)
    }

    /** Namuna sxemadagi maydonlar to'plami bilan aynan bir xil (kalitlar solishtiriladi) va model uni o'qiy oladi. */
    @Test fun sxema_maydonlari_toliq_namuna_modelga_oqiladi() {
        val namuna = """{"suhbat":"g-0f8fad5b-d9cb-469f-a165-70867728950e","turi":"guruh","nom":"Obyekt-7","kompaniya_id":12,"hamroh":null,
            "oxirgi_seq":41,"oxirgi_vaqt":1765700000000,"oxirgi_muallif":5,"oxirgi_korinish":"Beton keldi","oqilgan":39,"oqilmagan":2}"""
        val e = SUHBAT_JSON.decodeFromString(RoyxatElement.serializer(), namuna)
        assertEquals(maydonlar("royxatElement"), (SUHBAT_JSON.parseToJsonElement(namuna) as JsonObject).keys)
        assertTrue(e.guruh)
        assertEquals(2, e.oqilmagan)
        assertEquals(12L, e.kompaniyaId)
        val x = SUHBAT_JSON.decodeFromString(SuhbatXabar.serializer(), """{"suhbat":"dm-3-17","seq":1,"klient_id":"0f8fad5b-d9cb-469f-a165-70867728950e",
            "muallif":3,"vaqt":1,"turi":"matn","matn":null,"javob_seq":null,"tahrirlandi":null,"ochirildi":true}""")
        assertTrue(x.ochirildi)
    }

    @Test fun bff_royxat_javobi_va_kelajakdagi_maydon() {
        val j = SUHBAT_JSON.decodeFromString(RoyxatJavob.serializer(), """{"ok":true,"men":3,"royxat":[{"suhbat":"dm-3-17","turi":"dm","nom":null,"kompaniya_id":null,
            "hamroh":17,"oxirgi_seq":1,"oxirgi_vaqt":5,"oxirgi_muallif":3,"oxirgi_korinish":"Salom","oqilgan":1,"oqilmagan":0,"yangi_maydon_v1x":true}],
            "profillar":{"17":{"id":17,"ism":"Ali","username":"ali","avatar_rang":null}}}""")
        assertEquals(3L, j.men)
        assertEquals("Ali", j.profillar["17"]?.ism)
        assertEquals(17L, j.royxat.single().hamroh)
    }
}
