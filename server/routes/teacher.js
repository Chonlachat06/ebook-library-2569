/* ============================================================
   routes/teacher.js — ฝั่งอาจารย์ (ตรวจผลงาน / นักศึกษา / แปลง E-Book)
   ------------------------------------------------------------
   สิทธิ์:
   - แดชบอร์ด/คลังกลุ่ม/รายละเอียด: อาจารย์ + แอดมิน
   - คิวตรวจ/ตรวจผลงาน/นักศึกษา/สั่งแปลง: เฉพาะอาจารย์ (ตรงโหมดสาธิต)
   - อาจารย์ดู/รีเซ็ตรหัสผ่าน/ปิด-เปิดบัญชีนักศึกษาได้ แต่ "สร้าง/ลบบัญชี"
     เป็นสิทธิ์ของแอดมินเท่านั้น
   - ทุกหน้ากรองตามแผนกที่มองเห็น (ดูแลเอง + สิทธิ์ข้ามแผนก)
   ============================================================ */
'use strict';

const express = require('express');

const works = require('../services/works.service');
const users = require('../services/users.service');
const conversions = require('../services/conversions.service');
const { asyncWrap } = require('../middleware/errors');
const { ApiError } = require('../api-error');
const { requireRole, canSeeDept, contextUser } = require('../middleware/auth');
const { sendStoredFile } = require('../file-utils');
const { config } = require('../config');

const router = express.Router();

/* ---------- แดชบอร์ด ---------- */

/* GET /api/teacher/dashboard — ภาพรวมงานของอาจารย์ (admin เรียกได้ตรงโหมดสาธิต) */
router.get('/dashboard', requireRole('teacher'), asyncWrap(async (req, res) => {
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    throw new ApiError(403, 'หน้านี้สำหรับอาจารย์เท่านั้น');
  }
  res.json(await works.teacherDashboard(contextUser(req)));
}));

/* GET /api/teacher/review-queue — คิวตรวจ (เฉพาะอาจารย์) */
router.get('/review-queue', requireRole('teacher'), asyncWrap(async (req, res) => {
  res.json(await works.reviewQueue(contextUser(req), req.query));
}));

/* GET /api/teacher/group-library — คลังของกลุ่มที่มองเห็น (อาจารย์ + แอดมิน) */
router.get('/group-library', requireRole('teacher'), asyncWrap(async (req, res) => {
  if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
    throw new ApiError(403, 'หน้านี้สำหรับอาจารย์เท่านั้น');
  }
  res.json(await works.groupLibrary(contextUser(req), req.query));
}));

/* ---------- ผลงาน (ดู / พรีวิว PDF / ตรวจ) ---------- */

/* GET /api/teacher/works/:id — รายละเอียดผลงานที่มองเห็น */
router.get('/works/:id', requireRole('teacher'), asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const m = id ? await works.getWorkForApi(id) : null;
  if (!m || !canSeeDept(req.deptIds, m.departmentId)) {
    throw new ApiError(404, 'ไม่พบข้อมูล');
  }
  res.json(await works.assembleDetail(m));
}));

/* GET /api/teacher/works/:id/pdf — พรีวิว PDF (แสดงใน iframe) */
router.get('/works/:id/pdf', requireRole('teacher'), asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const m = id ? await works.getWorkForApi(id) : null;
  if (!m || !canSeeDept(req.deptIds, m.departmentId)) {
    throw new ApiError(404, 'ไม่พบข้อมูล');
  }
  if (!m.pdfStoredName || !m.file) {
    throw new ApiError(404, 'ไม่พบไฟล์ PDF ของผลงานนี้');
  }
  sendStoredFile(res, config.storageDirs.originals, m.pdfStoredName,
    m.file.fileName, { inline: true });
}));

/* POST /api/teacher/works/:id/review — บันทึกคำตัดสิน (เฉพาะอาจารย์แผนกนั้น) */
router.post('/works/:id/review', requireRole('teacher'), asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const w = await works.reviewWork(contextUser(req), id,
    req.body.decision, req.body.comment, req.clientIp);
  res.json(w);
}));

/* ---------- นักศึกษาในแผนกที่ดูแล ---------- */

/* GET /api/teacher/students — รายชื่อนักศึกษา */
router.get('/students', requireRole('teacher'), asyncWrap(async (req, res) => {
  res.json(await users.teacherStudents(contextUser(req), req.query));
}));

/* POST /api/teacher/students — ปิดสิทธิ์สร้างบัญชี (แอดมินเท่านั้น)
   คงเส้นทางไว้เพื่อตอบข้อความไทยที่ชัดเจนแทน 404 */
router.post('/students', requireRole('teacher'), asyncWrap(async () => {
  throw new ApiError(403, 'เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้');
}));

/* POST /api/teacher/students/:id/reset-password — ตั้งรหัสผ่านใหม่ */
router.post('/students/:id/reset-password', requireRole('teacher'), asyncWrap(async (req, res) => {
  res.json(await users.resetStudentPassword(contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* POST /api/teacher/students/:id/toggle-active — เปิด/ปิดบัญชี */
router.post('/students/:id/toggle-active', requireRole('teacher'), asyncWrap(async (req, res) => {
  res.json(await users.toggleStudentActive(contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* ---------- การแปลง E-Book ---------- */

/* GET /api/teacher/conversions/approved — ผลงานที่รอสั่งแปลง
   (ต้องมาก่อน /:id เพื่อไม่ให้ :id กลืนคำว่า approved) */
router.get('/conversions/approved', requireRole('teacher'), asyncWrap(async (req, res) => {
  res.json(await works.approvedWorksFor(contextUser(req)));
}));

/* GET /api/teacher/conversions — ประวัติการแปลงทั้งหมด */
router.get('/conversions', requireRole('teacher'), asyncWrap(async (req, res) => {
  res.json(await conversions.conversionHistory(contextUser(req), req.query));
}));

/* GET /api/teacher/conversions/:id — รายละเอียดงานแปลง */
router.get('/conversions/:id', requireRole('teacher', 'admin'), asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const detail = id ? await conversions.conversionDetail(contextUser(req), id) : null;
  if (!detail) throw new ApiError(404, 'ไม่พบข้อมูล');
  res.json(detail);
}));

/* POST /api/teacher/conversions — สั่งแปลงผลงาน */
router.post('/conversions', requireRole('teacher'), asyncWrap(async (req, res) => {
  const workId = parseInt(req.body.workId, 10);
  res.json(await conversions.startConversion(contextUser(req), workId, req.clientIp));
}));

/* POST /api/teacher/conversions/:id/retry — สั่งแปลงใหม่ (งานที่ล้มเหลว) */
router.post('/conversions/:id/retry', requireRole('teacher'), asyncWrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  res.json(await conversions.retryConversion(contextUser(req), id, req.clientIp));
}));

module.exports = router;
