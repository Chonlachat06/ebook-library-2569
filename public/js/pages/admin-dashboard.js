/* ============================================================
   pages/admin-dashboard.js — หน้าหลักผู้ดูแลระบบ (admin/dashboard.html)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    API.get('/api/admin/dashboard').then(function (res) {
      if (res.status !== 200) return;
      var d = res.body;

      document.getElementById('stat-departments').textContent = d.departments.length;
      document.getElementById('stat-teachers').textContent = d.users.teachers;
      document.getElementById('stat-students').textContent = d.users.students;
      document.getElementById('stat-works').textContent = d.works.total;
      document.getElementById('stat-published').textContent = d.works.published;

      /* สรุปรายแผนก */
      var tbody = document.querySelector('#department-summary-table tbody');
      tbody.innerHTML = '';
      d.departments.forEach(function (row) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td>' + UI.esc(row.facultyName) + '</td>' +
          '<td>' + UI.esc(row.branchName) + '</td>' +
          '<td>' + UI.esc(row.name) + '</td>' +
          '<td>' + row.teachers + '</td>' +
          '<td>' + row.students + '</td>' +
          '<td>' + row.total + '</td>' +
          '<td>' + row.published + '</td>' +
          '<td><a class="btn btn-outline btn-sm" href="/admin/permissions.html">สิทธิ์การเข้าถึง</a></td>';
        tbody.appendChild(tr);
      });

      /* สถานะระบบ */
      if (API.isDemoMode()) {
        document.getElementById('health-db').textContent = 'โหมดสาธิต — ยังไม่เชื่อม PostgreSQL (จะเชื่อมใน Phase 5)';
        document.getElementById('health-storage').textContent =
          'ข้อมูลจำลอง ' + UI.fmtBytes(d.storage.totalBytes) + ' (ไฟล์จริงจะเชื่อมใน Phase 5)';
        document.getElementById('health-converter').textContent = 'โหมดสาธิต — pdf2epubEX ผ่าน Podman (Phase 6)';
        document.getElementById('health-epubcheck').textContent = 'โหมดสาธิต — EPUBCheck 5.4.0 ติดตั้งแล้ว (Phase 0)';
        document.getElementById('health-queue').textContent =
          d.conversions.processing + ' งานกำลังแปลง / ' + d.conversions.failed + ' งานล้มเหลว';
      } else {
        document.getElementById('health-db').textContent = 'เชื่อมต่อปกติ';
        document.getElementById('health-storage').textContent = UI.fmtBytes(d.storage.totalBytes) + ' / ' + UI.fmtBytes(d.storage.quotaBytes || 0);
        document.getElementById('health-converter').textContent = 'พร้อมใช้งาน';
        document.getElementById('health-epubcheck').textContent = 'พร้อมใช้งาน';
        document.getElementById('health-queue').textContent =
          d.conversions.processing + ' งานกำลังแปลง / ' + d.conversions.failed + ' งานล้มเหลว';
      }
    });
  });
})();
