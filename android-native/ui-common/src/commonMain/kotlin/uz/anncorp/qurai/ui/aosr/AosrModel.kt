package uz.anncorp.qurai.ui.aosr

import kotlinx.serialization.json.JsonObject
import kotlin.math.roundToLong
import uz.anncorp.qurai.ui.kompaniya.arr
import uz.anncorp.qurai.ui.kompaniya.bool
import uz.anncorp.qurai.ui.kompaniya.dbl
import uz.anncorp.qurai.ui.kompaniya.lng
import uz.anncorp.qurai.ui.kompaniya.obj
import uz.anncorp.qurai.ui.kompaniya.str

/*
 * AOSR (yashirin ishlar dalolatnomasi) data model and pure rules, the same as the site's `/admin/aosr` (frontend/src/test02/TestAosr.tsx,
 * api/t2-ijro.ts `AosrV2`, lib/aosr-sana.ts, lib/aosr-zanjir.ts, lib/aosr-qoralama.ts). Nothing here is computed on the server's behalf:
 * every figure shown (hajm, soni) is what the server sent; an unknown value stays null (a dash), never 0.
 */

/** One commission member (`komissiya` of the act): role + optional name / position / organisation. */
data class AosrKom(val rol: String, val fio: String = "", val lavozim: String = "", val tashkilot: String = "")

/** Structured material row (`materiallar_json`): edited through `aosr_tahrir_v1` with a dry-run first. */
data class AosrMat(val nomi: String, val marka: String = "", val xarakteristika: String = "", val soni: Double? = null, val birlik: String = "")

data class AosrAkt(
    val id: Long, val obyektId: Long, val tur: String, val raqam: String, val sana: String?, val ishNomi: String, val ishTavsifi: String,
    val boshlanish: String?, val tugash: String?, val blank: String, val loyihaTashkiloti: String, val loyihaHujjati: String, val materiallar: String,
    val chetlanishlar: String, val keyingiIshlar: String, val komissiya: List<AosrKom>, val pdfUrl: String?, val izoh: String, val holat: String,
    val versiya: Long, val boglanganIsh: Int?, val protokolSoni: Int?, val materialJson: List<AosrMat>, val seriya: String?, val yangilandi: String?,
)

/** A done work / material / equipment row of the object (`t2_aosr_coverage`): [faktHajm] null = the server sent none (never guessed). */
data class AosrIsh(
    val qatorId: Long, val nom: String, val kod: String?, val birlik: String?, val kat: String?, val faktHajm: Double?,
    val yashirin: Boolean, val aktBor: Boolean, val aktHolat: String?,
)

data class AosrSanaMuammo(val id: Long, val raqam: String, val sana: String?, val boshlanish: String?, val tugash: String?, val muammo: List<String>)
data class AosrSana(val jami: Int?, val teskari: Int?, val kelajak: Int?, val sanasiz: Int?, val aktlar: List<AosrSanaMuammo>)

/** One act-to-counterparty submission (`/api/tomon` taqdim) of an AOSR: its status IS the signature status of a draft. */
data class AosrTaqdim(val id: Long, val manbaId: Long, val holat: String, val qarshiNom: String?, val qaror: String?)

/** An active contact (aloqa) that may receive an AOSR. */
data class AosrAloqa(val id: Long, val nom: String, val rol: String)

/** What the user typed into the form (all text): turned into the `malumot` of `aosr_yoz_v2` by [AosrWire.malumot]. */
data class AosrForma(
    val id: Long? = null, val versiya: Long? = null,
    val tur: String = "aosr", val raqam: String = "", val sana: String = "", val blank: String = "subpudratchisiz",
    val ishNomi: String = "", val ishTavsifi: String = "", val loyihaTashkiloti: String = "", val loyihaHujjati: String = "",
    val materiallar: String = "", val chetlanishlar: String = "Нет", val boshlanish: String = "", val tugash: String = "", val keyingiIshlar: String = "",
    val komissiya: List<AosrKom> = emptyList(), val holat: String = "yangi",
)

// ---------------------------------------------------------------- names

val AOSR_TURLAR = listOf("aosr", "oraliq_qabul", "sinov", "ustanovka")
val AOSR_HOLATLAR = listOf("yangi", "tasdiqlangan", "qogoz", "bekor")
/** Roles of the commission blank (`ROL_NOMI` of TestAosr.tsx). */
val AOSR_ROLLAR = listOf("smo", "subpudratchi", "bosh_pudratchi", "texnadzor", "loyihachi", "boshqa")

fun aosrTurNomi(t: (String) -> String, tur: String): String = when (tur) {
    "aosr" -> t("АОСР (yashirin ishlar)"); "oraliq_qabul" -> t("Oraliq qabul (mas’ul konstruksiyalar)"); "sinov" -> t("Sinov akti")
    "ustanovka" -> t("Uskuna oʻrnatish akti (АУ)"); else -> tur
}

fun aosrHolatNomi(t: (String) -> String, h: String): String = when (h) {
    "yangi" -> t("Qoralama"); "tasdiqlangan" -> t("Tasdiqlangan"); "qogoz" -> t("Qog‘ozda imzolangan"); "bekor" -> t("Bekor"); else -> h
}

fun aosrRolNomi(t: (String) -> String, rol: String): String = when (rol) {
    "smo" -> t("Qurilish-montaj tashkiloti (СМО)"); "subpudratchi" -> t("Subpudratchi"); "bosh_pudratchi" -> t("Bosh pudratchi")
    "texnadzor" -> t("Texnik nazorat (buyurtmachi)"); "loyihachi" -> t("Loyihachi (avtorlik nazorati)"); "boshqa" -> t("Boshqa"); else -> rol
}

/** Taqdim (sent to the counterparty) status words of the site (`TaqdimHolat`). */
fun aosrTaqdimNomi(t: (String) -> String, h: String): String = when (h) {
    "yuborilgan" -> t("Yuborilgan"); "ko_rilmoqda" -> t("Ko‘rib chiqilmoqda"); "qabul" -> t("Qabul qilindi"); "rad" -> t("Rad etildi")
    "tuzatish" -> t("Tuzatish so‘ralgan"); "qaytarilgan" -> t("Qaytarib olingan"); else -> h
}

/** Blank commission of a new act: the site's default order (`aosrKomissiyaTartibi`) of the blank variant. */
fun aosrKomissiyaTartibi(variant: String): List<AosrKom> =
    (if (variant == "subpudratchili") listOf("subpudratchi", "bosh_pudratchi", "texnadzor", "loyihachi") else listOf("smo", "texnadzor", "loyihachi")).map { AosrKom(it) }

/** UI hint only (the server decides every write): read-only roles do not see the write buttons. */
fun aosrYozaOladi(role: String?): Boolean = role.orEmpty().trim().lowercase() !in setOf("kuzatuvchi", "buyurtmachi", "zakazchik", "texnadzor")

// ---------------------------------------------------------------- dates (aosr-sana.ts: the same rule as the DB trigger)

private val ISO10 = Regex("^\\d{4}-\\d{2}-\\d{2}$")
private fun kun(s: String?): String? = s?.take(10)?.takeIf { ISO10.matches(it) }

/** Today's date in Tashkent (UTC+5) as `YYYY-MM-DD`, from epoch milliseconds. */
fun bugunToshkent(epochMillis: Long): String = epochDayIso((epochMillis + 5L * 3_600_000L).floorDiv(86_400_000L))

/** Days since 1970-01-01 -> `YYYY-MM-DD` (inverse of the civil-from-days used by `isoEpochDay`). */
fun epochDayIso(days: Long): String {
    val z = days + 719468
    val era = z.floorDiv(146097L)
    val doe = z - era * 146097
    val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    val y0 = yoe + era * 400
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = doy - (153 * mp + 2) / 5 + 1
    val m = if (mp < 10) mp + 3 else mp - 9
    val y = if (m <= 2) y0 + 1 else y0
    return "${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}"
}

/** `teskari` (start after finish / after the act date), `kelajak` (a date in the future) or null. ISO dates compare as text. */
fun aosrSanaXatosi(sana: String?, boshlanish: String?, tugash: String?, bugun: String): String? {
    val s = kun(sana); val b = kun(boshlanish); val t = kun(tugash)
    if (b != null && t != null && b > t) return "teskari"
    if (b != null && s != null && b > s) return "teskari"
    if ((s != null && s > bugun) || (b != null && b > bugun) || (t != null && t > bugun)) return "kelajak"
    return null
}

fun aosrSanaXatoMatni(t: (String) -> String, x: String): String = when (x) {
    "teskari" -> t("Ish boshlanishi tugashidan yoki akt sanasidan keyin bo‘lishi mumkin emas"); else -> t("Sana kelajakda bo‘lishi mumkin emas")
}

// ---------------------------------------------------------------- numbering and draft (aosr-zanjir.ts, aosr-qoralama.ts)

private fun raqamSoni(r: String?): Long? = Regex("\\d+").find(r.orEmpty())?.value?.toLongOrNull()

/** Next number of the object: the largest number of the not-cancelled acts + 1 (an empty list = 1). */
fun keyingiAosrRaqam(akts: List<AosrAkt>): Long =
    (akts.filter { it.holat != "bekor" }.mapNotNull { raqamSoni(it.raqam) }.filter { it > 0 }.maxOrNull() ?: 0L) + 1

/** `kat` of a material / equipment row: Cyrillic "МАТ" / "ОБ" in the DB, Latin "mat" / "ob" in old rows; both are resources. */
fun aosrResursKatmi(kat: String?): Boolean {
    val k = kat.orEmpty().trim().lowercase()
    return k == "mat" || k == "ob" || k == "мат" || k == "об"
}

/** `12 345,5` like the site's ru-RU, at most 3 decimals, no trailing zeros. */
fun aosrHajmMatni(v: Double): String {
    val total = kotlin.math.abs(v * 1000.0).roundToLong()
    val neg = v < 0 && total > 0
    val whole = total / 1000
    val frac = (total % 1000).toInt()
    val grouped = whole.toString().reversed().chunked(3).joinToString(" ").reversed()
    val fr = if (frac == 0) "" else "," + frac.toString().padStart(3, '0').trimEnd('0')
    return (if (neg) "-" else "") + grouped + fr
}

data class AosrQoralama(val ishNomi: String, val ishTavsifi: String, val materiallar: String)

/** Draft text of an act from the chosen done rows: works -> section 1, materials / equipment -> section 3. Volume only when the server gave one. */
fun aosrQoralamaTanlangandan(tanlangan: List<AosrIsh>): AosrQoralama {
    fun line(c: AosrIsh) = c.nom + (c.faktHajm?.let { " — " + aosrHajmMatni(it) + (c.birlik?.let { b -> " $b" } ?: "") } ?: "")
    val ishlar = tanlangan.filter { !aosrResursKatmi(it.kat) }
    val mat = tanlangan.filter { aosrResursKatmi(it.kat) }
    return AosrQoralama(ishlar.firstOrNull()?.nom ?: mat.firstOrNull()?.nom ?: "", ishlar.joinToString("\n") { line(it) }, mat.joinToString("; ") { line(it) })
}

/** The form of a NEW act: next number, today, the last act's blank variant / designer / commission (so they are not retyped), draft from chosen rows. */
fun aosrYangiForma(akts: List<AosrAkt>, bugun: String, tanlangan: List<AosrIsh> = emptyList()): AosrForma {
    val faol = akts.filter { it.holat != "bekor" }
    val oxirgi = faol.firstOrNull()
    val kom = faol.firstOrNull { it.komissiya.isNotEmpty() }?.komissiya ?: aosrKomissiyaTartibi("subpudratchisiz")
    val q = if (tanlangan.isNotEmpty()) aosrQoralamaTanlangandan(tanlangan) else null
    return AosrForma(
        raqam = keyingiAosrRaqam(akts).toString(), sana = bugun, blank = oxirgi?.blank ?: "subpudratchisiz", loyihaTashkiloti = oxirgi?.loyihaTashkiloti.orEmpty(),
        komissiya = kom.map { it.copy() },
        ishNomi = q?.ishNomi.orEmpty(), ishTavsifi = q?.ishTavsifi.orEmpty(), materiallar = q?.materiallar.orEmpty(),
    )
}

fun aosrFormaFrom(a: AosrAkt) = AosrForma(
    id = a.id, versiya = a.versiya, tur = a.tur, raqam = a.raqam, sana = a.sana.orEmpty(), blank = a.blank, ishNomi = a.ishNomi, ishTavsifi = a.ishTavsifi,
    loyihaTashkiloti = a.loyihaTashkiloti, loyihaHujjati = a.loyihaHujjati, materiallar = a.materiallar, chetlanishlar = a.chetlanishlar,
    boshlanish = a.boshlanish.orEmpty(), tugash = a.tugash.orEmpty(), keyingiIshlar = a.keyingiIshlar, komissiya = a.komissiya, holat = if (a.holat == "bekor") "yangi" else a.holat,
)

/** null = ok, otherwise `nom` (title missing) / `teskari` / `kelajak` (the screen maps it to a message). */
fun aosrTekshir(f: AosrForma, bugun: String): String? =
    if (f.ishNomi.isBlank()) "nom" else aosrSanaXatosi(f.sana.ifBlank { null }, f.boshlanish.ifBlank { null }, f.tugash.ifBlank { null }, bugun)

/** Tool for the list: holat filter ("" = all) + free text over number, title, description. Cancelled acts only when asked. */
fun aosrFiltr(akts: List<AosrAkt>, holat: String, query: String, bekorKorsat: Boolean): List<AosrAkt> {
    val q = query.trim().lowercase()
    return akts.filter { a ->
        (a.holat != "bekor" || bekorKorsat || holat == "bekor") && (holat.isEmpty() || a.holat == holat) &&
            (q.isEmpty() || a.raqam.lowercase().contains(q) || a.ishNomi.lowercase().contains(q) || a.ishTavsifi.lowercase().contains(q))
    }
}

/** Sort of the register: by the act's date, then number (the site additionally orders by smeta section; that needs the whole tree and stays on the site). */
fun aosrTartibla(akts: List<AosrAkt>): List<AosrAkt> =
    akts.sortedWith(compareBy<AosrAkt>({ it.sana ?: it.boshlanish ?: "9999-99-99" }, { raqamSoni(it.raqam) ?: Long.MAX_VALUE }, { it.id }))

fun aosrHolatlarSoni(akts: List<AosrAkt>): Map<String, Int> = AOSR_HOLATLAR.associateWith { h -> akts.count { it.holat == h } }

/** Works picker: free text over name / code, optionally only rows with no act yet. */
fun aosrIshFiltr(ishlar: List<AosrIsh>, query: String, faqatAktsiz: Boolean): List<AosrIsh> {
    val q = query.trim().lowercase()
    return ishlar.filter { (!faqatAktsiz || !it.aktBor) && (q.isEmpty() || it.nom.lowercase().contains(q) || it.kod.orEmpty().lowercase().contains(q)) }
}

/** Latest submission (highest id) of each AOSR; `qaytarilgan` (the contractor took it back) counts as not sent (the act is a draft again). */
fun aosrTaqdimHolatlari(rows: List<AosrTaqdim>): Map<Long, AosrTaqdim> {
    val eng = HashMap<Long, AosrTaqdim>()
    for (x in rows) { val o = eng[x.manbaId]; if (o == null || x.id > o.id) eng[x.manbaId] = x }
    return eng.filterValues { it.holat != "qaytarilgan" }
}

/** Contacts that can receive an AOSR: active ones whose counterpart role accepts it (`taqdimQabulRollari('aosr')`). */
val AOSR_QABUL_ROLLARI = setOf("zakazchik", "texnadzor", "loyihachi")
fun aosrQabulQiluvchilar(aloqalar: List<AosrAloqa>): List<AosrAloqa> = aloqalar.filter { it.rol in AOSR_QABUL_ROLLARI }

// ---------------------------------------------------------------- parsers

private fun JsonObject.s(k: String) = this[k].str().orEmpty()

fun parseKom(o: JsonObject) = AosrKom(o.s("rol").ifBlank { "boshqa" }, o.s("fio"), o.s("lavozim"), o.s("tashkilot"))
fun parseMat(o: JsonObject) = AosrMat(o.s("nomi"), o.s("marka"), o.s("xarakteristika"), o["soni"].dbl(), o.s("birlik"))

fun parseAkt(o: JsonObject): AosrAkt? {
    val id = o["id"].lng() ?: return null
    return AosrAkt(
        id, o["obyekt_id"].lng() ?: 0L, o.s("tur").ifBlank { "aosr" }, o.s("raqam"), o["sana"].str()?.take(10), o.s("ish_nomi"), o.s("ish_tavsifi"),
        o["boshlanish_sana"].str()?.take(10), o["tugash_sana"].str()?.take(10), o.s("blank_varianti").ifBlank { "subpudratchisiz" }, o.s("loyiha_tashkiloti"),
        o.s("loyiha_hujjati"), o.s("materiallar"), o.s("chetlanishlar"), o.s("keyingi_ishlar"),
        o["komissiya"].arr()?.mapNotNull { it.obj() }?.map(::parseKom).orEmpty(), o["pdf_url"].str()?.takeIf { it.isNotBlank() }, o.s("izoh"),
        o.s("holat").ifBlank { "yangi" }, o["versiya"].lng() ?: 1L, o["boglangan_ish_soni"].lng()?.toInt(), o["protokol_soni"].lng()?.toInt(),
        o["materiallar_json"].arr()?.mapNotNull { it.obj() }?.map(::parseMat).orEmpty(), o["seriya_nom"].str(), o["yangilandi"].str(),
    )
}

fun parseIsh(o: JsonObject): AosrIsh? {
    val id = o["qator_id"].lng() ?: return null
    return AosrIsh(id, o.s("nom"), o["kod"].str(), o["birlik"].str(), o["kat"].str(), o["fakt_hajm"].dbl(), o["yashirin"].bool() == true, o["akt_bor"].bool() == true, o["akt_holat"].str())
}

fun parseSana(o: JsonObject): AosrSana {
    val r = o["natija"].obj() ?: o
    val soni = r["soni"].obj()
    return AosrSana(
        soni?.get("jami").lng()?.toInt(), soni?.get("teskari").lng()?.toInt(), soni?.get("kelajak").lng()?.toInt(), soni?.get("sanasiz").lng()?.toInt(),
        r["aktlar"].arr()?.mapNotNull { it.obj() }?.mapNotNull { a ->
            val id = a["id"].lng() ?: return@mapNotNull null
            AosrSanaMuammo(id, a.s("raqam"), a["sana"].str(), a["boshlanish_sana"].str(), a["tugash_sana"].str(), a["muammo"].arr()?.mapNotNull { it.str() }.orEmpty())
        }.orEmpty(),
    )
}

/** `/api/tomon` answers are `{natija:[...]}` or the array under a list key; each taqdim row is read defensively. */
fun parseTaqdimlar(o: JsonObject): List<AosrTaqdim> {
    val arr = o["natija"].arr() ?: o["natija"].obj()?.let { it["taqdimlar"].arr() ?: it["qatorlar"].arr() } ?: o["taqdimlar"].arr() ?: o["qatorlar"].arr() ?: return emptyList()
    return arr.mapNotNull { it.obj() }.mapNotNull { r ->
        if (r["resurs"].str() != "aosr") return@mapNotNull null
        val id = r["id"].lng() ?: return@mapNotNull null
        val manba = r["manba_id"].lng() ?: return@mapNotNull null
        AosrTaqdim(id, manba, r.s("holat"), r["qarshi_nom"].str(), r["qaror_izoh"].str())
    }
}

fun parseAloqalar(o: JsonObject): List<AosrAloqa> {
    val arr = o["natija"].arr() ?: o["natija"].obj()?.get("aloqalar").arr() ?: o["aloqalar"].arr() ?: return emptyList()
    return arr.mapNotNull { it.obj() }.mapNotNull { r ->
        if (r["holat"].str() != "faol") return@mapNotNull null
        val id = r["id"].lng() ?: return@mapNotNull null
        AosrAloqa(id, r["qarshi_nom"].str() ?: r["nom"].str() ?: "#$id", r["qarshi_rol"].str().orEmpty())
    }
}
