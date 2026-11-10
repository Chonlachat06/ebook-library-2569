/* ============================================================
   grants.service.js — สิทธิ์อาจารย์เข้าถึงแผนกอื่น (cross_dept_access)
   ------------------------------------------------------------
   รูปร่างข้อมูลตรง demo-data.js:
   { id, userId, teacherName, teacherUsername, departmentId,
     departmentName, level, reason, grantedByName, createdAt }
   ============================================================ */
'use strict';

const { query } = require('../db');
const { ApiError } = require('../api-error');
const { addLog } = require('./audit.service');

const GRANT_SELECT = `
  SELECT g.id, g.user_id AS "userId",
         u.fullname  AS "teacherName",
         u.username  AS "teacherUsername",
         g.department_id AS "departmentId",
         d.name      AS "departmentName",
         g.level, g.reason,
         gu.fullname AS "grantedByName",
         g.created_at AS "createdAt"
  FROM cross_dept_access g
  JOIN users u ON u.id = g.user_id
  JOIN departments d ON d.id = g.department_id
  JOIN users gu ON gu.id = g.granted_by
  WHERE g.revoked_at IS NULL
`;

/* ---------- รายการสิทธิ์ทั้งหมดที่ยังมีผล ---------- */
async function listGrants() {
  const r = await query(GRANT_SELECT + ' ORDER BY g.id');
  return r.rows;
}

/* ---------- ให้สิทธิ์ข้ามแผนก ---------- */
async function grantAccess(admin, form, ip) {
  const userId = parseInt(form.userId, 10);
  const deptId = parseInt(form.departmentId, 10);
  const level = String(form.level || '');
  const reason = String(form.reason || '').trim();

  if (!userId || !deptId) throw new ApiError(400, 'เลือกอาจารย์ก่อน');
  if (level !== 'view' && level !== 'review') {
    throw new ApiError(400, 'ระดับสิทธิ์ต้องเป็น view หรือ review');
  }
  if (!reason) {
    throw new ApiError(400, 'กรุณาระบุเหตุผลการให้สิทธิ์ (จะบันทึกใน Audit Log)');
  }

  const uR = await query(
    'SELECT id, username, fullname, role FROM users WHERE id = $1', [userId]);
  const u = uR.rows[0];
  if (!u || u.role !== 'teacher') throw new ApiError(400, 'เลือกอาจารย์ก่อน');

  /* อาจารย์ดูแลแผนกนี้อยู่แล้ว → ไม่ต้องให้สิทธิ์ซ้ำ */
  const ownedR = await query(
    'SELECT 1 FROM teacher_departments WHERE teacher_id = $1 AND department_id = $2',
    [userId, deptId]);
  if (ownedR.rows.length) {
    throw new ApiError(400, 'อาจารย์ท่านนี้ดูแลแผนกนี้อยู่แล้ว');
  }

  /* มีสิทธิ์นี้อยู่แล้ว (ยังไม่ถูกเพิกถอน) */
  const dupR = await query(
    'SELECT 1 FROM cross_dept_access WHERE user_id = $1 AND department_id = $2 AND revoked_at IS NULL',
    [userId, deptId]);
  if (dupR.rows.length) {
    throw new ApiError(400, 'มีสิทธิ์นี้อยู่แล้วในระบบ');
  }

  const ins = await query(
    `INSERT INTO cross_dept_access (user_id, department_id, level, reason, granted_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [userId, deptId, level, reason, admin.id]);

  const dR = await query('SELECT name FROM departments WHERE id = $1', [deptId]);
  const deptName = dR.rows.length ? dR.rows[0].name : '—';

  await addLog(query, admin.id, 'access_grant',
    'ให้สิทธิ์' + u.fullname + ' เข้าถึง' + deptName +
    ' (' + (level === 'review' ? 'Review' : 'View') + ')', ip);

  /* คืนรายการใหม่ในรูปร่างเดียวกับ listGrants */
  const full = await query(GRANT_SELECT + ' AND g.id = $1', [ins.rows[0].id]);
  return full.rows[0];
}

/* ---------- เพิกถอนสิทธิ์ (soft delete — เก็บเวลาการเพิกถอน) ---------- */
async function revokeGrant(admin, grantId, ip) {
  const r = await query(
    `UPDATE cross_dept_access SET revoked_at = now()
     WHERE id = $1 AND revoked_at IS NULL
     RETURNING id, department_id`,
    [grantId]);
  if (!r.rows.length) throw new ApiError(404, 'ไม่พบสิทธิ์นี้');

  const dR = await query('SELECT name FROM departments WHERE id = $1', [r.rows[0].department_id]);
  const deptName = dR.rows.length ? dR.rows[0].name : '—';

  await addLog(query, admin.id, 'access_revoke',
    'เพิกถอนสิทธิ์ข้ามแผนก #' + grantId + ' (' + deptName + ')', ip);

  return { ok: true };
}

module.exports = { listGrants, grantAccess, revokeGrant };
