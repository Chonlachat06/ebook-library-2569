/* ============================================================
   pages/student-dashboard.js — หน้าหลักนักศึกษา (student/dashboard.html)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['student']).then(function (user) {
    if (!user) return;
    document.getElementById('welcome-text').textContent =
      'ยินดีต้อนรับ ' + user.fullname + ' — ' + (user.departmentName || '');

    API.get('/api/student/dashboard').then(function (res) {
      if (res.status !== 200) return;
      var d = res.body;
      document.getElementById('stat-total').textContent = d.stats.total;
      document.getElementById('stat-pending').textContent = d.stats.submitted + d.stats.returned;
      document.getElementById('stat-published').textContent = d.stats.published;

      var tbody = document.querySelector('#recent-works-table tbody');
      tbody.innerHTML = '';
      var works = d.works.slice(0, 5);
      if (!works.length) {
        tbody.innerHTML = UI.emptyRow(5, 'ยังไม่มีผลงาน — เริ่มส่งผลงานแรกของคุณได้เลย');
        return;
      }
      works.forEach(function (w) {
        var lastReview = w.reviews.length ? w.reviews[w.reviews.length - 1] : null;
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td>' + UI.esc(w.title) + '</td>' +
          '<td>' + UI.fmtDate(w.submittedAt) + '</td>' +
          '<td>' + UI.statusBadge(w.status) + '</td>' +
          '<td>' + (lastReview ? UI.esc(lastReview.comment) : '—') + '</td>' +
          '<td><a class="btn btn-outline btn-sm" href="/student/my-works.html">ดูผลงาน</a></td>';
        tbody.appendChild(tr);
      });
    });
  });
})();
