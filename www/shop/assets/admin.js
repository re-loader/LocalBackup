/* Re-loader Shop admin page (/shop/admin/): prices, stock and the "show prices" switch, saved by the price service at
 * ../api/ (server/server.js). The service checks the password and keeps the session in an HttpOnly cookie; this page
 * holds nothing secret. Texts are Thai: the page is Re-loader's own. */
(function () {
  'use strict';
  var API = '../api/';
  var OPTS = ['bare', 'installed', 'activated'];
  var $ = function (id) { return document.getElementById(id); };
  var notice = $('notice'), login = $('login'), editor = $('editor'), logout = $('logout');
  var form = $('login-form'), loginError = $('login-error'), saveBtn = $('save'), status = $('save-status');
  var show = $('show-prices'), rows = document.querySelectorAll('tr[data-board]');
  var dirty = false, loaded = false;

  function say(html, kind) {
    notice.innerHTML = html;
    notice.className = 'notice' + (kind ? ' ' + kind : '');
    notice.hidden = !html;
  }
  function call(method, path, body) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(API + path, o).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* an IIS error page */ }
        return { status: r.status, data: j };
      });
    });
  }
  function when(iso) {
    if (!iso) return 'ยังไม่เคยบันทึก';
    var d = new Date(iso);
    return 'บันทึกล่าสุด ' + d.toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  }
  function showLogin(msg) {
    editor.hidden = !loaded; login.hidden = false; logout.hidden = true;
    loginError.hidden = !msg; loginError.textContent = msg || '';
    setTimeout(function () { form.elements.password.focus(); }, 0);
  }
  function setHelp() {
    $('show-help').textContent = show.checked
      ? 'เปิดอยู่: หน้าร้านแสดงราคาที่ใส่ไว้ (แบบที่เว้นว่างแสดง "สอบถามราคา")'
      : 'ปิดอยู่: ทุกรุ่นแสดง "สอบถามราคา" (สต็อกยังแสดงตามที่ตั้ง)';
  }

  // ---- the form <-> the data
  function fill(d) {
    show.checked = !!d.show_prices;
    document.querySelector('[name="note-th"]').value = (d.note && d.note.th) || '';
    document.querySelector('[name="note-en"]').value = (d.note && d.note.en) || '';
    rows.forEach(function (tr) {
      var b = (d.boards || {})[tr.getAttribute('data-board')] || {};
      OPTS.forEach(function (o) {
        var v = b[o];
        tr.querySelector('[name="' + o + '"]').value = v === null || v === undefined ? '' : Number(v).toLocaleString('en-US');
      });
      tr.querySelector('[name="stock"]').value = b.stock || '';
    });
    $('updated').textContent = when(d.updated);
    setHelp();
    dirty = false; loaded = true;
    document.querySelectorAll('.bad').forEach(function (e) { e.classList.remove('bad'); });
  }
  function collect() {
    var out = { show_prices: show.checked, boards: {},
      note: { th: document.querySelector('[name="note-th"]').value, en: document.querySelector('[name="note-en"]').value } };
    var bad = null;
    rows.forEach(function (tr) {
      var b = { stock: tr.querySelector('[name="stock"]').value };
      OPTS.forEach(function (o) {
        var el = tr.querySelector('[name="' + o + '"]');
        var t = el.value.replace(/[\s,฿]/g, '');
        el.classList.remove('bad');
        if (t === '') { b[o] = null; return; }
        if (!/^\d{1,7}$/.test(t)) { el.classList.add('bad'); bad = bad || el; return; }
        b[o] = parseInt(t, 10);
      });
      out.boards[tr.getAttribute('data-board')] = b;
    });
    if (bad) { bad.focus(); return null; }
    return out;
  }

  // ---- load, sign in, save
  function load() {
    say('');
    return call('GET', 'admin/prices').then(function (r) {
      if (r.status === 200) { fill(r.data); editor.hidden = false; login.hidden = true; logout.hidden = false; return; }
      if (r.status === 401) return showLogin();
      if (r.status === 503) {
        login.hidden = true;
        return say('ยังไม่ได้ตั้งรหัสผ่านของหน้านี้ ตั้งจาก Mac ในออฟฟิศ:<br><code>ssh -t -i ~/.ssh/office_server_ed25519 ' +
          'Administrator@192.168.1.99 "powershell -ExecutionPolicy Bypass -File C:\\ReloaderShop\\set-password.ps1"</code>', 'warn');
      }
      if (r.status === 403) return say('เปิดหน้านี้ผ่าน <a href="https://server.re-loader.com/shop/admin/">https://server.re-loader.com/shop/admin/</a>', 'warn');
      say('เซิร์ฟเวอร์ราคาตอบไม่ได้ตอนนี้ (' + r.status + ') ลองใหม่อีกครั้ง', 'err');
    }, function () { say('เชื่อมต่อเซิร์ฟเวอร์ราคาไม่ได้ ลองใหม่อีกครั้ง', 'err'); });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = form.querySelector('button'); btn.disabled = true;
    call('POST', 'login', { password: form.elements.password.value }).then(function (r) {
      btn.disabled = false;
      if (r.status === 204) {
        form.reset();
        if (loaded && dirty) {          // the session ran out while editing: keep the edits
          login.hidden = true; logout.hidden = false;
          status.textContent = 'เข้าสู่ระบบแล้ว กด "บันทึก" อีกครั้ง';
          return;
        }
        return load();
      }
      if (r.status === 401) return showLogin('รหัสผ่านไม่ถูกต้อง');
      if (r.status === 429) {
        var m = Math.max(1, Math.ceil(((r.data && r.data.retry_after) || 900) / 60));
        return showLogin('ใส่รหัสผ่านผิดหลายครั้ง ลองใหม่ในอีกประมาณ ' + m + ' นาที');
      }
      if (r.status === 403) return showLogin('เปิดหน้านี้ผ่าน https://server.re-loader.com/shop/admin/');
      if (r.status === 503) return load();
      showLogin('เข้าสู่ระบบไม่ได้ตอนนี้ (' + r.status + ')');
    }, function () { btn.disabled = false; showLogin('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'); });
  });

  saveBtn.addEventListener('click', function () {
    var d = collect();
    if (!d) { status.textContent = 'ราคาต้องเป็นตัวเลขเต็มบาท (ช่องสีแดง)'; return; }
    saveBtn.disabled = true; status.textContent = 'กำลังบันทึก…';
    call('PUT', 'admin/prices', d).then(function (r) {
      saveBtn.disabled = false;
      if (r.status === 200) {
        fill(r.data);
        status.textContent = 'บันทึกแล้ว ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) +
          (r.data.show_prices ? ' · หน้าร้านแสดงราคาแล้ว' : ' · ราคายังไม่แสดงบนหน้าร้าน');
        return;
      }
      if (r.status === 401) { status.textContent = 'หมดเวลาเข้าสู่ระบบ'; return showLogin('เข้าสู่ระบบอีกครั้งเพื่อบันทึก'); }
      status.textContent = 'บันทึกไม่ได้: ' + ((r.data && r.data.error) || r.status);
    }, function () { saveBtn.disabled = false; status.textContent = 'บันทึกไม่ได้: เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'; });
  });

  editor.addEventListener('input', function () { dirty = true; status.textContent = 'ยังไม่ได้บันทึก'; });
  show.addEventListener('change', setHelp);
  logout.addEventListener('click', function () {
    if (dirty && !confirm('ยังไม่ได้บันทึก ออกจากระบบเลยไหม?')) return;
    call('POST', 'logout', {}).then(function () { loaded = false; dirty = false; editor.hidden = true; showLogin(); });
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (location.protocol !== 'https:' && !local) {
    say('หน้านี้ใช้ได้ผ่าน https เท่านั้น: <a href="https://server.re-loader.com/shop/admin/">https://server.re-loader.com/shop/admin/</a>', 'warn');
  } else {
    load();
  }
})();
