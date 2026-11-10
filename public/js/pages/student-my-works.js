/* ============================================================
   pages/student-my-works.js — ผลงานของฉัน (student/my-works.html)
   รายการผลงานทุกสถานะ + ปุ่มส่งไฟล์แก้ไข (สำหรับงานถูกส่งกลับ)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['student']).then(function (user) {
    if (!user) return;

    var tpl = document.getElementById('work-item-template');
    var empty = document.getElementById('works-empty');
    var container = tpl.parentNode;
    var modalForm = document.getElementById('resubmit-form');
    var modalFile = document.getElementById('resubmit-pdf-file');
    var modalNote = document.getElementById('resubmit-note');
    var activeWorkId = null;

    /* modal ไม่มีกล่องข้อความใน HTML — สร้างเองเพื่อแสดงข้อผิดพลาด */
    var modalMsg = document.createElement('div');
    modalMsg.id = 'resubmit-message';
    modalMsg.className = 'form-message';
    modalMsg.hidden = true;
    modalForm.insertBefore(modalMsg, modalForm.firstChild);

    function load() {
      API.get('/api/student/works').then(function (res) {
        if (res.status !== 200) return;
        var works = res.body;
        /* ลบรายการเก่า (ไม่รวม template และ empty-state) */
        UI.qsAll('.work-item:not(#work-item-template)', container).forEach(function (el) { el.remove(); });
        empty.hidden = works.length > 0;
        works.forEach(function (w) {
          var node = tpl.cloneNode(true);
          node.id = '';
          node.hidden = false;

          node.querySelector('.work-title').textContent = w.title;
          node.querySelector('.work-meta').textContent =
            w.departmentName + ' · ปีการศึกษา ' + w.academicYear + ' · อาจารย์ที่ปรึกษา: ' + w.advisorName +
            ' · สมาชิก: ' + w.memberNames.join(', ');

          var badge = node.querySelector('.work-status');
          badge.outerHTML = UI.statusBadge(w.status);

          /* ความคิดเห็นอาจารย์ */
          var reviews = node.querySelector('.review-list');
          reviews.innerHTML = '';
          if (!w.reviews.length) {
            var li = document.createElement('li');
            li.textContent = 'ยังไม่มีความคิดเห็นจากอาจารย์';
            reviews.appendChild(li);
          } else {
            w.reviews.forEach(function (r) {
              var li = document.createElement('li');
              li.innerHTML =
                '<div class="review-head"><strong>' + UI.esc(r.reviewerName) + '</strong>' +
                (r.decision === 'approve' ? ' ✓' : '') +
                ' <span class="review-date">' + UI.fmtDate(r.createdAt) + '</span></div>' +
                '<p class="review-comment">' + UI.esc(r.comment) + '</p>';
              reviews.appendChild(li);
            });
          }

          /* ประวัติการส่ง */
          var tbody = node.querySelector('.work-history-table tbody');
          tbody.innerHTML = '';
          w.rounds.forEach(function (rd) {
            var tr = document.createElement('tr');
            tr.innerHTML =
              '<td>รอบที่ ' + rd.round + '</td>' +
              '<td>' + UI.fmtDate(rd.submittedAt) + '</td>' +
              '<td>' + UI.esc(rd.fileName) + ' (' + UI.fmtBytes(rd.sizeBytes) + ')' +
              (rd.note ? '<br><small>' + UI.esc(rd.note) + '</small>' : '') + '</td>';
            tbody.appendChild(tr);
          });

          /* ปุ่ม */
          var resubmitBtn = node.querySelector('.resubmit-btn');
          var viewBtn = node.querySelector('.view-library-btn');
          if (w.status === 'returned') {
            resubmitBtn.hidden = false;
            resubmitBtn.addEventListener('click', function () {
              activeWorkId = w.id;
              document.getElementById('resubmit-work-title').textContent = w.title + ' (รอบถัดไป: ' + (w.currentRound + 1) + ')';
              modalFile.value = '';
              modalNote.value = '';
              Validation.clearAll(modalForm);
              UI.openModal('resubmit-modal');
            });
          } else {
            resubmitBtn.hidden = true;
          }
          if (w.status === 'published') {
            viewBtn.hidden = false;
            viewBtn.href = '/library/book.html?id=' + w.id;
          } else {
            viewBtn.hidden = true;
          }

          container.insertBefore(node, empty);
        });
      });
    }

    document.getElementById('resubmit-modal-close').addEventListener('click', function () {
      UI.closeModal('resubmit-modal');
    });
    document.getElementById('resubmit-cancel').addEventListener('click', function () {
      UI.closeModal('resubmit-modal');
    });

    modalForm.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(modalForm);
      if (!Validation.checkPdfFile(modalFile, 'ไฟล์ PDF แก้ไข')) return;
      var f = modalFile.files[0];
      API.post('/api/student/works/' + activeWorkId + '/resubmit', {
        fileName: f.name,
        sizeBytes: f.size,
        note: modalNote.value.trim()
      }).then(function (res) {
        if (res.status !== 200) {
          UI.formMessage(modalMsg, res.body.error || 'ส่งไม่สำเร็จ', 'error');
          return;
        }
        UI.closeModal('resubmit-modal');
        load();
      });
    });

    load();
  });
})();
