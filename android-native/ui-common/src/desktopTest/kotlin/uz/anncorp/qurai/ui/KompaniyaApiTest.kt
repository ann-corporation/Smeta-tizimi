package uz.anncorp.qurai.ui

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import uz.anncorp.qurai.ui.components.QTone
import uz.anncorp.qurai.ui.kompaniya.ARXIV_JADVAL
import uz.anncorp.qurai.ui.kompaniya.KAuditFiltr
import uz.anncorp.qurai.ui.kompaniya.KAuditKursor
import uz.anncorp.qurai.ui.kompaniya.KBody
import uz.anncorp.qurai.ui.kompaniya.KFail
import uz.anncorp.qurai.ui.kompaniya.KIntegratsiya
import uz.anncorp.qurai.ui.kompaniya.KKorzinka
import uz.anncorp.qurai.ui.kompaniya.KModul
import uz.anncorp.qurai.ui.kompaniya.KKirishTaklif
import uz.anncorp.qurai.ui.kompaniya.KOdamProfil
import uz.anncorp.qurai.ui.kompaniya.KOdamTaklif
import uz.anncorp.qurai.ui.kompaniya.KTashqiTaklif
import uz.anncorp.qurai.ui.kompaniya.OdamQiymatTuri
import uz.anncorp.qurai.ui.kompaniya.odamQiymatTuri
import uz.anncorp.qurai.ui.kompaniya.odamTaklifXatoKaliti
import uz.anncorp.qurai.ui.kompaniya.tashqiTaklifXatoKaliti
import uz.anncorp.qurai.ui.kompaniya.KOut
import uz.anncorp.qurai.ui.kompaniya.KRes
import uz.anncorp.qurai.ui.kompaniya.KTransport
import uz.anncorp.qurai.ui.kompaniya.KompaniyaApi
import uz.anncorp.qurai.ui.kompaniya.auditSoroq
import uz.anncorp.qurai.ui.kompaniya.integratsiyaHolati
import uz.anncorp.qurai.ui.kompaniya.isoEpochDay
import uz.anncorp.qurai.ui.kompaniya.korzinkaQolganKun
import uz.anncorp.qurai.ui.kompaniya.matn
import uz.anncorp.qurai.ui.kompaniya.pulMatn
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** The Kompaniya sections send exactly the bodies the site's React code sends, read the answers the site reads and fail with clear kinds (offline / step-up / stale / forbidden). */
class KompaniyaApiTest {
    private fun obj(s: String): JsonObject = Json.parseToJsonElement(s).jsonObject

    private class Fake(val answer: KRes) : KTransport {
        var path = ""; var method = ""; var body: JsonObject? = null
        override suspend fun call(path: String, method: String, body: JsonObject?): KRes { this.path = path; this.method = method; this.body = body; return answer }
    }
    private fun api(f: Fake) = KompaniyaApi(f, 7, { "op-1" })
    private fun ok(s: String) = KRes(200, Json.parseToJsonElement(s))

    @Test fun profil_reads_the_site_shape_and_sends_only_changed_fields_with_the_version() = runBlocking {
        val f = Fake(ok("""{"ok":true,"profil":{"id":7,"nom":"NT","toliq_nom":"NT MChJ","inn":"123456789","manzil":null,"versiya":4,"stir_holat":"rad","stir_sabab":"x"}}"""))
        val p = (api(f).profil() as KOut.Ok).v
        assertEquals("/api/company?profile=7", f.path); assertEquals("GET", f.method)
        assertEquals(4L, p.versiya); assertEquals("", p.manzil); assertEquals("rad", p.stirHolat)
        f.body = null
        val r = api(f).profilYangila(p, mapOf("manzil" to "Navoiy", "telefon" to "+998"))
        assertIs<KOut.Ok<Unit>>(r)
        assertEquals("POST", f.method); assertEquals("/api/company", f.path)
        assertEquals(obj("""{"action":"profile_update","kompaniya_id":7,"expected_version":4,"manzil":"Navoiy","telefon":"+998","operation_id":"op-1"}"""), f.body)
    }

    @Test fun member_commands_use_the_site_actions() {
        assertEquals(obj("""{"action":"member_role","azolik_id":5,"rol":"pto","operation_id":"o"}"""), KBody.azoRol(5, "pto", "o"))
        assertEquals(obj("""{"action":"member_remove","azolik_id":5,"operation_id":"o"}"""), KBody.azoOchir(5, "o"))
        assertEquals(obj("""{"action":"member_add","kompaniya_id":7,"login":"ali","rol":"prorab","operation_id":"o"}"""), KBody.azoQosh(7, "ali", "prorab", "o"))
        assertEquals(obj("""{"action":"stir_yubor","kompaniya_id":7,"inn":"123456789","operation_id":"o"}"""), KBody.stirYubor(7, "123456789", "o"))
    }

    @Test fun odam_taklifi_uses_the_sites_member_invite_and_detects_the_phone_fallback() = runBlocking {
        assertEquals(obj("""{"action":"member_invite","kompaniya_id":7,"qiymat":"@ali_01","rol":"prorab"}"""), KBody.odamTaklif(7, "@ali_01", "prorab"))
        val f = Fake(ok("""{"ok":true,"taklif_id":4,"holat":"kutilmoqda","profil":{"id":9,"ism":"Ali","username":"ali_01"}}"""))
        val r = api(f).odamTaklifYubor("  @ali_01 ", "prorab")
        assertEquals("/api/company", f.path); assertEquals("POST", f.method)
        assertEquals(obj("""{"action":"member_invite","kompaniya_id":7,"qiymat":"@ali_01","rol":"prorab"}"""), f.body)
        assertEquals(KOdamProfil("Ali", "ali_01"), (r as KOdamTaklif.Yuborildi).profil)
        val tel = api(Fake(KRes(404, Json.parseToJsonElement("""{"ok":false,"code":"TOPILMADI","telefon_taklif":true,"telefon":"+998901234567"}"""), "TOPILMADI"))).odamTaklifYubor("+998901234567", "pto")
        assertEquals("+998901234567", (tel as KOdamTaklif.TelefonKerak).telefon)
        val yoq = api(Fake(KRes(404, Json.parseToJsonElement("""{"ok":false,"code":"TOPILMADI"}"""), "TOPILMADI"))).odamTaklifYubor("ali_01", "pto")
        assertEquals("Bunday foydalanuvchi topilmadi.", odamTaklifXatoKaliti((yoq as KOdamTaklif.Xato).xato.code))
        assertIs<KOdamTaklif.Xato>(api(Fake(KRes(0, null))).odamTaklifYubor("ali_01", "pto"))
        assertEquals(obj("""{"amal":"yarat","kompaniya_id":7,"ism":"Ali","telefon":"+998901234567","rol":"pto"}"""), KBody.kirishTaklif(7, "Ali", "+998901234567", "pto"))
        val k = Fake(ok("""{"ok":true,"taklif_id":1,"kod":"AB12CD34","havola":"https://x/taklif/t"}"""))
        assertEquals(KKirishTaklif("AB12CD34", "https://x/taklif/t"), (api(k).kirishTaklifYarat(" Ali ", "+998901234567", "pto") as KOut.Ok).v)
        assertEquals("/api/kirish-taklif", k.path)
    }

    @Test fun odam_qiymat_turi_matches_the_site() {
        assertEquals(OdamQiymatTuri.USERNAME, odamQiymatTuri("@ali")); assertEquals(OdamQiymatTuri.USERNAME, odamQiymatTuri("ali_01"))
        assertEquals(OdamQiymatTuri.EMAIL, odamQiymatTuri("ali@firma.uz")); assertEquals(OdamQiymatTuri.TELEFON, odamQiymatTuri("+998 90 123 45 67"))
        assertEquals(OdamQiymatTuri.NOANIQ, odamQiymatTuri("")); assertEquals(OdamQiymatTuri.NOANIQ, odamQiymatTuri("ali")); assertEquals(OdamQiymatTuri.NOANIQ, odamQiymatTuri("Ali Valiyev"))
    }

    @Test fun tashqi_kompaniya_taklifi_uses_the_sites_kompaniya_taklif_bodies() = runBlocking {
        assertEquals(obj("""{"operation_id":"o","amal":"yarat","kompaniya_id":7,"shartnoma_tomon_id":5,"taklif_rol":"Pudratchi"}"""), KBody.tashqiTaklifYarat(7, 5, "123456789", "Firma", "Pudratchi", "Subpudratchi", "o"))
        assertEquals(obj("""{"operation_id":"o","amal":"yarat","kompaniya_id":7,"inn":"123456789","nom":"Firma","taklif_rol":"Pudratchi","qabul_rol":"Subpudratchi"}"""), KBody.tashqiTaklifYarat(7, null, "123456789", "Firma", "Pudratchi", "Subpudratchi", "o"))
        assertEquals(obj("""{"operation_id":"o","amal":"yarat","kompaniya_id":7,"nom":"Firma","taklif_rol":"Pudratchi","qabul_rol":"Subpudratchi"}"""), KBody.tashqiTaklifYarat(7, null, null, "Firma", "Pudratchi", "Subpudratchi", "o"))
        assertEquals(obj("""{"operation_id":"o","amal":"bekor","kompaniya_id":7,"aloqa_id":3}"""), KBody.tashqiTaklifBekor(7, 3, "o"))
        val r = Fake(ok("""{"ok":true,"takliflar":[{"id":3,"havola_holat":"ochiq","qabul_nom":"Firma","qabul_rol":"Subpudratchi","muddati_otgan":false,"qabul_kompaniya_nom":null},{"x":1}]}"""))
        val royxat = (api(r).tashqiTakliflar() as KOut.Ok).v
        assertEquals("/api/kompaniya-taklif?bolim=royxat&kompaniya_id=7", r.path); assertEquals("GET", r.method)
        assertEquals(listOf(KTashqiTaklif(3, "ochiq", "Firma", "Subpudratchi", false)), royxat)
        val tm = Fake(ok("""{"ok":true,"tomonlar":[{"id":1,"nom":"A","rol":"Sub","shartnoma_raqam":"12","taklif_bor":false},{"id":2,"nom":"B","rol":"Sub","taklif_bor":true}]}"""))
        assertEquals(listOf(1L), (api(tm).tashqiTomonlar() as KOut.Ok).v.map { it.id })
        assertEquals("/api/kompaniya-taklif?bolim=tomonlar&kompaniya_id=7", tm.path)
        val y = Fake(ok("""{"ok":true,"id":8,"kod":"KOD","havola":"https://x/kompaniya-taklif/KOD"}"""))
        assertEquals("https://x/kompaniya-taklif/KOD", (api(y).tashqiTaklifYarat(null, null, "Firma", "Pudratchi", "Subpudratchi") as KOut.Ok).v.havola)
        assertEquals("op-1", y.body!!["operation_id"].toString().trim('"'))
        assertEquals("INN (9 raqam) kiriting.", tashqiTaklifXatoKaliti("INN_KERAK"))
    }

    @Test fun azolar_come_from_the_membership_table_and_trim_the_login() = runBlocking {
        val f = Fake(ok("""{"ok":true,"qatorlar":[{"azolik_id":3,"foydalanuvchi_id":9,"login":"ali","ism":null,"email":"a@b.c","rol":"prorab","holat":"faol"},{"foreign":1}]}"""))
        val a = (api(f).azolar() as KOut.Ok).v
        assertEquals(1, a.size); assertEquals("ali", a[0].nom)
        assertEquals(obj("""{"jadval":"t2_azolik_royxat","filtr":"kompaniya_id=eq.7","tartib":"login.asc","limit":500}"""), f.body)
        api(f).azoQosh("  ali ", "pto")
        assertEquals("ali", f.body!!["login"].toString().trim('"'))
    }

    @Test fun module_toggle_is_the_company_override_with_its_own_version() {
        val own = KModul("narx", "Narx", null, true, "company", 6)
        val def = KModul("moliya", "Moliya", null, false, "default", 3)
        val a = KBody.modulOzgartir(7, own, false, "o")
        assertEquals("capability_override_set", a["action"].toString().trim('"')); assertEquals("6", a["expected_version"].toString()); assertEquals("\"off\"", a["holat"].toString())
        assertEquals("0", KBody.modulOzgartir(7, def, true, "o")["expected_version"].toString())
        assertEquals("\"company\"", a["scope"].toString()); assertEquals("7", a["scope_id"].toString()); assertEquals("7", a["kompaniya_id"].toString())
    }

    @Test fun f2_mode_and_modules_use_the_existing_reads() = runBlocking {
        assertEquals(obj("""{"kompaniya_id":7,"kalit":"f2.tasdiq_rejimi","qiymat":"korporativ","operation_id":"o"}"""), KBody.f2Rejimi(7, "korporativ", "o"))
        val f = Fake(ok("""{"ok":true,"kompaniya_id":7,"mavqe":"pudratchi","f2_tasdiq_rejimi":"qaysidir","yozish_mumkin":true,"sozlamalar":{"hujjat.dizayn":{"qiymat":{"a":1}}}}"""))
        val s = (api(f).sozlama() as KOut.Ok).v
        assertEquals("/api/kompaniya-sozlama?kompaniya_id=7", f.path)
        assertNull(s.f2Rejimi); assertTrue(s.yozishMumkin); assertTrue(s.dizaynBor)
        val m = Fake(ok("""{"ok":true,"natija":{"ok":true,"modullar":[{"kod":"narx","nom":"Narx","holat":"on","manba":"company","versiya":2}]}}"""))
        val ms = (api(m).modullar() as KOut.Ok).v
        assertEquals(obj("""{"soro":"modul_holat_v1","kompaniya_id":7}"""), m.body); assertTrue(ms[0].yoqilgan)
    }

    @Test fun audit_query_is_keyset_paged_and_encoded() = runBlocking {
        assertEquals("audit_jurnal=7&limit=50", auditSoroq(7, KAuditFiltr(), null))
        assertEquals("audit_jurnal=7&limit=50&modul=f2&kim=Ali%20V&hujjat=%D0%90%D0%BA%D1%82&oldin_vaqt=2026-12-01T10%3A00%3A00Z&oldin_id=99",
            auditSoroq(7, KAuditFiltr(kim = " Ali V ", modul = "f2", hujjat = "Акт"), KAuditKursor("2026-12-01T10:00:00Z", 99)))
        val f = Fake(ok("""{"ok":true,"qatorlar":[{"id":5,"vaqt":"2026-12-01T10:00:00Z","kim_nom":"Ali","kanal":"web","modul":"f2","amal":"yaratdi","pul_keyin":1500000.5,"oldin":{"a":1}}],"yana_bor":true,"keyingi":{"vaqt":"2026-12-01T09:00:00Z","id":4},"modullar":["f2","fakt"]}"""))
        val s = (api(f).audit(KAuditFiltr(), null) as KOut.Ok).v
        assertTrue(s.yanaBor); assertEquals(KAuditKursor("2026-12-01T09:00:00Z", 4), s.keyingi); assertEquals(listOf("f2", "fakt"), s.modullar)
        assertEquals("GET", f.method); assertEquals(1500000.5, s.qatorlar[0].pulKeyin)
    }

    @Test fun korzinka_restore_and_delete_use_archive_actions_only_for_archive_tables() {
        val arx = KKorzinka(3, "L", "t2_loyiha", "2026-12-01", null)
        val eski = KKorzinka(4, "S", "t2_shaxsiy_smeta", "2026-12-01", null)
        assertEquals(obj("""{"amal":"arxivdan_tiklash_v1","tur":"loyiha","id":3}"""), KBody.korzinkaTiklash(arx))
        assertEquals(obj("""{"amal":"arxiv_butunlay_v1","tur":"loyiha","id":3}"""), KBody.korzinkaButunlay(arx))
        assertEquals(obj("""{"amal":"korzinkadan_tiklash","jadval":"t2_shaxsiy_smeta","id":4}"""), KBody.korzinkaTiklash(eski))
        assertEquals(obj("""{"amal":"butunlay_ochirish","jadval":"t2_shaxsiy_smeta","id":4}"""), KBody.korzinkaButunlay(eski))
        assertEquals(setOf("t2_loyiha", "t2_shartnoma", "t2_kontragent", "t2_aosr", "t2_akt"), ARXIV_JADVAL.keys)
        assertEquals(obj("""{"jadval":"t2_korzinka","filtr":"kompaniya_id=eq.7","tartib":"ochirilgan_vaqt.desc","limit":500}"""), KBody.korzinka(7))
    }

    @Test fun korzinka_days_left_match_the_site_rule() {
        val del = isoEpochDay("2026-12-01T10:00:00Z")!!
        assertEquals(30L, korzinkaQolganKun("2026-12-01T10:00:00Z", del))
        assertEquals(20L, korzinkaQolganKun("2026-12-01T10:00:00Z", del + 10))
        assertEquals(0L, korzinkaQolganKun("2026-12-01T10:00:00Z", del + 99))
        assertNull(korzinkaQolganKun("nope", del)); assertNull(korzinkaQolganKun(null, del))
        assertEquals(0L, isoEpochDay("1970-01-01")); assertEquals(19723L, isoEpochDay("2024-01-01"))
    }

    @Test fun failures_are_typed_and_worded_for_the_user() = runBlocking {
        val t = { s: String -> s }
        val off = api(Fake(KRes(0, null))).azoRol(1, "pto") as KOut.Fail
        assertEquals(KFail.OFFLINE, off.kind); assertTrue(off.matn(t).contains("onlayn"))
        val step = api(Fake(KRes(403, obj("""{"ok":false,"code":"STEP_UP_KERAK"}"""), "STEP_UP_KERAK"))).azoRol(1, "pto") as KOut.Fail
        assertEquals(KFail.STEP_UP, step.kind)
        val stale = api(Fake(KRes(409, obj("""{"ok":false,"code":"STALE_VERSION"}""")))).azoRol(1, "pto") as KOut.Fail
        assertEquals(KFail.STALE, stale.kind)
        val deny = api(Fake(KRes(403, obj("""{"ok":false,"code":"AUTHORIZATION_DENIED"}""")))).azoRol(1, "pto") as KOut.Fail
        assertEquals(KFail.FORBIDDEN, deny.kind)
        val last = api(Fake(KRes(400, obj("""{"ok":false,"code":"LAST_DIRECTOR"}""")))).azoOchir(1) as KOut.Fail
        assertTrue(last.matn(t).contains("oxirgi direktor"))
        val srv = api(Fake(KRes(200, obj("""{"ok":false,"xabar":"Tasdiqlangan hujjat bor"}""")))).korzinkaTiklash(KKorzinka(1, "x", "t2_obyekt", "", null)) as KOut.Fail
        assertEquals("Tasdiqlangan hujjat bor", srv.matn(t))
        val bad = api(Fake(ok("""{"ok":true}"""))).profil() as KOut.Fail
        assertEquals("BAD_ANSWER", bad.code)
    }

    @Test fun integration_not_configured_is_never_shown_as_connected() {
        assertEquals("Sozlanmagan" to QTone.Neutral, integratsiyaHolati(KIntegratsiya("a", "A", false, "healthy", null, null)))
        assertEquals("Soz" to QTone.Ok, integratsiyaHolati(KIntegratsiya("a", "A", true, "healthy", null, null)))
        assertEquals(QTone.Danger, integratsiyaHolati(KIntegratsiya("a", "A", true, "down", null, null)).second)
    }

    @Test fun recorded_amounts_are_shown_as_stored() {
        assertEquals("1 500 000,50", pulMatn(1500000.5)); assertEquals("-12", pulMatn(-12.0)); assertEquals("0", pulMatn(0.0)); assertEquals("999", pulMatn(999.0))
    }
}
