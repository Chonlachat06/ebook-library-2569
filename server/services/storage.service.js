/* ============================================================
   storage.service.js — ข้อมูลจัดเก็บไฟล์ (ฝั่งแอดมิน)
   ------------------------------------------------------------
   ทำงานกับ "ไฟล์จริงบนดิสก์" ของ storage/originals + storage/epub:
   - storageOverview : สรุปพื้นที่ใช้งาน (ตรง v_storage_by_department)
   - scanOrphans     : หาไฟล์บนดิสก์ที่ไม่มีในฐานข้อมูล
   - cleanOrphans    : ลบไฟล์ไม่มีเจ้าของที่เลือก
   - verifyIntegrity : ตรวจไฟล์หาย/checksum ไม่ตรง
   ------------------------------------------------------------
   รูปร่างข้อมูลตรง demo-data.js:
   - overview : { totalBytes, quotaBytes, pdfCount, epubCount,
                  breakdown[], largestFiles[10], orphanCount }
   - orphan  : { id, fileName, kind, sizeBytes, modifiedAt }
   - verify   : { totalChecked, problems: [{ workId, workTitle, issue }] }
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { query } = require('../db');
const { ApiError } = require('../api-error');
const { addLog } = require('./audit.service');
const { config } = require('../config');

/* ไดเรกทอรีจัดเก็บตามชนิดไฟล์ */
function dirForKind(kind) {
  if (kind === 'epub') return config.storageDirs.epub;
  return config.storageDirs.originals;
}

/* ---------- สแกนไฟล์บนดิสก์ที่ไม่มีในฐานข้อมูล ----------
   คืนอาร์เรย์ orphan: id = เส้นทางสัมพัทธ์จาก storage/
   (ใช้เป็นรหัสอ้างอิงตอนลบ — ต้องไม่มี '..' ปนเพื่อความปลอดภัย) */
async function scanDiskOrphans() {
  const dbR = await query('SELECT stored_name FROM files');
  const known = new Set(dbR.rows.map((row) => row.stored_name));

  const orphans = [];
  const dirs = [
    { dir: config.storageDirs.originals, rel: 'originals' },
    { dir: config.storageDirs.epub, rel: 'epub' },
    { dir: config.storageDirs.temp, rel: 'temp' }
  ];

  for (const d of dirs) {
    let names = [];
    try {
      names = fs.readdirSync(d.dir);
    } catch (e) { continue; } /* โฟลเดอร์ยังไม่มี = ไม่มีไฟล์แปลกปลอม */

    for (const name of names) {
      if (name === '.gitkeep') continue;
      const full = path.join(d.dir, name);
      let st;
      try {
        st = fs.statSync(full);
      } catch (e) { continue; }
      if (!st.isFile()) continue;
      if (known.has(name)) continue;

      const ext = path.extname(name).toLowerCase();
      const kind = ext === '.pdf' ? 'pdf' : ext === '.epub' ? 'epub' : 'other';
      orphans.push({
        id: d.rel + '/' + name,          /* เช่น originals/tmp-abc.pdf */
        fileName: name,
        kind,
        sizeBytes: st.size,
        modifiedAt: st.mtime.toISOString()
      });
    }
  }

  orphans.sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1));
  return orphans;
}

/* ---------- ภาพรวมการใช้พื้นที่จัดเก็บ ---------- */
async function storageOverview() {
  const filesR = await query(`
    SELECT f.kind, f.size_bytes, f.original_name, f.work_id,
           w.title AS work_title, w.status AS work_status,
           w.department_id, d.name AS department_name,
           w.published_at, w.submitted_at
    FROM files f
    JOIN works w ON w.id = f.work_id
    LEFT JOIN departments d ON d.id = w.department_id
    WHERE f.work_id IS NOT NULL
    ORDER BY f.size_bytes DESC`);

  let pdfBytes = 0, epubBytes = 0, pdfCount = 0, epubCount = 0;
  for (const row of filesR.rows) {
    if (row.kind === 'pdf') { pdfCount++; pdfBytes += Number(row.size_bytes); }
    else { epubCount++; epubBytes += Number(row.size_bytes); }
  }

  /* สรุปรายแผนก — จาก view ที่ฐานข้อมูลเตรียมไว้ */
  const byDeptR = await query(`
    SELECT department_id, department_name, pdf_count, pdf_bytes,
           epub_count, epub_bytes, total_bytes
    FROM v_storage_by_department
    ORDER BY total_bytes DESC`);
  const breakdown = byDeptR.rows.map((row) => ({
    departmentId: row.department_id,
    departmentName: row.department_name,
    pdfCount: Number(row.pdf_count),
    pdfBytes: Number(row.pdf_bytes),
    epubCount: Number(row.epub_count),
    epubBytes: Number(row.epub_bytes),
    totalBytes: Number(row.total_bytes)
  }));

  /* ไฟล์ใหญ่สุด 10 อันดับ */
  const largestFiles = filesR.rows.slice(0, 10).map((row) => ({
    fileName: row.original_name,
    sizeBytes: Number(row.size_bytes),
    kind: row.kind,
    workId: row.work_id,
    workTitle: row.work_title,
    departmentName: row.department_name || '—',
    storedAt: row.published_at || row.submitted_at,
    published: row.work_status === 'published'
  }));

  const orphans = await scanDiskOrphans();

  return {
    totalBytes: pdfBytes + epubBytes,
    quotaBytes: config.quotaBytes,
    pdfCount,
    epubCount,
    breakdown,
    largestFiles,
    orphanCount: orphans.length
  };
}

/* ---------- สแกนหาไฟล์ไม่มีเจ้าของ ---------- */
async function scanOrphans(admin, ip) {
  const found = await scanDiskOrphans();
  await addLog(query, admin.id, 'storage_scan',
    'สแกนหาไฟล์ไม่มีเจ้าของ พบ ' + found.length + ' ไฟล์', ip);
  return found;
}

/* ---------- ลบไฟล์ไม่มีเจ้าของที่เลือก ----------
   fileIds = เส้นทางสัมพัทธ์จาก scan (เช่น "temp/tmp-abc.pdf") */
async function cleanOrphans(admin, fileIds, ip) {
  const ids = Array.isArray(fileIds) ? fileIds : (fileIds ? [fileIds] : []);
  if (!ids.length) throw new ApiError(400, 'ยังไม่ได้เลือกไฟล์ที่จะลบ');

  let removedCount = 0;
  let freedBytes = 0;

  for (const id of ids) {
    /* ความปลอดภัยเส้นทาง: ห้ามออกนอกโฟลเดอร์ storage */
    const rel = String(id || '');
    if (!/^[a-z]+\/[A-Za-z0-9._-]+$/.test(rel)) continue;
    const full = path.resolve(config.storageDir, rel);
    if (!full.startsWith(config.storageDir + path.sep)) continue;

    /* ตรวจซ้ำว่าไม่มีในฐานข้อมูลจริง (กันการลบไฟล์ที่มีเจ้าของ) */
    const base = path.basename(rel);
    const known = await query('SELECT 1 FROM files WHERE stored_name = $1', [base]);
    if (known.rows.length) continue;

    try {
      const st = fs.statSync(full);
      fs.unlinkSync(full);
      removedCount++;
      freedBytes += st.size;
    } catch (e) { /* ไฟล์หายไปแล้ว = ข้าม */ }
  }

  await addLog(query, admin.id, 'storage_clean',
    'ลบไฟล์ไม่มีเจ้าของ ' + removedCount + ' ไฟล์ (คืนพื้นที่ ' +
    Math.round(freedBytes / 1024 / 1024) + ' MB)', ip);

  return { removedCount, freedBytes };
}

/* ---------- ตรวจความถูกต้องของไฟล์ทั้งคลัง ----------
   ตรวจ 3 เรื่อง: ไฟล์หายจากดิสก์ / ยังไม่มี checksum / checksum ไม่ตรง */
async function verifyIntegrity(admin, ip) {
  const filesR = await query(`
    SELECT f.id, f.kind, f.stored_name, f.sha256, f.size_bytes,
           f.created_at, f.work_id, w.title AS work_title
    FROM files f
    LEFT JOIN works w ON w.id = f.work_id
    WHERE f.work_id IS NOT NULL
    ORDER BY f.id`);

  const problems = [];
  let totalChecked = 0;

  for (const row of filesR.rows) {
    totalChecked++;
    const full = path.join(dirForKind(row.kind), row.stored_name);

    let st = null;
    try {
      st = fs.statSync(full);
    } catch (e) { st = null; }

    if (!st) {
      problems.push({
        workId: row.work_id,
        workTitle: row.work_title || '—',
        issue: 'ไฟล์หายจากที่จัดเก็บ — มีข้อมูลในฐานข้อมูลแต่ไม่พบไฟล์จริง (' +
               row.stored_name + ')'
      });
      continue;
    }

    if (!row.sha256) {
      problems.push({
        workId: row.work_id,
        workTitle: row.work_title || '—',
        issue: 'ยังไม่มี checksum ในฐานข้อมูลสำหรับไฟล์ ' + row.stored_name +
               ' (ส่งเมื่อ ' + new Date(row.created_at).toISOString().slice(0, 10) + ')'
      });
      continue;
    }

    /* เทียบ checksum จริงกับที่บันทึกไว้ */
    let actual = null;
    try {
      const buf = fs.readFileSync(full);
      actual = crypto.createHash('sha256').update(buf).digest('hex');
    } catch (e) { continue; }

    if (actual !== row.sha256) {
      problems.push({
        workId: row.work_id,
        workTitle: row.work_title || '—',
        issue: 'checksum ไม่ตรงกับไฟล์จริง — ไฟล์ ' + row.stored_name +
               ' อาจถูกแก้ไขหรือเสียหาย'
      });
    } else if (st.size !== Number(row.size_bytes)) {
      problems.push({
        workId: row.work_id,
        workTitle: row.work_title || '—',
        issue: 'ขนาดไฟล์บนดิสก์ไม่ตรงกับฐานข้อมูล (' + row.stored_name + ')'
      });
    }
  }

  await addLog(query, admin.id, 'storage_verify',
    'ตรวจความถูกต้องของไฟล์ ' + totalChecked + ' ไฟล์ พบ ' + problems.length + ' ปัญหา', ip);

  return { totalChecked, problems };
}

/* ลบไฟล์ (เฉพาะแอดมิน) — ป้องกันข้อมูลสูญหาย */
async function deleteFile(adminUser, fileId, ip) {
  const r = await query('SELECT id, kind, stored_name, work_id FROM files WHERE id = $1', [fileId]);
  if (!r.rows.length) throw new ApiError(404, 'ไม่พบไฟล์นี้');
  const f = r.rows[0];

  const wr = await query('SELECT count(*) AS c FROM work_rounds WHERE pdf_file_id = $1', [fileId]);
  if (Number(wr.rows[0].c) > 0) {
    throw new ApiError(409, 'ลบไม่ได้เพราะไฟล์ถูกใช้ในรอบการส่งผลงาน');
  }
  const cr = await query('SELECT count(*) AS c FROM conversions WHERE output_file_id = $1', [fileId]);
  if (Number(cr.rows[0].c) > 0) {
    throw new ApiError(409, 'ลบไม่ได้เพราะไฟล์ถูกใช้ในงานแปลง E-Book');
  }

  const dir = dirForKind(f.kind);
  const full = path.join(dir, f.stored_name);
  try { fs.unlinkSync(full); } catch (e) { /* ไฟล์อาจไม่มีแล้ว */ }

  await query('DELETE FROM files WHERE id = $1', [fileId]);
  await addLog(query, adminUser.id, 'storage_clean', 'ลบไฟล์ ' + f.stored_name, ip);
  return { ok: true, id: fileId };
}

module.exports = { storageOverview, scanOrphans, cleanOrphans, verifyIntegrity, deleteFile };
