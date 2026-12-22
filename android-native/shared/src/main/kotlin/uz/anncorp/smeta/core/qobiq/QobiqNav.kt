package uz.anncorp.smeta.core.qobiq

import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.suhbat.SuhbatRoyxat
import uz.anncorp.smeta.feature.ombor.searchKey

/*
 * QOBIQ NAVIGATSIYASI (Android; Windows ham ishlata oladi) — saytning `/q` qobig'i bilan BIR muhit. Bu yerda ikkinchi menyu ta'rifi YO'Q:
 * bo'limlar, asboblar, sozlama bo'limlari, «+» bandlari va chiplar faqat `qobiq-reestr.json` nusxasidan o'qiladi ([QobiqIlova.reestr]).
 * Ilovaga xos yagona bilim — qaysi sahifaning shu platformada o'z ekrani borligi ([AsbobKatalog.NATIV], [QobiqIlova.ANDROID_MODUL]);
 * o'z ekrani yo'q sahifa qobiq ICHIDA sayt sahifasi bo'lib ochiladi ([QobiqNishon.Veb]), tashqi brauzerda emas.
 */

/** Bitta joy (sahifa kaliti, `/q/...` yoki `/admin/...` yo'li) ilovada qayerda ochiladi. */
sealed interface QobiqNishon {
    /** Qobiq bo'limi (pastki tab): bosh, suhbat, asboblar, ai, men. */
    data class Bolim(val kod: String) : QobiqNishon
    /** O'z ekrani bor modul (`ModuleCatalog` kodi); [obyektId] berilsa ekran shu obyekt bilan ochiladi. */
    data class Modul(val kod: String, val obyektId: Long? = null) : QobiqNishon
    /** Obyekt kartasi. */
    data class Obyekt(val id: Long) : QobiqNishon
    /** Native bitim ekrani; [kabinetKod] — reestrdagi kabinet filtri (`null` = hamma bitimlar). */
    data class Bitim(val kabinetKod: String?) : QobiqNishon
    /** Sozlama qatlami bo'limi: `men` yoki `kompaniya`; [kod] `null` — qatlamning o'zi. */
    data class Sozlama(val qatlam: String, val kod: String?) : QobiqNishon
    /** QURAI AI (Jarvis). */
    data object Ai : QobiqNishon
    /** Sayt sahifasi qobiq ichida: [biletYol] — `/admin/...` (bir martalik bilet shu yo'lga), [nom] — tepa paneldagi sarlavha (o'zbekcha kalit matn). */
    data class Veb(val biletYol: String, val nom: String) : QobiqNishon
    /** Ochib bo'lmaydi (reestrda yo'q, yaroqsiz yo'l yoki `keyin`). */
    data object Yoq : QobiqNishon
}

object QobiqNav {
    const val PLATFORMA = "android"

    /** Server `functions/_shared/mobil-bilet.ts` `BILET_YOL` bilan bir xil: faqat `/admin/...` va oddiy so'rov qismi (200 belgigacha, `..` yo'q). */
    val BILET_YOL = Regex("^/admin(?:/[A-Za-z0-9_.~-]+)*(?:\\?[A-Za-z0-9_=&.%-]*)?$")

    fun biletYolYaroqli(y: String?): Boolean = y != null && y.length <= 200 && !y.contains("..") && BILET_YOL.matches(y)

    /** Hamma rol uchun birinchi ekran — reestrning uy bo'limi (sayt `QOBIQ_UY`); rolga qarab faqat ko'rinadigan bo'lim va asboblar farq qiladi. */
    fun birinchiEkran(r: QobiqReestr = QobiqIlova.reestr): String = r.uy.kod

    /** Telefon pastki tabbari / keng ekran relsi: reestr tartibida, `kim` va `platforma` filtri bilan. */
    fun tabbar(w: Workplace?, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> = QobiqBolimKorinish.tabbar(PLATFORMA, QobiqBolimKorinish.kontekst(w), r)
    fun rels(w: Workplace?, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> = QobiqBolimKorinish.rail(PLATFORMA, QobiqBolimKorinish.kontekst(w), r)

    /** Tabbar'da yo'q, lekin shu foydalanuvchiga ko'rinadigan bo'limlar (Kompaniya): saytdagidek Men orqali ochiladi. */
    fun menOrqali(w: Workplace?, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> = rels(w, r).filter { !it.tabbar }

    /** «+» tugmasi bandlari (reestr `qoshish`): [nishon] — nima ochiladi. `yol`dagi `/q/a/<kalit>?…` sayt sahifasi, `/q/bosh?yangi=1` — yangi suhbat. */
    data class Qoshish(val kod: String, val nom: String, val nishon: QobiqNishon)

    fun qoshish(mavjudModul: Set<String>, r: QobiqReestr = QobiqIlova.reestr): List<Qoshish> = r.qoshish.mapNotNull { b ->
        val n = when {
            b.yol != null -> hal(b.yol, mavjudModul, r, nom = b.nom, aniq = true)
            b.sahifa != null -> hal(b.sahifa, mavjudModul, r, nom = b.nom)
            else -> QobiqNishon.Yoq
        }
        if (n == QobiqNishon.Yoq) null else Qoshish(b.kod, b.nom, n)
    }

    /** Yangi suhbat sahifasi (ilovada yaratish oynasi yo'q: sayt sahifasi qobiq ichida). */
    const val YANGI_SUHBAT = "/admin/suhbatlar?yangi=1"

    private val RAQAM = Regex("^\\d{1,12}$")

    /** `a=1&b=2` -> xarita (kalit/qiymat dekodlanmaydi: faqat oddiy belgilar o'tadi, boshqasi tashlanadi). */
    private fun sorov(q: String?): Map<String, String> = q.orEmpty().split('&').mapNotNull { p ->
        val i = p.indexOf('=')
        if (i <= 0) null else p.substring(0, i) to p.substring(i + 1)
    }.toMap()

    /**
     * Manzil -> nishon. [manzil]: sahifa kaliti (`f2-reestr`), `/admin/<kalit>[?…]`, `/q/<bo'lim>`, `/q/a/<kalit>[?…]`, `/q/bosh?o=<id>`,
     * `/q/bitim[?s=<kod>]`, `/q/kompaniya/<kod>`, `/q/men/<kod>`; to'liq URL bo'lsa faqat yo'l qismi olinadi (xost TEKSHIRILMAYDI — bu faqat ilova ichidagi yo'naltirish).
     * [mavjudModul] — shu rolga ko'rinadigan `ModuleCatalog` kodlari. [aniq] = true: so'rov qismi (masalan `?yangi=1`) native ekran bera olmaydigan aniq amal —
     * sayt sahifasi ochiladi. So'rovida `obyekt`dan boshqa parametr bo'lgan manzil ham aniq hisoblanadi (bitta hujjat/xat/taqdim).
     */
    fun hal(manzil: String, mavjudModul: Set<String>, r: QobiqReestr = QobiqIlova.reestr, nom: String? = null, aniq: Boolean = false): QobiqNishon {
        var m = manzil.trim()
        Regex("^https?://[^/]+").find(m)?.let { m = m.removeRange(it.range).ifEmpty { "/" } }
        m = m.substringBefore('#')
        val yol = m.substringBefore('?').trimEnd('/')
        val q = if (m.contains('?')) m.substringAfter('?') else null
        val p = sorov(q)
        return when {
            yol.startsWith("/q/a/") -> sahifa(yol.removePrefix("/q/a/"), q, p, mavjudModul, r, nom, aniq)
            yol == "/q" || yol.isEmpty() && m.startsWith("/") -> QobiqNishon.Bolim(birinchiEkran(r))
            yol.startsWith("/q/") -> qYol(yol.removePrefix("/q/"), p, r, nom)
            yol.startsWith("/admin/") -> sahifa(yol.removePrefix("/admin/"), q, p, mavjudModul, r, nom, aniq)
            yol == "/admin" -> QobiqNishon.Bolim(birinchiEkran(r))
            yol.startsWith("/") -> QobiqNishon.Yoq
            else -> sahifa(yol, q, p, mavjudModul, r, nom, aniq)
        }
    }

    private fun qYol(qism: String, p: Map<String, String>, r: QobiqReestr, nom: String?): QobiqNishon {
        val bolak = qism.split('/')
        val bosh = bolak.first()
        return when {
            bosh == "bitim" -> QobiqNishon.Bitim(p["s"]?.takeIf { k -> QobiqBitim.kabinetlar(r).any { it.kod == k } })
            // Yangi suhbat va bitta suhbat oynasi: ilovada o'z chat ekrani yo'q — sayt sahifasi qobiq ichida.
            (bosh == "bosh" || bosh == "suhbat") && p["yangi"] == "1" -> QobiqNishon.Veb(YANGI_SUHBAT, nom ?: "Yangi chat")
            (bosh == "bosh" || bosh == "suhbat") && p["s"] != null ->
                uz.anncorp.smeta.core.suhbat.SuhbatYol.bilet(p.getValue("s"))?.let { QobiqNishon.Veb(it, nom ?: "Suhbat") } ?: QobiqNishon.Bolim("suhbat")
            bosh == "bosh" && p["o"]?.let { RAQAM.matches(it) } == true -> QobiqNishon.Obyekt(p.getValue("o").toLong())
            bosh == "obyektlar" && bolak.getOrNull(1)?.let { RAQAM.matches(it) } == true -> QobiqNishon.Obyekt(bolak[1].toLong())
            bosh == "suhbatlar" -> QobiqNishon.Bolim("suhbat")
            bosh == "men" || bosh == "kompaniya" -> {
                val kod = bolak.getOrNull(1)?.takeIf { k -> r.sozlamaBolimlari(bosh).any { it.kod == k } }
                if (kod == null && bosh == "men") QobiqNishon.Bolim("men") else QobiqNishon.Sozlama(bosh, kod)
            }
            r.bolimlar(PLATFORMA).any { it.kod == bosh } -> QobiqNishon.Bolim(bosh)
            else -> QobiqNishon.Yoq   // Pult va noma'lum yo'llar: ilovada yo'q
        }
    }

    /** Sahifa kalitidan asbob: birinchi sahifasi shu kalit bo'lgan asbob, bo'lmasa shu kalitni o'z ichiga olgan birinchi asbob (reestr tartibida). */
    fun asbob(kalit: String, r: QobiqReestr = QobiqIlova.reestr): AsbobTavsif? {
        val a = AsbobKatalog.qur(r).second
        return a.firstOrNull { it.sahifalar.firstOrNull() == kalit } ?: a.firstOrNull { kalit in it.sahifalar }
    }

    private fun sahifa(kalitYol: String, q: String?, p: Map<String, String>, mavjud: Set<String>, r: QobiqReestr, nom: String?, aniq: Boolean): QobiqNishon {
        val kalit = kalitYol.trim('/')
        if (kalit.isEmpty()) return QobiqNishon.Bolim(birinchiEkran(r))
        val bilet = "/admin/$kalit" + (q?.takeIf { it.isNotEmpty() }?.let { "?$it" } ?: "")
        val obyekt = p["obyekt"]?.takeIf { RAQAM.matches(it) }?.toLong()
        val aniqSorov = aniq || p.keys.any { it != "obyekt" && it != "loyiha" }
        val a = asbob(kalit, r)
        val sarlavha = nom ?: r.asbobNomlari[kalit] ?: a?.nom ?: QobiqBitim.kabinetlar(r).firstOrNull { it.sahifa == kalit }?.nom ?: "Sayt"
        val veb = if (biletYolYaroqli(bilet)) QobiqNishon.Veb(bilet, sarlavha) else QobiqNishon.Yoq
        if (aniqSorov) return veb
        // Qobiqning o'z joylari: sayt ham ularni bo'lim sifatida ochadi.
        when (kalit) {
            "bugun" -> return QobiqNishon.Bolim("bosh")
            "suhbatlar" -> return QobiqNishon.Bolim("suhbat")
            "kompaniya" -> return QobiqNishon.Sozlama("kompaniya", null)
            "akkaunt" -> return QobiqNishon.Bolim("men")
        }
        QobiqBitim.kabinetlar(r).firstOrNull { it.sahifa == kalit }?.let { return QobiqNishon.Bitim(it.kod) }
        QobiqIlova.ANDROID_MODUL[kalit]?.takeIf { it in mavjud }?.let { return QobiqNishon.Modul(it, obyekt) }
        if (a != null) {
            if (a.ai) return QobiqNishon.Ai
            a.androidModul?.takeIf { it in mavjud && a.sahifalar.firstOrNull() == kalit }?.let { return QobiqNishon.Modul(it, obyekt) }
        }
        return veb
    }

    /** Asbob plitkasi bosilganda: native modul (rolga ochiq bo'lsa), AI, sayt sahifasi qobiq ichida yoki hech narsa (`keyin`). */
    fun asbobNishoni(a: AsbobTavsif, mavjudModul: Set<String>): QobiqNishon = when (AsbobKatalog.yol(a, mavjudModul = mavjudModul)) {
        AsbobKatalog.Yol.NATIV -> QobiqNishon.Modul(a.androidModul!!)
        AsbobKatalog.Yol.AI -> QobiqNishon.Ai
        AsbobKatalog.Yol.VEB -> a.veb?.let { k -> "/admin/$k".takeIf(::biletYolYaroqli)?.let { QobiqNishon.Veb(it, a.nom) } } ?: QobiqNishon.Yoq
        AsbobKatalog.Yol.KEYIN -> QobiqNishon.Yoq
    }

    /* ---------- Men (sozlama qatlami) ---------- */

    /** Men bo'limlari reestr tartibida (`sozlama.bolimlar`, qatlam `men`). */
    fun menBolimlari(r: QobiqReestr = QobiqIlova.reestr): List<QobiqSozlamaBolim> = r.sozlamaBolimlari("men")

    /** Men bo'limining sayt sahifasi (SOZLAMA_XARITASI: `/admin/akkaunt?bolim=<kod>`); token — `/admin/tokenlar`, korzinka — `/admin/korzinka`. */
    fun menVebYol(kod: String): String = when (kod) {
        "token" -> "/admin/tokenlar"
        "korzinka" -> "/admin/korzinka"
        "imzo" -> "/admin/imzo"
        else -> "/admin/akkaunt?bolim=$kod"
    }

    /** Men bo'limi bosilganda nima ochiladi: ilovaning o'z ekrani bor bo'lsa — o'sha, bo'lmasa sayt sahifasi qobiq ichida. */
    sealed interface MenAmal {
        /** Ilova sozlamalari ekrani (profil, til, mavzu, qulf, seanslar). */
        data object Sozlamalar : MenAmal
        /** Bildirishnomalar qutisi. */
        data object Bildirishnoma : MenAmal
        /** Ish joyini almashtirish oynasi. */
        data object IshJoyi : MenAmal
        data class Veb(val biletYol: String) : MenAmal
    }

    fun menAmal(kod: String): MenAmal = when (kod) {
        "profil", "pin", "seans", "korinish" -> MenAmal.Sozlamalar
        "bildirish" -> MenAmal.Bildirishnoma
        "kompaniyalarim" -> MenAmal.IshJoyi
        else -> MenAmal.Veb(menVebYol(kod))
    }

    /* ---------- «≤3 bosish» qoidasi ---------- */

    /**
     * Bosh ekrandan (Bosh tabi) shu nishongacha nechta bosish: tab (1) -> plitka/qator (2) -> [obyekt tanlash yoki ichki bo'lim (3)].
     * Qidiruv bundan ham qisqa (qidiruv tugmasi + natija = 2), lekin qoida qidiruvsiz ham bajarilishi kerak.
     */
    fun bosishlar(n: QobiqNishon, tabbarKodlari: Set<String>, obyektTanlanadi: Boolean = false): Int = when (n) {
        is QobiqNishon.Bolim -> if (n.kod in tabbarKodlari) 1 else 2            // Kompaniya: Men -> Kompaniya
        is QobiqNishon.Modul -> 2 + if (obyektTanlanadi) 1 else 0                // Asboblar -> plitka [-> obyekt]
        is QobiqNishon.Veb -> 2                                                  // Asboblar -> plitka (sahifa qobiq ichida)
        QobiqNishon.Ai -> 1                                                      // AI tabi
        is QobiqNishon.Obyekt -> 1                                               // Bosh ro'yxatidagi qator (Bosh — birinchi ekran)
        is QobiqNishon.Bitim -> 2                                                // Suhbat -> Bitimlar / Asboblar -> kabinet
        is QobiqNishon.Sozlama -> if (n.qatlam == "men") (if (n.kod == null) 1 else 2) else (if (n.kod == null) 2 else 3)
        QobiqNishon.Yoq -> 0
    }

    const val ENG_KOP_BOSISH = 3
}

/** Bosh va Suhbat chiplari (reestr `boshChiplari` / `suhbatChiplari`): chip faqat ichida narsa bo'lsa chiqadi — saytdagi `boshChiplari()` bilan bir xil. */
object QobiqChiplar {
    data class Chip(val kod: String, val nom: String, val soni: Int)

    fun bosh(obyektSoni: Int, chatSoni: Int, r: QobiqReestr = QobiqIlova.reestr): List<Chip> {
        val son = mapOf("hammasi" to obyektSoni + chatSoni, "obyektlar" to obyektSoni, "odamlar" to chatSoni)
        return r.boshChiplari.map { Chip(it.kod, it.nom, son[it.kod] ?: 0) }.filter { it.soni > 0 }
    }

    /** Suhbat: hozircha ma'lumotda faqat «Shaxsiy» (1:1 va shaxsiy guruh) ajraladi (sayt `suhbatSinfi`); qolganlari ma'lumot paydo bo'lguncha yashirin. */
    fun suhbat(jami: Int, shaxsiy: Int, r: QobiqReestr = QobiqIlova.reestr): List<Chip> {
        val son = mapOf("hammasi" to jami, "shaxsiy" to shaxsiy)
        return r.suhbatChiplari.map { Chip(it.kod, it.nom, son[it.kod] ?: 0) }.filter { it.soni > 0 }
    }

    /** Bosh chipi ro'yxatni qanday toraytiradi (sayt `aralashRoyxat`): `obyektlar` — faqat obyektlar, `odamlar` — faqat suhbatlar. */
    fun <T> boshFiltr(qatorlar: List<T>, chip: String, obyektmi: (T) -> Boolean): List<T> = when (chip) {
        "obyektlar" -> qatorlar.filter(obyektmi)
        "odamlar" -> qatorlar.filterNot(obyektmi)
        else -> qatorlar
    }
}

/** Butun reestr bo'yicha qidiruv natijasi: obyektlar, asboblar, bitim kabinetlari, bo'limlar va sozlama bo'limlari (saytdagi palitra kabi). */
data class QobiqQidiruvNatija(
    val obyektlar: List<Pair<Long, String>> = emptyList(),
    val asboblar: List<AsbobTavsif> = emptyList(),
    val bitimlar: List<QobiqBitimKabinet> = emptyList(),
    val bolimlar: List<QobiqBolim> = emptyList(),
    val sozlamalar: List<QobiqSozlamaBolim> = emptyList(),
) {
    val bosh: Boolean get() = obyektlar.isEmpty() && asboblar.isEmpty() && bitimlar.isEmpty() && bolimlar.isEmpty() && sozlamalar.isEmpty()
}

object QobiqQidiruvHamma {
    /**
     * [asboblar] va [bolimlar], [sozlamalar] — chaqiruvchi rol filtri bilan bergan ro'yxatlar (ko'rinmaydigan narsa topilmaydi).
     * [tr] — joriy til tarjimasi: nom o'zbekcha manba matni bo'yicha HAM, tarjimasi bo'yicha HAM topiladi (lotin/kirill farqsiz, `searchKey`).
     */
    fun qidir(
        q: String, obyektlar: List<Pair<Long, String>>, asboblar: List<AsbobTavsif>, bitimKabinetlar: List<QobiqBitimKabinet>,
        bolimlar: List<QobiqBolim>, sozlamalar: List<QobiqSozlamaBolim>, tr: (String) -> String = { it }, cheklov: Int = 6,
    ): QobiqQidiruvNatija {
        val s = searchKey(q)
        if (s.isEmpty()) return QobiqQidiruvNatija()
        fun mos(vararg matn: String?): Boolean = matn.filterNotNull().any { searchKey(it).contains(s) || searchKey(tr(it)).contains(s) }
        return QobiqQidiruvNatija(
            obyektlar.filter { !SuhbatRoyxat.sinovNomiMi(it.second) && searchKey(it.second).contains(s) }.take(cheklov),
            asboblar.filter { !it.keyin && (mos(it.nom, it.tavsif) || it.sahifalar.any { k -> searchKey(k).contains(s) }) }.take(cheklov),
            bitimKabinetlar.filter { mos(QobiqBitim.GURUH_NOMI, it.nom) || searchKey(it.sahifa).contains(s) },
            bolimlar.filter { mos(it.nom) },
            sozlamalar.filter { mos(it.nom, it.izoh) }.take(cheklov),
        )
    }
}

/**
 * Sayt sahifasi qobiq ICHIDA (WebView): sayt ilova ichida ekanini `lib/app-embed.ts` orqali biladi (User-Agent `QURAIApp/<versiya>` va/yoki `app=android`)
 * va o'z yon menyusi / yuqori panelini yashiradi; `tema` — ilova mavzusi, `k` — tanlangan ish joyi. Maxfiy narsa manzilda YO'Q.
 */
object QobiqVeb {
    const val UA_BELGI = "QURAIApp/"

    /** Bilet yo'liga ilova belgilarini qo'shadi (bor bo'lsa takrorlamaydi). Natija server `BILET_YOL` naqshiga mos qoladi. */
    fun embedYol(yol: String, kompaniyaId: Long?, tun: Boolean): String {
        if (yol.contains("app=android")) return yol
        val qism = buildList {
            add("app=android")
            if (kompaniyaId != null && kompaniyaId > 0) add("k=$kompaniyaId")
            add("tema=" + if (tun) "dark" else "light")
        }.joinToString("&")
        return yol + (if (yol.contains('?')) "&" else "?") + qism
    }

    /**
     * Ilova ichidan kelgan sayt yo'li -> bilet so'raladigan yo'l: `/admin/...` o'zi, `/q/a/<kalit>` -> `/admin/<kalit>` (server bileti faqat `/admin/...` ni qabul qiladi);
     * boshqa yoki yaroqsiz yo'l — null (hech narsa ochilmaydi, tashqi brauzerga ham chiqilmaydi).
     */
    fun biletYolga(yol: String): String? {
        val y = yol.trim().let { if (it.startsWith("/q/a/")) "/admin/" + it.removePrefix("/q/a/") else it }
        return y.takeIf(QobiqNav::biletYolYaroqli)
    }

    private fun uri(url: String): java.net.URI? = runCatching { java.net.URI(url) }.getOrNull()

    /** Faqat o'z saytimizning https sahifalari qobiq ichida ochiladi ([zaxiraXostlar] — domen ko'chishi zaxiralari). */
    fun ozXost(url: String, asos: String, zaxiraXostlar: List<String> = emptyList()): Boolean {
        val u = uri(url) ?: return false
        val b = uri(asos) ?: return false
        if (u.scheme != "https" || u.host == null) return false
        return u.host.equals(b.host, ignoreCase = true) || zaxiraXostlar.any { u.host.equals(it, ignoreCase = true) }
    }

    enum class Amal { QOL, TASHQI, RAD }

    /** O'z xosti — qobiq ichida; http(s)/mailto/tel — ilova ichidagi oddiy ko'rgich yoki tizim; qolgani (intent:, file:, javascript:) rad. */
    fun navAmal(url: String, asos: String, zaxiraXostlar: List<String> = emptyList()): Amal {
        if (ozXost(url, asos, zaxiraXostlar)) return Amal.QOL
        val sx = uri(url)?.scheme?.lowercase()
        return if (sx == "https" || sx == "http" || sx == "mailto" || sx == "tel") Amal.TASHQI else Amal.RAD
    }

    /** Veb sessiya tugaganda (yoki ekran qayta yaratilganda) jim qayta kirish uchun yo'l: foydalanuvchi turgan sahifa (o'z xosti, `/admin...`), bo'lmasa [zaxira]. */
    fun qaytaBiletYol(joriyUrl: String?, zaxira: String, kompaniyaId: Long?, tun: Boolean, asos: String, zaxiraXostlar: List<String> = emptyList()): String {
        if (joriyUrl == null || !ozXost(joriyUrl, asos, zaxiraXostlar)) return zaxira
        val u = uri(joriyUrl) ?: return zaxira
        val yol = u.rawPath.orEmpty()
        if (!yol.startsWith("/admin")) return zaxira
        val pq = embedYol(yol + (u.rawQuery?.takeIf { it.isNotEmpty() }?.let { "?$it" } ?: ""), kompaniyaId, tun)
        return if (QobiqNav.biletYolYaroqli(pq)) pq else zaxira
    }

    /** Sahifaning o'z API so'roviga server 401 berdi: veb sessiya tugagan (ilova API'si `/api/mobil/` bunga kirmaydi). */
    fun sessiyaTugadi(status: Int, sorovUrl: String, asos: String, zaxiraXostlar: List<String> = emptyList()): Boolean {
        if (status != 401 || !ozXost(sorovUrl, asos, zaxiraXostlar)) return false
        val p = uri(sorovUrl)?.rawPath.orEmpty()
        return p.startsWith("/api/") && !p.startsWith("/api/mobil/")
    }

    /** Qayta bilet so'rash oralig'i: [oraliqMs] da ko'pi bilan bir marta. */
    fun yangilashMumkin(oxirgi: Long, hozir: Long, oraliqMs: Long = 20_000L): Boolean = oxirgi == 0L || hozir - oxirgi >= oraliqMs

    /** Sahifa brauzerda yasagan fayl (blob) uchun xavfsiz nom: sahifa bergan nom, bo'lmasa turiga qarab. */
    fun faylNomi(nom: String?, mime: String): String {
        val toza = nom?.substringAfterLast('/')?.substringAfterLast('\\')?.filter { it.isLetterOrDigit() || it in "._- ()" }?.trim().orEmpty()
        if (toza.isNotEmpty() && toza.contains('.')) return toza.take(120)
        val kengaytma = when {
            mime.contains("pdf") -> "pdf"
            mime.contains("spreadsheetml") || mime.contains("excel") -> "xlsx"
            mime.contains("wordprocessingml") || mime.contains("msword") -> "docx"
            mime.contains("zip") -> "zip"
            mime.contains("csv") -> "csv"
            mime.contains("png") -> "png"
            mime.contains("jpeg") || mime.contains("jpg") -> "jpg"
            mime.startsWith("text/") -> "txt"
            else -> "bin"
        }
        return toza.ifEmpty { "hujjat" }.take(100) + "." + kengaytma
    }
}
