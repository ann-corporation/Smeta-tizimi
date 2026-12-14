package uz.anncorp.smeta.feature.web

import android.annotation.SuppressLint
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import android.os.Handler
import android.os.Looper
import uz.anncorp.smeta.BuildConfig

/** Hosted page that renders Cloudflare Turnstile and hands the token back through [TurnstileBridge] (frontend/public/turnstile-ilova.html). */
const val TURNSTILE_PAGE = "/turnstile-ilova.html"

/** Pure rule: only our own HTTPS host may load into the bridge WebView (the Turnstile frame itself is a sub-frame of that page). */
fun turnstileUrlAllowed(url: String, baseUrl: String): Boolean {
    val u = runCatching { java.net.URI(url) }.getOrNull() ?: return false
    val b = runCatching { java.net.URI(baseUrl) }.getOrNull() ?: return false
    return u.scheme.equals("https", true) && u.host != null && u.host.equals(b.host, true)
}

private class TurnstileBridge(private val onToken: (String) -> Unit, private val onError: () -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    @JavascriptInterface fun onToken(token: String?) { if (!token.isNullOrBlank() && token.length <= 2048) main.post { onToken(token) } }
    @JavascriptInterface fun onError(reason: String?) { main.post { onError() } }
}

/**
 * Bot check for sign-up: a small dialog with the Turnstile widget. The bridge is exposed to the QURAI host page only; any navigation
 * away from that host is blocked. No cookies are kept and the WebView is destroyed on dismiss.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun TurnstileDialog(onToken: (String) -> Unit, onCancel: () -> Unit, title: String, cancelLabel: String) {
    val base = BuildConfig.API_BASE_URL.trimEnd('/')
    val url = base + TURNSTILE_PAGE
    val holder = remember { arrayOfNulls<WebView>(1) }
    DisposableEffect(Unit) { onDispose { holder[0]?.apply { stopLoading(); removeJavascriptInterface("QuraiTurnstile"); removeAllViews(); destroy() } } }
    Dialog(onDismissRequest = onCancel) {
        Surface(shape = MaterialTheme.shapes.large, color = MaterialTheme.colorScheme.surface) {
            Column(Modifier.padding(16.dp)) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                AndroidView(
                    modifier = Modifier.fillMaxWidth().height(96.dp).padding(vertical = 8.dp),
                    factory = { ctx ->
                        WebView(ctx).also { w ->
                            w.settings.apply {
                                javaScriptEnabled = true; domStorageEnabled = true
                                allowFileAccess = false; allowContentAccess = false
                                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                            }
                            w.setBackgroundColor(0)
                            w.addJavascriptInterface(TurnstileBridge(onToken, onCancel), "QuraiTurnstile")
                            w.webViewClient = object : WebViewClient() {
                                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = !turnstileUrlAllowed(request.url.toString(), base)
                            }
                            holder[0] = w
                            w.loadUrl(url)
                        }
                    },
                )
                TextButton(onClick = onCancel, modifier = Modifier.align(androidx.compose.ui.Alignment.End)) { Text(cancelLabel) }
            }
        }
    }
}
