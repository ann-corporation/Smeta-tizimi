/*
 * QURAI - ro'yxat manbasi (first-touch acquisition), faqat birinchi tomon (first-party).
 * Birinchi tashrifda BIR MARTA saqlanadi (localStorage + cookie, 90 kun), keyin hech qachon qayta yozilmaydi.
 * Saqlanadi: utm_source/medium/campaign/content/term; klik id (gclid, fbclid, yclid, ttclid: tur + id, 100 belgigacha);
 * ?ref= yoki ?taklif= (ref_kod); referrer (host + yo'l, QUERYSIZ, PII tozalangan); landing yo'l (querysiz); birinchi tashrif vaqti; til.
 * Uchinchi tomon trekeri YO'Q, fingerprint YO'Q: faqat URL, document.referrer va til.
 * Kontrakt: server (functions/_shared/manba-yoz.ts) shu cookie/yukni qayta tekshiradi va kanalni O'ZI aniqlaydi.
 * Brauzerda <script src="/manba.js"> sahifani o'zi ishga tushiradi; testlarda CommonJS sifatida import qilinadi.
 */
(function (g) {
  'use strict';
  var KALIT = 'qurai_manba_v1';
  var COOKIE = 'qurai_manba';
  var KUN = 90;
  var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var KLIK = ['gclid', 'fbclid', 'yclid', 'ttclid'];

  /** Havolaning o'zi sir bo'lgan sahifalar: token o'rniga yorliq saqlanadi (src/lib/maxfiy-yol.ts bilan bir xil ro'yxat, testda tekshiriladi). */
  var MAXFIY_YOLLAR = ['t', 'tekshir', 'tekshiruv', 'bitim-eshik', 'taklif', 'ulash', 'qoshil', 'kompaniya-taklif'];
  var MAXFIY_RE = new RegExp('^/+(' + MAXFIY_YOLLAR.join('|') + ')/+[^/].*$', 'i');
  function yolMaxfiy(yol) {
    return String(yol).replace(MAXFIY_RE, function (_m, bolim) { return '/' + bolim.toLowerCase() + '/:token'; });
  }
  /** Saqlangan (eski) yukdagi tokenli yo'llarni tozalaydi; o'zgarmasa o'sha obyektning o'zi qaytadi. */
  function sirsiz(p) {
    var landing = typeof p.landing === 'string' ? yolMaxfiy(p.landing) : p.landing;
    var ref = typeof p.referrer === 'string'
      ? p.referrer.replace(/^([^/]*)(\/.*)$/, function (_m, host, yol) { return host + yolMaxfiy(yol); })
      : p.referrer;
    if (landing === p.landing && ref === p.referrer) return p;
    var q = {};
    for (var k in p) q[k] = p[k];
    if (landing !== undefined) q.landing = landing;
    if (ref !== undefined) q.referrer = ref;
    return q;
  }

  /** Boshqaruv belgilari olinadi, bo'shliq qirqiladi, uzunlik cheklanadi; email ko'rinishidagi qiymat (PII) tashlanadi. */
  function tozala(v, n) {
    if (v == null) return '';
    var s = String(v).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (s.indexOf('@') >= 0) return '';
    return s.length > n ? s.slice(0, n) : s;
  }

  function param(search, nom) {
    try { return new URLSearchParams(search || '').get(nom); } catch (e) { return null; }
  }

  /** Referrer -> "host/yo'l": query, hash, userinfo, port olib tashlanadi; '@' li yoki uzun raqamli segmentlar (id/email) tozalanadi. */
  function referrerTozala(ref, ownHost) {
    if (!ref) return '';
    var u;
    try { u = new URL(String(ref)); } catch (e) { return ''; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:' && u.protocol !== 'android-app:') return '';
    var host = (u.hostname || '').toLowerCase();
    if (!host) return '';
    var own = String(ownHost || '').toLowerCase().replace(/^www\./, '');
    var h = host.replace(/^www\./, '');
    if (own && (h === own || h.slice(-(own.length + 1)) === '.' + own)) return '';   // ichki o'tish - manba emas
    var yol = '';
    try { yol = decodeURIComponent(u.pathname || ''); } catch (e) { yol = u.pathname || ''; }
    var segs = yol.split('/').filter(function (s) { return s; }).map(function (s) {
      if (s.indexOf('@') >= 0) return '';
      if (/^\d{6,}$/.test(s)) return ':id';
      return s;
    }).filter(function (s) { return s; });
    var out = host + (segs.length ? yolMaxfiy('/' + segs.join('/')) : '');
    return out.length > 200 ? out.slice(0, 200) : out;
  }

  /** URL + referrer + til -> manba yuki (faqat bo'sh bo'lmagan maydonlar; landing/birinchi_tashrif/til doim bor). Sof funksiya. */
  function parse(o) {
    o = o || {};
    var p = {};
    for (var i = 0; i < UTM.length; i++) { var v = tozala(param(o.search, UTM[i]), 100); if (v) p[UTM[i]] = v; }
    for (var j = 0; j < KLIK.length; j++) {
      var id = tozala(param(o.search, KLIK[j]), 100);
      if (id) { p.klik_turi = KLIK[j]; p.klik_id = id; break; }
    }
    var ref = tozala(param(o.search, 'ref'), 100) || tozala(param(o.search, 'taklif'), 100);
    if (ref) p.ref_kod = ref;
    var r = referrerTozala(o.referrer, o.host);
    if (r) p.referrer = r;
    var yol = yolMaxfiy(String(o.pathname || '/').split('?')[0].split('#')[0]);
    p.landing = yol.length > 200 ? yol.slice(0, 200) : yol;
    p.birinchi_tashrif = new Date(o.now == null ? Date.now() : o.now).toISOString();
    var til = tozala(o.til, 10);
    if (til) p.til = til;
    p.platforma = 'veb';
    return p;
  }

  function cookieOqi(doc) {
    try {
      var m = String((doc && doc.cookie) || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]*)'));
      return m ? JSON.parse(decodeURIComponent(m[1])) : null;
    } catch (e) { return null; }
  }
  function cookieYoz(doc, p) {
    try {
      var sec = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
      doc.cookie = COOKIE + '=' + encodeURIComponent(JSON.stringify(p)) + '; Max-Age=' + (KUN * 86400) + '; Path=/; SameSite=Lax' + sec;
    } catch (e) { /* cookie yopiq */ }
  }
  function yaroqli(p) { return !!p && typeof p === 'object' && typeof p.birinchi_tashrif === 'string'; }
  function storageOqi(st) {
    try { var s = st && st.getItem(KALIT); var p = s ? JSON.parse(s) : null; return yaroqli(p) ? p : null; } catch (e) { return null; }
  }

  /** Saqlangan manbani qaytaradi (localStorage, yo'q bo'lsa cookie). Yo'q - null. */
  function oqi(w) {
    w = w || g;
    var a = null;
    try { a = storageOqi(w.localStorage); } catch (e) { /* storage yopiq */ }
    if (a) return sirsiz(a);
    var c = w.document ? cookieOqi(w.document) : null;
    return yaroqli(c) ? sirsiz(c) : null;
  }

  /** Birinchi tashrif: hali saqlanmagan bo'lsa saqlaydi (localStorage + cookie). Saqlangan bo'lsa HECH QACHON qayta yozilmaydi
   *  (faqat yetishmayotgan ikkinchi joyga nusxa ko'chiriladi). */
  function yigish(w) {
    w = w || g;
    var d = w.document, loc = w.location || {};
    var mavjud = oqi(w);
    var p = mavjud || parse({
      search: loc.search, referrer: d && d.referrer, pathname: loc.pathname, host: loc.hostname,
      til: (d && d.documentElement && d.documentElement.lang) || (w.navigator && w.navigator.language) || '',
    });
    // Eski yozuvda token qolgan bo'lsa ikkala joy ham qayta yoziladi.
    try {
      var s = storageOqi(w.localStorage);
      if (!s || sirsiz(s) !== s) w.localStorage.setItem(KALIT, JSON.stringify(p));
    } catch (e) { /* storage yopiq */ }
    var c = d ? cookieOqi(d) : null;
    if (d && (!yaroqli(c) || sirsiz(c) !== c)) cookieYoz(d, p);
    return p;
  }

  var api = { KALIT: KALIT, COOKIE: COOKIE, KUN: KUN, parse: parse, referrerTozala: referrerTozala, oqi: oqi, yigish: yigish, MAXFIY_YOLLAR: MAXFIY_YOLLAR };
  if (typeof module === 'object' && module && module.exports) { module.exports = api; return; }
  g.quraiManba = api;
  try { if (g.document) yigish(g); } catch (e) { /* manba hech qachon sahifani buzmaydi */ }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
