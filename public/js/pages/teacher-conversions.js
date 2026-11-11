/* ============================================================
   pages/teacher-conversions.js — การแปลง E-Book (teacher/conversions.html)
   ตารางผลงานอนุมัติแล้ว (สั่งแปลง) + ประวัติการแปลง + โมดัลรายละเอียด
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['teacher']).then(function (user) {
    if (!user) return;

    var approvedBody = document.querySelector('#approved-works-table tbody');
    var historyBody = document.querySelector('#conversion-history-table tbody');
    var pagination = document.getElementById('conversion-pagination');
    var state = { page: 1 };
    var activeConversion = null;

    /* ---------- ผลงานที่อนุมัติแล้ว ---------- */
    function loadApproved() {
      API.get('/api/teacher/conversions/approved').then(function (res) {
        if (res.status !== 200) return;
        var works = res.body;
        approvedBody.innerHTML = '';
        if (!works.length) {
          approvedBody.innerHTML = UI.emptyRow(6, 'ไม่มีผลงานที่รอสั่งแปลง');
          return;
        }
        works.forEach(function (w) {
          var canStart = w.status === 'approved' || w.status === 'convert_failed';
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(w.title) + '</td>' +
            '<td>' + UI.esc(w.memberNames.join(', ')) + '</td>' +
            '<td>' + UI.esc(w.departmentName) + '</td>' +
            '<td>' + (w.approvedAt ? UI.fmtDate(w.approvedAt) : '—') + '</td>' +
            '<td>' + UI.statusBadge(w.status) + '</td>' +
            '<td>' + (canStart
              ? '<button type="button" class="btn btn-primary btn-sm convert-start" data-id="' + w.id + '">สั่งแปลง E-Book</button>'
              : '<span class="field-hint">อยู่ในกระบวนการแปลง/เผยแพร่แล้ว</span>') + '</td>';
          approvedBody.appendChild(tr);
        });
      });
    }

    approvedBody.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.convert-start') : null;
      if (!btn) return;
      if (!window.confirm('ยืนยันการสั่งแปลงผลงานนี้เป็น E-Book (EPUB)?')) return;
      btn.disabled = true;
      btn.textContent = 'กำลังเริ่มงาน...';
      API.post('/api/teacher/conversions', { workId: btn.getAttribute('data-id') }).then(function (res) {
        if (res.status !== 200) {
          btn.disabled = false;
          btn.textContent = 'สั่งแปลง E-Book';
          window.alert('สั่งแปลงไม่สำเร็จ: ' + (res.body.error || ''));
          return;
        }
        loadApproved();
        loadHistory();
      });
    });

    /* ---------- ประวัติการแปลง ---------- */
    function loadHistory() {
      var params = {
        status: document.getElementById('conversion-status-filter').value || 'all',
        q: document.getElementById('conversion-query').value.trim()
      };
      API.get('/api/teacher/conversions', params).then(function (res) {
        if (res.status !== 200) return;
        var items = res.body;
        var PER = 10;
        var page = state.page;
        var pages = Math.max(1, Math.ceil(items.length / PER));
        if (page > pages) page = pages;
        historyBody.innerHTML = '';
        if (!items.length) {
          historyBody.innerHTML = UI.emptyRow(7, 'ยังไม่มีประวัติการแปลงตามเงื่อนไข');
        } else {
          items.slice((page - 1) * PER, page * PER).forEach(function (c) {
            var tr = document.createElement('tr');
            tr.innerHTML =
              '<td>#' + c.id + '</td>' +
              '<td>' + UI.esc(c.workTitle) + '</td>' +
              '<td>' + UI.convBadge(c.status) + '</td>' +
              '<td>' + (c.status === 'processing'
                ? ((c.progress || 0) + '% — ' + (c.stepsDone || 0) + '/5 ขั้น' + (c.neededOcr ? ' (OCR)' : ''))
                : ((c.stepsDone || 0) + '/5 ขั้น' + (c.neededOcr ? ' (OCR)' : ''))) + '</td>' +
              '<td>' + UI.fmtDateTime(c.startedAt) + '</td>' +
              '<td>' + (c.durationText || 'กำลังดำเนินการ...') + '</td>' +
              '<td><button type="button" class="btn btn-outline btn-sm conv-detail" data-id="' + c.id + '">ดูรายละเอียด</button></td>';
            tr.querySelector('.conv-detail').setAttribute('data-id', c.id);
            historyBody.appendChild(tr);
          });
        }
        UI.renderPagination(pagination, { page: page, pages: pages, total: items.length }, function (p) {
          state.page = p;
          loadHistory();
        });
      });
    }

    document.getElementById('conversion-filter-form').addEventListener('submit', function (e) {
      e.preventDefault();
      state.page = 1;
      loadHistory();
    });

    historyBody.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.conv-detail') : null;
      if (!btn) return;
      var id = parseInt(btn.getAttribute('data-id'), 10);
      API.get('/api/teacher/conversions/' + id).then(function (res) {
        if (res.status !== 200) return;
        fillModal(res.body);
        UI.openModal('conversion-detail-modal');
      });
    });

    function fillModal(c) {
      activeConversion = c;
      document.getElementById('conversion-work-title').textContent = c.workTitle;
      document.getElementById('conversion-detail-status').innerHTML = UI.convBadge(c.status);
      var prog = document.getElementById('conversion-detail-progress');
      prog.textContent = c.status === 'processing'
        ? ((c.progress || 0) + '% — ' + (c.stepsDone || 0) + '/5 ขั้น (กำลังแปลง...)')
        : ((c.progress || 0) + '% (' + (c.stepsDone || 0) + '/5 ขั้น)');
      document.getElementById('conversion-detail-epubcheck').textContent = c.epubcheck
        ? ('ผ่าน: ' + c.epubcheck.errors + ' errors, ' + c.epubcheck.warnings + ' warnings')
        : 'ยังไม่ได้ตรวจ';
      document.getElementById('conversion-detail-ocr').textContent = c.neededOcr ? 'ใช่ (ไฟล์สแกน)' : 'ไม่';
      document.getElementById('conversion-detail-error').textContent = c.errorMessage || '—';
      document.getElementById('conversion-log-output').textContent = c.log.join('\n');
      var retryBtn = document.getElementById('retry-conversion-btn');
      retryBtn.hidden = c.status !== 'failed';
    }

    document.getElementById('conversion-modal-close').addEventListener('click', function () {
      UI.closeModal('conversion-detail-modal');
    });

    document.getElementById('retry-conversion-btn').addEventListener('click', function () {
      if (!activeConversion) return;
      if (!window.confirm('สั่งแปลงงานนี้ใหม่อีกครั้ง?')) return;
      API.post('/api/teacher/conversions/' + activeConversion.id + '/retry', {}).then(function (res) {
        if (res.status !== 200) {
          window.alert('สั่งแปลงใหม่ไม่สำเร็จ: ' + (res.body.error || ''));
          return;
        }
        UI.closeModal('conversion-detail-modal');
        loadApproved();
        loadHistory();
      });
    });

    /* ---------- รีเฟรชอัตโนมัติเมื่อมีงานกำลังแปลง (โหมดสาธิต) ----------
       ทุก 3 วินาที: ถ้ามีงานกำลังแปลง → รีเฟรชตารางและโมดัลที่เปิดดูอยู่
       และเมื่องานเพิ่งจบ (จากมี processing → ไม่มี) → รีเฟรชอีกรอบให้เห็นผลลัพธ์สุดท้าย */
    var wasProcessing = false;
    function refreshModalIfWatching() {
      if (!activeConversion || activeConversion.status !== 'processing') return;
      API.get('/api/teacher/conversions/' + activeConversion.id).then(function (r) {
        if (r.status === 200) fillModal(r.body);
      });
    }
    function watch() {
      API.get('/api/teacher/conversions', { status: 'all' }).then(function (res) {
        if (res.status !== 200) return;
        var processing = res.body.some(function (c) { return c.status === 'processing'; });
        if (processing || wasProcessing) {
          loadApproved();
          loadHistory();
          refreshModalIfWatching();
        }
        wasProcessing = processing;
      });
    }
    setInterval(watch, 3000);

    loadApproved();
    loadHistory();
  });
})();
