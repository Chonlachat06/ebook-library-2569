/* ============================================================
   pages/admin-audit-logs.js — บันทึกการใช้งาน (admin/audit-logs.html)
   ตัวกรองกิจกรรม/ผู้ใช้/ช่วงวันที่ + ส่งออก CSV (UTF-8 BOM)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var tbody = document.querySelector('#audit-log-table tbody');
    var pagination = document.getElementById('audit-pagination');
    var state = { page: 1 };

    /* ---------- เติมรายชื่อผู้ใช้ลงตัวกรอง ---------- */
    API.get('/api/admin/users').then(function (res) {
      if (res.status !== 200) return;
      var sel = document.getElementById('audit-user');
      var ROLE_LABEL = { student: 'นักศึกษา', teacher: 'อาจารย์', admin: 'ผู้ดูแลระบบ' };
      res.body.slice().sort(function (a, b) {
        return String(a.fullname).localeCompare(String(b.fullname), 'th');
      }).forEach(function (u) {
        var opt = document.createElement('option');
        opt.value = u.id;
        opt.textContent = u.fullname + ' (' + (ROLE_LABEL[u.role] || u.role) + ')';
        sel.appendChild(opt);
      });
    });

    /* ---------- พารามิเตอร์ตัวกรองปัจจุบัน ---------- */
    function filterParams() {
      return {
        action: document.getElementById('audit-action').value || 'all',
        userId: document.getElementById('audit-user').value || '',
        from: document.getElementById('audit-from').value || '',
        to: document.getElementById('audit-to').value || ''
      };
    }

    function load() {
      var params = filterParams();
      params.page = state.page;
      API.get('/api/admin/logs', params).then(function (res) {
        if (res.status !== 200) return;
        var result = res.body;
        tbody.innerHTML = '';
        if (!result.items.length) {
          tbody.innerHTML = UI.emptyRow(6, 'ไม่พบบันทึกตามเงื่อนไขที่เลือก');
        } else {
          result.items.forEach(function (l) {
            var tr = document.createElement('tr');
            tr.className = 'log-row';
            tr.setAttribute('data-id', l.id);
            tr.style.cursor = 'pointer';
            tr.innerHTML =
              '<td>' + UI.fmtDateTime(l.ts) + '</td>' +
              '<td>' + UI.esc(l.userName) + '</td>' +
              '<td>' + (l.userRole ? UI.roleBadge(l.userRole) : '—') + '</td>' +
              '<td>' + UI.esc(l.actionLabel) + '</td>' +
              '<td>' + UI.esc(l.detail) + '</td>' +
              '<td>' + UI.esc(l.ip || '—') + '</td>';
            tbody.appendChild(tr);
          });
        }
        UI.renderPagination(pagination, result, function (p) { state.page = p; load(); });
      });
    }

    document.getElementById('audit-filter-form').addEventListener('submit', function (e) {
      e.preventDefault();
      state.page = 1;
      load();
    });

    /* ---------- คลิกแถว = แสดงรายละเอียดเต็ม ---------- */
    tbody.addEventListener('click', function (e) {
      var tr = e.target.closest ? e.target.closest('.log-row') : null;
      if (!tr) return;
      var id = parseInt(tr.getAttribute('data-id'), 10);
      var params = filterParams();
      params.page = 1;
      params.perPage = 10000; /* ดึงทั้งหมดเพื่อหาบันทึกที่คลิก */
      API.get('/api/admin/logs', params).then(function (res) {
        if (res.status !== 200) return;
        var log = res.body.items.filter(function (l) { return l.id === id; })[0];
        if (!log) return;
        document.getElementById('log-detail-section').hidden = false;
        document.getElementById('log-detail-content').textContent =
          'บันทึก #' + log.id + '\n' +
          'เวลา        : ' + log.ts + '\n' +
          'ผู้ใช้        : ' + log.userName + '\n' +
          'กิจกรรม      : ' + log.action + ' (' + log.actionLabel + ')\n' +
          'รายละเอียด   : ' + log.detail + '\n' +
          'IP          : ' + (log.ip || '—');
        document.getElementById('log-detail-section').scrollIntoView({ behavior: 'smooth' });
      });
    });

    /* ---------- ส่งออก CSV ---------- */
    document.getElementById('export-audit-csv-btn').addEventListener('click', function () {
      var btn = this;
      btn.disabled = true;
      btn.textContent = 'กำลังเตรียมไฟล์...';
      var params = filterParams();
      params.page = 1;
      params.perPage = 10000;
      API.get('/api/admin/logs', params).then(function (res) {
        btn.disabled = false;
        btn.textContent = 'ส่งออก CSV';
        if (res.status !== 200) return;
        var rows = res.body.items;
        if (!rows.length) {
          window.alert('ไม่มีบันทึกตามเงื่อนไขที่เลือก จึงไม่สร้างไฟล์ CSV');
          return;
        }
        /* ใส่ BOM เพื่อให้ Excel เปิดภาษาไทยถูกต้อง */
        var lines = ['\uFEFFเวลา,ผู้ใช้,บทบาท,กิจกรรม,รายละเอียด,IP'];
        rows.forEach(function (l) {
          var ROLE_LABEL = { student: 'นักศึกษา', teacher: 'อาจารย์', admin: 'ผู้ดูแลระบบ' };
          lines.push(csv(l.ts) + ',' + csv(l.userName) + ',' +
            csv(ROLE_LABEL[l.userRole] || '') + ',' + csv(l.actionLabel) + ',' +
            csv(l.detail) + ',' + csv(l.ip || ''));
        });
        function csv(v) {
          return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"';
        }
        var blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'audit-log-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
      });
    });

    load();
  });
})();
