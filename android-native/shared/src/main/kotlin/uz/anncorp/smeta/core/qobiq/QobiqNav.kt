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
    /** Sukut platforma (Android chaqiruvlari parametrsiz qoladi); Windows har chaqiruvda [QobiqPlatforma.WINDOWS] beradi. */
    val PLATFORMA: String get() = QobiqPlatforma.ANDROID.kod

    /** Server `functions/_shared/mobil-bilet.ts` `BILET_YOL` bilan bir xil: faqat `/admin/...` va oddiy so'rov qismi (200 belgigacha, `..` yo'q). */
    val BILET_YOL = Regex("^/admin(?:/[A-Za-z0-9_.~-]+)*(?:\\?[A-Za-z0-9_=&.%-]*)?$")

    fun biletYolYaroqli(y: String?): Boolean = y != null && y.length <= 200 && !y.contains("..") && BILET_YOL.matches(y)

    /** Hamma rol uchun birinchi ekran — reestrning uy bo'limi (sayt `QOBIQ_UY`); rolga qarab faqat ko'rinadigan bo'lim va asboblar farq qiladi. */
    fun birinchiEkran(r: QobiqReestr = QobiqIlova.reestr): String = r.uy.kod

    /** Telefon pastki tabbari / keng ekran relsi: reestr tartibida, `kim` va `platforma` filtri bilan. */
    fun tabbar(w: Workplace?, r: QobiqReestr = QobiqIlova.reestr, p: QobiqPlatforma = QobiqPlatforma.ANDROID): List<QobiqBolim> = QobiqBolimKorinish.tabbar(p.kod, QobiqBolimKorinish.kontekst(w), r)
    fun rels(w: Workplace?, r: QobiqReestr = QobiqIlova.reestr, p: QobiqPlatforma = QobiqPlatforma.ANDROID): List<QobiqBolim> = rels(QobiqBolimKorinish.kontekst(w), p, r)
    fun rels(k: QobiqKontekst, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> = QobiqBolimKorinish.rail(p.kod, k, r)

    /** Birinchi ekran shu foydalanuvchi uchun: reestrning `uy` bo'limi ko'rinsa o'sha, bo'lmasa birinchi ko'rinadigan bo'lim. */
    fun uy(k: QobiqKontekst, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): String = rels(k, p, r).let { v -> (v.firstOrNull { it.uy } ?: v.first()).kod }

    /** So'ralgan bo'lim shu foydalanuvchiga ko'rinsa — o'sha, aks holda uy bo'limi (yashirin bo'lim kod bilan ham ochilmaydi). */
    fun bolim(kod: String?, k: QobiqKontekst, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): String =
        rels(k, p, r).firstOrNull { it.kod == kod }?.kod ?: uy(k, p, r)

    /** Tabbar'da yo'q, lekin shu foydalanuvchiga ko'rinadigan bo'limlar (Kompaniya): saytdagidek Men orqali ochiladi. */
    fun menOrqali(w: Workplace?, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> = rels(w, r).filter { !it.tabbar }

    /** «+» tugmasi bandlari (reestr `qoshish`): [nishon] — nima ochiladi. `yol`dagi `/q/a/<kalit>?…` sayt sahifasi, `/q/bosh?yangi=1` — yangi suhbat. */
    data class Qoshish(val kod: String, val nom: String, val nishon: QobiqNishon)

    fun qoshish(mavjudModul: Set<String>, r: QobiqReestr = QobiqIlova.reestr, p: QobiqPlatforma = QobiqPlatforma.ANDROID): List<Qoshish> = r.qoshish.mapNotNull { b ->
        val n = when {
            b.yol != null -> hal(b.yol, mavjudModul, r, nom = b.nom, aniq = true, p = p)
            b.sahifa != null -> hal(b.sahifa, mavjudModul, r, nom = b.nom, p = p)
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
    fun hal(
        manzil: String, mavjudModul: Set<String>, r: QobiqReestr = QobiqIlova.reestr, nom: String? = null, aniq: Boolean = false,
        p: QobiqPlatforma = QobiqPlatforma.ANDROID,
    ): QobiqNishon {
        var m = manzil.trim()
        Regex("^https?://[^/]+").find(m)?.let { m = m.removeRange(it.range).ifEmpty { "/" } }
        m = m.substringBefore('#')
        val yol = m.substringBefore('?').trimEnd('/')
        val q = if (m.contains('?')) m.substringAfter('?') else null
        val s = sorov(q)
        return when {
            yol.startsWith("/q/a/") -> sahifa(yol.removePrefix("/q/a/"), q, s, mavjudModul, r, nom, aniq, p)
            yol == "/q" || yol.isEmpty() && m.startsWith("/") -> QobiqNishon.Bolim(birinchiEkran(r))
            yol.startsWith("/q/") -> qYol(yol.removePrefix("/q/"), s, r, nom, p)
            yol.startsWith("/admin/") -> sahifa(yol.removePrefix("/admin/"), q, s, mavjudModul, r, nom, aniq, p)
            yol == "/admin" -> QobiqNishon.Bolim(birinchiEkran(r))
            yol.startsWith("/") -> QobiqNishon.Yoq
            else -> sahifa(yol, q, s, mavjudModul, r, nom, aniq, p)
        }
    }

    private fun qYol(qism: String, p: Map<String, String>, r: QobiqReestr, nom: String?, pl: QobiqPlatforma): QobiqNishon {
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
            r.bolimlar(pl.kod).any { it.kod == bosh } -> QobiqNishon.Bolim(bosh)
            else -> QobiqNishon.Yoq   // Pult va noma'lum yo'llar: ilovada yo'q
        }
    }

    /** Sahifa kalitidan asbob: birinchi sahifasi shu kalit bo'lgan asbob, bo'lmasa shu kalitni o'z ichiga olgan birinchi asbob (reestr tartibida). */
    fun asbob(kalit: String, r: QobiqReestr = QobiqIlova.reestr): AsbobTavsif? {
        val a = AsbobKatalog.qur(r).second
        return a.firstOrNull { it.sahifalar.firstOrNull() == kalit } ?: a.firstOrNull { kalit in it.sahifalar }
    }

    /**
     * Sahifa kalitining SHU platformadagi o'z ekrani (rol filtrisiz): avval umumiy jadval ([QobiqPlatforma.sahifaJadvali]), so'ng birinchi sahifasi aynan shu kalit
     * bo'lgan katalog asbobining ekrani. Asbobning ikkinchi darajali sahifasi (masalan `mindmap`) asbob ekraniga TUSHIRILMAYDI — u aniq sahifa, saytda ochiladi.
     * Ikkala qobiq ham shu qoidadan foydalanadi (Windows'dagi «asbobning istalgan sahifasi» qoidasi olib tashlandi).
     */
    fun ekran(kalit: String, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): String? =
        p.sahifaJadvali[kalit] ?: asbob(kalit, r)?.takeIf { !it.ai && !it.keyin && it.sahifalar.firstOrNull() == kalit }?.let(p.asbobEkrani)

    private fun sahifa(kalitYol: String, q: String?, p: Map<String, String>, mavjud: Set<String>, r: QobiqReestr, nom: String?, aniq: Boolean, pl: QobiqPlatforma): QobiqNishon {
        val kalit = kalitYol.trim('/')
        if (kalit.isEmpty()) return QobiqNishon.Bolim(birinchiEkran(r))
        val bilet = "/admin/$kalit" + (q?.takeIf { it.isNotEmpty() }?.let { "?$it" } ?: "")
        val obyekt = p["obyekt"]?.takeIf { RAQAM.matches(it) }?.toLong()
        val aniqSorov = aniq || p.keys.any { it != "obyekt" && it != "loyiha" }
        val a = asbob(kalit, r)
        val sarlavha = nom ?: r.asbobNomlari[kalit] ?: a?.takeIf { it.sahifalar.firstOrNull() == kalit }?.nom ?: QobiqBitim.kabinetlar(r).firstOrNull { it.sahifa == kalit }?.nom
            ?: r.sahifaNomi(kalit) ?: a?.nom ?: "Sayt"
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
        pl.sahifaJadvali[kalit]?.takeIf { it in mavjud }?.let { return QobiqNishon.Modul(it, obyekt) }
        if (a != null) {
            if (a.ai) return QobiqNishon.Ai
            pl.asbobEkrani(a)?.takeIf { it in mavjud && a.sahifalar.firstOrNull() == kalit }?.let { return QobiqNishon.Modul(it, obyekt) }
        }
        return veb
    }

    /** Asbob plitkasi bosilganda: native ekran (shu platformada bor va rolga ochiq bo'lsa), AI, sayt sahifasi qobiq ichida yoki hech narsa (`keyin`). */
    fun asbobNishoni(a: AsbobTavsif, mavjudModul: Set<String>, p: QobiqPlatforma = QobiqPlatforma.ANDROID): QobiqNishon {
        val ekran = p.asbobEkrani(a)
        return when {
            a.keyin -> QobiqNishon.Yoq
            a.ai -> QobiqNishon.Ai
            ekran != null && ekran in mavjudModul -> QobiqNishon.Modul(ekran)
            else -> a.veb?.let { k -> "/admin/$k".takeIf(::biletYolYaroqli)?.let { QobiqNishon.Veb(it, a.nom) } } ?: QobiqNishon.Yoq
        }
    }

    /* ---------- Asboblar sahifasi ---------- */

    const val HAMMASI = "hammasi"

    /** Asboblar sahifasi saytdagidek (`AsboblarBolim.tsx`): tanlangan guruh chipi ([guruh], «hammasi» — hammasi) va nom + tavsif bo'yicha qidiruv. */
    fun katalog(asboblar: List<AsbobTavsif>, guruh: String, soz: String, tr: (String) -> String = { it }, r: QobiqReestr = QobiqIlova.reestr): List<Pair<AsbobGuruh, List<AsbobTavsif>>> {
        val s = searchKey(soz)
        return AsbobKatalog.qur(r).first.filter { guruh == HAMMASI || it.id == guruh }.map { g ->
            g to asboblar.filter { a -> a.guruh == g.id && (s.isEmpty() || listOf(a.nom, a.tavsif, tr(a.nom), tr(a.tavsif)).any { searchKey(it).contains(s) }) }
        }.filter { it.second.isNotEmpty() }
    }

    /** «Boshqa» guruhi (ikkala ilovada bir xil qoida): o'z ekrani bor, lekin katalogda asbobi yo'q va qobiqning o'z joyida turmaydigan ekranlar. */
    val BOSHQA_GURUH = AsbobGuruh("boshqa", "Boshqa", "Box", "dim")

    /**
     * [ekranlar] — shu foydalanuvchiga ochiq o'z ekranlari (platforma kodlari, tartibi saqlanadi); [asboblar] — Asboblar sahifasida unga KO'RINADIGAN
     * katalog asboblari (ko'rinmaydigan asbobning ekrani «Boshqa»da qoladi, yo'qolmaydi). Natija qo'lda yozilmaydi: ekranlar − asboblar ekrani − qobiq joylari.
     */
    fun boshqa(ekranlar: List<String>, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr, asboblar: List<AsbobTavsif> = AsbobKatalog.qur(r).second): List<String> =
        boshqa(ekranlar, asboblar.mapNotNull(p.asbobEkrani).toSet(), p)

    /** Xuddi shu qoida, asboblar ekrani tayyor to'plam sifatida ([asbobEkranlari]). */
    fun boshqa(ekranlar: List<String>, asbobEkranlari: Set<String>, p: QobiqPlatforma): List<String> =
        ekranlar.distinct().filter { it !in asbobEkranlari && it !in p.qobiqJoylari }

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

    /** Ikkala ilova uchun bitta qoida: bo'lim shu platformada o'z ekraniga ega bo'lsa ([QobiqPlatforma.menNativ]) — o'sha, bo'lmasa sayt sahifasi qobiq ichida. */
    fun menAmal(kod: String, p: QobiqPlatforma = QobiqPlatforma.ANDROID): MenAmal = when {
        kod !in p.menNativ -> MenAmal.Veb(menVebYol(kod))
        kod == "bildirish" -> MenAmal.Bildirishnoma
        kod == "kompaniyalarim" -> MenAmal.IshJoyi
        else -> MenAmal.Sozlamalar
    }

    /** Profil tugmasi / Men tabining tepasi: shu platformada shu foydalanuvchi ocha oladigan sozlama qatlamlari (reestr `sozlama.qatlamlar`, rels tartibida). */
    fun sozlamaQatlamlari(k: QobiqKontekst, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> {
        val qatlamlar = r.sozlamaQatlamlari(p.kod).map { it.kod }.toSet()
        return rels(k, p, r).filter { it.kod in qatlamlar }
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
     * Qobiq qidiruvi ikkala ilovada BIR XIL: bo'limlar shu platforma relsidan, sozlamalar = Men bo'limlari + (Kompaniya ko'rinsa) Kompaniya bo'limlari.
     * [asboblar] — shu foydalanuvchiga chiqadigan katalog asboblari.
     */
    fun qobiqda(
        q: String, obyektlar: List<Pair<Long, String>>, asboblar: List<AsbobTavsif>, joy: Workplace?, p: QobiqPlatforma,
        tr: (String) -> String = { it }, ruxsatlar: Set<String>? = null, cheklov: Int = 6, r: QobiqReestr = QobiqIlova.reestr,
    ): QobiqQidiruvNatija {
        val bolimlar = QobiqNav.rels(QobiqBolimKorinish.kontekst(joy), p, r)
        val sozlamalar = QobiqNav.menBolimlari(r) + if (bolimlar.any { it.kod == QobiqKompaniya.QATLAM }) QobiqKompaniya.bolimlar(joy, ruxsatlar, r) else emptyList()
        return qidir(q, obyektlar, asboblar, QobiqBitim.kabinetlar(r), bolimlar, sozlamalar, tr, cheklov)
    }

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
    /**
     * Bilet yo'li (`/admin/...`) -> saytning yangi qobiqdagi oddiy manzili: bilet berilmasa (demo, oflayn, rad) sahifa shu manzil bilan ochiladi va sayt o'zi kirishni so'raydi.
     * `/admin/suhbatlar?…` -> `/q/bosh?…`, `/admin/akkaunt?bolim=<k>` -> `/q/men/<k>`, `/admin/kompaniya` -> `/q/kompaniya`, qolgani `/admin/<k>` -> `/q/a/<k>`.
     */
    /** Sahifa ilova ichida ochilmaganda (Windows: brauzer yo'q; Android: Kompaniya zaxirasi) — ikkala ilovada bir xil matn (sayt i18n kaliti). */
    const val TASHQI_MATN = "Bu bo'lim saytda ochiladi (kirishingiz saqlanadi)"
    const val TASHQI_TUGMA = "Saytda ochish"

    fun saytYol(biletYol: String): String {
        val yol = biletYol.substringBefore('?')
        val q = biletYol.substringAfter('?', "").takeIf { it.isNotEmpty() }
        val qism = yol.removePrefix("/admin").trim('/')
        val bolim = q?.split('&')?.firstOrNull { it.startsWith("bolim=") }?.removePrefix("bolim=")
        return when {
            qism == "suhbatlar" -> "/q/bosh" + (q?.let { "?$it" } ?: "")
            qism == "akkaunt" -> "/q/men" + (bolim?.let { "/$it" } ?: "")
            qism == "kompaniya" -> "/q/kompaniya"
            qism.isEmpty() -> "/q"
            else -> "/q/a/$qism" + (q?.let { "?$it" } ?: "")
        }
    }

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
