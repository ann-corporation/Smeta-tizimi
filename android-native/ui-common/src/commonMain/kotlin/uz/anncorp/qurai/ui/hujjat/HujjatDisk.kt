package uz.anncorp.qurai.ui.hujjat

/*
 * Hujjatni kompaniya DISKIGA saqlash (saytdagi `diskkaSaqla` + `diskJoy` + `hujjatJoyManba`: frontend/src/lib/disk-saqla.ts, disk-joy.ts, disk-hujjat.ts).
 * Bu yerda faqat Diskdagi SHAXS (tur, barqaror kalit, ko'rinadigan nom) quriladi: aynan sayt formulasi (bir hujjat = bir kalit, qayta yasalsa yangi versiya).
 * Yuklash o'zi platforma qismida (`HujjatPlatforma.diskkaSaqla`) — saytning /api/hujjat-yukla yo'li (qurilmada /api/mobil/yukla orqali shu handlerga).
 */

/** Tizim hujjatining Diskdagi shaxsi (`t2_hm_fayl`): manba turi + id, kalit, nom. */
data class DiskManba(val turi: String, val id: Long?, val kalit: String, val nom: String, val shartnomaId: Long? = null)

/** Yuklashga tayyor Disk parametrlari (saytdagi `diskJoy` natijasi + kompaniya). [turi] = registry document_type. */
data class HujjatDisk(val kompaniyaId: Long, val turi: String, val obyektId: Long?, val loyihaId: Long?, val faylNomi: String, val davr: String?, val manba: DiskManba)

object DiskJoy {
    const val KOMPANIYA_PREFIKS = "kompaniya_"
    private const val AYIRGICH = " — "

    /** Obyekt darajasidagi hujjat turlari va Diskdagi ko'rinadigan nomi (saytdagi `JOY_NOMI`). */
    val JOY_NOMI: Map<String, String> = mapOf(
        "bajarilmadi" to "Bajarilmadi ro‘yxati", "loyiha_smeta_fakt" to "Loyiha-smeta-fakt solishtirmasi", "narx_dalil" to "Narx asoslash", "narx_protokol" to "Narx protokoli", "naryad" to "Naryad",
        "obosnovanie" to "Obosnovanie", "pereraschet" to "Pereraschet", "resurs_vedomost" to "Resurs vedomosti", "smeta_dava" to "Smeta bo‘yicha da’vo", "moliya_tahlil" to "Moliyaviy tahlil",
        "boshqaruv_hisobot" to "Boshqaruv hisoboti", "f2_portfel" to "F-2 portfeli", "studio_hujjat" to "Studio hujjati", "oferta" to "Oferta",
        "texnadzor_solishtir" to "Texnadzor solishtirmasi", "esf" to "ESF (Forma 3)", "qarzdorlik" to "Qarzdorlik asosnomasi", "tender_bayonnoma" to "Tender bayonnomasi", "sub_akt" to "Subpudratchi akti",
        "rahbar_panel" to "Rahbar paneli", "zakazchik_hisobot" to "Buyurtmachi hisoboti",
        "akt_sverki" to "Akt-sverka", "bux_hisobot" to "Buxgalteriya hisoboti", "kassa_order" to "Kassa orderi", "oborot_saldo" to "Oborot-saldo vedomosti", "sverka_tomon" to "Tomonlar sverkasi",
        "ish_haqi" to "Ish haqi vedomosti", "tekshiruv_jurnal" to "Tekshiruvlar jurnali", "ombor_qoralama" to "Ombor kirim qoralamasi", "hujjat_aylanish" to "Hujjat aylanishi", "shartnoma_svod" to "Shartnomalar svodi",
    )

    private val OY = Regex("^\\d{4}-\\d{2}")
    private val NOHARF = Regex("[^\\p{L}\\p{N}]+")

    private fun oyMatni(s: String?): String? = s?.takeIf { OY.containsMatchIn(it) }?.take(7)

    /** Saytdagi `slug`: harf/raqamdan boshqasi `-`, chetdagi `-` olinadi, 60 belgi. */
    fun slug(s: Any?): String = (s?.toString() ?: "").trim().lowercase().replace(NOHARF, "-").trim('-').take(60)

    /** Saytdagi `kalitQism`: `<tur>:<obyekt_id | k<kompaniya_id>>:<YYYY-MM | ->[:<qism>]`. */
    fun kalit(tur: String, obyektId: Long?, kompaniyaId: Long, oy: String?, qism: Any? = null): String {
        val q = qism?.toString()?.takeIf { it.trim().isNotEmpty() }?.let { ":" + slug(it) } ?: ""
        return "$tur:${obyektId?.toString() ?: "k$kompaniyaId"}:${oy ?: "-"}$q"
    }

    /**
     * Saytdagi `diskJoy({ tur, kompaniyaId, obyektId?, loyihaId?, obyekt?, oy?, qism?, qismNom?, faylNomi })`.
     * [tur] — hujjat asosiy turi (`tekshiruv_jurnal`...); obyektsiz hujjat `kompaniya_<tur>` bo'ladi. [oy] sana/oy matni (`YYYY-MM...`), bo'lmasa oysiz.
     */
    fun yarat(
        tur: String, kompaniyaId: Long, faylNomi: String, obyektId: Long? = null, loyihaId: Long? = null, obyekt: String? = null,
        oy: String? = null, qism: Any? = null, qismNom: String? = null,
    ): HujjatDisk {
        val oid = obyektId?.takeIf { it > 0 }
        val oyM = oyMatni(oy)
        val turi = if (oid == null && !tur.startsWith(KOMPANIYA_PREFIKS)) KOMPANIYA_PREFIKS + tur else tur
        val asos = if (turi.startsWith(KOMPANIYA_PREFIKS)) turi.removePrefix(KOMPANIYA_PREFIKS) else turi
        val nom = listOf(JOY_NOMI[asos] ?: asos, if (oid != null) obyekt else null, qismNom, oyM).map { (it ?: "").trim() }.filter { it.isNotEmpty() }.joinToString(AYIRGICH)
        val manba = DiskManba(turi.take(40), oid, kalit(turi, oid, kompaniyaId, oyM, qism), nom)
        return HujjatDisk(kompaniyaId, manba.turi, oid, loyihaId, faylNomi, oyM, manba)
    }
}
