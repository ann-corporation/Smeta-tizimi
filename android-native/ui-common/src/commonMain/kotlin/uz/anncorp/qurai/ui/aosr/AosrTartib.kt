package uz.anncorp.qurai.ui.aosr

import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.sqrt

/*
 * Pure rules ported 1:1 from the site: smeta-section (razdel) order of the register (lib/razdel-xaritasi.ts, lib/ijro-tayyorla.ts), number check, and the
 * suggestions of the bulk linking of acts to smeta rows (lib/aosr-taklif.ts). Nothing is guessed: no suggestion below the threshold, unknown volume = null.
 */

data class AosrQatorMeta(val id: Long, val otaId: Long?, val tartib: Long?, val tur: String?, val nom: String?)
data class AosrRazdel(val id: Long?, val nom: String, val yol: List<Long>)

val AOSR_RAZDELSIZ = AosrRazdel(null, "", listOf(Long.MAX_VALUE))

/** Nearest ancestor with `tur = 'rz'` for every row, with its order path (chain of `tartib ?? id` from the root). */
fun aosrRazdelXaritasi(meta: List<AosrQatorMeta>): Map<Long, AosrRazdel> {
    val byId = meta.associateBy { it.id }
    val yolOf = HashMap<Long, List<Long>>()
    fun yol(id: Long, kor: MutableSet<Long>): List<Long> {
        yolOf[id]?.let { return it }
        val m = byId[id]
        if (m == null || !kor.add(id)) return emptyList()
        val ota = m.otaId?.let { yol(it, kor) } ?: emptyList()
        val r = ota + (m.tartib ?: m.id)
        yolOf[id] = r
        return r
    }
    val out = LinkedHashMap<Long, AosrRazdel>()
    for (m in meta) {
        var cur: AosrQatorMeta? = m; var qadam = 0
        while (cur != null && cur.tur != "rz" && qadam++ < 64) cur = cur.otaId?.let { byId[it] }
        out[m.id] = if (cur != null && cur.tur == "rz") AosrRazdel(cur.id, cur.nom.orEmpty(), yol(cur.id, HashSet())) else AOSR_RAZDELSIZ
    }
    return out
}

fun aosrYolSolishtir(a: List<Long>, b: List<Long>): Int {
    for (i in 0 until maxOf(a.size, b.size)) {
        val x = a.getOrNull(i) ?: -1L; val y = b.getOrNull(i) ?: -1L
        if (x != y) return x.compareTo(y)
    }
    return 0
}

data class AosrTartibMeta(val razdel: AosrRazdel, val ishSana: String?)

/** The act's section = the smallest-path section among its linked rows; work date = start date, else act date. */
fun aosrTartibMeta(a: AosrAkt, qatorIds: List<Long>, rz: Map<Long, AosrRazdel>): AosrTartibMeta {
    val r = qatorIds.mapNotNull { rz[it] }.filter { it.id != null }.sortedWith { x, y -> aosrYolSolishtir(x.yol, y.yol) }.firstOrNull() ?: AOSR_RAZDELSIZ
    return AosrTartibMeta(r, a.boshlanish ?: a.sana)
}

/** Register order of the site: section order -> work date -> number -> id. No section / date = last. */
fun aosrTartibla(akts: List<AosrAkt>, meta: Map<Long, AosrTartibMeta> = emptyMap()): List<AosrAkt> =
    akts.sortedWith { a, b ->
        val x = meta[a.id]; val y = meta[b.id]
        val c1 = aosrYolSolishtir(x?.razdel?.yol ?: AOSR_RAZDELSIZ.yol, y?.razdel?.yol ?: AOSR_RAZDELSIZ.yol)
        if (c1 != 0) return@sortedWith c1
        val c2 = (x?.ishSana ?: a.boshlanish ?: a.sana ?: "9999").compareTo(y?.ishSana ?: b.boshlanish ?: b.sana ?: "9999")
        if (c2 != 0) return@sortedWith c2
        val c3 = (raqamSoniOrMax(a.raqam)).compareTo(raqamSoniOrMax(b.raqam))
        if (c3 != 0) c3 else a.id.compareTo(b.id)
    }

private fun raqamSoniOrMax(r: String?): Long = Regex("\\d+").find(r.orEmpty())?.value?.toLongOrNull() ?: Long.MAX_VALUE

/** Gaps (1..max missing) and duplicates among numeric act numbers. */
data class AosrRaqamHolati(val yoq: List<Long>, val takror: List<Long>)

fun aosrRaqamTekshiruv(akts: List<AosrAkt>): AosrRaqamHolati {
    val soni = akts.mapNotNull { Regex("\\d+").find(it.raqam)?.value?.toLongOrNull() }.filter { it > 0 }
    val bor = HashSet<Long>(); val takror = HashSet<Long>()
    for (n in soni) { if (!bor.add(n)) takror.add(n) }
    val max = soni.maxOrNull() ?: 0L
    return AosrRaqamHolati((1..max).filter { it !in bor }, takror.sorted())
}

/**
 * Auto-made drafts are not part of the print book or of any act count. The server's reason wins (`qoralama_sabab`, sent together with
 * `skan_bor`); an older server has no such field and only the visible marks remain: «avto:» in the note or an automatic number.
 */
fun aosrAvtoQoralama(a: AosrAkt): Boolean = aosrQoralamaSababi(a) != null

fun aosrQoralamaSababi(a: AosrAkt): String? {
    if (a.skanBor != null) return a.qoralamaSabab
    if (a.holat != "yangi" || a.qoralamaBelgi == false) return null
    if (Regex("^\\s*avto\\s*:", RegexOption.IGNORE_CASE).containsMatchIn(a.izoh)) return "avto_izoh"
    return if (Regex("^(A|AU|S|OQ)-\\d{4,}$").matches(a.raqam)) "avto_raqam" else null
}

/** Acts of the print book in the order of the register: not cancelled, not auto drafts. */
fun aosrKitobAktlari(akts: List<AosrAkt>, meta: Map<Long, AosrTartibMeta>): List<AosrAkt> =
    aosrTartibla(akts.filter { it.holat != "bekor" && !aosrAvtoQoralama(it) }, meta)

// ================================================================================================ suggestions (aosr-taklif.ts)

private val TO_XTA = setOf("для", "при", "под", "над", "без", "или", "как", "все", "вид", "тип", "ввод", "акт", "работ", "работы", "устройство", "ustanovka", "bilan", "uchun", "dan", "va")
private val SOZ = Regex("[a-zа-яўқғҳ]{3,}")
private val BELGI = Regex("[ʻʼ’‘`']")

/** Stems: lower case, ё->е, first 5 letters (robust to Russian / Uzbek endings). */
fun aosrIldizlar(matn: String?): List<String> {
    val t = matn.orEmpty().lowercase().replace('ё', 'е').replace(BELGI, "")
    val out = ArrayList<String>()
    for (m in SOZ.findAll(t)) { val s = m.value; if (s in TO_XTA) continue; out.add(if (s.length > 5) s.substring(0, 5) else s) }
    return out
}

private val ISH_TURI = mapOf(
    "armatura" to listOf("армир", "арма", "армат", "armat", "armir"), "beton" to listOf("бетон", "beton", "бетони"),
    "opalubka" to listOf("опал", "opalu", "щитов"), "gidroizol" to listOf("гидро", "gidro", "изоля", "izola", "оклее", "обмаз", "мастик"),
    "kladka" to listOf("кладк", "klad", "gisht", "gʻish", "кирпи"),
    "zasipka" to listOf("засып", "zasip", "уплот", "уплотн", "обрат", "tuproq", "грунт", "котло", "kotlo"),
    "asos" to listOf("подго", "основ", "osto", "щебен", "песча", "tayan", "tayyor"), "montaj" to listOf("монта", "montaj", "установ", "укладк", "ukladk"),
    "shtukatur" to listOf("штука", "shtuk", "стяжк", "styaj"), "isitish" to listOf("утепл", "утепи", "izolyats", "isitg"),
    "dazmol" to listOf("покра", "окраск", "rang", "грунтов"), "tom" to listOf("кровл", "krovl", "tom"),
)
private val ELEMENT = mapOf(
    "poydevor" to listOf("фунда", "poyde", "фундам", "лента", "lenta", "ростве"), "plita" to listOf("плита", "плит", "plita", "перек"),
    "ustun" to listOf("колон", "ustun", "колонн"), "devor" to listOf("стена", "стен", "devor", "перег"), "balka" to listOf("балка", "балк", "riger", "ригел", "прогон"),
    "zina" to listOf("лестн", "zina", "марш", "площа"), "pol" to listOf("пол", "pol", "полы", "стяжк"),
    "tom" to listOf("кровл", "крыша", "tom", "парап", "кровли"), "kanal" to listOf("канал", "труб", "truba", "колод", "лоток"), "asos" to listOf("основ", "osto", "подго"),
)

private fun guruhla(stems: List<String>, lugat: Map<String, List<String>>): Set<String> {
    val out = LinkedHashSet<String>()
    for (s in stems) for ((g, ildiz) in lugat) if (ildiz.any { k -> val kk = k.take(5); s == kk || (kk.length >= 4 && s.startsWith(kk)) }) out.add(g)
    return out
}

data class AosrTaklif(val qatorId: Long, val ball: Double, val nom: String, val razdelId: Long?, val razdelNom: String, val faktBor: Boolean, val sabab: List<String>)
data class AosrTaklifIsh(val id: Long, val nom: String, val razdelId: Long?, val razdelNom: String, val faktBor: Boolean, val stems: List<String>, val ishTuri: Set<String>, val element: Set<String>)

/** Active smeta WORK candidates (`tur = 'bl'`); [faktQatorlar] = rows with a fact volume > 0. */
fun aosrIshNomzodlari(meta: List<AosrQatorMeta>, faktQatorlar: Set<Long>): List<AosrTaklifIsh> {
    val rz = aosrRazdelXaritasi(meta)
    return meta.filter { it.tur == "bl" && !it.nom.isNullOrBlank() }.map { m ->
        val r = rz[m.id]; val stems = aosrIldizlar(m.nom)
        AosrTaklifIsh(m.id, m.nom.orEmpty(), r?.id, r?.nom.orEmpty(), m.id in faktQatorlar, stems, guruhla(stems, ISH_TURI), guruhla(stems, ELEMENT))
    }
}

private fun sobit(n: Double) = floor(n * 1000 + 0.5) / 1000

/** Up to [n] (3) suggestions per act, by falling score; below [minBall] none. Ties: fact first, then the smaller id. */
fun aosrTakliflarQur(aktlar: List<AosrAkt>, ishlar: List<AosrTaklifIsh>, n: Int = 3, minBall: Double = 0.3): Map<Long, List<AosrTaklif>> {
    val natija = LinkedHashMap<Long, List<AosrTaklif>>()
    if (ishlar.isEmpty()) return natija
    val df = HashMap<String, Int>()
    for (i in ishlar) for (s in i.stems.toSet()) df[s] = (df[s] ?: 0) + 1
    val total = ishlar.size
    fun idf(s: String) = ln(1.0 + total.toDouble() / (1 + (df[s] ?: 0)))
    val indeks = HashMap<String, MutableList<Int>>()
    ishlar.forEachIndexed { k, i -> for (s in i.stems.toSet()) indeks.getOrPut(s) { ArrayList() }.add(k) }
    val ishNorma = ishlar.map { i -> sqrt(i.stems.toSet().sumOf { s -> idf(s) * idf(s) }).let { if (it == 0.0) 1.0 else it } }
    val razdelIldiz = HashMap<Long?, Set<String>>()
    for (i in ishlar) if (!razdelIldiz.containsKey(i.razdelId)) razdelIldiz[i.razdelId] = aosrIldizlar(i.razdelNom).toSet()

    for (a in aktlar) {
        val nomStems = aosrIldizlar(a.ishNomi)
        val hammaStems = aosrIldizlar("${a.ishNomi} ${a.ishTavsifi}")
        if (hammaStems.isEmpty()) continue
        val aSet = (if (nomStems.isNotEmpty()) nomStems else hammaStems).toSet()
        val aNorma = sqrt(aSet.sumOf { s -> idf(s) * idf(s) }).let { if (it == 0.0) 1.0 else it }
        val aTuri = guruhla(hammaStems, ISH_TURI); val aElement = guruhla(hammaStems, ELEMENT)
        val nomzod = LinkedHashMap<Int, Double>()
        for (s in aSet) for (k in indeks[s].orEmpty()) nomzod[k] = (nomzod[k] ?: 0.0) + idf(s) * idf(s)
        val royxat = ArrayList<AosrTaklif>()
        for ((k, kesish) in nomzod) {
            val i = ishlar[k]
            val sabab = ArrayList<String>()
            var ball = kesish / (aNorma * ishNorma[k])
            val turMos = aTuri.any { it in i.ishTuri }
            val turZid = aTuri.isNotEmpty() && i.ishTuri.isNotEmpty() && !turMos
            val elMos = aElement.any { it in i.element }
            val elZid = aElement.isNotEmpty() && i.element.isNotEmpty() && !elMos
            if (turMos) { ball += 0.25; sabab.add("ish turi mos") }
            if (turZid) ball -= 0.3
            if (elMos) { ball += 0.2; sabab.add("element mos") }
            if (elZid) ball -= 0.1
            val rIl = razdelIldiz[i.razdelId]
            if (rIl != null && rIl.isNotEmpty()) {
                val hamma = hammaStems.toSet()
                val mos = rIl.count { it in hamma }
                if (mos > 0) { ball += 0.15 * minOf(1.0, mos.toDouble() / minOf(3, rIl.size)); sabab.add("razdel nomi mos") }
            }
            if (i.faktBor) { ball += 0.1; sabab.add("fakt bor") }
            sabab.add(0, "nom o‘xshash")
            ball = maxOf(0.0, minOf(1.0, ball))
            if (ball < minBall) continue
            royxat.add(AosrTaklif(i.id, sobit(ball), i.nom, i.razdelId, i.razdelNom, i.faktBor, sabab))
        }
        royxat.sortWith { x, y ->
            val c = y.ball.compareTo(x.ball)
            if (c != 0) c else { val f = y.faktBor.compareTo(x.faktBor); if (f != 0) f else x.qatorId.compareTo(y.qatorId) }
        }
        if (royxat.isNotEmpty()) natija[a.id] = royxat.take(n)
    }
    return natija
}

data class AosrRazdelGuruhi(val razdelId: Long?, val razdelNom: String, val aktlar: List<Long>)

fun aosrRazdelBoyicha(aktIdlar: List<Long>, takliflar: Map<Long, List<AosrTaklif>>): Pair<List<AosrRazdelGuruhi>, List<Long>> {
    val m = LinkedHashMap<Long?, Pair<String, MutableList<Long>>>()
    val taklifsiz = ArrayList<Long>()
    for (id in aktIdlar) {
        val t = takliflar[id]?.firstOrNull()
        if (t == null) { taklifsiz.add(id); continue }
        m.getOrPut(t.razdelId) { t.razdelNom to ArrayList() }.second.add(id)
    }
    val g = m.map { (k, v) -> AosrRazdelGuruhi(k, v.first, v.second) }.sortedWith { a, b ->
        val c = b.aktlar.size.compareTo(a.aktlar.size); if (c != 0) c else a.razdelNom.compareTo(b.razdelNom)
    }
    return g to taklifsiz
}

const val AOSR_ISHONCH_SUKUT = 0.7
fun aosrIshonch(ball: Double, chegara: Double = AOSR_ISHONCH_SUKUT): String = if (ball >= chegara) "yuqori" else if (ball >= chegara * 0.7) "orta" else "past"

private fun birlikNormal(b: String?): String =
    b.orEmpty().lowercase().replace(Regex("[\\s.]"), "").replace('³', '3').replace('²', '2').replace('m', 'м').replace("kg", "кг")

private val HAJM_RE = Regex("(\\d{1,7}(?:[.,]\\d{1,4})?)\\s*(м[\\u00B2\\u00B3]|м[23]|m[23]|кг|т|шт|п\\.?\\s?м|м(?![а-яa-z]))", setOf(RegexOption.IGNORE_CASE))

/** Volume from the act text («100 м3», «12,5 м²») only when the unit EQUALS the row's unit (mm / sm are thicknesses, not volume). */
fun aosrMatndanHajm(a: AosrAkt, qatorBirlik: String?): Double? {
    val bn = birlikNormal(qatorBirlik)
    if (bn.isEmpty()) return null
    val matn = "${a.bajarilgan} ${a.ishNomi} ${a.ishTavsifi}"
    for (m in HAJM_RE.findAll(matn)) {
        if (birlikNormal(m.groupValues[2]) != bn) continue
        val v = m.groupValues[1].replace(',', '.').toDoubleOrNull()
        if (v != null && v > 0) return v
    }
    return null
}

data class AosrOmmaviyJuft(val aktId: Long, val qatorId: Long, val ball: Double, var hajm: Double?, var hajmManba: String)
data class AosrOmmaviyReja(val juftlar: List<AosrOmmaviyJuft>, val qolda: List<Long>)
data class AosrQatorFakt(val fakt: Double?, val birlik: String?, val asoslangan: Double = 0.0)

/**
 * Bulk plan: per act the chosen row (choice or top suggestion); score >= threshold goes to «accept», the rest «by hand». Volume: from the act text
 * (when the unit matches), else the fact remainder (fact - already based - text volumes) split evenly to 3 decimals; unknown fact = null (never 0).
 */
fun aosrOmmaviyReja(
    aktlar: Map<Long, AosrAkt>, takliflar: Map<Long, List<AosrTaklif>>, qatorlar: Map<Long, AosrQatorFakt>,
    chegara: Double = AOSR_ISHONCH_SUKUT, tanlov: Map<Long, Long> = emptyMap(),
): AosrOmmaviyReja {
    val juftlar = ArrayList<AosrOmmaviyJuft>(); val qolda = ArrayList<Long>()
    for ((aktId, tk) in takliflar) {
        val tan = tanlov[aktId]
        val t: Pair<Long, Double>? = if (tan != null) (tk.firstOrNull { it.qatorId == tan }?.let { it.qatorId to it.ball } ?: (tan to 1.0)) else tk.firstOrNull()?.let { it.qatorId to it.ball }
        if (t == null || (tan == null && t.second < chegara)) { qolda.add(aktId); continue }
        juftlar.add(AosrOmmaviyJuft(aktId, t.first, t.second, null, "yoq"))
    }
    val qatorBoyicha = LinkedHashMap<Long, MutableList<AosrOmmaviyJuft>>()
    for (j in juftlar) qatorBoyicha.getOrPut(j.qatorId) { ArrayList() }.add(j)
    for ((qid, js) in qatorBoyicha) {
        val q = qatorlar[qid]
        val matnli = ArrayList<AosrOmmaviyJuft>(); val matnsiz = ArrayList<AosrOmmaviyJuft>()
        for (j in js) {
            val h = aktlar[j.aktId]?.let { aosrMatndanHajm(it, q?.birlik) }
            if (h != null) { j.hajm = h; j.hajmManba = "matn"; matnli.add(j) } else matnsiz.add(j)
        }
        if (matnsiz.isEmpty() || q?.fakt == null) continue
        val qoldiq = q.fakt - q.asoslangan - matnli.sumOf { it.hajm ?: 0.0 }
        if (qoldiq <= 0) continue
        val har = floor(qoldiq / matnsiz.size * 1000 + 0.5) / 1000
        for (j in matnsiz) { j.hajm = har; j.hajmManba = "fakt" }
    }
    return AosrOmmaviyReja(juftlar, qolda)
}

/** Not cancelled and linked to no smeta row. */
fun aosrBoglanmaganAktlar(akts: List<AosrAkt>): List<Long> = akts.filter { it.holat != "bekor" && (it.boglanganIsh ?: 0) == 0 }.map { it.id }
