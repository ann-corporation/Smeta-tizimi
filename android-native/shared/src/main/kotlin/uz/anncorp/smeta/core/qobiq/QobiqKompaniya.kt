package uz.anncorp.smeta.core.qobiq

import uz.anncorp.smeta.core.data.Workplace
import uz.anncorp.smeta.core.data.isBossRole

/*
 * «Kompaniya» bo'limi, Variant A (sayt `/q/kompaniya`, `SozlamaQatlam.tsx`). Bo'limlar ro'yxati va tartibi `qobiq-reestr.json` `sozlama`
 * (qatlam = kompaniya) dan o'qiladi; ilova o'zi bo'lim o'ylab topmaydi. Ko'rinish qoidasi saytdagi `ruxsat.ts` ning nusxasi: rahbar / shaxsiy ish joyi
 * hammasini, boshqasi faqat bo'limning capability'si borini ko'radi. Ruxsatni server har so'rovda baribir tekshiradi (bu faqat KO'RINISH).
 *
 * Ilovada (Windows + Android) barcha yetti bo'lim o'z ekraniga ega ([NATIV], ui-common `KompaniyaBolimi`): o'qish va yozish saytning o'zi ishlatadigan MAVJUD
 * endpointlar orqali (`/api/company`, `/api/sb`, `/api/sb-yoz`, `/api/kompaniya-sozlama`, `/api/system-control`) — yangi endpoint yo'q. Reestrga keyin yangi bo'lim
 * qo'shilsa, u ilovada ekrani chiqquncha saytning shu bo'limi sahifasida bir martalik bilet bilan ochiladi ([Yol.VEB]): jim yo'qolmaydi.
 */
object QobiqKompaniya {
    const val QATLAM = "kompaniya"

    enum class Yol { NATIV, VEB }

    /** Bo'lim kodi -> ilovadagi o'z ekrani bormi. Reestrda yangi bo'lim paydo bo'lsa, u avtomatik VEB bo'ladi. */
    val NATIV: Set<String> = linkedSetOf("rekvizit", "azolar", "rollar", "hujjatlar", "audit", "integratsiya", "korzinka")

    fun yol(kod: String): Yol = if (kod in NATIV) Yol.NATIV else Yol.VEB

    /** Saytdagi `isDirector` (`SozlamaQatlam.Mazmun`): rahbar roli yoki shaxsiy ish joyi — profil, a'zolar, modullarni TAHRIRLAYDI. Server baribir har so'rovda tekshiradi. */
    fun direktor(w: Workplace?): Boolean = w != null && (w.turi == "shaxsiy" || isBossRole(w.rol))

    /** Korzinkada «Butunlay o'chirish» (saytdagi `admin`): admin / superadmin roli. */
    fun admin(w: Workplace?): Boolean = w != null && w.rol.trim().lowercase() in setOf("admin", "superadmin")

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
