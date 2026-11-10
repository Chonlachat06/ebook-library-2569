/* ============================================================
   validation.js — การตรวจสอบฟอร์มฝั่งเบราว์เซอร์
   ทำงานร่วมกับ CSS: aria-invalid="true", .field-error,
   .password-rules li[data-passed="true"]
   ============================================================ */
(function () {
  'use strict';

  var THAI_DIGITS = /[๐-๙]/;

  /* ---------- ตัวช่วยระดับฟิลด์เดียว ---------- */
  function fieldError(input, msg) {
    input.setAttribute('aria-invalid', 'true');
    var err = document.getElementById(input.id + '-error');
    if (err) {
      err.textContent = msg;
      err.hidden = false;
    }
  }

  function clearFieldError(input) {
    input.removeAttribute('aria-invalid');
    var err = document.getElementById(input.id + '-error');
    if (err) err.hidden = true;
  }

  function clearAll(form) {
    var inputs = form.querySelectorAll('input, select, textarea');
    for (var i = 0; i < inputs.length; i++) clearFieldError(inputs[i]);
  }

  /* ---------- กติการหัสผ่าน ---------- */
  function passwordRules(pwd) {
    pwd = String(pwd || '');
    return {
      length: pwd.length >= 8,
      upper: /[A-Z]/.test(pwd),
      lower: /[a-z]/.test(pwd),
      digit: /[0-9]/.test(pwd) || THAI_DIGITS.test(pwd)
    };
  }

  function allRulesPassed(pwd) {
    var r = passwordRules(pwd);
    for (var k in r) if (!r[k]) return false;
    return true;
  }

  /* อัปเดตจุดสีเขียวในหน้าเปลี่ยนรหัสผ่าน */
  function renderPasswordRules(input) {
    var list = document.getElementById('password-rules');
    if (!list) return;
    var rules = passwordRules(input.value);
    var items = list.querySelectorAll('li[data-rule]');
    for (var i = 0; i < items.length; i++) {
      var name = items[i].getAttribute('data-rule');
      var passed = !!rules[name];
      items[i].setAttribute('data-passed', passed ? 'true' : 'false');
      items[i].setAttribute('aria-state', passed ? 'true' : 'false');
    }
  }

  function bindPasswordRules() {
    var input = document.getElementById('new-password');
    if (!input) return;
    renderPasswordRules(input);
    input.addEventListener('input', function () { renderPasswordRules(input); });
  }

  /* ---------- ตรวจฟิลด์ที่จำเป็นทีละอัน ---------- */
  function checkRequired(input, label) {
    var v = String(input.value || '').trim();
    if (!v) {
      fieldError(input, 'กรุณากรอก' + label);
      return false;
    }
    clearFieldError(input);
    return true;
  }

  /* ฟิลด์ตัวเลข (รหัสนักศึกษา / ปีการศึกษา) */
  function checkDigits(input, label, length) {
    var v = String(input.value || '').trim();
    if (!v) { fieldError(input, 'กรุณากรอก' + label); return false; }
    if (THAI_DIGITS.test(v)) {
      fieldError(input, label + 'ต้องเป็นตัวเลขครึ่งหน่วงเท่านั้น');
      return false;
    }
    if (!/^[0-9]+$/.test(v)) {
      fieldError(input, label + 'ต้องเป็นตัวเลขเท่านั้น');
      return false;
    }
    if (length && v.length !== length) {
      fieldError(input, label + 'ต้องมี ' + length + ' หลัก');
      return false;
    }
    clearFieldError(input);
    return true;
  }

  /* อีเมล */
  function checkEmail(input, label) {
    var v = String(input.value || '').trim();
    if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) {
      fieldError(input, (label || 'อีเมล') + 'ไม่ถูกต้อง เช่น name@college.ac.th');
      return false;
    }
    clearFieldError(input);
    return true;
  }

  /* ไฟล์ PDF */
  function checkPdfFile(input, label) {
    if (!input.files || !input.files.length) {
      fieldError(input, 'กรุณาเลือกไฟล์ PDF');
      return false;
    }
    var f = input.files[0];
    var okName = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
    if (!okName) {
      fieldError(input, 'รับเฉพาะไฟล์ PDF เท่านั้น (.pdf)');
      return false;
    }
    if (f.size > 100 * 1024 * 1024) {
      fieldError(input, 'ไฟล์ใหญ่เกิน 100 MB — กรุณาบีบอัดไฟล์ก่อนส่ง');
      return false;
    }
    clearFieldError(input);
    return true;
  }

  /* ความยาวข้อความ (บทคัดย่อ) */
  function checkMaxLength(input, max, label) {
    var v = String(input.value || '').trim();
    if (v.length > max) {
      fieldError(input, label + 'ยาวเกิน ' + max + ' ตัวอักษร (ปัจจุบัน ' + v.length + ')');
      return false;
    }
    clearFieldError(input);
    return true;
  }

  window.Validation = {
    fieldError: fieldError,
    clearFieldError: clearFieldError,
    clearAll: clearAll,
    passwordRules: passwordRules,
    allRulesPassed: allRulesPassed,
    renderPasswordRules: renderPasswordRules,
    bindPasswordRules: bindPasswordRules,
    checkRequired: checkRequired,
    checkDigits: checkDigits,
    checkEmail: checkEmail,
    checkPdfFile: checkPdfFile,
    checkMaxLength: checkMaxLength
  };
})();
