package uz.anncorp.smeta.core.qobiq

/*
 * Bitim ichidagi 13 sahifa (yetkazuvchi, subpudratchi, nazorat, laboratoriya, tender va h.k.) saytda `/q/bitim` suhbatining tablari.
 * Windows va Android'da bitim ekrani yo'q, shuning uchun ular Asboblar'dagi «Bitimlar» guruhida alohida kirish bo'lib, mavjud
 * veb yo'li bilan ochiladi (Windows `openWebSigned`, Android `ochVeb` -> brauzer): jim yo'qolmaydi.
 * Ro'yxat `qobiq-reestr.json` `bitimKabinetlar` dan (sayt `BITIM_TABLAR` bilan bir xil, guard bilan); ilova o'zi sahifa o'ylab topmaydi.
 */
object QobiqBitim {
    /** Asboblar panjarasidagi sintetik asbob kaliti: `bitim:<kabinet kodi>` (reestrdagi asbob kodlari bilan to'qnashmaydi). */
    const val PREFIKS = "bitim:"
    const val GURUH_NOMI = "Bitimlar"
    const val GURUH_IKON = "FileSignature"
    const val GURUH_RANG = "accent"

    fun kabinetlar(r: QobiqReestr = QobiqIlova.reestr): List<QobiqBitimKabinet> = r.bitimKabinetlar.royxat

    fun asbobKaliti(kod: String): String = PREFIKS + kod

    /** Asbob kalitidan kabinet; bitim asbobi bo'lmasa yoki kod noma'lum bo'lsa `null`. */
    fun kabinet(asbobKaliti: String, r: QobiqReestr = QobiqIlova.reestr): QobiqBitimKabinet? =
        if (!asbobKaliti.startsWith(PREFIKS)) null else asbobKaliti.removePrefix(PREFIKS).let { k -> kabinetlar(r).firstOrNull { it.kod == k } }

    /**
     * Bir martalik bilet (`/api/mobil/web-bilet`) faqat `/admin/...` yo'lni qabul qiladi (server `BILET_YOL`): bilet eski sahifaning o'ziga
     * olib boradi (`/admin/yetkazuvchi`, `/admin/nazorat/tekshiruv`), `/q/bitim?s=` ga emas.
     */
    fun biletYol(k: QobiqBitimKabinet): String = "/admin/${k.sahifa}"

    /** Bilet bo'lmasa (oflayn/demo/rad) oddiy sahifa: Bitim kabineti, sayt o'zi kirishni so'raydi. */
    fun vebYol(k: QobiqBitimKabinet): String = "/q/bitim?s=${k.kod}"
}
