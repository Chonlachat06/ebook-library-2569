/* ============================================================
   departments.service.js — โครงหน่วยงาน (คณะ > สาขา > แผนก)
   ------------------------------------------------------------
   - list()   รายการแบนพร้อม path เต็ม (fn_dept_path จากฐานข้อมูล)
   - tree()   ต้นไม้หน่วยงาน + จำนวนผลงาน (หน้าแอดมิน)
   - create() สร้างหน่วยงานใหม่ (แอดมินเท่านั้น)
   ============================================================ */
'use strict';

const { query, withTx } = require('../db');
const { ApiError } = require('../api-error');
const { addLog } = require('./audit.service');

const LEVELS = ['faculty', 'branch', 'department'];

/* รายการหน่วยงานทั้งหมด พร้อมเส้นทางเต็ม (เรียงตาม id เหมือนโหมดสาธิต) */
async function list() {
  const r = await query(`
    SELECT d.id, d.level, d.code, d.name, d.parent_id AS "parentId",
           fn_dept_path(d.id) AS path
    FROM departments d
    ORDER BY d.id
  `);
  return r.rows;
}

/* ต้นไม้หน่วยงาน — จำนวนผลงานนับเฉพาะระดับแผนก */
async function tree() {
  const r = await query(`
    SELECT d.id, d.level, d.code, d.name, d.parent_id AS "parentId",
           COALESCE(s.work_count, 0) AS "worksCount"
    FROM departments d
    LEFT JOIN v_department_stats s ON s.department_id = d.id
    ORDER BY d.id
  `);

  const byId = {};
  for (const row of r.rows) {
    byId[row.id] = {
      id: row.id,
      level: row.level,
      code: row.code,
      name: row.name,
      worksCount: row.level === 'department' ? Number(row.worksCount) : 0,
      children: []
    };
  }
  const roots = [];
  for (const row of r.rows) {
    const node = byId[row.id];
    if (row.parentId && byId[row.parentId]) byId[row.parentId].children.push(node);
    else roots.push(node);
  }
  return roots;
}

/* สร้างหน่วยงานใหม่ */
async function create(adminUser, form, ip) {
  const level = String(form.level || '');
  const code = String(form.code || '').trim();
  const name = String(form.name || '').trim();
  const parentId = form.parentId ? parseInt(form.parentId, 10) : null;

  if (!LEVELS.includes(level)) {
    throw new ApiError(400, 'ระดับหน่วยงานไม่ถูกต้อง (ต้องเป็น faculty/branch/department)');
  }
  if (!code) throw new ApiError(400, 'กรุณากรอกรหัสหน่วยงาน');
  if (!name) throw new ApiError(400, 'กรุณากรอกชื่อหน่วยงาน');
  if (level !== 'faculty' && !parentId) {
    throw new ApiError(400, 'สาขา/แผนก ต้องมีหน่วยงานแม่');
  }

  /* ตรวจรหัสซ้ำล่วงหน้าเพื่อให้ได้ข้อความภาษาไทยชัดเจน */
  const dup = await query('SELECT 1 FROM departments WHERE code = $1', [code]);
  if (dup.rows.length) throw new ApiError(400, 'รหัสหน่วยงานนี้มีในระบบแล้ว');

  if (parentId) {
    const parent = await query('SELECT id, level FROM departments WHERE id = $1', [parentId]);
    if (!parent.rows.length) throw new ApiError(400, 'ไม่พบหน่วยงานแม่ที่อ้างถึง');
  }

  const r = await query(
    `INSERT INTO departments (level, code, name, parent_id)
     VALUES ($1, $2, $3, $4) RETURNING id, level, code, name, parent_id AS "parentId"`,
    [level, code, name, parentId]
  );
  const d = r.rows[0];

  await addLog(query, adminUser.id, 'dept_create',
    'สร้างหน่วยงาน ' + name + ' (' + code + ')', ip);
  return d;
}

/* ชื่อแผนก (id → ชื่อ) */
async function deptName(id) {
  if (!id) return '—';
  const r = await query('SELECT name FROM departments WHERE id = $1', [id]);
  return r.rows.length ? r.rows[0].name : '—';
}

module.exports = { list, tree, create, deptName };
