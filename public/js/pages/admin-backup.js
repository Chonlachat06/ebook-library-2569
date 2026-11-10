/* ============================================================
   pages/admin-backup.js — สำรองและกู้คืนข้อมูล (admin/backup.html)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('backup-form');
    var msg = document.getElementById('backup-message');
    var progressBox = document.getElementById('backup-progress');
    var progressBar = document.getElementById('backup-progress-bar');
    var progressFill = document.getElementById('backup-progress-fill');
    var progressText = document.getElementById('backup-progress-text');
    var historyBody = document.querySelector('#backup-history-table tbody');
    var restoreForm = document.getElementById('restore-form');
    var restoreMsg = document.getElementById('restore-message');
    var restoreSelect = document.getElementById('restore-file');
    var confirmInput = document.getElementById('restore-confirm-text');

    /* ---------- ตารางไฟล์สำรอง ---------- */
    function loadHistory() {
      API.get('/api/admin/backups').then(function (res) {
        if (res.status !== 200) return;
        var backups = res.body;

        /* เติมตัวเลือกในฟอร์มกู้คืน */
        restoreSelect.innerHTML = '<option value="">— เลือกไฟล์สำรอง —</option>';
        backups.forEach(function (b) {
          var opt = document.createElement('option');
          opt.value = b.id;
          opt.textContent = b.fileName + ' (' + UI.fmtDateTime(b.createdAt) + ')';
          restoreSelect.appendChild(opt);
        });

        historyBody.innerHTML = '';
        if (!backups.length) {
          historyBody.innerHTML = UI.emptyRow(6, 'ยังไม่มีไฟล์สำรอง');
          return;
        }
        backups.forEach(function (b) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(b.fileName) + '</td>' +
            '<td>' + UI.fmtDateTime(b.createdAt) + '</td>' +
            '<td>' + UI.fmtBytes(b.sizeBytes) + '</td>' +
            '<td>' + UI.esc(partsLabel(b.parts)) + '</td>' +
            '<td>' + UI.esc(b.note || '—') + '</td>' +
            '<td><button type="button" class="btn btn-outline btn-sm pick-restore" data-id="' + b.id + '">ใช้กู้คืน</button></td>';
          historyBody.appendChild(tr);
        });
      });
    }

    function partsLabel(parts) {
      var map = { database: 'ฐานข้อมูล', files: 'ไฟล์ผลงาน' };
      return (parts || []).map(function (p) { return map[p] || p; }).join(' + ');
    }

    /* ปุ่ม "ใช้กู้คืน" ในตาราง — เลือกไฟล์ให้ในฟอร์มกู้คืน */
    historyBody.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.pick-restore') : null;
      if (!btn) return;
      restoreSelect.value = btn.getAttribute('data-id');
      UI.formMessage(restoreMsg, 'เลือกไฟล์สำรองแล้ว — พิมพ์คำว่า "กู้คืน" เพื่อยืนยันด้านล่าง');
      restoreForm.scrollIntoView({ behavior: 'smooth' });
      confirmInput.focus();
    });

    /* ---------- เริ่มสำรองข้อมูล (จำลองขั้นตอน + แถบความคืบหน้า) ---------- */
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      UI.formMessage(msg, '');

      var parts = UI.qsAll('input[name="parts"]:checked', form).map(function (c) { return c.value; });
      if (!parts.length) {
        UI.formMessage(msg, 'เลือกส่วนที่จะสำรองอย่างน้อย 1 รายการ (ฐานข้อมูลหรือไฟล์ผลงาน)', 'error');
        return;
      }

      var btn = document.getElementById('run-backup-btn');
      btn.disabled = true;
      progressBox.hidden = false;
      progressFill.style.width = '0%';
      progressBar.setAttribute('aria-valuenow', 0);

      var steps = [
        'ตรวจสอบการเชื่อมต่อฐานข้อมูล...',
        'สั่ง pg_dump ฐานข้อมูล ebook_library...',
        'รวบรวมไฟล์ PDF/EPUB จากที่จัดเก็บ...',
        'บีบอัดเป็นไฟล์ .tar.gz...',
        'บันทึกประวัติการสำรอง...'
      ].slice(0, parts.length + (parts.length === 2 ? 3 : 2));
      var stepIdx = 0;
      var pct = 0;
      var timer = setInterval(function () {
        pct = Math.min(100, pct + 9 + Math.floor(Math.random() * 8));
        progressFill.style.width = pct + '%';
        progressBar.setAttribute('aria-valuenow', pct);
        var showStep = Math.min(steps.length - 1, Math.floor(pct / (100 / steps.length)));
        if (showStep !== stepIdx) stepIdx = showStep;
        progressText.textContent = steps[stepIdx] + ' (' + pct + '%)';
        if (pct >= 100) {
          clearInterval(timer);
          progressText.textContent = 'กำลังบันทึกข้อมูลสำรอง...';
          API.post('/api/admin/backups', {
            parts: parts,
            note: document.getElementById('backup-note').value.trim()
          }).then(function (res) {
            btn.disabled = false;
            btn.textContent = 'เริ่มสำรองข้อมูล';
            if (res.status !== 200) {
              progressBox.hidden = true;
              UI.formMessage(msg, 'สำรองข้อมูลไม่สำเร็จ: ' + (res.body.error || ''), 'error');
              return;
            }
            progressText.textContent = 'สำรองข้อมูลเสร็จสมบูรณ์ — ' + res.body.fileName;
            UI.formMessage(msg,
              'สำรองข้อมูลเรียบร้อย: ' + res.body.fileName + ' (' + UI.fmtBytes(res.body.sizeBytes) + ')',
              'success');
            form.reset();
            document.getElementById('backup-db').checked = true;
            document.getElementById('backup-files').checked = true;
            loadHistory();
          });
        }
      }, 180);
    });

    /* ---------- กู้คืนข้อมูล ---------- */
    restoreForm.addEventListener('submit', function (e) {
      e.preventDefault();
      UI.formMessage(restoreMsg, '');
      Validation.clearAll(restoreForm);

      if (!restoreSelect.value) {
        Validation.fieldError(restoreSelect, 'กรุณาเลือกไฟล์สำรองที่จะกู้คืน');
        return;
      }
      if (!confirmInput.value.trim()) {
        Validation.fieldError(confirmInput, 'พิมพ์คำว่า "กู้คืน" เพื่อยืนยัน');
        return;
      }
      if (confirmInput.value.trim() !== 'กู้คืน') {
        Validation.fieldError(confirmInput, 'คำยืนยันไม่ถูกต้อง — พิมพ์: กู้คืน');
        return;
      }

      var btn = document.getElementById('run-restore-btn');
      btn.disabled = true;
      btn.textContent = 'กำลังกู้คืนข้อมูล...';
      API.post('/api/admin/backups/' + restoreSelect.value + '/restore', {
        confirmText: confirmInput.value.trim()
      }).then(function (res) {
        btn.disabled = false;
        btn.textContent = 'กู้คืนข้อมูลจากไฟล์สำรอง';
        if (res.status !== 200) {
          UI.formMessage(restoreMsg, 'กู้คืนไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        UI.formMessage(restoreMsg,
          'กู้คืนข้อมูลจาก ' + res.body.fileName + ' เรียบร้อย — ระบบกลับสู่สถานะ ณ เวลาที่สำรอง (' +
          UI.fmtDateTime(res.body.restoredAt) + ')', 'success');
        confirmInput.value = '';
        loadHistory();
      });
    });

    loadHistory();
  });
})();
