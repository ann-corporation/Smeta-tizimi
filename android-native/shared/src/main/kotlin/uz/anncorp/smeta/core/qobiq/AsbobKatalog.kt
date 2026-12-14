package uz.anncorp.smeta.core.qobiq

/*
 * «Asboblar» sahifasi variant A (Telegram) prototipidagidek: 6 guruh (07_VARIANT_A_TELEGRAM.html `TG` / `TOOLS`). Har asbob:
 *  - [ilovaId]: Windows `Mod.id` / umumiy QNav bandi (o'z ekrani bor);
 *  - [androidModul]: Android `ModuleCatalog` kodi (o'z ekrani bor; rol ruxsati o'sha katalogda);
 *  - [veb]: saytdagi `/admin/<veb>` sahifasi — o'z ekrani yo'q platformada bir martalik bilet bilan ochiladi («Veb» belgisi);
 *  - [keyin]: prototipda «Keyin» — sayt ham hali qurmagan, bosilmaydi;
 *  - [ai]: AI ishchi — AI (Jarvis) joyiga olib boradi;
 *  - [reestr]: shu asbob qoplaydigan `qobiq-reestr.json` sahifa kaliti (test: reestrdagi hech bir asbob tushib qolmaydi).
 * Reestr (`QobiqIlova.ILOVA_ID/ANDROID_MODUL`) o'zgarmaydi: bu — alohida qatlam.
 */
data class AsbobGuruh(val id: String, val nom: String)

data class AsbobTavsif(
    val id: String, val guruh: String, val nom: String, val tavsif: String,
    val ilovaId: String? = null, val androidModul: String? = null, val veb: String? = null,
    val keyin: Boolean = false, val ai: Boolean = false, val reestr: String? = null,
)

object AsbobKatalog {
    val guruhlar = listOf(
        AsbobGuruh("smeta", "Smeta va narx"), AsbobGuruh("ijro", "Ijro va hujjat"), AsbobGuruh("moliya", "Moliya"),
        AsbobGuruh("ombor", "Ombor va ta'minot"), AsbobGuruh("kadr", "Kadr"), AsbobGuruh("ai", "AI ishchilar"),
    )

    val asboblar: List<AsbobTavsif> = listOf(
        AsbobTavsif("smeta-studiya", "smeta", "Smeta studiyasi", "Smeta qatorlarini tahrirlash va narxlash", veb = "smeta-studio", reestr = "smeta-studio"),
        AsbobTavsif("smeta-fakt", "smeta", "Smeta va fakt", "Smeta daraxti, qidiruv va qator fakti", ilovaId = "smeta", androidModul = "smeta", veb = "holat", reestr = "holat"),
        AsbobTavsif("narx", "smeta", "Narx manbalari", "Narx manbasi, dalil va nazorat", ilovaId = "narx", androidModul = "narx", veb = "narx-manbalari", reestr = "narxlar"),
        AsbobTavsif("normativ", "smeta", "Normativ qidiruv", "ShNK, KMK va resurs normalari bo'yicha qidirish", veb = "smeta-narxlash"),
        AsbobTavsif("zamena", "smeta", "Zamena va qo'shimcha ish", "Material almashtirish va qo'shimcha ishlar", androidModul = "resurs", veb = "smeta-studio"),
        AsbobTavsif("versiya", "smeta", "Smeta versiyalari", "Versiyalarni solishtirish va qaytarish", veb = "holat"),
        AsbobTavsif("kalk", "smeta", "Kalkulyatsiya (KP, GTD)", "Tijorat taklifi va bojxona kalkulyatsiyasi", keyin = true),

        AsbobTavsif("fakt", "ijro", "Fakt kiritish", "Bajarilgan ish hajmini kiritish", ilovaId = "fakt", androidModul = "fakt", veb = "fakt", reestr = "fakt"),
        AsbobTavsif("foto", "ijro", "Foto-dalil", "Ishga foto va dalil biriktirish", ilovaId = "foto", androidModul = "foto", veb = "foto"),
        AsbobTavsif("f2", "ijro", "F-2 akt", "Bajarilgan ishlar aktini tayyorlash va imzolash", ilovaId = "f2", androidModul = "f2", veb = "f2-tayyorlash", reestr = "f2-tayyorlash"),
        AsbobTavsif("aosr", "ijro", "AOSR", "Yashirin ishlar dalolatnomalari", androidModul = "aosr", veb = "aosr", reestr = "aosr"),
        AsbobTavsif("nakop", "ijro", "Nakopitelniy", "Boshidan jami bajarilgan ishlar ro'yxati", ilovaId = "nakop", androidModul = "nakop", veb = "nakopitelniy"),
        AsbobTavsif("paket", "ijro", "Hujjat paketi va Disk", "Tayyor hujjatlarni yig'ish va saqlash", ilovaId = "hujjat", androidModul = "hujjat", veb = "documents", reestr = "documents"),
        AsbobTavsif("aylanish", "ijro", "Hujjat aylanishi", "Kiruvchi, xat va tasdiq navbati", ilovaId = "aylanish", androidModul = "tasdiq", veb = "hujjat-aylanish"),
        AsbobTavsif("nazorat", "ijro", "Texnik nazorat", "Texnadzor qabuli va qarori", androidModul = "nazorat", veb = "nazorat"),
        AsbobTavsif("naryad", "ijro", "Naryad", "Brigada topshirig'i", androidModul = "naryad", veb = "naryad"),
        AsbobTavsif("sxema", "ijro", "Ijro sxemalari", "Razbivka va ijro sxemalari", keyin = true),

        AsbobTavsif("rahbar", "moliya", "Rahbar paneli", "Obyektlar bo'yicha pul va bajarilish", androidModul = "rahbar", veb = "dashboard"),
        AsbobTavsif("pul", "moliya", "Pul va to'lov", "To'lov, xarajat va hisoblar", ilovaId = "moliya", androidModul = "moliya", veb = "moliya", reestr = "moliya"),
        AsbobTavsif("svod", "moliya", "Shartnoma svodi", "Shartnoma, bajarilgan va qoldiq summalar", ilovaId = "tomonlar", veb = "shartnoma-liniya", reestr = "shartnoma-liniya"),
        AsbobTavsif("sverka", "moliya", "Akt-sverka", "Kontragent bilan solishtirma hisob", veb = "solishtiruv", reestr = "solishtiruv"),
        AsbobTavsif("qarzdor", "moliya", "Qarzdorlik", "Postavshik va subpudrat qarzlari", ilovaId = "qarzdor", androidModul = "qarzdor", veb = "qarzdorlik"),
        AsbobTavsif("f3", "moliya", "F-3 sotuv", "Sotuv shakli va to'lovlar bog'lash", keyin = true),
        AsbobTavsif("buxg", "moliya", "Buxgalteriya", "Hisob-kitob va soliq hisoboti", keyin = true),

        AsbobTavsif("ombor", "ombor", "Ombor qoldig'i", "Material qoldig'i va minimal zaxira", ilovaId = "ombor", androidModul = "ombor", veb = "logistika", reestr = "logistika"),
        AsbobTavsif("m29", "ombor", "M-29 material sarfi", "Ish bo'yicha material sarfi hisoboti", ilovaId = "m29", androidModul = "m29", veb = "m29", reestr = "m29"),
        AsbobTavsif("taminot", "ombor", "Ta'minot buyurtmalari", "Zayavka va yetkazuvchilarga buyurtma", ilovaId = "zayavka", androidModul = "tender", veb = "zayavka"),
        AsbobTavsif("transport", "ombor", "Transport", "Tashish xarajatlari va marshrutlar", keyin = true),

        AsbobTavsif("xodim", "kadr", "Xodimlar", "Ro'yxat, lavozim va obyektga biriktirish", androidModul = "hr", veb = "erp"),
        AsbobTavsif("tabel", "kadr", "Tabel", "Ish vaqti hisobi", keyin = true),
        AsbobTavsif("ishhaqi", "kadr", "Ish haqi", "Hisoblash va to'lov qaydnomasi", keyin = true),

        AsbobTavsif("ai-f2", "ai", "F-2 tekshiruvchi", "F-2 ni smeta va fakt bilan solishtiradi", ai = true),
        AsbobTavsif("ai-aosr", "ai", "AOSR tekshiruvchi", "Yetishmayotgan yashirin ish aktlarini topadi", ai = true),
        AsbobTavsif("ai-kunlik", "ai", "Kunlik nazoratchi", "Har kuni obyektlar bo'yicha qisqa xulosa", ai = true),
    )

    fun guruhNomi(id: String): String = guruhlar.firstOrNull { it.id == id }?.nom ?: id

    /** Bir asbob platformada qanday ochiladi. */
    enum class Yol { NATIV, VEB, AI, KEYIN }

    /** [mavjudIdlar] — platformaning o'z ekranlari (Windows `Mod.ids`); Android o'z modul kodlarini [mavjudModul] bilan beradi (rol ruxsati o'sha yerda hal bo'lgan). */
    fun yol(a: AsbobTavsif, mavjudIdlar: Set<String>? = null, mavjudModul: Set<String>? = null): Yol = when {
        a.keyin -> Yol.KEYIN
        a.ai -> Yol.AI
        mavjudIdlar != null && a.ilovaId != null && a.ilovaId in mavjudIdlar -> Yol.NATIV
        mavjudModul != null && a.androidModul != null && a.androidModul in mavjudModul -> Yol.NATIV
        a.veb != null -> Yol.VEB
        else -> Yol.KEYIN
    }

    /** Android'da shu moduli bor, lekin rol ko'ra olmaydigan asbob chizilmaydi (kulrang plitka yo'q). */
    fun androidKorinadimi(a: AsbobTavsif, katalogModul: Set<String>, korinadiganModul: Set<String>): Boolean =
        a.androidModul == null || a.androidModul !in katalogModul || a.androidModul in korinadiganModul

    fun guruhlab(royxat: List<AsbobTavsif> = asboblar): List<Pair<AsbobGuruh, List<AsbobTavsif>>> =
        guruhlar.map { g -> g to royxat.filter { it.guruh == g.id } }.filter { it.second.isNotEmpty() }
}
