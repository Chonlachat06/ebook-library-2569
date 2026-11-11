/* ============================================================
   __bridge8.js — harness ของ tests/phase8-browser-test.sh
   (ถูกคัดลอกเข้า public/js/ ชั่วคราวระหว่างทดสอบ และลบออกเมื่อจบ)
   ทำหน้าที่: ล็อกอินผ่าน API จริง แล้วพาไปหน้าปลายทาง
   (session cookie เป็นแบบ session ไม่ persist ข้ามการรัน Chrome
    จึงต้องล็อกอิน + navigate ใน run เดียวกัน)
   ถ้า session ผู้ใช้คนเดิมยังใช้ได้อยู่ (profile เดียวกัน) จะข้ามการล็อกอิน
   เพื่อไม่เปลืองโควตา rate limit การเข้าสู่ระบบ
   ============================================================ */
(function () {
  'use strict';

  var qs = new URLSearchParams(location.search);
  var user = qs.get('u') || '';
  var target = qs.get('p') || '/';
  var out = document.getElementById('bridge-status');

  function go(msg) {
    out.textContent = msg;
    location.replace(target);
  }

  out.textContent = 'ตรวจเซสชันเดิม: ' + user;

  /* ถ้าล็อกอินเป็นผู้ใช้คนเดียวกันอยู่แล้ว — ไปตรง ๆ */
  fetch('/api/auth/me', { credentials: 'same-origin' })
    .then(function (r) { return r.json(); })
    .then(function (me) {
      if (me && me.user && me.user.username === user) {
        go('มีเซสชันเดิม — ไป ' + target);
        return;
      }
      out.textContent = 'กำลังเข้าสู่ระบบ: ' + user;
      fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username: user, password: 'demo1234' })
      })
        .then(function (r) {
          return r.json().then(function (b) { return { ok: r.ok, body: b }; });
        })
        .then(function (res) {
          if (!res.ok) {
            out.textContent = 'ล็อกอินไม่สำเร็จ: ' +
              (res.body && res.body.error ? res.body.error : 'unknown');
            return;
          }
          go('ล็อกอินสำเร็จ — ไป ' + target);
        })
        .catch(function (err) {
          out.textContent = 'ผิดพลาด: ' + err;
        });
    })
    .catch(function (err) {
      out.textContent = 'ผิดพลาด (me): ' + err;
    });
})();
