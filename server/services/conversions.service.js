/* ============================================================
   conversions.service.js — การแปลง PDF เป็น E-Book (EPUB)
   ------------------------------------------------------------
   รูปร่างข้อมูลตรง demo-data.js:
   - ประวัติแปลง : { id, workId, workTitle, departmentName,
                      status, statusLabel, stepsDone, neededOcr,
                      startedAt, finishedAt, durationText }
   - รายละเอียด  : + epubcheck { errors, warnings }, errorMessage,
                      log[], file (ไฟล์รอบล่าสุดของผลงาน)
   ------------------------------------------------------------
   Phase 5: startConversion บันทึกงานเป็นสถานะ processing จริง
   Phase 6: ตัวประมวลผลจะรันเครื่องมือจริง (pdf2epubEX / OCRmyPDF /
            EPUBCheck) แล้วอัปเดตผลลงแถวเดียวกันนี้
   ============================================================ */
'use strict';

const { query, withTx } = require('../db');
const { ApiError } = require('../api-error');
const { addLog } = require('./audit.service');
const { CONV_LABEL } = require('../config');
const { canSeeDept } = require('../middleware/auth');
const works = require('./works.service');

function convLabel(status) {
  return CONV_LABEL[status] || status;
}

/* ---------- ประวัติการแปลง (ฝั่งอาจารย์) ----------
   คืน "อาร์เรย์เต็ม" ตามสัญญาเดิม — หน้าเว็บแบ่งหน้าเองฝั่งไคลเอนต์ */
async function conversionHistory(user, params) {
  const p = params || {};
  const conds = [];
  const args = [];

  if (user.deptIds !== null) {
    args.push(user.deptIds);
    conds.push('w.department_id = ANY($' + args.length + '::int[])');
  }
  if (p.status && p.status !== 'all') {
    args.push(String(p.status));
    conds.push('c.status = $' + args.length);
  }
  if (p.q) {
    args.push('%' + String(p.q).trim() + '%');
    conds.push('w.title ILIKE $' + args.length);
  }

  const r = await query(
    `SELECT c.id, c.work_id AS "workId", w.title AS "workTitle",
            d.name AS "departmentName", w.department_id AS "departmentId",
            c.status, c.steps_done AS "stepsDone", c.needed_ocr AS "neededOcr",
            c.started_at AS "startedAt", c.finished_at AS "finishedAt",
            c.duration_text AS "durationText"
     FROM conversions c
     JOIN works w ON w.id = c.work_id
     JOIN departments d ON d.id = w.department_id
     ${conds.length ? 'WHERE ' + conds.join(' AND ') : ''}
     ORDER BY c.started_at DESC NULLS LAST, c.id DESC`,
    args
  );

  return r.rows.map((row) => Object.assign(row, {
    statusLabel: convLabel(row.status)
  }));
}

/* ---------- รายละเอียดงานแปลงหนึ่งรายการ ---------- */
async function conversionDetail(user, conversionId) {
  const cr = await query(
    `SELECT c.id, c.work_id AS "workId", c.status, c.needed_ocr AS "neededOcr",
            c.started_at AS "startedAt", c.finished_at AS "finishedAt",
            c.duration_text AS "durationText", c.epubcheck_errors, c.epubcheck_warnings,
            c.error_message AS "errorMessage", c.log_text
     FROM conversions c WHERE c.id = $1`, [conversionId]);
  const c = cr.rows[0];
  if (!c) return null;

  const m = await works.getWorkForApi(c.workId);
  if (!m) return null;

  /* ป้องกันการเข้าถึงข้ามแผนก — งานแปลงของแผนกที่ไม่มีสิทธิ์ = มองไม่เห็น */
  if (!canSeeDept(user.deptIds, m.departmentId)) return null;

  return {
    id: c.id,
    workId: c.workId,
    workTitle: m.title,
    status: c.status,
    statusLabel: convLabel(c.status),
    neededOcr: c.neededOcr,
    startedAt: c.startedAt,
    finishedAt: c.finishedAt,
    durationText: c.durationText,
    epubcheck: (c.epubcheck_errors !== null && c.epubcheck_errors !== undefined) ? {
      errors: c.epubcheck_errors,
      warnings: c.epubcheck_warnings
    } : null,
    errorMessage: c.errorMessage,
    log: c.log_text || [],
    file: m.file
  };
}

/* ---------- สั่งแปลงผลงานเป็น E-Book ----------
   เงื่อนไขตรงโหมดสาธิต: สถานะต้องเป็น approved / convert_failed
   และต้องเป็นแผนกที่ผู้สั่งมองเห็น (ดูแลเองหรือได้รับสิทธิ์) */
async function startConversion(user, workId, ip) {
  const m = await works.getWorkForApi(workId);
  if (!m) throw new ApiError(404, 'ไม่พบผลงานนี้');
  if (m.status !== 'approved' && m.status !== 'convert_failed') {
    throw new ApiError(400, 'สั่งแปลงได้เฉพาะผลงานที่อนุมัติแล้ว หรือที่แปลงไม่สำเร็จแล้วสั่งใหม่');
  }
  if (!canSeeDept(user.deptIds, m.departmentId)) {
    throw new ApiError(403, 'คุณไม่มีสิทธิ์สั่งแปลงผลงานของแผนกนี้');
  }
  if (!m.file) {
    throw new ApiError(400, 'ผลงานนี้ไม่มีไฟล์ PDF ต้นฉบับในระบบ ไม่สามารถสั่งแปลงได้');
  }

  /* ไฟล์ PDF สแกน (ไม่มีชั้นข้อความ) ต้องผ่าน OCR ก่อน — ถ้ายังไม่รู้ผลให้สันษฐานว่าต้อง OCR */
  const neededOcr = m.fileChecks.hasTextLayer !== true;

  const logText = [
    '[ระบบ] เริ่มงานแปลงงาน #' + workId,
    '[ตรวจ PDF] ' + (neededOcr
      ? 'เป็นไฟล์สแกน ไม่มีชั้นข้อความ ต้องใช้ OCR'
      : 'พบชั้นข้อความ — ไม่ต้องใช้ OCR')
  ];

  const convId = await withTx(async (client) => {
    /* รอบปัจจุบันของผลงาน (สำหรับอ้างอิงไฟล์ที่แปลง) */
    const roundR = await client.query(
      'SELECT id FROM work_rounds WHERE work_id = $1 ORDER BY round_no DESC LIMIT 1', [workId]);
    const roundId = roundR.rows.length ? roundR.rows[0].id : null;

    const ins = await client.query(
      `INSERT INTO conversions (work_id, round_id, requested_by, status, progress,
                                steps_done, needed_ocr, started_at, log_text)
       VALUES ($1, $2, $3, 'processing', 10, 1, $4, now(), $5)
       RETURNING id`,
      [workId, roundId, user.id, neededOcr, logText]);
    const id = ins.rows[0].id;

    await client.query(`UPDATE works SET status = 'converting' WHERE id = $1`, [workId]);

    await addLog(client, user.id, 'convert_start',
      'สั่งแปลงงาน #' + workId + ' เป็น E-Book', ip);
    return id;
  });

  return conversionDetail(user, convId);
}

/* ---------- สั่งแปลงใหม่ (เฉพาะงานที่ล้มเหลว) ---------- */
async function retryConversion(user, conversionId, ip) {
  const cr = await query(
    'SELECT c.id, c.work_id AS "workId", c.status FROM conversions c WHERE c.id = $1',
    [conversionId]);
  const c = cr.rows[0];
  if (!c) throw new ApiError(404, 'ไม่พบประวัติการแปลงนี้');

  const m = await works.getWorkForApi(c.workId);
  if (!m) throw new ApiError(404, 'ไม่พบผลงานของงานแปลงนี้');
  if (!canSeeDept(user.deptIds, m.departmentId)) {
    throw new ApiError(404, 'ไม่พบประวัติการแปลงนี้');
  }
  if (c.status !== 'failed') {
    throw new ApiError(400, 'สั่งแปลงใหม่ได้เฉพาะงานที่ล้มเหลว');
  }
  return startConversion(user, c.workId, ip);
}

module.exports = { conversionHistory, conversionDetail, startConversion, retryConversion, convLabel };
