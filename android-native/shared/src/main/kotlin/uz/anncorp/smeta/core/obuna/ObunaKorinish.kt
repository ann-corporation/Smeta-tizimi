package uz.anncorp.smeta.core.obuna

import uz.anncorp.smeta.core.i18n.SiteI18n
import uz.anncorp.smeta.core.qobiq.QobiqBalans
import java.time.Instant
import java.time.ZoneId

/**
 * Obuna matnlari: kalit = o'zbek matn (saytdagi `t('...')` bilan bir xil, `SiteI18n` orqali ru/en). Yangi kalitlar `frontend/src/i18n/lugat/qism/obuna-native.json`da.
 * Ko'rsatish mantiqi (matn yig'ish) shu yerda: ilova foiz/vaqtni serverdan oladi, hisoblamaydi (faqat QQS ustiga qo'yish ko'rsatish uchun, [ObunaNarx]).
 */
object ObunaMatn {
    const val OYNA_5SOAT = "5 soatlik limit"
    const val HAFTA = "Haftalik limit"
    const val TIKLANADI = "{foiz}% · {vaqt} da tiklanadi"
    const val FOIZ = "{foiz}%"
    const val ORTIQCHA = "Ortiqcha uchun balansdan yechish"
    const val TOKEN_SOTIB = "Token sotib olish"
    const val REJA_OZGARTIR = "Rejani o'zgartirish"
    const val OBUNA = "Obuna"
    const val SHAXSIY = "Shaxsiy"
    const val KOMPANIYA = "Kompaniya"
    const val OYLIK = "Oylik"
    const val YILLIK = "Yillik"
    const val TANLASH = "Tanlash"
    const val NARX_TEZ = "Narx tez orada"
    const val JORIY = "Joriy reja"
    const val GACHA = "{sana} gacha"
    const val OYIGA = "{narx} so'm / oyiga"
    const val YILIGA = "{narx} so'm / yiliga"
    const val QQS_BILAN = "QQS bilan"
    const val YOPISH = "Yopish"
    const val SOROV_OK = "So'rov yuborildi. Tasdiqlangach obuna faollashadi."
    const val SOROV_XATO = "So'rovni yuborib bo'lmadi. Keyinroq urinib ko'ring."
    const val OFFLINE = "Internet yo'q. Amal faqat onlayn ishlaydi."
    const val RUXSAT_YOQ = "Bu amal uchun ruxsatingiz yo'q."
    const val OBUNA_YOQ = "Hozircha faol obuna yo'q"
    const val REJALAR_YOQ = "Rejalar hali e'lon qilinmagan"
    const val ORINLAR = "O'rinlar soni"
    const val KOMPANIYA_YOQ = "Kompaniya rejasi uchun kompaniya ish joyini tanlang"
    const val LIMIT_HALQA = "Obuna limiti"

    val hammasi: List<String> = listOf(
        OYNA_5SOAT, HAFTA, TIKLANADI, FOIZ, ORTIQCHA, TOKEN_SOTIB, REJA_OZGARTIR, OBUNA, SHAXSIY, KOMPANIYA, OYLIK, YILLIK, TANLASH, NARX_TEZ, JORIY, GACHA, OYIGA, YILIGA,
        QQS_BILAN, YOPISH, SOROV_OK, SOROV_XATO, OFFLINE, RUXSAT_YOQ, OBUNA_YOQ, REJALAR_YOQ, ORINLAR, KOMPANIYA_YOQ, LIMIT_HALQA,
    )

    fun tarjima(lang: String?): (String) -> String = { SiteI18n.t(it, lang) }
}

data class ObunaLimitQator(val nom: String, val foiz: Int, val tafsilot: String)

/** Halqa bosilganda ochiladigan oyna (Claude uslubi): ikki limit, reja nomi/muddati, ortiqcha kaliti. */
data class ObunaPopoverMalumot(val rejaNom: String?, val muddat: String?, val limitlar: List<ObunaLimitQator>, val ortiqcha: Boolean)

data class ObunaKartaMalumot(
    val kod: String, val nom: String, val tavsif: String, val narx: String?, val imkoniyatlar: List<String>, val joriy: Boolean, val sotiladi: Boolean,
)

object ObunaKorinish {
    private fun to(s: String, vararg p: Pair<String, String>): String = p.fold(s) { a, (k, v) -> a.replace("{$k}", v) }

    private fun qator(nom: String, o: ObunaOyna?, t: (String) -> String, now: Instant, zona: ZoneId, lang: String?): ObunaLimitQator? {
        if (o == null) return null
        val vaqt = ObunaVaqt.qisqa(o.tiklanadi, now, zona, lang)
        val tafsilot = if (vaqt == null) to(t(ObunaMatn.FOIZ), "foiz" to o.foiz.toString()) else to(t(ObunaMatn.TIKLANADI), "foiz" to o.foiz.toString(), "vaqt" to vaqt)
        return ObunaLimitQator(nom, o.foiz, tafsilot)
    }

    fun popover(h: ObunaHolat, t: (String) -> String, lang: String? = null, now: Instant = Instant.now(), zona: ZoneId = ZoneId.systemDefault()): ObunaPopoverMalumot {
        val muddat = h.obuna?.tugaydi?.let { ObunaVaqt.qisqa(it, now, zona, lang, vaqtli = false) }?.let { to(t(ObunaMatn.GACHA), "sana" to it) }
        return ObunaPopoverMalumot(
            h.obuna?.nom?.takeIf { it.isNotBlank() }, muddat,
            listOfNotNull(qator(t(ObunaMatn.OYNA_5SOAT), h.oyna5, t, now, zona, lang), qator(t(ObunaMatn.HAFTA), h.hafta, t, now, zona, lang)),
            h.obuna?.ortiqchaRuxsat == true,
        )
    }

    /** Yozish xatosi uchun odam tilidagi matn (offline / ruxsat / umumiy); amal yuborilmagan bo'lsa kiritilgan narsa yo'qolmaydi (ekran holatida qoladi). */
    fun xatoMatni(n: ObunaYozNatija.Xato, t: (String) -> String): String = when {
        n.offline -> t(ObunaMatn.OFFLINE)
        n.kod == "FORBIDDEN" || n.kod?.contains("PERMISSION") == true || n.kod?.contains("ROLE") == true -> t(ObunaMatn.RUXSAT_YOQ)
        else -> t(ObunaMatn.SOROV_XATO)
    }

    /** Reja kartalari: tanlangan daraja (`shaxsiy` / `kompaniya`; kompaniyada `jamoa_*` kodlar ham daraja bo'yicha ajraladi); narx QQS bilan, placeholder = null. */
    fun kartalar(r: ObunaRejalar, daraja: String, yillik: Boolean, joriyKod: String?, t: (String) -> String): List<ObunaKartaMalumot> =
        r.rejalar.filter { it.daraja == daraja }.map { p ->
            val narx = ObunaNarx.qqsBilan(p.narx(yillik), r.qqsFoiz)?.let {
                to(t(if (yillik) ObunaMatn.YILIGA else ObunaMatn.OYIGA), "narx" to QobiqBalans.matn(it))
            }
            ObunaKartaMalumot(p.kod, p.nom, p.tavsif, narx, p.imkoniyatlar, p.kod == joriyKod, p.sotiladi(yillik))
        }
}
