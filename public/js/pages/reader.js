/* ============================================================
   pages/reader.js — ตัวอ่าน E-Book ออนไลน์ (library/read.html)
   ------------------------------------------------------------
   - โหลด EPUB จาก /api/library/:id/epub?inline=1 (ไม่นับยอดดาวน์โหลด)
   - เรนเดอร์ด้วย epub.js (self-host ใน /js/vendor — ไม่ใช้ CDN)
   - ฉากเปิดปกก่อนอ่าน: ปกจริง/ปกสำรอง + อนิเมชันปกหมุนเปิด
   - จอใหญ่ = เปิดหนังสือสองหน้า (spread) เหมือนเล่มจริง
     จอเล็ก = หน้าละหน้า — ใช้ได้กับทุกเล่ม ทุกขนาดจอ
   - อ่านอัตราส่วนหน้าจริงจากเล่ม (viewport / page size ของ EPUB)
     แล้วจัดเวทีหนังสือให้ได้สัดส่วนเดียวกับเล่ม ไม่บิดเบี้ยว
   - เติม page-spread-left/right ให้ spine ของ EPUB Fixed Layout
     และขยายการจับคู่หน้าให้หน้าแรกเปิดเป็นสองหน้าได้จริง
   - พลิกหน้าด้วยปุ่ม, ลูกศรซ้าย-ขวา, คลิกซ้าย/ขวาของเล่ม
     หรือปัดนิ้วบนมือถือ พร้อมแอนิเมชันแผ่นกระดาษพลิก
   - เต็มหน้าจอด้วยปุ่มหรือคีย์ F
   ============================================================ */
(function () {
  'use strict';

  /* กว้างขั้นต่ำของพื้นที่อ่านก่อนเปิดแบบสองหน้า (ต้องตรงกับ minSpreadWidth ของ epub.js) */
  var SPREAD_MIN_WIDTH = 560;
  var PAGE_RATIO = 0.7071;     /* ค่าเริ่มต้น: หน้า A4 แนวตั้ง */
  var MAX_SPREAD_WIDTH = 1280;
  var MAX_SINGLE_WIDTH = 820;

  var id = parseInt(new URLSearchParams(window.location.search).get('id'), 10);
  var view = document.getElementById('reader-view');
  var stage = document.getElementById('reader-stage');
  var shell = document.getElementById('reader-shell');
  var spine = document.getElementById('reader-spine');
  var flip = document.getElementById('reader-flip');
  var progress = document.getElementById('reader-progress');
  var progressBar = document.getElementById('reader-progress-bar');
  var loading = document.getElementById('reader-loading');
  var errorBox = document.getElementById('reader-error');
  var errorText = document.getElementById('reader-error-text');
  var titleEl = document.getElementById('reader-title');
  var pageEl = document.getElementById('reader-page');
  var backBtn = document.getElementById('reader-back-btn');
  var errorBack = document.getElementById('reader-error-back');
  var prevBtn = document.getElementById('reader-prev-btn');
  var nextBtn = document.getElementById('reader-next-btn');
  var fsBtn = document.getElementById('reader-fullscreen-btn');
  var toolbar = document.querySelector('.reader-toolbar');
  var navBar = document.querySelector('.main-nav');
  var zonePrev = document.getElementById('reader-zone-prev');
  var zoneNext = document.getElementById('reader-zone-next');
  var hint = document.getElementById('reader-hint');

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
  var currentIndex = null;
  var currentEndIndex = null;
  var lastAtStart = true;
  var lastAtEnd = false;
  var flipTimer = null;
  var resizedTimer = null;
  var pageRatio = PAGE_RATIO;   /* สัดส่วนหน้า (กว้าง/สูง) ที่อ่านได้จากเล่มจริง */
  var reduceMotion = !!(window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function detailUrl() { return '/library/book.html?id=' + id; }

  function isFullscreen() {
    return !!(document.fullscreenElement && document.fullscreenElement === shell);
  }

  function fail(msg) {
    if (hasFailed) return;
    hasFailed = true;
    loading.hidden = true;
    if (cover) cover.hidden = true;
    view.style.display = 'none';
    errorBox.hidden = false;
    errorText.textContent = msg;
    errorBack.href = id ? detailUrl() : '/library/';
  }

  /* ============================================================
     1) ขนาดเวทีหนังสือ — คุมทั้งสองหน้า/หน้าเดียวจากที่เดียวกัน
     ------------------------------------------------------------
     ใช้พื้นที่จริงของหน้าจอ: ความกว้างจาก shell, ความสูงจาก
     viewport หักแถบเมนู/แถบเครื่องมือ/แถบความคืบหน้า
     แล้วจัดหน้าตามอัตราส่วนจริงของหนังสือแต่ละเล่ม
     ============================================================ */
  function readPadding(el) {
    if (!el) return 0;
    var cs = window.getComputedStyle(el);
    return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  }

  function layoutStage() {
    if (!stage || !shell) return;

    var availW = Math.max(220, shell.clientWidth - readPadding(shell));

    var navH = navBar ? navBar.offsetHeight : 0;
    var toolbarH = toolbar ? toolbar.offsetHeight : 0;
    var availH;
    if (isFullscreen()) {
      availH = Math.max(240, window.innerHeight - 96);
    } else {
      availH = Math.max(260, window.innerHeight - navH - toolbarH - 96);
    }

    var ratio = (pageRatio >= 0.35 && pageRatio <= 3.2) ? pageRatio : PAGE_RATIO;
    var spreadRatio = ratio * 2;
    var spreadW = Math.min(availW, availH * spreadRatio, MAX_SPREAD_WIDTH);
    var singleW = Math.min(availW, availH * ratio, MAX_SINGLE_WIDTH);

    var spread = spreadW >= SPREAD_MIN_WIDTH;
    var w = spread ? spreadW : singleW;
    var h = w / (spread ? spreadRatio : ratio);

    /* กันไม่ให้สูงเกินพื้นที่จริง (จอเตี้ยมาก / เปิดเต็มหน้าจอ) */
    if (h > availH) {
      h = availH;
      w = h * (spread ? spreadRatio : ratio);
    }

    /* ปัดเป็นจำนวนเต็มเพื่อไม่ให้ epub.js กับ CSS คำนวณคนละค่า */
    w = Math.round(w);
    h = Math.round(h);

    stage.style.width = w + 'px';
    stage.style.height = h + 'px';
    stage.setAttribute('data-mode', spread ? 'spread' : 'single');
    stage.classList.toggle('reader-stage--spread', spread);
    stage.classList.toggle('reader-stage--single', !spread);
    if (spine) spine.hidden = !spread;
    if (progress) progress.style.width = w + 'px';

    updateFullscreenScale();
  }

  /* ให้ epub.js รู้ว่าตอนนี้ควรจับคู่หน้าหรือไม่ (ค่าเดียวกับ layoutStage) */
  function syncSpreadSetting() {
    if (!rendition) return;
    var settings = rendition.settings || (rendition.manager && rendition.manager.settings);
    if (settings) settings.minSpreadWidth = SPREAD_MIN_WIDTH;
  }

  /* ============================================================
     2) ฉากเปิดปก
     ============================================================ */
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

  function setZonesEnabled(on) {
    if (zonePrev) zonePrev.disabled = !on || lastAtStart;
    if (zoneNext) zoneNext.disabled = !on || lastAtEnd;
  }

  /* เลื่อนหน้าไปยังจุดที่เห็นหนังสือได้เต็มเล่ม (เฉพาะเมื่อจำเป็น)
     เลื่อนที่แถบเครื่องมือ (ไม่ใช่ตัวเล่ม) เพื่อให้ปุ่มพลิกหน้ายังเห็นอยู่ */
  function revealBook() {
    if (!shell || isFullscreen()) return;
    var navH = navBar ? navBar.offsetHeight : 0;
    var anchor = toolbar || shell;
    anchor.style.scrollMarginTop = (navH + 8) + 'px';

    var rect = shell.getBoundingClientRect();
    var viewportBottom = window.innerHeight;
    var needsScroll = rect.bottom > viewportBottom - 8 || rect.top < navH;

    if (!needsScroll) return;
    try {
      anchor.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    } catch (e) {
      anchor.scrollIntoView();
    }
  }

  function openBook() {
    if (!bookReady || bookOpened || !cover || cover.hidden) return;
    bookOpened = true;
    openBtn.disabled = true;
    cover.classList.add('reader-cover--opening');
    coverBook.classList.add('is-opening');
    stage.classList.add('reader-stage--opening');

    window.setTimeout(function () {
      cover.hidden = true;
      cover.classList.remove('reader-cover--opening');
      coverBook.classList.remove('is-opening');
      stage.classList.remove('reader-stage--opening');
      stage.classList.add('reader-stage--open');
      setZonesEnabled(true);
      layoutStage();
      if (rendition) rendition.resize();
      applyReadingInsets();
      revealBook();
      if (nextBtn) nextBtn.focus({ preventScroll: true });
    }, reduceMotion ? 0 : 820);
  }

  /* ============================================================
     3) โหลด EPUB + สร้าง rendition
     ============================================================ */
  if (!id || !view) { fail('ไม่พบรหัสผลงาน'); return; }
  if (typeof window.ePub !== 'function' || typeof window.JSZip !== 'function') {
    fail('โหลดตัวอ่าน E-Book (epub.js) ไม่สำเร็จ — ลองรีเฟรชหน้านี้อีกครั้ง');
    return;
  }

  layoutStage();
  backBtn.href = detailUrl();
  openBtn.addEventListener('click', openBook);
  coverFace.addEventListener('click', openBook);
  if (hint) {
    hint.innerHTML = 'คลิกซ้าย/ขวาของเล่ม หรือใช้ปุ่มลูกศรซ้าย–ขวาเพื่อพลิกหน้า · ' +
      'กด <kbd>F</kbd> เต็มหน้าจอ · <kbd>Esc</kbd> ออก';
  }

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

    rendition = book.renderTo(view, {
      width: '100%',
      height: '100%',
      flow: 'paginated',
      spread: 'auto',
      minSpreadWidth: SPREAD_MIN_WIDTH,
      allowScriptedContent: false
    });
    syncSpreadSetting();

    /* ล้างระยะขอบ default ของ iframe (8px) แล้วผูกคีย์ลัดในเล่ม */
    rendition.hooks.content.register(function (contents) {
      try {
        var doc = contents.document;
        if (!doc) return;
        if (doc.head && !doc.querySelector('style[data-reader-reset]')) {
          var style = doc.createElement('style');
          style.setAttribute('data-reader-reset', '1');
          style.textContent =
            'html,body{margin:0!important;padding:0!important;}' +
            'body{overflow:hidden!important;}';
          doc.head.appendChild(style);
        }
        doc.addEventListener('keydown', handleKeydown);
      } catch (e) { /* iframe ยังไม่พร้อม — ข้ามไป */ }
    });

    rendition.on('relocated', onRelocated);

    /* จัดหน้าให้อยู่กลางทุกครั้งที่เรนเดอร์/เปลี่ยนขนาดหน้าจอ */
    rendition.on('rendered', function () {
      window.setTimeout(applyReadingInsets, 0);
      window.setTimeout(applyReadingInsets, 90);
    });
    rendition.on('resized', function () {
      window.setTimeout(applyReadingInsets, 0);
      window.setTimeout(applyReadingInsets, 90);
    });

    book.ready.then(function () {
      return readRatioFromBook();
    }).then(function (ratio) {
      if (ratio) {
        pageRatio = ratio;
        layoutStage();
      }
      injectSpreadProperties();
      totalSections = (book.spine && book.spine.spineItems)
        ? book.spine.spineItems.length : 0;
      updateIndicator();
      /* manager ถูกสร้างใน rendition.start() — รอให้พร้อมก่อนขยายการจับคู่หน้า */
      return rendition.started;
    }).then(function () {
      patchSpreadPairing();
      return rendition.display();
    }).then(function () {
      bookReady = true;
      updateOpenButton();
      applyReadingInsets();
    }).catch(function (err) {
      fail(err && err.message ? err.message : 'เปิด E-Book ไม่สำเร็จ');
    });
  }).catch(function (err) {
    fail(err && err.message ? err.message : 'เปิด E-Book ไม่สำเร็จ');
  });

  /* ============================================================
     3.1) อ่านอัตราส่วนหน้าจริงของหนังสือ (ก่อนแสดงหน้าแรก)
     ------------------------------------------------------------
     pdf2htmlEX เก็บขนาดหน้าไว้ใน <meta name="viewport"
     content="width=900, height=506"> ของทุกไฟล์ XHTML
     อ่านจาก spine หน้าแรกแล้วจัดเวทีให้ได้สัดส่วนเดียวกับเล่ม
     ============================================================ */
  function readRatioFromBook() {
    var first = book && book.spine && book.spine.spineItems
      ? book.spine.spineItems[0] : null;
    if (!first || typeof book.load !== 'function') return Promise.resolve(0);

    return book.load(first.href).then(function (doc) {
      if (!doc || !doc.querySelector) return 0;

      var meta = doc.querySelector('meta[name="viewport"]');
      var content = meta ? (meta.getAttribute('content') || '') : '';
      var mw = /width\s*=\s*([\d.]+)/i.exec(content);
      var mh = /height\s*=\s*([\d.]+)/i.exec(content);
      if (mw && mh && Number(mh[1]) > 0) {
        var ratio = Number(mw[1]) / Number(mh[1]);
        if (ratio >= 0.35 && ratio <= 3.2) return ratio;
      }
      return 0;
    }).catch(function () {
      return 0;  /* อ่านไม่ได้ก็ใช้ค่า A4 เริ่มต้น */
    });
  }

  /* ============================================================
     3.2) จับคู่หน้าซ้าย-ขวาสำหรับ EPUB Fixed Layout
     ------------------------------------------------------------
     - เติม page-spread-left/right ให้ทุก section (คู่ = ซ้าย, ขวา)
       หน้าแรกอยู่ซ้ายเพื่อให้เปิดออกมาเห็นสองหน้าพร้อมกัน
     - epub.js ตั้งใจไม่จับคู่หน้า index 0 (เหมือนปกหนังสือแยกเล่ม)
       จึงขยาย handleNextPrePaginated ให้เพิ่มหน้าคู่ในรอบแรกด้วย
     ============================================================ */
  function injectSpreadProperties() {
    var items = book && book.spine ? book.spine.spineItems : null;
    if (!items || !items.length) return;

    var meta = (book.packaging && book.packaging.metadata) || {};
    var fixed = meta.layout === 'pre-paginated' || items.some(function (item) {
      return (item.properties || []).indexOf('rendition:layout-pre-paginated') >= 0;
    });
    if (!fixed) return;

    var lastEven = (items.length % 2 === 1) ? items.length - 1 : -1;
    for (var i = 0; i < items.length; i++) {
      var props = Array.isArray(items[i].properties) ? items[i].properties.slice() : [];
      props = props.filter(function (p) {
        return p !== 'page-spread-left' && p !== 'page-spread-right';
      });
      /* คี่ (index คู่) = หน้ากระดาษซ้าย, คู่ = หน้ากระดาษขวา
         ยกเว้นหน้าเดี่ยวท้ายเล่มให้อยู่ขวาเหมือนหนังสือจริง */
      props.push(i === lastEven ? 'page-spread-right'
        : (i % 2 === 0 ? 'page-spread-left' : 'page-spread-right'));
      items[i].properties = props;
    }
  }

  function patchSpreadPairing() {
    if (!rendition || !rendition.manager) return;
    var manager = rendition.manager;
    if (manager.__readerPairPatched) return;
    manager.__readerPairPatched = true;

    manager.handleNextPrePaginated = function (forceRight, section, addSection) {
      var layout = this.layout || {};
      if (layout.name !== 'pre-paginated' || !(layout.divisor > 1)) return;
      if (forceRight) return;
      var next = section.next();
      if (next && (next.properties || []).indexOf('page-spread-left') === -1) {
        return addSection.call(this, next);
      }
    };
  }

  /* ============================================================
     4) จัดหน้าใน iframe
     ------------------------------------------------------------
     - หน้าเดียว: ถ้ากระดาษแคบกว่ากรอบ ให้จัดกึ่งกลางแนวนอน
     - สองหน้า: epub.js ชิดสันให้แล้ว ห้ามเลื่อนแนวนอนทับ
     - ทั้งสองโหมด: จัดกึ่งกลางแนวตั้ง
     ============================================================ */
  function applyReadingInsets() {
    if (!rendition || typeof rendition.getContents !== 'function') return;
    var contents = rendition.getContents();
    var spread = stage.getAttribute('data-mode') === 'spread';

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
      if (html.getAttribute('data-reader-centered-y') === '1') {
        html.style.marginTop = '';
        html.removeAttribute('data-reader-centered-y');
      }

      var viewWidth = (frame && frame.clientWidth) || view.clientWidth;
      var viewHeight = (frame && frame.clientHeight) || view.clientHeight;
      var rect = doc.body.getBoundingClientRect();
      if (!viewWidth || !rect.width) continue;

      if (!spread) {
        var gapX = viewWidth - rect.width;
        /* หน้าเต็มความกว้าง (EPUB แบบ reflow) ไม่ต้องจัดกลาง */
        if (gapX > 4) {
          var shiftX = (gapX / 2) - rect.left;
          if (Math.abs(shiftX) >= 1) {
            html.style.marginLeft = shiftX + 'px';
            html.setAttribute('data-reader-centered', '1');
          }
        }
      }

      var gapY = viewHeight - rect.height;
      if (gapY > 4) {
        var shiftY = (gapY / 2) - rect.top;
        if (Math.abs(shiftY) >= 1) {
          html.style.marginTop = shiftY + 'px';
          html.setAttribute('data-reader-centered-y', '1');
        }
      }
    }
  }

  /* ============================================================
     5) ตัวชี้หน้า + แถบความคืบหน้า
     ============================================================ */
  function updateIndicator() {
    if (!totalSections) return;
    var start = currentIndex || 1;
    var end = currentEndIndex && currentEndIndex > start ? currentEndIndex : start;

    pageEl.textContent = (end > start ? start + '–' + end : String(start)) +
      ' / ' + totalSections;

    var pct = Math.max(1, Math.min(100, Math.round((end / totalSections) * 100)));
    if (progressBar) progressBar.style.width = pct + '%';
    if (progress) progress.setAttribute('aria-valuenow', String(pct));
  }

  function onRelocated(loc) {
    currentIndex = (loc && loc.start && typeof loc.start.index === 'number')
      ? loc.start.index + 1 : null;
    currentEndIndex = (loc && loc.end && typeof loc.end.index === 'number')
      ? loc.end.index + 1 : null;

    var atStart = !!(loc && loc.atStart);
    var atEnd = !!(loc && loc.atEnd);
    lastAtStart = atStart;
    lastAtEnd = atEnd;
    if (prevBtn) prevBtn.disabled = atStart;
    if (nextBtn) nextBtn.disabled = atEnd;
    if (zonePrev) zonePrev.disabled = atStart || !bookOpened;
    if (zoneNext) zoneNext.disabled = atEnd || !bookOpened;

    updateIndicator();
  }

  /* ============================================================
     6) พลิกหน้า + แอนิเมชันกระดาษพลิก
     ============================================================ */
  function playFlip(dir) {
    if (reduceMotion || !flip) return;
    flip.classList.remove('is-next', 'is-prev');
    /* อ่านค่า offsetWidth เพื่อให้ animation เริ่มใหม่ได้ทันที */
    void flip.offsetWidth;
    flip.classList.add(dir === 'next' ? 'is-next' : 'is-prev');
    window.clearTimeout(flipTimer);
    flipTimer = window.setTimeout(function () {
      flip.classList.remove('is-next', 'is-prev');
    }, 620);
  }

  function goPrev() {
    if (!bookOpened || !rendition) return;
    playFlip('prev');
    rendition.prev();
  }

  function goNext() {
    if (!bookOpened || !rendition) return;
    playFlip('next');
    rendition.next();
  }

  prevBtn.addEventListener('click', goPrev);
  nextBtn.addEventListener('click', goNext);
  if (zonePrev) zonePrev.addEventListener('click', goPrev);
  if (zoneNext) zoneNext.addEventListener('click', goNext);

  /* ปัดนิ้วบนจอสัมผัส */
  (function enableSwipe() {
    var startX = 0;
    var startY = 0;
    var tracking = false;

    function onStart(e) {
      if (!bookOpened || !e.touches || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }
    function onEnd(e) {
      if (!tracking || !bookOpened) return;
      tracking = false;
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      if (Math.abs(dx) < 46 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (dx < 0) goNext(); else goPrev();
    }

    stage.addEventListener('touchstart', onStart, { passive: true });
    stage.addEventListener('touchend', onEnd, { passive: true });
  })();

  /* ============================================================
     7) เต็มหน้าจอ
     ============================================================ */
  function updateFullscreenButton() {
    if (!fsBtn) return;
    var active = isFullscreen();
    fsBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    fsBtn.classList.toggle('is-active', active);
    var label = fsBtn.querySelector('.reader-fs-label');
    if (label) label.textContent = active ? 'ออกจากเต็มจอ' : 'เต็มหน้าจอ';
  }

  function updateFullscreenScale() {
    /* ระหว่างเต็มหน้าจอ stage ต้องไม่ล้นจอ */
    if (!stage) return;
    if (!isFullscreen()) {
      stage.style.transform = '';
      return;
    }
    var w = parseFloat(stage.style.width) || 0;
    var h = parseFloat(stage.style.height) || 0;
    if (w > window.innerWidth || h > window.innerHeight) {
      var scale = Math.min((window.innerWidth - 32) / w, (window.innerHeight - 120) / h, 1);
      stage.style.transform = 'scale(' + scale + ')';
      stage.style.transformOrigin = 'center center';
    } else {
      stage.style.transform = '';
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) {
      var exit = document.exitFullscreen();
      if (exit && exit.catch) exit.catch(function () { /* ไม่เป็นไร */ });
      return;
    }
    if (shell && shell.requestFullscreen) {
      var req = shell.requestFullscreen();
      if (req && req.catch) req.catch(function () { /* เบราว์เซอร์ไม่อนุญาต */ });
    }
  }

  if (fsBtn) fsBtn.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', function () {
    updateFullscreenButton();
    window.setTimeout(function () {
      layoutStage();
      if (rendition) rendition.resize();
      applyReadingInsets();
    }, 100);
  });

  /* ============================================================
     8) คีย์ลัด + ปรับขนาดหน้าจอ
     ============================================================ */
  function handleKeydown(e) {
    if (errorBox && !errorBox.hidden) return;

    /* ยังไม่เปิดปก: Enter/Space = เปิดหนังสือ */
    if (cover && !cover.hidden) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        openBook();
      }
      return;
    }

    if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev(); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); goNext(); return; }
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleFullscreen(); }
  }

  document.addEventListener('keydown', handleKeydown);

  window.addEventListener('resize', function () {
    window.clearTimeout(resizedTimer);
    resizedTimer = window.setTimeout(function () {
      layoutStage();
      if (rendition) rendition.resize();
      applyReadingInsets();
    }, 140);
  });
})();
