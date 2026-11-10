/* ============================================================
   pages/teacher-group-library.js — คลังของกลุ่ม (teacher/group-library.html)
   ทุกสถานะในแผนกที่อาจารย์ดูแล/มีสิทธิ์ — ปกกรมท่า=เผยแพร่ ขาว=ยังไม่สมบูรณ์
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['teacher']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('group-library-filter-form');
    var tpl = document.getElementById('group-book-card-template');
    var shelf = tpl.parentNode;
    var empty = document.getElementById('group-bookshelf-empty');
    var summary = document.getElementById('group-lib-summary');
    var pagination = document.getElementById('group-library-pagination');
    var state = { page: 1 };

    /* ลิงก์จาก dashboard: /teacher/group-library.html?departmentId=100 */
    var presetDept = new URLSearchParams(window.location.search).get('departmentId');
    if (presetDept) {
      var deptSel = document.getElementById('group-lib-department');
      deptSel.value = presetDept;
      /* ยังไม่มี option ที่ตรง — รอเติมตัวเลือกแล้วค่อยตั้งค่าอีกครั้ง */
      setTimeout(function () { deptSel.value = presetDept; }, 0);
    }

    /* เติมตัวเลือกแผนก (รวมแผนกที่ได้รับสิทธิ์ข้ามแผนก) + ปีการศึกษา */
    API.get('/api/departments').then(function (res) {
      if (res.status !== 200) return;
      var deptSel = document.getElementById('group-lib-department');
      /* แผนกที่เห็น: ดูแลโดยตรง */
      var visible = user.departmentIds.slice();
      var yearSel = document.getElementById('group-lib-year');
      ['2569', '2568', '2567'].forEach(function (y) {
        var o = document.createElement('option');
        o.value = y;
        o.textContent = y;
        yearSel.appendChild(o);
      });
      res.body.forEach(function (d) {
        if (d.level !== 'department' || visible.indexOf(d.id) === -1) return;
        var opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        deptSel.appendChild(opt);
      });
      if (presetDept) deptSel.value = presetDept;
      load();
    });

    function load() {
      var params = {
        page: state.page,
        q: document.getElementById('group-lib-query').value.trim(),
        year: document.getElementById('group-lib-year').value || 'all',
        departmentId: document.getElementById('group-lib-department').value || 'all',
        status: document.getElementById('group-lib-status').value || 'all'
      };
      API.get('/api/teacher/group-library', params).then(function (res) {
        if (res.status !== 200) return;
        var result = res.body;
        UI.qsAll('.book-card', shelf).forEach(function (el) { el.remove(); });
        result.items.forEach(function (w) {
          var node = UI.fillBookCard(tpl, w, '/library/book.html?id=');
          /* ผลงานที่ยังไม่เผยแพร่ไม่มีหน้ารายละเอียดสาธารณะ — ให้ลิงก์ชี้กลับตัวเอง */
          if (w.status !== 'published') {
            UI.qsAll('a', node).forEach(function (a) {
              a.addEventListener('click', function (e) { e.preventDefault(); });
              a.removeAttribute('href');
            });
          }
          shelf.insertBefore(node, empty);
        });
        empty.hidden = result.items.length > 0;
        UI.renderPagination(pagination, result, function (p) { state.page = p; load(); });
        summary.textContent = result.total
          ? 'พบ ' + result.total + ' ผลงาน (หน้า ' + result.page + '/' + result.pages + ') — ปกสีกรมท่า = เผยแพร่แล้ว / ปกขาว = ยังไม่สมบูรณ์'
          : 'ไม่พบผลงานตามเงื่อนไข';
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      state.page = 1;
      load();
    });

    load();
  });
})();
