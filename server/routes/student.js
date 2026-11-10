/* ============================================================
   routes/student.js — ฝั่งนักศึกษา (ส่งผลงาน / ส่งแก้ไข)
   ------------------------------------------------------------
   อัปโหลดไฟล์ PDF จริงผ่าน multipart/form-data (multer):
   - เข้า storage/temp ก่อน → ตรวจลายเซ็น %PDF →
     ย้ายเป็น storage/originals/<workId>-r<round>.pdf + คำนวณ sha256
   - จำกัดขนาด/ชนิดไฟล์ตาม MAX_PDF_MB
   ============================================================ */
'use strict';

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const works = require('../services/works.service');
const { asyncWrap } = require('../middleware/errors');
const { ApiError } = require('../api-error');
const { requireRole, contextUser } = require('../middleware/auth');
const { config } = require('../config');

const router = express.Router();

/* ---------- ตั้งค่า multer สำหรับ PDF ---------- */
const upload = multer({
  /* busboy ถอดรหัสพารามิเตอร์ (รวมชื่อไฟล์) เป็น latin1 โดยดีฟอลต์
     ต้องระบุ utf8 ชัด ๆ ไม่งั้นชื่อไฟล์ภาษาไทยจะกลายเป็นข้อความเสีย */
  defParamCharset: 'utf8',
  storage: multer.diskStorage({
    destination: config.storageDirs.temp,
    filename(req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.pdf';
      cb(null, 'upload-' + Date.now() + '-' + crypto.randomBytes(6).toString('hex') + ext);
    }
  }),
  limits: { fileSize: config.maxPdfBytes, files: 1 },
  fileFilter(req, file, cb) {
    const isPdf = file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname || '');
    if (!isPdf) return cb(new ApiError(400, 'รองรับเฉพาะไฟล์ PDF เท่านั้น'));
    cb(null, true);
  }
});

/* ครอบ multer ให้แปลงข้อผิดพลาดเป็นข้อความภาษาไทย */
function uploadPdf() {
  return function (req, res, next) {
    upload.single('file')(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new ApiError(400,
            'ไฟล์ใหญ่เกินขนาดที่ระบบกำหนด (สูงสุด ' + config.maxPdfMb + ' MB)'));
        }
        return next(new ApiError(400, 'การอัปโหลดไฟล์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'));
      }
      next(err);
    });
  };
}

/* ลบไฟล์ชั่วคราวถ้า service ทำงานไม่สำเร็จ (ไฟล์ที่สำเร็จถูกย้ายไปแล้ว) */
function cleanupTemp(req) {
  if (!req.file || !req.file.path) return;
  try { fs.unlinkSync(req.file.path); } catch (e) { /* ไม่มีผล */ }
}

/* เก็บฟิลด์สมาชิกที่ซ้ำ (multer ให้เป็น string หรือ array — ชื่อฟิลด์ตรงฟอร์ม: memberCodes) */
function memberCodes(body) {
  const raw = body.memberCodes;
  const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
  return list.map((x) => String(x || '').trim()).filter((x) => x);
}

/* ---------- เส้นทาง ---------- */

/* GET /api/student/dashboard — ภาพรวมผลงานของนักศึกษา */
router.get('/dashboard', requireRole('student'), asyncWrap(async (req, res) => {
  res.json(await works.studentDashboard(req.user));
}));

/* GET /api/student/works — ผลงานทั้งหมดที่เป็นสมาชิก */
router.get('/works', requireRole('student'), asyncWrap(async (req, res) => {
  res.json(await works.myWorks(req.user.id));
}));

/* GET /api/student/works/:id — รายละเอียดผลงานของตนเอง */
router.get('/works/:id', requireRole('student'), asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const own = (await works.myWorks(req.user.id)).filter((w) => w.id === id);
  if (!own.length) throw new ApiError(404, 'ไม่พบข้อมูล');
  res.json(own[0]);
}));

/* POST /api/student/works — ส่งผลงานใหม่ (multipart: file = PDF) */
router.post('/works', requireRole('student'), uploadPdf(),
  asyncWrap(async (req, res) => {
    try {
      const form = {
        title: req.body.title,
        docType: req.body.docType,
        academicYear: req.body.academicYear,
        abstract: req.body.abstract,
        keywords: req.body.keywords,
        advisorId: req.body.advisorId,
        memberCodes: memberCodes(req.body)
      };
      const w = await works.createWork(contextUser(req), form, req.file, req.clientIp);
      res.json(w);
    } catch (err) {
      cleanupTemp(req);
      throw err;
    }
  }));

/* POST /api/student/works/:id/resubmit — ส่งไฟล์แก้ไขรอบถัดไป */
router.post('/works/:id/resubmit', requireRole('student'), uploadPdf(),
  asyncWrap(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    try {
      const w = await works.resubmitWork(contextUser(req), id, req.body, req.file, req.clientIp);
      res.json(w);
    } catch (err) {
      cleanupTemp(req);
      throw err;
    }
  }));

module.exports = router;
