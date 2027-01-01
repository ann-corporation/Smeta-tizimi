package uz.anncorp.smeta.core.i18n

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Every text of the on-site screens (signatures, incidents, warehouse tools) has a Russian and an English translation. */
class MaydonMatnTest {
    private val ildiz = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "android-native") }.first { it.isDirectory }
    private val fayllar = listOf(
        "app/src/main/java/uz/anncorp/smeta/feature/naryad/ImzoScreen.kt", "app/src/main/java/uz/anncorp/smeta/feature/hse/HodisaScreen.kt", "app/src/main/java/uz/anncorp/smeta/feature/ombor/OmborAsbobScreen.kt",
        "shared/src/main/kotlin/uz/anncorp/smeta/feature/naryad/NaryadImzo.kt", "shared/src/main/kotlin/uz/anncorp/smeta/feature/hse/Hodisa.kt", "shared/src/main/kotlin/uz/anncorp/smeta/feature/omborasbob/OmborAsbob.kt",
        "shared/src/main/kotlin/uz/anncorp/smeta/core/data/NavbatEgasi.kt",
    )

    @Test fun every_text_is_translated() {
        val matnlar = fayllar.flatMap { f ->
            val kod = File(ildiz, f).also { assertTrue(f, it.isFile) }.readLines().filterNot { it.trimStart().startsWith("//") || it.trimStart().startsWith("*") || it.trimStart().startsWith("/*") }.joinToString("\n")
            // t("…") and sentences returned as keys: a capital letter first, then a space, an Uzbek ‘ or a full stop somewhere.
            (Regex("\\bt\\(\"([^\"]+)\"").findAll(kod).map { it.groupValues[1] } + Regex("\"([A-Z][^\"$]*[ ‘][^\"$]*)\"").findAll(kod).map { it.groupValues[1] }).toList()
        }.toSet()
        assertTrue("texts found: ${matnlar.size}", matnlar.size > 60)
        assertEquals(emptyList<String>(), matnlar.filterNot { SiteI18n.has(it, Lang.Ru) && SiteI18n.has(it, Lang.En) })
    }
}
