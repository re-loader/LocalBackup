/* Re-loader Shop admin page (/shop/admin/): prices, stock, the "show prices" switch and the save history, kept by the
 * price service at ../api/ (server/server.js). The service checks the password and keeps the session in an HttpOnly
 * cookie; this page holds nothing secret. Texts are Thai: the page is Re-loader's own. */
(function () {
  'use strict';
  var API = '../api/';
  var OPTS = ['bare', 'installed', 'activated'];
  var LOW_DEFAULT = 3;                       // as server.js: the level for "only N left" when it is left empty
  var STOCK_TH = { '': 'ไม่แสดง', count: 'นับจำนวน', 'in': 'มีของ (ไม่นับ)', order: 'สั่งจองได้', out: 'สินค้าหมด' };
  var FIELD_TH = { bare: 'บอร์ดเปล่า', installed: 'ลง Reload ROS', activated: 'เปิดใช้งาน', stock: 'สต็อก', qty: 'จำนวน',
                   low: 'เตือนเมื่อเหลือ', restock: 'ของเข้า', show_prices: 'แสดงราคา', note_th: 'หมายเหตุ (ไทย)',
                   note_en: 'หมายเหตุ (อังกฤษ)' };
  var $ = function (id) { return document.getElementById(id); };
  var notice = $('notice'), login = $('login'), editor = $('editor'), logout = $('logout');
  var form = $('login-form'), loginError = $('login-error'), saveBtn = $('save'), status = $('save-status');
  var show = $('show-prices');
  var priceRows = document.querySelectorAll('#price-rows tr[data-board]');
  var stockRows = document.querySelectorAll('#stock-rows tr[data-board]');
  var MODEL = {};
  JSON.parse($('boards').textContent).forEach(function (b) { MODEL[b.id] = b.model; });
  var dirty = false, loaded = false, versions = [], shown = 10;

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
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function stamp(iso) { return new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }); }
  function when(iso) { return iso ? 'บันทึกล่าสุด ' + stamp(iso) : 'ยังไม่เคยบันทึก'; }
  function thDate(ymd) {
    var p = ymd.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function int(v) { var t = String(v).replace(/[\s,]/g, ''); return /^\d{1,5}$/.test(t) ? parseInt(t, 10) : null; }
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

  // ---- stock: what the shop will say (as server.js publicStock), the low-stock box
  function stockOf(tr) {
    var q = tr.querySelector('[name="qty"]'), l = tr.querySelector('[name="low"]');
    return { mode: tr.querySelector('[name="stock"]').value, qty: int(q.value), low: int(l.value),
             restock: tr.querySelector('[name="restock"]').value || '' };
  }
  function shopSays(s) {
    var k = s.mode, left = 0;
    if (k === 'count') {
      if (s.qty === null) k = '';
      else { var lv = s.low === null ? LOW_DEFAULT : s.low; k = s.qty <= 0 ? 'out' : s.qty <= lv ? 'few' : 'in'; left = s.qty; }
    }
    var t = { '': '— ไม่มีป้าย', 'in': 'มีของพร้อมส่ง', few: 'เหลือ ' + left + ' ชิ้น', order: 'สั่งจองได้', out: 'สินค้าหมด' }[k];
    if ((k === 'out' || k === 'order') && s.restock && s.restock >= today()) t += ' · ของเข้า ' + thDate(s.restock);
    return { key: k, text: t };
  }
  function updateStock() {
    var low = [];
    stockRows.forEach(function (tr) {
      var s = stockOf(tr), counted = s.mode === 'count';
      tr.querySelectorAll('[name="qty"], [name="low"], .qty-step').forEach(function (e) { e.disabled = !counted; });
      var says = shopSays(s), cell = tr.querySelector('.shop-says');
      cell.textContent = says.text;
      cell.className = 'shop-says st-' + (says.key || 'none');
      if (counted && s.qty !== null && s.qty <= (s.low === null ? LOW_DEFAULT : s.low)) {
        low.push(MODEL[tr.getAttribute('data-board')] + (s.qty <= 0 ? ': หมดแล้ว' : ': เหลือ ' + s.qty + ' ชิ้น') +
                 ' (เตือนเมื่อเหลือ ' + (s.low === null ? LOW_DEFAULT : s.low) + ')');
      }
    });
    var list = $('low-list'); list.textContent = '';
    low.forEach(function (t) { list.appendChild(el('li', '', t)); });
    $('low-box').hidden = !low.length;
  }

  // ---- the form <-> the data
  function fill(d) {
    show.checked = !!d.show_prices;
    document.querySelector('[name="note-th"]').value = (d.note && d.note.th) || '';
    document.querySelector('[name="note-en"]').value = (d.note && d.note.en) || '';
    priceRows.forEach(function (tr) {
      var b = (d.boards || {})[tr.getAttribute('data-board')] || {};
      OPTS.forEach(function (o) {
        var v = b[o];
        tr.querySelector('[name="' + o + '"]').value = v === null || v === undefined ? '' : Number(v).toLocaleString('en-US');
      });
    });
    stockRows.forEach(function (tr) {
      var b = (d.boards || {})[tr.getAttribute('data-board')] || {};
      tr.querySelector('[name="stock"]').value = b.stock || '';
      tr.querySelector('[name="qty"]').value = b.qty === null || b.qty === undefined ? '' : b.qty;
      tr.querySelector('[name="low"]').value = b.low === null || b.low === undefined ? '' : b.low;
      tr.querySelector('[name="restock"]').value = b.restock || '';
    });
    $('updated').textContent = when(d.updated);
    setHelp();
    updateStock();
    dirty = false; loaded = true;
    document.querySelectorAll('.bad').forEach(function (e) { e.classList.remove('bad'); });
  }
  function collect() {
    var out = { show_prices: show.checked, boards: {},
      note: { th: document.querySelector('[name="note-th"]').value, en: document.querySelector('[name="note-en"]').value } };
    var bad = null;
    function mark(e) { e.classList.add('bad'); bad = bad || e; }
    priceRows.forEach(function (tr) {
      var b = {};
      OPTS.forEach(function (o) {
        var e = tr.querySelector('[name="' + o + '"]');
        var t = e.value.replace(/[\s,฿]/g, '');
        e.classList.remove('bad');
        if (t === '') { b[o] = null; return; }
        if (!/^\d{1,7}$/.test(t)) { mark(e); return; }
        b[o] = parseInt(t, 10);
      });
      out.boards[tr.getAttribute('data-board')] = b;
    });
    stockRows.forEach(function (tr) {
      var b = out.boards[tr.getAttribute('data-board')];
      var q = tr.querySelector('[name="qty"]'), l = tr.querySelector('[name="low"]');
      b.stock = tr.querySelector('[name="stock"]').value;
      [q, l].forEach(function (e) { e.classList.remove('bad'); });
      b.qty = q.value.trim() === '' ? null : int(q.value);
      if ((q.value.trim() !== '' && b.qty === null) || (b.stock === 'count' && b.qty === null)) mark(q);
      b.low = l.value.trim() === '' ? null : int(l.value);
      if (l.value.trim() !== '' && (b.low === null || b.low > 9999)) mark(l);
      b.restock = tr.querySelector('[name="restock"]').value || null;
    });
    if (bad) { bad.focus(); return null; }
    return out;
  }

  // ---- the save history
  function fmt(field, v) {
    if (v === null || v === undefined || v === '') return 'ว่าง';
    if (field === 'show_prices') return v ? 'เปิด' : 'ปิด';
    if (OPTS.indexOf(field) >= 0) return '฿' + Number(v).toLocaleString('en-US');
    if (field === 'stock') return STOCK_TH[v] || v;
    if (field === 'restock') return thDate(v);
    if (field === 'note_th' || field === 'note_en') return '"' + v + '"';
    return String(v);
  }
  function drawHistory() {
    var ol = $('history'); ol.textContent = '';
    if (!versions.length) { ol.appendChild(el('li', 'muted', 'ยังไม่มีการบันทึก')); }
    versions.slice(0, shown).forEach(function (v) {
      var li = el('li', 'h-item'), top = el('div', 'h-top');
      top.appendChild(el('strong', '', v.updated ? stamp(v.updated) : 'ไม่ทราบเวลา'));
      var meta = [];
      if (v.by) meta.push('จาก ' + v.by);
      if (v.restored_from) meta.push('ย้อนกลับไปใช้ฉบับ ' + stamp(v.restored_from));
      if (meta.length) top.appendChild(el('span', 'muted', meta.join(' · ')));
      if (v.id === 'current') top.appendChild(el('span', 'h-now', 'ใช้อยู่'));
      else {
        var b = el('button', 'btn sm ghost h-restore', 'ย้อนกลับไปใช้ฉบับนี้');
        b.type = 'button'; b.setAttribute('data-id', v.id); b.setAttribute('data-when', v.updated || '');
        top.appendChild(b);
      }
      li.appendChild(top);
      var ul = el('ul', 'h-changes');
      if (v.changes === null) ul.appendChild(el('li', 'muted', 'ฉบับเก่าสุดที่เก็บไว้'));
      else if (!v.changes.length) ul.appendChild(el('li', 'muted', 'ไม่มีอะไรเปลี่ยน'));
      else {
        v.changes.slice(0, 8).forEach(function (c) {
          var who = c.board ? (MODEL[c.board] || c.board) + ' · ' : '';
          ul.appendChild(el('li', '', who + (FIELD_TH[c.field] || c.field) + ': ' + fmt(c.field, c.from) + ' → ' + fmt(c.field, c.to)));
        });
        if (v.changes.length > 8) ul.appendChild(el('li', 'muted', 'และอีก ' + (v.changes.length - 8) + ' รายการ'));
      }
      li.appendChild(ul);
      ol.appendChild(li);
    });
    $('history-more').hidden = versions.length <= shown;
  }
  function loadHistory() {
    return call('GET', 'admin/history').then(function (r) {
      if (r.status === 200 && r.data) { versions = r.data.versions || []; drawHistory(); }
      else { $('history').innerHTML = '<li class="muted">โหลดประวัติไม่ได้ (' + r.status + ')</li>'; }
    }, function () { $('history').innerHTML = '<li class="muted">โหลดประวัติไม่ได้</li>'; });
  }

  // ---- load, sign in, save, restore
  function load() {
    say('');
    return call('GET', 'admin/prices').then(function (r) {
      if (r.status === 200) {
        fill(r.data); editor.hidden = false; login.hidden = true; logout.hidden = false;
        return loadHistory();
      }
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
    if (!d) {
      status.textContent = 'แก้ช่องสีแดงก่อน: ราคาเป็นตัวเลขเต็มบาท จำนวนและระดับเตือนเป็นจำนวนเต็ม "นับจำนวน" ต้องใส่จำนวน';
      return;
    }
    saveBtn.disabled = true; status.textContent = 'กำลังบันทึก…';
    call('PUT', 'admin/prices', d).then(function (r) {
      saveBtn.disabled = false;
      if (r.status === 200) {
        fill(r.data);
        loadHistory();
        status.textContent = 'บันทึกแล้ว ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) +
          (r.data.show_prices ? ' · หน้าร้านแสดงราคาแล้ว' : ' · ราคายังไม่แสดงบนหน้าร้าน');
        return;
      }
      if (r.status === 401) { status.textContent = 'หมดเวลาเข้าสู่ระบบ'; return showLogin('เข้าสู่ระบบอีกครั้งเพื่อบันทึก'); }
      status.textContent = 'บันทึกไม่ได้: ' + ((r.data && r.data.error) || r.status);
    }, function () { saveBtn.disabled = false; status.textContent = 'บันทึกไม่ได้: เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'; });
  });

  $('history').addEventListener('click', function (e) {
    var b = e.target.closest('.h-restore');
    if (!b) return;
    var w = b.getAttribute('data-when');
    if (!confirm('ย้อนกลับไปใช้ราคาและสต็อกของฉบับ ' + (w ? stamp(w) : '') + '?\nหน้าร้านจะเปลี่ยนตามทันที' +
                 (dirty ? '\nสิ่งที่แก้ในหน้านี้แต่ยังไม่บันทึกจะหายไป' : ''))) return;
    b.disabled = true;
    call('POST', 'admin/restore', { id: b.getAttribute('data-id') }).then(function (r) {
      b.disabled = false;
      if (r.status === 200) {
        fill(r.data); loadHistory();
        status.textContent = 'ย้อนกลับแล้ว ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (r.status === 401) return showLogin('เข้าสู่ระบบอีกครั้งเพื่อย้อนกลับ');
      status.textContent = 'ย้อนกลับไม่ได้: ' + ((r.data && r.data.error) || r.status);
    }, function () { b.disabled = false; status.textContent = 'ย้อนกลับไม่ได้: เชื่อมต่อเซิร์ฟเวอร์ไม่ได้'; });
  });
  $('history-more').addEventListener('click', function () { shown += 10; drawHistory(); });

  $('stock-rows').addEventListener('click', function (e) {
    var b = e.target.closest('.qty-step');
    if (!b || b.disabled) return;
    var q = b.parentNode.querySelector('[name="qty"]');
    q.value = Math.max(0, (int(q.value) || 0) + parseInt(b.getAttribute('data-step'), 10));
    q.dispatchEvent(new Event('input', { bubbles: true }));
  });
  $('stock-rows').addEventListener('change', updateStock);
  editor.addEventListener('input', function (e) {
    if (e.target.closest('#stock-rows')) updateStock();
    dirty = true; status.textContent = 'ยังไม่ได้บันทึก';
  });
  editor.addEventListener('change', function (e) {
    if (e.target.matches('select, input[type="date"], input[type="checkbox"]')) { dirty = true; status.textContent = 'ยังไม่ได้บันทึก'; }
  });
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
