/* ============================================================
   db.js — พูลการเชื่อมต่อ PostgreSQL + ตัวช่วยทรานสแอกชัน
   ------------------------------------------------------------
   - ทุกคำสั่งของระบบใช้บัญชี ebook_app (สิทธิน้อยที่สุด)
   - withTx() สำหรับงานหลายตาราง เช่น ส่งผลงาน (works + members + files + rounds)
   ============================================================ */
'use strict';

const { Pool } = require('pg');
const { config } = require('./config');

const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.database,
  user: config.db.user,
  password: config.db.password,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 8000
});

pool.on('error', (err) => {
  console.error('[pg] พูลฐานข้อมูลผิดพลาด:', err.message);
});

/* คำสั่งเดี่ยวผ่านพูล */
function query(text, params) {
  return pool.query(text, params);
}

/* ทรานสแอกชัน: withTx(async (client) => { ... }) */
async function withTx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (e) { /* ไม่มีผล */ }
    throw err;
  } finally {
    client.release();
  }
}

/* ทดสอบการเชื่อมต่อ (ใช้ตอนสตาร์ทเซิร์ฟเวอร์) */
async function ping() {
  const r = await pool.query('SELECT 1 AS ok');
  return r.rows[0].ok === 1;
}

module.exports = { pool, query, withTx, ping };
