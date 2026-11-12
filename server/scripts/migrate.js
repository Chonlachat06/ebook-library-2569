/* ============================================================
   scripts/migrate.js — รันไฟล์ SQL ใน migrations/ ตามลำดับชื่อ
   ------------------------------------------------------------
   วิธีใช้: npm run migrate
   - ใช้บัญชีผู้ดูแล (ADMIN_DB_* ใน .env) เพราะต้องสร้างโครงสร้าง/สิทธิ์
   - ไฟล์ SQL แต่ละไฟล์มี BEGIN/COMMIT ภายในอยู่แล้ว
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const { config, ROOT_DIR } = require('../config');

async function main() {
  const client = new Client({
    host: config.adminDb.host,
    port: config.adminDb.port,
    database: config.adminDb.database,
    user: config.adminDb.user,
    password: config.adminDb.password
  });

  console.log('=== ระบบระบบคลังเอกสาร: ติดตั้ง/ปรับปรุงโครงสร้างฐานข้อมูล ===');
  console.log('เชื่อมต่อ: ' + config.adminDb.user + '@' + config.adminDb.host +
    ':' + config.adminDb.port + '/' + config.adminDb.database);

  await client.connect();

  const dir = path.join(ROOT_DIR, 'migrations');
  const files = fs.readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (!files.length) {
    console.error('ไม่พบไฟล์ .sql ใน ' + dir);
    await client.end();
    process.exit(1);
  }

  for (const file of files) {
    const sqlPath = path.join(dir, file);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    process.stdout.write('รัน ' + file + ' ... ');
    try {
      await client.query(sql);
      console.log('เรียบร้อย');
    } catch (err) {
      console.log('ล้มเหลว');
      console.error('  [' + file + '] ' + err.message);
      console.error('  หยุดการติดตั้ง — แก้ปัญหาแล้วรันใหม่ (ไฟล์ก่อนหน้าถูก commit ไว้แล้ว)');
      await client.end();
      process.exit(1);
    }
  }

  await client.end();
  console.log('=== ติดตั้งโครงสร้างเสร็จสมบูรณ์ (' + files.length + ' ไฟล์) ===');
}

main().catch((err) => {
  console.error('เชื่อมต่อฐานข้อมูลไม่ได้:', err.message);
  console.error('ตรวจค่า ADMIN_DB_* (หรือ DB_*) ในไฟล์ .env');
  process.exit(1);
});
