package uz.anncorp.smeta.core.qobiq

import uz.anncorp.smeta.core.data.FeedSource
import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.isBossRole

/*
 * «Kompaniya» bo'limi, Variant A (sayt `/q/kompaniya`, `SozlamaQatlam.tsx`). Bo'limlar ro'yxati va tartibi `qobiq-reestr.json` `sozlama`
 * (qatlam = kompaniya) dan o'qiladi; ilova o'zi bo'lim o'ylab topmaydi. Ko'rinish qoidasi saytdagi `ruxsat.ts` ning nusxasi: rahbar / shaxsiy ish joyi
 * hammasini, boshqasi faqat bo'limning capability'si borini ko'radi. Ruxsatni server har so'rovda baribir tekshiradi (bu faqat KO'RINISH).
 *
 * Ilovada o'z ekrani bor bo'limlar ([NATIV]): mavjud o'qish yo'llaridan (`/api/company?profile=`, `t2_azolik_royxat`) — yangi endpoint yo'q.
 * Qolganlari (rollar, hujjatlar, integratsiya, audit, korzinka) saytning shu bo'limi sahifasida bir martalik bilet bilan ochiladi: jim yo'qolmaydi.
 */
object QobiqKompaniya {
    const val QATLAM = "kompaniya"

    enum class Yol { NATIV, VEB }

    /** Bo'lim kodi -> ilovadagi o'z ekrani bormi (Windows). Reestrda yangi bo'lim paydo bo'lsa, u avtomatik VEB bo'ladi. */
    val NATIV: Set<String> = linkedSetOf("rekvizit", "azolar")

    fun yol(kod: String): Yol = if (kod in NATIV) Yol.NATIV else Yol.VEB

    /** Rekvizit o'qish (kompaniya profili) va a'zolar ro'yxati: ModuleFeed bilan bir xil, ikkala platformada ham bitta o'qish. */
    val PROFIL = FeedSource("kom_profil", getPath = "/api/company?profile={company}", single = true)
    val AZOLAR = FeedSource("kom_azo", table = "t2_azolik_royxat", order = "login.asc", limit = 500)

    /** [permissions] = rolning capability'lari (`/api/company?me=1`), `null` = noma'lum (oflayn): ko'rsatamiz, server baribir hal qiladi. */
    fun korinadi(b: QobiqSozlamaBolim, w: Workplace?, permissions: Set<String>?): Boolean {
        if (b.qatlam != QATLAM || w == null) return false
        if (w.turi == "shaxsiy" || isBossRole(w.rol)) return true
        if (permissions == null) return true
        return b.ruxsat != null && b.ruxsat in permissions
    }

    fun bolimlar(w: Workplace?, permissions: Set<String>?, r: QobiqReestr = QobiqIlova.reestr): List<QobiqSozlamaBolim> =
        r.sozlamaBolimlari(QATLAM).filter { korinadi(it, w, permissions) }

    /** Bir martalik bilet faqat `/admin/...` yo'lni qabul qiladi (ADR W1): kompaniya sahifasiga olib boradi, sayt o'zi yangi qobiqqa o'tkazadi. */
    const val BILET_YOL = "/admin/kompaniya"

    fun vebYol(kod: String): String = "/q/kompaniya/$kod"
}
