package uz.anncorp.smeta.core.qobiq

import uz.anncorp.smeta.core.i18n.SiteI18n

/*
 * «Asboblar» sahifasi, Variant A (Telegram). Guruh, asbob, ikonka, tavsif va ko'rinish `qobiq-reestr.json` ning `asbobKatalog` bo'limidan o'qiladi
 * (saytdagi bilan BIR XIL nusxa; `frontend/scripts/qobiq-reestr-ilova.mjs` yozadi). Ilova o'zi asbob o'ylab topmaydi.
 * Matnlar (nom, tavsif, guruh nomi) saytning mavjud i18n nusxasidan (`SiteI18n`, kalit = o'zbekcha matn).
 *
 * Ilovaga xos faqat BITTA narsa: qaysi asbobning shu platformada o'z ekrani bor ([NATIV]: kod -> Windows `Mod.id` / Android `ModuleCatalog` kodi).
 * O'z ekrani yo'q asbob hozirgidek zaxira yo'l bilan ochiladi: [AsbobTavsif.veb] bor bo'lsa bir martalik bilet bilan sayt sahifasi («Veb»),
 * AI guruhi — Jarvis, sahifasi yo'q (`keyin`) — bosilmaydi.
 */
data class AsbobGuruh(val id: String, val nom: String, val ikon: String = "", val rang: String = "accent")

data class AsbobTavsif(
    val id: String, val guruh: String, val nom: String, val tavsif: String, val ikon: String = "",
    /** Saytdagi sahifa kalitlari (reestr tartibida). */
    val sahifalar: List<String> = emptyList(),
    val ilovaId: String? = null, val androidModul: String? = null,
    val keyin: Boolean = false, val ai: Boolean = false,
    val ichkiSahifa: String? = null,
) {
    /** Saytdagi sahifa (`/admin/<veb>`): ilovada o'z ekrani yo'q platformada ochiladi. Sayt ham ko'rsatadigan birinchi sahifa. */
    val veb: String? get() = ichkiSahifa ?: sahifalar.firstOrNull()
}

object AsbobKatalog {
    /** Asbob kodi -> shu ilovadagi o'z ekrani (Windows `Mod.id`, Android `ModuleCatalog` kodi). Ro'yxatda yo'q asbob — veb yoki «Keyin». */
    data class Nativ(val ilovaId: String? = null, val androidModul: String? = null)

    val NATIV: Map<String, Nativ> = linkedMapOf(
        "smeta-fakt" to Nativ("smeta", "smeta"),
        "narx" to Nativ("narx", "narx"),
        "zamena" to Nativ("zamena", "resurs"),
        "fakt" to Nativ("fakt", "fakt"),
        "foto" to Nativ("foto", "foto"),
        "f2" to Nativ("f2", "f2"),
        "aosr" to Nativ("aosr", "aosr"),
        "nakop" to Nativ("nakop", "nakop"),
        "paket" to Nativ("hujjat", "f2reestr"),     // Android: F-2 reestri (paket shu ekrandan yig'iladi)
        "disk" to Nativ(ilovaId = "hujjat", androidModul = "hujjat"),    // Disk o'z ekrani: Android va Windows (Hujjatlar ichidagi DiskScreen, /api/hujjat-maydoni)
        "buxg" to Nativ("buxg", "buxgalteriya"),
        "sotuv" to Nativ("sotuv", "sotuv"),
        "aylanish" to Nativ("aylanish", "tasdiq"),
        "naryad" to Nativ("naryad", "naryad"),
        "maydon" to Nativ("maydon", "maydon"),     // Bugun / Hafta / Brigada / Remark / Jurnal
        "rahbar" to Nativ("rahbar", "rahbar"),
        "pul" to Nativ("moliya", "moliya"),
        "svod" to Nativ("tomonlar", "svod"),
        "qarzdor" to Nativ("qarzdor", "qarzdor"),
        "ombor" to Nativ("ombor", "ombor"),
        "m29" to Nativ("m29", "m29"),
        "taminot" to Nativ("zayavka", "tender"),
        "xodim" to Nativ("xodim", "xodim"),
        "tabel" to Nativ("tabel", "tabel"),         // Xodimlar ekranining Tabel bo'limi (ui-common KadrBolimi)
        "ishhaqi" to Nativ("ishhaqi", "ishhaqi"),   // o'sha ekranning Ish haqi bo'limi
        // Umumiy ekranlar (ui-common `asbob`, `dala`, `kabinet`, `bitim`): Windows'da `Mod`, Android'da [ANDROID_YOL] marshruti.
        "versiya" to Nativ("versiya"),
        "sub-ajratish" to Nativ("sub-ajratish"),
        "subchilar" to Nativ("subpudrat"),          // bosh pudratchi tomoni
        "subpudrat" to Nativ("subpudratchi"),       // subpudratchining o'z ishi
        "loyihachi" to Nativ("loyihachi"),
        "chizma" to Nativ("chizma"),
        "qabul" to Nativ("taqdimlar"),
        "murojaat" to Nativ("murojaatlar"),
        "sverka" to Nativ("sverka"),
        "f3" to Nativ("f3"),
        "kontragent" to Nativ("kontragent"),
        "bitimlar" to Nativ("bitimlar"),
        "taminot-nazorat" to Nativ("taminot-nazorat"),
        "transport" to Nativ("transport"),
    )

    /**
     * Android: moduli yo'q, lekin ilovada o'z ekrani bor asbob -> NavHost marshruti (`/` bilan boshlanmaydi). Sahifa havolasi orqali ochiladiganlari
     * [nativMarshrut] da; bu yerdagilar asbob KODI bilan ochiladi, chunki sayt sahifasi bir nechta asbobga umumiy yoki so'rovli.
     */
    val ANDROID_YOL: Map<String, String> = linkedMapOf(
        "versiya" to "asbob/versiya",
        "sub-ajratish" to "asbob/sub-ajratish",
        "subchilar" to "bitim-kabinet/subpudrat",
        "chizma" to "asbob/chizma",
        "sverka" to "dala/sverka",
        "f3" to "asbob/f3",
        "kontragent" to "asbob/kontragent",
        "taminot-nazorat" to "asbob/taminot-nazorat",
    )

    /** Umumiy qoidaning ([QobiqNav.asbobNishoni], [asosiy]) Android'dagi oxirgi qadami: modul ekrani, umumiy ekran marshruti, bitimlar ro'yxati yoki sayt sahifasi. Plitka, qidiruv va «Oxirgi» bitta shu qoidada. */
    fun androidNishoni(a: AsbobTavsif, asosiy: QobiqNishon): QobiqNishon =
        ANDROID_YOL[a.id]?.let { QobiqNishon.Veb(it, a.nom) } ?: if (a.id == "bitimlar") QobiqNishon.Bitim(null) else asosiy

    /** Android'da asbob o'z ekranida ochiladimi («Veb» belgisi shunga qarab qo'yiladi). */
    fun androidNativmi(a: AsbobTavsif, korinadiganModul: Set<String>): Boolean = when (val n = androidNishoni(a, QobiqNav.asbobNishoni(a, korinadiganModul))) {
        is QobiqNishon.Modul, is QobiqNishon.Bitim -> true
        is QobiqNishon.Veb -> !n.biletYol.startsWith("/") || nativMarshrut(n.biletYol) != null
        else -> a.ai
    }

    const val AI_GURUH = "ai"

    /** Reestrdan (sinov uchun berilgan nusxadan ham) ilova katalogini quradi. */
    fun qur(r: QobiqReestr): Pair<List<AsbobGuruh>, List<AsbobTavsif>> {
        val k = r.asbobKatalog
        val g = k.guruhlar.map { AsbobGuruh(it.kod, it.nom, it.ikon, it.rang) }
        val a = k.asboblar.map { t ->
            val n = NATIV[t.kod]
            val ai = t.guruh == AI_GURUH
            AsbobTavsif(
                t.kod, t.guruh, t.nom, t.tavsif, t.ikon, t.sahifalar, n?.ilovaId, n?.androidModul,
                keyin = t.keyin || (t.sahifalar.isEmpty() && !ai), ai = ai, ichkiSahifa = t.vebSahifa.takeIf { t.ichki },
            )
        }
        return g to a
    }

    private val qurilgan by lazy { qur(QobiqIlova.reestr) }

    val guruhlar: List<AsbobGuruh> get() = qurilgan.first
    val asboblar: List<AsbobTavsif> get() = qurilgan.second

    fun guruhNomi(id: String): String = guruhlar.firstOrNull { it.id == id }?.nom ?: id

    /** Matnlar saytning i18n nusxasidan: [til] `uz` | `ru` | `en` (boshqasi — o'zbekcha). */
    fun nomi(a: AsbobTavsif, til: String?): String = SiteI18n.t(a.nom, til)
    fun tavsifi(a: AsbobTavsif, til: String?): String = SiteI18n.t(a.tavsif, til)
    fun guruhNomi(g: AsbobGuruh, til: String?): String = SiteI18n.t(g.nom, til)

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
