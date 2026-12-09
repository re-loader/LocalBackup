/* Re-loader Shop: the chip filter and the price-request message. Without this script every board shows and the
 * contact links still work; nothing here talks to a server. */
(function () {
  'use strict';

  // ---- filter by chip family
  var bar = document.querySelector('.filters');
  if (bar) {
    bar.hidden = false;
    var pills = bar.querySelectorAll('[data-filter]');
    var groups = document.querySelectorAll('.family[data-family]');
    bar.addEventListener('click', function (e) {
      var pill = e.target.closest('[data-filter]');
      if (!pill) return;
      var f = pill.getAttribute('data-filter');
      pills.forEach(function (p) { p.setAttribute('aria-pressed', String(p === pill)); });
      groups.forEach(function (g) { g.hidden = f !== 'all' && g.getAttribute('data-family') !== f; });
    });
  }

  // ---- the price request
  var form = document.getElementById('builder');
  var msgEl = document.getElementById('msg');
  if (!form || !msgEl) return;
  var M = JSON.parse(msgEl.textContent);
  form.hidden = false;
  var model = form.elements.model, qty = form.elements.qty, note = form.elements.note;
  var preview = form.querySelector('.preview'), send = document.getElementById('send'), copy = document.getElementById('copy');

  function option() {
    var r = form.querySelector('input[name="option"]:checked');
    return r ? r.value : '';
  }
  function count() {
    var n = parseInt(qty.value, 10);
    return n > 0 ? n : 1;
  }
  function text() {
    var lines = [M.m_hello,
      M.m_model + ': Guition ' + model.value,
      M.m_qty + ': ' + count(),
      M.m_option + ': ' + option()];
    var n = note.value.trim();
    if (n) lines.push(M.m_note + ': ' + n);
    lines.push('', M.m_from + ': ' + M.site);
    return lines.join('\n');
  }
  function update() {
    var t = text();
    preview.textContent = t;
    var subject = M.m_subject.replace('{model}', model.value).replace('{qty}', count());
    send.href = 'mailto:' + M.email + '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(t.replace(/\n/g, '\r\n'));
  }
  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  update();

  copy.addEventListener('click', function () {
    var t = text(), label = copy.querySelector('span');
    function done() {
      label.textContent = M.b_copied;
      setTimeout(function () { label.textContent = M.b_copy; }, 1800);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(t).then(done, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (err) { /* the text is on the page to copy by hand */ }
      document.body.removeChild(ta);
    }
  });

  // "Ask about this board" picks the board in the form (the link itself scrolls to it)
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-ask]');
    if (!a) return;
    var want = a.getAttribute('data-ask').split('/')[0].trim();
    for (var i = 0; i < model.options.length; i++) {
      if (model.options[i].value === want) { model.selectedIndex = i; break; }
    }
    update();
    setTimeout(function () { model.focus({ preventScroll: true }); }, 450);
  });
})();

/* Prices and stock from the admin page (the price service at <meta name="shop-api">). Until it answers, or if it
 * does not, every board says "ask for a price": the page is complete without it.
 * - The last answer is kept in this browser (localStorage, a day at most) and shown at once on the next visit, so the
 *   prices are there before the service answers; the service's answer then replaces it. If the service does not
 *   answer, a kept answer stays up to that day.
 * - A failed ask (no answer in 8 s, or a server error) is tried once more after 3 s.
 * - Each answer is drawn from the page as built, so drawing twice gives the same page. */
(function () {
  'use strict';
  var meta = document.querySelector('meta[name="shop-api"]');
  var textsEl = document.getElementById('msg');
  if (!meta || !textsEl || !window.fetch) return;
  var T = JSON.parse(textsEl.textContent);
  var lang = document.documentElement.lang === 'th' ? 'th' : 'en';
  var OPTS = ['bare', 'installed', 'activated'];
  var KEY = 'reloader-shop-prices', DAY = 864e5;
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.price[data-board]'));
  var built = boxes.map(function (box) {
    var label = box.closest('.card-foot') && box.closest('.card-foot').querySelector('.ask-label');
    return { box: box, html: box.innerHTML, label: label, labelText: label && label.textContent };
  });
  var note = document.getElementById('price-note');
  var shown = '';

  function baht(n) { return '฿' + Number(n).toLocaleString('en-US'); }
  function day(ymd) {                   // "20 ธ.ค." / "20 Dec"
    var p = String(ymd).split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d) ? ymd : d.toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function draw(d) {
    var key = JSON.stringify(d);
    if (key === shown) return;
    shown = key;
    built.forEach(function (x) {
      x.box.innerHTML = x.html;
      if (x.label) x.label.textContent = x.labelText;
      var b = (d.boards && d.boards[x.box.getAttribute('data-board')]) || {};
      var priced = d.show_prices ? OPTS.filter(function (o) { return typeof b[o] === 'number'; }) : [];
      if (priced.length) {
        var list = x.box.querySelector('.price-list');
        list.textContent = '';
        priced.forEach(function (o) {
          var item = el('span', 'price-item');
          item.appendChild(el('em', '', T['price_' + o]));
          item.appendChild(el('b', '', baht(b[o])));
          list.appendChild(item);
        });
        if (x.label) x.label.textContent = T.order_this;
      }
      if (b.stock && T['stock_' + b.stock]) {
        var label = T['stock_' + b.stock].replace('{n}', b.left);
        if (b.restock && T.restock) label += ' · ' + T.restock.replace('{d}', day(b.restock));
        x.box.querySelector('.price-head').appendChild(el('span', 'stock st-' + b.stock, label));
      }
    });
    if (note) {
      var text = d.show_prices && d.note && d.note[lang];
      note.textContent = text || '';
      note.hidden = !text;
    }
  }

  function usable(d) { return d && typeof d === 'object' && d.boards && typeof d.boards === 'object'; }

  try {
    var kept = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (kept && usable(kept.d) && Date.now() - kept.t < DAY) draw(kept.d);
  } catch (e) { /* no storage (private mode, blocked): wait for the service */ }

  function ask(tries) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, 8000);
    function again() { if (tries > 0) setTimeout(function () { ask(tries - 1); }, 3000); }
    fetch(meta.content + 'prices', { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        if (timer) clearTimeout(timer);
        if (r.ok) return r.json();
        if (r.status >= 500) again();
        return null;
      })
      .then(function (d) {
        if (!usable(d)) return;
        draw(d);
        try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d: d })); } catch (e) { /* not kept */ }
      }, function () { if (timer) clearTimeout(timer); again(); });
  }
  ask(1);
})();
