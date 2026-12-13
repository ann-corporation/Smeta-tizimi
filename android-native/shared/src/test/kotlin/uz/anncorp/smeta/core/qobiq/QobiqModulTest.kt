package uz.anncorp.smeta.core.qobiq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** E3 (Android): «Barcha modullar» saytdagi asboblar guruhlari bo'yicha; hech bir modul yo'qolmaydi yoki takrorlanmaydi. */
class QobiqModulTest {
    private val r = QobiqIlova.yukla()
    private val hammasi = listOf(
        "obyektlar", "fakt", "foto", "tasdiq", "bugun", "ombor", "jarvis", "rahbar", "qarzdor", "qabul", "nazorat", "resurs", "smeta", "narx",
        "f2", "f2reestr", "nakop", "moliya", "buxgalteriya", "hujjat", "m29", "naryad", "aosr", "tender", "logistika", "hr", "sotuv", "kompaniya",
    )

    @Test fun har_reestr_kaliti_android_xaritasida_hal_qilingan() {
        val yoq = QobiqIlova.barchaKalitlar(r) - QobiqIlova.ANDROID_MODUL.keys
        assertTrue("QobiqIlova.ANDROID_MODUL da yo'q sahifa kalitlari: $yoq", yoq.isEmpty())
    }

    @Test fun modul_kodlari_takrorlanmaydi() {
        val kodlar = QobiqIlova.ANDROID_MODUL.values.filterNotNull()
        assertEquals(kodlar.distinct(), kodlar)
    }

    @Test fun guruhlar_saytdagi_tartibda_va_hech_narsa_yoqolmaydi() {
        val g = QobiqIlova.modulGuruhlari(hammasi, r)
        val chiqdi = g.flatMap { it.kodlar }
        assertEquals(hammasi.sorted(), chiqdi.sorted())
        assertEquals(chiqdi.distinct(), chiqdi)
        // Nomli guruhlar saytdagi tartibda: Smeta, Fakt va ijro, Moliya va shartnoma, Hujjat va ombor.
        val nomli = g.mapNotNull { it.nom }
        assertEquals(r.asboblar.map { it.guruh }.filter { it in nomli }, nomli)
        assertEquals(listOf("smeta", "narx"), g.single { it.nom == "Smeta" }.kodlar)
        assertEquals(listOf("fakt", "m29", "aosr", "f2"), g.single { it.nom == "Fakt va ijro" }.kodlar)
        assertEquals(listOf("hujjat", "ombor"), g.single { it.nom == "Hujjat va ombor" }.kodlar)
        assertTrue("rahbar reestr guruhida emas, oxirgi nomsiz guruhda", "rahbar" in g.last().kodlar && g.last().nom == null)
    }

    @Test fun ruxsat_yoq_modullar_guruhda_korinmaydi() {
        val g = QobiqIlova.modulGuruhlari(listOf("fakt", "f2"), r)
        assertEquals(listOf("Fakt va ijro"), g.map { it.nom })
        assertEquals(listOf("fakt", "f2"), g.single().kodlar)
    }

    @Test fun bosh_royxat_bosh_guruh() {
        assertTrue(QobiqIlova.modulGuruhlari(emptyList(), r).isEmpty())
    }

    @Test fun veb_yol_qobiq_ichida() {
        assertEquals("/q/a/smeta-studio", QobiqIlova.vebYol("smeta-studio"))
        QobiqIlova.barchaKalitlar(r).forEach { assertTrue(QobiqIlova.vebYol(it).startsWith("/q/a/")) }
    }

    /** Server `frontend/functions/_shared/mobil-bilet.ts` BILET_YOL bilan bir xil shakl: har reestr kaliti bilet yo'li sifatida qabul qilinadi. */
    @Test fun bilet_yoli_server_qoidasiga_mos() {
        val server = Regex("^/admin(?:/[A-Za-z0-9_.~-]+)*(?:\\?[A-Za-z0-9_=&.%-]*)?$")
        QobiqIlova.barchaKalitlar(r).forEach { k ->
            val y = QobiqIlova.biletYol(k)
            assertTrue("$y bilet yo'li serverda rad etiladi", server.matches(y) && y.length <= 200 && !y.contains(".."))
        }
    }
}
