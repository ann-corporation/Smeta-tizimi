package uz.anncorp.qurai.desktop

import org.junit.Assert.assertEquals
import org.junit.Test

/** Bosh suhbatlar ro'yxati matnlari Windows'da ham Android resurslaridan o'qiladi (ikkinchi lug'at yo'q). */
class SuhbatBoshTest {
    @Test fun matnlarAndroidResurslaridan() {
        assertEquals("Mening ishim", I18n.s("suhbat_r_sarlavha", "x", "uz"))
        assertEquals("Все (%1\$d)", I18n.s("suhbat_r_hammasi", "x", "ru"))
        assertEquals("Rows without price: %1\$d", I18n.s("suhbat_r_narxsiz", "x", "en"))
    }
}
