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
