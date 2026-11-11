/* ============================================================
   __resp8.js — harness ของ tests/phase8-browser-test.sh
   (ถูกคัดลอกเข้า public/js/ ชั่วคราวระหว่างทดสอบ และลบออกเมื่อจบ)
   โหลดหน้าเป้าหมาย (same-origin) ใน iframe กว้าง 390px แล้ววัด
   scrollWidth ของเอกสารใน iframe — ถ้าไม่เกินความกว้าง viewport
   = ไม่มีแถบเลื่อนแนวนอน (ใช้งานบนมือถือได้)
   ============================================================ */
(function () {
  'use strict';

  var WIDTH = 390;
  var EPS = 2; /* เผื่อการปัดเศษ subpixel */
  var qs = new URLSearchParams(location.search);
  var user = qs.get('u') || '';
  var pages = (qs.get('p') || '').split(',').filter(Boolean);
  var status = document.getElementById('resp-status');
  var frame = document.getElementById('resp-frame');
  var results = document.getElementById('resp-results');
  var summary = document.getElementById('resp-summary');

  frame.width = WIDTH;
  frame.height = 844;
  frame.removeAttribute('border');

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function loginIfNeeded() {
    if (!user) return Promise.resolve(true);
    return fetch('/api/auth/me', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (me) {
        if (me && me.user && me.user.username === user) return true;
        return fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ username: user, password: 'demo1234' })
        }).then(function (r) { return r.ok; });
      });
  }

  function measure(path) {
    return new Promise(function (resolve) {
      var li = document.createElement('li');
      li.textContent = path + ' — กำลังโหลด...';
      results.appendChild(li);
      function done() {
        var sw = 0;
        try {
          var doc = frame.contentDocument;
          sw = Math.max(
            doc.documentElement.scrollWidth,
            doc.body ? doc.body.scrollWidth : 0
          );
        } catch (e) {
          li.textContent = path + ' | วัดไม่ได้: ' + e;
          resolve(false);
          return;
        }
        var ok = sw <= WIDTH + EPS;
        li.textContent = path + ' | scrollWidth=' + sw + 'px | ' + (ok ? 'PASS' : 'FAIL');
        resolve(ok);
      }
      frame.onload = function () { wait(1500).then(done); };
      frame.onerror = function () {
        li.textContent = path + ' | โหลดไม่สำเร็จ';
        resolve(false);
      };
      frame.src = path;
      /* เผื่อหน้าไม่ยิง onload (ค้าง) — จบด้วยเวลา */
      wait(15000).then(function () {
        if (li.textContent.indexOf('scrollWidth') === -1) {
          li.textContent = path + ' | timeout';
          resolve(false);
        }
      });
    });
  }

  status.textContent = user ? 'กำลังเข้าสู่ระบบ: ' + user : 'หน้าสาธารณะ (ไม่ต้องล็อกอิน)';

  loginIfNeeded().then(function (loggedIn) {
    if (user && !loggedIn) {
      summary.textContent = 'ล็อกอินไม่สำเร็จ — ยกเลิกการวัด';
      return;
    }
    status.textContent = 'เริ่มวัด ' + pages.length + ' หน้า ที่ ' + WIDTH + 'px';
    var pass = 0;
    var chain = Promise.resolve();
    pages.forEach(function (p) {
      chain = chain.then(function () {
        return measure(p).then(function (ok) { if (ok) pass++; });
      });
    });
    chain.then(function () {
      summary.textContent = 'สรุป responsive ' + WIDTH + 'px: ผ่าน ' + pass + '/' + pages.length;
    });
  });
})();
