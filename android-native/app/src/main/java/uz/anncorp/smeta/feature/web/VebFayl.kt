package uz.anncorp.smeta.feature.web

import uz.anncorp.smeta.core.data.guessMime

/** Where the file of a site page `<input type="file">` may come from. */
enum class VebManba { KAMERA, GALEREYA, FAYL }

/** Pure rules of the site page file chooser (no Android types, see VebFaylTest). */
object VebFayl {
    private const val HAMMASI = "*/*"
    private val RASM_KENGAYTMA = setOf(".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif")
    /** Extensions whose MIME type phones agree on; any other one (.dwg, .bak ...) would hide the very file the person looks for. */
    private val ANIQ = setOf(".pdf", ".xlsx", ".xls", ".docx", ".doc", ".zip", ".txt")

    /** `accept` as WebView hands it over: one string per value or one string with commas; blanks dropped. */
    private fun bolak(accept: List<String>) = accept.flatMap { it.split(',') }.map { it.trim().lowercase() }.filter { it.isNotEmpty() }

    /** MIME types for the system file picker. An extension (`.xlsx`) is not a MIME type: passed as is, no app answers the picker. */
    fun mimeTurlari(accept: List<String>): List<String> {
        val turlar = bolak(accept).map {
            when {
                it in RASM_KENGAYTMA -> "image/*"
                it in ANIQ -> guessMime("a$it")
                it.startsWith(".") || '/' !in it -> HAMMASI
                else -> it
            }
        }.distinct()
        return if (turlar.isEmpty() || HAMMASI in turlar) listOf(HAMMASI) else turlar
    }

    /** Choices to offer. `capture` on the site only means «a camera makes sense here»: the gallery is always offered next to it. */
    fun manbalar(accept: List<String>, capture: Boolean): List<VebManba> {
        val turlar = mimeTurlari(accept)
        val rasm = turlar.any { it.startsWith("image/") }
        return when {
            rasm && turlar.all { it.startsWith("image/") } -> listOf(VebManba.KAMERA, VebManba.GALEREYA)
            rasm || capture -> listOf(VebManba.KAMERA, VebManba.GALEREYA, VebManba.FAYL)
            else -> listOf(VebManba.FAYL)
        }
    }

    /** Chosen items: several ones arrive in [clip], a single one in [data] or (some pickers) as a one-item [clip]; the camera answers with neither. */
    fun <T> natija(clip: List<T>, data: T?, kamera: T?): List<T> = clip.ifEmpty { listOfNotNull(data ?: kamera) }
}
