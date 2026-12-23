package uz.anncorp.qurai.ui.kompaniya

/*
 * Small pure helpers of the Kompaniya sections that the site keeps in its React files, ported with the SAME rules so Windows and Android behave like `/q/kompaniya`:
 * temporary password (KompaniyaPage.tsx `vaqtinchalikParolYarat`), logo limits (KompaniyaLogo.tsx), invite-link catalogue (t2-ish-joyi.ts), audit date bounds
 * (t2-audit.ts `kunChegarasi`), short sums (t2-mutaxassis.ts `qisqaSumma`). Nothing here talks to the network.
 */

// ---------------------------------------------------------------- vaqtinchalik parol

/** Same alphabet as the site (no 0/O, 1/l/I look-alikes). 31 characters. */
const val PAROL_ALIFBO = "abcdefghjkmnpqrstuvwxyz23456789"
const val PAROL_UZUNLIK = 12

/**
 * A random temporary password of [PAROL_UZUNLIK] characters from [PAROL_ALIFBO], by rejection sampling (a byte >= the largest multiple of 31 that fits in 256 is
 * thrown away, so every character is equally likely) — the site's algorithm. [tasodifiy] MUST be a cryptographic source (the platforms pass `SecureRandom`);
 * asked for 32 bytes at a time like the site. A source that never yields a usable byte fails loudly instead of looping forever.
 */
fun vaqtinchalikParol(tasodifiy: (Int) -> ByteArray): String {
    val n = PAROL_ALIFBO.length
    val ceiling = 256 / n * n
    val sb = StringBuilder()
    var raund = 0
    while (sb.length < PAROL_UZUNLIK) {
        check(++raund <= 64) { "random source gave no usable bytes" }
        for (b in tasodifiy(32)) {
            val x = b.toInt() and 0xFF
            if (x < ceiling) sb.append(PAROL_ALIFBO[x % n])
            if (sb.length == PAROL_UZUNLIK) break
        }
    }
    return sb.toString()
}

// ---------------------------------------------------------------- base64 (no platform dependency)

private const val B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

fun base64Kodla(b: ByteArray): String {
    val sb = StringBuilder((b.size + 2) / 3 * 4)
    var i = 0
    while (i < b.size) {
        val b0 = b[i].toInt() and 0xFF
        val b1 = if (i + 1 < b.size) b[i + 1].toInt() and 0xFF else -1
        val b2 = if (i + 2 < b.size) b[i + 2].toInt() and 0xFF else -1
        sb.append(B64[b0 shr 2])
        sb.append(B64[((b0 and 3) shl 4) or (if (b1 >= 0) b1 shr 4 else 0)])
        sb.append(if (b1 >= 0) B64[((b1 and 15) shl 2) or (if (b2 >= 0) b2 shr 6 else 0)] else '=')
        sb.append(if (b2 >= 0) B64[b2 and 63] else '=')
        i += 3
    }
    return sb.toString()
}

/** Tolerant decoder (whitespace skipped); null on a character outside the alphabet. */
fun base64Och(s: String): ByteArray? {
    val clean = s.filter { !it.isWhitespace() }.trimEnd('=')
    val out = ArrayList<Byte>(clean.length * 3 / 4)
    var acc = 0; var bits = 0
    for (c in clean) {
        val v = B64.indexOf(c)
        if (v < 0) return null
        acc = (acc shl 6) or v; bits += 6
        if (bits >= 8) { bits -= 8; out.add(((acc shr bits) and 0xFF).toByte()) }
    }
    return out.toByteArray()
}

// ---------------------------------------------------------------- logo

const val LOGO_MAKS_BAYT = 300 * 1024

/** A picked file as the platform hands it over. */
class KFayl(val nom: String, val bayt: ByteArray)

/** PNG / JPEG by the file's own signature (never by the name): the site only accepts `image/png` and `image/jpeg`. */
fun logoMime(b: ByteArray): String? = when {
    b.size >= 8 && b[0] == 0x89.toByte() && b[1] == 0x50.toByte() && b[2] == 0x4E.toByte() && b[3] == 0x47.toByte() -> "image/png"
    b.size >= 3 && b[0] == 0xFF.toByte() && b[1] == 0xD8.toByte() && b[2] == 0xFF.toByte() -> "image/jpeg"
    else -> null
}

/** Result of checking a picked logo: either the (mime, base64) to send, or the site's message ([hajm] = KB in the text). */
sealed interface KLogoTekshiruv {
    data class Yaroqli(val mime: String, val dataB64: String) : KLogoTekshiruv
    data class Xato(val matn: String, val kb: Int? = null) : KLogoTekshiruv
}

fun logoTekshir(f: KFayl): KLogoTekshiruv {
    val mime = logoMime(f.bayt) ?: return KLogoTekshiruv.Xato("Faqat PNG yoki JPEG.")
    if (f.bayt.size > LOGO_MAKS_BAYT) return KLogoTekshiruv.Xato("Fayl {n} KB — ruxsat ≤ 300 KB.", kotlin.math.floor(f.bayt.size / 1024.0 + 0.5).toInt())
    return KLogoTekshiruv.Yaroqli(mime, base64Kodla(f.bayt))
}

// ---------------------------------------------------------------- taklif havolalari

/** Roles a director may hand out through a link (`TAKLIF_ROLLARI` of t2-ish-joyi.ts); boss and admin are never given by a link. */
val TAKLIF_ROLLARI = listOf(
    "pto", "prorab", "bugalter", "rahbar", "buyurtmachi", "pudratchi", "kuzatuvchi", "usta", "brigadir", "omborchi", "mexanik", "haydovchi", "kadr", "taminotchi",
    "inspektor", "loyihachi", "sotuvchi", "yurist", "laborant", "dispetcher", "sifat", "mehnat_muhofaza", "tender", "ekspert",
    "qorovul", "ishchi",
)

/** `ROLE_LABELS` of permission-labels.ts (the site's wording; translated by the caller). */
val ROL_NOMI_SAYT: Map<String, String> = mapOf(
    "superadmin" to "Superadmin (platforma)", "admin" to "Kompaniya administratori", "boss" to "Kompaniya rahbari", "rahbar" to "Kuzatuvchi rahbar", "pto" to "PTO muhandisi",
    "prorab" to "Prorab", "bugalter" to "Buxgalter", "buyurtmachi" to "Buyurtmachi", "pudratchi" to "Pudratchi", "kuzatuvchi" to "Kuzatuvchi", "omborchi" to "Omborchi",
    "mexanik" to "Mexanik", "kadr" to "Kadrlar xodimi", "taminotchi" to "Ta’minotchi", "usta" to "Usta", "brigadir" to "Brigadir", "haydovchi" to "Haydovchi",
    "inspektor" to "Inspektor", "loyihachi" to "Loyihachi", "sotuvchi" to "Sotuv menejeri", "yurist" to "Yurist", "laborant" to "Laborant", "dispetcher" to "Dispetcher",
    "sifat" to "Sifat nazoratchisi (OTK)", "mehnat_muhofaza" to "Mehnat muhofazasi muhandisi", "tender" to "Tender mutaxassisi", "ekspert" to "Ekspert",
    "qorovul" to "Qorovul", "ishchi" to "Ishchi",
)

/** (hours, label) of the link lifetime picker. */
val TAKLIF_MUDDATLAR = listOf(24 to "1 kun", 72 to "3 kun", 168 to "7 kun", 720 to "30 kun")

val TAKLIF_HOLAT = mapOf("faol" to "Faol", "bekor" to "Bekor qilingan", "muddati_otgan" to "Muddati tugagan", "toldi" to "Joylar tugagan")

const val TAKLIF_SONI_MAKS = 500

/** Invite link of a fresh code: the site's own address + `/qoshil/<code>` (the code is shown once, the server keeps only a hash). */
fun taklifHavolasi(kod: String, sayt: String): String = sayt.trimEnd('/') + "/qoshil/" + urlKod(kod)

// ---------------------------------------------------------------- faoliyat (katalog)

const val FAOLIYAT_MAKS = 15
val HUDUDLAR = listOf("Toshkent", "Samarqand", "Buxoro", "Navoiy", "Andijon", "Farg‘ona", "Namangan", "Qashqadaryo", "Surxondaryo", "Jizzax", "Sirdaryo", "Xorazm", "Qoraqalpog‘iston")

// ---------------------------------------------------------------- xizmat takliflari

val KASB_NOMI = mapOf("pto" to "PTO muhandisi", "smetachi" to "Smetachi", "prorab" to "Prorab", "loyihachi" to "Loyihachi", "bugalter" to "Buxgalter", "muhandis" to "Muhandis")

/** «71,4 mlrd» style short sum (t2-mutaxassis.ts `qisqaSumma`); null = unknown, shown as a dash, never 0. */
fun qisqaSumma(n: Double?): String {
    if (n == null) return "—"
    val a = kotlin.math.abs(n)
    fun f1(x: Double): String {
        val r = kotlin.math.floor(kotlin.math.abs(x) * 10 + 0.5).toLong() * (if (x < 0) -1 else 1)
        val neg = r < 0
        val ar = kotlin.math.abs(r)
        val butun = (ar / 10).toString().reversed().chunked(3).joinToString(" ").reversed()
        return (if (neg) "-" else "") + butun + if (ar % 10 == 0L) "" else "," + (ar % 10)
    }
    return when {
        a >= 1e9 -> f1(n / 1e9) + " mlrd"
        a >= 1e6 -> f1(n / 1e6) + " mln"
        else -> pulMatn(n)
    }
}

// ---------------------------------------------------------------- audit sana filtri

private fun kabisa(y: Int) = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0
private fun oyKunlari(y: Int, m: Int) = when (m) { 2 -> if (kabisa(y)) 29 else 28; 4, 6, 9, 11 -> 30; else -> 31 }

/** days since 1970-01-01 -> (year, month, day), the inverse of [isoEpochDay] (Howard Hinnant's civil-from-days). */
internal fun epochDayCivil(z0: Long): Triple<Int, Int, Int> {
    val z = z0 + 719468
    val era = (if (z >= 0) z else z - 146096) / 146097
    val doe = z - era * 146097
    val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = (doy - (153 * mp + 2) / 5 + 1).toInt()
    val m = (if (mp < 10) mp + 3 else mp - 9).toInt()
    val y = (yoe + era * 400 + (if (m <= 2) 1 else 0)).toInt()
    return Triple(y, m, d)
}

private fun p2(x: Int) = x.toString().padStart(2, '0')

/** UTC epoch milliseconds -> `YYYY-MM-DDTHH:MM:SS.mmmZ` (what JS `toISOString()` gives). */
fun isoUtc(ms: Long): String {
    val day = ms.floorDiv(86_400_000L)
    val rest = ms.mod(86_400_000L)
    val (y, m, d) = epochDayCivil(day)
    val h = (rest / 3_600_000).toInt(); val mi = (rest / 60_000 % 60).toInt(); val s = (rest / 1000 % 60).toInt(); val milli = (rest % 1000).toInt()
    return "${y.toString().padStart(4, '0')}-${p2(m)}-${p2(d)}T${p2(h)}:${p2(mi)}:${p2(s)}.${milli.toString().padStart(3, '0')}Z"
}

/**
 * Audit date bound (t2-audit.ts `kunChegarasi`): `dan` = start of that LOCAL day, `gacha` ([keyingi] = true) = start of the NEXT local day (so the day itself is included),
 * both as UTC ISO strings. [utcSiljish] = the local zone's offset in minutes (east positive) at a given UTC instant (the platform passes `TimeZone.getOffset`).
 * Anything that is not a real `YYYY-MM-DD` date gives null (no bound), like the site's invalid date.
 */
fun kunChegarasi(kun: String, keyingi: Boolean, utcSiljish: (Long) -> Int): String? {
    if (kun.length != 10 || kun[4] != '-' || kun[7] != '-') return null
    val y = kun.substring(0, 4).toIntOrNull() ?: return null
    val m = kun.substring(5, 7).toIntOrNull() ?: return null
    val d = kun.substring(8, 10).toIntOrNull() ?: return null
    if (kun.any { it != '-' && it !in '0'..'9' } || m !in 1..12 || d !in 1..oyKunlari(y, m)) return null
    val day = (isoEpochDay(kun) ?: return null) + if (keyingi) 1 else 0
    val naiv = day * 86_400_000L
    val bir = naiv - utcSiljish(naiv) * 60_000L
    val ikki = naiv - utcSiljish(bir) * 60_000L
    return isoUtc(ikki)
}
