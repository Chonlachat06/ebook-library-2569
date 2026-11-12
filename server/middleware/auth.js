/* ============================================================
   auth.js (middleware) — โหลดผู้ใช้จากเซสชัน + คุมสิทธิ์
   ------------------------------------------------------------
   1. loadUser       — อ่าน session.userId → req.user (ดึงข้อมูลสดทุกครั้ง
                       เพื่อให้การระงับบัญชีมีผลทันที)
   2. requireLogin   — 401 ถ้ายังไม่เข้าสู่ระบบ
   3. requireRole    — 403 ถ้าบทบาทไม่ตรง
   4. gateMustChangePassword — บัญชีใหม่ที่ยังไม่เปลี่ยนรหัสผ่าน
                       ใช้ได้เฉพาะ /api/auth/change-password (เหมือนโหมดสาธิต)
   ------------------------------------------------------------
   สิทธิ์การมองเห็นแผนก (ป้องกันการเข้าถึงข้ามแผนก):
   - admin          เห็นทุกแผนก (deptIds = null)
   - teacher        แผนกที่ดูแล (teacher_departments) + สิทธิ์ view ข้ามแผนก
                    ที่ยังไม่ถูกเพิกถอน (cross_dept_access)
   - student        เฉพาะแผนกของตนเอง
   ============================================================ */
'use strict';

const { query } = require('../db');

const USER_SELECT = `
  SELECT u.id, u.username, u.fullname, u.role, u.email,
         u.must_change_password, u.is_active,
         u.student_kind, u.department_id, d.name AS department_name,
         (SELECT array_agg(td.department_id ORDER BY td.department_id)
            FROM teacher_departments td WHERE td.teacher_id = u.id) AS teacher_dept_ids,
         (SELECT array_agg(g.department_id ORDER BY g.department_id)
            FROM cross_dept_access g
            WHERE g.user_id = u.id AND g.revoked_at IS NULL) AS granted_dept_ids
  FROM users u
  LEFT JOIN departments d ON d.id = u.department_id
  WHERE u.id = $1
`;

/* แปลงแถวฐานข้อมูล → รูปร่าง publicUser ตรง demo-data.js */
function toPublicUser(row) {
  if (!row) return null;
  const out = {
    id: row.id,
    username: row.username,
    fullname: row.fullname,
    displayName: row.fullname,
    role: row.role,
    email: row.email || '',
    active: !!row.is_active,
    mustChangePassword: !!row.must_change_password
  };
  if (row.role === 'student') {
    out.departmentId = row.department_id;
    out.departmentName = row.department_name || '—';
    out.studentKind = row.student_kind || 'college';
  }
  if (row.role === 'teacher') {
    out.departmentIds = row.teacher_dept_ids || [];
  }
  return out;
}

/* โหลดผู้ใช้ปัจจุบันจากเซสชัน */
async function loadUser(req, res, next) {
  req.user = null;
  req.deptIds = [];
  req.ownedDeptIds = [];

  /* IP ของผู้ใช้ (ปกติ req.ip เช่น ::ffff:127.0.0.1 — ตัด prefix ให้สั้น) */
  req.clientIp = String(req.ip || '').replace(/^::ffff:/, '') || null;

  const uid = req.session && req.session.userId;
  if (!uid) return next();

  const r = await query(USER_SELECT, [uid]);
  const row = r.rows[0];

  /* บัญชีถูกลบหรือถูกระงับกลางเซสชัน → ตัดการเข้าสู่ระบบทันที */
  if (!row || !row.is_active) {
    delete req.session.userId;
    return next();
  }

  req.user = toPublicUser(row);
  req.userRow = row;

  if (row.role === 'admin') {
    req.deptIds = null; /* เห็นทุกแผนก */
  } else if (row.role === 'teacher') {
    const owned = row.teacher_dept_ids || [];
    const granted = row.granted_dept_ids || [];
    const all = owned.slice();
    for (const g of granted) if (!all.includes(g)) all.push(g);
    req.ownedDeptIds = owned;
    req.deptIds = all;
  } else if (row.role === 'student') {
    req.deptIds = row.department_id ? [row.department_id] : [];
  }
  next();
}

/* ต้องเข้าสู่ระบบก่อน */
function requireLogin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'ยังไม่ได้เข้าสู่ระบบ' });
  }
  next();
}

/* ต้องเป็นบทบาทที่ระบุ (อย่างน้อยหนึ่ง) */
function requireRole(...roles) {
  return function (req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'ยังไม่ได้เข้าสู่ระบบ' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงส่วนนี้' });
    }
    next();
  };
}

/* บัญชีใหม่ที่ยังไม่เปลี่ยนรหัสผ่าน — ใช้ได้เฉพาะการเปลี่ยนรหัสผ่าน
   (route /api/auth/* ถูก mount ก่อนมิดเดิลแวร์ตัวนี้ จึงผ่านได้เสมอ) */
function gateMustChangePassword(req, res, next) {
  if (req.user && req.user.mustChangePassword) {
    return res.status(403).json({
      error: 'กรุณาเปลี่ยนรหัสผ่านก่อนใช้งานส่วนอื่น',
      mustChangePassword: true
    });
  }
  next();
}

/* ตรวจว่าผู้ใช้เห็นแผนกนี้ได้หรือไม่ — deptIds = null คือเห็นทุกแผนก */
function canSeeDept(deptIds, departmentId) {
  if (deptIds === null) return true;
  return Array.isArray(deptIds) && deptIds.includes(departmentId);
}

/* บริบทผู้ใช้สำหรับส่งเข้า service — รวมข้อมูลตัวตน + สิทธิ์แผนกไว้ใน object เดียว
   (service ทุกตัวใช้รูปร่างเดียวกัน: id/role/departmentId + deptIds/ownedDeptIds) */
function contextUser(req) {
  return Object.assign({}, req.user, {
    deptIds: req.deptIds,
    ownedDeptIds: req.ownedDeptIds
  });
}

module.exports = { loadUser, requireLogin, requireRole, gateMustChangePassword, toPublicUser, canSeeDept, contextUser, USER_SELECT };
