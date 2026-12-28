package uz.anncorp.smeta.core.media

/*
 * What to upload for a picked or camera file. A modern phone photo is 5-20 MB: sent raw it exceeds the 12 MB upload limit (or crawls on a weak network),
 * so images are re-encoded first; documents go as they are.
 */

private val RASM_KENGAYTMA = setOf("jpg", "jpeg", "png", "webp", "heic", "heif")

fun rasmFaylmi(nomi: String, mime: String?): Boolean =
    mime?.startsWith("image/") == true || nomi.substringAfterLast('.', "").lowercase() in RASM_KENGAYTMA

fun jpgNomi(nomi: String): String = nomi.substringBeforeLast('.').ifBlank { "surat" } + ".jpg"

/**
 * [kichraytir] = the re-encoded JPEG (null: could not decode), [xom] = the original bytes (null: unreadable). Returns name to bytes,
 * or null when nothing fits under [chegara].
 */
suspend fun yuklanadiganFayl(
    nomi: String, mime: String?, chegara: Int, kichraytir: suspend () -> ByteArray?, xom: suspend () -> ByteArray?,
): Pair<String, ByteArray>? {
    if (rasmFaylmi(nomi, mime)) kichraytir()?.takeIf { it.size <= chegara }?.let { return jpgNomi(nomi) to it }
    return xom()?.takeIf { it.size <= chegara }?.let { nomi to it }
}