package uz.anncorp.qurai.ui

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import uz.anncorp.qurai.ui.kompaniya.DIZAYN_PRESETLAR
import uz.anncorp.qurai.ui.kompaniya.HUJJAT_TURLARI
import uz.anncorp.qurai.ui.kompaniya.KAuditFiltr
import uz.anncorp.qurai.ui.kompaniya.KBody
import uz.anncorp.qurai.ui.kompaniya.KFaoliyatQator
import uz.anncorp.qurai.ui.kompaniya.KFayl
import uz.anncorp.qurai.ui.kompaniya.KLogoTekshiruv
import uz.anncorp.qurai.ui.kompaniya.PAROL_ALIFBO
import uz.anncorp.qurai.ui.kompaniya.PAROL_UZUNLIK
import uz.anncorp.qurai.ui.kompaniya.auditSoroq
import uz.anncorp.qurai.ui.kompaniya.base64Kodla
import uz.anncorp.qurai.ui.kompaniya.base64Och
import uz.anncorp.qurai.ui.kompaniya.dizaynQiymat
import uz.anncorp.qurai.ui.kompaniya.dizaynTozala
import uz.anncorp.qurai.ui.kompaniya.hex6
import uz.anncorp.qurai.ui.kompaniya.json
import uz.anncorp.qurai.ui.kompaniya.kunChegarasi
import uz.anncorp.qurai.ui.kompaniya.logoMime
import uz.anncorp.qurai.ui.kompaniya.logoTekshir
import uz.anncorp.qurai.ui.kompaniya.mavzularOqi
import uz.anncorp.qurai.ui.kompaniya.taklifHavolasi
import uz.anncorp.qurai.ui.kompaniya.vaqtinchalikParol
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertIs
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Pure parts of the native Kompaniya pieces (logo, invite links, departments, temporary password, design editor, audit dates): the site's rules and request bodies. */
class KompaniyaQoshimchaTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    // ---- temporary password
    @Test fun parol_has_site_length_and_alphabet() {
        val p = vaqtinchalikParol { n -> ByteArray(n) { (it * 7 + 3).toByte() } }
        assertEquals(PAROL_UZUNLIK, p.length); assertEquals(12, p.length)
        assertTrue(p.all { it in PAROL_ALIFBO }); assertEquals(31, PAROL_ALIFBO.length)
    }

    @Test fun parol_rejects_bytes_at_or_above_the_ceiling_and_is_deterministic_for_a_given_source() {
        // 248 = 31 * 8 is the ceiling: 248..255 are thrown away; byte 0 -> 'a', byte 1 -> 'b'
        var calls = 0
        val p = vaqtinchalikParol { n -> calls++; ByteArray(n) { i -> if (calls == 1 && i < 20) 250.toByte() else (i % 2).toByte() } }
        assertEquals("abababababab", p)
        assertEquals(1, calls)
        assertEquals(p, vaqtinchalikParol { n -> ByteArray(n) { i -> if (i < 20) 250.toByte() else (i % 2).toByte() } })
    }

    @Test fun parol_fails_loudly_when_the_source_gives_nothing_usable() {
        assertFailsWith<IllegalStateException> { vaqtinchalikParol { n -> ByteArray(n) { 255.toByte() } } }
    }

    @Test fun parol_body_is_the_sites_and_has_no_operation_id() {
        val b = KBody.parolBelgila(7, 55, "abc23456789m")
        assertEquals(obj("""{"action":"member_password_set","kompaniya_id":7,"foydalanuvchi_id":55,"yangi_parol":"abc23456789m"}"""), b)
    }

    // ---- base64 / logo
    @Test fun base64_round_trip_and_padding() {
        listOf(byteArrayOf(), byteArrayOf(1), byteArrayOf(1, 2), byteArrayOf(1, 2, 3), ByteArray(300) { it.toByte() }).forEach { src ->
            val back = base64Och(base64Kodla(src)); assertNotNull(back); assertTrue(src.contentEquals(back))
        }
        assertEquals("TWFu", base64Kodla("Man".encodeToByteArray())); assertEquals("TWE=", base64Kodla("Ma".encodeToByteArray())); assertEquals("TQ==", base64Kodla("M".encodeToByteArray()))
        assertNull(base64Och("@@@@"))
    }

    private val png = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3)
    private val jpg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte(), 0)

    @Test fun logo_is_recognised_by_signature_not_by_name() {
        assertEquals("image/png", logoMime(png)); assertEquals("image/jpeg", logoMime(jpg)); assertNull(logoMime("GIF89a....".encodeToByteArray()))
        assertIs<KLogoTekshiruv.Yaroqli>(logoTekshir(KFayl("x.txt", png)))
        assertIs<KLogoTekshiruv.Xato>(logoTekshir(KFayl("x.png", "GIF89a....".encodeToByteArray())))
    }

    @Test fun logo_over_300_kb_is_refused_and_300_kb_is_allowed() {
        val big = ByteArray(300 * 1024 + 1).also { png.copyInto(it) }
        val r = logoTekshir(KFayl("big.png", big)); assertIs<KLogoTekshiruv.Xato>(r); assertEquals(300, r.kb)
        val edge = ByteArray(300 * 1024).also { png.copyInto(it) }
        assertIs<KLogoTekshiruv.Yaroqli>(logoTekshir(KFayl("edge.png", edge)))
    }

    @Test fun logo_bodies_match_the_site() {
        assertEquals(obj("""{"jadval":"t2_kompaniya_logo","filtr":"kompaniya_id=eq.7","limit":1}"""), KBody.logo(7))
        assertEquals(obj("""{"amal":"kompaniya_logo_saqla","kompaniya_id":7,"mime":"image/png","data_b64":"AAA="}"""), KBody.logoSaqla(7, "image/png", "AAA="))
        assertEquals(obj("""{"amal":"kompaniya_logo_saqla","kompaniya_id":7,"mime":null,"data_b64":null}"""), KBody.logoSaqla(7, null, null))
    }

    // ---- invite links, offers, departments, activity
    @Test fun invite_link_is_site_plus_qoshil_code() {
        assertEquals("https://qurai.uz/qoshil/abc", taklifHavolasi("abc", "https://qurai.uz/"))
        assertEquals("https://qurai.uz/qoshil/a%2Fb", taklifHavolasi("a/b", "https://qurai.uz"))
    }

    @Test fun takliflar_bodies_match_the_site() {
        val y = KBody.taklifYarat(7, "pto", 72, 3, "op-1")
        assertEquals("taklif_yarat", y["amal"]?.let { (it as JsonPrimitive).content }); assertEquals("op-1", (y["operation_id"] as JsonPrimitive).content)
        assertEquals(obj("""{"amal":"taklif_bekor","kompaniya_id":7,"taklif_id":9}"""), KBody.taklifBekor(7, 9))
        assertEquals(obj("""{"amal":"taklif_javob","kompaniya_id":7,"taklif_id":9,"qabul":false,"izoh":"yo'q"}"""), KBody.taklifJavob(7, 9, false, "yo'q"))
        assertEquals(obj("""{"amal":"ochiq_profil","kompaniya_id":7,"ochiq":true}"""), KBody.ochiqProfil(7, true))
    }

    @Test fun bolim_bodies_match_the_site() {
        assertEquals(obj("""{"action":"bolim_yarat","operation_id":"o","kompaniya_id":7,"nom":"PTO"}"""), KBody.bolimYarat(7, "PTO", "o"))
        assertEquals(obj("""{"action":"bolim_nom","operation_id":"o","kompaniya_id":7,"bolim_id":3,"nom":"X"}"""), KBody.bolimNom(7, 3, "X", "o"))
        assertEquals(obj("""{"action":"bolim_ochir","operation_id":"o","kompaniya_id":7,"bolim_id":3}"""), KBody.bolimOchir(7, 3, "o"))
        assertEquals(obj("""{"action":"bolim_shablon","operation_id":"o","kompaniya_id":7}"""), KBody.bolimShablon(7, "o"))
        val a = KBody.bolimAzo(7, 3, 11, "rahbar", "o")
        assertEquals("bolim_azo", (a["action"] as JsonPrimitive).content); assertEquals("o", (a["operation_id"] as JsonPrimitive).content)
    }

    @Test fun faoliyat_body_carries_rows_and_operation_id() {
        val b = KBody.faoliyatSaqla(7, listOf(KFaoliyatQator("qurilish", "Navoiy", null)), "op-9")
        assertEquals("faoliyat_saqla", (b["amal"] as JsonPrimitive).content); assertEquals("op-9", (b["operation_id"] as JsonPrimitive).content)
        assertTrue(b.toString().contains("Navoiy"))
    }

    // ---- audit dates
    @Test fun kunChegarasi_uses_local_day_start_and_next_day_for_gacha() {
        val plus5 = { _: Long -> 300 }
        // 2026-12-17 00:00 at UTC+5 = 2026-12-16T19:00:00Z
        assertEquals("2026-12-16T19:00:00.000Z", kunChegarasi("2026-12-17", false, plus5))
        assertEquals("2026-12-17T19:00:00.000Z", kunChegarasi("2026-12-17", true, plus5))
        assertEquals("2026-12-17T00:00:00.000Z", kunChegarasi("2026-12-17", false) { 0 })
        assertNull(kunChegarasi("17.12.2026", false, plus5)); assertNull(kunChegarasi("", false, plus5))
    }

    @Test fun audit_query_adds_dan_and_gacha_only_when_set() {
        val kun: (String, Boolean) -> String? = { d, k -> if (d.isBlank()) null else d + if (k) "-gacha" else "-dan" }
        val q = auditSoroq(7, KAuditFiltr(dan = "2026-12-01", gacha = "2026-12-05"), null, kun = kun)
        assertTrue(q.contains("dan=2026-12-01-dan")); assertTrue(q.contains("gacha=2026-12-05-gacha"))
        val bosh = auditSoroq(7, KAuditFiltr(), null, kun = kun)
        assertTrue(!bosh.contains("dan=") && !bosh.contains("gacha="))
    }

    // ---- document design
    @Test fun design_round_trips_and_sanitises() {
        DIZAYN_PRESETLAR.forEach { (k, d) ->
            val back = dizaynTozala(d.json()); assertEquals(d.shriftNom, back.shriftNom); assertEquals(d.daraja, back.daraja); assertEquals(k, d.preset)
        }
        val bad = dizaynTozala(obj("""{"shrift":{"nom":"Comic","olcham":999},"xonaPul":-4,"chegara":"zzz","zebraFon":"nope"}"""))
        assertEquals(14, bad.shriftOlcham); assertEquals(0, bad.xonaPul); assertEquals("thin", bad.chegara); assertEquals("F7F7F7", bad.zebraFon)
        assertEquals("Times New Roman", bad.shriftNom)
        assertEquals(DIZAYN_PRESETLAR.getValue("kontrastli").daraja, dizaynTozala(null).daraja)
    }

    @Test fun hex_colours_are_six_digits_uppercase() {
        assertEquals("BDD7EE", hex6("bdd7ee")); assertNull(hex6("#BDD7EE")); assertNull(hex6("12345")); assertNull(hex6(null))
    }

    @Test fun design_value_keeps_unknown_keys_and_writes_every_document_type_and_the_style() {
        val eski = buildJsonObject { put("bosqa_kalit", "saqla"); put("f2", "kok") }
        val mavzu = mavzularOqi(eski)
        assertEquals("kok", mavzu["f2"]); assertTrue(HUJJAT_TURLARI.keys.all { it in mavzu })
        val yangi = dizaynQiymat(eski, mavzu + ("f2" to "yashil"), DIZAYN_PRESETLAR.getValue("klassik"))
        assertEquals("saqla", (yangi["bosqa_kalit"] as JsonPrimitive).content); assertEquals("yashil", (yangi["f2"] as JsonPrimitive).content)
        assertNotNull(yangi["_uslub"])
        assertEquals(DIZAYN_PRESETLAR.getValue("klassik").daraja, dizaynTozala(yangi["_uslub"]).daraja)
    }

    @Test fun design_save_body_is_the_company_setting_post() {
        val q = buildJsonObject { put("f2", "kok") }
        assertEquals(obj("""{"kompaniya_id":7,"kalit":"hujjat.dizayn","qiymat":{"f2":"kok"},"operation_id":"o"}"""), KBody.dizayn(7, q, "o"))
    }
}
