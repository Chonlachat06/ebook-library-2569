/* ============================================================
   routes/public.js — คลังสาธารณะ (ไม่ต้องเข้าสู่ระบบ)
   ------------------------------------------------------------
   - ชั้นหนังสือ / รายละเอียดเล่ม / ผลงานที่เกี่ยวข้อง
   - ค้นหา / รายการแผนก
   - ดาวน์โหลด EPUB และ PDF ต้นฉบับของผลงานที่เผยแพร่แล้ว
   - รูปปก E-Book (สกัดจาก EPUB ที่เผยแพร่แล้ว)
   ============================================================ */
'use strict';

const express = require('express');

const works = require('../services/works.service');
const departments = require('../services/departments.service');
const users = require('../services/users.service');
const { asyncWrap } = require('../middleware/errors');
const { ApiError } = require('../api-error');
const { sendStoredFile } = require('../file-utils');
const { config } = require('../config');
const { addLog } = require('../services/audit.service');
const { query } = require('../db');
const { requireLogin, contextUser } = require('../middleware/auth');

const router = express.Router();

/* GET /api/library — ชั้นหนังสือ (เผยแพร่แล้วเท่านั้น) */
router.get('/library', asyncWrap(async (req, res) => {
  res.json(await works.queryLibrary(req.query, req.user));
}));

/* GET /api/library/pdfs — คลังไฟล์ PDF ต้นฉบับ (เผยแพร่แล้วเท่านั้น)
   ต้องประกาศก่อน /library/:id เพื่อไม่ให้ "pdfs" ถูกจับเป็นรหัสผลงาน */
router.get('/library/pdfs', asyncWrap(async (req, res) => {
  res.json(await works.queryPdfLibrary(req.query, req.user));
}));

/* GET /api/library/:id/related — ผลงานอื่นในแผนกเดียวกัน */
router.get('/library/:id/related', asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id) throw new ApiError(404, 'ไม่พบข้อมูล');
  res.json(await works.relatedBooks(id));
}));

/* GET /api/library/:id — รายละเอียดเล่ม */
router.get('/library/:id', asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const book = id ? await works.getBook(id) : null;
  if (!book) throw new ApiError(404, 'ไม่พบข้อมูล');
  res.json(book);
}));

/* GET /api/search — ค้นหาคลัง (พารามิเตอร์เดียวกับ /api/library) */
router.get('/search', asyncWrap(async (req, res) => {
  res.json(await works.queryLibrary(req.query, req.user));
}));

/* GET /api/departments — รายการหน่วยงานทั้งหมด */
router.get('/departments', asyncWrap(async (req, res) => {
  res.json(await departments.list());
}));

/* GET /api/advisors — อาจารย์ที่ปรึกษา (ต้องเข้าสู่ระบบ) */
router.get('/advisors', requireLogin, asyncWrap(async (req, res) => {
  res.json(await users.advisors(contextUser(req)));
}));

/* GET /api/library/:id/epub — ดาวน์โหลด E-Book (สาธารณะ)
   ?inline=1 = โหมดอ่านออนไลน์ (ส่งแบบ inline, ไม่นับยอดดาวน์โหลด) */
router.get('/library/:id/epub', asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const found = id ? await works.findEpubForDownload(id) : null;
  if (!found) throw new ApiError(404, 'ไม่พบข้อมูล');

  const inline = req.query.inline === '1';

  /* นับยอดดาวน์โหลด + บันทึกการใช้งานเฉพาะการดาวน์โหลดจริง
     (ผู้ไม่ล็อกอินก็ดาวน์โหลดได้) */
  if (!inline) {
    await works.recordDownload(req.user ? req.user.id : null, id, req.clientIp);
  }

  sendStoredFile(res, config.storageDirs.epub, found.storedName,
    found.fileName || found.work.title + '.epub',
    inline ? { inline: true } : undefined);
}));

/* GET /api/library/:id/cover — รูปปก E-Book (สาธารณะ, เบราว์เซอร์เก็บ cache ได้) */
router.get('/library/:id/cover', asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const found = id ? await works.findCoverFor(id) : null;
  if (!found) throw new ApiError(404, 'ไม่พบรูปปกของผลงานนี้');
  sendStoredFile(res, config.storageDirs.covers, found.storedName, id + '-cover.png',
    { mime: 'image/png', inline: true, cacheControl: 'public, max-age=3600' });
}));

/* GET /api/library/:id/pdf — เปิด/ดาวน์โหลด PDF ต้นฉบับ (เฉพาะผลงานที่เผยแพร่แล้ว)
   ?inline=1 = เปิดในตัวอ่าน PDF ของเบราว์เซอร์ (ไม่บังคับดาวน์โหลด) */
router.get('/library/:id/pdf', asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const m = id ? await works.getWorkForApi(id) : null;
  if (!m || m.status !== 'published') throw new ApiError(404, 'ไม่พบข้อมูล');
  if (!m.pdfStoredName || !m.file) throw new ApiError(404, 'ไม่พบไฟล์ PDF ของผลงานนี้');

  const inline = req.query.inline === '1';
  await addLog(query, req.user ? req.user.id : null, 'download',
    (inline ? 'เปิดอ่าน' : 'ดาวน์โหลด') + ' PDF ต้นฉบับ ผลงาน #' + id + ' "' + m.title + '"',
    req.clientIp);

  sendStoredFile(res, config.storageDirs.originals, m.pdfStoredName, m.file.fileName,
    inline ? { inline: true, cacheControl: 'private, max-age=300' } : undefined);
}));

module.exports = router;
