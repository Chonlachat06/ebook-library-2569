/* ============================================================
   pages/student-submit.js — ฟอร์มส่งผลงาน PDF (student/submit.html)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['student']).then(function (user) {
    if (!user) return;

    var form = document.getElementById('submit-form');
    var msg = document.getElementById('submit-message');
    var abstract = document.getElementById('work-abstract');
    var counter = document.getElementById('work-abstract-counter');
    var additional = document.getElementById('additional-members');
    var memberCount = 1;
    var pdfInput = document.getElementById('pdf-file');
    var submitBtn = document.getElementById('submit-btn');

    /* นับตัวอักษรบทคัดย่อ */
    abstract.addEventListener('input', function () {
      counter.textContent = abstract.value.length;
    });

    /* เพิ่มช่องสมาชิก */
    document.getElementById('add-member-btn').addEventListener('click', function () {
      memberCount++;
      var n = memberCount;
      var wrap = document.createElement('div');
      wrap.className = 'form-field';
      wrap.innerHTML =
        '<label for="member-' + n + '">รหัสนักศึกษาและชื่อผู้จัดทำคนที่ ' + n + '</label>' +
        '<input type="text" id="member-' + n + '" name="members" placeholder="เช่น 66010002 นางสาวสมหญิง ใจงาม">' +
        '<p class="field-error" id="member-' + n + '-error" role="alert" hidden></p>';
      additional.appendChild(wrap);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-outline btn-sm';
      btn.textContent = 'ลบสมาชิกคนที่ ' + n;
      btn.addEventListener('click', function () {
        wrap.remove();
        btn.remove();
      });
      additional.appendChild(btn);
      wrap.querySelector('input').focus();
    });

    /* ข้อมูลไฟล์ที่เลือก */
    pdfInput.addEventListener('change', function () {
      var box = document.getElementById('file-info');
      if (!pdfInput.files || !pdfInput.files.length) {
        box.hidden = true;
        return;
      }
      var f = pdfInput.files[0];
      document.getElementById('file-info-name').textContent = f.name;
      document.getElementById('file-info-size').textContent = UI.fmtBytes(f.size);
      box.hidden = false;
    });

    form.addEventListener('reset', function () {
      setTimeout(function () {
        document.getElementById('file-info').hidden = true;
        counter.textContent = '0';
        Validation.clearAll(form);
      }, 0);
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      Validation.clearAll(form);
      UI.formMessage(msg, '');

      var title = document.getElementById('work-title');
      var member1 = document.getElementById('member-1');
      var ok = true;
      ok = Validation.checkRequired(title, 'ชื่อโครงงาน') && ok;
      if (title.value.trim().length < 5) {
        Validation.fieldError(title, 'ชื่อโครงงานสั้นเกินไป (ต้องมีอย่างน้อย 5 ตัวอักษร)');
        ok = false;
      }
      ok = Validation.checkRequired(member1, 'รหัสนักศึกษาผู้จัดทำคนที่ 1') && ok;
      ok = Validation.checkMaxLength(abstract, 2000, 'บทคัดย่อ') && ok;
      ok = Validation.checkPdfFile(pdfInput, 'ไฟล์ PDF') && ok;
      if (!ok) {
        UI.formMessage(msg, 'กรุณาแก้ไขจุดที่ทำเครื่องหมายสีแดงก่อนส่ง', 'error');
        return;
      }

      /* เก็บรหัสสมาชิกทุกช่อง */
      var codes = UI.qsAll('input[name="members"]', form).map(function (inp) {
        return inp.value.trim();
      });

      /* ส่งผลงาน — โหมดจริงอัปโหลดไฟล์จริง (FormData) พร้อมแถบความคืบหน้าจริง
         โหมดสาธิตคงการจำลองความคืบหน้าเหมือนเดิม */
      var file = pdfInput.files[0];
      var box = document.getElementById('file-info');
      box.hidden = false;
      var bar = document.getElementById('upload-progress');
      var fill = document.getElementById('upload-progress-fill');
      var text = document.getElementById('upload-progress-text');
      submitBtn.disabled = true;
      submitBtn.textContent = 'กำลังส่งผลงาน...';

      var fields = {
        title: title.value.trim(),
        docType: document.getElementById('work-type').value,
        academicYear: document.getElementById('academic-year').value,
        abstract: abstract.value.trim(),
        keywords: document.getElementById('work-keywords').value.trim(),
        advisorId: document.getElementById('work-advisor') ? document.getElementById('work-advisor').value : '',
        memberCodes: codes
      };

      function setProgress(pct, label) {
        fill.style.width = pct + '%';
        bar.setAttribute('aria-valuenow', pct);
        text.textContent = label + ' ' + file.name + '... ' + pct + '%';
      }

      function done(res) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'ส่งผลงานให้อาจารย์ตรวจ';
        if (res.status !== 200) {
          UI.formMessage(msg, 'ส่งผลงานไม่สำเร็จ: ' + (res.body.error || ''), 'error');
          return;
        }
        UI.formMessage(msg,
          'ส่งผลงานเรียบร้อยแล้ว (รหัสผลงาน #' + res.body.id + ') — อาจารย์ที่ปรึกษา ' +
          res.body.advisorName + ' จะได้รับแจ้งเพื่อตรวจสอบ คุณติดตามสถานะได้ที่หน้า "ผลงานของฉัน"',
          'success');
        form.reset();
        document.getElementById('file-info').hidden = true;
        counter.textContent = '0';
        additional.innerHTML = '';
        memberCount = 1;
        window.scrollTo(0, 0);
      }

      if (API.isDemoMode()) {
        /* โหมดสาธิต: จำลองแถบความคืบหน้าเหมือนเดิม */
        var pct = 0;
        var timer = setInterval(function () {
          pct = Math.min(100, pct + 14 + Math.floor(Math.random() * 10));
          setProgress(pct, 'กำลังอัปโหลด');
          if (pct >= 100) {
            clearInterval(timer);
            text.textContent = 'ตรวจสอบไฟล์เรียบร้อย กำลังบันทึกข้อมูลผลงาน...';
            API.upload('/api/student/works', fields, file).then(done);
          }
        }, 160);
      } else {
        /* โหมดจริง: อัปโหลดไฟล์ PDF จริงพร้อมความคืบหน้าจากเซิร์ฟเวอร์ */
        API.upload('/api/student/works', fields, file, function (p) {
          setProgress(p, 'กำลังอัปโหลด');
        }).then(function (res) {
          text.textContent = 'ตรวจสอบไฟล์เรียบร้อย กำลังบันทึกข้อมูลผลงาน...';
          done(res);
        });
      }
    });
  });
})();
