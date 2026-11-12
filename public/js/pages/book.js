/* ============================================================
   pages/book.js — รายละเอียดผลงานในคลังสาธารณะ (library/book.html)
   ============================================================ */
(function () {
  'use strict';

  Auth.require(['student', 'teacher', 'admin']).then(function (user) {
    if (!user) return;
  });

  var id = parseInt(new URLSearchParams(window.location.search).get('id'), 10);

  function notFound() {
    var main = document.getElementById('main-content');
    if (main) {
      main.innerHTML =
        '<section class="panel"><h2>ไม่พบผลงานนี้ในคลัง</h2>' +
        '<p>ผลงานอาจยังไม่ถูกเผยแพร่ หรือถูกลบออกจากระบบ</p>' +
        '<p><a class="btn btn-primary" href="/library/">กลับชั้นหนังสือ</a></p></section>';
    }
  }

  if (!id) { notFound(); return; }

  API.get('/api/library/' + id).then(function (res) {
    if (res.status !== 200) { notFound(); return; }
    var w = res.body;
    document.title = w.title + ' | คลัง E-Book โครงงานและงานวิจัย';
    document.getElementById('book-title').textContent = w.title;
    document.getElementById('breadcrumb-department').textContent = w.departmentName;
    document.getElementById('breadcrumb-book').textContent = w.title;
    document.getElementById('book-authors').textContent = w.memberNames.join(', ');
    document.getElementById('book-advisor').textContent = w.advisorName;
    document.getElementById('book-department').textContent = w.departmentName;
    document.getElementById('book-year').textContent = 'ปีการศึกษา ' + w.academicYear;
    document.getElementById('book-keywords').textContent = w.keywords || '—';
    document.getElementById('book-type').textContent = w.docType === 'research' ? 'งานวิจัย' : 'โครงงาน';
    document.getElementById('book-abstract').textContent = w.abstract || '—';
    document.getElementById('book-cover-year').textContent = 'ปีการศึกษา ' + w.academicYear;

    /* ปกใหญ่ = รูปปกจริงจาก EPUB (โหลดไม่ได้กลับเป็นปกสีเริ่มต้น) */
    UI.insertCoverImg(document.getElementById('book-cover'), w);

    /* ข้อมูลเล่มเสริม (Phase 7) */
    document.getElementById('book-epub-size').textContent =
      w.epub && w.epub.sizeBytes ? UI.fmtBytes(w.epub.sizeBytes) : '—';
    document.getElementById('book-pages').textContent =
      w.fileChecks && w.fileChecks.pages ? w.fileChecks.pages + ' หน้า' : '—';
    document.getElementById('book-published').textContent =
      w.publishedAt ? UI.fmtDate(w.publishedAt) : '—';
    document.getElementById('book-downloads').textContent =
      (w.downloadCount || 0) + ' ครั้ง';

    var st = document.getElementById('book-status');
    st.outerHTML = UI.statusBadge(w.status);

    var epubBtn = document.getElementById('download-epub-btn');
    epubBtn.href = '#';
    epubBtn.addEventListener('click', function (e) {
      e.preventDefault();
      API.download('/api/library/' + id + '/epub', w.epub ? w.epub.fileName : 'book.epub');
    });
    /* อ่านออนไลน์ด้วย epub.js (Phase 7) */
    var readBtn = document.getElementById('read-online-btn');
    readBtn.href = '/library/read.html?id=' + id;
    var pdfBtn = document.getElementById('download-pdf-btn');
    pdfBtn.addEventListener('click', function (e) {
      e.preventDefault();
      API.download('/api/library/' + id + '/pdf', w.file ? w.file.fileName : 'book.pdf');
    });

    /* ความคิดเห็นของอาจารย์ */
    var list = document.getElementById('review-list');
    list.innerHTML = '';
    if (!w.reviews.length) {
      var li = document.createElement('li');
      li.textContent = 'ยังไม่มีความคิดเห็นที่เผยแพร่สำหรับเล่มนี้';
      list.appendChild(li);
    } else {
      w.reviews.forEach(function (r) {
        var li = document.createElement('li');
        li.innerHTML =
          '<div class="review-head"><strong>' + UI.esc(r.reviewerName) + '</strong>' +
          ' <span class="review-date">' + UI.fmtDate(r.createdAt) + '</span></div>' +
          '<p class="review-comment">' + UI.esc(r.comment) + '</p>';
        list.appendChild(li);
      });
    }
  });

  /* ผลงานอื่นในแผนกเดียวกัน */
  API.get('/api/library/' + id + '/related').then(function (res) {
    if (res.status !== 200) return;
    var box = document.getElementById('related-books');
    if (!box) return;
    box.innerHTML = '';
    if (!res.body.length) {
      box.innerHTML = '<p class="empty-state">ยังไม่มีผลงานอื่นในแผนกนี้ที่เผยแพร่แล้ว</p>';
      return;
    }
    res.body.forEach(function (w) {
      var card = document.createElement('article');
      card.className = 'book-card';
      card.innerHTML =
        '<a href="/library/book.html?id=' + w.id + '" class="book-cover-link">' +
        '  <div class="book-cover cover-published"><span class="book-cover-year">ปีการศึกษา ' + UI.esc(w.academicYear) + '</span></div>' +
        '</a>' +
        '<div class="book-card-info">' +
        '  <h3 class="book-title"><a href="/library/book.html?id=' + w.id + '">' + UI.esc(w.title) + '</a></h3>' +
        '  <p class="book-authors">' + UI.esc((w.memberNames || []).join(', ')) + '</p>' +
        '  <p class="book-meta">' + UI.esc(w.departmentName || '') + '</p>' +
        '</div>';
      UI.insertCoverImg(card.querySelector('.book-cover'), w);
      box.appendChild(card);
    });
  });
})();
