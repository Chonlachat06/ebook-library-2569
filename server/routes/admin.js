/* ============================================================
   routes/admin.js — ฝั่งผู้ดูแลระบบ (เข้าถึงได้ทุกแผนก)
   ------------------------------------------------------------
   - แดชบอร์ด / โครงหน่วยงาน / บัญชีอาจารย์ / สิทธิ์ข้ามแผนก
   - ข้อมูลจัดเก็บ (สแกน/ลบ/ตรวจ) / บันทึกการใช้งาน
   - สำรองและกู้คืนข้อมูล (pg_dump / pg_restore / tar จริง)
   ============================================================ */
'use strict';

const express = require('express');

const works = require('../services/works.service');
const users = require('../services/users.service');
const departments = require('../services/departments.service');
const logs = require('../services/logs.service');
const storage = require('../services/storage.service');
const backups = require('../services/backups.service');
const grants = require('../services/grants.service');
const { asyncWrap } = require('../middleware/errors');
const { requireRole, contextUser } = require('../middleware/auth');

const router = express.Router();

/* ทุกเส้นทางในไฟล์นี้ต้องเป็นแอดมิน */
router.use(requireRole('admin'));

/* ---------- แดชบอร์ด / หน่วยงาน ---------- */

/* GET /api/admin/dashboard — สรุปทั้งระบบ */
router.get('/dashboard', asyncWrap(async (req, res) => {
  res.json(await works.adminDashboard());
}));

/* GET /api/admin/departments/tree — ต้นไม้หน่วยงาน */
router.get('/departments/tree', asyncWrap(async (req, res) => {
  res.json(await departments.tree());
}));

/* POST /api/admin/departments — สร้างหน่วยงานใหม่ */
router.post('/departments', asyncWrap(async (req, res) => {
  res.json(await departments.create(contextUser(req), req.body, req.clientIp));
}));

/* DELETE /api/admin/departments/:id — ลบหน่วยงาน (เฉพาะแอดมิน) */
router.delete('/departments/:id', asyncWrap(async (req, res) => {
  res.json(await departments.remove(contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* ---------- บัญชีอาจารย์ ---------- */

/* GET /api/admin/teachers — รายชื่ออาจารย์ */
router.get('/teachers', asyncWrap(async (req, res) => {
  res.json(await users.listTeachers());
}));

/* POST /api/admin/teachers — สร้างบัญชีอาจารย์ */
router.post('/teachers', asyncWrap(async (req, res) => {
  res.json(await users.createTeacher(contextUser(req), req.body, req.clientIp));
}));

/* POST /api/admin/teachers/:id/departments — ปรับแผนกที่ดูแล */
router.post('/teachers/:id/departments', asyncWrap(async (req, res) => {
  res.json(await users.updateTeacherDepartments(
    contextUser(req), parseInt(req.params.id, 10), req.body.departmentIds, req.clientIp));
}));

/* POST /api/admin/teachers/:id/reset-password — ตั้งรหัสผ่านใหม่ */
router.post('/teachers/:id/reset-password', asyncWrap(async (req, res) => {
  res.json(await users.resetTeacherPassword(
    contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* POST /api/admin/teachers/:id/toggle-active — เปิด/ปิดบัญชี */
router.post('/teachers/:id/toggle-active', asyncWrap(async (req, res) => {
  res.json(await users.toggleTeacherActive(
    contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* DELETE /api/admin/teachers/:id — ลบบัญชีอาจารย์ (เฉพาะแอดมิน) */
router.delete('/teachers/:id', asyncWrap(async (req, res) => {
  res.json(await users.deleteTeacher(
    contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* ---------- บัญชีนักศึกษา (เฉพาะแอดมิน) ---------- */

/* GET /api/admin/students — รายชื่อนักศึกษาทุกแผนก */
router.get('/students', asyncWrap(async (req, res) => {
  res.json(await users.listStudents(req.query));
}));

/* POST /api/admin/students — สร้างบัญชีนักศึกษา */
router.post('/students', asyncWrap(async (req, res) => {
  res.json(await users.createStudent(contextUser(req), req.body, req.clientIp));
}));

/* POST /api/admin/students/:id/reset-password — ตั้งรหัสผ่านใหม่ */
router.post('/students/:id/reset-password', asyncWrap(async (req, res) => {
  res.json(await users.resetStudentPassword(
    contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* POST /api/admin/students/:id/toggle-active — เปิด/ปิดบัญชี */
router.post('/students/:id/toggle-active', asyncWrap(async (req, res) => {
  res.json(await users.toggleStudentActive(
    contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* DELETE /api/admin/students/:id — ลบบัญชีนักศึกษา */
router.delete('/students/:id', asyncWrap(async (req, res) => {
  res.json(await users.deleteStudent(
    contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* ---------- สิทธิ์ข้ามแผนก ---------- */

/* GET /api/admin/grants — รายการสิทธิ์ที่ยังมีผล */
router.get('/grants', asyncWrap(async (req, res) => {
  res.json(await grants.listGrants());
}));

/* POST /api/admin/grants — ให้สิทธิ์อาจารย์เข้าถึงแผนกอื่น */
router.post('/grants', asyncWrap(async (req, res) => {
  res.json(await grants.grantAccess(contextUser(req), req.body, req.clientIp));
}));

/* DELETE /api/admin/grants/:id — เพิกถอนสิทธิ์ */
router.delete('/grants/:id', asyncWrap(async (req, res) => {
  res.json(await grants.revokeGrant(contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* ---------- ข้อมูลจัดเก็บ ---------- */

/* GET /api/admin/storage — ภาพรวมพื้นที่จัดเก็บ */
router.get('/storage', asyncWrap(async (req, res) => {
  res.json(await storage.storageOverview());
}));

/* DELETE /api/admin/files/:id — ลบไฟล์ (เฉพาะแอดมิน) */
router.delete('/files/:id', asyncWrap(async (req, res) => {
  res.json(await storage.deleteFile(contextUser(req), parseInt(req.params.id, 10), req.clientIp));
}));

/* POST /api/admin/storage/scan — สแกนหาไฟล์ไม่มีเจ้าของ */
router.post('/storage/scan', asyncWrap(async (req, res) => {
  res.json(await storage.scanOrphans(contextUser(req), req.clientIp));
}));

/* POST /api/admin/storage/clean — ลบไฟล์ไม่มีเจ้าของที่เลือก */
router.post('/storage/clean', asyncWrap(async (req, res) => {
  res.json(await storage.cleanOrphans(contextUser(req), req.body.fileIds, req.clientIp));
}));

/* POST /api/admin/storage/verify — ตรวจความถูกต้องของไฟล์ */
router.post('/storage/verify', asyncWrap(async (req, res) => {
  res.json(await storage.verifyIntegrity(contextUser(req), req.clientIp));
}));

/* ---------- บันทึกการใช้งาน ---------- */

/* GET /api/admin/logs/actions — รายการกิจกรรม (dropdown ตัวกรอง)
   (ต้องมาก่อน /logs เพื่อความชัดเจนของลำดับ) */
router.get('/logs/actions', (req, res) => {
  res.json(logs.actions());
});

/* GET /api/admin/logs — ค้นหาบันทึกการใช้งาน */
router.get('/logs', asyncWrap(async (req, res) => {
  res.json(await logs.queryLogs(req.query));
}));

/* ---------- สำรอง/กู้คืนข้อมูล ---------- */

/* GET /api/admin/backups — รายการไฟล์สำรอง */
router.get('/backups', asyncWrap(async (req, res) => {
  res.json(await backups.listBackups());
}));

/* POST /api/admin/backups — สำรองข้อมูลเดี๋ยวนี้ */
router.post('/backups', asyncWrap(async (req, res) => {
  res.json(await backups.runBackup(contextUser(req), req.body.parts, req.body.note, req.clientIp));
}));

/* POST /api/admin/backups/:id/restore — กู้คืนข้อมูล */
router.post('/backups/:id/restore', asyncWrap(async (req, res) => {
  res.json(await backups.restoreBackup(
    contextUser(req), parseInt(req.params.id, 10), req.body.confirmText, req.clientIp));
}));

/* ---------- บัญชีผู้ใช้ทั้งหมด ---------- */

/* GET /api/admin/users — รายชื่อผู้ใช้ทุกบทบาท */
router.get('/users', asyncWrap(async (req, res) => {
  res.json(await users.listUsers());
}));

module.exports = router;
