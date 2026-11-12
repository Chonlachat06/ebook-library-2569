/* ============================================================
   scripts/extract-covers.js — สกัดรูปปกจาก EPUB ที่เผยแพร่แล้ว
   ------------------------------------------------------------
   วิธีใช้: npm run covers
   - ใช้กับเล่มที่เผยแพร่ก่อน Phase 7 (เช่นข้อมูล seed) เพื่อ
     สร้าง storage/covers/<workId>.png ย้อนหลังให้ครบทุกเล่ม
   - เล่มที่แปลงใหม่หลัง Phase 7 ตัวประมวลผลจะสกัดปกให้อัตโนมัติ
   - ใช้โปรแกรมสำเร็จรูป unzip เท่านั้น (ไม่มีการแตกไฟล์เอง)
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const { config } = require('../config');
const { extractEpubCover } = require('../file-utils');

async function main() {
  const client = new Client({
    host: config.adminDb.host,
    port: config.adminDb.port,
    database: config.adminDb.database,
    user: config.adminDb.user,
    password: config.adminDb.password
  });

  console.log('=== ระบบระบบคลังเอกสาร: สกัดรูปปกจาก EPUB ที่เผยแพร่แล้ว ===');
  await client.connect();

  /* ทุกผลงานที่เผยแพร่แล้วและมีไฟล์ EPUB ในที่จัดเก็บ */
  const r = await client.query(`
    SELECT w.id, w.title,
           EXISTS (
             SELECT 1 FROM files f
             WHERE f.work_id = w.id AND f.kind = 'epub' AND f.stored_name = w.id || '.epub'
           ) AS has_epub
      FROM works w
     WHERE w.status = 'published'
     ORDER BY w.id
  `);

  let ok = 0, miss = 0, skip = 0;
  for (const row of r.rows) {
    const dest = path.join(config.storageDirs.covers, row.id + '.png');
    if (fs.existsSync(dest)) {
      console.log('ข้าม #' + row.id + ' — มีปกอยู่แล้ว');
      skip++;
      continue;
    }
    const epub = path.join(config.storageDirs.epub, row.id + '.epub');
    if (!row.has_epub || !fs.existsSync(epub)) {
      console.log('ไม่มี EPUB #' + row.id + ' "' + row.title + '"');
      miss++;
      continue;
    }
    const done = await extractEpubCover(epub, dest, config.storageDirs.temp);
    if (done) {
      console.log('สกัดปก #' + row.id + ' "' + row.title + '" เรียบร้อย');
      ok++;
    } else {
      console.log('ไม่พบไฟล์ปกใน EPUB #' + row.id + ' "' + row.title + '"');
      miss++;
    }
  }

  console.log('---');
  console.log('สำเร็จ ' + ok + ' เล่ม, ไม่พบปก ' + miss + ' เล่ม, ข้าม ' + skip + ' เล่ม');
  await client.end();
}

main().catch((err) => {
  console.error('[ข้อผิดพลาด]', err.message);
  process.exit(1);
});
