package uz.anncorp.smeta.core.xlsx

import java.io.ByteArrayInputStream
import java.security.MessageDigest
import java.util.zip.ZipInputStream

/**
 * Token hisobi uchun xlsx tahlili — saytdagi `lib/xlsx-yacheyka.ts` (hisoblangan katak sanog'i) va `api/mazmun-xesh.ts` (qayta yuklash bepul xeshi) bilan AYNAN bir xil qoida.
 *  - sanaladi: FORMULA bor katak (tizim hisoblab yozgan); matn va ko'chirilgan sonlar sanalmaydi;
 *  - xesh: ichki fayllar (nom + mazmun xeshi, tartiblangan), `docProps` papkasi hisobga olinmaydi, ichki zip (paket) rekursiv; qisqa xesh = SHA-256 ning dastlabki 16 bayti (hex).
 */
object XlsxHisob {
    private val VARAQ = Regex("^xl/worksheets/[^/]+\\.xml$")
    private val KATAK = Regex("<c\\b([^>]*?)(?:/>|>([\\s\\S]*?)</c>)")
    private val FORMULA = Regex("<f\\b")
    private val MANZIL = Regex("\\br=\"([A-Z]+\\d+)\"")
    private val XLSX = Regex("\\.xlsx$", RegexOption.IGNORE_CASE)

    private fun hisoblanganlar(xml: String): Map<String, String> {
        val m = LinkedHashMap<String, String>()
        var i = 0
        for (k in KATAK.findAll(xml)) {
            val ichki = k.groups[2]?.value
            if (ichki.isNullOrEmpty() || !FORMULA.containsMatchIn(ichki)) continue
            m[MANZIL.find(k.groupValues[1])?.groupValues?.get(1) ?: "#${i++}"] = k.value
        }
        return m
    }

    /** Zip bo'lsa — fayllar (nom -> bayt); aks holda null. */
    internal fun ochish(bytes: ByteArray): Map<String, ByteArray>? {
        if (bytes.size < 4 || bytes[0] != 0x50.toByte() || bytes[1] != 0x4b.toByte() || bytes[2] != 3.toByte() || bytes[3] != 4.toByte()) return null
        return try {
            val m = LinkedHashMap<String, ByteArray>()
            ZipInputStream(ByteArrayInputStream(bytes)).use { z ->
                while (true) {
                    val e = z.nextEntry ?: break
                    if (!e.isDirectory) m[e.name] = z.readBytes()
                }
            }
            m
        } catch (_: Exception) { null }
    }

    /** Bitta varaq XML idagi tizim hisoblagan (formula bor) kataklar soni. */
    fun varaqYacheykaSoni(xml: String): Int = hisoblanganlar(xml).size

    /**
     * Faylning hisoblangan kataklari: xlsx — barcha varaqlar; zip paket — ichidagi har xlsx. [manba] (foydalanuvchining asl fayli) berilsa — undagi aynan bir xil katak sanalmaydi.
     * O'qib bo'lmasa 0 (faqat toifaning asosiy narxi).
     */
    fun yacheykaSoni(bytes: ByteArray, manba: ByteArray? = null): Int {
        val fayllar = ochish(bytes) ?: return 0
        val asl = manba?.let { ochish(it) }
        var n = 0
        for ((nom, b) in fayllar) {
            if (XLSX.containsMatchIn(nom)) { n += yacheykaSoni(b); continue }
            if (!VARAQ.matches(nom)) continue
            val yangi = hisoblanganlar(String(b, Charsets.UTF_8))
            val eski = asl?.get(nom)?.let { hisoblanganlar(String(it, Charsets.UTF_8)) }
            for ((manzil, katak) in yangi) if (eski?.get(manzil) != katak) n++
        }
        return n
    }

    private fun sha(b: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").digest(b)

    private fun izi(bytes: ByteArray, chuqurlik: Int): ByteArray {
        val fayllar = if (chuqurlik < 3) ochish(bytes) else null
        if (fayllar == null) return sha(bytes)
        val out = java.io.ByteArrayOutputStream()
        for (nom in fayllar.keys.sorted()) {
            if (nom.startsWith("docProps/", ignoreCase = true)) continue
            out.write("\n#$nom\n".toByteArray(Charsets.UTF_8))
            out.write(izi(fayllar.getValue(nom), chuqurlik + 1))
        }
        return sha(out.toByteArray())
    }

    /** Hujjat mazmunining qisqa xeshi: o'zgarmagan hujjatni qayta yuklash qayta token yechmasligi uchun (`meta.xesh`). */
    fun mazmunXeshi(bytes: ByteArray): String = izi(bytes, 0).take(16).joinToString("") { "%02x".format(it) }
}
