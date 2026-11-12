/* ============================================================
   tests/harness/phase12/reader-check.js
   ------------------------------------------------------------
   ตรวจประสบการณ์เปิดหนังสือจริงของตัวอ่าน E-Book ผ่าน Chrome
   DevTools Protocol (เรียกจาก tests/phase12-test.sh — ห้ามรันตรง ๆ)

   ตรวจ:
   - ฉากเปิดปก + ปุ่มเปิดหนังสือพร้อมใช้
   - จอใหญ่เปิดทีละหน้า: เอกสารหน้าแรกอยู่ทางขวา ครึ่งซ้ายเป็นกระดาษว่าง
   - มี iframe เดียว (ไม่จับคู่สองหน้าแบบหนังสือนิทาน)
   - สันหนังสือ แผนที่คลิกพลิกหน้า และแอนิเมชันพับหน้าจริง
   - เล่มแนวนอน (#114) และเล่มแนวตั้ง (#107) ได้สัดส่วนหน้าตรงต้นฉบับ
   - หน้าสุดท้ายของเล่ม (#113) อยู่ขวาและปุ่มถัดไปถูกปิด
   - มือถือเปิดหน้าเดียว เต็มความกว้าง และไม่มี scroll แนวนอน
   - ปุ่มก่อนหน้า/ถัดไปถูกปิดที่ขอบเล่ม
   - เต็มหน้าจอ (ถ้าเบราว์เซอร์อนุญาต — headless มักไม่ให้สิทธิ์)

   หมายเหตุ: Chrome headless ไม่ยิง requestAnimationFrame เอง
   สคริปต์จึงฉีด shim ให้ก่อนโหลดหน้า (epub.js ใช้ rAF เป็น tick)
   ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.CDP_PORT;
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SHOT_DIR = process.env.SHOT_DIR || '/tmp/opencode';
const LONG_BOOK = process.env.BOOK_ID || '114';
const SHORT_BOOK = process.env.SHORT_BOOK_ID || '113';
const PORTRAIT_BOOK = process.env.PORTRAIT_BOOK_ID || '107';
const LONG_PAGES = process.env.LONG_PAGES || '156';
const SHORT_PAGES = process.env.SHORT_PAGES || '3';
const PORTRAIT_PAGES = process.env.PORTRAIT_PAGES || '3';

let passed = 0;
let failed = 0;

function check(name, expected, actual) {
  if (String(expected) === String(actual)) {
    passed += 1;
    console.log('PASS  ' + name);
  } else {
    failed += 1;
    console.log('FAIL  ' + name);
    console.log('     คาดหวัง: ' + expected);
    console.log('     ได้รับ : ' + actual);
  }
}

function getJson(pathname) {
  return new Promise((resolve, reject) => {
    http.get('http://127.0.0.1:' + PORT + pathname, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

(async () => {
  const targets = await getJson('/json/list');
  const target = targets.find((t) => t.type === 'page');
  if (!target) throw new Error('ไม่พบ Chrome page target');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (!msg.id || !pending.has(msg.id)) return;
    const p = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(JSON.stringify(msg.error)));
    else p.resolve(msg.result);
  };
  await new Promise((resolve) => { ws.onopen = resolve; });

  function send(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  }

  async function evaluate(expression, userGesture) {
    const res = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: !!userGesture
    });
    if (res.exceptionDetails) {
      throw new Error('evaluate error: ' + JSON.stringify(res.exceptionDetails));
    }
    return res.result.value;
  }

  async function waitFor(fn, timeoutMs) {
    const started = Date.now();
    const limit = timeoutMs || 20000;
    while (Date.now() - started < limit) {
      try {
        if (await fn()) return true;
      } catch (e) { /* หน้ากำลังเปลี่ยน context — ลองใหม่ */ }
      await wait(200);
    }
    return false;
  }

  async function screenshot(name) {
    const res = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(res.data, 'base64'));
  }

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.requestAnimationFrame = function (cb) {' +
      ' return setTimeout(function () { cb(performance.now()); }, 16); };' +
      'window.cancelAnimationFrame = function (id) { clearTimeout(id); };'
  });

  const stateExpr = `(() => {
    const q = (s) => document.querySelector(s);
    const stage = q('#reader-stage');
    const view = q('#reader-view');
    const paper = q('#reader-paper');
    const shell = q('#reader-shell');
    const toolbar = q('.reader-toolbar');
    const nav = q('.main-nav');
    const sr = stage.getBoundingClientRect();
    const vr = view.getBoundingClientRect();
    const pr = paper ? paper.getBoundingClientRect() : null;
    const out = {
      mode: stage.getAttribute('data-mode'),
      stage: { w: Math.round(sr.width), h: Math.round(sr.height),
        left: Math.round(sr.left), right: Math.round(window.innerWidth - sr.right),
        top: Math.round(sr.top), bottom: Math.round(sr.bottom) },
      view: { left: Math.round(vr.left - sr.left), w: Math.round(vr.width), h: Math.round(vr.height) },
      paperHidden: paper ? paper.hidden : null,
      paperLeft: pr ? Math.round(pr.left - sr.left) : null,
      paperW: pr ? Math.round(pr.width) : null,
      shell: { w: Math.round(shell.getBoundingClientRect().width),
        top: Math.round(shell.getBoundingClientRect().top),
        bottom: Math.round(shell.getBoundingClientRect().bottom) },
      toolbarH: Math.round(toolbar.getBoundingClientRect().height),
      navH: Math.round(nav.getBoundingClientRect().height),
      scrollY: Math.round(window.scrollY),
      spineHidden: q('#reader-spine').hidden,
      frames: [],
      pageText: q('#reader-page').textContent,
      progress: q('#reader-progress').getAttribute('aria-valuenow'),
      coverVisible: !q('#reader-cover').hidden,
      errorHidden: q('#reader-error').hidden,
      flipClass: q('#reader-flip').className,
      turnClass: stage.className,
      prevDisabled: q('#reader-prev-btn').disabled,
      nextDisabled: q('#reader-next-btn').disabled,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight
    };
    document.querySelectorAll('#reader-view iframe').forEach((f) => {
      try {
        const d = f.contentDocument;
        const b = d.body.getBoundingClientRect();
        const html = d.documentElement;
        const pc = d.getElementById('page-container');
        const pr = pc ? pc.getBoundingClientRect() : null;
        const pf = d.querySelector('#page-container .pf');
        const fr = f.getBoundingClientRect();
        out.frames.push({
          ox: Math.round(fr.left - sr.left), oy: Math.round(fr.top - sr.top),
          ow: Math.round(fr.width), oh: Math.round(fr.height),
          fw: f.clientWidth, fh: f.clientHeight,
          bw: Math.round(b.width * 10) / 10,
          bh: Math.round(b.height * 10) / 10,
          left: Math.round(b.left * 10) / 10,
          top: Math.round(b.top * 10) / 10,
          ml: html.style.marginLeft || '',
          mt: html.style.marginTop || '',
          pcW: pr ? Math.round(pr.width * 10) / 10 : null,
          pcLeft: pr ? Math.round(pr.left * 10) / 10 : null,
          pcRight: pr ? Math.round(pr.right * 10) / 10 : null,
          ratio: pf && pf.offsetHeight ? Math.round((pf.offsetWidth / pf.offsetHeight) * 1000) / 1000 : null
        });
      } catch (e) { out.frames.push({ error: e.message }); }
    });
    return out;
  })()`;

  /* รอให้ navigation ไปเล่มใหม่ commit จริงก่อนวัดผล
     (กันการอ่าน DOM ของเล่มก่อนหน้าค้างอยู่ แล้วได้ผลผิดเล่ม) */
  async function navigateTo(book) {
    await send('Page.navigate', {
      url: BASE + '/library/read.html?id=' + book
    });
    return waitFor(async () => evaluate(
      `(() => {
        if (document.readyState === 'loading') return false;
        const params = new URLSearchParams(location.search);
        return params.get('id') === ${JSON.stringify(book)};
      })()`), 20000);
  }

  async function loadReader(width, height, book, label) {
    await send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 600
    });
    const committed = await navigateTo(book);
    check(label + ': เปิดหน้าเล่มที่ต้องการแล้ว', true, committed);

    const coverReady = await waitFor(async () => evaluate(
      `(() => {
        const c = document.getElementById('reader-cover');
        const t = document.getElementById('reader-cover-title');
        const b = document.getElementById('reader-open-btn');
        return !!(c && !c.hidden && t && t.textContent &&
          t.textContent !== 'รอเปิดหนังสือ…' && t.textContent !== 'กำลังเปิดหนังสือ…' &&
          b && !b.disabled);
      })()`), 25000);
    check(label + ': ฉากเปิดปกพร้อมและปุ่มเปิดหนังสือใช้ได้', true, coverReady);
    return coverReady;
  }

  async function openBook(label) {
    await evaluate(`document.getElementById('reader-open-btn').click(); true`);
    const opened = await waitFor(async () => evaluate(
      `document.getElementById('reader-cover').hidden`), 6000);
    check(label + ': คลิกเปิดปกแล้วเข้าสู่เนื้อหา', true, opened);
    await wait(900);
    return opened;
  }

  /* ============================================================
     1) เดสก์ท็อป 1440×1000 — เล่มแนวนอน 156 หน้า (#114)
     ============================================================ */
  await loadReader(1440, 1000, LONG_BOOK, 'เดสก์ท็อป 1440px');
  await screenshot('reader-cover-desktop.png');
  await openBook('เดสก์ท็อป 1440px');

  const d1 = await evaluate(stateExpr);
  check('เดสก์ท็อป 1440px: เปิดแบบหน้าเดียวทางขวา (book)', 'book', d1.mode);
  check('เดสก์ท็อป 1440px: แสดงเอกสารเพียงหนึ่งหน้า', 1, d1.frames.length);
  check('เดสก์ท็อป 1440px: เห็นสันหนังสือ', false, d1.spineHidden);
  check('เดสก์ท็อป 1440px: ตัวเล่มอยู่กึ่งกลาง (±2px)', true,
    Math.abs(d1.stage.left - d1.stage.right) <= 2);
  check('เดสก์ท็อป 1440px: ไม่มี scroll แนวนอน', d1.innerWidth, d1.scrollWidth);
  check('เดสก์ท็อป 1440px: เห็นกระดาษขาวครึ่งซ้าย', false, d1.paperHidden);
  check('เดสก์ท็อป 1440px: กระดาษซ้ายกว้างครึ่งเล่ม (±2px)', true,
    d1.paperLeft === 0 && Math.abs(d1.paperW - d1.stage.w / 2) <= 2);
  check('เดสก์ท็อป 1440px: เอกสารหน้าแรกอยู่ทางขวาของสัน', true,
    d1.frames[0] && d1.frames[0].ox >= Math.round(d1.stage.w / 2) - 2);
  check('เดสก์ท็อป 1440px: พื้นที่เอกสารชิดขวาครึ่งเล่ม', true,
    Math.abs(d1.view.left - d1.stage.w / 2) <= 2);
  check('เดสก์ท็อป 1440px: ตัวชี้หน้าเป็น 1 / ' + LONG_PAGES, true,
    new RegExp('^1 / ' + LONG_PAGES + '$').test(d1.pageText));
  check('เดสก์ท็อป 1440px: สัดส่วนหน้าตรงต้นฉบับ (1.778)', true,
    d1.frames[0] && Math.abs((d1.frames[0].ratio || 0) - 1.778) < 0.01);
  check('เดสก์ท็อป 1440px: ปุ่มก่อนหน้าถูกปิดที่หน้าแรก', true, d1.prevDisabled);
  check('เดสก์ท็อป 1440px: หน้ากระดาษอยู่กลางแนวตั้ง (±2px)', true,
    d1.frames[0] && Math.abs(d1.frames[0].top -
      (d1.frames[0].fh - d1.frames[0].bh - d1.frames[0].top)) <= 2);
  await screenshot('reader-book-desktop.png');

  /* หน้าปัจจุบันต้องเริ่มพับไปทางซ้ายทันทีหลังคลิก */
  await evaluate(`document.getElementById('reader-next-btn').click(); true`);
  const flipping = await evaluate(`(() => {
    const s = document.getElementById('reader-stage');
    return s.className.split(/\\s+/).indexOf('is-turning-next') > -1;
  })()`);
  check('เดสก์ท็อป 1440px: มีแอนิเมชันพับหน้าตอนกดถัดไป', true, flipping);
  await screenshot('reader-flip-next.png');
  await wait(1000);

  const d2 = await evaluate(stateExpr);
  check('เดสก์ท็อป 1440px: พลิกไปหน้า 2 / ' + LONG_PAGES, true,
    new RegExp('^2 / ' + LONG_PAGES + '$').test(d2.pageText));
  check('เดสก์ท็อป 1440px: ยังแสดงหน้าเดียวหลังพลิก', 1, d2.frames.length);
  check('เดสก์ท็อป 1440px: ยังอยู่กึ่งกลางหลังพลิก', true,
    Math.abs(d2.stage.left - d2.stage.right) <= 2);
  check('เดสก์ท็อป 1440px: หน้าถัดไปยังอยู่ทางขวา', true,
    d2.frames[0] && d2.frames[0].ox >= Math.round(d2.stage.w / 2) - 2);
  check('เดสก์ท็อป 1440px: แอนิเมชันจบแล้ว (คลาสถูกถอด)', false,
    /is-turning-next/.test(d2.turnClass));
  check('เดสก์ท็อป 1440px: แถบความคืบหน้าไม่ถอยหลัง', true,
    Number(d2.progress) >= Number(d1.progress));
  await screenshot('reader-book-next.png');

  await evaluate(`document.getElementById('reader-prev-btn').click(); true`);
  await wait(1000);
  const d3 = await evaluate(stateExpr);
  check('เดสก์ท็อป 1440px: ปุ่มก่อนหน้ากลับไปหน้า 1', true,
    new RegExp('^1 / ' + LONG_PAGES + '$').test(d3.pageText));

  /* คลิกโซนขวาของเล่ม (พื้นที่คลิกพลิกหน้า) */
  await evaluate(`document.getElementById('reader-zone-next').click(); true`);
  await wait(1000);
  const dZone = await evaluate(stateExpr);
  check('เดสก์ท็อป 1440px: คลิกโซนขวาของเล่มพลิกหน้าได้', true,
    new RegExp('^2 / ' + LONG_PAGES + '$').test(dZone.pageText));

  /* คีย์ลัดภายใน iframe ของหนังสือ */
  await evaluate(`(() => {
    const f = document.querySelector('#reader-view iframe');
    const d = f.contentDocument;
    d.dispatchEvent(new d.defaultView.KeyboardEvent('keydown', {
      key: 'ArrowRight', bubbles: true
    }));
    return true;
  })()`);
  await wait(1000);
  const d4 = await evaluate(stateExpr);
  check('เดสก์ท็อป 1440px: ลูกศรขวาในเล่มพลิกหน้าได้', true,
    new RegExp('^3 / ' + LONG_PAGES + '$').test(d4.pageText));

  /* ============================================================
     2) เต็มหน้าจอ (headless มักไม่ให้สิทธิ์ — รายงานเป็น SKIP)
     ============================================================ */
  const fsBefore = await evaluate(`document.fullscreenEnabled`);
  if (fsBefore) {
    const fsResult = await evaluate(`(async () => {
      try {
        await document.getElementById('reader-shell').requestFullscreen();
        return { ok: true };
      } catch (e) {
        return { ok: false, name: e.name, message: e.message };
      }
    })()`, true);
    await wait(900);
    if (fsResult.ok) {
      const fsState = await evaluate(`(() => ({
        full: !!document.fullscreenElement,
        w: document.getElementById('reader-stage').getBoundingClientRect().width,
        h: document.getElementById('reader-stage').getBoundingClientRect().height,
        iw: window.innerWidth,
        ih: window.innerHeight
      }))()`);
      check('เต็มหน้าจอ: เข้าโหมดเต็มจอได้', true, fsState.full);
      check('เต็มหน้าจอ: ตัวเล่มไม่ล้นความกว้างจอ', true, fsState.w <= fsState.iw);
      check('เต็มหน้าจอ: ตัวเล่มไม่ล้นความสูงจอ', true, fsState.h <= fsState.ih);
      await screenshot('reader-fullscreen.png');
      await evaluate(`document.exitFullscreen && document.exitFullscreen(); true`, true);
      await wait(700);
      check('เต็มหน้าจอ: ออกได้ด้วย Esc/คำสั่งออก', false,
        await evaluate(`!!document.fullscreenElement`));
    } else {
      console.log('SKIP  เต็มหน้าจอ: เบราว์เซอร์ไม่ให้สิทธิ์ (' + fsResult.message + ')');
    }
  } else {
    console.log('SKIP  เต็มหน้าจอ: เบราว์เซอร์นี้ไม่รองรับ Fullscreen API');
  }

  /* ============================================================
     3) แท็บเล็ตแนวตั้ง 768×1024 — ยังเป็นหน้าเดียวทางขวา
     ============================================================ */
  await loadReader(768, 1024, LONG_BOOK, 'แท็บเล็ต 768px');
  await openBook('แท็บเล็ต 768px');
  const t1 = await evaluate(stateExpr);
  check('แท็บเล็ต 768px: เปิดแบบหน้าเดียวทางขวา (book)', 'book', t1.mode);
  check('แท็บเล็ต 768px: แสดงเอกสารหนึ่งหน้า', 1, t1.frames.length);
  check('แท็บเล็ต 768px: เห็นกระดาษขาวครึ่งซ้าย', false, t1.paperHidden);
  check('แท็บเล็ต 768px: อยู่กึ่งกลาง (±2px)', true,
    Math.abs(t1.stage.left - t1.stage.right) <= 2);
  await screenshot('reader-tablet.png');

  /* ============================================================
     4) มือถือ 390×844 — หน้าเดียว เต็มความกว้าง
     ============================================================ */
  await loadReader(390, 844, LONG_BOOK, 'มือถือ 390px');
  await screenshot('reader-cover-mobile.png');
  await openBook('มือถือ 390px');
  const m1 = await evaluate(stateExpr);
  check('มือถือ 390px: เปิดหน้าเดียวเต็มความกว้าง (single)', 'single', m1.mode);
  check('มือถือ 390px: แสดงหนึ่งหน้า', 1, m1.frames.length);
  check('มือถือ 390px: ซ่อนสันหนังสือ', true, m1.spineHidden);
  check('มือถือ 390px: ซ่อนกระดาษว่างครึ่งซ้าย', true, m1.paperHidden);
  check('มือถือ 390px: ตัวเล่มกว้างกว่า 300px', true, m1.stage.w > 300);
  check('มือถือ 390px: หน้าเต็มความกว้างกรอบ', true,
    m1.frames[0] && Math.abs(m1.frames[0].left) <= 1 &&
    Math.abs(m1.frames[0].fw - m1.frames[0].bw) <= 1);
  check('มือถือ 390px: หน้าอยู่กลางแนวตั้ง (±2px)', true,
    m1.frames[0] && Math.abs(m1.frames[0].top -
      (m1.frames[0].fh - m1.frames[0].bh - m1.frames[0].top)) <= 2);
  check('มือถือ 390px: ไม่มี scroll แนวนอน', m1.innerWidth, m1.scrollWidth);
  check('มือถือ 390px: เห็นตัวเล่มเต็มหลังเลื่อนหน้า', true,
    m1.shell.bottom <= m1.innerHeight + 2);
  check('มือถือ 390px: แถบเครื่องมือกะทัดรัด (≤130px)', true, m1.toolbarH <= 130);
  check('มือถือ 390px: ตัวชี้หน้าเป็น 1 / ' + LONG_PAGES, true,
    new RegExp('^1 / ' + LONG_PAGES + '$').test(m1.pageText));
  await screenshot('reader-single-mobile.png');

  /* ============================================================
     5) เล่ม 3 หน้า (#113) — หน้าสุดท้ายอยู่ขวา
     ============================================================ */
  await loadReader(1440, 1000, SHORT_BOOK, 'เล่มสั้น #' + SHORT_BOOK);
  await openBook('เล่มสั้น #' + SHORT_BOOK);
  const s1 = await evaluate(stateExpr);
  check('เล่มสั้น: เปิดแบบหน้าเดียวทางขวา', 'book', s1.mode);
  check('เล่มสั้น: เริ่มหน้า 1 / ' + SHORT_PAGES, true,
    new RegExp('^1 / ' + SHORT_PAGES + '$').test(s1.pageText));
  check('เล่มสั้น: แสดงเอกสารหนึ่งหน้า', 1, s1.frames.length);
  await screenshot('reader-short-desktop.png');

  await evaluate(`document.getElementById('reader-next-btn').click(); true`);
  await wait(1000);
  await evaluate(`document.getElementById('reader-next-btn').click(); true`);
  await wait(1000);
  const s2 = await evaluate(stateExpr);
  check('เล่มสั้น: หน้าสุดท้าย 3 / ' + SHORT_PAGES, true,
    new RegExp('^3 / ' + SHORT_PAGES + '$').test(s2.pageText));
  check('เล่มสั้น: หน้าสุดท้ายแสดงหน้าเดียว', 1, s2.frames.length);
  check('เล่มสั้น: หน้าสุดท้ายอยู่ขวาของสัน', true,
    s2.frames[0] && s2.frames[0].ox >= Math.round(s2.stage.w / 2) - 2);
  check('เล่มสั้น: ปุ่มถัดไปถูกปิดที่หน้าสุดท้าย', true, s2.nextDisabled);
  await screenshot('reader-short-last.png');

  /* ============================================================
     6) เล่มแนวตั้ง (#107) — สัดส่วนหน้าตรงต้นฉบับ (EPUB 3 หน้า)
     ============================================================ */
  await loadReader(1440, 1000, PORTRAIT_BOOK, 'เล่มแนวตั้ง #' + PORTRAIT_BOOK);
  await openBook('เล่มแนวตั้ง #' + PORTRAIT_BOOK);
  const p1 = await evaluate(stateExpr);
  check('เล่มแนวตั้ง: เปิดแบบหน้าเดียวทางขวา', 'book', p1.mode);
  check('เล่มแนวตั้ง: เริ่มหน้า 1 / ' + PORTRAIT_PAGES, true,
    new RegExp('^1 / ' + PORTRAIT_PAGES + '$').test(p1.pageText));
  check('เล่มแนวตั้ง: แสดงเอกสารหนึ่งหน้า', 1, p1.frames.length);
  check('เล่มแนวตั้ง: สัดส่วนหน้าตรงต้นฉบับ (0.707)', true,
    p1.frames[0] && Math.abs((p1.frames[0].ratio || 0) - 0.707) < 0.01);
  check('เล่มแนวตั้ง: ตัวเล่มพอดีความสูงจอหลังเลื่อนหน้า', true,
    p1.stage.bottom <= p1.innerHeight);
  await screenshot('reader-portrait-desktop.png');

  console.log('');
  console.log('ผ่าน: ' + passed + ' รายการ');
  console.log('ไม่ผ่าน: ' + failed + ' รายการ');
  console.log('รวม: ' + (passed + failed) + ' รายการ');

  ws.close();
  process.exit(failed === 0 ? 0 : 1);
})().catch((err) => {
  console.error('เกิดข้อผิดพลาดระหว่างทดสอบ:', err && err.message ? err.message : err);
  process.exit(2);
});
