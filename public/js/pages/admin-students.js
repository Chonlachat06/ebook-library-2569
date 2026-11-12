/* ============================================================
   pages/admin-students.js — บัญชีนักศึกษา (admin/students.html)
   แอดมินเท่านั้น: สร้าง/ลบบัญชีนักศึกษาได้ทุกแผนก
   พร้อมรีเซ็ตรหัสผ่าน + ปิด/เปิดใช้งานบัญชี
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('create-student-form');
    var msg = document.getElementById('create-student-message');
    var tbody = document.querySelector('#students-table tbody');
    var pagination = document.getElementById('students-pagination');
    var modalMsg = null;
    var activeStudent = null;
    var allStudents = [];

    /* ---------- เติมแผนกทั้งหมด (เฉพาะระดับแผนก) ---------- */
    var deptSelect = document.getElementById('student-department');
    var filterDept = document.getElementById('student-filter-department');
    API.get('/api/departments').then(function (res) {
      if (res.status !== 200) return;
      res.body.forEach(function (d) {
        if (d.level !== 'department') return;
        var opt1 = document.createElement('option');
        opt1.value = d.id;
        opt1.textContent = d.name;
        deptSelect.appendChild(opt1);
        var opt2 = document.createElement('option');
        opt2.value = d.id;
        opt2.textContent = d.name;
        filterDept.appendChild(opt2);
      });
    });

    /* สุ่มรหัสผ่าน */
    document.getElementById('generate-password-btn').addEventListener('click', function () {
      var chars = 'abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKMNPQRSTUVWXYZ';
      var pwd = '';
      for (var i = 0; i < 8; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length));
      document.getElementById('student-temp-password').value = pwd;
    });

    /* ---------- สร้างบัญชีนักศึกษา ---------- */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');
      var idInp = document.getElementById('student-id');
      var nameInp = document.getElementById('student-fullname');
      var pwdInp = document.getElementById('student-temp-password');
      var ok = true;
      ok = Validation.checkDigits(idInp, 'รหัสนักศึกษา', 8) && ok;
      ok = Validation.checkRequired(nameInp, 'ชื่อ-นามสกุล') && ok;
      if (!deptSelect.value) {
        Validation.fieldError(deptSelect, 'กรุณาเลือกแผนก');
        ok = false;
      }
      ok = Validation.checkEmail(document.getElementById('student-email'), 'อีเมล ') && ok;
      ok = Validation.checkRequired(pwdInp, 'รหัสผ่านชั่วคราว') && ok;
      if (ok && pwdInp.value.length < 8) {
        Validation.fieldError(pwdInp, 'รหัสผ่านชั่วคราวต้องมีอย่างน้อย 8 ตัวอักษร');
        ok = false;
      }
      if (!ok) return;

      API.post('/api/admin/students', {
        username: idInp.value.trim(),
        fullname: nameInp.value.trim(),
        email: document.getElementById('student-email').value.trim(),
        departmentId: deptSelect.value,
        studentKind: document.getElementById('student-kind').value,
        password: pwdInp.value
      }).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(msg, 'สร้างบัญชีไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        var s = res.body;
        UI.formMessage(msg,
          'สร้างบัญชีนักศึกษาเรียบร้อย — รหัสผู้ใช้: ' + s.username +
          ' รหัสผ่านชั่วคราว: ' + s.generatedPassword +
          ' (นักศึกษาต้องเปลี่ยนรหัสผ่านเองเมื่อเข้าครั้งแรก)', 'success');
        form.reset();
        load._page = 1;
        load();
      });
    });

    /* ---------- รายชื่อนักศึกษา ---------- */
    function load() {
      API.get('/api/admin/students', {
        q: document.getElementById('student-filter-query').value.trim(),
        departmentId: document.getElementById('student-filter-department').value
      }).then(function (res) {
        if (res.status !== 200) return;
        allStudents = res.body;
        tbody.innerHTML = '';
        if (!allStudents.length) {
          tbody.innerHTML = UI.emptyRow(7, 'ไม่พบนักศึกษาตามเงื่อนไข');
          UI.renderPagination(pagination, { items: [], page: 1, pages: 1, total: 0 }, function () {});
          return;
        }
        var PER = 10;
        var page = load._page || 1;
        var pages = Math.max(1, Math.ceil(allStudents.length / PER));
        if (page > pages) page = pages;
        allStudents.slice((page - 1) * PER, page * PER).forEach(function (s) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(s.username) + '</td>' +
            '<td>' + UI.esc(s.fullname) + '</td>' +
            '<td>' + (s.studentKind === 'school' ? 'นักเรียน (ปวช.)' : 'นักศึกษา (ปวส.)') + '</td>' +
            '<td>' + UI.esc(s.departmentName) + '</td>' +
            '<td>ส่งแล้ว ' + s.worksCount + ' / เผยแพร่ ' + s.publishedCount + '</td>' +
            '<td>' + (s.active
              ? '<span class="badge badge-conv-success">ใช้งานได้</span>'
              : '<span class="badge badge-convert-failed">ปิดใช้งาน</span>') +
            (s.mustChangePassword ? ' <small>(รอเปลี่ยนรหัส)</small>' : '') + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-sm student-action" data-id="' + s.id + '">จัดการ</button></td>';
          tbody.appendChild(tr);
        });
        UI.renderPagination(pagination, { page: page, pages: pages, total: allStudents.length }, function (p) {
          load._page = p;
          load();
        });
      });
    }

    document.getElementById('student-filter-form').addEventListener('submit', function (e) {
      e.preventDefault();
      load._page = 1;
      load();
    });

    /* ---------- Modal จัดการรายคน ---------- */
    tbody.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.student-action') : null;
      if (!btn) return;
      var id = parseInt(btn.getAttribute('data-id'), 10);
      activeStudent = allStudents.filter(function (s) { return s.id === id; })[0];
      if (!activeStudent) return;
      document.getElementById('modal-student-name').textContent =
        activeStudent.fullname + ' (' + activeStudent.username + ')';
      UI.formMessage(modalMsg, '');
      var toggleBtn = document.getElementById('toggle-account-btn');
      toggleBtn.textContent = activeStudent.active ? 'ปิดใช้งานบัญชี' : 'เปิดใช้งานบัญชี';
      UI.openModal('student-action-modal');
    });

    /* สร้างกล่องข้อความของ modal */
    modalMsg = document.createElement('div');
    modalMsg.className = 'form-message';
    modalMsg.hidden = true;
    var modalBody = document.querySelector('#student-action-modal .modal-body');
    if (modalBody) modalBody.insertBefore(modalMsg, modalBody.firstChild);

    document.getElementById('reset-password-btn').addEventListener('click', function () {
      if (!activeStudent) return;
      API.post('/api/admin/students/' + activeStudent.id + '/reset-password', {}).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(modalMsg, res.body.error || 'ทำรายการไม่สำเร็จ', 'error');
          return;
        }
        UI.formMessage(modalMsg,
          'ตั้งรหัสผ่านใหม่เรียบร้อย: ' + res.body.generatedPassword +
          ' — แจ้งนักศึกษาให้เข้าระบบแล้วเปลี่ยนรหัสทันที', 'success');
        load();
      });
    });

    document.getElementById('toggle-account-btn').addEventListener('click', function () {
      if (!activeStudent) return;
      API.post('/api/admin/students/' + activeStudent.id + '/toggle-active', {}).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(modalMsg, res.body.error || 'ทำรายการไม่สำเร็จ', 'error');
          return;
        }
        var toggleBtn = document.getElementById('toggle-account-btn');
        toggleBtn.textContent = res.body.active ? 'ปิดใช้งานบัญชี' : 'เปิดใช้งานบัญชี';
        UI.formMessage(modalMsg, res.body.active
          ? 'เปิดใช้งานบัญชีนี้แล้ว'
          : 'ปิดใช้งานบัญชีนี้แล้ว — นักศึกษาจะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดอีกครั้ง', 'success');
        load();
      });
    });

    document.getElementById('delete-account-btn').addEventListener('click', function () {
      if (!activeStudent) return;
      var name = activeStudent.fullname + ' (' + activeStudent.username + ')';
      if (!window.confirm('ยืนยันการลบบัญชีนักศึกษา ' + name + '?\n\nการลบถาวรไม่สามารถย้อนกลับได้')) return;
      API.del('/api/admin/students/' + activeStudent.id).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(modalMsg, res.body.error || 'ลบบัญชีไม่สำเร็จ', 'error');
          return;
        }
        UI.closeModal('student-action-modal');
        activeStudent = null;
        load._page = 1;
        load();
      });
    });

    document.getElementById('student-modal-close').addEventListener('click', function () {
      UI.closeModal('student-action-modal');
    });

    load();
  });
})();
