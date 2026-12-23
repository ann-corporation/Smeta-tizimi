package uz.anncorp.smeta.core.nazorat

import kotlinx.serialization.json.JsonElement
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str

/* «Imzolarim» (everyone) and «Imzo nazorati» (director) — same reads as site components/imzo. No sums here. */

private val IMZO_HOLAT = mapOf(
    "haqiqiy" to ("Imzo haqiqiy" to NTon.OK), "imzo_yaroqsiz" to ("Imzo yaroqsiz" to NTon.XAVF), "hujjat_ozgargan" to ("Hujjat o‘zgartirilgan" to NTon.OGOH),
    "hujjat_almashtirilgan" to ("Hujjat almashtirilgan" to NTon.OGOH), "hujjat_ochirilgan" to ("Hujjat o‘chirilgan" to NTon.OGOH), "shubhali" to ("Kalit shubhali" to NTon.XAVF),
)

/** [kutilmoqda] = GET /api/kutilmoqda, [mening] = GET /api/imzo?amal=mening. One source failing does not hide the other. */
fun imzolarimKorinish(t: NMatn, kutilmoqda: JsonElement?, mening: JsonElement?): NKorinish {
    val k = runCatching { kutilmoqda.okObj().let { o -> o.massiv("qatorlar") to o.soni("jami") } }.getOrNull()
    val m = runCatching { mening.okObj().massiv("imzolar") }.getOrNull()
    if (k == null && m == null) throw ShaklXato()
    val kartalar = k?.first?.filter { it.matn("tur") == "imzo" || it.matn("tur") == "tasdiq" }.orEmpty()
    val toliqEmas = k != null && k.second > k.first.size
    val bosh = when {
        k == null -> t("Sizdan kutilayotgan hujjatlarni o‘qib bo‘lmadi.")
        kartalar.isNotEmpty() -> t("Sizdan {n} ta imzo yoki tasdiq kutilmoqda.", "n" to kartalar.size)
        toliqEmas -> t("Ro‘yxat to‘liq emas.")
        else -> t("Sizdan imzo yoki tasdiq kutilmayapti.")
    }
    fun karta(q: kotlinx.serialization.json.JsonObject): NQator {
        val muddat = q.matn("muddat")
        return NQator(
            q.matn("sarlavha") ?: t("Hujjat"),
            listOfNotNull(if (q.matn("tur") == "imzo") t("Imzo") else t("Tasdiq"), q.matn("kimdan"), muddat?.let { (if (q.ha("kechikkan")) t("muddati o‘tgan") else t("muddat")) + " " + t.sana(it) }).joinToString(" · "),
            yol = q.matn("sahifa")?.takeIf { it.startsWith("/") && !it.startsWith("//") } ?: "/admin/bugun",
            ton = if (q.ha("kechikkan")) NTon.XAVF else NTon.ODDIY,
        )
    }
    val birinchi = kartalar.firstOrNull()?.let(::karta)
    return NKorinish(
        bosh,
        izohlar = listOfNotNull(if (toliqEmas) t("Ro‘yxat to‘liq emas.") else null),
        birinchiMatn = birinchi?.let { t("Birinchi ish: {nom}", "nom" to it.nom) }, birinchi = birinchi?.yol?.let { NAmal(t("Ochish"), it) },
        bolimlar = listOf(
            NBolim(t("Mendan kutilmoqda"), qatorlar = kartalar.map(::karta), izohlar = listOfNotNull(if (k == null) t("Sizdan kutilayotgan hujjatlarni o‘qib bo‘lmadi.") else null)),
            NBolim(
                t("Men imzolaganlarim"),
                izohlar = listOfNotNull(if (m == null) t("Imzolaringizni o‘qib bo‘lmadi.") else if (m.isEmpty()) t("Hali imzo qo‘yilmagan.") else null),
                qatorlar = m.orEmpty().map { i ->
                    val h = IMZO_HOLAT[i.matn("holat")] ?: IMZO_HOLAT.getValue("imzo_yaroqsiz")
                    NQator(
                        i.matn("fayl_nomi") ?: t("Hujjat"),
                        listOfNotNull(t(h.first), t.sana(i.matn("vaqt")), i.matn("imzolovchi_kompaniya")).joinToString(" · "),
                        yol = i.matn("token")?.let { "/t/$it" }, ton = h.second,
                    )
                },
            ),
        ),
    )
}

private val XULOSA = mapOf(
    "amalda" to ("Haqiqiy va amalda" to NTon.OK), "qoralama" to ("Haqiqiy, lekin hali tasdiqlanmagan" to NTon.OGOH),
    "bekor" to ("Haqiqiy, lekin bekor qilingan (storno)" to NTon.XAVF), "yangi_tahrir" to ("Yangi tahriri bor — bu nusxa eskirgan" to NTon.OGOH),
    "ozgargan" to ("Nashrdan keyin o‘zgartirilgan — qog‘ozdagi bilan mos emas" to NTon.XAVF), "kuzatilmaydi" to ("Tizimdan chiqqan, lekin hozirgi holati noma’lum" to NTon.ODDIY),
    "imzo_yaroqsiz" to ("Imzo tekshiruvdan o‘tmadi — bu hujjatga ishonmang" to NTon.XAVF), "topilmadi" to ("Topilmadi yoki soxta" to NTon.XAVF),
)
private val QISM = mapOf(
    "raqam" to "Raqami", "sana" to "Sanasi", "oy" to "Davri", "davr" to "Davri", "muddat" to "Ish muddati", "qatorlar" to "Ish qatorlari va hajmlari",
    "narxlar" to "Narx va summalar", "ustama" to "Ustama va jami", "ish" to "Ish tavsifi va materiallar", "komissiya" to "Komissiya tarkibi", "summalar" to "Summasi",
    "aktlar" to "Kirgan F-2 lar ro‘yxati", "smeta" to "Smeta hajmi yoki narxi", "ombor" to "Ombor kirim-chiqimi", "predmet" to "Shartnoma predmeti",
    "tomon" to "Ikkinchi tomon", "ozgarish" to "O‘zgarish mazmuni", "qabul" to "Qabul qilingan hajm", "sanalar" to "Sanalari", "xodim" to "Xodim",
    "shartlar" to "Mehnat shartlari", "tabel" to "Tabel belgilari",
)
private val KUT_TUR = mapOf("zanjir" to "Tasdiqlash yo‘li", "taqdim" to "Taqdim qilingan", "f2" to "Forma-2 tasdig‘i", "spisaniya" to "Spisaniya akti", "shartnoma" to "Shartnoma imzosi")
private val KUT_ROL = mapOf(
    "boss" to "Rahbar", "rahbar" to "Rahbar", "director" to "Rahbar", "admin" to "Administrator", "pto" to "PTO", "bugalter" to "Buxgalter", "buyurtmachi" to "Buyurtmachi",
    "texnadzor" to "Texnik nazorat", "inspektor" to "Texnik nazorat", "mjsh" to "Moddiy javobgar shaxs", "prorab" to "Prorab", "qaror" to "Qaror kutilmoqda", "imzo" to "Imzo kutilmoqda",
)

/** [x] = GET /api/imzo?amal=nazorat (first page): unsigned documents (oldest first) and stale paper copies. */
fun imzoNazoratKorinish(t: NMatn, x: JsonElement?): NKorinish {
    val o = x.okObj()
    val kut = o.massiv("kutmoqda").filter { it.matn("tur") in KUT_TUR && (it.son("id") ?: 0.0) > 0 }
    val nusxalar = o.massiv("nusxalar").filter { it.matn("xulosa") in XULOSA && it.matn("token") != null }
    val tekshirildi = o.son("tekshirildi")?.toInt() ?: throw ShaklXato()
    val jami = o.son("kutmoqda_jami")?.toInt() ?: kut.size
    fun yolOf(tur: String, id: Long) = when (tur) {
        "zanjir" -> "/admin/hujjat-aylanish?zanjir=$id"; "taqdim" -> "/admin/taqdimlar?id=$id"; "f2" -> "/admin/f2-tarix"; "spisaniya" -> "/admin/m29"; else -> "/admin/shartnoma-liniya"
    }
    val turgan = kut.map { q ->
        val tur = q.matn("tur")!!; val rol = q.matn("rol").orEmpty(); val rolNom = KUT_ROL[rol]?.let { t(it) } ?: rol
        val kimda = if (q.ha("ozimiz")) q.matn("kim") ?: rolNom else q.matn("kompaniya") ?: t("Ikkinchi tomon")
        val kun = q.son("kun")?.toInt()
        Triple(
            NQator(
                q.matn("nom") ?: "—",
                listOfNotNull(t(KUT_TUR.getValue(tur)), t("Kimda") + ": " + kimda, q.matn("muddat")?.let { t("muddat") + " " + t.sana(it) }).joinToString(" · "),
                if (kun == null) "—" else if (kun == 0) t("bugun") else t("{n} kundan beri", "n" to kun),
                yolOf(tur, q.son("id")!!.toLong()), if (kun != null && kun >= 14) NTon.XAVF else if (kun != null && kun >= 5) NTon.OGOH else NTon.ODDIY,
            ),
            kimda, kun,
        )
    }
    val eng = turgan.firstOrNull()
    val bosh = if (jami > 0) t("{n} ta hujjat imzosiz turibdi.", "n" to jami) else t("Imzosiz turgan hujjat yo‘q.")
    return NKorinish(
        bosh,
        if (nusxalar.isNotEmpty()) t("Qo‘ldagi {n} ta nusxa eskirgan.", "n" to nusxalar.size) else null,
        listOfNotNull(
            if (jami > kut.size) t("Eng eski {n} tasi ko‘rsatildi, jami {j}.", "n" to kut.size, "j" to jami) else null,
            if (tekshirildi > 0) t("Oxirgi {n} ta nusxa tekshirildi. M-29 va nakopitelniy bu ro‘yxatga kirmaydi: ular QR skanerlanganda tekshiriladi.", "n" to tekshirildi) else null,
        ),
        eng?.let { t("Birinchi ish: {nom}", "nom" to it.second) }, eng?.first?.yol?.let { NAmal(t("Ochish"), it) },
        listOf(
            NBolim(t("Imzosiz turgan hujjatlar"), qatorlar = turgan.map { it.first }),
            NBolim(
                t("Qo‘ldagi eskirgan nusxalar"),
                izohlar = listOfNotNull(if (nusxalar.isEmpty()) (if (tekshirildi > 0) t("Tekshirilgan nusxalar orasida eskirgani yo‘q.") else t("Kuzatiladigan QR li hujjat hali chiqarilmagan.")) else null),
                qatorlar = nusxalar.map { n ->
                    val h = n["hujjat"].obj(); val x2 = XULOSA.getValue(n.matn("xulosa")!!)
                    val raqam = h?.matn("raqam"); val oy = h?.matn("oy")?.takeIf { it.length >= 7 }
                    val ozg = n["ozgargan"].arr().orEmpty().mapNotNull { e -> QISM[e.str()]?.let { t(it) } }
                    NQator(
                        (raqam?.let { "№ $it" } ?: t("Hujjat")) + (oy?.let { " · ${it.substring(5, 7)}.${it.substring(0, 4)}" } ?: ""),
                        listOfNotNull(t(x2.first), ozg.takeIf { it.isNotEmpty() }?.let { t("Nima o‘zgargan") + ": " + it.joinToString(", ") }, t.sana(h?.matn("chiqarilgan")), n.matn("kim")).joinToString(" · "),
                        yol = "/t/${n.matn("token")}", ton = x2.second,
                    )
                },
            ),
        ),
    )
}
