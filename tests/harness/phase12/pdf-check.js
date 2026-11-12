/* ============================================================
   tests/harness/phase12/pdf-check.js
   ------------------------------------------------------------
   ตรวจหน้าคลังไฟล์ PDF ต้นฉบับ (/library/pdf.html) ผ่าน Chrome
   DevTools Protocol (เรียกจาก tests/phase12-test.sh — ห้ามรันตรง ๆ)

   ตรวจ:
   - แสดงรายการ PDF ที่เผยแพร่แล้วพร้อมจำนวนหน้า
   - ลิงก์เปิดอ่านใช้ endpoint inline, ลิงก์ดาวน์โหลดใช้ attachment
   - ค้นหาไม่พบ → empty state, ล้างตัวกรอง → กลับมา
   - ค้นหาด้วยชื่อจริงและกรองตามแผนกได้
   - มือถือไม่มี scroll แนวนอนและการ์ดไม่ล้น
   ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.CDP_PORT;
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SHOT_DIR = process.env.SHOT_DIR || '/tmp/opencode';
const EXPECTED_MIN = Number(process.env.EXPECTED_MIN || 1);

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
      expression, returnByValue: true, awaitPromise: true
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
      } catch (e) { /* context กำลังเปลี่ยน */ }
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

  const stateExpr = `(() => {
    const q = (s) => document.querySelector(s);
    const items = [...document.querySelectorAll('#pdf-list .pdf-item')];
    return {
      count: items.length,
      summary: q('#pdf-search-summary') ? q('#pdf-search-summary').textContent.trim() : '',
      emptyHidden: q('#pdf-empty') ? q('#pdf-empty').hidden : null,
      listHidden: q('#pdf-list') ? q('#pdf-list').hidden : null,
      paginationChildren: q('#pdf-pagination') ? q('#pdf-pagination').children.length : null,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      years: [...document.querySelectorAll('#pdf-filter-year option')].map((o) => o.value),
      depts: [...document.querySelectorAll('#pdf-filter-department option')]
        .map((o) => ({ v: o.value, t: o.textContent })),
      items: items.map((li) => ({
        title: li.querySelector('.pdf-item-title a').textContent,
        titleHref: li.querySelector('.pdf-item-title a').getAttribute('href'),
        open: li.querySelector('.pdf-open').getAttribute('href'),
        target: li.querySelector('.pdf-open').getAttribute('target'),
        download: li.querySelector('.pdf-download').getAttribute('href'),
        downloadAttr: li.querySelector('.pdf-download').hasAttribute('download'),
        meta: li.querySelector('.pdf-item-meta').textContent,
        pages: li.querySelector('.pdf-item-pages').textContent,
        actionsWidth: Math.round(li.querySelector('.pdf-item-actions').getBoundingClientRect().width),
        itemWidth: Math.round(li.getBoundingClientRect().width)
      }))
    };
  })()`;

  async function loadPage(width, height) {
    await send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 600
    });
    await send('Page.navigate', { url: BASE + '/library/pdf.html' });
    return waitFor(async () => evaluate(
      `document.querySelectorAll('#pdf-list .pdf-item').length > 0`), 20000);
  }

  /* ---------- เดสก์ท็อป ---------- */
  const loaded = await loadPage(1440, 1000);
  check('เดสก์ท็อป 1440px: โหลดรายการ PDF ได้', true, loaded);
  const d1 = await evaluate(stateExpr);
  check('เดสก์ท็อป 1440px: มีไฟล์ PDF อย่างน้อย ' + EXPECTED_MIN + ' รายการ', true,
    d1.count >= EXPECTED_MIN);
  check('เดสก์ท็อป 1440px: สรุปผลบอกจำนวนไฟล์', true, /พบไฟล์ PDF/.test(d1.summary));
  check('เดสก์ท็อป 1440px: ตัวกรองปีการศึกษามีข้อมูลจริง', true,
    d1.years.length > 1 && d1.years.indexOf('2569') > -1);
  check('เดสก์ท็อป 1440px: ตัวกรองแผนกมีมากกว่าตัวเลือกทั้งหมด', true,
    d1.depts.length > 1);
  check('เดสก์ท็อป 1440px: ปุ่มเปิดอ่านใช้ endpoint inline', true,
    /^\/api\/library\/\d+\/pdf\?inline=1$/.test(d1.items[0].open));
  check('เดสก์ท็อป 1440px: ปุ่มเปิดอ่านเปิดแท็บใหม่', '_blank', d1.items[0].target);
  check('เดสก์ท็อป 1440px: ปุ่มดาวน์โหลดใช้ endpoint attachment', true,
    /^\/api\/library\/\d+\/pdf$/.test(d1.items[0].download));
  check('เดสก์ท็อป 1440px: ปุ่มดาวน์โหลดมี download attribute', true,
    d1.items[0].downloadAttr);
  check('เดสก์ท็อป 1440px: การ์ดแสดงจำนวนหน้า', true, /หน้า/.test(d1.items[0].pages));
  check('เดสก์ท็อป 1440px: ชื่อไฟล์ลิงก์ไปรายละเอียดผลงาน', true,
    /^\/library\/book\.html\?id=\d+$/.test(d1.items[0].titleHref));
  check('เดสก์ท็อป 1440px: ไม่มี scroll แนวนอน', d1.innerWidth, d1.scrollWidth);
  check('เดสก์ท็อป 1440px: เมนูไฮไลต์หน้าคลัง PDF', true,
    await evaluate(`!!document.querySelector('.main-nav a[aria-current="page"][href="/library/pdf.html"]')`));
  await screenshot('pdf-library-desktop.png');

  /* ---------- ค้นหาไม่พบ ---------- */
  await evaluate(`(() => {
    const i = document.getElementById('pdf-search-query');
    i.value = 'zzzz-no-such-title';
    document.getElementById('pdf-search-form').requestSubmit();
    return true;
  })()`);
  await waitFor(async () => evaluate(
    `document.getElementById('pdf-empty') && !document.getElementById('pdf-empty').hidden`));
  const dEmpty = await evaluate(stateExpr);
  check('ค้นหาไม่พบ: แสดง empty state', false, dEmpty.emptyHidden);
  check('ค้นหาไม่พบ: ซ่อนรายการเดิม', true, dEmpty.listHidden);
  check('ค้นหาไม่พบ: ข้อความสรุปถูกต้อง', 'ไม่พบไฟล์ PDF ที่ตรงกับเงื่อนไข', dEmpty.summary);
  await screenshot('pdf-library-empty.png');

  /* ---------- ล้างตัวกรอง ---------- */
  await evaluate(`document.getElementById('pdf-reset-filters').click(); true`);
  await waitFor(async () => evaluate(
    `document.querySelectorAll('#pdf-list .pdf-item').length > 0`));
  const dReset = await evaluate(stateExpr);
  check('ล้างตัวกรอง: กลับมาแสดงรายการเดิม', d1.count, dReset.count);

  /* ---------- ค้นหาชื่อจริง ---------- */
  const fragment = d1.items[0].title.slice(0, 5);
  await evaluate(`(() => {
    const i = document.getElementById('pdf-search-query');
    i.value = ${JSON.stringify(fragment)};
    document.getElementById('pdf-search-form').requestSubmit();
    return true;
  })()`);
  await waitFor(async () => evaluate(
    `document.querySelectorAll('#pdf-list .pdf-item').length > 0 &&
     /พบไฟล์ PDF/.test(document.getElementById('pdf-search-summary').textContent)`));
  const dSearch = await evaluate(stateExpr);
  check('ค้นหาชื่อจริง: พบเฉพาะรายการที่ตรง', true,
    dSearch.count >= 1 && dSearch.items.every((i) => i.title.indexOf(fragment) > -1));
  check('ค้นหาชื่อจริง: สรุปผลตรงกับจำนวนที่พบ', true,
    new RegExp('พบไฟล์ PDF ที่เผยแพร่แล้ว ' + dSearch.count + ' เรื่อง').test(dSearch.summary));

  /* ---------- กรองตามแผนก ---------- */
  const dept = d1.depts[1];
  await evaluate(`document.getElementById('pdf-reset-filters').click(); true`);
  await waitFor(async () => evaluate(
    `document.querySelectorAll('#pdf-list .pdf-item').length > 0`));
  await evaluate(`(() => {
    const s = document.getElementById('pdf-filter-department');
    s.value = ${JSON.stringify(dept.v)};
    document.getElementById('pdf-search-form').requestSubmit();
    return true;
  })()`);
  await waitFor(async () => evaluate(
    `document.querySelectorAll('#pdf-list .pdf-item').length > 0 &&
     document.getElementById('pdf-search-summary').textContent.indexOf('พบไฟล์ PDF') > -1`));
  const dDept = await evaluate(stateExpr);
  check('กรองแผนก: ได้ผลลัพธ์ย่อยที่ถูกต้อง', true,
    dDept.count > 0 && dDept.count <= d1.count);
  check('กรองแผนก: ทุกการ์ดเป็นแผนกที่เลือก', true,
    dDept.items.every((i) => i.meta.indexOf(dept.t) === 0));

  /* ---------- มือถือ ---------- */
  const mLoaded = await loadPage(390, 844);
  check('มือถือ 390px: โหลดรายการ PDF ได้', true, mLoaded);
  const m1 = await evaluate(stateExpr);
  check('มือถือ 390px: ไม่มี scroll แนวนอน', m1.innerWidth, m1.scrollWidth);
  check('มือถือ 390px: ปุ่มการ์ดกว้างเต็มการ์ด', true,
    m1.items[0].actionsWidth >= m1.items[0].itemWidth - 40);
  check('มือถือ 390px: ยังเห็นจำนวนหน้า', true, /หน้า/.test(m1.items[0].pages));
  await screenshot('pdf-library-mobile.png');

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
