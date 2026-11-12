/* ============================================================
   pages/pdf-library.js — คลังไฟล์ PDF ต้นฉบับ (library/pdf.html)
   ------------------------------------------------------------
   - แสดงเฉพาะผลงานที่เผยแพร่แล้วและมีไฟล์ PDF จริง
   - ค้นหา / กรองปีการศึกษา / กรองแผนก / แบ่งหน้า (ผ่าน /api/library/pdfs)
   - เปิดอ่านด้วยตัวอ่าน PDF ของเบราว์เซอร์ (?inline=1) หรือดาวน์โหลด
   ============================================================ */
(function () {
  'use strict';

  var state = { page: 1 };
  var form = document.getElementById('pdf-search-form');
  var tpl = document.getElementById('pdf-item-template');
  var list = document.getElementById('pdf-list');
  var empty = document.getElementById('pdf-empty');
  var summary = document.getElementById('pdf-search-summary');
  var pagination = document.getElementById('pdf-pagination');
  var yearSel = document.getElementById('pdf-filter-year');
  var deptSel = document.getElementById('pdf-filter-department');
  var knownYears = {};

  /* ---------- เติมตัวเลือกจาก URL (ลิงก์ที่แชร์ต่อได้) ---------- */
  var initial = new URLSearchParams(window.location.search);
  if (initial.get('q')) document.getElementById('pdf-search-query').value = initial.get('q');
  if (initial.get('year')) {
    addYearOption(initial.get('year'));
    yearSel.value = initial.get('year');
  }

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
    /* เรียงปีใหม่สุดก่อน โดยคงตัวเลือกที่กำลังเลือกอยู่ */
    var current = yearSel.value;
    var opts = Array.prototype.slice.call(yearSel.querySelectorAll('option[value]:not([value=""])'));
    opts.sort(function (a, b) { return Number(b.value) - Number(a.value); });
    opts.forEach(function (o) { yearSel.appendChild(o); });
    yearSel.value = current;
  }

  /* ---------- เติมตัวเลือกแผนก ---------- */
  API.get('/api/departments').then(function (res) {
    if (res.status !== 200) return;
    res.body.filter(function (d) { return d.level === 'department'; }).forEach(function (d) {
      var opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = d.name;
      deptSel.appendChild(opt);
    });
    var wanted = initial.get('departmentId') || initial.get('department');
    if (wanted) deptSel.value = wanted;
  });

  /* ---------- สร้างรายการหนึ่งแถว ---------- */
  function fillItem(w) {
    var node = tpl.content.firstElementChild.cloneNode(true);
    var titleLink = node.querySelector('.pdf-item-title a');
    titleLink.textContent = w.title || 'ไม่มีชื่อเรื่อง';
    titleLink.href = '/library/book.html?id=' + encodeURIComponent(w.id);

    node.querySelector('.pdf-item-authors').textContent =
      (w.memberNames || []).join(', ') || '—';

    var meta = [
      w.departmentName || '—',
      'ปีการศึกษา ' + (w.academicYear || '—'),
      w.docType === 'research' ? 'งานวิจัย' : 'โครงงาน'
    ];
    if (w.file && w.file.sizeBytes) meta.push(UI.fmtBytes(w.file.sizeBytes));
    if (w.publishedAt) meta.push('เผยแพร่ ' + UI.fmtDate(w.publishedAt));
    node.querySelector('.pdf-item-meta').textContent = meta.join(' · ');

    node.querySelector('.pdf-item-pages').textContent =
      w.pages ? w.pages + ' หน้า' : '';

    var openHref = '/api/library/' + w.id + '/pdf?inline=1';
    node.querySelector('.pdf-open').href = openHref;
    node.querySelector('.pdf-download').href = '/api/library/' + w.id + '/pdf';
    node.querySelector('.pdf-download').setAttribute('download',
      (w.file && w.file.fileName) || ('book-' + w.id + '.pdf'));
    return node;
  }

  /* ---------- โหลดรายการ ---------- */
  function load() {
    var params = {
      page: state.page,
      q: document.getElementById('pdf-search-query').value.trim(),
      year: yearSel.value,
      departmentId: deptSel.value
    };

    list.innerHTML = '<li class="empty-state">กำลังโหลดรายการไฟล์ PDF…</li>';
    empty.hidden = true;

    API.get('/api/library/pdfs', params).then(function (res) {
      if (res.status !== 200) throw new Error('โหลดคลัง PDF ไม่สำเร็จ');
      var result = res.body;
      list.innerHTML = '';

      if (!result.items.length) {
        list.hidden = true;
        empty.hidden = false;
        summary.textContent = 'ไม่พบไฟล์ PDF ที่ตรงกับเงื่อนไข';
      } else {
        list.hidden = false;
        result.items.forEach(function (w) { list.appendChild(fillItem(w)); });
        collectYears(result.items);
        summary.textContent =
          'พบไฟล์ PDF ที่เผยแพร่แล้ว ' + result.total + ' เรื่อง (หน้า ' +
          result.page + '/' + result.pages + ')';
      }

      UI.renderPagination(pagination, result, function (p) {
        state.page = p;
        load();
        var top = document.getElementById('pdf-heading');
        if (top && top.scrollIntoView) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }).catch(function () {
      list.hidden = false;
      list.innerHTML = '<li class="empty-state">โหลดรายการไฟล์ PDF ไม่สำเร็จ — กรุณารีเฟรชหน้านี้อีกครั้ง</li>';
      empty.hidden = true;
      summary.textContent = '';
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    state.page = 1;
    load();
  });

  document.getElementById('pdf-reset-filters').addEventListener('click', function () {
    form.reset();
    state.page = 1;
    load();
  });

  load();
})();
