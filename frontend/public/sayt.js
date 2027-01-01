/* Ochiq sahifalar (statik): kompaniya rekvizitlari, aloqa, "Demo so'rash" va narx sahifasi.
 * YAGONA manba: /kompaniya-rekvizit.json. Shaxsiy ma'lumot yig'ilmaydi va yuborilmaydi: faqat o'qish; demo tugmasi — Telegram yoki mailto havolasi.
 * JS ishlamasa ham sahifa to'g'ri: statik HTML da standart qiymatlar va "Loyiha — yuridik ko'rib chiqishda" bannerlari bor. */
(function () {
  var til = document.documentElement.lang === 'ru' ? 'ru' : 'uz';
  function yol(obj, p) { return p.split('.').reduce(function (o, k) { return o == null ? null : o[k]; }, obj); }
  function havolaTel(t) { return 'tel:' + String(t).replace(/[^\d+]/g, ''); }
  function telFormat(t) { var d = String(t).replace(/\D/g, ''); return d.length === 12 ? '+' + d.slice(0, 3) + ' ' + d.slice(3, 5) + ' ' + d.slice(5, 8) + ' ' + d.slice(8, 10) + ' ' + d.slice(10) : String(t); }
  function demoHavola(c) {
    var d = c.demo || {}; var a = c.aloqa || {};
    var matn = (d.matn && (d.matn[til] || d.matn.uz)) || '';
    if (d.kanal === 'email' && a.email) return 'mailto:' + a.email + '?subject=' + encodeURIComponent('QURAI demo') + '&body=' + encodeURIComponent(matn);
    if (a.telegram) return 'https://t.me/' + String(a.telegram).replace(/^@/, '') + (matn ? '?text=' + encodeURIComponent(matn) : '');
    return null;
  }
  function qoy(c) {
    document.querySelectorAll('[data-rek]').forEach(function (e) {
      var k = e.getAttribute('data-rek'); var v = yol(c, k);
      if (v == null || v === '') return;                       // to'ldirilmagan: statik "[to'ldiriladi]" belgisi qoladi
      e.textContent = k === 'aloqa.telefon' ? telFormat(v) : k === 'aloqa.telegram' ? '@' + String(v).replace(/^@/, '') : String(v);
      e.classList.remove('rek-bosh');
    });
    var a = c.aloqa || {};
    document.querySelectorAll('[data-rek-havola]').forEach(function (e) {
      var t = e.getAttribute('data-rek-havola');
      if (t === 'tel' && a.telefon) e.setAttribute('href', havolaTel(a.telefon));
      if (t === 'tg' && a.telegram) e.setAttribute('href', 'https://t.me/' + String(a.telegram).replace(/^@/, ''));
      if (t === 'mail' && a.email) e.setAttribute('href', 'mailto:' + a.email);
    });
    var h = demoHavola(c);
    if (h) document.querySelectorAll('[data-demo]').forEach(function (e) { e.setAttribute('href', h); });
    if (c.tasdiqlangan === true) document.querySelectorAll('[data-yuridik-banner]').forEach(function (e) { e.hidden = true; });
    rejimQoy(c);
  }
  /* Rejim (sinov | ishchi): YAGONA manba kompaniya-rekvizit.json. [data-rejim="sinov"] bloklari faqat sinov rejimida, [data-rejim="ishchi"] faqat ishchi rejimda ko'rinadi;
     sinov rejimida sarlavhaga kichik doimiy belgi qo'shiladi. Noma'lum qiymat = sinov (xavfsiz tomon). */
  function rejimQoy(c) {
    var rejim = c.rejim === 'ishchi' ? 'ishchi' : 'sinov';
    document.querySelectorAll('[data-rejim]').forEach(function (e) { e.hidden = e.getAttribute('data-rejim') !== rejim; });
    var h = document.querySelector('header');
    if (rejim === 'sinov' && h && !h.querySelector('.sinov-belgi')) {
      var b = document.createElement('span'); b.className = 'sinov-belgi'; b.setAttribute('data-testid', 'sinov-belgisi');
      b.textContent = til === 'ru' ? 'Тестовый режим (бета)' : 'Sinov rejimi (beta)'; h.appendChild(b);
    }
  }
  function narx() {
    var el = document.getElementById('narx-paketlar'); if (!el) return;
    var soon = el.querySelector('[data-narx-tezda]'); var jadval = el.querySelector('[data-narx-jadval]');
    var fmt = function (n) { return new Intl.NumberFormat('ru-RU').format(n); };
    var som = til === 'ru' ? 'сум' : "so'm"; var tok = til === 'ru' ? 'токенов' : 'token';
    fetch('/api/narx-ochiq', { headers: { Accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || j.ok !== true || j.placeholder !== false || !Array.isArray(j.paketlar) || !j.paketlar.length || !jadval) return; // bosh sahifaga havola qoladi
      jadval.innerHTML = '';
      j.paketlar.forEach(function (p) {
        var li = document.createElement('li');
        var b = document.createElement('b'); b.textContent = fmt(p.token) + ' ' + tok;
        var s = document.createElement('span'); s.textContent = fmt(p.narx_som) + ' ' + som;
        li.appendChild(b); li.appendChild(s); jadval.appendChild(li);
      });
      jadval.hidden = false; if (soon) soon.hidden = true;
    }).catch(function () { /* tarmoq xatosi: bosh sahifaga havola qoladi, raqam ko'rsatilmaydi */ });
  }
  narx();
  fetch('/kompaniya-rekvizit.json', { headers: { Accept: 'application/json' } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) { if (c && typeof c === 'object') qoy(c); }).catch(function () { /* statik qiymatlar qoladi */ });
})();
