/* ============================================================
   pages/teacher-dashboard.js — หน้าหลักอาจารย์ (teacher/dashboard.html)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['teacher']).then(function (user) {
    if (!user) return;
    document.getElementById('welcome-text').textContent =
      'ยินดีต้อนรับ ' + user.fullname + ' — ภาพรวมกลุ่มที่ดูแลและงานที่รอดำเนินการ';

    API.get('/api/teacher/dashboard').then(function (res) {
      if (res.status !== 200) return;
      var d = res.body;
      document.getElementById('stat-pending-review').textContent = d.stats.pendingReview;
      document.getElementById('stat-my-students').textContent =
        d.groups.reduce(function (a, g) { return a + (g.role === 'owned' ? g.students.length : 0); }, 0);
      document.getElementById('stat-converting').textContent = d.stats.converting;
      document.getElementById('stat-convert-failed').textContent = d.stats.convertFailed;

      /* ตารางกลุ่มที่ดูแล */
      var gBody = document.querySelector('#assigned-groups-table tbody');
      gBody.innerHTML = '';
      if (!d.groups.length) {
        gBody.innerHTML = UI.emptyRow(6, 'ยังไม่ได้รับมอบหมายแผนกให้ดูแล');
      } else {
        d.groups.forEach(function (g) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(g.departmentName) + '</td>' +
            '<td>' + (g.role === 'owned' ? 'ดูแลโดยตรง' : 'ดูข้ามแผนก (View)') + '</td>' +
            '<td>' + g.students.length + '</td>' +
            '<td>' + g.pending + '</td>' +
            '<td>' + g.published + '</td>' +
            '<td><a class="btn btn-outline btn-sm" href="/teacher/group-library.html?departmentId=' + g.departmentId + '">ดูคลังกลุ่ม</a></td>';
          gBody.appendChild(tr);
        });
      }

      /* ตารางผลงานรอตรวจล่าสุด */
      var pBody = document.querySelector('#pending-works-table tbody');
      pBody.innerHTML = '';
      var pending = d.pending.slice(0, 8);
      if (!pending.length) {
        pBody.innerHTML = UI.emptyRow(6, 'ไม่มีผลงานรอตรวจ');
      } else {
        pending.forEach(function (w) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(w.title) + '</td>' +
            '<td>' + UI.esc(w.memberNames.join(', ')) + '</td>' +
            '<td>' + UI.esc(w.departmentName) + '</td>' +
            '<td>' + UI.fmtDate(w.submittedAt) + '</td>' +
            '<td>รอบที่ ' + w.currentRound + '</td>' +
            '<td><a class="btn btn-primary btn-sm" href="/teacher/review.html">ตรวจทันที</a></td>';
          pBody.appendChild(tr);
        });
      }
    });
  });
})();
