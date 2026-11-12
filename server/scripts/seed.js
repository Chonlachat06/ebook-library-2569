/* ============================================================
   scripts/seed.js — ใส่ข้อมูลตัวอย่างสำหรับทดสอบระบบ
   ------------------------------------------------------------
   วิธีใช้: npm run seed   (ต้องรัน npm run migrate ก่อน)
   - ใช้บัญชีผู้ดูแล (ADMIN_DB_* ใน .env)
   - ป้องกันการ seed ซ้ำ: ถ้ามีผู้ใช้อยู่แล้วจะไม่รัน
   - ข้อมูลตัวอย่าง: บัญชีทุกบทบาท (รหัสผ่าน demo1234) +
     ผลงาน 12 เล่ม + ประวัติการแปลง + บันทึกการใช้งาน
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

  console.log('=== ระบบระบบคลังเอกสาร: ใส่ข้อมูลตัวอย่าง ===');

  await client.connect();

  /* ป้องกัน seed ทับข้อมูลจริง */
  const check = await client.query('SELECT count(*)::int AS c FROM users');
  if (check.rows[0].c > 0) {
    console.error('มีข้อมูลผู้ใช้อยู่แล้ว ' + check.rows[0].c + ' บัญชี — จะไม่ seed ทับ');
    console.error('(ถ้าต้องการเริ่มใหม่: ล้างฐานข้อมูลด้วย npm run migrate บนฐานว่าง)');
    await client.end();
    process.exit(1);
  }

  const seedPath = path.join(ROOT_DIR, 'seed', '001-demo.sql');
  if (!fs.existsSync(seedPath)) {
    console.error('ไม่พบไฟล์ ' + seedPath);
    await client.end();
    process.exit(1);
  }

  const sql = fs.readFileSync(seedPath, 'utf8');
  process.stdout.write('รัน seed/001-demo.sql ... ');
  try {
    await client.query(sql);
  } catch (err) {
    console.log('ล้มเหลว');
    console.error('  ' + err.message);
    await client.end();
    process.exit(1);
  }
  console.log('เรียบร้อย');

  await client.end();
  console.log('=== ใส่ข้อมูลตัวอย่างเสร็จสมบูรณ์ ===');
  console.log('บัญชีทดสอบ (รหัสผ่านทุกบัญชี: demo1234):');
  console.log('  admin     (ผู้ดูแลระบบ)');
  console.log('  teacher1  (อาจารย์แผนกเทคโนโลยีสารสนเทศ + สิทธิ์ดูแผนกช่างไฟฟ้า)');
  console.log('  teacher2  (อาจารย์แผนกช่างไฟฟ้า + ช่างอิเล็กทรอนิกส์)');
  console.log('  teacher3  (อาจารย์แผนกการบัญชี)');
  console.log('  นักศึกษา: 66010001-66010004 (แผนก 100), 66020001-66020002 (101),');
  console.log('           66021001 (102), 66030001 (103)');
  console.log('  บัญชี 66010002 จะถูกให้เปลี่ยนรหัสผ่านครั้งแรก (must_change_password)');
}

main().catch((err) => {
  console.error('เชื่อมต่อฐานข้อมูลไม่ได้:', err.message);
  console.error('ตรวจค่า ADMIN_DB_* (หรือ DB_*) ในไฟล์ .env');
  process.exit(1);
});
