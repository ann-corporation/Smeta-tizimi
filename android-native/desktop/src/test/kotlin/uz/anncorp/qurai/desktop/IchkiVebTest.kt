package uz.anncorp.qurai.desktop

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uz.anncorp.smeta.core.qobiq.QobiqVeb

/** Rules of the in-app site page, window memory and update check (hand-written fixtures, synthetic hosts). */
class IchkiVebTest {
    private val asos = "https://qurai.example"

    @Test fun bilet_javobi() {
        assertEquals(VebMantiq.Bilet.Oflayn, VebMantiq.bilet(0, null, asos))
        assertEquals(VebMantiq.Bilet.Url("https://qurai.example/api/mobil/web-kirish?b=x"), VebMantiq.bilet(200, "https://qurai.example/api/mobil/web-kirish?b=x", asos))
        // A link to another host or http is refused (then the plain page, the site asks for its sign-in).
        assertEquals(VebMantiq.Bilet.Rad, VebMantiq.bilet(200, "https://boshqa.example/x", asos))
        assertEquals(VebMantiq.Bilet.Rad, VebMantiq.bilet(200, "http://qurai.example/x", asos))
        assertEquals(VebMantiq.Bilet.Rad, VebMantiq.bilet(403, null, asos))
        assertEquals(VebMantiq.Bilet.Rad, VebMantiq.bilet(200, null, asos))
    }

    @Test fun bilet_yoli_ilova_belgilari_bilan() {
        assertEquals("/admin/solishtiruv?app=android&k=7&tema=dark", VebMantiq.biletYoli("/admin/solishtiruv", 7, true))
        assertEquals("/admin/akkaunt?bolim=imzo&app=android&tema=light", VebMantiq.biletYoli("/admin/akkaunt?bolim=imzo", null, false))
    }

    @Test fun biletsiz_oddiy_sahifa() {
        assertEquals("https://qurai.example/q/a/solishtiruv?app=android&k=7&tema=dark", VebMantiq.oddiyUrl("/admin/solishtiruv", 7, true, asos))
        assertEquals("https://qurai.example/q/bosh?s=abc&app=android&tema=light", VebMantiq.oddiyUrl("/admin/suhbatlar?s=abc", null, false, asos))
        assertEquals("https://qurai.example/q/men/imzo?app=android&tema=light", VebMantiq.oddiyUrl("/admin/akkaunt?bolim=imzo", null, false, asos))
    }

    @Test fun navigatsiya() {
        assertEquals(QobiqVeb.Amal.QOL, VebMantiq.nav("https://qurai.example/q/a/f2", asos))
        assertEquals(QobiqVeb.Amal.QOL, VebMantiq.nav("blob:https://qurai.example/1", asos))
        assertEquals(QobiqVeb.Amal.QOL, VebMantiq.nav("about:blank", asos))
        assertEquals(QobiqVeb.Amal.TASHQI, VebMantiq.nav("https://boshqa.example/", asos))
        assertEquals(QobiqVeb.Amal.TASHQI, VebMantiq.nav("mailto:a@b.example", asos))
        assertEquals(QobiqVeb.Amal.RAD, VebMantiq.nav("file:///C:/x", asos))
        assertEquals(QobiqVeb.Amal.RAD, VebMantiq.nav("javascript:alert(1)", asos))
    }

    @Test fun kalit_yoli() {
        assertEquals("/admin/hr", VebMantiq.kalitYoli("hr"))
        assertNull(VebMantiq.kalitYoli("../x"))
    }

    @Test fun js_matn_qochiriladi() {
        assertEquals("\"a\\\"b\\\\c\\u003c\"", VebMantiq.jsMatn("a\"b\\c<"))
        assertTrue(VebMantiq.HOOK_JS.contains("QuraiBridge.save"))
    }

    @Test fun oyna_xotirasi() {
        val j = OynaXotira.Joy(100, 50, 1400, 900, true)
        assertEquals(j, OynaXotira.oqi(OynaXotira.yoz(j)))
        assertEquals(OynaXotira.Joy(null, null, 1200, 800, false), OynaXotira.oqi(";;1200;800;0"))
        assertEquals(OynaXotira.SUKUT, OynaXotira.oqi(null))
        assertEquals(OynaXotira.SUKUT, OynaXotira.oqi("1;2;100;100;0"))
        assertEquals(OynaXotira.SUKUT, OynaXotira.oqi("buzuq"))
        val ekran = listOf(intArrayOf(0, 0, 1920, 1080))
        assertEquals(j, OynaXotira.ekranda(j, ekran))
        // Saved on a monitor that is gone: centred.
        assertEquals(j.copy(x = null, y = null), OynaXotira.ekranda(j.copy(x = 3000), ekran))
    }

    @Test fun yangilanish() {
        val sha = "a".repeat(64)
        val r = Yangilanish.oqi("""{"version":"0.4.0","arch":"x64","generatedAtUtc":"2026-12-14T17:57:11Z","file":"QURAI-0.4.0.msi","bytes":1,"sha256":"$sha","signature":"NotSigned","signerThumbprint":null}""")
        assertEquals(Yangilanish.Reliz("0.4.0", "/windows/0.4.0/$sha/QURAI-0.4.0.msi"), r)
        assertNull(Yangilanish.oqi("""{"version":"0.4.0","arch":"arm64","file":"QURAI.msi","sha256":"$sha"}"""))
        assertNull(Yangilanish.oqi("""{"version":"0.4","arch":"x64","file":"QURAI.msi","sha256":"$sha"}"""))
        assertNull(Yangilanish.oqi("""{"version":"0.4.0","arch":"x64","file":"../x.msi","sha256":"$sha"}"""))
        assertNull(Yangilanish.oqi("buzuq"))
        assertTrue(Yangilanish.yangiroq("0.4.0", "0.3.0"))
        assertTrue(Yangilanish.yangiroq("0.10.0", "0.9.9"))
        assertFalse(Yangilanish.yangiroq("0.3.0", "0.3.0"))
        assertFalse(Yangilanish.yangiroq("0.2.9", "0.3.0"))
    }
}
