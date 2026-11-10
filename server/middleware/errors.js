/* ============================================================
   errors.js — มิดเดิลแวร์จัดการข้อผิดพลาดของ API
   ------------------------------------------------------------
   สำคัญ: ทุกคำตอบต้องเป็น JSON เสมอ — api.js ของ Frontend ใช้
   res.json() ตรวจ ถ้าได้ HTML/ข้อความธรรมดา ระบบจะเข้าใจว่า
   "ไม่มี Backend" และเปลี่ยนไปโหมดสาธิตทันที
   ============================================================ */
'use strict';

const { ApiError } = require('../api-error');

/* ครอบ async route ให้ส่งข้อผิดพลาดเข้า errorHandler */
function asyncWrap(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/* 404 ของ /api/* ที่ไม่มี route รองรับ */
function apiNotFound(req, res) {
  res.status(404).json({ error: 'ไม่พบข้อมูล' });
}

/* แปลงรหัส constraint ของ PostgreSQL เป็นข้อความภาษาไทย */
function pgFriendly(err) {
  if (!err || !err.code) return null;
  if (err.code === '23505') {
    const key = err.constraint || '';
    if (key.includes('username')) return 'รหัสผู้ใช้นี้มีในระบบแล้ว';
    if (key.includes('stored_name')) return 'ชื่อไฟล์ในที่จัดเก็บซ้ำ กรุณาลองส่งใหม่';
    if (key.includes('code')) return 'รหัสนี้มีในระบบแล้ว';
    if (key.includes('file_name')) return 'ชื่อไฟล์สำรองนี้มีในระบบแล้ว';
    return 'ข้อมูลนี้มีในระบบแล้ว';
  }
  if (err.code === '23514') {
    const key = err.constraint || '';
    if (key.includes('title')) return 'ชื่อเรื่องสั้นเกินไป (ต้องมีอย่างน้อย 5 ตัวอักษร)';
    if (key.includes('username_length')) return 'รหัสผู้ใช้ต้องยาว 3-50 ตัวอักษร';
    if (key.includes('student_code')) return 'รหัสนักศึกษาต้องเป็นตัวเลข 8-12 หลัก';
    if (key.includes('email')) return 'รูปแบบอีเมลไม่ถูกต้อง';
    if (key.includes('year')) return 'ปีการศึกษาต้องเป็นตัวเลข 4 หลัก';
    if (key.includes('parts')) return 'ส่วนที่เลือกสำรองไม่ถูกต้อง';
    return 'ข้อมูลไม่ผ่านกฎการตรวจสอบของระบบ';
  }
  if (err.code === '23503') return 'มีการอ้างอิงข้อมูลที่ไม่มีอยู่ในระบบ';
  if (err.code === '22P02') return 'ค่าพารามิเตอร์ไม่ถูกต้อง';
  return null;
}

/* ตัวจัดการข้อผิดพลาดกลาง — ทุกคำตอบเป็น JSON */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err instanceof ApiError) {
    const body = { error: err.message };
    if (err.extra) Object.assign(body, err.extra);
    return res.status(err.status).json(body);
  }

  /* JSON ที่ส่งมาไม่ถูกต้อง / ใหญ่เกิน */
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'รูปแบบข้อมูลที่ส่งมาไม่ถูกต้อง' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'ข้อมูลที่ส่งมาใหญ่เกินไป' });
  }

  const friendly = pgFriendly(err);
  if (friendly) {
    console.error('[db]', friendly, '-', err.message);
    return res.status(400).json({ error: friendly });
  }

  console.error('[ข้อผิดพลาด]', req.method, req.originalUrl, '-', err.message);
  if (process.env.NODE_ENV !== 'production') console.error(err.stack);
  return res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์ กรุณาลองใหม่อีกครั้ง' });
}

module.exports = { asyncWrap, apiNotFound, errorHandler };
