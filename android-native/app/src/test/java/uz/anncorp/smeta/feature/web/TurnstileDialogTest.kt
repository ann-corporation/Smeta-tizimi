package uz.anncorp.smeta.feature.web

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TurnstileDialogTest {
    private val base = "https://qurai.uz"
    @Test fun ownHttpsHostIsAllowed() = assertTrue(turnstileUrlAllowed("https://qurai.uz/turnstile-ilova.html", base))
    @Test fun otherHostsAndSchemesAreBlocked() {
        assertFalse(turnstileUrlAllowed("https://evil.example/turnstile-ilova.html", base))
        assertFalse(turnstileUrlAllowed("http://qurai.uz/turnstile-ilova.html", base))
        assertFalse(turnstileUrlAllowed("intent://x", base))
        assertFalse(turnstileUrlAllowed("not a url", base))
    }
}
