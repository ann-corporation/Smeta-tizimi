package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class RolUyiTest {
    private val web = generateSequence(File("").absoluteFile) { it.parentFile }
        .map { File(it, "frontend/src/lib/reestr/tomonProfil.ts") }.first { it.isFile }.readText()

    @Test fun narrow_roles_see_three_to_five_actions() {
        listOf("usta", "brigadir", "qorovul", "ishchi").forEach { assertTrue(it, rolUyi(it)!!.size in 3..5) }
        listOf("boss", "pto", "prorab", "omborchi", "haydovchi", null).forEach { assertNull(it, rolUyi(it)) }
    }

    @Test fun roles_match_the_site_bugun_screens() {
        assertTrue(web.contains("if (rol === 'usta' || rol === 'brigadir') return 'usta';"))
        assertTrue(web.contains("rol === 'qorovul' || rol === 'ishchi'"))
        assertTrue(web.contains("{ rol: 'usta', tugmalar: ['fakt', 'm29'"))
        // The site shows «Your signature is needed» on the same screen (UstaImzo): only the two who sign have the button.
        listOf("usta", "brigadir").forEach { assertTrue(it, RolTugma.IMZO in rolUyi(it)!!) }
        listOf("qorovul", "ishchi").forEach { assertTrue(it, RolTugma.IMZO !in rolUyi(it)!!) }
        assertEquals(RolTugma.DARVOZA, rolUyi("qorovul")!!.first())
    }
}