package uz.anncorp.smeta.core.qobiq

/*
 * Bitim ichidagi 13 sahifa (yetkazuvchi, subpudratchi, nazorat, laboratoriya, tender va h.k.) saytda `/q/bitim` suhbatining tablari.
 * Windows va Android'da endi o'z BITIM ekrani bor (`core/bitim`, `ui-common` `Bitim.kt`): Asboblar'dagi «Bitimlar» guruhi shu ekranga yo'naltiradi
 * (birinchi band = ro'yxat, qolganlari = kabinet filtri bilan), kabinet esa bitim ichida tab. Kabinetning native ekrani bo'lmasa ([QobiqBitim.biletYol] / [QobiqBitim.vebYol])
 * mavjud veb yo'li bilan ochiladi (Windows `openWebSigned`, Android `ochVeb` -> brauzer): jim yo'qolmaydi.
 * Ro'yxat `qobiq-reestr.json` `bitimKabinetlar` dan (sayt `BITIM_TABLAR` bilan bir xil, guard bilan); ilova o'zi sahifa o'ylab topmaydi.
 */
object QobiqBitim {
    /** Asboblar panjarasidagi sintetik asbob kaliti: `bitim:<kabinet kodi>` (reestrdagi asbob kodlari bilan to'qnashmaydi). */
    const val PREFIKS = "bitim:"
    const val GURUH_NOMI = "Bitimlar"
    const val GURUH_IKON = "FileSignature"
    const val GURUH_RANG = "accent"

    /** «Bitimlar» guruhining birinchi bandi: filtrsiz bitimlar ro'yxati (native bitim ekrani). Kabinet kodi bo'lolmaydi (`bitim:` + bo'sh). */
    const val HAMMASI = PREFIKS + "*"
    /** Ctrl+K / qidiruv natijasi kaliti: `b:*` = bitimlar ro'yxati, `b:<kabinet kodi>` = shu kabinet filtri. */
    const val PALITRA_PREFIKS = "b:"
    const val PALITRA_HAMMASI = PALITRA_PREFIKS + "*"

    /** Asboblar'dagi «Bitimlar» bandi nimani ochadi. */
    sealed interface Kirish {
        data object Royxat : Kirish
        data class Kabinet(val kabinet: QobiqBitimKabinet) : Kirish
    }

    /** Asbob kaliti (`bitim:*` / `bitim:<kod>`) yoki qidiruv kaliti (`b:*` / `b:<kod>`) -> kirish; bitimga tegishli bo'lmasa yoki kod noma'lum bo'lsa `null`. */
    fun kirish(kalit: String, r: QobiqReestr = QobiqIlova.reestr): Kirish? = when {
        kalit == HAMMASI || kalit == PALITRA_HAMMASI -> Kirish.Royxat
        kalit.startsWith(PREFIKS) -> kabinet(kalit, r)?.let(Kirish::Kabinet)
        kalit.startsWith(PALITRA_PREFIKS) -> kabinetlar(r).firstOrNull { it.kod == kalit.removePrefix(PALITRA_PREFIKS) }?.let(Kirish::Kabinet)
        else -> null
    }

    /** Qidiruv natijasidagi «Bitimlar» guruhi qatorlari (kalit, nom): bitta kabinet topilsa ham tepada umumiy «Bitimlar» (filtrsiz ro'yxat). [tr] — tarjima. */
    fun palitraQatorlari(topilgan: List<QobiqBitimKabinet>, tr: (String) -> String): List<Pair<String, String>> =
        if (topilgan.isEmpty()) emptyList() else listOf(PALITRA_HAMMASI to tr(GURUH_NOMI)) + topilgan.map { PALITRA_PREFIKS + it.kod to tr(it.nom) }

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
