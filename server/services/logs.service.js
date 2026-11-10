/* ============================================================
   logs.service.js — ค้นหาบันทึกการใช้งาน (หน้าแอดมิน)
   ------------------------------------------------------------
   รูปร่างข้อมูลตรง demo-data.js:
   { id, ts, action, actionLabel, userName, userRole, detail, ip }
   ============================================================ */
'use strict';

const { query } = require('../db');
const { ACTION_LABELS, PAGING } = require('../config');

function actionLabel(action) {
  return ACTION_LABELS[action] || action;
}

/* แปลง query params → เงื่อนไข SQL (action/userId/date/from/to/q) */
function buildFilters(params) {
  const where = [];
  const args = [];
  const p = params || {};

  if (p.action && p.action !== 'all') {
    args.push(p.action);
    where.push('l.action = $' + args.length);
  }
  if (p.userId) {
    args.push(parseInt(p.userId, 10));
    where.push('l.user_id = $' + args.length);
  }
  if (p.date) {
    args.push(p.date);
    where.push('l.ts::date = $' + args.length);
  }
  if (p.from) {
    args.push(p.from);
    where.push('l.ts::date >= $' + args.length);
  }
  if (p.to) {
    args.push(p.to);
    where.push('l.ts::date <= $' + args.length);
  }
  if (p.q) {
    args.push('%' + String(p.q).trim() + '%');
    where.push('l.detail ILIKE $' + args.length);
  }

  return { whereSql: where.length ? 'WHERE ' + where.join(' AND ') : '', args };
}

async function queryLogs(params) {
  const { whereSql, args } = buildFilters(params);

  /* จำนวนทั้งหมด */
  const countR = await query('SELECT count(*) AS c FROM audit_logs l ' + whereSql, args);
  const total = Number(countR.rows[0].c);

  const page = Math.max(1, parseInt(params.page, 10) || 1);
  let perPage = parseInt(params.perPage, 10) || PAGING.listPageSize;
  if (perPage < 1) perPage = PAGING.listPageSize;
  if (perPage > PAGING.maxPerPage) perPage = PAGING.maxPerPage;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const curPage = Math.min(page, pages);
  const offset = (curPage - 1) * perPage;

  const r = await query(
    `SELECT l.id, l.ts, l.action, l.detail, l.ip,
            COALESCE(u.fullname, 'ไม่ทราบตัวตน') AS "userName",
            u.role AS "userRole"
     FROM audit_logs l
     LEFT JOIN users u ON u.id = l.user_id
     ${whereSql}
     ORDER BY l.ts DESC, l.id DESC
     LIMIT ${perPage} OFFSET ${offset}`,
    args
  );

  return {
    items: r.rows.map(mapLog),
    page: curPage,
    perPage,
    total,
    pages
  };
}

function mapLog(row) {
  return {
    id: row.id,
    ts: row.ts,
    action: row.action,
    actionLabel: actionLabel(row.action),
    userName: row.userName,
    userRole: row.userRole || null,
    detail: row.detail,
    ip: row.ip
  };
}

/* รายการกิจกรรมสำหรับ dropdown ของหน้ากรองบันทึก */
function actions() {
  return ACTION_LABELS;
}

module.exports = { queryLogs, actions, actionLabel };
