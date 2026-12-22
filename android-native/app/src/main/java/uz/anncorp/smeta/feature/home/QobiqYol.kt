package uz.anncorp.smeta.feature.home

import uz.anncorp.smeta.core.data.ModuleDef

/*
 * Qobiqning sof (Compose'siz) qoidalari: ichki holat, «Orqaga», obyektli modul marshruti va katalogda asbobi yo'q native ekranlar.
 * Hammasi unit test bilan qoplangan (QobiqYolTest); bo'limlar va asboblarning O'ZI — reestrdan (shared `QobiqNav`).
 */

/** Tab raqamlari: 3 Bosh, 4 Men, 6 Asboblar, 7 Suhbat, 8 AI — reestr bo'limlari; 1 Obyektlar, 5 Ombor, 9 Bugun — bo'lim ichidagi sahifalar. */
internal const val TAB_OBYEKTLAR = 1
internal const val TAB_BOSH = 3
internal const val TAB_MEN = 4
internal const val TAB_OMBOR = 5
internal const val TAB_ASBOB = 6
internal const val TAB_SUHBAT = 7
internal const val TAB_AI = 8
internal const val TAB_BUGUN = 9

/** Qobiq holati: joriy tab va uning ustida ochilgan ichki sahifa (bitim, obuna, Kutilmoqda). */
internal data class QobiqHolat(val tab: Int = TAB_BOSH, val bitim: Boolean = false, val obuna: Boolean = false, val kut: Boolean = false)

/** Ichki sahifa qaysi bo'limga tegishli (pastki tabbarda shu bo'lim yonib turadi). */
internal fun qobiqFaolBolim(h: QobiqHolat): String = when (h.tab) {
    TAB_BOSH, TAB_OBYEKTLAR, TAB_BUGUN -> "bosh"
    TAB_MEN -> "men"
    TAB_SUHBAT -> "suhbat"
    TAB_AI -> "ai"
    else -> "asboblar"
}

/**
 * «Orqaga» bitta qoida bilan: avval ustki sahifa yopiladi, so'ng ichki sahifa o'z bo'limiga, bo'lim esa Bosh'ga qaytadi.
 * null — Bosh'ning o'zida: tizim «Orqaga»si ishlaydi (ilova yopiladi). Hech qachon eski hub yoki boshqa qobiqqa olib bormaydi.
 */
internal fun qobiqOrqaga(h: QobiqHolat): QobiqHolat? = when {
    h.obuna -> h.copy(obuna = false)
    h.bitim -> h.copy(bitim = false)
    h.kut -> h.copy(kut = false)
    h.tab == TAB_OMBOR -> h.copy(tab = TAB_ASBOB)
    h.tab == TAB_OBYEKTLAR || h.tab == TAB_BUGUN -> h.copy(tab = TAB_BOSH)
    h.tab != TAB_BOSH -> h.copy(tab = TAB_BOSH)
    else -> null
}

/** Bo'limga o'tish: ustki sahifalar yopiladi. */
internal fun qobiqBolimga(tab: Int): QobiqHolat = QobiqHolat(tab = tab)

/** Obyekti ma'lum bo'lsa modul to'g'ridan-to'g'ri shu obyekt bilan ochiladi (obyekt tanlash qadami yo'q): NavHost marshruti. */
internal fun modulObyektYoli(kod: String, obyektId: Long): String? = when (kod) {
    "smeta" -> "smeta/$obyektId"
    "f2" -> "f2/$obyektId"
    "fakt" -> "fakt/$obyektId"
    "foto" -> "photo/$obyektId"
    "nakop" -> "nakop/$obyektId"
    "resurs" -> "resurs/$obyektId"
    else -> null
}

/** Qobiqning o'z joyi bor modullar (Bosh qatorlari, AI tabi, Men -> Kompaniya): Asboblarda takrorlanmaydi. */
internal val QOBIQ_JOYI_BOR: Set<String> = uz.anncorp.smeta.core.qobiq.QobiqPlatforma.ANDROID.qobiqJoylari

/**
 * Rolga ochiq, o'z ekrani bor, lekin reestr katalogida asbobi yo'q modullar (masalan Qabul, Logistika): Asboblar oxiridagi «Boshqa» guruhida chiqadi,
 * shunda hech bir native ekran yangi qobiqda yo'qolmaydi. Ro'yxat qo'lda yozilmagan: `ModuleCatalog` − katalog asboblari − qobiq joylari.
 */
internal fun boshqaModullar(visible: List<ModuleDef>, asbobModullari: Set<String>): List<ModuleDef> {
    // The rule itself is shared with Windows (QobiqNav.boshqa); only the module list is Android's.
    val ekranlar = visible.filter { it.target != null }
    val kodlar = uz.anncorp.smeta.core.qobiq.QobiqNav.boshqa(ekranlar.map { it.code }, asbobModullari, uz.anncorp.smeta.core.qobiq.QobiqPlatforma.ANDROID).toSet()
    return ekranlar.filter { it.code in kodlar }
}
