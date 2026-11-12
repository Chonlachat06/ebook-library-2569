/* ============================================================
   routes/auth.js — เข้าสู่ระบบ / ออกจากระบบ / เปลี่ยนรหัสผ่าน
   ------------------------------------------------------------
   ข้อความทุกตัวตรง demo-data.js:
   - 400 'รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
   - 400 'บัญชีนี้ถูกระงับการใช้งาน'
   - 401 'ยังไม่ได้เข้าสู่ระบบ'
   ============================================================ */
'use strict';

const express = require('express');

const users = require('../services/users.service');
const { asyncWrap } = require('../middleware/errors');
const { ApiError } = require('../api-error');

const router = express.Router();

/* POST /api/auth/login — เข้าสู่ระบบ */
router.post('/login', asyncWrap(async (req, res) => {
  const user = await users.login(req.body.username, req.body.password, req.clientIp);

  /* ผูกเซสชันฝั่งเซิร์ฟเวอร์ (คุกกี้ HttpOnly) */
  req.session.userId = user.id;
  /* จดจำฉัน: ต่ออายุคุกกี้ 15 วัน (rolling ต่ออายุทุกครั้งที่ใช้งาน) */
  const remember = req.body && (req.body.remember === true || req.body.remember === 'true' || req.body.remember === '1');
  req.session.cookie.maxAge = remember
    ? 15 * 24 * 60 * 60 * 1000
    : 12 * 60 * 60 * 1000;
  await new Promise((resolve) => req.session.save(resolve));

  res.json({ user });
}));

/* POST /api/auth/forgot-password — กู้รหัสผ่าน (ตั้งรหัสชั่วคราวใหม่) */
router.post('/forgot-password', asyncWrap(async (req, res) => {
  const result = await users.forgotPassword(req.body.identifier, req.clientIp);
  res.json(result);
}));

/* POST /api/auth/logout — ออกจากระบบ */
router.post('/logout', asyncWrap(async (req, res) => {
  const uid = req.session.userId;
  req.session.destroy(() => {
    res.clearCookie('ebook.sid');
    res.json({ ok: true });
  });
  /* บันทึกการออกจากระบบ (หลัง destroy — ใช้ pool ตรง ๆ) */
  if (uid) {
    const { query } = require('../db');
    const { addLog } = require('../services/audit.service');
    await addLog(query, uid, 'logout', 'ออกจากระบบ', req.clientIp);
  }
}));

/* GET /api/auth/me — ข้อมูลผู้ใช้ปัจจุบัน */
router.get('/me', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'ยังไม่ได้เข้าสู่ระบบ' });
  }
  res.json({ user: req.user });
});

/* POST /api/auth/change-password — เปลี่ยนรหัสผ่าน
   (อนุญาตเสมอแม้บัญชียังไม่เปลี่ยนรหัสผ่านครั้งแรก) */
router.post('/change-password', asyncWrap(async (req, res) => {
  if (!req.user) throw new ApiError(401, 'ยังไม่ได้เข้าสู่ระบบ');
  const result = await users.changePassword(
    req.user.id, req.body.oldPassword, req.body.newPassword, req.clientIp);

  /* ข้อมูลใหม่หลังเปลี่ยนรหัส (mustChangePassword = false แล้ว) */
  req.user.mustChangePassword = false;
  res.json(result);
}));

module.exports = router;
