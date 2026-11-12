/* ============================================================
   auth.js — การยืนยันตัวตนและการคุมสิทธิ์หน้าเว็บ
   ทำงาน 3 เรื่อง:
   1. หน้าเข้าสู่ระบบ / เปลี่ยนรหัสผ่าน (ฟอร์ม + กติการหัสผ่าน)
   2. ตรวจ session ทุกหน้า พร้อมวาดชื่อผู้ใช้ + ปุ่มออกจากระบบ
   3. Auth.require(บทบาท) — ป้องกันการเข้าถึงข้ามแผนก/ข้ามบทบาท
   ============================================================ */
(function () {
  'use strict';

  var currentUser = null;

  function homeFor(role) {
    if (role === 'admin') return '/admin/dashboard.html';
    if (role === 'teacher') return '/teacher/dashboard.html';
    return '/student/dashboard.html';
  }

  /* ---------- วาดส่วนหัว (ชื่อ + badge + ปุ่มออกจากระบบ) ---------- */
  function renderHeader(user) {
    var name = document.getElementById('user-display-name');
    if (name) name.textContent = user.fullname;
    var badge = document.querySelector('.user-bar .user-role');
    if (badge) {
      var label = { student: 'นักศึกษา', teacher: 'อาจารย์', admin: 'ผู้ดูแลระบบ' };
      badge.className = 'user-role badge badge-' + user.role;
      badge.textContent = label[user.role] || user.role;
    }
    var btn = document.getElementById('logout-btn');
    if (btn) {
      btn.addEventListener('click', function () {
        API.post('/api/auth/logout', {}).then(function () {
          window.location.href = '/index.html';
        });
      });
    }
  }

  /* ---------- ดึงข้อมูลผู้ใช้ปัจจุบันจาก session ---------- */
  function fetchMe() {
    return API.get('/api/auth/me').then(function (res) {
      if (res.status === 200 && res.body.user) {
        currentUser = res.body.user;
        renderHeader(currentUser);
      }
      return res;
    });
  }

  /* ---------- คุมสิทธิ์เข้าหน้า ----------
     Auth.require(['student']) → Promise<user>
     ถ้าไม่ได้เข้าระบบ → เด้งไปหน้า login
     ถ้าต้องเปลี่ยนรหัสผ่าน → เด้งไปหน้าเปลี่ยนรหัส
     ถับบทบาทไม่ตรง → แสดงข้อความไม่มีสิทธิ์ */
  function require(roles) {
    return fetchMe().then(function (res) {
      if (res.status !== 200 || !currentUser) {
        window.location.href = '/index.html';
        return null;
      }
      var page = window.location.pathname;
      if (currentUser.mustChangePassword && page.indexOf('/change-password.html') === -1) {
        window.location.href = '/change-password.html';
        return null;
      }
      if (roles && roles.length && roles.indexOf(currentUser.role) === -1) {
        showDenied(currentUser);
        return null;
      }
      return currentUser;
    });
  }

  function showDenied(user) {
    var main = document.getElementById('main-content');
    if (main) {
      main.innerHTML =
        '<section class="panel">' +
        '<h2>ไม่มีสิทธิ์เข้าถึงหน้านี้</h2>' +
        '<div class="notice notice-danger"><p>บัญชีของคุณ (' + UI.esc(user.fullname) + ') ไม่มีสิทธิ์ใช้งานส่วนนี้</p></div>' +
        '<p><a class="btn btn-primary" href="' + homeFor(user.role) + '">กลับหน้าหลักของฉัน</a></p>' +
        '</section>';
    }
  }

  /* ---------- หน้าเข้าสู่ระบบ ---------- */
  function initLoginPage() {
    /* เข้าอยู่แล้ว → ไปหน้าหลักเลย */
    API.get('/api/auth/me').then(function (res) {
      if (res.status === 200 && res.body.user) {
        window.location.href = homeFor(res.body.user.role);
      }
    });

    var form = document.getElementById('login-form');
    if (!form) return;
    var msg = document.getElementById('login-message');
    var submitBtn = document.getElementById('login-submit');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');
      var username = document.getElementById('username');
      var password = document.getElementById('password');
      var ok = true;
      ok = Validation.checkRequired(username, 'รหัสผู้ใช้') && ok;
      ok = Validation.checkRequired(password, 'รหัสผ่าน') && ok;
      if (!ok) return;

      submitBtn.disabled = true;
      submitBtn.textContent = 'กำลังตรวจสอบ...';
      API.post('/api/auth/login', {
        username: username.value.trim(),
        password: password.value,
        remember: (document.getElementById('remember-me') || {}).checked ? true : false
      }).then(function (res) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'เข้าสู่ระบบ';
        if (res.status !== 200) {
          UI.formMessage(msg, 'เข้าสู่ระบบไม่สำเร็จ: ' + (res.body.error || 'รหัสผ่านหรือชื่อผู้ใช้ไม่ถูกต้อง'), 'error');
          return;
        }
        var u = res.body.user;
        if (u.mustChangePassword) {
          window.location.href = '/change-password.html';
        } else {
          window.location.href = homeFor(u.role);
        }
      });
    });
  }

  /* ---------- หน้าเปลี่ยนรหัสผ่าน ---------- */
  function initChangePasswordPage() {
    Validation.bindPasswordRules();
    var notice = document.getElementById('first-login-notice');
    var msg = document.getElementById('change-password-message');
    var form = document.getElementById('change-password-form');
    if (!form) return;

    API.get('/api/auth/me').then(function (res) {
      if (res.status !== 200) {
        window.location.href = '/index.html';
        return;
      }
      if (notice && res.body.user && res.body.user.mustChangePassword) {
        notice.hidden = false;
      }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');
      var cur = document.getElementById('current-password');
      var nw = document.getElementById('new-password');
      var cf = document.getElementById('confirm-password');
      var ok = true;
      ok = Validation.checkRequired(cur, 'รหัสผ่านปัจจุบัน') && ok;
      ok = Validation.checkRequired(nw, 'รหัสผ่านใหม่') && ok;
      ok = Validation.checkRequired(cf, 'การยืนยันรหัสผ่าน') && ok;
      if (!ok) return;

      if (!Validation.allRulesPassed(nw.value)) {
        Validation.fieldError(nw, 'รหัสผ่านใหม่ยังไม่ผ่านเกณฑ์ทั้ง 4 ข้อทางซ้าย');
        return;
      }
      if (nw.value !== cf.value) {
        Validation.fieldError(cf, 'รหัสผ่านยืนยันไม่ตรงกับรหัสผ่านใหม่');
        return;
      }
      if (nw.value === cur.value) {
        Validation.fieldError(nw, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน');
        return;
      }

      API.post('/api/auth/change-password', {
        oldPassword: cur.value,
        newPassword: nw.value
      }).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(msg, 'เปลี่ยนรหัสผ่านไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        UI.formMessage(msg, 'เปลี่ยนรหัสผ่านเรียบร้อย — กำลังนำคุณไปหน้าหลัก...', 'success');
        setTimeout(function () {
          API.get('/api/auth/me').then(function (r2) {
            window.location.href = (r2.status === 200 && r2.body.user)
              ? homeFor(r2.body.user.role) : '/index.html';
          });
        }, 1200);
      });
    });
  }

  /* ---------- สั่งงานอัตโนมัติตามหน้า ---------- */
  var page = window.location.pathname;
  if (page === '/' || page === '/index.html') {
    initLoginPage();
  } else if (page.indexOf('/change-password.html') !== -1) {
    initChangePasswordPage();
  } else {
    fetchMe();
  }

  /* ---------- โลโก้และชื่อวิทยาลัย (ทุกหน้า) ---------- */
  function renderBrand() {
    var logo = document.querySelector('.brand-logo');
    if (logo) {
      logo.innerHTML = '<img src="/images/college-logo.svg" alt="โลโก้วิทยาลัยอาชีวศึกษานครศรีธรรมราช" style="height:40px;width:auto;display:block;">';
    }
    var title = document.querySelector('.site-title');
    if (title && title.textContent.indexOf('วิทยาลัยอาชีวศึกษานครศรีธรรมราช') === -1) {
      var sub = document.querySelector('.site-subtitle');
      if (!sub) {
        sub = document.createElement('p');
        sub.className = 'site-subtitle';
        if (title.parentNode) title.parentNode.appendChild(sub);
      }
      if (sub && !sub.textContent) sub.textContent = 'วิทยาลัยอาชีวศึกษานครศรีธรรมราช';
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderBrand);
  } else {
    renderBrand();
  }

  window.Auth = {
    require: require,
    fetchMe: fetchMe,
    homeFor: homeFor,
    currentUser: function () { return currentUser; }
  };
})();
