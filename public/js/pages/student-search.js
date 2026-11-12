/* ============================================================
   pages/student-search.js — ค้นหาระบบคลังเอกสาร (student/search.html)
   ค้นเฉพาะผลงานที่เผยแพร่แล้ว (สาธารณะภายในสถานศึกษา)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['student', 'teacher', 'admin']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('student-search-form');
    var summary = document.getElementById('search-summary');
    var tbody = document.querySelector('#results-table tbody');
    var pagination = document.getElementById('search-pagination');
    var state = { page: 1 };

    /* เติมตัวเลือกแผนก + ปีการศึกษา */
    API.get('/api/departments').then(function (res) {
      if (res.status !== 200) return;
      var deptSel = document.getElementById('search-department');
      res.body.filter(function (d) { return d.level === 'department'; }).forEach(function (d) {
        var opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        deptSel.appendChild(opt);
      });
      var yearSel = document.getElementById('search-year');
      ['2569', '2568', '2567'].forEach(function (y) {
        var o = document.createElement('option');
        o.value = y;
        o.textContent = y;
        yearSel.appendChild(o);
      });
    });

    function load() {
      var params = {
        page: state.page,
        q: document.getElementById('q').value.trim(),
        year: document.getElementById('search-year').value,
        departmentId: document.getElementById('search-department').value,
        docType: document.getElementById('search-type').value
      };
      if (params.year === '') params.year = 'all';
      API.get('/api/search', params).then(function (res) {
        if (res.status !== 200) return;
        var result = res.body;
        tbody.innerHTML = '';
        if (!result.items.length) {
          tbody.innerHTML = UI.emptyRow(6, 'ไม่พบผลงานที่เผยแพร่แล้วตรงกับเงื่อนไขนี้');
        } else {
          result.items.forEach(function (w) {
            var tr = document.createElement('tr');
            tr.innerHTML =
              '<td>' + UI.esc(w.title) + '</td>' +
              '<td>' + UI.esc(w.memberNames.join(', ')) + '</td>' +
              '<td>' + UI.esc(w.departmentName) + '</td>' +
              '<td>' + UI.esc(w.academicYear) + '</td>' +
              '<td>' + UI.esc(w.docType === 'research' ? 'งานวิจัย' : 'โครงงาน') + '</td>' +
              '<td><a class="btn btn-outline btn-sm" href="/library/book.html?id=' + w.id + '">ดูรายละเอียด</a></td>';
            tbody.appendChild(tr);
          });
        }
        UI.toggleEmpty('results-empty', result.items.length === 0 && result.total === 0);
        UI.renderPagination(pagination, result, function (p) { state.page = p; load(); });
        summary.textContent = result.total
          ? 'พบ ' + result.total + ' เรื่อง (หน้า ' + result.page + '/' + result.pages + ')'
          : 'ไม่พบผลลัพธ์';
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      state.page = 1;
      load();
    });
    document.getElementById('search-reset-btn').addEventListener('click', function () {
      form.reset();
      state.page = 1;
      load();
    });

    load();
  });
})();
