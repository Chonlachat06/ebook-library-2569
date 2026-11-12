/* ============================================================
   pages/library.js — ชั้นหนังสือคลังสาธารณะ (library/index.html)
   แสดงเฉพาะผลงานสถานะ "เผยแพร่แล้ว" + ค้นหา/กรอง + แบ่งหน้า
   ============================================================ */
(function () {
  'use strict';

  var state = { page: 1 };
  var form = document.getElementById('library-search-form');
  var tpl = document.getElementById('book-card-template');
  var shelf = document.getElementById('bookshelf');
  var empty = document.getElementById('bookshelf-empty');
  var summary = document.getElementById('search-summary');
  var pagination = document.getElementById('library-pagination');
  var yearSel = document.getElementById('filter-year');
  var deptSel = document.getElementById('filter-department');
  var knownYears = {};

  function addYearOption(year) {
    year = String(year || '').trim();
    if (!year || knownYears[year]) return;
    knownYears[year] = true;
    var opt = document.createElement('option');
    opt.value = year;
    opt.textContent = 'ปีการศึกษา ' + year;
    yearSel.appendChild(opt);
  }

  function collectYears(items) {
    items.forEach(function (w) { addYearOption(w.academicYear); });
    var current = yearSel.value;
    var opts = Array.prototype.slice.call(yearSel.querySelectorAll('option[value]:not([value=""])'));
    opts.sort(function (a, b) { return Number(b.value) - Number(a.value); });
    opts.forEach(function (o) { yearSel.appendChild(o); });
    yearSel.value = current;
  }

  /* เติมตัวเลือกแผนกลงตัวกรอง */
  API.get('/api/departments').then(function (res) {
    if (res.status !== 200) return;
    res.body.filter(function (d) { return d.level === 'department'; }).forEach(function (d) {
      var opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = d.name;
      deptSel.appendChild(opt);
    });
  });

  function load() {
    var params = {
      page: state.page,
      q: document.getElementById('search-query').value.trim(),
      year: yearSel.value,
      departmentId: deptSel.value
    };
    API.get('/api/library', params).then(function (res) {
      if (res.status !== 200) return;
      var result = res.body;
      shelf.innerHTML = '';
      result.items.forEach(function (w) {
        shelf.appendChild(UI.fillBookCard(tpl, w, '/library/book.html?id='));
      });
      collectYears(result.items);
      UI.toggleEmpty('bookshelf-empty', result.items.length === 0);
      UI.renderPagination(pagination, result, function (p) {
        state.page = p;
        load();
      });
      summary.textContent = result.total
        ? 'พบผลงานที่เผยแพร่แล้ว ' + result.total + ' เรื่อง (หน้า ' + result.page + '/' + result.pages + ')'
        : 'ไม่พบผลงานที่ตรงกับเงื่อนไข';
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    state.page = 1;
    load();
  });

  document.getElementById('reset-filters').addEventListener('click', function () {
    form.reset();
    state.page = 1;
    load();
  });

  load();
})();
