/* ============================================================
   pages/teacher-students.js — จัดการนักศึกษา (teacher/students.html)
   ค้นหา + รีเซ็ตรหัสผ่าน + ปิด/เปิดบัญชี ในแผนกที่ดูแล
   หมายเหตุ: การสร้าง/ลบบัญชีเป็นสิทธิ์ของผู้ดูแลระบบเท่านั้น
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['teacher']).then(function (user) {
    if (!user) return;

    var tbody = document.querySelector('#students-table tbody');
    var pagination = document.getElementById('students-pagination');
    var modalMsg = null;
    var activeStudent = null;

    /* ---------- เติมแผนกที่ดูแลลงตัวกรอง ---------- */
    var filterDept = document.getElementById('student-filter-department');
    API.get('/api/departments').then(function (res) {
      if (res.status !== 200) return;
      res.body.forEach(function (d) {
        if (user.departmentIds.indexOf(d.id) === -1) return;
        var opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        filterDept.appendChild(opt);
      });
    });

    /* ---------- รายชื่อนักศึกษา ---------- */
    function load() {
      API.get('/api/teacher/students', {
        q: document.getElementById('student-filter-query').value.trim(),
        departmentId: document.getElementById('student-filter-department').value
      }).then(function (res) {
        if (res.status !== 200) return;
        var students = res.body;
        tbody.innerHTML = '';
        if (!students.length) {
          tbody.innerHTML = UI.emptyRow(6, 'ไม่พบนักศึกษาตามเงื่อนไข');
          UI.renderPagination(pagination, { items: [], page: 1, pages: 1, total: 0 }, function () {});
          return;
        }
        /* แบ่งหน้าฝั่งผู้ใช้ (ข้อมูลจาก API มาทั้งก้อน) */
        var PER = 10;
        var page = load._page || 1;
        var pages = Math.max(1, Math.ceil(students.length / PER));
        if (page > pages) page = pages;
        students.slice((page - 1) * PER, page * PER).forEach(function (s) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(s.username) + '</td>' +
            '<td>' + UI.esc(s.fullname) + '</td>' +
            '<td>' + UI.esc(s.departmentName) + '</td>' +
            '<td>ส่งแล้ว ' + s.worksCount + ' / เผยแพร่ ' + s.publishedCount + '</td>' +
            '<td>' + (s.active
              ? '<span class="badge badge-conv-success">ใช้งานได้</span>'
              : '<span class="badge badge-convert-failed">ปิดใช้งาน</span>') +
            (s.mustChangePassword ? ' <small>(รอเปลี่ยนรหัส)</small>' : '') + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-sm student-action" data-id="' + s.id + '">จัดการ</button></td>';
          tbody.appendChild(tr);
        });
        UI.renderPagination(pagination, { page: page, pages: pages, total: students.length }, function (p) {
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
      API.get('/api/teacher/students', {}).then(function (res) {
        if (res.status !== 200) return;
        activeStudent = res.body.filter(function (s) { return s.id === id; })[0];
        if (!activeStudent) return;
        document.getElementById('modal-student-name').textContent =
          activeStudent.fullname + ' (' + activeStudent.username + ')';
        UI.formMessage(modalMsg, '');
        var toggleBtn = document.getElementById('toggle-account-btn');
        toggleBtn.textContent = activeStudent.active ? 'ปิดใช้งานบัญชี' : 'เปิดใช้งานบัญชี';
        UI.openModal('student-action-modal');
      });
    });

    /* สร้างกล่องข้อความของ modal (HTML ไม่ได้เตรียมไว้) */
    modalMsg = document.createElement('div');
    modalMsg.className = 'form-message';
    modalMsg.hidden = true;
    var modalBody = document.querySelector('#student-action-modal .modal-body');
    if (modalBody) modalBody.insertBefore(modalMsg, modalBody.firstChild);

    document.getElementById('reset-password-btn').addEventListener('click', function () {
      if (!activeStudent) return;
      API.post('/api/teacher/students/' + activeStudent.id + '/reset-password', {}).then(function (res) {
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
      API.post('/api/teacher/students/' + activeStudent.id + '/toggle-active', {}).then(function (res) {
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

    document.getElementById('student-modal-close').addEventListener('click', function () {
      UI.closeModal('student-action-modal');
    });

    load();
  });
})();
