package uz.anncorp.qurai.desktop

import uz.anncorp.smeta.core.qobiq.QobiqNav
import uz.anncorp.smeta.core.qobiq.QobiqVeb

/*
 * The rules of the in-app site page on Windows (the JavaFX WebView in [IchkiVeb]); pure, so they are unit-tested without a window.
 * Every rule is the SHARED one Android's WebView uses ([QobiqVeb]: embed marks, own host, external links, file names) — only the
 * Windows plumbing differs (no DownloadManager: files land in Documents\QURAI and open with the Windows program).
 */
object VebMantiq {
    /** What a ticket request gave: a signed link, «the network is down», or «refused» (then the plain page; the site asks for its own sign-in). */
    sealed interface Bilet {
        data class Url(val url: String) : Bilet
        data object Oflayn : Bilet
        data object Rad : Bilet
    }

    /** Ticket path with the app marks (`app=android` hides the site's own menu, `k` = workplace, `tema`), as Android sends it. */
    fun biletYoli(biletYol: String, kompaniyaId: Long?, tun: Boolean): String = QobiqVeb.embedYol(biletYol, kompaniyaId, tun)

    /**
     * The page to load when there is no ticket (demo, refused): the site's own `/q` address with the same marks; the site then asks for its sign-in.
     * Offline never lands here: the caller shows the offline message instead of a blank page.
     */
    fun oddiyUrl(biletYol: String, kompaniyaId: Long?, tun: Boolean, asos: String = BuildInfo.API_BASE): String {
        val yol = QobiqVeb.saytYol(biletYol)
        val marks = QobiqVeb.embedYol("/x", kompaniyaId, tun).substringAfter('?')
        return asos.trimEnd('/') + yol + (if (yol.contains('?')) "&" else "?") + marks
    }

    /** Ticket answer -> what to load. The link must point at our own https host ([QobiqVeb.ozXost]); anything else is refused. */
    fun bilet(status: Int, url: String?, asos: String = BuildInfo.API_BASE): Bilet = when {
        status == 0 -> Bilet.Oflayn
        status in 200..299 && url != null && QobiqVeb.ozXost(url, asos) -> Bilet.Url(url)
        else -> Bilet.Rad
    }

    /** A navigation inside the page: stay (own host), hand to the Windows browser / mail program, or refuse (file:, javascript:, intent:). */
    fun nav(url: String?, asos: String = BuildInfo.API_BASE): QobiqVeb.Amal = when {
        url.isNullOrBlank() || url == "about:blank" -> QobiqVeb.Amal.QOL
        url.startsWith("blob:") || url.startsWith("data:") -> QobiqVeb.Amal.QOL
        else -> QobiqVeb.navAmal(url, asos)
    }

    /** Ticket path for a registry page key (`hr`, `tokenlar`), or null when the key gives no valid ticket path. */
    fun kalitYoli(kalit: String): String? = "/admin/$kalit".takeIf(QobiqNav::biletYolYaroqli)

    const val MAX_FAYL = 25L * 1024 * 1024

    /**
     * The page's own API answered 401 (its web session expired while the app session is alive): the ticket path to sign in again SILENTLY
     * (the page the user is on, else the opened one), as Android does. null = not a session expiry (another host, `/api/mobil/`, not 401)
     * or asked again too soon (at most once per 20 s, so a page that keeps failing cannot loop).
     */
    fun qaytaKirish(status: Int, sorovUrl: String, joriyUrl: String?, zaxira: String, kompaniyaId: Long?, tun: Boolean, oxirgi: Long, hozir: Long, asos: String = BuildInfo.API_BASE): String? {
        if (!QobiqVeb.sessiyaTugadi(status, sorovUrl, asos)) return null
        if (!QobiqVeb.yangilashMumkin(oxirgi, hozir)) return null
        return QobiqVeb.qaytaBiletYol(joriyUrl, biletYoli(zaxira, kompaniyaId, tun), kompaniyaId, tun, asos)
    }

    /**
     * Injected with [HOOK_JS]: the page's fetch / XHR answers are watched for 401 of its own `/api/` calls and reported to
     * `QuraiBridge.s401(url)` (WebView has no hook for sub-request statuses; Android gets them from its WebViewClient).
     */
    val SESSIYA_JS: String = """
        (function(){
          if (window.__qS401) return; window.__qS401 = 1;
          function bil(u, s) { try { if (s === 401) QuraiBridge.s401(String(new URL(u, location.href))); } catch (e) {} }
          var f = window.fetch;
          if (f) window.fetch = function(i, o) { var u = (i && i.url) || i; return f.apply(this, arguments).then(function(r){ bil(u, r.status); return r; }); };
          var op = XMLHttpRequest.prototype.open;
          XMLHttpRequest.prototype.open = function(m, u){ this.__qU = u; this.addEventListener('loadend', function(){ bil(this.__qU, this.status); }); return op.apply(this, arguments); };
        })()
    """.trimIndent()

    /**
     * The WebView's own «reload / back» menu must not appear over the site: the site's context menu handles the right click first, and where the
     * site has none the default is cancelled. Inputs and selected text keep the native copy / paste menu (the same exceptions as the site's menu).
     */
    val MENYU_JS: String = """
        (function(){
          if (window.__qMenyu) return; window.__qMenyu = 1;
          window.addEventListener('contextmenu', function(e){
            if (e.defaultPrevented) return;
            var t = e.target;
            if (t && t.closest && t.closest('input,textarea,[contenteditable="true"],[contenteditable=""]')) return;
            if (String(window.getSelection && window.getSelection() || '')) return;
            e.preventDefault();
          });
        })()
    """.trimIndent()

    /**
     * Injected once per document: files the page makes (blob / data links, `<a download>` of our own host) are read in the page and handed to
     * `QuraiBridge.save(name, mime, base64)` — WebView has no download manager of its own. `window.__qGrab` lets the app fetch a blob opened by
     * `window.open`. Same idea as Android's `HOOK_JS` + `blobSkript` (shared size limit [MAX_FAYL]).
     */
    val HOOK_JS: String = """
        (function(){
          if (window.__qHook) return; window.__qHook = 1;
          function grab(u, n) {
            fetch(u, {credentials: 'same-origin'}).then(function(r){ return r.blob(); }).then(function(b){
              if (b.size > $MAX_FAYL) { QuraiBridge.fail(); return; }
              var f = new FileReader();
              f.onloadend = function(){ var s = String(f.result); QuraiBridge.save(n || '', b.type || '', s.substring(s.indexOf(',') + 1)); };
              f.readAsDataURL(b);
            }).catch(function(){ QuraiBridge.fail(); });
          }
          window.__qGrab = grab;
          function tut(a) {
            var h = a.href || '';
            if (h.indexOf('blob:') === 0 || h.indexOf('data:') === 0 || a.hasAttribute('download')) { grab(h, a.getAttribute('download') || ''); return true; }
            return false;
          }
          var c = HTMLAnchorElement.prototype.click;
          HTMLAnchorElement.prototype.click = function(){ try { if (tut(this)) return; } catch (e) {} return c.apply(this, arguments); };
          document.addEventListener('click', function(ev){
            var a = ev.target && ev.target.closest ? ev.target.closest('a') : null;
            if (a && tut(a)) { ev.preventDefault(); ev.stopPropagation(); }
          }, true);
        })()
    """.trimIndent()

    /** The site's own «print» buttons call `window.print()`, which the WebView ignores: they print through the app instead. */
    val CHOP_JS: String = "window.print = function(){ QuraiBridge.chop(); };"

    /** JS string literal for [s] (for `window.__qGrab("<blob url>")`). */
    fun jsMatn(s: String): String = buildString {
        append('"')
        s.forEach { ch -> when (ch) { '"' -> append("\\\""); '\\' -> append("\\\\"); '\n' -> append("\\n"); '\r' -> append("\\r"); '<' -> append("\\u003c"); else -> append(ch) } }
        append('"')
    }
}
