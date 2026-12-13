package uz.anncorp.qurai.ui

import org.junit.Assert.assertSame
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.qurai.ui.icons.QIcons
import uz.anncorp.qurai.ui.nav.QNav
import uz.anncorp.qurai.ui.nav.asbobIcon

/** `QNav.asbobIcon`: asbob ikonkasi umumiy navigatsiya bandidan olinadi (ikkinchi ikonka jadvali yo'q), bandi yo'q sahifa — lucide zaxirasi. */
class QobiqIkonTest {
    @Test fun ilova_bandi_bor_asbob_nav_ikonkasini_oladi() {
        QNav.sections.flatMap { it.items }.forEach { item ->
            assertSame("${item.id} ikonkasi QNav dagidek bo'lishi kerak", item.icon, QNav.asbobIcon("istalgan-kalit", item.id))
        }
    }

    @Test fun ilova_bandi_yoq_asbob_zaxira_ikonka_oladi() {
        listOf("smeta-studio", "aosr", "solishtiruv", "dashboard", "yangi-noma'lum-kalit").forEach { assertNotNull(QNav.asbobIcon(it, null)) }
        assertSame(QIcons.ClipboardCheck, QNav.asbobIcon("aosr", null))
    }

    @Test fun lucide_nomlari_byName_da_bor() {
        listOf("House", "ShoppingCart", "MapPin", "Wrench", "PenLine", "CalendarDays", "Wallet", "Lock", "ClipboardCheck", "CirclePlus", "Store").forEach {
            assertTrue("QIcons.byName da $it yo'q", QIcons.byName.containsKey(it))
        }
    }
}
