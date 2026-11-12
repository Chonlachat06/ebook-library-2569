/* ============================================================
   pages/admin-teachers.js — บัญชีอาจารย์ (admin/teachers.html)
   สร้างบัญชี + มอบหมายแผนก + รีเซ็ตรหัสผ่าน/ปิดบัญชี
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('create-teacher-form');
    var msg = document.getElementById('create-teacher-message');
    var tbody = document.querySelector('#teachers-table tbody');
    var pagination = document.getElementById('teachers-pagination');
    var modalBody = document.querySelector('#teacher-modal .modal-body');
    var activeTeacher = null;
    var modalMsg = null;

    /* สร้างกล่องข้อความของ modal */
    modalMsg = document.createElement('div');
    modalMsg.className = 'form-message';
    modalMsg.hidden = true;
    if (modalBody) modalBody.insertBefore(modalMsg, modalBody.firstChild);

    /* ---------- เติมแผนกทั้งหมดลง checkbox-group ---------- */
    var allDepartments = [];
    API.get('/api/departments').then(function (res) {
      if (res.status !== 200) return;
      allDepartments = res.body.filter(function (d) { return d.level === 'department'; });
      var group = document.getElementById('teacher-departments-group');
      allDepartments.forEach(function (d) {
        var label = document.createElement('label');
        label.className = 'checkbox-option';
        label.innerHTML =
          '<input type="checkbox" name="departmentIds" value="' + d.id + '"> ' + UI.esc(d.name);
        group.appendChild(label);
      });
      /* ตัวกรองแผนกของตาราง */
      var filterSel = document.getElementById('teacher-filter-department');
      allDepartments.forEach(function (d) {
        var opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        filterSel.appendChild(opt);
      });
    });

    /* สุ่มรหัสผ่าน */
    document.getElementById('generate-teacher-password-btn').addEventListener('click', function () {
      var chars = 'abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKMNPQRSTUVWXYZ';
      var pwd = '';
      for (var i = 0; i < 8; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length));
      document.getElementById('teacher-temp-password').value = pwd;
    });

    /* ---------- สร้างบัญชีอาจารย์ ---------- */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');
      var username = document.getElementById('teacher-username');
      var fullname = document.getElementById('teacher-fullname');
      var email = document.getElementById('teacher-email');
      var pwd = document.getElementById('teacher-temp-password');
      var deptIds = UI.qsAll('input[name="departmentIds"]:checked', form).map(function (i) { return i.value; });
      var deptErr = document.getElementById('teacher-depts-error');

      var ok = true;
      ok = Validation.checkRequired(username, 'รหัสผู้ใช้') && ok;
      if (ok && !/^[a-zA-Z0-9._-]{3,50}$/.test(username.value.trim())) {
        Validation.fieldError(username, 'รหัสผู้ใช้ต้องเป็นภาษาอังกฤษ ตัวเลข จุด และขีดล่างเท่านั้น (3-50 ตัว)');
        ok = false;
      }
      ok = Validation.checkRequired(fullname, 'ชื่อ-นามสกุล') && ok;
      ok = Validation.checkEmail(email, 'อีเมล ') && ok;
      ok = Validation.checkRequired(pwd, 'รหัสผ่านชั่วคราว') && ok;
      if (!deptIds.length) {
        deptErr.textContent = 'กรุณาเลือกแผนกที่อาจารย์ดูแลอย่างน้อย 1 แผนก';
        deptErr.hidden = false;
        ok = false;
      } else {
        deptErr.hidden = true;
      }
      if (!ok) return;

      API.post('/api/admin/teachers', {
        username: username.value.trim(),
        fullname: fullname.value.trim(),
        email: email.value.trim(),
        password: pwd.value,
        departmentIds: deptIds
      }).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(msg, 'สร้างบัญชีไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        var t = res.body;
        UI.formMessage(msg,
          'สร้างบัญชีอาจารย์เรียบร้อย — รหัสผู้ใช้: ' + t.username +
          ' รหัสผ่านชั่วคราว: ' + t.generatedPassword, 'success');
        form.reset();
        load();
      });
    });

    /* ---------- ตารางรายชื่ออาจารย์ ---------- */
    function load() {
      API.get('/api/admin/teachers').then(function (res) {
        if (res.status !== 200) return;
        var teachers = res.body;
        var q = document.getElementById('teacher-filter-query').value.trim();
        var fDept = document.getElementById('teacher-filter-department').value;
        var list = teachers.filter(function (t) {
          if (q && t.fullname.indexOf(q) === -1 && t.username.indexOf(q) === -1) return false;
          if (fDept && t.departmentIds.indexOf(parseInt(fDept, 10)) === -1) return false;
          return true;
        });
        tbody.innerHTML = '';
        if (!list.length) {
          tbody.innerHTML = UI.emptyRow(6, 'ไม่พบอาจารย์ตามเงื่อนไข');
        } else {
          list.forEach(function (t) {
            var tr = document.createElement('tr');
            tr.innerHTML =
              '<td>' + UI.esc(t.username) + '</td>' +
              '<td>' + UI.esc(t.fullname) + '</td>' +
              '<td>' + UI.esc(t.email || '—') + '</td>' +
              '<td>' + UI.esc(t.departmentNames.join(', ')) + '</td>' +
              '<td>' + (t.active
                ? '<span class="badge badge-conv-success">ใช้งานได้</span>'
                : '<span class="badge badge-convert-failed">ปิดใช้งาน</span>') + '</td>' +
              '<td><button type="button" class="btn btn-outline btn-sm teacher-action" data-id="' + t.id + '">จัดการ</button></td>';
            tbody.appendChild(tr);
          });
        }
        UI.renderPagination(pagination, { page: 1, pages: Math.max(1, Math.ceil(list.length / 10)), total: list.length }, function () {});
      });
    }

    document.getElementById('teacher-filter-form').addEventListener('submit', function (e) {
      e.preventDefault();
      load();
    });

    /* ---------- Modal จัดการอาจารย์ ---------- */
    tbody.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.teacher-action') : null;
      if (!btn) return;
      var id = parseInt(btn.getAttribute('data-id'), 10);
      API.get('/api/admin/teachers').then(function (res) {
        if (res.status !== 200) return;
        activeTeacher = res.body.filter(function (t) { return t.id === id; })[0];
        if (!activeTeacher) return;
        document.getElementById('modal-teacher-name').textContent =
          activeTeacher.fullname + ' (' + activeTeacher.username + ')';
        /* checkbox แผนกใน modal */
        var box = document.getElementById('teacher-modal-departments');
        box.innerHTML = '';
        allDepartments.forEach(function (d) {
          var label = document.createElement('label');
          label.className = 'checkbox-option';
          label.innerHTML =
            '<input type="checkbox" name="modalDeptIds" value="' + d.id + '"' +
            (activeTeacher.departmentIds.indexOf(d.id) !== -1 ? ' checked' : '') + '> ' + UI.esc(d.name);
          box.appendChild(label);
        });
        var toggleBtn = document.getElementById('toggle-teacher-account-btn');
        toggleBtn.textContent = activeTeacher.active ? 'ปิดใช้งานบัญชี' : 'เปิดใช้งานบัญชี';
        UI.formMessage(modalMsg, '');
        UI.openModal('teacher-modal');
      });
    });

    document.getElementById('teacher-modal-close').addEventListener('click', function () {
      UI.closeModal('teacher-modal');
    });

    /* บันทึกแผนกที่ดูแล */
    document.getElementById('assign-departments-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!activeTeacher) return;
      var ids = UI.qsAll('input[name="modalDeptIds"]:checked').map(function (i) { return i.value; });
      if (!ids.length) {
        UI.formMessage(modalMsg, 'อาจารย์ต้องดูแลแผนกอย่างน้อย 1 แผนก', 'error');
        return;
      }
      API.post('/api/admin/teachers/' + activeTeacher.id + '/departments', { departmentIds: ids })
        .then(function (res) {
          if (res.status !== 200) {
            UI.formMessage(modalMsg, res.body.error || 'บันทึกไม่สำเร็จ', 'error');
            return;
          }
          UI.formMessage(modalMsg, 'บันทึกแผนกที่ดูแลเรียบร้อย', 'success');
          load();
        });
    });

    document.getElementById('reset-teacher-password-btn').addEventListener('click', function () {
      if (!activeTeacher) return;
      if (!window.confirm('ยืนยันการตั้งรหัสผ่านใหม่ให้อาจารย์ ' + activeTeacher.fullname + '?')) return;
      API.post('/api/admin/teachers/' + activeTeacher.id + '/reset-password', {}).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(modalMsg, res.body.error || 'ทำรายการไม่สำเร็จ', 'error');
          return;
        }
        UI.formMessage(modalMsg, 'รหัสผ่านใหม่: ' + res.body.generatedPassword + ' (อาจารย์ต้องเปลี่ยนเองเมื่อเข้าครั้งแรก)', 'success');
      });
    });

    document.getElementById('toggle-teacher-account-btn').addEventListener('click', function () {
      if (!activeTeacher) return;
      API.post('/api/admin/teachers/' + activeTeacher.id + '/toggle-active', {}).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(modalMsg, res.body.error || 'ทำรายการไม่สำเร็จ', 'error');
          return;
        }
        var toggleBtn = document.getElementById('toggle-teacher-account-btn');
        toggleBtn.textContent = res.body.active ? 'ปิดใช้งานบัญชี' : 'เปิดใช้งานบัญชี';
        UI.formMessage(modalMsg, res.body.active ? 'เปิดใช้งานบัญชีแล้ว' : 'ปิดใช้งานบัญชีแล้ว', 'success');
        load();
      });
    });

    document.getElementById('delete-teacher-account-btn').addEventListener('click', function () {
      if (!activeTeacher) return;
      var name = activeTeacher.fullname + ' (' + activeTeacher.username + ')';
      if (!window.confirm('ยืนยันการลบบัญชีอาจารย์ ' + name + '?\n\nการลบถาวรไม่สามารถย้อนกลับได้')) return;
      API.del('/api/admin/teachers/' + activeTeacher.id).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(modalMsg, res.body.error || 'ลบบัญชีไม่สำเร็จ', 'error');
          return;
        }
        UI.closeModal('teacher-modal');
        activeTeacher = null;
        load();
      });
    });

    load();
  });
})();
