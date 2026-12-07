package uz.anncorp.smeta.core.data

/** One section of the universal "Hujjatlar" screen: a type label and every document of that type the server announced. */
data class GenSection(val label: String, val items: List<GenItem>) {
    val count: Int get() = items.size
    /** Header text: "label (count)". */
    val header: String get() = "$label ($count)"
}

/** Server items -> sections. [f2Only] is the user's own filter chip; no document type is hidden otherwise, so a new server type appears by itself. */
fun buildGenSections(items: List<GenItem>, f2Only: Boolean = false): List<GenSection> =
    groupGenItems(if (f2Only) items.filter { it.isF2 } else items).map { (label, list) -> GenSection(label, list) }

/** Buttons of one card: the file formats (price on the button) and, only when the server offers it, the free preview. */
fun genPreviewVisible(item: GenItem): Boolean = item.previewable
