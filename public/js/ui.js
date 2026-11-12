/* ============================================================
   ui.js — ตัวช่วยแสดงผลที่ใช้ร่วมกันทุกหน้าของระบบคลังเอกสาร
   badge สถานะ / ปกหนังสือ / ตาราง / แบ่งหน้า / โมดัล / ข้อความ
   ============================================================ */
(function () {
  'use strict';

  /* ---------- ป้องกัน HTML injection ---------- */
  function esc(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ---------- รูปแบบข้อมูล ---------- */
  var TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  function parseTs(ts) {
    if (!ts) return null;
    var d = new Date(ts);
    return isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(ts) {
    var d = parseTs(ts);
    if (!d) return '—';
    return d.getDate() + ' ' + TH_MONTHS[d.getMonth()] + ' ' + (d.getFullYear() + 543);
  }

  function fmtDateTime(ts) {
    var d = parseTs(ts);
    if (!d) return '—';
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return fmtDate(ts) + ', ' + hh + ':' + mm + ' น.';
  }

  function fmtBytes(bytes) {
    if (bytes === null || bytes === undefined || isNaN(bytes)) return '—';
    if (bytes < 1024) return bytes + ' B';
    var units = ['KB', 'MB', 'GB', 'TB'];
    var v = bytes, i = -1;
    do { v /= 1024; i++; } while (v >= 1024 && i < units.length - 1);
    return v.toFixed(v >= 100 ? 0 : 1) + ' ' + units[i];
  }

  /* ---------- Badge สถานะ (6 สถานะ) ----------
     HTML บางหน้าใช้ convert_failed / CSS ใช้ badge-convert-failed → ต้องแปลง */
  var STATUS_LABEL = {
    submitted: 'รอตรวจ',
    returned: 'ถูกส่งกลับ',
    approved: 'อนุมัติแล้ว',
    converting: 'กำลังแปลง',
    published: 'เผยแพร่แล้ว',
    convert_failed: 'แปลงไม่สำเร็จ'
  };
  var CONV_LABEL = {
    queued: 'รอคิว', processing: 'กำลังแปลง', ocr: 'กำลัง OCR',
    success: 'สำเร็จ', failed: 'ล้มเหลว'
  };

  function normalizeStatus(s) {
    if (s === 'convert_failed' || s === 'convert-failed' || s === 'convertFailed') return 'convert_failed';
    return s;
  }

  function statusBadge(s) {
    s = normalizeStatus(s);
    return '<span class="badge badge-' + s.replace(/_/g, '-') + '">' + (STATUS_LABEL[s] || esc(s)) + '</span>';
  }

  function convBadge(s) {
    return '<span class="badge badge-conv-' + esc(s) + '">' + (CONV_LABEL[s] || esc(s)) + '</span>';
  }

  function roleBadge(role) {
    var label = { student: 'นักศึกษา', teacher: 'อาจารย์', admin: 'ผู้ดูแลระบบ' };
    return '<span class="badge badge-' + esc(role) + '">' + (label[role] || esc(role)) + '</span>';
  }

  /* ---------- ปกหนังสือ: กรมท่า = เผยแพร่แล้ว / ขาว = ยังไม่สมบูรณ์ ---------- */
  function coverClass(status) {
    return normalizeStatus(status) === 'published' ? 'cover-published' : 'cover-draft';
  }

  /* ---------- แบ่งหน้า ----------
     container: nav.pagination | result: {page,pages,total} | onPage(page) */
  function renderPagination(container, result, onPage) {
    if (!container) return;
    container.innerHTML = '';
    var page = result.page, pages = result.pages, total = result.total;
    if (pages <= 1) return;

    function link(p, text, label) {
      var a = document.createElement('a');
      a.href = '#';
      a.textContent = text;
      a.setAttribute('aria-label', label);
      a.addEventListener('click', function (e) {
        e.preventDefault();
        if (p !== page) onPage(p);
      });
      container.appendChild(a);
    }

    link(Math.max(1, page - 1), '« ก่อนหน้า', 'หน้าก่อนหน้า');
    var start = Math.max(1, page - 2);
    var end = Math.min(pages, start + 4);
    if (start > 1) {
      link(1, '1', 'หน้า 1');
      if (start > 2) container.appendChild(document.createTextNode(' … '));
    }
    for (var p = start; p <= end; p++) {
      if (p === page) {
        var cur = document.createElement('span');
        cur.textContent = p;
        cur.setAttribute('aria-current', 'page');
        container.appendChild(cur);
      } else {
        link(p, String(p), 'หน้า ' + p);
      }
    }
    if (end < pages) {
      if (end < pages - 1) container.appendChild(document.createTextNode(' … '));
      link(pages, String(pages), 'หน้าสุดท้าย');
    }
    link(Math.min(pages, page + 1), 'ถัดไป »', 'หน้าถัดไป');

    var info = document.createElement('span');
    info.className = 'pagination-info';
    info.textContent = 'ทั้งหมด ' + total + ' รายการ';
    container.appendChild(info);
  }

  /* ---------- Modal ----------
     open: ถอด hidden, จำปุ่มที่เคยโฟกัส, Esc ปิดได้ */
  var activeModal = null;

  function openModal(id) {
    var overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.hidden = false;
    activeModal = overlay;
    /* ผูก listener ครั้งเดียวต่อ modal */
    if (!overlay.dataset.bound) {
      overlay.dataset.bound = '1';
      var closeBtn = overlay.querySelector('.modal-close');
      if (closeBtn) closeBtn.addEventListener('click', function () { closeModal(id); });
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeModal(id);
      });
    }
    var firstInput = overlay.querySelector('input, select, textarea, button:not(.modal-close)');
    if (firstInput) firstInput.focus();
  }

  function closeModal(id) {
    var overlay = id ? document.getElementById(id) : activeModal;
    if (!overlay) return;
    overlay.hidden = true;
    if (activeModal === overlay) activeModal = null;
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && activeModal) closeModal(activeModal.id);
  });

  /* ---------- ข้อความฟอร์ม (.form-message) ---------- */
  function formMessage(el, text, kind) {
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.className = 'form-message' + (kind === 'error' ? ' form-message-error' : kind === 'success' ? ' form-message-success' : '');
    if (text) el.setAttribute('role', 'alert');
    else el.removeAttribute('role');
  }

  /* ---------- แถวว่างของตาราง / กล่องว่างของการ์ด ---------- */
  function emptyRow(cols, msg) {
    return '<tr class="empty-row"><td colspan="' + cols + '">' + esc(msg) + '</td></tr>';
  }

  function toggleEmpty(id, show) {
    var el = document.getElementById(id);
    if (el) el.hidden = !show;
  }

  /* ---------- อ่าน-เติมค่าลง template ของการ์ดหนังสือ ---------- */
  /* แทรกรูปปกจริงลงใน .book-cover (สกัดจาก EPUB — Phase 7)
     โหลดไม่ได้ = ลบรูป กลับไปปกสีเริ่มต้น */
  function insertCoverImg(cover, w) {
    if (!cover || !w || !w.hasCover) return;
    var img = document.createElement('img');
    img.className = 'book-cover-img';
    img.alt = 'ปกผลงาน ' + (w.title || w.id);
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = '/api/library/' + w.id + '/cover';
    img.onerror = function () {
      img.remove();
      cover.classList.remove('has-cover-img');
    };
    cover.classList.add('has-cover-img');
    cover.insertBefore(img, cover.firstChild);
  }

  function fillBookCard(tpl, w, linkPrefix) {
    var node = tpl.content.firstElementChild.cloneNode(true);
    var cover = node.querySelector('.book-cover');
    if (cover) {
      cover.className = 'book-cover ' + coverClass(w.status);
      insertCoverImg(cover, w);
      var year = cover.querySelector('.book-cover-year');
      if (year) year.textContent = 'ปีการศึกษา ' + (w.academicYear || '—');
      var statusInCover = cover.querySelector('.book-cover-status');
      if (statusInCover) statusInCover.outerHTML = statusBadge(w.status);
    }
    var coverLink = node.querySelector('.book-cover-link');
    if (coverLink) coverLink.href = linkPrefix + w.id;
    var titleLink = node.querySelector('.book-title a');
    if (titleLink) { titleLink.href = linkPrefix + w.id; titleLink.textContent = w.title; }
    var authors = node.querySelector('.book-authors');
    if (authors) authors.textContent = (w.memberNames || []).join(', ') || '—';
    var meta = node.querySelector('.book-meta');
    if (meta) meta.textContent = (w.departmentName || '') + (w.status ? ' · ' + (STATUS_LABEL[normalizeStatus(w.status)] || w.status) : '');
    return node;
  }

  /* ---------- ตัวช่วย DOM ---------- */
  function $(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsAll(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  window.UI = {
    esc: esc,
    fmtDate: fmtDate,
    fmtDateTime: fmtDateTime,
    fmtBytes: fmtBytes,
    insertCoverImg: insertCoverImg,
    statusBadge: statusBadge,
    convBadge: convBadge,
    roleBadge: roleBadge,
    coverClass: coverClass,
    normalizeStatus: normalizeStatus,
    STATUS_LABEL: STATUS_LABEL,
    CONV_LABEL: CONV_LABEL,
    renderPagination: renderPagination,
    openModal: openModal,
    closeModal: closeModal,
    formMessage: formMessage,
    emptyRow: emptyRow,
    toggleEmpty: toggleEmpty,
    fillBookCard: fillBookCard,
    $: $,
    qs: qs,
    qsAll: qsAll
  };
})();
