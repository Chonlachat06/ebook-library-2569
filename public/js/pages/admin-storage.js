/* ============================================================
   pages/admin-storage.js — ข้อมูลจัดเก็บ (admin/storage.html)
   สถิติพื้นที่ + สรุปรายแผนก + ไฟล์ใหญ่สุด + ดูแลรักษาไฟล์
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['admin']).then(function (user) {
    if (!user) return;

    var breakdownBody = document.querySelector('#storage-breakdown-table tbody');
    var largestBody = document.querySelector('#largest-files-table tbody');
    var orphanBox = document.getElementById('orphan-results');
    var orphanBody = document.querySelector('#orphan-files-table tbody');

    /* ---------- โหลดภาพรวม ---------- */
    function loadOverview() {
      API.get('/api/admin/storage').then(function (res) {
        if (res.status !== 200) return;
        var d = res.body;
        document.getElementById('stat-total-size').textContent = UI.fmtBytes(d.totalBytes);
        document.getElementById('stat-pdf-count').textContent = d.pdfCount;
        document.getElementById('stat-epub-count').textContent = d.epubCount;
        document.getElementById('stat-orphan').textContent = d.orphanCount;

        /* สรุปรายแผนก */
        breakdownBody.innerHTML = '';
        d.breakdown.forEach(function (row) {
          var tr = document.createElement('tr');
          tr.innerHTML =
            '<td>' + UI.esc(row.departmentName) + '</td>' +
            '<td>' + row.pdfCount + ' ไฟล์</td>' +
            '<td>' + UI.fmtBytes(row.pdfBytes) + '</td>' +
            '<td>' + row.epubCount + ' ไฟล์</td>' +
            '<td>' + UI.fmtBytes(row.epubBytes) + '</td>' +
            '<td>' + UI.fmtBytes(row.totalBytes) + '</td>';
          breakdownBody.appendChild(tr);
        });

        /* ไฟล์ใหญ่สุด 10 อันดับ */
        largestBody.innerHTML = '';
        if (!d.largestFiles.length) {
          largestBody.innerHTML = UI.emptyRow(6, 'ยังไม่มีไฟล์ในระบบ');
        } else {
          d.largestFiles.forEach(function (f) {
            var tr = document.createElement('tr');
            tr.innerHTML =
              '<td>' + UI.esc(f.workTitle) + '<br><small>' + UI.esc(f.fileName) + '</small></td>' +
              '<td>' + (f.kind === 'pdf' ? 'PDF ต้นฉบับ' : 'EPUB') + '</td>' +
              '<td>' + UI.fmtBytes(f.sizeBytes) + '</td>' +
              '<td>' + UI.esc(f.departmentName) + '</td>' +
              '<td>' + UI.fmtDate(f.storedAt) + '</td>' +
              '<td>' + (f.published
                ? '<a class="btn btn-outline btn-sm" href="/library/book.html?id=' + f.workId + '">ดูในคลัง</a>'
                : '<span class="field-hint">ยังไม่เผยแพร่</span>') + '</td>';
            largestBody.appendChild(tr);
          });
        }
      });
    }

    /* ---------- แสดงรายการไฟล์ไม่มีเจ้าของ (มี checkbox เลือกลบ) ---------- */
    function renderOrphans(files) {
      orphanBox.hidden = false;
      orphanBody.innerHTML = '';
      if (!files.length) {
        orphanBody.innerHTML = UI.emptyRow(5, 'ไม่พบไฟล์แปลกปลอม — ที่จัดเก็บสะอาดดี');
        return;
      }
      files.forEach(function (f) {
        var tr = document.createElement('tr');
        tr.innerHTML =
          '<td><label><input type="checkbox" class="orphan-check" value="' + UI.esc(f.id) + '"> ' + UI.esc(f.fileName) + '</label></td>' +
          '<td>' + (f.kind === 'pdf' ? 'PDF' : 'อื่น ๆ') + '</td>' +
          '<td>' + UI.fmtBytes(f.sizeBytes) + '</td>' +
          '<td>' + UI.fmtDateTime(f.modifiedAt) + '</td>' +
          '<td><span class="field-hint">ไม่ถูกอ้างอิงในฐานข้อมูล</span></td>';
        orphanBody.appendChild(tr);
      });
    }

    /* ---------- ปุ่มดูแลรักษา ---------- */
    document.getElementById('scan-orphan-btn').addEventListener('click', function () {
      var btn = this;
      btn.disabled = true;
      btn.textContent = 'กำลังสแกน...';
      API.post('/api/admin/storage/scan', {}).then(function (res) {
        btn.disabled = false;
        btn.textContent = 'ตรวจหาไฟล์ไม่มีเจ้าของ';
        if (res.status !== 200) return;
        renderOrphans(res.body);
        loadOverview();
      });
    });

    document.getElementById('clean-orphan-btn').addEventListener('click', function () {
      var ids = UI.qsAll('.orphan-check:checked').map(function (c) { return c.value; });
      if (!ids.length) {
        window.alert('ยังไม่ได้เลือกไฟล์ที่จะลบ — ทำเครื่องหมายที่ช่องหน้าชื่อไฟล์ก่อน');
        return;
      }
      if (!window.confirm('ยืนยันการลบไฟล์ไม่มีเจ้าของ ' + ids.length + ' ไฟล์? การลบจะถูกบันทึกใน Audit Log')) return;
      API.post('/api/admin/storage/clean', { fileIds: ids }).then(function (res) {
        if (res.status !== 200) {
          window.alert('ลบไม่สำเร็จ: ' + (res.body.error || ''));
          return;
        }
        /* สแกนใหม่เพื่อแสดงไฟล์ที่เหลือ */
        API.post('/api/admin/storage/scan', {}).then(function (r2) {
          if (r2.status === 200) renderOrphans(r2.body);
        });
        loadOverview();
        window.alert('ลบไฟล์เรียบร้อย ' + res.body.removedCount + ' ไฟล์ คืนพื้นที่ ' + UI.fmtBytes(res.body.freedBytes));
      });
    });

    /* ---------- ตรวจความสมบูรณ์ (SHA-256) ----------
       HTML ไม่มีกล่องแสดงผล — สร้าง element เอง */
    var verifyBox = document.createElement('div');
    verifyBox.id = 'verify-results';
    verifyBox.className = 'orphan-results';
    verifyBox.hidden = true;
    var maintenance = document.querySelector('.storage-maintenance .maintenance-actions');
    if (maintenance && maintenance.parentNode) {
      maintenance.parentNode.insertBefore(verifyBox, maintenance.nextSibling);
    }

    document.getElementById('verify-integrity-btn').addEventListener('click', function () {
      var btn = this;
      btn.disabled = true;
      btn.textContent = 'กำลังตรวจสอบ...';
      verifyBox.hidden = false;
      verifyBox.innerHTML = '<h3>ผลตรวจความสมบูรณ์ไฟล์</h3><p>กำลังคำนวณ SHA-256 ของไฟล์ทั้งหมด...</p>';
      API.post('/api/admin/storage/verify', {}).then(function (res) {
        btn.disabled = false;
        btn.textContent = 'ตรวจความสมบูรณ์ไฟล์ (SHA-256)';
        if (res.status !== 200) return;
        var d = res.body;
        var html = '<h3>ผลตรวจความสมบูรณ์ไฟล์ (SHA-256)</h3>' +
          '<p>ตรวจแล้วทั้งหมด ' + d.totalChecked + ' ผลงาน — พบปัญหา ' + d.problems.length + ' รายการ</p>';
        if (d.problems.length) {
          html += '<table class="data-table"><thead><tr>' +
            '<th scope="col">ผลงาน</th><th scope="col">ปัญหาที่พบ</th></tr></thead><tbody>';
          d.problems.forEach(function (p) {
            html += '<tr><td>#' + p.workId + ' ' + UI.esc(p.workTitle) + '</td><td>' + UI.esc(p.issue) + '</td></tr>';
          });
          html += '</tbody></table>';
        } else {
          html += '<p class="empty-state">ทุกไฟล์มี checksum ตรงกับฐานข้อมูล</p>';
        }
        verifyBox.innerHTML = html;
      });
    });

    loadOverview();
  });
})();
