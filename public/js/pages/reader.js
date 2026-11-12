/* ============================================================
   pages/reader.js — ตัวอ่าน E-Book ออนไลน์ (library/read.html)
   ------------------------------------------------------------
   - โหลด EPUB จาก /api/library/:id/epub?inline=1 เป็น binary
     (โหมด inline ไม่นับยอดดาวน์โหลด)
   - เรนเดอร์ด้วย epub.js (self-host ใน /js/vendor — ไม่ใช้ CDN)
   - แสดง "ฉากเปิดปก" ก่อนเข้าสู่เนื้อหา: ปกหนังสือ + ปุ่มเปิดหนังสือ
     แล้วจึงพลิกเข้าหน้าแรกของเล่ม (ใช้ได้กับทุกเล่ม ทุกประเภท)
   - EPUB ของระบบเป็น Fixed Layout → พลิกทีละหน้าเหมือนหนังสือจริง
     และจัดหน้าให้อยู่กลางพื้นที่อ่าน (ไม่ชิดซ้าย) ทุกครั้งที่เปลี่ยนหน้า
   - คีย์ลัด: ลูกศรซ้าย = ก่อนหน้า, ลูกศรขวา = ถัดไป
     (ตอนยังไม่เปิดปก: Enter/Space = เปิดหนังสือ)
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

  /* ฉากเปิดปก */
  var cover = document.getElementById('reader-cover');
  var coverBook = document.getElementById('reader-cover-book');
  var coverFace = document.getElementById('reader-cover-face');
  var coverImg = document.getElementById('reader-cover-img');
  var coverFallback = document.getElementById('reader-cover-fallback');
  var coverFallbackTitle = document.getElementById('reader-cover-fallback-title');
  var coverFallbackYear = document.getElementById('reader-cover-fallback-year');
  var coverTitle = document.getElementById('reader-cover-title');
  var openBtn = document.getElementById('reader-open-btn');

  var book = null;
  var rendition = null;
  var totalSections = 0;
  var bookReady = false;
  var bookOpened = false;
  var hasFailed = false;
  var reduceMotion = !!(window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function detailUrl() { return '/library/book.html?id=' + id; }

  function fail(msg) {
    hasFailed = true;
    loading.hidden = true;
    if (cover) cover.hidden = true;
    view.style.display = 'none';
    errorBox.hidden = false;
    errorText.textContent = msg;
    errorBack.href = id ? detailUrl() : '/library/';
  }

  /* ---------- ฉากเปิดปก ---------- */
  function showCover(work) {
    if (!cover || hasFailed) return;

    var title = (work && work.title) || 'E-Book';
    coverTitle.textContent = title;
    coverFallbackTitle.textContent = title;
    coverFallbackYear.textContent = work && work.academicYear
      ? 'ปีการศึกษา ' + work.academicYear : '';

    /* ใช้รูปปกจริงถ้ามี — ถ้าโหลดไม่ขึ้นค่อยใช้ปกสำรองที่จัดวางด้วย CSS */
    if (work && work.hasCover) {
      coverImg.onerror = function () {
        coverImg.hidden = true;
        coverFallback.hidden = false;
      };
      coverImg.src = '/api/library/' + id + '/cover';
      coverImg.hidden = false;
      coverFallback.hidden = true;
    } else {
      coverImg.hidden = true;
      coverFallback.hidden = false;
    }

    cover.hidden = false;
    loading.hidden = true;
    updateOpenButton();
  }

  function updateOpenButton() {
    if (!openBtn) return;
    openBtn.disabled = !bookReady || bookOpened;
    openBtn.textContent = bookReady ? 'เปิดหนังสือ' : 'กำลังเตรียมหนังสือ…';
  }

  function openBook() {
    if (!bookReady || bookOpened || !cover || cover.hidden) return;
    bookOpened = true;
    openBtn.disabled = true;
    cover.classList.add('reader-cover--opening');
    coverBook.classList.add('is-opening');

    window.setTimeout(function () {
      cover.hidden = true;
      cover.classList.remove('reader-cover--opening');
      coverBook.classList.remove('is-opening');
      centerPage();
      if (nextBtn) nextBtn.focus();
    }, reduceMotion ? 0 : 820);
  }

  if (!id || !view) { fail('ไม่พบรหัสผลงาน'); return; }
  if (typeof window.ePub !== 'function' || typeof window.JSZip !== 'function') {
    fail('โหลดตัวอ่าน E-Book (epub.js) ไม่สำเร็จ — ลองรีเฟรชหน้านี้อีกครั้ง');
    return;
  }

  backBtn.href = detailUrl();
  openBtn.addEventListener('click', openBook);
  coverFace.addEventListener('click', openBook);

  /* แสดงฉากเปิดปกทันที — รายละเอียดจะเติมเมื่อ API ตอบกลับ */
  showCover({ title: 'กำลังเปิดหนังสือ…', hasCover: true });

  /* ชื่อเรื่อง + ข้อมูลปกจาก API (แค่ตกแต่ง — เนื้อหายังต้องรอ EPUB) */
  API.get('/api/library/' + id).then(function (res) {
    if (res.status !== 200) {
      showCover({ title: titleEl.textContent, hasCover: true });
      return;
    }
    titleEl.textContent = res.body.title;
    document.title = res.body.title + ' (อ่านออนไลน์) | คลัง E-Book โครงงานและงานวิจัย';
    var crumb = document.getElementById('breadcrumb-book');
    if (crumb) crumb.textContent = res.body.title;
    showCover(res.body);
  }).catch(function () {
    /* API ขัดข้องแต่ไฟล์ EPUB อาจยังเปิดได้ — อย่างน้อยให้มีฉากเปิดปก */
    showCover({ title: titleEl.textContent, hasCover: true });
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

    rendition.on('relocated', function (loc) {
      currentIndex = (loc && loc.start && typeof loc.start.index === 'number')
        ? loc.start.index + 1 : null;
      updateIndicator();
    });

    /* จัดหน้าให้อยู่กลางทุกครั้งที่เรนเดอร์/เปลี่ยนขนาดหน้าจอ */
    rendition.on('rendered', function () {
      window.setTimeout(centerPage, 0);
      window.setTimeout(centerPage, 80);
    });
    rendition.on('resized', function () { window.setTimeout(centerPage, 0); });

    rendition.display().then(function () {
      bookReady = true;
      updateOpenButton();
      centerPage();
    }).catch(function (err) {
      fail(err && err.message ? err.message : 'เปิด E-Book ไม่สำเร็จ');
    });

    /* นับจำนวนหน้าทั้งเล่ม (FXL: 1 ส่วนเนื้อหา = 1 หน้า) */
    book.ready.then(function () {
      var items = book.spine && book.spine.spineItems;
      if (items && items.length) totalSections = items.length;
      updateIndicator();
    }).catch(function () { /* ไม่มีผลต่อการอ่าน */ });
  }).catch(function (err) {
    fail(err && err.message ? err.message : 'เปิด E-Book ไม่สำเร็จ');
  });

  /* ---------- จัดหน้าให้อยู่กลางพื้นที่อ่าน ----------
     EPUB จาก pdf2htmlEX วาง #page-container ไว้ left:0 และ epub.js
     ย่อทั้งเอกสารด้วย transform-origin: top left ทำให้หน้าไปชิดซ้าย
     วิธีแก้: วัดความกว้างจริงของ body ใน iframe แล้วเลื่อน html
     ด้วย margin-left ให้หน้า (ที่ถูกย่อแล้ว) อยู่กึ่งกลางพอดี          */
  function centerPage() {
    if (!rendition || typeof rendition.getContents !== 'function') return;
    var contents = rendition.getContents();
    for (var i = 0; i < contents.length; i++) {
      var doc;
      var frame;
      try {
        doc = contents[i].document;
        frame = contents[i].window.frameElement;
      } catch (e) { continue; }
      if (!doc || !doc.body || !doc.documentElement) continue;

      var html = doc.documentElement;

      /* ล้างค่าที่เราเคยใส่ไว้ก่อนวัดใหม่ กันการเลื่อนซ้ำซ้อน */
      if (html.getAttribute('data-reader-centered') === '1') {
        html.style.marginLeft = '';
        html.removeAttribute('data-reader-centered');
      }

      var viewWidth = (frame && frame.clientWidth) || view.clientWidth;
      var rect = doc.body.getBoundingClientRect();
      if (!viewWidth || !rect.width) continue;

      var gap = viewWidth - rect.width;
      /* หน้าเต็มความกว้าง (EPUB แบบ reflow) ไม่ต้องจัดกลาง */
      if (gap <= 4) continue;

      var shift = (gap / 2) - rect.left;
      if (Math.abs(shift) < 1) continue;
      html.style.marginLeft = shift + 'px';
      html.setAttribute('data-reader-centered', '1');
    }
  }

  var centerTimer = null;
  window.addEventListener('resize', function () {
    window.clearTimeout(centerTimer);
    centerTimer = window.setTimeout(centerPage, 120);
  });

  /* ---------- ตัวชี้หน้า ---------- */
  var currentIndex = null;

  function updateIndicator() {
    if (currentIndex && totalSections) {
      pageEl.textContent = currentIndex + ' / ' + totalSections;
    }
  }

  /* ---------- คำสั่งพลิกหน้า ---------- */
  function goPrev() {
    if (!bookOpened || !rendition) return;
    rendition.prev();
  }
  function goNext() {
    if (!bookOpened || !rendition) return;
    rendition.next();
  }

  prevBtn.addEventListener('click', goPrev);
  nextBtn.addEventListener('click', goNext);

  document.addEventListener('keydown', function (e) {
    if (errorBox && !errorBox.hidden) return;

    /* ยังไม่เปิดปก: Enter/Space = เปิดหนังสือ */
    if (cover && !cover.hidden) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        openBook();
      }
      return;
    }

    if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); }
    if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); }
  });
})();
