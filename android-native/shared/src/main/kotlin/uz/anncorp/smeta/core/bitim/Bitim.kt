package uz.anncorp.smeta.core.bitim

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import uz.anncorp.smeta.core.data.arr
import uz.anncorp.smeta.core.data.num
import uz.anncorp.smeta.core.data.obj
import uz.anncorp.smeta.core.data.str
import uz.anncorp.smeta.core.qobiq.QobiqBitimKabinet
import uz.anncorp.smeta.core.qobiq.QobiqIlova
import uz.anncorp.smeta.core.qobiq.QobiqReestr

/*
 * BITIM ekrani (Windows + Android): saytdagi `frontend/src/qobiq/bitim/{BitimBolim,BitimChat,bitimTablar}.tsx` va `frontend/src/lib/bitim/bitim.ts` ning Kotlin nusxasi.
 * Faqat MAVJUD `/api/bitim` (GET ro'yxat / tafsilot / suhbat, POST karta / karta_amal); yangi endpoint yo'q. Ruxsat va «tomonmi» qoidasi serverda.
 * Pul hisobi YO'Q: summa faqat server bersa (`summa_qqs_siz`) ko'rsatiladi, ilova hisoblamaydi.
 */

/** Holat chizig'i qadamlari (saytdagi `QADAMLAR` tartibida). */
val BITIM_QADAMLAR: List<String> = listOf("kelishuv", "ijro", "topshirish", "tolov")
val BITIM_QADAM_NOMI: Map<String, String> = mapOf("kelishuv" to "Kelishuv", "ijro" to "Ijro", "topshirish" to "Topshirish-qabul", "tolov" to "To‘lov")
val BITIM_TUR_NOMI: Map<String, String> = mapOf(
    "pudrat" to "Pudrat", "subpudrat" to "Subpudrat", "yetkazib_berish" to "Yetkazib berish", "laboratoriya" to "Laboratoriya sinovi", "uk_topshirish" to "UK ga topshirish",
)
val BITIM_ROL_NOMI: Map<String, String> = mapOf("buyurtmachi" to "Buyurtmachi", "ijrochi" to "Ijrochi", "nazoratchi" to "Nazoratchi", "vakil" to "Buyurtmachi vakili")
val BITIM_KARTA_NOMI: Map<String, String> = mapOf("xabar" to "Xabar", "hujjat" to "Hujjat", "imzo" to "Imzo so‘rovi", "yuklama" to "Ma‘lumot", "javob" to "Javob")

/** Ro'yxat tepasidagi tur chiplari (`TUR_CHIPLAR`): kod `hammasi` = filtrsiz. */
data class BitimChip(val kod: String, val nom: String)
val BITIM_CHIPLAR: List<BitimChip> = listOf(
    BitimChip("hammasi", "Hammasi"), BitimChip("pudrat", "Pudrat"), BitimChip("subpudrat", "Subpudrat"),
    BitimChip("yetkazib_berish", "Yetkazib berish"), BitimChip("laboratoriya", "Laboratoriya"), BitimChip("uk_topshirish", "UK"),
)

data class HolatQadam(val kalit: String, val bajarildi: Boolean)
data class HolatChizigi(val joriy: String?, val qadamlar: List<HolatQadam>)
enum class QadamHolat { BAJARILDI, JORIY, KUTILMOQDA }

data class BitimQator(
    val id: Long, val turi: String, val turiNom: String, val nom: String, val meningRolim: String, val holat: String,
    val qarshiTomon: String?, val obyektlar: List<String>, val holatChizigi: HolatChizigi,
)

data class BitimTomon(val rol: String, val nom: String?, val holat: String, val ozimiz: Boolean, val vakilQilgan: String?)

/** Bitim sarlavhasi (`BitimTafsilot`). [summaQqsSiz] faqat server bergan bo'lsa (egasi yoki ruxsatli tomon), aks holda `null`: hisoblanmaydi. */
data class BitimTafsilot(
    val id: Long, val turi: String, val turiNom: String, val nom: String, val meningRolim: String, val holat: String,
    val tomonlar: List<BitimTomon>, val manbaJadval: String?, val manbaId: Long?, val summaQqsSiz: Double?, val holatChizigi: HolatChizigi,
)

data class Karta(
    val id: Long, val qadam: String, val turi: String, val sarlavha: String, val matn: String?, val muallifRol: String, val muallifNom: String,
    val kutilganRol: String?, val otaKartaId: Long?, val holat: String, val bajardiNom: String?, val bajardiUsul: String?, val yaratildi: String,
)

data class BitimSuhbat(val meningRolim: String, val kartalar: List<Karta>)

/** Yangi karta (faqat matnli xabar yoki javob): ilova hujjat/imzo so'rovi yaratmaydi, ularni faqat ko'radi va bajaradi. */
data class YangiKarta(val qadam: String, val turi: String, val sarlavha: String, val matn: String, val otaKartaId: Long?)

data class KartaDaraxt(val karta: Karta, val javoblar: List<Karta>)

object Bitim {
    // ---- JSON -> model (server javobi; noma'lum maydonlar e'tiborsiz, yetishmagan -> xavfsiz sukut) ----
    private fun JsonElement?.bool(): Boolean? = (this as? JsonPrimitive)?.booleanOrNull

    fun holatChizigi(e: JsonElement?): HolatChizigi {
        val o = e.obj() ?: return HolatChizigi(null, emptyList())
        val q = o["qadamlar"].arr().orEmpty().mapNotNull { x ->
            val xo = x.obj() ?: return@mapNotNull null
            HolatQadam(xo["kalit"].str() ?: return@mapNotNull null, xo["bajarildi"].bool() == true)
        }
        return HolatChizigi(o["joriy"].str(), q)
    }

    fun qator(e: JsonElement?): BitimQator? {
        val o = e.obj() ?: return null
        val turi = o["turi"].str().orEmpty()
        return BitimQator(
            id = o["id"].num()?.toLong() ?: return null, turi = turi, turiNom = o["turi_nom"].str() ?: BITIM_TUR_NOMI[turi] ?: turi,
            nom = o["nom"].str().orEmpty(), meningRolim = o["mening_rolim"].str().orEmpty(), holat = o["holat"].str().orEmpty(),
            qarshiTomon = o["qarshi_tomon"].str(),
            obyektlar = o["obyektlar"].arr().orEmpty().mapNotNull { it.obj()?.get("nom").str() },
            holatChizigi = holatChizigi(o["holat_chizigi"]),
        )
    }

    fun royxat(body: JsonElement?): List<BitimQator>? = body.obj()?.get("bitimlar")?.let { it.arr()?.mapNotNull(::qator) } ?: if (body.obj() != null) emptyList() else null

    fun tafsilot(body: JsonElement?): BitimTafsilot? {
        val o = body.obj()?.get("bitim").obj() ?: return null
        val q = qator(o) ?: return null
        val tomonlar = o["tomonlar"].arr().orEmpty().mapNotNull { x ->
            val xo = x.obj() ?: return@mapNotNull null
            BitimTomon(xo["rol"].str().orEmpty(), xo["nom"].str(), xo["holat"].str().orEmpty(), xo["ozimiz"].bool() == true, xo["vakil_qilgan"].str())
        }
        return BitimTafsilot(
            q.id, q.turi, q.turiNom, q.nom, q.meningRolim, q.holat, tomonlar, o["manba_jadval"].str(), o["manba_id"].num()?.toLong(),
            o["summa_qqs_siz"].num()?.takeIf { it.isFinite() }, q.holatChizigi,
        )
    }

    fun karta(e: JsonElement?): Karta? {
        val o = e.obj() ?: return null
        return Karta(
            id = o["id"].num()?.toLong() ?: return null, qadam = o["qadam"].str() ?: "kelishuv", turi = o["turi"].str() ?: "xabar", sarlavha = o["sarlavha"].str().orEmpty(),
            matn = o["matn"].str(), muallifRol = o["muallif_rol"].str().orEmpty(), muallifNom = o["muallif_nom"].str().orEmpty(), kutilganRol = o["kutilgan_rol"].str(),
            otaKartaId = o["ota_karta_id"].num()?.toLong(), holat = o["holat"].str() ?: "ochiq", bajardiNom = o["bajardi_nom"].str(), bajardiUsul = o["bajardi_usul"].str(),
            yaratildi = o["yaratildi"].str().orEmpty(),
        )
    }

    fun suhbat(body: JsonElement?): BitimSuhbat? {
        val o = body.obj() ?: return null
        val rol = o["mening_rolim"].str() ?: return null
        return BitimSuhbat(rol, o["kartalar"].arr().orEmpty().mapNotNull(::karta))
    }

    // ---- holat chizig'i, karta qoidalari (saytdagi lib/bitim/bitim.ts) ----
    /** 4 qadam har doim shu tartibda: bajarilgan / joriy / kutilmoqda. */
    fun qadamHolati(h: HolatChizigi?): List<Pair<String, QadamHolat>> {
        val b = h?.qadamlar.orEmpty().associate { it.kalit to it.bajarildi }
        return BITIM_QADAMLAR.map { k -> k to (if (b[k] == true) QadamHolat.BAJARILDI else if (h?.joriy == k) QadamHolat.JORIY else QadamHolat.KUTILMOQDA) }
    }

    /** Ro'yxat qatoridagi joriy qadam kaliti (yo'q bo'lsa `null`). */
    fun joriyQadam(h: HolatChizigi?): String? = qadamHolati(h).firstOrNull { it.second == QadamHolat.JORIY }?.first

    /** Karta shu rol uchunmi (vakil buyurtmachi tomonida ishlaydi) va hali ochiqmi: tugma ko'rsatish qoidasi (baza ham tekshiradi). */
    fun menBajaraman(k: Karta, rol: String): Boolean {
        if (k.holat != "ochiq" || k.kutilganRol == null) return false
        return k.kutilganRol == (if (rol == "vakil") "buyurtmachi" else rol)
    }

    /** Kartalarni zanjirga: ota-karta ostida javoblar (tartib: server tartibi). Otasi yo'q javob alohida karta bo'lib qoladi. */
    fun kartaDaraxti(kartalar: List<Karta>): List<KartaDaraxt> {
        val javob = kartalar.filter { it.otaKartaId != null }.groupBy { it.otaKartaId }
        val idlar = kartalar.map { it.id }.toSet()
        return kartalar.filter { it.otaKartaId == null || it.otaKartaId !in idlar }.map { KartaDaraxt(it, javob[it.id].orEmpty()) }
    }

    /** Lentada qadam ajratgichi: oldingi karta qadamidan farq qilgan joyda chiqadi. */
    fun qadamAjratgichlari(daraxt: List<KartaDaraxt>): List<Boolean> {
        var oxirgi: String? = null
        return daraxt.map { d -> (d.karta.qadam != oxirgi).also { oxirgi = d.karta.qadam } }
    }

    /** Yozish qatori: matn bo'sh bo'lsa `null` (yuborilmaydi). Javob — ota-kartaga; oddiy xabar — sarlavha = birinchi satr (<= 200). */
    fun yangiKarta(matn: String, joriyQadam: String?, ota: Karta?): YangiKarta? {
        val m = matn.trim()
        if (m.isEmpty()) return null
        return if (ota != null) YangiKarta(ota.qadam, "javob", "Javob", m.take(4000), ota.id)
        else YangiKarta(joriyQadam ?: "kelishuv", "xabar", (m.lineSequence().firstOrNull().orEmpty().ifEmpty { m }).take(200), m.take(4000), null)
    }

    /** Sarlavhadagi summa: faqat server bergan son, guruhlab (hisob yo'q). Butun bo'lsa kasrsiz. */
    fun summaMatn(v: Double): String {
        val bd = java.math.BigDecimal.valueOf(v)
        val butun = bd.stripTrailingZeros().scale() <= 0
        val s = (if (butun) bd.setScale(0) else bd.setScale(2, java.math.RoundingMode.HALF_UP)).abs().toPlainString()
        val (int, frac) = s.substringBefore('.') to s.substringAfter('.', "")
        val g = int.reversed().chunked(3).joinToString(" ").reversed()
        return (if (v < 0) "−" else "") + g + (if (frac.isNotEmpty()) ",$frac" else "")
    }

    /** ISO vaqt -> «2026-12-17 14:05» (qurilma zonasida); o'qib bo'lmasa xom matn. */
    fun vaqtMatn(iso: String, zona: java.time.ZoneId = java.time.ZoneId.systemDefault()): String =
        runCatching { java.time.OffsetDateTime.parse(iso).atZoneSameInstant(zona).format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")) }.getOrDefault(iso)

    /** Ro'yxat qatori / sarlavha uchun harf: qarshi tomon yoki nomning bosh harfi. */
    fun boshHarf(q: BitimQator): String = (q.qarshiTomon?.takeIf { it.isNotBlank() } ?: q.nom).trim().firstOrNull()?.uppercaseChar()?.toString() ?: "B"

    // ---- ro'yxat filtri ----
    fun chipFiltr(royxat: List<BitimQator>, chip: String): List<BitimQator> = if (chip == "hammasi") royxat else royxat.filter { it.turi == chip }
}

/** Ekran matnlari (saytdagi `t(...)` kalitlari bilan bir xil o'zbekcha matn): [t] — tanlangan tildagi tarjima (`SiteI18n.t`). Bu yerda raqam/pul hisoblanmaydi. */
object BitimKorinish {
    fun qadamNomi(kalit: String, t: (String, Map<String, Any>) -> String): String = t(BITIM_QADAM_NOMI[kalit] ?: kalit, emptyMap())
    fun turNomi(turi: String, turiNom: String, t: (String, Map<String, Any>) -> String): String = t(BITIM_TUR_NOMI[turi] ?: turiNom, emptyMap())
    fun rolNomi(rol: String, t: (String, Map<String, Any>) -> String): String = t(BITIM_ROL_NOMI[rol] ?: rol, emptyMap())

    /** «Pudrat · Buyurtmachi · Qarshi tomon» (ro'yxat qatori). */
    fun qatorSub(q: BitimQator, t: (String, Map<String, Any>) -> String): String =
        turNomi(q.turi, q.turiNom, t) + " · " + rolNomi(q.meningRolim, t) + (q.qarshiTomon?.takeIf { it.isNotBlank() }?.let { " · $it" } ?: "")

    /** Sarlavha tagidagi satr: «Pudrat · Buyurtmachi · holat». */
    fun sarlavhaSub(b: BitimTafsilot, t: (String, Map<String, Any>) -> String): String =
        turNomi(b.turi, b.turiNom, t) + " · " + rolNomi(b.meningRolim, t) + (b.holat.takeIf { it.isNotBlank() }?.let { " · $it" } ?: "")

    fun tomonMatn(x: BitimTomon, t: (String, Map<String, Any>) -> String): String =
        rolNomi(x.rol, t) + ": " + (x.nom ?: "—") + (x.vakilQilgan?.let { " ($it)" } ?: "") + (if (x.ozimiz) " · " + t("siz", emptyMap()) else "") +
            (if (x.holat == "kutilmoqda") " · " + t("kutilmoqda", emptyMap()) else "")

    /** Manba jadvali shartnoma bo'lsa «Shartnoma №id». */
    fun shartnomaMatn(b: BitimTafsilot, t: (String, Map<String, Any>) -> String): String? =
        if (b.manbaJadval != null && "shartnoma" in b.manbaJadval && b.manbaId != null) t("Shartnoma №{id}", mapOf("id" to b.manbaId.toString())) else null

    /** «Summa (QQS siz): 1 234 567» — faqat server summa bergan bo'lsa. */
    fun summaMatn(b: BitimTafsilot, t: (String, Map<String, Any>) -> String): String? = b.summaQqsSiz?.let { t("Summa (QQS siz)", emptyMap()) + ": " + Bitim.summaMatn(it) }

    /** Karta sarlavhasi tagidagi belgi: «Imzo so'rovi · Kelishuv» (oddiy xabarda yo'q). */
    fun kartaBelgi(k: Karta, t: (String, Map<String, Any>) -> String): String? =
        if (k.turi == "xabar") null else t(BITIM_KARTA_NOMI[k.turi] ?: k.turi, emptyMap()) + " · " + qadamNomi(k.qadam, t)

    /** Bajarilgan karta: «Ism» (havola orqali bajarilsa — tasdiqlanmagan ekani aytiladi). */
    fun bajarildiMatn(k: Karta, t: (String, Map<String, Any>) -> String): String? =
        if (k.holat != "bajarildi") null else (k.bajardiNom ?: "") + (if (k.bajardiUsul == "havola") " · " + t("havola orqali, tasdiqlanmagan", emptyMap()) else "")

    fun kutilmoqdaMatn(k: Karta, t: (String, Map<String, Any>) -> String): String? =
        if (k.holat == "ochiq" && k.kutilganRol != null) t("Kutilmoqda: {rol}", mapOf("rol" to rolNomi(k.kutilganRol, t))) else null
}

/**
 * Bitim ichidagi 13 kabinet (tab): qaysi bitim turi va qaysi tomon (rol) uchun ko'rinadi. Saytdagi `bitimTablar.ts` `BITIM_TABLAR` (turlar, rollar) bilan BIR XIL
 * (`BitimTabTest` shu faylni o'qib solishtiradi); kod, nom va sahifa reestrdan (`bitimKabinetlar`). Reestrga yangi kabinet qo'shilsa va bu yerda qoidasi
 * bo'lmasa u HAMMA bitimda ko'rinadi (sahifaning o'z ruxsat qo'riqchisi baribir ishlaydi): hech narsa jim yo'qolmaydi.
 */
object BitimTab {
    private val HAMMA_ROL = setOf("buyurtmachi", "ijrochi", "nazoratchi", "vakil")
    private val NAZORAT_ROL = setOf("vakil", "nazoratchi", "buyurtmachi")
    private val HAMMA_TUR = setOf("pudrat", "subpudrat", "yetkazib_berish", "laboratoriya", "uk_topshirish")

    data class Qoida(val turlar: Set<String>, val rollar: Set<String>)

    val QOIDALAR: Map<String, Qoida> = linkedMapOf(
        "zakazchik" to Qoida(setOf("pudrat"), setOf("buyurtmachi", "vakil")),
        "nazorat" to Qoida(setOf("pudrat"), NAZORAT_ROL),
        "nazorat-tekshiruv" to Qoida(setOf("pudrat"), NAZORAT_ROL),
        "nazorat-jurnal" to Qoida(setOf("pudrat"), NAZORAT_ROL),
        "loyihachi" to Qoida(setOf("pudrat"), setOf("nazoratchi")),
        "taqdimlar" to Qoida(setOf("pudrat", "subpudrat"), NAZORAT_ROL),
        "murojaatlar" to Qoida(HAMMA_TUR, HAMMA_ROL),
        "subpudrat" to Qoida(setOf("subpudrat"), setOf("buyurtmachi")),
        "subpudratchi" to Qoida(setOf("subpudrat"), setOf("ijrochi")),
        "yetkazuvchi" to Qoida(setOf("yetkazib_berish"), setOf("ijrochi")),
        "tender" to Qoida(setOf("yetkazib_berish"), setOf("buyurtmachi")),
        "tender-ochiq" to Qoida(setOf("yetkazib_berish"), setOf("buyurtmachi")),
        "laboratoriya" to Qoida(setOf("laboratoriya"), HAMMA_ROL),
    )

    /** Kabinet shu bitim uchunmi (tur va rol mos; superadmin hamma rolni ko'radi). */
    fun mosmi(k: QobiqBitimKabinet, turi: String, rol: String, superadmin: Boolean = false): Boolean {
        val q = QOIDALAR[k.kod] ?: return true
        return turi in q.turlar && (superadmin || rol in q.rollar)
    }

    /** Ochilgan bitim suhbatidagi tablar (Suhbat tabi har doim birinchi, bu ro'yxatda emas), reestr tartibida. */
    fun tablari(turi: String, rol: String, superadmin: Boolean = false, r: QobiqReestr = QobiqIlova.reestr): List<QobiqBitimKabinet> =
        r.bitimKabinetlar.royxat.filter { mosmi(it, turi, rol, superadmin) }

    /** «Kabinet» ro'yxati: shu sahifa aynan shu tomonga tegishli bitimlar. [kabinet] `null` — filtrsiz. */
    fun kabinetBitimlari(kabinet: QobiqBitimKabinet?, royxat: List<BitimQator>, superadmin: Boolean = false): List<BitimQator> =
        if (kabinet == null) royxat else royxat.filter { mosmi(kabinet, it.turi, it.meningRolim, superadmin) }

    /** Tab ochiladigan joy: shu platformada o'z ekrani bo'lsa native (`ilovaId`), aks holda imzolangan veb sahifa (bilet `/admin/<sahifa>`, zaxira `/q/bitim?s=<kod>`). */
    sealed interface Nishon {
        data class Nativ(val ilovaId: String) : Nishon
        data class Veb(val biletYol: String, val vebYol: String) : Nishon
    }

    fun nishon(k: QobiqBitimKabinet, mavjud: Set<String>): Nishon {
        val id = QobiqIlova.ilovaId(k.sahifa)
        return if (id != null && id in mavjud) Nishon.Nativ(id) else Nishon.Veb(uz.anncorp.smeta.core.qobiq.QobiqBitim.biletYol(k), uz.anncorp.smeta.core.qobiq.QobiqBitim.vebYol(k))
    }
}
