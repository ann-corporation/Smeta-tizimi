package uz.anncorp.qurai.ui.kabinet

/*
 * Sayt tekshiruvi (texnik nazorat) uchun ish turi -> tayyor checklist. Saytdagi `frontend/src/lib/nazorat/tekshiruv.ts` `TEKSHIRUV_SHABLONLAR` ning AYNAN nusxasi
 * (matn, tartib, band kodi): server bandlarni shu kodlar bilan saqlaydi, shuning uchun o'zgartirilmaydi. Sayt o'zgarsa `KabinetShablonSaytBilanTest` qizil bo'ladi.
 */
data class KbShablonBand(val kod: String, val nom: String)
data class KbShablon(val kalit: String, val nom: String, val bandlar: List<KbShablonBand>)

object KbShablonlar {
    val HAMMASI: List<KbShablon> = listOf(
    KbShablon("beton", "Beton ishlari", listOf(KbShablonBand("b1", "Qolip va tayanchlar mustahkam, o‘lchamlari loyihaga mos"), KbShablonBand("b2", "Armatura diametri va qadami loyihaga mos"), KbShablonBand("b3", "Himoya qatlami qalinligi"), KbShablonBand("b4", "Beton markasi va hujjati (pasport) mos"), KbShablonBand("b5", "Beton qorishmasi qo‘yilishi va zichlanishi"), KbShablonBand("b6", "Kub namunalar olingan (laboratoriya)"))),
    KbShablon("armatura", "Armatura ishlari", listOf(KbShablonBand("a1", "Armatura sinfi va diametri sertifikatga mos"), KbShablonBand("a2", "Qadam va ulanish (ustma-ust) uzunligi"), KbShablonBand("a3", "Payvand/bog‘lash sifati"), KbShablonBand("a4", "Zanglash yoki ifloslik yo‘q"), KbShablonBand("a5", "Fiksatorlar o‘rnatilgan"))),
    KbShablon("qolip", "Qolip ishlari", listOf(KbShablonBand("q1", "Qolip geometriyasi va vertikalligi"), KbShablonBand("q2", "Tayanch va ustunlar mustahkamligi"), KbShablonBand("q3", "Qolip choklari zich"), KbShablonBand("q4", "Qolipni yechish muddati saqlangan"))),
    KbShablon("grunt", "Grunt va asos tayyorlash", listOf(KbShablonBand("g1", "Tagi tabiiy grunt, yumshoq qatlam olingan"), KbShablonBand("g2", "Qatlam qalinligi va zichlash"), KbShablonBand("g3", "Zichlik laboratoriya xulosasi bor"), KbShablonBand("g4", "Otmetkalar loyihaga mos"))),
    KbShablon("gisht", "G‘isht / blok terish", listOf(KbShablonBand("k1", "Devor vertikalligi va tekisligi"), KbShablonBand("k2", "Choklar qalinligi va to‘ldirilganligi"), KbShablonBand("k3", "Bog‘lash (perevyaz) tartibi"), KbShablonBand("k4", "Ochiq (proyom) va armatura to‘ri o‘rnatilgan"))),
    KbShablon("suvoq", "Suvoq va pardozlash", listOf(KbShablonBand("s1", "Sirt tekisligi (reyka bilan)"), KbShablonBand("s2", "Yopishish (bo‘shliq yo‘q)"), KbShablonBand("s3", "Burchaklar va qiyaliklar"), KbShablonBand("s4", "Yoriqlar yo‘q"))),
    KbShablon("gidroizolyatsiya", "Gidroizolyatsiya / tom", listOf(KbShablonBand("h1", "Asos tayyor, quruq va tekis"), KbShablonBand("h2", "Qatlamlar soni va ustma-ust qo‘yilishi"), KbShablonBand("h3", "Devorga chiqish va burchak detallari"), KbShablonBand("h4", "Suv sinovi (ho‘llash) o‘tkazilgan"), KbShablonBand("h5", "Material sertifikati mos"))),
    KbShablon("metall", "Metall konstruksiya / payvand", listOf(KbShablonBand("m1", "Elementlar markasi va o‘qlari loyihaga mos"), KbShablonBand("m2", "Payvand choklari tashqi ko‘rik"), KbShablonBand("m3", "Payvandchi attestati bor"), KbShablonBand("m4", "Bolt ulanishlari tortilgan"), KbShablonBand("m5", "Korroziyaga qarshi qoplama"))),
    KbShablon("elektr", "Elektr ishlari", listOf(KbShablonBand("e1", "Kabel markasi va kesimi loyihaga mos"), KbShablonBand("e2", "Yerga ulash (zazemleniye) bajarilgan"), KbShablonBand("e3", "Izolyatsiya qarshiligi o‘lchangan"), KbShablonBand("e4", "Shit va avtomatlar belgilangan"))),
    KbShablon("santexnika", "Suv / kanalizatsiya / isitish", listOf(KbShablonBand("t1", "Quvur diametri va qiyaligi"), KbShablonBand("t2", "Ulanishlar zich"), KbShablonBand("t3", "Bosim sinovi (gidravlik) o‘tkazilgan"), KbShablonBand("t4", "Mahkamlash va o‘tish joylari (gilza)"))),
    KbShablon("umumiy", "Umumiy ko‘rik (xavfsizlik, tartib)", listOf(KbShablonBand("u1", "Ishchilar kaska va himoya vositasida"), KbShablonBand("u2", "Yuqorida ishlash uchun to‘siq / belbog‘"), KbShablonBand("u3", "Maydon tartibli, materiallar saqlanishi"), KbShablonBand("u4", "Ish jurnali yuritilmoqda"))),
    KbShablon("boshqa", "Boshqa ish", listOf())
    )

    fun top(kalit: String): KbShablon? = HAMMASI.firstOrNull { it.kalit == kalit }
    /** Saqlangan tekshiruvning `ish_turi` (shablon nomi) -> shablon kaliti; topilmasa «boshqa» (sayt bilan bir xil). */
    fun kalitiNomdan(nom: String?): String = HAMMASI.firstOrNull { it.nom == nom }?.kalit ?: "boshqa"
}