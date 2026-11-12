/* ============================================================
   works.service.js — ผลงาน/เล่มโครงงาน (ส่วนกลางของระบบ)
   ------------------------------------------------------------
   รูปร่างข้อมูลทุกฟิลด์ตรง public/js/demo-data.js:
   - workBrief  : id, title, docType, academicYear, departmentId,
                  departmentName, status, statusLabel, memberNames,
                  advisorName, submittedAt, approvedAt, currentRound,
                  hasEpub, hasCover, downloadCount
   - workDetail: brief + abstract, keywords, publishedAt, fileChecks,
                  epub, file (รอบล่าสุด), rounds[], reviews[]
   - การแบ่งหน้า : { items, page, perPage, total, pages }
   ============================================================ */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { query, withTx } = require('../db');
const { ApiError } = require('../api-error');
const { addLog } = require('./audit.service');
const { STATUS_LABEL, PAGING, config } = require('../config');
const { toPublicUser } = require('../middleware/auth');

/* ---------- SQL หลัก: ผลงาน 1 แถวพร้อมไฟล์รอบล่าสุด + EPUB ---------- */
const BASE_SELECT = `
  SELECT
    w.id, w.title, w.abstract, w.keywords,
    w.doc_type        AS "docType",
    w.academic_year   AS "academicYear",
    w.department_id   AS "departmentId",
    d.name            AS "departmentName",
    w.status,
    w.advisor_id      AS "advisorId",
    u.fullname        AS "advisorName",
    w.submitted_at    AS "submittedAt",
    w.approved_at     AS "approvedAt",
    w.published_at    AS "publishedAt",
    w.current_round    AS "currentRound",
    w.download_count   AS "downloadCount",
    COALESCE((
      SELECT array_agg(u2.fullname ORDER BY u2.id)
      FROM work_members m JOIN users u2 ON u2.id = m.student_id
      WHERE m.work_id = w.id
    ), '{}') AS "memberNames",
    EXISTS (
      SELECT 1 FROM conversions c
      WHERE c.work_id = w.id AND c.status = 'success' AND c.output_file_id IS NOT NULL
    ) AS "hasEpub",
    cur.round_no           AS "curRoundNo",
    cur.file_name          AS "curFileName",
    cur.size_bytes         AS "curSizeBytes",
    cur.round_submitted_at AS "curSubmittedAt",
    cur.note               AS "curNote",
    cur.pages              AS "curPages",
    cur.has_text_layer     AS "curHasTextLayer",
    cur.mime_type          AS "curMimeType",
    cur.stored_name        AS "curStoredName",
    ep.file_name           AS "epubFileName",
    ep.size_bytes          AS "epubSizeBytes",
    ep.epubcheck_errors    AS "epubcheckErrors",
    ep.epubcheck_warnings  AS "epubcheckWarnings",
    ep.stored_name         AS "epubStoredName"
  FROM works w
  JOIN departments d ON d.id = w.department_id
  JOIN users u ON u.id = w.advisor_id
  LEFT JOIN LATERAL (
    SELECT r.round_no, f.original_name AS file_name, f.size_bytes,
           r.submitted_at AS round_submitted_at, r.note,
           f.pages, f.has_text_layer, f.mime_type, f.stored_name
    FROM work_rounds r JOIN files f ON f.id = r.pdf_file_id
    WHERE r.work_id = w.id
    ORDER BY r.round_no DESC
    LIMIT 1
  ) cur ON TRUE
  LEFT JOIN LATERAL (
    SELECT f2.original_name AS file_name, f2.size_bytes,
           c.epubcheck_errors, c.epubcheck_warnings, f2.stored_name
    FROM conversions c JOIN files f2 ON f2.id = c.output_file_id
    WHERE c.work_id = w.id AND c.status = 'success'
    ORDER BY c.finished_at DESC
    LIMIT 1
  ) ep ON TRUE
`;

/* แถวฐานข้อมูล → วัตถุกลาง (มีชื่อไฟล์จริงด้วย เพื่อใช้ดาวน์โหลด) */
function mapRow(row) {
  return {
    id: row.id,
    title: row.title,
    docType: row.docType,
    academicYear: row.academicYear,
    departmentId: row.departmentId,
    departmentName: row.departmentName,
    status: row.status,
    statusLabel: STATUS_LABEL[row.status] || row.status,
    memberNames: row.memberNames || [],
    advisorName: row.advisorName || '—',
    submittedAt: row.submittedAt,
    approvedAt: row.approvedAt,
    publishedAt: row.publishedAt,
    currentRound: row.currentRound,
    hasEpub: !!row.hasEpub,
    hasCover: fs.existsSync(path.join(config.storageDirs.covers, row.id + '.png')),
    downloadCount: row.downloadCount,
    abstract: row.abstract,
    keywords: row.keywords,
    fileChecks: {
      isPdf: !!row.curMimeType && String(row.curMimeType).indexOf('application/pdf') === 0,
      pages: row.curPages || null,
      hasTextLayer: row.curHasTextLayer === null || row.curHasTextLayer === undefined ? null : !!row.curHasTextLayer
    },
    epub: row.epubFileName ? {
      fileName: row.epubFileName,
      sizeBytes: Number(row.epubSizeBytes),
      epubcheckErrors: row.epubcheckErrors,
      epubcheckWarnings: row.epubcheckWarnings
    } : null,
    file: row.curFileName ? {
      round: row.curRoundNo,
      fileName: row.curFileName,
      sizeBytes: Number(row.curSizeBytes),
      submittedAt: row.curSubmittedAt,
      note: row.curNote || ''
    } : null,
    /* ใช้ภายในสำหรับดาวน์โหลด — ไม่ส่งออก API */
    pdfStoredName: row.curStoredName,
    epubStoredName: row.epubStoredName
  };
}

/* contextUser (req.user + สิทธิ์แผนก) → รูปร่าง publicUser สำหรับส่งออก API
   (ไม่ใช้ toPublicUser เพราะอาร์กิวเมนต์ครั้งนี้เป็น object ที่แปลงแล้ว ไม่ใช่แถว DB) */
function contextPublicUser(u) {
  const out = {
    id: u.id,
    username: u.username,
    fullname: u.fullname,
    displayName: u.fullname,
    role: u.role,
    email: u.email || '',
    active: !!u.active,
    mustChangePassword: !!u.mustChangePassword
  };
  if (u.role === 'student') {
    out.departmentId = u.departmentId;
    out.departmentName = u.departmentName || '—';
  }
  if (u.role === 'teacher') {
    out.departmentIds = u.departmentIds || [];
  }
  return out;
}

function toBrief(m) {
  return {
    id: m.id,
    title: m.title,
    docType: m.docType,
    academicYear: m.academicYear,
    departmentId: m.departmentId,
    departmentName: m.departmentName,
    status: m.status,
    statusLabel: m.statusLabel,
    memberNames: m.memberNames,
    advisorName: m.advisorName,
    submittedAt: m.submittedAt,
    approvedAt: m.approvedAt,
    currentRound: m.currentRound,
    hasEpub: m.hasEpub,
    hasCover: m.hasCover,
    downloadCount: m.downloadCount
  };
}

function toDetail(m, rounds, reviews) {
  return Object.assign(toBrief(m), {
    abstract: m.abstract,
    keywords: m.keywords,
    publishedAt: m.publishedAt,
    fileChecks: m.fileChecks,
    epub: m.epub,
    file: m.file,
    rounds: rounds,
    reviews: reviews
  });
}

/* ---------- ดึงข้อมูล ---------- */
async function fetchRows(whereSql, args, orderSql, limit, offset) {
  let sql = BASE_SELECT + (whereSql || '') + ' ' + (orderSql || '');
  if (limit !== undefined) sql += ' LIMIT ' + limit + ' OFFSET ' + (offset || 0);
  const r = await query(sql, args);
  return r.rows.map(mapRow);
}

async function countRows(whereSql, args) {
  const r = await query('SELECT count(*) AS c FROM works w ' + (whereSql || ''), args);
  return Number(r.rows[0].c);
}

function pageParams(params, defaultPerPage) {
  const page = Math.max(1, parseInt(params.page, 10) || 1);
  let perPage = parseInt(params.perPage, 10) || defaultPerPage;
  if (perPage < 1) perPage = defaultPerPage;
  if (perPage > PAGING.maxPerPage) perPage = PAGING.maxPerPage;
  return { page, perPage };
}

async function pagedResult(opts) {
  const total = await countRows(opts.whereSql, opts.args);
  const pages = Math.max(1, Math.ceil(total / opts.perPage));
  const page = Math.min(opts.page, pages);
  const rows = await fetchRows(opts.whereSql, opts.args, opts.orderSql, opts.perPage, (page - 1) * opts.perPage);
  return {
    items: rows.map(opts.map || toBrief),
    page, perPage: opts.perPage, total, pages
  };
}

/* ---------- คลังสาธารณะ (เฉพาะ published) + ตัวกรอง ---------- */
function libraryFilters(params, user) {
  const conds = ["w.status = 'published'"];
  const args = [];
  if (params.year && params.year !== 'all') {
    args.push(String(params.year));
    conds.push('w.academic_year = $' + args.length);
  }
  if (params.departmentId) {
    args.push(parseInt(params.departmentId, 10));
    conds.push('w.department_id = $' + args.length);
  }
  if (params.q) {
    args.push('%' + String(params.q).trim() + '%');
    conds.push('(w.title ILIKE $' + args.length +
      ' OR w.abstract ILIKE $' + args.length +
      ' OR w.keywords ILIKE $' + args.length + ')');
  }
  if (params.docType && params.docType !== 'all') {
    args.push(String(params.docType));
    conds.push('w.doc_type = $' + args.length);
  }
  /* สิทธิ์ตามบทบาท: นักศึกษาเห็นเฉพาะแผนกตนเอง; อาจารย์เห็นแผนกที่ดูแล+สิทธิ์ดู;
     แอดมินและผู้ไม่ล็อกอินเห็นทั้งหมด (คลังสาธารณะ) */
  if (user && user.role === 'student' && user.departmentId) {
    args.push(parseInt(user.departmentId, 10));
    conds.push('w.department_id = $' + args.length);
  } else if (user && user.role === 'teacher' && Array.isArray(user.deptIds)) {
    const ids = user.deptIds.filter((x) => Number.isInteger(x));
    if (ids.length) {
      args.push(ids);
      conds.push('w.department_id = ANY($' + args.length + ')');
    } else {
      conds.push('FALSE');
    }
  }
  return { whereSql: 'WHERE ' + conds.join(' AND '), args };
}

async function queryLibrary(params, user) {
  const { whereSql, args } = libraryFilters(params || {}, user);
  const { page, perPage } = pageParams(params || {}, PAGING.libraryPageSize);
  return pagedResult({
    whereSql, args, page, perPage,
    orderSql: 'ORDER BY w.published_at DESC NULLS LAST, w.id DESC',
    map: (m) => Object.assign(toBrief(m), { file: m.file })
  });
}

/* ---------- คลังไฟล์ PDF ต้นฉบับ (เฉพาะ published ที่มีไฟล์ PDF จริง) ----------
   ใช้ตัวกรองชุดเดียวกับชั้นหนังสือ แล้วเพิ่มเงื่อนไขว่าต้องมีรอบที่แนบไฟล์ PDF
   (ไม่พึ่ง alias cur ใน countRows เพราะ BASE_SELECT ใช้ LATERAL เฉพาะตอนดึงแถว) */
async function queryPdfLibrary(params, user) {
  const { whereSql, args } = libraryFilters(params || {}, user);
  const { page, perPage } = pageParams(params || {}, PAGING.libraryPageSize);
  return pagedResult({
    whereSql: whereSql +
      ' AND EXISTS (SELECT 1 FROM work_rounds r JOIN files f ON f.id = r.pdf_file_id' +
      ' WHERE r.work_id = w.id AND f.mime_type LIKE \'application/pdf%\')',
    args, page, perPage,
    orderSql: 'ORDER BY w.published_at DESC NULLS LAST, w.id DESC',
    map: (m) => Object.assign(toBrief(m), {
      file: m.file,
      pages: m.fileChecks.pages
    })
  });
}

/* ---------- รายละเอียดเล่มในคลัง (เฉพาะที่เผยแพร่แล้ว) ---------- */
async function getBook(id, user) {
  const rows = await fetchRows('WHERE w.id = $1 AND w.status = \'published\'', [id]);
  if (!rows.length) return null;
  const _row = rows[0];
  if (user && user.role === 'student' && user.departmentId && _row.departmentId !== parseInt(user.departmentId, 10)) {
    return null;
  }
  if (user && user.role === 'teacher' && Array.isArray(user.deptIds) && user.deptIds.indexOf(_row.departmentId) === -1) {
    return null;
  }
  const d = await assembleDetail(_row);
  return d;
}

/* ผลงานอื่นในแผนกเดียวกัน (เผยแพร่แล้ว ยกเว้นตัวเอง สูงสุด 4 เล่ม) */
async function relatedBooks(id) {
  const rows = await fetchRows(
    `WHERE w.status = 'published' AND w.department_id = (SELECT department_id FROM works WHERE id = $1)
       AND w.id <> $1`,
    [id], 'ORDER BY w.published_at DESC NULLS LAST, w.id DESC', 4);
  return rows.map(toBrief);
}

/* ---------- ฝั่งนักศึกษา ---------- */
async function fetchRoundsReviews(ids) {
  if (!ids.length) return { roundsByWork: {}, reviewsByWork: {} };
  const roundsR = await query(
    `SELECT r.work_id, r.round_no AS round, f.original_name AS "fileName",
            f.size_bytes AS "sizeBytes", r.submitted_at AS "submittedAt",
            COALESCE(r.note, '') AS note
     FROM work_rounds r JOIN files f ON f.id = r.pdf_file_id
     WHERE r.work_id = ANY($1::int[])
     ORDER BY r.work_id, r.round_no`, [ids]);
  const reviewsR = await query(
    `SELECT rv.work_id, rv.id, u.fullname AS "reviewerName", rv.decision,
            rv.comment, rv.created_at AS "createdAt"
     FROM reviews rv JOIN users u ON u.id = rv.reviewer_id
     WHERE rv.work_id = ANY($1::int[])
     ORDER BY rv.work_id, rv.created_at, rv.id`, [ids]);

  const roundsByWork = {};
  for (const r of roundsR.rows) {
    (roundsByWork[r.work_id] = roundsByWork[r.work_id] || []).push({
      round: r.round, fileName: r.fileName, sizeBytes: Number(r.sizeBytes),
      submittedAt: r.submittedAt, note: r.note
    });
  }
  const reviewsByWork = {};
  for (const rv of reviewsR.rows) {
    (reviewsByWork[rv.work_id] = reviewsByWork[rv.work_id] || []).push({
      id: rv.id, reviewerName: rv.reviewerName, decision: rv.decision,
      comment: rv.comment, createdAt: rv.createdAt
    });
  }
  return { roundsByWork, reviewsByWork };
}

async function assembleDetail(mapped) {
  const { roundsByWork, reviewsByWork } = await fetchRoundsReviews([mapped.id]);
  return toDetail(mapped, roundsByWork[mapped.id] || [], reviewsByWork[mapped.id] || []);
}

async function assembleDetails(mappedList) {
  const ids = mappedList.map((m) => m.id);
  const { roundsByWork, reviewsByWork } = await fetchRoundsReviews(ids);
  return mappedList.map((m) =>
    toDetail(m, roundsByWork[m.id] || [], reviewsByWork[m.id] || []));
}

/* ผลงานของนักศึกษา (เป็นสมาชิก) — แบบเต็มพร้อมรอบ/ประวัติตรวจ */
async function myWorks(userId) {
  const rows = await fetchRows(
    'WHERE EXISTS (SELECT 1 FROM work_members m WHERE m.work_id = w.id AND m.student_id = $1)',
    [userId], 'ORDER BY w.submitted_at DESC NULLS LAST, w.id DESC');
  return assembleDetails(rows);
}

async function studentDashboard(user) {
  const works = await myWorks(user.id);
  const stats = { total: works.length, submitted: 0, returned: 0, approved: 0, published: 0, converting: 0, convertFailed: 0 };
  let latest = null;
  for (const w of works) {
    stats[w.status === 'convert_failed' ? 'convertFailed' : w.status] += 1;
    if (!latest || (w.submittedAt && (!latest.submittedAt || w.submittedAt > latest.submittedAt))) latest = w;
  }
  return { user: contextPublicUser(user), stats, latest, works };
}

/* ---------- ส่งผลงานใหม่ (อัปโหลดไฟล์ PDF จริง) ---------- */
async function createWork(student, form, uploadedFile, ip) {
  const title = String(form.title || '').trim();
  if (!title || title.length < 5) {
    throw new ApiError(400, 'ชื่อโครงงานสั้นเกินไป (ต้องมีอย่างน้อย 5 ตัวอักษร)');
  }
  if (!uploadedFile) throw new ApiError(400, 'กรุณาแนบไฟล์ PDF ก่อนส่ง');

  const docType = form.docType === 'research' ? 'research' : 'project';
  const academicYear = String(form.academicYear || '2569').trim();
  if (!/^[0-9]{4}$/.test(academicYear)) throw new ApiError(400, 'ปีการศึกษาต้องเป็นตัวเลข 4 หลัก');

  /* ตรวจสมาชิกทุกคน: ต้องมีบัญชี เป็นนักศึกษา และแผนกเดียวกัน */
  const memberIds = [student.id];
  const seen = {};
  seen[student.id] = true;
  const codes = Array.isArray(form.memberCodes) ? form.memberCodes
    : (form.memberCodes ? [form.memberCodes] : []);
  for (let i = 0; i < codes.length; i++) {
    const code = String(codes[i] || '').trim();
    if (!code) continue;
    const digits = (code.match(/[0-9]{5,}/) || [''])[0];
    if (!digits) {
      throw new ApiError(400, 'ช่องสมาชิกที่ ' + (i + 2) + ' ไม่พบรหัสนักศึกษา (ต้องขึ้นต้นด้วยตัวเลข เช่น 66010002)');
    }
    const r = await query(
      'SELECT id, role, department_id, fullname FROM users WHERE username = $1', [digits]);
    const mu = r.rows[0];
    if (!mu || mu.role !== 'student') {
      throw new ApiError(400, 'รหัสนักศึกษา ' + digits + ' ไม่มีบัญชีในระบบ');
    }
    if (mu.department_id !== student.departmentId) {
      const dn = await query('SELECT name FROM departments WHERE id = $1', [mu.department_id]);
      throw new ApiError(400, 'รหัสนักศึกษา ' + digits + ' (' + (dn.rows[0] ? dn.rows[0].name : '—') +
        ') อยู่คนละแผนกกับคุณ — ผลงานต้องจัดทำร่วมกันในแผนกเดียวกัน');
    }
    if (!seen[mu.id]) { seen[mu.id] = true; memberIds.push(mu.id); }
  }

  /* อาจารย์ที่ปรึกษา: ใช้ที่เลือก หรืออาจารย์แผนกเดียวกันรายแรก */
  let advisorId = parseInt(form.advisorId, 10) || null;
  if (!advisorId) {
    const r = await query(
      `SELECT u.id FROM users u
       JOIN teacher_departments td ON td.teacher_id = u.id
       WHERE td.department_id = $1 AND u.role = 'teacher' AND u.is_active
       ORDER BY u.id LIMIT 1`, [student.departmentId]);
    if (!r.rows.length) {
      throw new ApiError(400, 'แผนกของคุณยังไม่มีอาจารย์ผู้ดูแลในระบบ กรุณาติดต่อผู้ดูแลระบบ');
    }
    advisorId = r.rows[0].id;
  }

  const workId = await withTx(async (client) => {
    const ins = await client.query(
      `INSERT INTO works (title, abstract, keywords, doc_type, academic_year,
                          department_id, advisor_id, status, current_round, submitted_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'submitted', 1, now())
       RETURNING id`,
      [title, String(form.abstract || ''), String(form.keywords || ''),
       docType, academicYear, student.departmentId, advisorId]
    );
    const wid = ins.rows[0].id;
    for (const mid of memberIds) {
      await client.query('INSERT INTO work_members (work_id, student_id) VALUES ($1, $2)', [wid, mid]);
    }
    const fid = await insertPdfFile(client, wid, uploadedFile, 1);
    await client.query(
      'INSERT INTO work_rounds (work_id, round_no, pdf_file_id, submitted_at) VALUES ($1, 1, $2, now())',
      [wid, fid]);
    await addLog(client, student.id, 'book_submit', 'ส่งผลงาน #' + wid + ' "' + title + '"', ip);
    return wid;
  });

  const rows = await fetchRows('WHERE w.id = $1', [workId]);
  return assembleDetail(rows[0]);
}

/* บันทึกข้อมูลไฟล์ PDF ที่ multer เก็บไว้ใน temp → ย้ายเข้า originals
   ด้วยชื่อมาตรฐาน "<workId>-r<roundNo>.pdf" (ตรง seed/001-demo.sql)
   พร้อมคำนวณ checksum sha256 เก็บในฐานข้อมูล */
async function insertPdfFile(client, workId, uploadedFile, roundNo) {
  const buf = fs.readFileSync(uploadedFile.path);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const size = (uploadedFile.size !== undefined && uploadedFile.size !== null)
    ? uploadedFile.size : buf.length;

  const storedName = workId + '-r' + roundNo + '.pdf';
  const target = path.join(config.storageDirs.originals, storedName);

  /* ย้ายออกจาก temp (ถ้ามีไฟล์ชื่อซ้ำจากการทดสอบก่อนหน้า — เขียนทับ) */
  fs.renameSync(uploadedFile.path, target);

  const r = await client.query(
    `INSERT INTO files (work_id, kind, original_name, stored_name, size_bytes,
                        sha256, mime_type)
     VALUES ($1, 'pdf', $2, $3, $4, $5, 'application/pdf')
     RETURNING id`,
    [workId, uploadedFile.originalname, storedName, size, sha256]
  );
  return r.rows[0].id;
}

/* ---------- ส่งไฟล์แก้ไขรอบถัดไป ---------- */
async function resubmitWork(student, workId, form, uploadedFile, ip) {
  if (!uploadedFile) throw new ApiError(400, 'กรุณาแนบไฟล์ PDF แก้ไขก่อนส่ง');
  const w = await fetchRows('WHERE w.id = $1', [workId]);
  if (!w.length) throw new ApiError(404, 'ไม่พบผลงานนี้');
  const row = w[0];

  const member = await query(
    'SELECT 1 FROM work_members WHERE work_id = $1 AND student_id = $2', [workId, student.id]);
  if (!member.rows.length) throw new ApiError(403, 'คุณไม่ใช่สมาชิกของผลงานนี้');
  if (row.status !== 'returned') {
    throw new ApiError(400, 'ผลงานนี้ไม่ได้อยู่ในสถานะ "ถูกส่งกลับ" — ส่งแก้ไขไม่ได้');
  }

  const next = await query('SELECT fn_next_round($1) AS n', [workId]);
  const roundNo = next.rows[0].n;

  await withTx(async (client) => {
    const fid = await insertPdfFile(client, workId, uploadedFile, roundNo);
    await client.query(
      'INSERT INTO work_rounds (work_id, round_no, pdf_file_id, note, submitted_at) VALUES ($1, $2, $3, $4, now())',
      [workId, roundNo, fid, String(form.note || '') || null]);
    await client.query(
      `UPDATE works SET status = 'submitted', submitted_at = now(), current_round = $2
       WHERE id = $1`, [workId, roundNo]);
    await addLog(client, student.id, 'book_resubmit',
      'ส่งผลงานแก้ไขรอบที่ ' + roundNo + ' (#' + workId + ')', ip);
  });

  const fresh = await fetchRows('WHERE w.id = $1', [workId]);
  return assembleDetail(fresh[0]);
}

/* ---------- ฝั่งอาจารย์ ---------- */
async function teacherDashboard(user) {
  const visibleConds = user.deptIds === null ? '' : 'WHERE w.department_id = ANY($1::int[])';
  const rows = await fetchRows(visibleConds, user.deptIds === null ? [] : [user.deptIds],
    'ORDER BY w.id');

  const pending = [], converting = [], failed = [];
  for (const m of rows) {
    if (m.status === 'submitted' || m.status === 'returned') pending.push(toBrief(m));
    if (m.status === 'converting') converting.push(toBrief(m));
    if (m.status === 'convert_failed') failed.push(toBrief(m));
  }

  /* กลุ่มที่ดูแลโดยตรง (นักศึกษาในแผนก) + แผนกที่ได้รับสิทธิ์ข้ามแผนก */
  const owned = user.ownedDeptIds || [];
  const groups = [];
  const byDept = {};
  const studentR = await query(
    `SELECT u.id, u.username, u.fullname, u.role, u.email, u.is_active,
            u.must_change_password, u.department_id, d.name AS department_name
     FROM users u LEFT JOIN departments d ON d.id = u.department_id
     WHERE u.role = 'student' AND u.department_id = ANY($1::int[])
     ORDER BY u.id`, [owned]);

  const deptNames = await query(
    'SELECT id, name FROM departments WHERE id = ANY($1::int[])', [user.deptIds === null ? [] : user.deptIds]);
  const deptNameMap = {};
  for (const d of deptNames.rows) deptNameMap[d.id] = d.name;

  for (const s of studentR.rows) {
    const key = s.department_id;
    if (!byDept[key]) {
      byDept[key] = { departmentId: key, departmentName: deptNameMap[key] || '—', role: 'owned', students: [], works: 0, published: 0, pending: 0 };
    }
    byDept[key].students.push(toPublicUser(s));
  }
  const grantsR = await query(
    'SELECT DISTINCT department_id FROM cross_dept_access WHERE user_id = $1 AND revoked_at IS NULL',
    [user.id]);
  for (const g of grantsR.rows) {
    if (!byDept[g.department_id]) {
      byDept[g.department_id] = { departmentId: g.department_id, departmentName: deptNameMap[g.department_id] || '—', role: 'granted', students: [], works: 0, published: 0, pending: 0 };
    }
  }
  for (const m of rows) {
    if (byDept[m.departmentId]) {
      byDept[m.departmentId].works += 1;
      if (m.status === 'published') byDept[m.departmentId].published += 1;
      if (m.status === 'submitted' || m.status === 'returned') byDept[m.departmentId].pending += 1;
    }
  }
  for (const k of Object.keys(byDept)) groups.push(byDept[k]);

  const publishedOwned = rows.filter((m) => owned.includes(m.departmentId) && m.status === 'published').length;

  return {
    user: contextPublicUser(user),
    stats: {
      pendingReview: pending.length,
      converting: converting.length,
      convertFailed: failed.length,
      published: publishedOwned
    },
    pending, converting, failed, groups
  };
}

/* คิวตรวจผลงาน (อาจารย์: แผนกที่ดูแลโดยตรง, สถานะ submitted/returned) */
async function reviewQueue(teacher, params) {
  const conds = ["w.department_id = ANY($1::int[])",
    "w.status IN ('submitted', 'returned')"];
  const args = [teacher.ownedDeptIds];
  const p = params || {};
  if (p.status && p.status !== 'all' && (p.status === 'submitted' || p.status === 'returned')) {
    args.push(p.status);
    conds[1] = 'w.status = $' + args.length;
  }
  if (p.year && p.year !== 'all') {
    args.push(String(p.year));
    conds.push('w.academic_year = $' + args.length);
  }
  if (p.q) {
    args.push('%' + String(p.q).trim() + '%');
    conds.push('w.title ILIKE $' + args.length);
  }
  const { page, perPage } = pageParams(p, PAGING.listPageSize);
  return pagedResult({
    whereSql: 'WHERE ' + conds.join(' AND '), args, page, perPage,
    orderSql: 'ORDER BY w.submitted_at ASC NULLS LAST, w.id ASC'
  });
}

/* คลังของกลุ่ม (อาจารย์/แอดมิน: ทุกสถานะในแผนกที่เห็น) */
async function groupLibrary(user, params) {
  const conds = [];
  const args = [];
  const p = params || {};

  if (user.deptIds !== null) {
    args.push(user.deptIds);
    conds.push('w.department_id = ANY($' + args.length + '::int[])');
  }
  if (p.status && p.status !== 'all') {
    args.push(p.status);
    conds.push('w.status = $' + args.length);
  }
  if (p.year && p.year !== 'all') {
    args.push(String(p.year));
    conds.push('w.academic_year = $' + args.length);
  }
  if (p.departmentId && p.departmentId !== 'all') {
    args.push(parseInt(p.departmentId, 10));
    conds.push('w.department_id = $' + args.length);
  }
  if (p.q) {
    args.push('%' + String(p.q).trim() + '%');
    conds.push('w.title ILIKE $' + args.length);
  }
  const { page, perPage } = pageParams(p, PAGING.libraryPageSize);
  return pagedResult({
    whereSql: conds.length ? 'WHERE ' + conds.join(' AND ') : '',
    args, page, perPage,
    orderSql: 'ORDER BY w.submitted_at DESC NULLS LAST, w.id DESC',
    map: (m) => Object.assign(toBrief(m), { file: m.file })
  });
}

/* ---------- การตรวจผลงาน (อาจารย์แผนกที่ดูแลโดยตรงเท่านั้น) ---------- */
async function reviewWork(teacher, workId, decision, comment, ip) {
  const w = await fetchRows('WHERE w.id = $1', [workId]);
  if (!w.length) throw new ApiError(404, 'ไม่พบผลงานนี้');
  const m = w[0];

  if (!teacher.ownedDeptIds.includes(m.departmentId)) {
    throw new ApiError(403, 'คุณไม่มีสิทธิ์ตรวจผลงานของแผนกนี้');
  }
  if (m.status !== 'submitted' && m.status !== 'returned') {
    throw new ApiError(400, 'ผลงานนี้ตรวจไปแล้ว (สถานะปัจจุบัน: ' + m.statusLabel + ')');
  }
  if (decision !== 'approve' && decision !== 'return') {
    throw new ApiError(400, 'คำตัดสินต้องเป็น approve หรือ return');
  }
  if (decision === 'return' && !String(comment || '').trim()) {
    throw new ApiError(400, 'จำเป็นต้องระบุเหตุผลที่ส่งกลับ เพื่อให้นักศึกษาทราบสาเหตุ');
  }

  await withTx(async (client) => {
    const roundId = await client.query(
      'SELECT id FROM work_rounds WHERE work_id = $1 ORDER BY round_no DESC LIMIT 1', [workId]);
    await client.query(
      'INSERT INTO reviews (work_id, round_id, reviewer_id, decision, comment) VALUES ($1, $2, $3, $4, $5)',
      [workId, roundId.rows.length ? roundId.rows[0].id : null, teacher.id, decision, String(comment || '')]);
    if (decision === 'approve') {
      await client.query(
        `UPDATE works SET status = 'approved', approved_at = now() WHERE id = $1`, [workId]);
    } else {
      await client.query(`UPDATE works SET status = 'returned' WHERE id = $1`, [workId]);
    }
    await addLog(client, teacher.id, decision === 'approve' ? 'book_approve' : 'book_return',
      (decision === 'approve' ? 'อนุมัติผลงาน #' : 'ส่งกลับผลงาน #') + workId, ip);
  });

  const fresh = await fetchRows('WHERE w.id = $1', [workId]);
  return assembleDetail(fresh[0]);
}

/* ผลงานที่สั่งแปลงได้ (approved/converting/published/convert_failed) */
async function approvedWorksFor(user) {
  const conds = ["w.status IN ('approved', 'converting', 'published', 'convert_failed')"];
  const args = [];
  if (user.deptIds !== null) {
    args.push(user.deptIds);
    conds.unshift('w.department_id = ANY($' + args.length + '::int[])');
  }
  const rows = await fetchRows('WHERE ' + conds.join(' AND '), args, 'ORDER BY w.id');
  return rows.map(toBrief);
}

/* ---------- ดาวน์โหลดไฟล์ ---------- */
async function findEpubForDownload(workId) {
  const rows = await fetchRows("WHERE w.id = $1 AND w.status = 'published'", [workId]);
  if (!rows.length) return null;
  const m = rows[0];
  if (!m.epubStoredName) return null;
  return { storedName: m.epubStoredName, fileName: m.epub.fileName, work: m };
}

/* หารูปปกของผลงานที่เผยแพร่แล้ว (เบา ๆ สำหรับ <img> ทุกใบในชั้นหนังสือ) */
async function findCoverFor(workId) {
  const rows = await fetchRows("WHERE w.id = $1 AND w.status = 'published'", [workId]);
  if (!rows.length || !rows[0].hasCover) return null;
  return { storedName: workId + '.png' };
}

async function findCurrentPdfFor(workId) {
  const rows = await fetchRows('WHERE w.id = $1', [workId]);
  if (!rows.length) return null;
  const m = rows[0];
  if (!m.pdfStoredName) return null;
  return { storedName: m.pdfStoredName, fileName: m.file.fileName, work: m };
}

/* นับยอดดาวน์โหลด E-Book + บันทึกการใช้งาน */
async function recordDownload(userId, workId, ip) {
  await query('UPDATE works SET download_count = download_count + 1 WHERE id = $1', [workId]);
  const r = await query('SELECT title FROM works WHERE id = $1', [workId]);
  const title = r.rows.length ? r.rows[0].title : '';
  await addLog(query, userId, 'download', 'ดาวน์โหลด E-Book ผลงาน #' + workId + ' "' + title + '"', ip);
}

/* ---------- แดชบอร์ดแอดมิน ---------- */
async function adminDashboard() {
  const worksR = await query(`
    SELECT count(*) AS total,
      count(*) FILTER (WHERE status = 'submitted') AS submitted,
      count(*) FILTER (WHERE status = 'returned') AS returned,
      count(*) FILTER (WHERE status = 'approved') AS approved,
      count(*) FILTER (WHERE status = 'converting') AS converting,
      count(*) FILTER (WHERE status = 'published') AS published,
      count(*) FILTER (WHERE status = 'convert_failed') AS convert_failed
    FROM works`);
  const s = worksR.rows[0];
  const works = {
    total: Number(s.total), submitted: Number(s.submitted), returned: Number(s.returned),
    approved: Number(s.approved), converting: Number(s.converting),
    published: Number(s.published), convertFailed: Number(s.convert_failed)
  };

  const usersR = await query(`
    SELECT count(*) AS total,
      count(*) FILTER (WHERE role = 'student') AS students,
      count(*) FILTER (WHERE role = 'teacher') AS teachers,
      count(*) FILTER (WHERE role = 'admin') AS admins
    FROM users`);
  const us = usersR.rows[0];
  const users = { total: Number(us.total), students: Number(us.students), teachers: Number(us.teachers), admins: Number(us.admins) };

  const deptsR = await query(`
    SELECT s.department_id AS id, s.name, fn_dept_path(s.department_id) AS path,
      s.student_count, s.teacher_count, s.work_count, s.published_count, s.pending_count
    FROM v_department_stats s
    WHERE s.level = 'department'
    ORDER BY s.department_id`);
  const departments = deptsR.rows.map((d) => {
    const parts = String(d.path || '').split(' > ');
    return {
      id: d.id,
      name: d.name,
      facultyName: parts.length > 2 ? parts[0] : '—',
      branchName: parts.length > 2 ? parts[1] : (parts[1] || '—'),
      total: Number(d.work_count),
      published: Number(d.published_count),
      pending: Number(d.pending_count),
      teachers: Number(d.teacher_count),
      students: Number(d.student_count)
    };
  });

  const grantsR = await query('SELECT count(*) AS c FROM cross_dept_access WHERE revoked_at IS NULL');
  const storageR = await query(`
    SELECT COALESCE(sum(f.size_bytes) FILTER (WHERE f.kind = 'pdf'), 0)::bigint AS pdf_bytes,
           COALESCE(sum(f.size_bytes) FILTER (WHERE f.kind = 'epub'), 0)::bigint AS epub_bytes
    FROM files f WHERE f.work_id IS NOT NULL`);
  const convR = await query(`
    SELECT count(*) AS total,
      count(*) FILTER (WHERE status = 'processing') AS processing,
      count(*) FILTER (WHERE status = 'failed') AS failed
    FROM conversions`);

  return {
    works, users, departments,
    grantsCount: Number(grantsR.rows[0].c),
    storage: {
      pdfBytes: Number(storageR.rows[0].pdf_bytes),
      epubBytes: Number(storageR.rows[0].epub_bytes),
      totalBytes: Number(storageR.rows[0].pdf_bytes) + Number(storageR.rows[0].epub_bytes)
    },
    conversions: {
      total: Number(convR.rows[0].total),
      processing: Number(convR.rows[0].processing),
      failed: Number(convR.rows[0].failed)
    }
  };
}

/* รายละเอียดผลงานสำหรับคำขอรายหนึ่ง (พร้อมข้อมูลกลางไว้ตรวจสิทธิ์) */
async function getWorkForApi(workId) {
  const rows = await fetchRows('WHERE w.id = $1', [workId]);
  if (!rows.length) return null;
  return rows[0];
}

module.exports = {
  queryLibrary, queryPdfLibrary,
  getBook, relatedBooks,
  myWorks, studentDashboard,
  createWork, resubmitWork,
  teacherDashboard, reviewQueue, groupLibrary,
  reviewWork, approvedWorksFor,
  findEpubForDownload, findCoverFor, findCurrentPdfFor, recordDownload,
  adminDashboard, getWorkForApi, assembleDetail, toBrief, toDetail
};
