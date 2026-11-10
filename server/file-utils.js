/* ============================================================
   file-utils.js — ตัวช่วยส่งไฟล์จากที่จัดเก็บให้ผู้ใช้
   ------------------------------------------------------------
   - Content-Disposition รองรับชื่อไฟล์ภาษาไทย (RFC 5987)
   - ตรวจไฟล์มีจริงก่อนส่ง — ไม่มี = 404 ข้อความภาษาไทย
   - ป้องกัน path traversal (ชื่อไฟล์มาจากฐานข้อมูลเท่านั้น)
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { ApiError } = require('./api-error');

const MIME = {
  pdf: 'application/pdf',
  epub: 'application/epub+zip'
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
    'Cache-Control': 'private, no-store'
  });
  fs.createReadStream(full).pipe(res);
}

module.exports = { sendStoredFile, contentDisposition, MIME };
