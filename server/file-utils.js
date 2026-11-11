/* ============================================================
   file-utils.js — ตัวช่วยส่งไฟล์จากที่จัดเก็บให้ผู้ใช้
   ------------------------------------------------------------
   - Content-Disposition รองรับชื่อไฟล์ภาษาไทย (RFC 5987)
   - ตรวจไฟล์มีจริงก่อนส่ง — ไม่มี = 404 ข้อความภาษาไทย
   - ป้องกัน path traversal (ชื่อไฟล์มาจากฐานข้อมูลเท่านั้น)
   ============================================================ */
'use strict';

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { ApiError } = require('./api-error');

const MIME = {
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
  png: 'image/png'
};

/* สร้างค่า Content-Disposition พร้อมชื่อไฟล์ไทย
   ตัวอย่าง: attachment; filename="book-101.pdf"; filename*=UTF-8''%e0%b9%81... */
function contentDisposition(fileName, inline) {
  const type = inline ? 'inline' : 'attachment';
  const safe = String(fileName || 'file')
    .replace(/[\r\n]/g, '')
    .replace(/["\\]/g, '_');
  const ascii = safe.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '') || 'file';
  const encoded = encodeURIComponent(safe).replace(/['()]/g, encodeURIComponent);
  return type + '; filename="' + ascii + '"; filename*=UTF-8\'\'' + encoded;
}

/* ส่งไฟล์จากที่จัดเก็บ (streaming)
   - dir       : โฟลเดอร์เป้าหมาย (originals หรือ epub)
   - storedName: ชื่อไฟล์ในที่จัดเก็บ (จากฐานข้อมูล)
   - displayName: ชื่อไฟล์ที่แสดงตอนดาวน์โหลด */
function sendStoredFile(res, dir, storedName, displayName, options) {
  const opts = options || {};
  const name = String(storedName || '');
  if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
    throw new ApiError(404, 'ไม่พบไฟล์นี้ในคลัง');
  }

  const full = path.join(dir, name);
  let st;
  try {
    st = fs.statSync(full);
  } catch (e) {
    throw new ApiError(404, 'ไม่พบไฟล์จริงในที่จัดเก็บ — ไฟล์อาจถูกย้ายหรือลบไปแล้ว');
  }
  if (!st.isFile()) throw new ApiError(404, 'ไม่พบไฟล์จริงในที่จัดเก็บ');

  const kind = name.toLowerCase().endsWith('.epub') ? 'epub' : 'pdf';
  res.status(200);
  res.set({
    'Content-Type': opts.mime || MIME[kind] || 'application/octet-stream',
    'Content-Length': String(st.size),
    'Content-Disposition': contentDisposition(displayName || name, !!opts.inline),
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': opts.cacheControl || 'private, no-store'
  });
  fs.createReadStream(full).pipe(res);
}

/* ---------- สกัดปกจาก EPUB ---------- */

/* ตำแหน่งไฟล์ปกที่เป็นไปได้ใน EPUB (ตัวแปลงของเราสร้าง OEBPS/cover.png เสมอ) */
const EPUB_COVER_CANDIDATES = ['OEBPS/cover.png', 'cover.png', 'OEBPS/images/cover.png'];

/* รันคำสั่ง unzip แยกชิ้นส่วน (argument array ตรง ๆ ไม่ผ่าน shell) */
function runUnzip(args) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn('unzip', args, { stdio: ['ignore', 'ignore', 'ignore'] });
    } catch (err) {
      return resolve(false);
    }
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
  });
}

/* สกัดรูปปกจาก EPUB มาเก็บเป็น PNG ที่ destPath
   - epubPath/destPath เป็นพาธเต็มจากโค้ดฝั่งเซิร์ฟเวอร์ (ไม่ใช่อินพุตผู้ใช้)
   - tempDir: โฟลเดอร์ชั่วคราวสำหรับแตกไฟล์ (config.storageDirs.temp)
   - คืน true ถ้าได้ไฟล์ปก, false ถ้าไม่พบ/ไม่สำเร็จ (ไม่ถือว่างานแปลงพัง) */
async function extractEpubCover(epubPath, destPath, tempDir) {
  const tmp = path.join(tempDir, 'cover-' + crypto.randomBytes(8).toString('hex'));
  await fsp.mkdir(tmp, { recursive: true });
  try {
    for (const entry of EPUB_COVER_CANDIDATES) {
      const ok = await runUnzip(['-o', epubPath, entry, '-d', tmp]);
      if (!ok) continue;
      const src = path.join(tmp, entry);
      try {
        await fsp.copyFile(src, destPath);
        return true;
      } catch (e) { /* ไม่มีไฟล์นี้จริง ลองตำแหน่งถัดไป */ }
    }
    return false;
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true }).catch(() => { /* ล้างไม่ได้ก็ไม่เป็นไร */ });
  }
}

module.exports = { sendStoredFile, extractEpubCover, contentDisposition, MIME };
