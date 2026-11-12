/* ============================================================
   pages/teacher-review.js — ตรวจผลงาน (teacher/review.html)
   คิวผลงาน + โมดัลตรวจ (ข้อมูลผลงาน/ผลตรวจไฟล์/ตัดสิน)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['teacher']).then(function (user) {
    if (!user) return;

    var tbody = document.querySelector('#review-queue-table tbody');
    var pagination = document.getElementById('review-pagination');
    var state = { page: 1 };
    var activeWork = null;
    var decision = null;

    /* เติมตัวเลือกแผนกที่ดูแล */
    API.get('/api/departments').then(function (res) {
      if (res.status !== 200) return;
      var sel = document.getElementById('review-department-filter');
      res.body.forEach(function (d) {
        if (user.departmentIds.indexOf(d.id) === -1) return;
        var opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        sel.appendChild(opt);
      });
    });

    function statusParam() {
      var v = document.getElementById('review-status-filter').value;
      return v || 'all';
    }

    function load() {
      var params = {
        page: state.page,
        status: statusParam(),
        departmentId: document.getElementById('review-department-filter').value || 'all',
        q: document.getElementById('review-query').value.trim()
      };
      API.get('/api/teacher/group-library', params).then(function (res) {
        if (res.status !== 200) return;
        var result = res.body;
        tbody.innerHTML = '';
        if (!result.items.length) {
          tbody.innerHTML = UI.emptyRow(7, 'ไม่มีผลงานตามเงื่อนไขที่เลือก');
        } else {
          result.items.forEach(function (w) {
            var reviewable = w.status === 'submitted' || w.status === 'returned';
            var tr = document.createElement('tr');
            tr.innerHTML =
              '<td>' + UI.esc(w.title) + '</td>' +
              '<td>' + UI.esc(w.memberNames.join(', ')) + '</td>' +
              '<td>' + UI.esc(w.departmentName) + '</td>' +
              '<td>' + UI.fmtDate(w.submittedAt) + '</td>' +
              '<td>รอบที่ ' + w.currentRound + '</td>' +
              '<td>' + UI.statusBadge(w.status) + '</td>' +
              '<td><button type="button" class="btn ' + (reviewable ? 'btn-primary' : 'btn-outline') +
              ' btn-sm review-open" data-id="' + w.id + '">' + (reviewable ? 'ตรวจผลงาน' : 'ดูรายละเอียด') + '</button></td>';
            tbody.appendChild(tr);
          });
        }
        UI.renderPagination(pagination, result, function (p) { state.page = p; load(); });
      });
    }

    document.getElementById('review-filter-form').addEventListener('submit', function (e) {
      e.preventDefault();
      state.page = 1;
      load();
    });

    /* ---------- เปิดโมดัลตรวจ ---------- */
    tbody.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.review-open') : null;
      if (!btn) return;
      var id = parseInt(btn.getAttribute('data-id'), 10);
      API.get('/api/teacher/works/' + id).then(function (res) {
        if (res.status !== 200) return;
        activeWork = res.body;
        fillModal(activeWork);
        UI.openModal('review-modal');
      });
    });

    function fillModal(w) {
      document.getElementById('review-work-title').textContent = w.title;
      document.getElementById('review-work-authors').textContent = w.memberNames.join(', ');
      document.getElementById('review-work-department').textContent = w.departmentName;
      document.getElementById('review-work-year').textContent = 'ปีการศึกษา ' + w.academicYear;
      document.getElementById('review-work-type').textContent =
        w.docType === 'research' ? 'งานวิจัย' : w.docType === 'internship' ? 'รายงานสหกิจ/ฝึกงาน' : 'โครงงาน';
      document.getElementById('review-work-round').textContent = 'รอบที่ ' + w.currentRound;
      document.getElementById('review-work-file').textContent =
        w.file ? (w.file.fileName + ' (' + UI.fmtBytes(w.file.sizeBytes) + ')') : '—';

      /* ผลตรวจไฟล์ */
      var report = document.getElementById('file-check-report');
      var fc = w.fileChecks || {};
      document.getElementById('file-check-results').innerHTML =
        '<li>ชนิดไฟล์: ' + (fc.isPdf ? 'PDF จริง ✓' : 'ไม่ใช่ PDF ✗') + '</li>' +
        '<li>จำนวนหน้า: ' + (fc.pages || '—') + '</li>' +
        '<li>มีชั้นข้อความ (Text layer): ' + (fc.hasTextLayer ? 'มี ✓ (ไม่ต้อง OCR)' : 'ไม่มี ✗ (ต้องใช้ OCR ตอนแปลง)') + '</li>';
      report.hidden = false;

      /* พรีวิว PDF — โหมดสาธิตยังไม่มีไฟล์จริง */
      var frame = document.getElementById('pdf-preview-frame');
      if (API.isDemoMode()) {
        var html = '<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8">' +
          '<style>body{font-family:sans-serif;padding:24px;color:#212529;background:#f8f9fa}' +
          'h2{color:#8b1a1a}small{color:#5f6873}</style></head><body>' +
          '<h2>' + UI.esc(w.title) + '</h2>' +
          '<p>แผนก' + UI.esc(w.departmentName) + ' · ปีการศึกษา ' + UI.esc(w.academicYear) + '</p>' +
          '<p>ผู้จัดทำ: ' + UI.esc(w.memberNames.join(', ')) + '</p>' +
          '<hr><p><strong>โหมดสาธิต:</strong> ตัวอย่าง PDF จริงจะแสดงที่นี่</p>' +
          '<p><small>เมื่อระบบเชื่อมต่อคลังไฟล์จริง (Phase 5-6) หน้าเอกสารจะถูกเรนเดอร์จากไฟล์ที่นักศึกษาอัปโหลด</small></p></body></html>';
        frame.src = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
      } else {
        frame.src = '/api/teacher/works/' + w.id + '/pdf';
      }

      /* ประวัติการตรวจ */
      var history = document.getElementById('review-history-list');
      history.innerHTML = '';
      if (!w.reviews.length) {
        history.innerHTML = '<li class="empty-state">ยังไม่มีประวัติการตรวจ</li>';
      } else {
        w.reviews.forEach(function (r) {
          var li = document.createElement('li');
          li.innerHTML =
            '<div class="review-head"><strong>' + UI.esc(r.reviewerName) + '</strong>' +
            (r.decision === 'approve' ? ' — อนุมัติ' : ' — ส่งกลับ') +
            ' <span class="review-date">' + UI.fmtDateTime(r.createdAt) + '</span></div>' +
            '<p class="review-comment">' + UI.esc(r.comment) + '</p>';
          history.appendChild(li);
        });
      }

      /* ฟอร์มตัดสิน — เปิดเฉพาะงานที่ยังตรวจได้ */
      var form = document.getElementById('review-decision-form');
      var reviewable = w.status === 'submitted' || w.status === 'returned';
      document.getElementById('return-work-btn').disabled = !reviewable;
      document.getElementById('approve-work-btn').disabled = !reviewable;
      document.getElementById('review-comment').value = '';
      UI.formMessage(document.getElementById('review-decision-message'),
        reviewable ? '' : 'ผลงานนี้ตรวจไปแล้ว (สถานะ: ' + UI.STATUS_LABEL[UI.normalizeStatus(w.status)] + ') — ดูรายละเอียดได้อย่างเดียว');
    }

    document.getElementById('review-modal-close').addEventListener('click', function () {
      UI.closeModal('review-modal');
    });

    document.getElementById('open-pdf-new-tab').addEventListener('click', function (ev) {
      ev.preventDefault();
      if (!activeWork) return;
      API.download('/api/teacher/works/' + activeWork.id + '/pdf', activeWork.file ? activeWork.file.fileName : 'work.pdf');
    });

    /* ---------- บันทึกคำตัดสิน ---------- */
    document.getElementById('return-work-btn').addEventListener('click', function () { decision = 'return'; });
    document.getElementById('approve-work-btn').addEventListener('click', function () { decision = 'approve'; });

    document.getElementById('review-decision-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!activeWork) return;
      var d = decision || (e.submitter && e.submitter.getAttribute('data-decision'));
      if (!d) return;
      var comment = document.getElementById('review-comment').value.trim();
      if (d === 'return' && !comment) {
        Validation.fieldError(document.getElementById('review-comment'),
          'จำเป็นต้องระบุเหตุผลที่ส่งกลับ เพื่อให้นักศึกษาทราบสาเหตุ');
        return;
      }
      Validation.clearFieldError(document.getElementById('review-comment'));
      UI.formMessage(document.getElementById('review-decision-message'), 'กำลังบันทึกคำตัดสิน...');

      API.post('/api/teacher/works/' + activeWork.id + '/review', {
        decision: d,
        comment: comment
      }).then(function (res) {
        var msgEl = document.getElementById('review-decision-message');
        if (res.status !== 200) {
          UI.formMessage(msgEl, res.body.error || 'บันทึกไม่สำเร็จ', 'error');
          return;
        }
        UI.formMessage(msgEl, d === 'approve'
          ? 'อนุมัติผลงานเรียบร้อย — สามารถสั่งแปลงเป็น E-Book ได้ที่หน้า "การแปลง E-Book"'
          : 'ส่งกลับผลงานเรียบร้อย — นักศึกษาจะเห็นข้อเสนอแนะในหน้า "ผลงานของฉัน"', 'success');
        setTimeout(function () {
          UI.closeModal('review-modal');
          load();
        }, 900);
      });
    });

    load();
  });
})();
