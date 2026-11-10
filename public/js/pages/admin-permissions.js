/* ============================================================
   pages/admin-permissions.js — สิทธิ์การเข้าถึงข้ามแผนก (admin/permissions.html)
   ให้/เพิกถอนสิทธิ์อาจารย์เข้าถึงแผนกอื่น (View / Review)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('grant-access-form');
    var msg = document.getElementById('grant-access-message');
    var tbody = document.querySelector('#access-list-table tbody');
    var pagination = document.getElementById('access-pagination');
    var teacherSel = document.getElementById('grant-teacher');
    var deptSel = document.getElementById('grant-department');
    var reason = document.getElementById('grant-reason');
    var state = { page: 1 };
    var teachers = [];
    var departments = [];
    var revokeTarget = null;

    var LEVEL_LABEL = {
      view: 'ดูได้อย่างเดียว (View)',
      review: 'ตรวจผลงานได้ (Review)'
    };

    /* ---------- เติมตัวเลือกอาจารย์ + แผนก ---------- */
    API.get('/api/admin/teachers').then(function (res) {
      if (res.status !== 200) return;
      teachers = res.body;
      teachers.forEach(function (t) {
        var opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = t.fullname + ' (' + t.username + ') — ดูแล: ' + t.departmentNames.join(', ');
        teacherSel.appendChild(opt);
      });
    });
    API.get('/api/departments').then(function (res) {
      if (res.status !== 200) return;
      departments = res.body.filter(function (d) { return d.level === 'department'; });
      departments.forEach(function (d) {
        var opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        deptSel.appendChild(opt);
      });
    });

    /* ---------- ฟอร์มให้สิทธิ์ ---------- */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');

      if (!teacherSel.value) {
        Validation.fieldError(teacherSel, 'กรุณาเลือกอาจารย์');
        return;
      }
      if (!deptSel.value) {
        Validation.fieldError(deptSel, 'กรุณาเลือกแผนกที่จะให้สิทธิ์เข้าถึง');
        return;
      }
      var levelInput = form.querySelector('input[name="accessLevel"]:checked');
      if (!levelInput) {
        UI.formMessage(msg, 'กรุณาเลือกระดับสิทธิ์ (View หรือ Review)', 'error');
        return;
      }
      if (!reason.value.trim()) {
        Validation.fieldError(reason, 'กรุณาระบุเหตุผลการให้สิทธิ์ (จะบันทึกใน Audit Log)');
        return;
      }

      var btn = document.getElementById('grant-access-btn');
      btn.disabled = true;
      btn.textContent = 'กำลังบันทึก...';
      API.post('/api/admin/grants', {
        userId: teacherSel.value,
        departmentId: deptSel.value,
        level: levelInput.value,
        reason: reason.value.trim()
      }).then(function (res) {
        btn.disabled = false;
        btn.textContent = 'ให้สิทธิ์';
        if (res.status !== 200) {
          UI.formMessage(msg, 'ให้สิทธิ์ไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        var t = teachers.filter(function (x) { return String(x.id) === String(teacherSel.value); })[0];
        var d = departments.filter(function (x) { return String(x.id) === String(deptSel.value); })[0];
        UI.formMessage(msg,
          'ให้สิทธิ์ ' + (t ? t.fullname : 'อาจารย์') + ' เข้าถึง' + (d ? d.name : 'แผนก') +
          ' เรียบร้อย (' + LEVEL_LABEL[levelInput.value] + ')', 'success');
        form.reset();
        state.page = 1;
        load();
      });
    });

    /* ---------- ตารางสิทธิ์ทั้งหมด ---------- */
    function load() {
      API.get('/api/admin/grants').then(function (res) {
        if (res.status !== 200) return;
        var grants = res.body;
        var q = document.getElementById('access-filter-query').value.trim();
        var list = grants.filter(function (g) {
          if (!q) return true;
          return contains(g.teacherName, q) || contains(g.departmentName, q);
        });
        function contains(text, q2) {
          return String(text || '').toLowerCase().indexOf(String(q2).toLowerCase()) !== -1;
        }

        tbody.innerHTML = '';
        if (!list.length) {
          tbody.innerHTML = UI.emptyRow(7, 'ยังไม่มีสิทธิ์ข้ามแผนกใด');
        } else {
          var PER = 10;
          var page = state.page;
          var pages = Math.max(1, Math.ceil(list.length / PER));
          if (page > pages) page = pages;
          list.slice((page - 1) * PER, page * PER).forEach(function (g) {
            var tr = document.createElement('tr');
            tr.innerHTML =
              '<td>' + UI.esc(g.teacherName) + '<br><small>' + UI.esc(g.teacherUsername) + '</small></td>' +
              '<td>' + UI.esc(g.departmentName) + '</td>' +
              '<td>' + UI.esc(LEVEL_LABEL[g.level] || g.level) + '</td>' +
              '<td>' + UI.esc(g.reason || '—') + '</td>' +
              '<td>' + UI.esc(g.grantedByName) + '</td>' +
              '<td>' + UI.fmtDate(g.createdAt) + '</td>' +
              '<td><button type="button" class="btn btn-danger btn-sm revoke-btn" data-id="' + g.id + '">เพิกถอน</button></td>';
            tbody.appendChild(tr);
          });
          UI.renderPagination(pagination, { page: page, pages: pages, total: list.length }, function (p) {
            state.page = p;
            load();
          });
        }
      });
    }

    document.getElementById('access-filter-form').addEventListener('submit', function (e) {
      e.preventDefault();
      state.page = 1;
      load();
    });

    /* ---------- Modal เพิกถอนสิทธิ์ ---------- */
    tbody.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.revoke-btn') : null;
      if (!btn) return;
      var id = parseInt(btn.getAttribute('data-id'), 10);
      API.get('/api/admin/grants').then(function (res) {
        if (res.status !== 200) return;
        revokeTarget = res.body.filter(function (g) { return g.id === id; })[0];
        if (!revokeTarget) return;
        document.getElementById('revoke-confirm-text').innerHTML =
          'เพิกถอนสิทธิ์ <strong>' + UI.esc(revokeTarget.teacherName) + '</strong> ' +
          'ในการเข้าถึง <strong>' + UI.esc(revokeTarget.departmentName) + '</strong> (' +
          UI.esc(LEVEL_LABEL[revokeTarget.level] || revokeTarget.level) + ') ใช่หรือไม่?<br>' +
          '<small>อาจารย์จะเห็นผลงานแผนกนี้ไม่ได้ทันที</small>';
        UI.openModal('revoke-confirm-modal');
      });
    });

    document.getElementById('revoke-modal-close').addEventListener('click', function () {
      UI.closeModal('revoke-confirm-modal');
    });
    document.getElementById('revoke-cancel-btn').addEventListener('click', function () {
      UI.closeModal('revoke-confirm-modal');
    });
    document.getElementById('revoke-confirm-btn').addEventListener('click', function () {
      if (!revokeTarget) return;
      API.del('/api/admin/grants/' + revokeTarget.id).then(function (res) {
        if (res.status !== 200) {
          window.alert('เพิกถอนไม่สำเร็จ: ' + (res.body.error || ''));
          return;
        }
        UI.closeModal('revoke-confirm-modal');
        revokeTarget = null;
        load();
      });
    });

    load();
  });
})();
