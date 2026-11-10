/* ============================================================
   backups.service.js — สำรอง/กู้คืนข้อมูล (ฝั่งแอดมิน)
   ------------------------------------------------------------
   ทำงานจริงด้วยเครื่องมือมาตรฐานของระบบ:
   - ฐานข้อมูล : pg_dump (Custom Format) / pg_restore --clean
   - ไฟล์       : tar czf รวม storage/originals + storage/epub
   ผลลัพธ์: backups/ebook-backup-YYYY-MM-DD-HHMM.tar.gz
   ------------------------------------------------------------
   รูปร่างข้อมูลตรง demo-data.js:
   - รายการ : { id, fileName, createdAt, sizeBytes, parts[], note }
   - กู้คืน  : { ok, fileName, restoredAt }
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const { query } = require('../db');
const { ApiError } = require('../api-error');
const { addLog } = require('./audit.service');
const { config } = require('../config');

const VALID_PARTS = ['database', 'files'];

/* ---------- ตัวช่วยรันโปรแกรมภายนอก ---------- */
function runTool(cmd, args, env) {
  const r = spawnSync(cmd, args, {
    env: Object.assign({}, process.env, env || {}),
    encoding: 'buffer',
    maxBuffer: 32 * 1024 * 1024
  });
  return {
    code: r.status,
    error: r.error ? r.error.code : null,   /* ENOENT = ไม่มีโปรแกรมนี้ */
    stdout: r.stdout ? r.stdout.toString() : '',
    stderr: r.stderr ? r.stderr.toString() : ''
  };
}

function pgEnv() {
  return { PGPASSWORD: config.adminDb.password };
}

function pad2(n) { return String(n).padStart(2, '0'); }

/* ---------- รายการไฟล์สำรองทั้งหมด ---------- */
async function listBackups() {
  const r = await query(`
    SELECT id, file_name AS "fileName", created_at AS "createdAt",
           size_bytes AS "sizeBytes", parts, note
    FROM backups
    ORDER BY created_at DESC, id DESC`);
  return r.rows.map((row) => ({
    id: row.id,
    fileName: row.fileName,
    createdAt: row.createdAt,
    sizeBytes: Number(row.sizeBytes),
    parts: row.parts || [],
    note: row.note || ''
  }));
}

function mapBackupRow(row) {
  return {
    id: row.id,
    fileName: row.fileName,
    createdAt: row.createdAt,
    sizeBytes: Number(row.sizeBytes),
    parts: row.parts || [],
    note: row.note || ''
  };
}

/* ---------- สำรองข้อมูล ----------
   parts = ['database'] / ['files'] / ทั้งสอง */
async function runBackup(admin, parts, note, ip) {
  const chosen = (Array.isArray(parts) ? parts : [parts]).filter((p) => VALID_PARTS.includes(p));
  if (!chosen.length) {
    throw new ApiError(400, 'ส่วนที่เลือกสำรองไม่ถูกต้อง (เลือก database และ/หรือ files)');
  }
  const uniqueParts = VALID_PARTS.filter((p) => chosen.includes(p));

  const now = new Date();
  const stamp = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate()) +
    '-' + pad2(now.getHours()) + pad2(now.getMinutes());
  const fileName = 'ebook-backup-' + stamp + '.tar.gz';
  const finalPath = path.join(config.backupsDir, fileName);

  /* โฟลเดอร์ทำงานชั่วคราวแยกต่างหาก */
  const workDir = path.join(config.backupsDir, '.work-' + stamp + '-' + Math.random().toString(36).slice(2, 8));
  fs.mkdirSync(workDir, { recursive: true });

  try {
    /* 1) ส่วนฐานข้อมูล — pg_dump Custom Format */
    if (uniqueParts.includes('database')) {
      const dump = runTool('pg_dump', [
        '-Fc',
        '-h', config.adminDb.host,
        '-p', String(config.adminDb.port),
        '-U', config.adminDb.user,
        '-f', path.join(workDir, 'database.dump'),
        config.adminDb.database
      ], pgEnv());
      if (dump.error === 'ENOENT') {
        throw new ApiError(400, 'ไม่พบโปรแกรม pg_dump บนเครื่องเซิร์ฟเวอร์ — ติดตั้ง postgresql-client ก่อนสำรองข้อมูล');
      }
      if (dump.code !== 0) {
        throw new ApiError(500, 'สำรองฐานข้อมูลไม่สำเร็จ: ' + dump.stderr.trim().slice(0, 200));
      }
    }

    /* 2) ส่วนไฟล์ — tar รวมโฟลเดอร์ originals + epub */
    if (uniqueParts.includes('files')) {
      const tarArgs = ['-czf', path.join(workDir, 'files.tar.gz'), '-C', config.storageDir];
      for (const sub of ['originals', 'epub']) {
        if (fs.existsSync(path.join(config.storageDir, sub))) tarArgs.push(sub);
      }
      const tar = runTool('tar', tarArgs);
      if (tar.error === 'ENOENT') {
        throw new ApiError(400, 'ไม่พบโปรแกรม tar บนเครื่องเซิร์ฟเวอร์');
      }
      if (tar.code !== 0) {
        throw new ApiError(500, 'สำรองไฟล์ไม่สำเร็จ: ' + tar.stderr.trim().slice(0, 200));
      }
    }

    /* 3) รวมเป็นไฟล์สำรองเดียว */
    const members = uniqueParts.map((p) => (p === 'database' ? 'database.dump' : 'files.tar.gz'));
    const finalTar = runTool('tar', ['-czf', finalPath, '-C', workDir].concat(members));
    if (finalTar.code !== 0) {
      throw new ApiError(500, 'สร้างไฟล์สำรองไม่สำเร็จ: ' + finalTar.stderr.trim().slice(0, 200));
    }

    const size = fs.statSync(finalPath).size;
    if (!size) throw new ApiError(500, 'ไฟล์สำรองมีขนาด 0 ไบต์ — ยกเลิกรายการนี้');

    /* 4) บันทึกลงฐานข้อมูล */
    const ins = await query(
      `INSERT INTO backups (file_name, size_bytes, parts, note)
       VALUES ($1, $2, $3, $4)
       RETURNING id, file_name AS "fileName", created_at AS "createdAt",
                 size_bytes AS "sizeBytes", parts, note`,
      [fileName, size, uniqueParts, String(note || '').slice(0, 200)]
    );

    await addLog(query, admin.id, 'backup',
      'สำรองข้อมูลสำเร็จ (' + uniqueParts.join(' + ') + ')', ip);

    return mapBackupRow(ins.rows[0]);
  } finally {
    /* ล้างโฟลเดอร์ทำงานเสมอ */
    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* ไม่มีผล */ }
  }
}

/* ---------- กู้คืนข้อมูล ----------
   ต้องพิมพ์คำ "กู้คืน" ยืนยัน (ตรงโหมดสาธิต) */
async function restoreBackup(admin, backupId, confirmText, ip) {
  if (String(confirmText || '').trim() !== 'กู้คืน') {
    throw new ApiError(400, 'กรุณาพิมพ์คำ "กู้คืน" ให้ถูกต้องเพื่อยืนยัน');
  }

  const br = await query(
    'SELECT id, file_name AS "fileName", parts FROM backups WHERE id = $1', [backupId]);
  const b = br.rows[0];
  if (!b) throw new ApiError(404, 'ไม่พบไฟล์สำรองนี้');

  const finalPath = path.join(config.backupsDir, b.fileName);
  if (!fs.existsSync(finalPath)) {
    throw new ApiError(404, 'ไม่พบไฟล์สำรองบนดิสก์ (' + b.fileName + ') — ไฟล์อาจถูกย้ายหรือลบไปแล้ว');
  }

  /* แตกไฟล์ไปโฟลเดอร์ชั่วคราว */
  const workDir = path.join(config.backupsDir, '.restore-' + Date.now());
  fs.mkdirSync(workDir, { recursive: true });

  try {
    const untar = runTool('tar', ['-xzf', finalPath, '-C', workDir]);
    if (untar.code !== 0) {
      throw new ApiError(500, 'อ่านไฟล์สำรองไม่สำเร็จ: ' + untar.stderr.trim().slice(0, 200));
    }

    /* 1) ส่วนฐานข้อมูล — pg_restore แบบ --clean (ล้างแล้วสร้างใหม่) */
    const dbDump = path.join(workDir, 'database.dump');
    if (fs.existsSync(dbDump)) {
      const restore = runTool('pg_restore', [
        '--clean', '--if-exists',
        '-h', config.adminDb.host,
        '-p', String(config.adminDb.port),
        '-U', config.adminDb.user,
        '-d', config.adminDb.database,
        dbDump
      ], pgEnv());
      if (restore.error === 'ENOENT') {
        throw new ApiError(400, 'ไม่พบโปรแกรม pg_restore บนเครื่องเซิร์ฟเวอร์ — ติดตั้ง postgresql-client ก่อนกู้คืนข้อมูล');
      }
      /* pg_restore --clean อาจเจอ object ที่ขึ้นอยู่กับผู้ใช้เดิม — ระวังข้อผิดพลาดร้ายแรง */
      if (restore.code !== 0) {
        throw new ApiError(500, 'กู้คืนฐานข้อมูลไม่สำเร็จ: ' + restore.stderr.trim().slice(0, 300));
      }
    }

    /* 2) ส่วนไฟล์ — แตกกลับสู่โฟลเดอร์ storage */
    const filesTar = path.join(workDir, 'files.tar.gz');
    if (fs.existsSync(filesTar)) {
      const untarFiles = runTool('tar', ['-xzf', filesTar, '-C', config.storageDir]);
      if (untarFiles.code !== 0) {
        throw new ApiError(500, 'กู้คืนไฟล์ไม่สำเร็จ: ' + untarFiles.stderr.trim().slice(0, 200));
      }
    }

    await addLog(query, admin.id, 'restore', 'กู้คืนข้อมูลจาก ' + b.fileName, ip);

    return {
      ok: true,
      fileName: b.fileName,
      restoredAt: new Date().toISOString()
    };
  } finally {
    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* ไม่มีผล */ }
  }
}

module.exports = { listBackups, runBackup, restoreBackup };
