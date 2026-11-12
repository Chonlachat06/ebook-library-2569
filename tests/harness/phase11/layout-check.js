/* ============================================================
   tests/harness/phase11/layout-check.js
   ------------------------------------------------------------
   ตรวจ layout ตัวอ่าน E-Book จริงผ่าน Chrome DevTools Protocol
   (เรียกจาก tests/phase11-reader-test.sh — ห้ามรันตรง ๆ)

   ตรวจ:
   - ฉากเปิดปกแสดงชื่อเรื่อง + ปกจริง + ปุ่มเปิดหนังสือพร้อมใช้
   - คลิกเปิดหนังสือแล้วเข้าสู่เนื้อหา
   - หน้าเล่มอยู่กึ่งกลางพื้นที่อ่าน (desktop)
   - พลิกหน้าแล้วยังอยู่กึ่งกลาง + ตัวชี้หน้าเดินหน้า
   - มือถือ 390px: ฉากเปิดปก + หน้าเล่มกึ่งกลาง

   หมายเหตุ: Chrome headless ไม่ยิง requestAnimationFrame เอง
   สคริปต์จึงฉีด shim ให้ก่อนโหลดหน้า (epub.js ใช้ rAF เป็น tick)
   ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.CDP_PORT;
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SHOT_DIR = process.env.SHOT_DIR;
const EXPECTED_TITLE = process.env.EXPECTED_TITLE || '';
const BOOK_ID = process.env.BOOK_ID || '113';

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

  async function evaluate(expression) {
    const res = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error('evaluate error: ' + JSON.stringify(res.exceptionDetails));
    }
    return res.result.value;
  }

  async function waitFor(fn, timeoutMs) {
    const started = Date.now();
    const limit = timeoutMs || 15000;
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
    const cover = q('#reader-cover');
    const img = q('#reader-cover-img');
    const openBtn = q('#reader-open-btn');
    const ifr = q('#reader-view iframe');
    const out = {
      coverVisible: !!(cover && !cover.hidden),
      coverTitle: q('#reader-cover-title') ? q('#reader-cover-title').textContent : '',
      coverImgLoaded: !!(img && img.naturalWidth > 0),
      openEnabled: !!(openBtn && !openBtn.disabled),
      openText: openBtn ? openBtn.textContent : '',
      pageText: q('#reader-page') ? q('#reader-page').textContent : '',
      errorHidden: q('#reader-error') ? q('#reader-error').hidden : false,
      layout: null
    };
    if (ifr) {
      try {
        const d = ifr.contentDocument;
        const pc = d.getElementById('page-container');
        if (pc) {
          const r = pc.getBoundingClientRect();
          out.layout = {
            iframeWidth: ifr.clientWidth,
            pageWidth: Math.round(r.width * 10) / 10,
            gapLeft: Math.round(r.left * 10) / 10,
            gapRight: Math.round((ifr.clientWidth - r.right) * 10) / 10,
            centerDiff: Math.round(Math.abs(r.left - (ifr.clientWidth - r.right)) * 10) / 10,
            marginLeft: d.documentElement.style.marginLeft || ''
          };
        }
      } catch (e) { out.layoutError = e.message; }
    }
    return out;
  })()`;

  async function loadReader(width, height) {
    await send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 600
    });
    await send('Page.navigate', {
      url: BASE + '/library/read.html?id=' + BOOK_ID
    });

    const coverReady = await waitFor(async () => evaluate(
      `(() => {
        const c = document.getElementById('reader-cover');
        const t = document.getElementById('reader-cover-title');
        return !!(c && !c.hidden && t && t.textContent &&
          t.textContent !== 'กำลังเปิดหนังสือ…');
      })()`), 20000);
    check(width + 'px: ฉากเปิดปกแสดงก่อนเนื้อหา', true, coverReady);

    const openReady = await waitFor(async () => evaluate(
      `(() => { const b = document.getElementById('reader-open-btn');
        return !!(b && !b.disabled); })()`), 20000);
    check(width + 'px: ปุ่ม «เปิดหนังสือ» พร้อมใช้หลัง EPUB โหลดเสร็จ', true, openReady);
  }

  async function openAndMeasure(label, shotName) {
    const before = await evaluate(stateExpr);
    check(label + ': ชื่อบนปกตรงกับชื่อเรื่อง', EXPECTED_TITLE, before.coverTitle);
    check(label + ': ปกจริงโหลดขึ้น', true, before.coverImgLoaded);
    check(label + ': ยังไม่มีข้อผิดพลาดในการโหลด', true, before.errorHidden);

    await evaluate(`document.getElementById('reader-open-btn').click(); true`);
    const opened = await waitFor(async () => evaluate(
      `document.getElementById('reader-cover').hidden`), 5000);
    check(label + ': คลิกเปิดปกแล้วเข้าสู่เนื้อหา', true, opened);
    await wait(600);

    const page1 = await evaluate(stateExpr);
    const c1 = page1.layout && page1.layout.centerDiff;
    check(label + ': หน้าแรกอยู่กึ่งกลางพื้นที่อ่าน (±2px)', true, c1 !== null && c1 < 2);
    check(label + ': ตัวชี้หน้าเริ่มที่หน้า 1', true, /^1 \/ \d+$/.test(page1.pageText));
    if (shotName) await screenshot(shotName);

    await evaluate(`document.getElementById('reader-next-btn').click(); true`);
    const advanced = await waitFor(async () => evaluate(
      `(() => { const t = document.getElementById('reader-page');
        return !!(t && /^2 \\//.test(t.textContent)); })()`), 5000);
    check(label + ': พลิกไปหน้าถัดไปได้', true, advanced);
    await wait(500);

    const page2 = await evaluate(stateExpr);
    const c2 = page2.layout && page2.layout.centerDiff;
    check(label + ': หน้าถัดไปยังอยู่กึ่งกลาง (±2px)', true, c2 !== null && c2 < 2);

    return { before, page1, page2 };
  }

  /* ---------- เดสก์ท็อป ---------- */
  await loadReader(1440, 1000);
  await screenshot('reader-cover.png');
  const desk = await openAndMeasure('เดสก์ท็อป 1440px', 'reader-page1.png');
  check('เดสก์ท็อป 1440px: พื้นที่ว่างซ้าย-ขวาเท่ากัน',
    true, Math.abs(desk.page1.layout.gapLeft - desk.page1.layout.gapRight) < 2);
  check('เดสก์ท็อป 1440px: หน้าเล่มไม่ชิดซ้าย (มีช่องว่างซ้าย > 50px)',
    true, desk.page1.layout.gapLeft > 50);

  /* ---------- มือถือ ---------- */
  await loadReader(390, 844);
  await screenshot('reader-cover-mobile.png');
  const mobile = await openAndMeasure('มือถือ 390px', 'reader-page1-mobile.png');
  check('มือถือ 390px: หน้าเล่มใช้ความกว้างเกือบเต็ม',
    true, mobile.page1.layout.pageWidth >= mobile.page1.layout.iframeWidth * 0.85);
  check('มือถือ 390px: ไม่มีข้อผิดพลาดในการโหลด', true, mobile.page1.errorHidden);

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
