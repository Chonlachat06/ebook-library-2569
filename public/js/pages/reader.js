/* ============================================================
   pages/reader.js — ตัวอ่าน E-Book ออนไลน์ (library/read.html)
   ------------------------------------------------------------
   - โหลด EPUB จาก /api/library/:id/epub?inline=1 เป็น binary
     (โหมด inline ไม่นับยอดดาวน์โหลด)
   - เรนเดอร์ด้วย epub.js (self-host ใน /js/vendor — ไม่ใช้ CDN)
   - EPUB ของระบบเป็นแบบ Fixed Layout → พลิกทีละหน้าเหมือนหนังสือจริง
   - คีย์ลัด: ลูกศรซ้าย = ก่อนหน้า, ลูกศรขวา = ถัดไป
   ============================================================ */
(function () {
  'use strict';

  var id = parseInt(new URLSearchParams(window.location.search).get('id'), 10);
  var view = document.getElementById('reader-view');
  var loading = document.getElementById('reader-loading');
  var errorBox = document.getElementById('reader-error');
  var errorText = document.getElementById('reader-error-text');
  var titleEl = document.getElementById('reader-title');
  var pageEl = document.getElementById('reader-page');
  var backBtn = document.getElementById('reader-back-btn');
  var errorBack = document.getElementById('reader-error-back');
  var prevBtn = document.getElementById('reader-prev-btn');
  var nextBtn = document.getElementById('reader-next-btn');

  var book = null;
  var rendition = null;
  var totalSections = 0;

  function detailUrl() { return '/library/book.html?id=' + id; }

  function fail(msg) {
    loading.hidden = true;
    view.style.display = 'none';
    errorBox.hidden = false;
    errorText.textContent = msg;
    errorBack.href = id ? detailUrl() : '/library/';
  }

  if (!id || !view) { fail('ไม่พบรหัสผลงาน'); return; }
  if (typeof window.ePub !== 'function' || typeof window.JSZip !== 'function') {
    fail('โหลดตัวอ่าน E-Book (epub.js) ไม่สำเร็จ — ลองรีเฟรชหน้านี้อีกครั้ง');
    return;
  }

  backBtn.href = detailUrl();

  /* ชื่อเรื่อง + ชื่อแท็บจาก API (แค่ตกแต่ง — เนื้อหายังต้องรอ EPUB) */
  API.get('/api/library/' + id).then(function (res) {
    if (res.status !== 200) return;
    titleEl.textContent = res.body.title;
    document.title = res.body.title + ' (อ่านออนไลน์) | คลัง E-Book โครงงานและงานวิจัย';
    var crumb = document.getElementById('breadcrumb-book');
    if (crumb) crumb.textContent = res.body.title;
  });

  /* ดึงไฟล์ EPUB เป็น binary แล้วเปิดด้วย epub.js */
  fetch('/api/library/' + id + '/epub?inline=1', {
    headers: { 'Accept': 'application/epub+zip' }
  }).then(function (res) {
    if (res.status !== 200) {
      throw new Error('โหลดไฟล์ E-Book ไม่สำเร็จ (HTTP ' + res.status +
        ') — ผลงานอาจยังไม่ถูกเผยแพร่');
    }
    return res.arrayBuffer();
  }).then(function (buf) {
    loading.textContent = 'กำลังเปิดหนังสือ…';
    book = window.ePub(buf);

    /* Fixed Layout: กว้างเต็มพื้นที่ สูงเต็มพื้นที่ พลิกทีละหน้าเดียว */
    rendition = book.renderTo(view, {
      width: '100%',
      height: '100%',
      flow: 'paginated',
      spread: 'none',
      allowScriptedContent: false
    });
    rendition.display();

    /* นับจำนวนหน้าทั้งเล่ม (FXL: 1 ส่วนเนื้อหา = 1 หน้า) */
    book.ready.then(function () {
      var items = book.spine && book.spine.spineItems;
      if (items && items.length) totalSections = items.length;
      updateIndicator();
    }).catch(function () { /* ไม่มีผลต่อการอ่าน */ });

    rendition.on('relocated', function (loc) {
      currentIndex = (loc && loc.start && typeof loc.start.index === 'number')
        ? loc.start.index + 1 : null;
      updateIndicator();
    });
  }).catch(function (err) {
    fail(err && err.message ? err.message : 'เปิด E-Book ไม่สำเร็จ');
  });

  /* ---------- ตัวชี้หน้า ---------- */
  var currentIndex = null;

  function updateIndicator() {
    if (currentIndex && totalSections) {
      pageEl.textContent = currentIndex + ' / ' + totalSections;
    }
  }

  /* ---------- คำสั่งพลิกหน้า ---------- */
  function goPrev() { if (rendition) rendition.prev(); }
  function goNext() { if (rendition) rendition.next(); }

  prevBtn.addEventListener('click', goPrev);
  nextBtn.addEventListener('click', goNext);

  document.addEventListener('keydown', function (e) {
    if (errorBox && !errorBox.hidden) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
  });
})();
