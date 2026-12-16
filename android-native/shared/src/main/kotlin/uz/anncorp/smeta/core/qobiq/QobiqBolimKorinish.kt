package uz.anncorp.smeta.core.qobiq

import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.isBossRole

/**
 * Qobiq bo'limlarining ilovadagi ko'rinishi (saytdagi `bolimKorinish.ts` ning ilova nusxasi). Rail va pastki tabbar SHU ro'yxatdan quriladi,
 * qo'lda yozilgan ro'yxat yo'q. Bu faqat KO'RINISH: ruxsatni server har so'rovda baribir tekshiradi, yangi ruxsat qoidasi yo'q.
 *  - `hamma` — doim; `superadmin` — platforma superadmini (ilovada hech qachon: Pult faqat veb, reestr `platforma` bilan chiqaradi);
 *  - `ruxsatli` (Kompaniya) — rahbar/direktor yoki shaxsiy ish joyi; bo'lim capability'lari (`company.*`) serverda.
 */
data class QobiqKontekst(val rahbar: Boolean = false, val shaxsiy: Boolean = false, val superadmin: Boolean = false)

object QobiqBolimKorinish {
    /** Tanlangan ish joyidan kontekst (rol rahbarmi, shaxsiy ish joymi). Ish joyi yo'q bo'lsa — eng tor kontekst. */
    fun kontekst(w: Workplace?): QobiqKontekst = QobiqKontekst(rahbar = isBossRole(w?.rol), shaxsiy = w?.turi == "shaxsiy")

    fun korinadi(b: QobiqBolim, platforma: String, k: QobiqKontekst): Boolean {
        if (platforma !in b.platforma) return false
        return when (b.kim) {
            "superadmin" -> k.superadmin
            "ruxsatli" -> k.superadmin || k.rahbar || k.shaxsiy
            else -> true
        }
    }

    /** Shu ilovada shu foydalanuvchiga ko'rinadigan bo'limlar, reestr tartibida (rail). */
    fun rail(platforma: String, k: QobiqKontekst, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> =
        r.bolimlar.filter { korinadi(it, platforma, k) }

    /** Telefon pastki tabbari: ko'rinadigan bo'limlardan `tabbar: false` bo'lmaganlar (Kompaniya, Pult — tabbarda yo'q). */
    fun tabbar(platforma: String, k: QobiqKontekst, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBolim> =
        rail(platforma, k, r).filter { it.tabbar }
}
