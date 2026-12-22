package uz.anncorp.smeta.core.qobiq

/*
 * «Bosh» va «Men» TARKIBI — ikkala ilova (Windows keng ekran: ro'yxat ustuni + o'ng oyna; Android telefon: bitta ustun) shu yerdan chizadi.
 * Saytdagi manba: `frontend/src/qobiq/bolimlar.tsx` (Bosh ro'yxati: tepa qatorlar, chiplar, qadalganlar), `BoshOynalar.tsx` (Bugun: Holat,
 * Sizdan kutilmoqda, Oxirgi ochilganlar, Tez amallar). Bu yerda faqat TARKIB (qaysi qator, qaysi tartib, nima ochiladi); ko'rinish ilovada.
 * Matnlar saytning o'zbekcha kaliti (`SiteI18n` tarjima qiladi). Raqamlar serverdan keladi — bu yerda hech narsa hisoblanmaydi.
 */
object QobiqBoshTarkib {
    /** Bosh ro'yxati tepasidagi qadalgan qator. [belgi] — lucide nomi. [birUstunda] — faqat bitta ustunli ko'rinishda (o'ng oyna yo'q joyda) chiqadi. */
    data class Tepa(val kod: String, val nom: String, val belgi: String, val birUstunda: Boolean = false)

    const val KUTILMOQDA = "kutilmoqda"
    const val AI = "ai"
    const val TARMOQ = "tarmoq"
    const val OBYEKTLAR = "obyektlar"
    const val BUGUN = "bugun"

    /** Saytdagi tartib: Kutilmoqda, QURAI AI, Tarmoq va hamkorlar, Barcha obyektlar. «Bugun» — o'ng oyna ko'rinmaydigan tor ekranda unga yo'l. */
    val TEPA: List<Tepa> = listOf(
        Tepa(KUTILMOQDA, "Kutilmoqda", "Clock"),
        Tepa(AI, "QURAI AI", "Bot"),
        Tepa(TARMOQ, "Tarmoq va hamkorlar", "Handshake"),
        Tepa(OBYEKTLAR, "Barcha obyektlar", "ChartColumn"),
        Tepa(BUGUN, "Bugun", "CalendarCheck", birUstunda = true),
    )

    fun tepa(birUstun: Boolean): List<Tepa> = TEPA.filter { birUstun || !it.birUstunda }

    /**
     * Tepa qator qayerga olib boradi, agar qobiqning o'z oynasi bo'lmasa: QURAI AI — AI bo'limi, Tarmoq va hamkorlar — Bitimlar ro'yxati.
     * Kutilmoqda / Barcha obyektlar / Bugun — Bosh ichidagi oyna (null: chaqiruvchi o'z oynasini ochadi).
     */
    fun tepaNishon(kod: String): QobiqNishon? = when (kod) {
        AI -> QobiqNishon.Ai
        TARMOQ -> QobiqNishon.Bitim(null)
        else -> null
    }

    /** «Bugun» oynasi bo'laklari, saytdagi tartibda. */
    enum class Bolak { HOLAT, KUTILMOQDA, OXIRGI, TEZ_AMALLAR }
    val BUGUN_BOLAKLARI: List<Bolak> = Bolak.entries.toList()

    /** Bugun oynasida ko'rinadigan kartalar soni (sayt: 4 kutilmoqda, 5 oxirgi). */
    const val KUTILMOQDA_KORINADI = 4
    const val OXIRGI_KORINADI = 5

    /** Holat kartasi: [qiymat] null — noma'lum (chiziqcha, 0 emas). [rang] — `asbobRang` kaliti. [izoh] — ostidagi kichik matn (kalit) va son. */
    data class Holat(val kod: String, val nom: String, val belgi: String, val rang: String, val qiymat: Int?, val izohKalit: String? = null, val izohSon: Int? = null, val bosiladi: Boolean = false)

    /** Uchta Holat kartasi (sayt `HolatKartalari`): Obyektlar, Sizdan kutilmoqda (kechikkan bilan), O'qilmagan suhbatlar. [kutilmoqda] null — hali yuklanmagan. */
    fun holat(obyektSoni: Int, kutilmoqda: Int?, kechikkan: Int, oqilmagan: Int): List<Holat> = listOf(
        Holat("obyektlar", "Obyektlar", "HardHat", "accent", obyektSoni),
        Holat("kutilmoqda", "Sizdan kutilmoqda", "Clock", if (kechikkan > 0) "warn" else "ok", kutilmoqda, if (kechikkan > 0) "Kechikkan" else null, kechikkan.takeIf { it > 0 }, bosiladi = true),
        Holat("oqilmagan", "O‘qilmagan suhbatlar", "MessageSquare", if (oqilmagan > 0) "accent" else "dim", oqilmagan),
    )

    /** «Tez amallar»: saytning ikki tezkor sahifasi (`BoshOynalar.tsx`) — nomi reestrdan, ochilishi umumiy [QobiqNav.hal] orqali. */
    val TEZ_AMALLAR: List<String> = listOf("fakt", "f2-tayyorlash")

    data class TezAmal(val kalit: String, val nom: String, val nishon: QobiqNishon)

    fun tezAmallar(mavjud: Set<String>, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): List<TezAmal> =
        TEZ_AMALLAR.map { k -> TezAmal(k, r.asbobNomi(k), QobiqNav.hal(k, mavjud, r, p = p)) }.filter { it.nishon != QobiqNishon.Yoq }

    /* ---------- qadash va oxirgi ochilganlar (sayt brauzerda saqlaydigan holat; ilova o'z joyida saqlaydi) ---------- */

    data class Oxirgi(val tur: String, val kalit: String, val nom: String)
    const val OBYEKT = "obyekt"
    const val ASBOB = "asbob"
    const val OXIRGI_MAX = 8

    /** Qadash yoqish / o'chirish: qadalgan kalit chiqadi, yangisi oxiriga (sayt `pinAlmashtir`). */
    fun pinAlmashtirish(pinlar: List<String>, kalit: String): List<String> = if (kalit in pinlar) pinlar - kalit else pinlar + kalit

    /** Qadalganlar ro'yxat boshida, qolgani o'z tartibida (oxirgi faollik bo'yicha). */
    fun <T> pinlabTartib(qatorlar: List<T>, pinlar: Collection<String>, kalit: (T) -> String): List<T> =
        qatorlar.filter { kalit(it) in pinlar } + qatorlar.filterNot { kalit(it) in pinlar }

    /** Eng yangisi boshida, har narsa bir marta, ko'pi bilan [max] (sayt `oxirgiYoz`). */
    fun oxirgiQosh(royxat: List<Oxirgi>, o: Oxirgi, max: Int = OXIRGI_MAX): List<Oxirgi> = (listOf(o) + royxat.filterNot { it.tur == o.tur && it.kalit == o.kalit }).take(max)

    private const val AJR = "\u001F"
    private const val MAYDON = "\u001E"
    fun kodla(r: List<Oxirgi>): String = r.joinToString(AJR) { listOf(it.tur, it.kalit, it.nom).joinToString(MAYDON) }
    fun och(s: String?): List<Oxirgi> = s.orEmpty().split(AJR).mapNotNull { x -> x.split(MAYDON).takeIf { it.size == 3 && it[0].isNotEmpty() }?.let { Oxirgi(it[0], it[1], it[2]) } }
    fun pinKodla(p: List<String>): String = p.joinToString(AJR)
    fun pinOch(s: String?): List<String> = s.orEmpty().split(AJR).filter { it.isNotEmpty() }
}

/*
 * «Men» ro'yxati — Windows profil tugmasi menyusi va Android «Men» tabi BITTA ro'yxatdan: sozlama qatlamlari (Men, Kompaniya — reestr, rol va platforma
 * filtri bilan), Men bo'limlari (reestr tartibida) va «Tizimdan chiqish». Ko'rinish shakl omiliga qarab farq qiladi: Windows menyusi qatlamlar + chiqish
 * (bo'limlar Men sahifasining chap ustunida), telefon Men tabi Men'ning o'zidan boshqa qatlamlar + bo'limlar + chiqish.
 */
object QobiqMen {
    sealed interface Band {
        /** Sozlama qatlami (rels bo'limi): `men`, `kompaniya`. */
        data class Qatlam(val bolim: QobiqBolim) : Band
        /** Men bo'limi va u nima ochishi (shu platformada). */
        data class Bolim(val bolim: QobiqSozlamaBolim, val amal: QobiqNav.MenAmal) : Band
        data object Chiqish : Band
    }

    fun bandlar(k: QobiqKontekst, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): List<Band> =
        QobiqNav.sozlamaQatlamlari(k, p, r).map { Band.Qatlam(it) } +
            QobiqNav.menBolimlari(r).map { Band.Bolim(it, QobiqNav.menAmal(it.kod, p)) } +
            Band.Chiqish

    /** Windows profil menyusi: qatlamlar + chiqish. */
    fun profilMenyu(k: QobiqKontekst, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): List<Band> =
        bandlar(k, p, r).filter { it !is Band.Bolim }

    /** Telefon Men tabi: Men qatlamining o'zidan boshqa hammasi (u shu sahifaning o'zi). */
    fun menTab(k: QobiqKontekst, p: QobiqPlatforma, r: QobiqReestr = QobiqIlova.reestr): List<Band> =
        bandlar(k, p, r).filterNot { it is Band.Qatlam && it.bolim.kod == "men" }
}
