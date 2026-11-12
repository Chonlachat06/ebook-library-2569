/* ============================================================
   users.service.js — บัญชีผู้ใช้ทุกบทบาท
   ------------------------------------------------------------
   - เข้าสู่ระบบด้วย bcrypt (ตรวจ hash ที่ pgcrypto สร้างได้)
   - เปลี่ยนรหัสผ่าน (กติการหัสผ่านตรง validation.js ของ Frontend)
   - แอดมินเท่านั้นที่สร้าง/ลบบัญชี (ทั้งนักศึกษาและอาจารย์)
   - อาจารย์ดูรายชื่อ/รีเซ็ตรหัสผ่าน/ปิด-เปิดบัญชีนักศึกษาในแผนกที่ดูแล
   ============================================================ */
'use strict';

const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const { query, withTx } = require('../db');
const { ApiError } = require('../api-error');
const { addLog } = require('./audit.service');
const { toPublicUser, USER_SELECT } = require('../middleware/auth');

/* ---------- กติการหัสผ่าน (ตรง validation.js ของ Frontend) ---------- */
function passwordRules(pwd) {
  const p = String(pwd || '');
  return {
    length: p.length >= 8,
    upper: /[A-Z]/.test(p),
    lower: /[a-z]/.test(p),
    digit: /[0-9]/.test(p) || /[๐-๙]/.test(p)
  };
}

function allRulesPassed(pwd) {
  const r = passwordRules(pwd);
  for (const k in r) if (!r[k]) return false;
  return true;
}

/* สร้างรหัสผ่านชั่วคราว 8 ตัวอักษร (ชุดตัวอักษรตรง demo-data.js) */
function genPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  const bytes = crypto.randomBytes(8);
  for (let i = 0; i < 8; i++) out += chars.charAt(bytes[i] % chars.length);
  return out;
}

/* ---------- เข้าสู่ระบบ ---------- */
async function login(username, password, ip) {
  const uname = String(username || '').trim();
  const pwd = String(password || '');

  const r = await query('SELECT id, password_hash, is_active, role, fullname FROM users WHERE username = $1', [uname]);
  const u = r.rows[0];

  /* ไม่บอกว่าผิดรหัสผู้ใช้หรือรหัสผ่าน — ป้องกันการสำรวจบัญชี */
  if (!u || !bcrypt.compareSync(pwd, u.password_hash)) {
    await addLog(query, u ? u.id : null, 'login_failed',
      'พยายามเข้าสู่ระบบด้วยรหัสผู้ใช้ ' + uname + ' ไม่สำเร็จ', ip);
    throw new ApiError(400, 'รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  }
  if (!u.is_active) {
    throw new ApiError(400, 'บัญชีนี้ถูกระงับการใช้งาน');
  }

  await query('UPDATE users SET last_login_at = now(), failed_login_count = 0 WHERE id = $1', [u.id]);
  await addLog(query, u.id, 'login',
    'เข้าสู่ระบบ (' + (u.role === 'student' ? 'นักศึกษา' : u.role === 'teacher' ? 'อาจารย์' : 'ผู้ดูแลระบบ') + ')', ip);

  const detail = await query(USER_SELECT, [u.id]);
  return toPublicUser(detail.rows[0]);
}

/* ---------- เปลี่ยนรหัสผ่าน ---------- */
async function changePassword(userId, oldPassword, newPassword, ip) {
  const r = await query('SELECT id, password_hash, must_change_password FROM users WHERE id = $1', [userId]);
  const u = r.rows[0];
  if (!u) throw new ApiError(400, 'ไม่พบผู้ใช้นี้');

  if (!bcrypt.compareSync(String(oldPassword || ''), u.password_hash)) {
    throw new ApiError(400, 'รหัสผ่านเดิมไม่ถูกต้อง');
  }
  if (!allRulesPassed(newPassword)) {
    throw new ApiError(400, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร ประกอบด้วยตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก และตัวเลขอย่างน้อยหนึ่งตัว');
  }
  if (String(newPassword) === String(oldPassword)) {
    throw new ApiError(400, 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
  }

  const hash = bcrypt.hashSync(String(newPassword), 10);
  await query('UPDATE users SET password_hash = $1, must_change_password = FALSE WHERE id = $2', [hash, userId]);
  await addLog(query, userId, 'password_change',
    u.must_change_password ? 'เปลี่ยนรหัสผ่านครั้งแรกสำเร็จ' : 'เปลี่ยนรหัสผ่านสำเร็จ', ip);
  return { ok: true };
}

/* ---------- ฝั่งแอดมิน: สร้าง/ลบบัญชีนักศึกษา (ทุกแผนก) ---------- */
async function createStudent(admin, form, ip) {
  if (!admin || admin.role !== 'admin') {
    throw new ApiError(403, 'เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้');
  }

  const username = String(form.username || '').trim();
  const fullname = String(form.fullname || '').trim();
  const email = String(form.email || '').trim() || null;
  const deptId = parseInt(form.departmentId, 10);
  const studentKind = (form.studentKind === 'school') ? 'school' : 'college';

  if (!username) throw new ApiError(400, 'กรุณากรอกรหัสนักศึกษา');
  if (!fullname) throw new ApiError(400, 'กรุณากรอกชื่อ-นามสกุล');
  if (!/^[0-9]{8,12}$/.test(username)) {
    throw new ApiError(400, 'รหัสนักศึกษาต้องเป็นตัวเลข 8-12 หลัก');
  }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new ApiError(400, 'รูปแบบอีเมลไม่ถูกต้อง');
  }

  const dup = await query('SELECT 1 FROM users WHERE username = $1', [username]);
  if (dup.rows.length) throw new ApiError(400, 'รหัสนักศึกษานี้มีในระบบแล้ว');

  const dept = await query('SELECT id, level FROM departments WHERE id = $1', [deptId]);
  if (!dept.rows.length || dept.rows[0].level !== 'department') {
    throw new ApiError(400, 'ไม่พบแผนกที่เลือก');
  }

  const pwd = form.password || genPassword();
  const hash = bcrypt.hashSync(pwd, 10);

  const uid = await withTx(async (client) => {
    const ins = await client.query(
      `INSERT INTO users (username, password_hash, fullname, role, email, student_code, department_id, student_kind, must_change_password)
       VALUES ($1, $2, $3, 'student', $4, $5, $6, $7, TRUE)
       RETURNING id`,
      [username, hash, fullname, email, username, deptId, studentKind]
    );
    const id = ins.rows[0].id;
    await addLog(client, admin.id, 'user_create',
      'สร้างบัญชีนักศึกษา ' + username + ' (' + await deptNameOf(client, deptId) + ')', ip);
    return id;
  });

  const detail = await query(USER_SELECT, [uid]);
  const out = toPublicUser(detail.rows[0]);
  out.generatedPassword = pwd;
  return out;
}

async function deleteStudent(admin, studentId, ip) {
  if (!admin || admin.role !== 'admin') {
    throw new ApiError(403, 'เฉพาะผู้ดูแลระบบเท่านั้นที่ลบบัญชีได้');
  }
  const u = await loadUserById(studentId);
  if (!u || u.role !== 'student') throw new ApiError(404, 'ไม่พบบัญชีนักศึกษานี้');

  const refs = await query(
    'SELECT count(*) AS c FROM work_members WHERE student_id = $1', [studentId]);
  const worksCount = Number(refs.rows[0].c);
  if (worksCount > 0) {
    throw new ApiError(409,
      'ลบบัญชีไม่ได้เพราะนักศึกษามีผลงานผูกอยู่ ' + worksCount + ' รายการ — ใช้ "ปิดใช้งานบัญชี" แทน');
  }

  await withTx(async (client) => {
    await client.query('DELETE FROM users WHERE id = $1', [studentId]);
    await addLog(client, admin.id, 'user_delete', 'ลบบัญชีนักศึกษา ' + u.username, ip);
  });
  return { ok: true, id: studentId, username: u.username };
}

/* รายชื่อนักศึกษาทั้งหมด (แอดมิน) — กรองแผนก/ค้นหาได้ */
async function listStudents(params) {
  const args = [];
  let where = 'u.role = \'student\'';
  if (params && params.departmentId) {
    args.push(parseInt(params.departmentId, 10));
    where += ' AND u.department_id = $' + args.length;
  }
  if (params && params.q) {
    args.push('%' + String(params.q).trim() + '%');
    where += ' AND (u.fullname ILIKE $' + args.length + ' OR u.username::text ILIKE $' + args.length + ')';
  }
  const r = await query(
    `SELECT u.id, u.username, u.fullname, u.role, u.email, u.is_active,
            u.must_change_password, u.student_kind, u.department_id, d.name AS department_name,
            (SELECT count(*) FROM work_members wm JOIN works w ON w.id = wm.work_id
               WHERE wm.student_id = u.id) AS works_count,
            (SELECT count(*) FROM work_members wm JOIN works w ON w.id = wm.work_id
               WHERE wm.student_id = u.id AND w.status = 'published') AS published_count
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     WHERE ${where}
     ORDER BY u.id`,
    args
  );
  return r.rows.map((row) => {
    const p = toPublicUser(row);
    p.worksCount = Number(row.works_count);
    p.publishedCount = Number(row.published_count);
    return p;
  });
}

/* รีเซ็ต/ปิด-เปิดบัญชีนักศึกษา — อาจารย์ทำได้เฉพาะแผนกที่ดูแล แอดมินทำได้ทุกแผนก */
function canManageStudent(actor, u) {
  if (!actor) return false;
  if (actor.role === 'admin') return true;
  return actor.role === 'teacher' && Array.isArray(actor.ownedDeptIds)
    && actor.ownedDeptIds.includes(u.department_id);
}

async function toggleStudentActive(actor, studentId, ip) {
  const u = await loadUserById(studentId);
  if (!u || u.role !== 'student') throw new ApiError(404, 'ไม่พบบัญชีนักศึกษานี้');
  if (!canManageStudent(actor, u)) {
    throw new ApiError(403, 'ไม่อยู่ในแผนกที่คุณดูแล');
  }
  await query('UPDATE users SET is_active = NOT is_active WHERE id = $1', [studentId]);
  await addLog(query, actor.id, 'user_update',
    (u.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน') + 'บัญชีนักศึกษา ' + u.username, ip);

  const fresh = await loadUserById(studentId);
  return toPublicUser(fresh);
}

async function resetStudentPassword(actor, studentId, ip) {
  const u = await loadUserById(studentId);
  if (!u || u.role !== 'student') throw new ApiError(404, 'ไม่พบบัญชีนักศึกษานี้');
  if (!canManageStudent(actor, u)) {
    throw new ApiError(403, 'ไม่อยู่ในแผนกที่คุณดูแล');
  }
  const pwd = genPassword();
  const hash = bcrypt.hashSync(pwd, 10);
  await query('UPDATE users SET password_hash = $1, must_change_password = TRUE WHERE id = $2', [hash, studentId]);
  await addLog(query, actor.id, 'password_reset', 'ตั้งรหัสผ่านใหม่ให้นักศึกษา ' + u.username, ip);
  return { id: u.id, username: u.username, fullname: u.fullname, generatedPassword: pwd };
}

/* รายชื่อนักศึกษาในแผนกที่อาจารย์ดูแลโดยตรง + ค้นหา */
async function teacherStudents(teacher, params) {
  const args = [teacher.ownedDeptIds];
  let where = 'u.role = \'student\' AND u.department_id = ANY($1::int[])';
  if (params.q) {
    args.push('%' + String(params.q).trim() + '%');
    where += ' AND (u.fullname ILIKE $2 OR u.username::text ILIKE $2)';
  }
  const r = await query(
    `SELECT u.id, u.username, u.fullname, u.role, u.email, u.is_active,
            u.must_change_password, u.student_kind, u.department_id, d.name AS department_name,
            (SELECT count(*) FROM work_members wm JOIN works w ON w.id = wm.work_id
               WHERE wm.student_id = u.id) AS works_count,
            (SELECT count(*) FROM work_members wm JOIN works w ON w.id = wm.work_id
               WHERE wm.student_id = u.id AND w.status = 'published') AS published_count
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     WHERE ${where}
     ORDER BY u.id`,
    args
  );
  return r.rows.map((row) => {
    const p = toPublicUser(row);
    p.worksCount = Number(row.works_count);
    p.publishedCount = Number(row.published_count);
    return p;
  });
}

/* ---------- ฝั่งแอดมิน: จัดการอาจารย์ ---------- */
async function listTeachers() {
  const r = await query(
    `SELECT u.id, u.username, u.fullname, u.role, u.email, u.is_active,
            u.must_change_password,
            (SELECT array_agg(td.department_id ORDER BY td.department_id)
               FROM teacher_departments td WHERE td.teacher_id = u.id) AS teacher_dept_ids,
            (SELECT array_agg(d.name ORDER BY td.department_id)
               FROM teacher_departments td JOIN departments d ON d.id = td.department_id
               WHERE td.teacher_id = u.id) AS department_names,
            (SELECT count(*) FROM works w
               WHERE w.department_id = ANY (SELECT td2.department_id FROM teacher_departments td2
                       WHERE td2.teacher_id = u.id)
                 AND w.status IN ('published', 'converting')) AS works_approved
     FROM users u
     WHERE u.role = 'teacher'
     ORDER BY u.id`
  );
  return r.rows.map((row) => {
    const p = toPublicUser(row);
    p.departmentNames = row.department_names || [];
    p.worksApproved = Number(row.works_approved);
    return p;
  });
}

async function createTeacher(admin, form, ip) {
  const username = String(form.username || '').trim();
  const fullname = String(form.fullname || '').trim();
  const email = String(form.email || '').trim() || null;
  const deptIds = (Array.isArray(form.departmentIds) ? form.departmentIds : [form.departmentIds])
    .map((x) => parseInt(x, 10)).filter((x) => !isNaN(x));

  if (!username) throw new ApiError(400, 'กรุณากรอกรหัสผู้ใช้ของอาจารย์');
  if (!fullname) throw new ApiError(400, 'กรุณากรอกชื่อ-นามสกุล');
  if (!deptIds.length) throw new ApiError(400, 'กรุณาเลือกแผนกที่อาจารย์ดูแลอย่างน้อย 1 แผนก');

  const dup = await query('SELECT 1 FROM users WHERE username = $1', [username]);
  if (dup.rows.length) throw new ApiError(400, 'รหัสผู้ใช้นี้มีในระบบแล้ว');

  const pwd = form.password || genPassword();
  const hash = bcrypt.hashSync(pwd, 10);

  const uid = await withTx(async (client) => {
    const ins = await client.query(
      `INSERT INTO users (username, password_hash, fullname, role, email, must_change_password)
       VALUES ($1, $2, $3, 'teacher', $4, TRUE) RETURNING id`,
      [username, hash, fullname, email]
    );
    const id = ins.rows[0].id;
    for (const d of deptIds) {
      await client.query('INSERT INTO teacher_departments (teacher_id, department_id) VALUES ($1, $2)', [id, d]);
    }
    const names = [];
    for (const d of deptIds) names.push(await deptNameOf(client, d));
    await addLog(client, admin.id, 'user_create',
      'สร้างบัญชีอาจารย์ ' + username + ' (' + names.join(', ') + ')', ip);
    return id;
  });

  const detail = await query(USER_SELECT, [uid]);
  const out = toPublicUser(detail.rows[0]);
  out.generatedPassword = pwd;
  return out;
}

async function updateTeacherDepartments(admin, teacherId, deptIds, ip) {
  const u = await loadUserById(teacherId);
  if (!u || u.role !== 'teacher') throw new ApiError(404, 'ไม่พบบัญชีอาจารย์นี้');

  const ids = (Array.isArray(deptIds) ? deptIds : [deptIds])
    .map((x) => parseInt(x, 10)).filter((x) => !isNaN(x));

  await withTx(async (client) => {
    await client.query('DELETE FROM teacher_departments WHERE teacher_id = $1', [teacherId]);
    for (const d of ids) {
      await client.query('INSERT INTO teacher_departments (teacher_id, department_id) VALUES ($1, $2)', [teacherId, d]);
    }
    await addLog(client, admin.id, 'user_update', 'ปรับแผนกที่ดูแลของอาจารย์ ' + u.username, ip);
  });

  const detail = await query(USER_SELECT, [teacherId]);
  return toPublicUser(detail.rows[0]);
}

async function resetTeacherPassword(admin, teacherId, ip) {
  const u = await loadUserById(teacherId);
  if (!u || u.role !== 'teacher') throw new ApiError(404, 'ไม่พบบัญชีอาจารย์นี้');
  const pwd = genPassword();
  const hash = bcrypt.hashSync(pwd, 10);
  await query('UPDATE users SET password_hash = $1, must_change_password = TRUE WHERE id = $2', [hash, teacherId]);
  await addLog(query, admin.id, 'password_reset', 'ตั้งรหัสผ่านใหม่ให้อาจารย์ ' + u.username, ip);
  return { id: u.id, username: u.username, fullname: u.fullname, generatedPassword: pwd };
}

async function toggleTeacherActive(admin, teacherId, ip) {
  const u = await loadUserById(teacherId);
  if (!u || u.role !== 'teacher') throw new ApiError(404, 'ไม่พบบัญชีอาจารย์นี้');
  await query('UPDATE users SET is_active = NOT is_active WHERE id = $1', [teacherId]);
  await addLog(query, admin.id, 'user_update',
    (u.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน') + 'บัญชีอาจารย์ ' + u.username, ip);
  const fresh = await loadUserById(teacherId);
  return toPublicUser(fresh);
}

async function deleteTeacher(admin, teacherId, ip) {
  if (!admin || admin.role !== 'admin') {
    throw new ApiError(403, 'เฉพาะผู้ดูแลระบบเท่านั้นที่ลบบัญชีได้');
  }
  const u = await loadUserById(teacherId);
  if (!u || u.role !== 'teacher') throw new ApiError(404, 'ไม่พบบัญชีอาจารย์นี้');

  const refs = await query(
    `SELECT
       (SELECT count(*) FROM works WHERE advisor_id = $1) AS works_count,
       (SELECT count(*) FROM reviews WHERE reviewer_id = $1) AS reviews_count,
       (SELECT count(*) FROM conversions WHERE requested_by = $1) AS conversions_count,
       (SELECT count(*) FROM cross_dept_access WHERE granted_by = $1) AS grants_count`,
    [teacherId]
  );
  const row = refs.rows[0];
  const parts = [];
  if (Number(row.works_count)) parts.push('ผลงานที่ปรึกษา ' + Number(row.works_count) + ' เล่ม');
  if (Number(row.reviews_count)) parts.push('ประวัติการตรวจ ' + Number(row.reviews_count) + ' รายการ');
  if (Number(row.conversions_count)) parts.push('งานแปลง ' + Number(row.conversions_count) + ' รายการ');
  if (Number(row.grants_count)) parts.push('สิทธิ์ที่ให้ไว้ ' + Number(row.grants_count) + ' รายการ');
  if (parts.length) {
    throw new ApiError(409,
      'ลบบัญชีไม่ได้เพราะอาจารย์มีข้อมูลผูกอยู่ (' + parts.join(', ') + ') — ใช้ "ปิดใช้งานบัญชี" แทน');
  }

  await withTx(async (client) => {
    await client.query('DELETE FROM users WHERE id = $1', [teacherId]);
    await addLog(client, admin.id, 'user_delete', 'ลบบัญชีอาจารย์ ' + u.username, ip);
  });
  return { ok: true, id: teacherId, username: u.username };
}

/* ---------- รายชื่ออาจารย์ที่ปรึกษา (ใช้ในฟอร์มส่งผลงาน) ---------- */
async function advisors(user) {
  const r = await query(`
    SELECT u.id, u.username, u.fullname, u.role, u.email, u.is_active,
           u.must_change_password, u.department_id,
           (SELECT array_agg(td.department_id ORDER BY td.department_id)
              FROM teacher_departments td WHERE td.teacher_id = u.id) AS teacher_dept_ids
    FROM users u
    WHERE u.role = 'teacher' AND u.is_active
    ORDER BY u.id
  `);

  return r.rows
    .filter((row) => {
      if (user.role === 'admin') return true;
      const first = (row.teacher_dept_ids || [])[0];
      return user.deptIds.includes(first);
    })
    .map((row) => toPublicUser(row));
}

/* รายชื่อผู้ใช้ทั้งหมด (แอดมิน) */
async function listUsers() {
  const r = await query(USER_SELECT.replace('WHERE u.id = $1', 'WHERE TRUE ORDER BY u.id'), []);
  return r.rows.map((row) => toPublicUser(row));
}

/* ---------- ตัวช่วยภายใน ---------- */
async function loadUserById(id) {
  const r = await query(
    'SELECT id, username, fullname, role, department_id, is_active FROM users WHERE id = $1', [id]);
  return r.rows[0] || null;
}

async function deptNameOf(client, deptId) {
  const r = await client.query('SELECT name FROM departments WHERE id = $1', [deptId]);
  return r.rows.length ? r.rows[0].name : '—';
}

async function forgotPassword(identifier, ip) {
  const iden = String(identifier || '').trim();
  if (!iden) throw new ApiError(400, 'กรุณากรอกรหัสผู้ใช้หรืออีเมล');

  const r = await query(
    'SELECT id, username, email, is_active FROM users WHERE username = $1 OR email = $1 LIMIT 1',
    [iden]
  );
  const u = r.rows[0];
  if (!u) throw new ApiError(404, 'ไม่พบบัญชีที่ตรงกับข้อมูลที่ระบุ');
  if (!u.is_active) throw new ApiError(400, 'บัญชีนี้ถูกระงับการใช้งาน');

  const pwd = genPassword();
  const hash = bcrypt.hashSync(pwd, 10);
  await query(
    'UPDATE users SET password_hash = $1, must_change_password = TRUE WHERE id = $2',
    [hash, u.id]
  );
  await addLog(query, u.id, 'password_reset', 'กู้รหัสผ่านบัญชี ' + u.username, ip);
  return { username: u.username, generatedPassword: pwd };
}

module.exports = {
  login, changePassword, forgotPassword,
  createStudent, deleteStudent, listStudents, toggleStudentActive, resetStudentPassword, teacherStudents,
  listTeachers, createTeacher, updateTeacherDepartments, resetTeacherPassword, toggleTeacherActive, deleteTeacher,
  advisors, listUsers, genPassword, allRulesPassed
};
