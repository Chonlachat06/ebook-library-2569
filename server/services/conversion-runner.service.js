/* ============================================================
   conversion-runner.service.js — ตัวประมวลผลแปลง PDF → EPUB จริง
   ------------------------------------------------------------
   ขั้นตอน (ใช้เฉพาะโปรแกรมสำเร็จรูป — ไม่มีขั้นตอนแปลงที่เขียนเอง):
     1) ตรวจ PDF: จำนวนหน้า + มีชั้นข้อความหรือไม่ (pdfinfo/pdftotext)
     2) ถ้าเป็นไฟล์สแกน: OCRmyPDF + Tesseract ภาษาไทย/อังกฤษ
     3) แปลงเป็น EPUB 3 Fixed Layout: pdf2epubEX (Podman)
     4) ตรวจความถูกต้อง: EPUBCheck 5.4.0
     5) บันทึก EPUB ลงคลัง + เปลี่ยนสถานะผลงานเป็น published

   ทุกคำสั่งเรียกผ่าน spawn(argument array) — ไม่ใช้ shell
   ป้องกัน Command Injection ตามกฎของโครงการ

   คิวทำงานทีละงาน (CONVERSION_CONCURRENCY) และอัปเดต
   steps_done/progress/log_text ลงตาราง conversions ตลอดสาย
   ============================================================ */
'use strict';

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const { query, withTx } = require('../db');
const { config } = require('../config');
const { ApiError } = require('../api-error');
const { extractEpubCover } = require('../file-utils');
const { addLog } = require('./audit.service');

const ON = config.conversion;
const MAX_CAPTURE = 4 * 1024 * 1024;   /* เก็บข้อความจากเครื่องมือสูงสุด 4 MB */

/* ---------- คิวงาน ---------- */
const queue = [];
let active = 0;

function enqueue(conversionId) {
  if (!conversionId || queue.includes(conversionId)) return;
  queue.push(conversionId);
  pump();
}

function pump() {
  if (active >= ON.concurrency) return;
  const id = queue.shift();
  if (!id) return;

  active++;
  runJob(id)
    .catch((err) => console.error('[แปลง E-Book] งาน #' + id + ' ผิดพลาด:', err.message))
    .finally(() => {
      active--;
      pump();
    });
}

function queueStatus() {
  return { active, waiting: queue.length };
}

/* ---------- เรียกโปรแกรม (ไม่มี shell) ---------- */
function runCommand(cmd, args, options) {
  const opts = options || {};
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(cmd, args, {
        cwd: opts.cwd || undefined,
        env: Object.assign({}, process.env, {
          LANG: 'C.UTF-8',
          LC_ALL: 'C.UTF-8'
        }),
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: process.platform !== 'win32'
      });
    } catch (err) {
      return reject(err);
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = opts.timeoutMs ? setTimeout(() => {
      timedOut = true;
      killTree(child, false);
      setTimeout(() => killTree(child, true), 5000).unref();
    }, opts.timeoutMs) : null;

    function finish(fn, value) {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (opts.onDone) {
        try { opts.onDone(); } catch (e) { /* ไม่มีผล */ }
      }
      fn(value);
    }

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_CAPTURE) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_CAPTURE) stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      finish(reject, err);
    });

    child.on('close', (code, signal) => {
      if (timedOut) {
        return finish(reject, new Error('คำสั่งใช้เวลานานเกินกำหนด (' +
          Math.round((opts.timeoutMs || 0) / 1000) + ' วินาที)'));
      }
      finish(resolve, { code: code === null ? -1 : code, signal, stdout, stderr });
    });

    if (opts.stdin !== undefined && opts.stdin !== null) {
      child.stdin.on('error', () => { /* โปรแกรมอาจปิด stdin เอง */ });
      child.stdin.end(opts.stdin);
    } else {
      child.stdin.end();
    }
  });
}

function killTree(child, force) {
  if (!child || !child.pid) return;
  try {
    if (process.platform !== 'win32') {
      process.kill(-child.pid, force ? 'SIGKILL' : 'SIGTERM');
    } else {
      child.kill(force ? 'SIGKILL' : 'SIGTERM');
    }
  } catch (e) {
    try { child.kill(force ? 'SIGKILL' : 'SIGTERM'); } catch (e2) { /* ไม่มีผล */ }
  }
}

/* เรียก Podman โดยลบ container ที่ค้างเมื่อหมดเวล/ผิดพลาด */
async function runPodman(args, options) {
  const opts = options || {};
  let name = opts.name;
  const fullArgs = ['run', '--rm'];
  if (name) fullArgs.push('--name', name);
  fullArgs.push.apply(fullArgs, args);

  try {
    return await runCommand('podman', fullArgs, {
      timeoutMs: opts.timeoutMs || ON.toolTimeoutMs,
      stdin: opts.stdin,
      cwd: opts.cwd
    });
  } catch (err) {
    if (name) {
      try { spawnSync('podman', ['rm', '-f', name], { timeout: 20000 }); } catch (e) { /* ไม่มีผล */ }
    }
    throw err;
  }
}

/* ---------- ตัวช่วยทั่วไป ---------- */
function lastLine(text) {
  const lines = String(text || '').trim().split(/\r?\n/).filter(Boolean);
  return lines.length ? lines[lines.length - 1].slice(0, 500) : '';
}

function xmlEscape(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function oneLine(value, max) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, max || 300);
}

function durationText(ms) {
  const total = Math.max(1, Math.round(ms / 1000));
  const min = Math.floor(total / 60);
  const sec = total % 60;
  if (min > 0) return min + ' นาที ' + sec + ' วินาที';
  return sec + ' วินาที';
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function gregorianYear(academicYear) {
  const y = parseInt(String(academicYear || ''), 10);
  if (!y) return String(new Date().getFullYear());
  return String(y > 2400 ? y - 543 : y);
}

/* ---------- 1) ตรวจ PDF ---------- */
async function inspectPdf(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new ApiError(400, 'ไม่พบไฟล์ PDF ต้นฉบับในที่จัดเก็บ — ไฟล์อาจถูกย้ายหรือลบไปแล้ว');
  }

  let info;
  try {
    info = await runCommand(ON.pdfinfoBin, [filePath], { timeoutMs: 60000 });
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new ApiError(500, 'ไม่พบโปรแกรม pdfinfo ในเครื่อง (ติดตั้ง poppler-utils ก่อนใช้งาน)');
    }
    throw new ApiError(400, 'อ่านไฟล์ PDF ไม่ได้: ' + err.message);
  }
  if (info.code !== 0) {
    throw new ApiError(400, 'ไฟล์ PDF เสียหายหรืออ่านไม่ได้: ' + (lastLine(info.stderr) || 'pdfinfo ทำงานไม่สำเร็จ'));
  }

  const pagesMatch = /^Pages:\s+(\d+)/m.exec(info.stdout);
  const pages = pagesMatch ? parseInt(pagesMatch[1], 10) : 0;
  if (!pages || pages < 1) {
    throw new ApiError(400, 'อ่านจำนวนหน้าในไฟล์ PDF ไม่ได้');
  }
  if (/^Encrypted:\s+yes/m.test(info.stdout)) {
    throw new ApiError(400, 'ไฟล์ PDF มีรหัสผ่านป้องกันอยู่ กรุณาปลดล็อกก่อนส่งเข้าระบบ');
  }

  /* ตรวจชั้นข้อความจาก 20 หน้าแรก — PDF สแกนจะได้ข้อความว่าง/น้อยมาก */
  let textOut = '';
  try {
    const text = await runCommand(ON.pdftotextBin, ['-q', '-l', '20', filePath, '-'],
      { timeoutMs: 120000 });
    if (text.code === 0) textOut = text.stdout;
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new ApiError(500, 'ไม่พบโปรแกรม pdftotext ในเครื่อง (ติดตั้ง poppler-utils ก่อนใช้งาน)');
    }
    /* อ่านข้อความไม่ได้ = ถือว่าไม่มีชั้นข้อความ แล้วให้ OCR ช่วย */
  }

  const letters = (textOut.match(/[\p{L}\p{M}]/gu) || []).length;
  const threshold = Math.max(ON.minTextChars, Math.min(pages, 20) * 10);
  return {
    pages,
    hasTextLayer: letters >= threshold,
    letters
  };
}

/* ---------- 2) OCRmyPDF ---------- */
let nativeOcrCache = null;
function hasNativeOcr() {
  if (nativeOcrCache !== null) return nativeOcrCache;
  const r = spawnSync(ON.ocrBin, ['--version'], { timeout: 10000, encoding: 'utf8' });
  nativeOcrCache = !r.error && r.status === 0;
  return nativeOcrCache;
}

async function runOcr(tempDir, inputName, outputName, containerName) {
  const common = [
    '--language', ON.ocrLanguages,
    '--output-type', 'pdf',
    '--optimize', '1',
    '--jobs', '1',
    /* PDF ที่ไม่มีชั้นข้อความอาจยังมีโครงสร้าง Tagged PDF — บังคับ OCR ตามผลตรวจของเรา */
    '--force-ocr',
    inputName, outputName
  ];

  const useNative = ON.ocrMode === 'native' ||
    (ON.ocrMode === 'auto' && hasNativeOcr());

  let result;
  if (useNative) {
    try {
      result = await runCommand(ON.ocrBin, common, {
        cwd: tempDir,
        timeoutMs: ON.toolTimeoutMs
      });
    } catch (err) {
      if (err.code === 'ENOENT') {
        throw new Error('ไม่พบโปรแกรม ocrmypdf ในเครื่อง — ติดตั้ง ocrmypdf/tesseract ' +
          'หรือตั้ง OCR_MODE=podman');
      }
      throw err;
    }
  } else {
    result = await runPodman([
      '--user', 'root',
      '-v', tempDir + ':/work:Z',
      '-w', '/work',
      ON.ocrImage
    ].concat(common), {
      name: containerName,
      timeoutMs: ON.toolTimeoutMs
    });
  }

  if (result.code !== 0) {
    throw new Error('OCRmyPDF ทำงานไม่สำเร็จ: ' + (lastLine(result.stderr) || 'exit ' + result.code));
  }
  const out = path.join(tempDir, outputName);
  if (!fs.existsSync(out) || fs.statSync(out).size === 0) {
    throw new Error('OCRmyPDF ไม่ได้สร้างไฟล์ผลลัพธ์');
  }
  return out;
}

/* ---------- 3) pdf2epubEX (Podman) ---------- */
async function runPdf2Epub(tempDir, inputName, meta, containerName) {
  /* ลบ EPUB เก่าที่อาจค้างในโฟลเดอร์ชั่วคราว */
  for (const name of fs.readdirSync(tempDir)) {
    if (name.toLowerCase().endsWith('.epub')) {
      try { fs.unlinkSync(path.join(tempDir, name)); } catch (e) { /* ไม่มีผล */ }
    }
  }

  /* 10 บรรทัดตามลำดับคำถามของ pdf2epubEX (non-interactive ผ่าน stdin)
     moreinfo / imgformat / dpi / title / author / publisher / year / language / isbn / tags
     ค่าที่เป็น XML ต้อง escape ก่อน เพราะสคริปต์นำไปใส่ content.opf โดยตรง */
  const input = [
    'n',
    'png',
    '150',
    xmlEscape(oneLine(meta.title, 300)),
    xmlEscape(oneLine(meta.author, 300)),
    xmlEscape(oneLine(meta.publisher, 200)),
    xmlEscape(meta.year),
    'th',
    /* dc:identifier ของเล่มนี้ (pdf2epubEX เอาค่า ISBN ไปใส่ unique-identifier) */
    xmlEscape(meta.identifier),
    xmlEscape(oneLine(meta.tags, 200))
  ].join('\n') + '\n';

  const result = await runPodman([
    '-i',
    '--entrypoint', ON.pdf2epubEntrypoint,
    '-v', tempDir + ':/work:Z',
    '-w', '/work',
    ON.pdf2epubImage,
    inputName
  ], {
    name: containerName,
    timeoutMs: ON.toolTimeoutMs,
    stdin: input
  });

  if (result.code !== 0) {
    throw new Error('pdf2epubEX ทำงานไม่สำเร็จ: ' + (lastLine(result.stderr) || 'exit ' + result.code));
  }

  const epubs = fs.readdirSync(tempDir)
    .filter((name) => name.toLowerCase().endsWith('.epub'))
    .map((name) => path.join(tempDir, name));
  if (!epubs.length) throw new Error('pdf2epubEX ไม่ได้สร้างไฟล์ EPUB');
  epubs.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return epubs[0];
}

/* ---------- 4) EPUBCheck ---------- */
async function runEpubCheck(epubPath, reportPath) {
  if (!fs.existsSync(ON.epubcheckJar)) {
    throw new Error('ไม่พบ EPUBCheck ที่ ' + ON.epubcheckJar);
  }

  let result;
  try {
    result = await runCommand(ON.javaBin, [
      '-jar', ON.epubcheckJar,
      '--json', reportPath,
      epubPath
    ], { timeoutMs: ON.toolTimeoutMs });
  } catch (err) {
    if (err.code === 'ENOENT') throw new Error('ไม่พบโปรแกรม java สำหรับรัน EPUBCheck');
    throw err;
  }

  let report = null;
  try {
    report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  } catch (e) {
    throw new Error('อ่านผลตรวจ EPUBCheck ไม่ได้: ' +
      (lastLine(result.stderr) || lastLine(result.stdout) || 'ไม่พบไฟล์รายงาน'));
  }

  const messages = Array.isArray(report.messages) ? report.messages : [];
  const fatal = messages.filter((m) => m.severity === 'FATAL').length;
  const errors = messages.filter((m) => m.severity === 'ERROR').length;
  const warnings = messages.filter((m) => m.severity === 'WARNING').length;
  const firstError = messages.find((m) => m.severity === 'ERROR' || m.severity === 'FATAL');

  return {
    fatal,
    errors,
    warnings,
    errorText: firstError ? (firstError.id ? firstError.id + ': ' : '') + firstError.message : ''
  };
}

/* ---------- อัปเดตความคืบหน้า ---------- */
async function setProgress(conversionId, progress, stepsDone, logLine) {
  await query(
    `UPDATE conversions
        SET progress = $2, steps_done = $3,
            log_text = array_append(COALESCE(log_text, '{}'::text[]), $4),
            updated_at = now()
      WHERE id = $1`,
    [conversionId, progress, stepsDone, logLine]
  );
}

async function appendLog(conversionId, logLine) {
  await query(
    `UPDATE conversions
        SET log_text = array_append(COALESCE(log_text, '{}'::text[]), $2),
            updated_at = now()
      WHERE id = $1`,
    [conversionId, logLine]
  );
}

/* ---------- โหลดข้อมูลงาน ---------- */
async function loadJob(conversionId) {
  const cR = await query(
    `SELECT c.id, c.work_id, c.requested_by, c.status, c.progress, c.steps_done,
            c.needed_ocr, c.started_at
       FROM conversions c WHERE c.id = $1`, [conversionId]);
  const conv = cR.rows[0];
  if (!conv) return null;

  const wR = await query(
    `SELECT w.id, w.title, w.keywords, w.academic_year, w.department_id,
            d.name AS department_name, w.status,
            u.fullname AS advisor_name,
            COALESCE((
              SELECT array_agg(u2.fullname ORDER BY u2.id)
              FROM work_members m JOIN users u2 ON u2.id = m.student_id
              WHERE m.work_id = w.id
            ), '{}') AS member_names,
            cur.stored_name AS pdf_stored_name,
            cur.id AS pdf_file_id
       FROM works w
       JOIN departments d ON d.id = w.department_id
       JOIN users u ON u.id = w.advisor_id
       LEFT JOIN LATERAL (
         SELECT f.id, f.stored_name
           FROM work_rounds r JOIN files f ON f.id = r.pdf_file_id
          WHERE r.work_id = w.id
          ORDER BY r.round_no DESC
          LIMIT 1
       ) cur ON TRUE
      WHERE w.id = $1`, [conv.work_id]);
  const work = wR.rows[0];
  if (!work) return null;
  return { conv, work };
}

/* ---------- 5) เผยแพร่ผลลัพธ์ ---------- */
async function publishResult(job, epubPath, epubcheck, startedMs, stepsDone) {
  const { conv, work } = job;
  const fileName = work.id + '.epub';
  const dest = path.join(config.storageDirs.epub, fileName);
  const size = fs.statSync(epubPath).size;
  const sha256 = await sha256File(epubPath);
  const duration = durationText(Date.now() - startedMs);

  /* ย้ายไฟล์เข้า storage/epub ก่อน แล้วค่อยบันทึกฐานข้อมูล (ถ้า DB ล้มเหลว = ลบไฟล์คืน) */
  await fsp.rename(epubPath, dest);

  /* สกัดรูปปกจาก EPUB เก็บไว้ที่ storage/covers (ไม่สำเร็จไม่ถือว่างานแปลงพัง) */
  const coverPath = path.join(config.storageDirs.covers, work.id + '.png');
  let hasCover = false;
  try {
    hasCover = await extractEpubCover(dest, coverPath, config.storageDirs.temp);
  } catch (e) {
    hasCover = false;
  }

  let fileId;
  try {
    fileId = await withTx(async (client) => {
      const old = await client.query('SELECT id FROM files WHERE stored_name = $1', [fileName]);
      let id;
      if (old.rows.length) {
        id = old.rows[0].id;
        await client.query(
          `UPDATE files SET work_id = $2, kind = 'epub', original_name = $3,
                  size_bytes = $4, sha256 = $5, mime_type = 'application/epub+zip'
            WHERE id = $1`,
          [id, work.id, fileName, size, sha256]
        );
      } else {
        const ins = await client.query(
          `INSERT INTO files (work_id, kind, original_name, stored_name,
                              size_bytes, sha256, mime_type)
           VALUES ($1, 'epub', $2, $3, $4, $5, 'application/epub+zip')
           RETURNING id`,
          [work.id, fileName, fileName, size, sha256]
        );
        id = ins.rows[0].id;
      }

      const epubLine = '[EPUBCheck] ผ่าน: ' + epubcheck.errors + ' errors, ' +
        epubcheck.warnings + ' warnings';
      const publishLine = '[เผยแพร่] บันทึกลงระบบคลังเอกสาร เรียบร้อย';
      const coverLine = hasCover
        ? '[ปก] สกัดรูปปกจาก EPUB เพื่อแสดงในคลังแล้ว'
        : '[ปก] ไม่พบรูปปกใน EPUB — คลังจะแสดงปกสีเริ่มต้น';

      await client.query(
        `UPDATE conversions
            SET status = 'success', progress = 100, steps_done = $2,
                finished_at = now(), duration_text = $3,
                epubcheck_errors = $4, epubcheck_warnings = $5,
                error_message = NULL, output_file_id = $6,
                log_text = COALESCE(log_text, '{}'::text[]) || ARRAY[$7, $8, $9]::text[],
                updated_at = now()
          WHERE id = $1`,
        [conv.id, stepsDone, duration, epubcheck.errors, epubcheck.warnings,
          id, epubLine, publishLine, coverLine]
      );

      await client.query(
        `UPDATE works
            SET status = 'published',
                published_at = COALESCE(published_at, now()),
                updated_at = now()
          WHERE id = $1`,
        [work.id]
      );

      await addLog(client, conv.requested_by, 'convert_success',
        'แปลงผลงาน #' + work.id + ' เป็น E-Book สำเร็จ (EPUBCheck ' +
        epubcheck.errors + ' errors, ' + epubcheck.warnings + ' warnings)', null);
      return id;
    });
  } catch (err) {
    try { fs.unlinkSync(dest); } catch (e) { /* ไม่มีผล */ }
    try { fs.unlinkSync(coverPath); } catch (e) { /* ไม่มีผล */ }
    throw err;
  }

  return { fileId, fileName, size, sha256 };
}

/* ---------- ทำเครื่องหมายล้มเหลว ---------- */
async function markFailed(job, current, message) {
  const { conv, work } = job;
  const safe = oneLine(message, 500) || 'เกิดข้อผิดพลาดระหว่างแปลงไฟล์';
  const duration = durationText(Date.now() - current.startedMs);
  const failLine = '[ระบบ] ทำเครื่องหมายงานว่าแปลงไม่สำเร็จ — ' + safe +
    ' (ไฟล์ PDF ต้นฉบับยังถูกเก็บไว้)';

  await withTx(async (client) => {
    await client.query(
      `UPDATE conversions
          SET status = 'failed', finished_at = now(), duration_text = $2,
              error_message = $3,
              log_text = array_append(COALESCE(log_text, '{}'::text[]), $4),
              updated_at = now()
        WHERE id = $1`,
      [conv.id, duration, safe, failLine]
    );
    await client.query(
      `UPDATE works SET status = 'convert_failed', updated_at = now() WHERE id = $1`,
      [work.id]
    );
    await addLog(client, conv.requested_by, 'convert_fail',
      'แปลงผลงาน #' + work.id + ' ไม่สำเร็จ: ' + safe, null);
  });
}

/* ---------- กู้งานที่ค้างจากการรีสตาร์ตเซิร์ฟเวอร์ ----------
   คิวแปลงอยู่ในหน่วยความจำ: ถ้าเซิร์ฟเวอร์หยุด/รีสตาร์ตกลางทาง แถวใน
   conversions จะค้างที่ status='processing' ตลอดไป และผลงานจะค้างที่
   'converting' ทำให้อาจารย์สั่งแปลงใหม่ไม่ได้ (retry รับเฉพาะ failed)
   ตอนบูตจึงปิดงานค้างเหล่านี้เป็น failed พร้อมข้อความที่อ่านรู้เรื่อง
   เพื่อให้ปุ่ม "แปลงใหม่" ใช้งานได้ทันที — ทำงานเฉพาะ instance เดียว
   ตามการออกแบบระบบ (CONVERSION_CONCURRENCY=1, เซิร์ฟเวอร์ตัวเดียว) */
async function recoverInterruptedJobs() {
  const stale = await withTx(async (client) => {
    const r = await client.query(
      `UPDATE conversions
          SET status = 'failed',
              finished_at = now(),
              error_message = 'เซิร์ฟเวอร์หยุดหรือรีสตาร์ตระหว่างแปลงไฟล์ — กรุณากด "แปลงใหม่"',
              log_text = array_append(COALESCE(log_text, '{}'::text[]),
                '[ระบบ] พบงานค้างจากการรีสตาร์ตเซิร์ฟเวอร์ — ตั้งสถานะเป็นล้มเหลวเพื่อให้สั่งแปลงใหม่ได้'),
              updated_at = now()
        WHERE status = 'processing'
        RETURNING id, work_id, requested_by`);

    for (const row of r.rows) {
      await client.query(
        'UPDATE conversions SET duration_text = $2 WHERE id = $1',
        [row.id, 'ไม่ทราบ (หยุดกลางทาง)']
      );
      await client.query(
        `UPDATE works SET status = 'convert_failed', updated_at = now()
          WHERE id = $1 AND status IN ('approved', 'converting')`,
        [row.work_id]
      );
      await addLog(client, row.requested_by, 'convert_fail',
        'งานแปลง #' + row.id + ' ของผลงาน #' + row.work_id +
        ' ถูกยกเลิกเพราะเซิร์ฟเวอร์รีสตาร์ตระหว่างแปลง', null);
    }
    return r.rows;
  });

  /* ล้าง container/โฟลเดอร์ชั่วคราวที่ค้างจากงานเหล่านั้น (ไม่สำเร็จไม่เป็นไร) */
  for (const row of stale) {
    for (const suffix of ['ocr', 'pdf2epub']) {
      try {
        spawnSync('podman', ['rm', '-f', 'ebook-conv-' + row.id + '-' + suffix],
          { timeout: 20000 });
      } catch (e) { /* ไม่มีผล */ }
    }
    try {
      const prefix = 'conv-' + row.id + '-';
      for (const name of fs.readdirSync(config.storageDirs.temp)) {
        if (!name.startsWith(prefix)) continue;
        fsp.rm(path.join(config.storageDirs.temp, name), { recursive: true, force: true })
          .catch(() => {});
      }
    } catch (e) { /* ไม่มีผล */ }
  }

  return stale;
}

/* ---------- งานหลัก ---------- */
async function runJob(conversionId) {
  const job = await loadJob(conversionId);
  if (!job) return;
  const { conv, work } = job;

  /* ข้ามงานที่ถูกจัดการไปแล้ว (เช่น สั่งซ้ำ) */
  if (conv.status !== 'processing') return;
  if (!work.pdf_stored_name) {
    await markFailed(job, { startedMs: Date.now() },
      'ไม่พบไฟล์ PDF ต้นฉบับของผลงานนี้');
    return;
  }

  const startedMs = Date.now();
  const source = path.join(config.storageDirs.originals, work.pdf_stored_name);
  const tempDir = path.join(config.storageDirs.temp,
    'conv-' + conv.id + '-' + crypto.randomBytes(4).toString('hex'));

  const current = { startedMs };
  let stepsDone = Math.max(1, Number(conv.steps_done) || 1);
  let progress = Math.max(10, Number(conv.progress) || 10);

  try {
    await fsp.mkdir(tempDir, { recursive: true, mode: 0o700 });
    const sourceName = 'source.pdf';
    await fsp.copyFile(source, path.join(tempDir, sourceName));

    /* ----- ขั้น 2: OCR (ถ้าจำเป็น) ----- */
    let inputName = sourceName;
    if (conv.needed_ocr) {
      progress = 25;
      await setProgress(conv.id, progress, 2,
        '[OCRmyPDF] กำลังเพิ่มชั้นข้อความภาษาไทย+อังกฤษ (Tesseract)...');
      current.progress = progress;
      current.stepsDone = 2;
      await runOcr(tempDir, sourceName, 'ocr.pdf', 'ebook-conv-' + conv.id + '-ocr');
      inputName = 'ocr.pdf';
      stepsDone = 2;
      progress = 35;
      await setProgress(conv.id, progress, stepsDone,
        '[OCRmyPDF] เพิ่มชั้นข้อความเสร็จสิ้น');
    } else {
      stepsDone = 2;
      progress = 35;
      await setProgress(conv.id, progress, stepsDone,
        '[ตรวจ PDF] พบชั้นข้อความแล้ว — ข้ามขั้นตอน OCR');
    }
    current.progress = progress;
    current.stepsDone = stepsDone;

    /* ----- ขั้น 3: แปลง PDF → EPUB ----- */
    stepsDone = 3;
    progress = 55;
    await setProgress(conv.id, progress, stepsDone,
      '[pdf2epubEX] กำลังแปลงเป็น EPUB 3 Fixed Layout...');
    current.progress = progress;
    current.stepsDone = stepsDone;

    const meta = {
      title: work.title,
      author: (work.member_names && work.member_names.length
        ? work.member_names.join(', ')
        : work.advisor_name) || 'ไม่ระบุผู้แต่ง',
      publisher: work.department_name || 'วิทยาลัย',
      year: gregorianYear(work.academic_year),
      tags: work.keywords || 'โครงงาน, E-Book',
      identifier: 'ebook-library-' + work.id
    };

    const epubPath = await runPdf2Epub(
      tempDir, inputName, meta, 'ebook-conv-' + conv.id + '-pdf2epub');
    await appendLog(conv.id, '[pdf2epubEX] แปลงเป็น EPUB 3 Fixed Layout เรียบร้อย');

    /* ----- ขั้น 4: EPUBCheck ----- */
    stepsDone = 4;
    progress = 80;
    await setProgress(conv.id, progress, stepsDone,
      '[EPUBCheck] กำลังตรวจสอบความถูกต้องของ EPUB...');
    current.progress = progress;
    current.stepsDone = stepsDone;

    const epubcheck = await runEpubCheck(epubPath, path.join(tempDir, 'epubcheck.json'));
    if (epubcheck.fatal > 0 || epubcheck.errors > 0) {
      throw new Error('EPUBCheck พบข้อผิดพลาด: ' +
        (epubcheck.errorText || (epubcheck.fatal + epubcheck.errors) + ' รายการ'));
    }

    /* ----- ขั้น 5: เผยแพร่ ----- */
    stepsDone = 5;
    progress = 100;
    const published = await publishResult(job, epubPath, epubcheck, startedMs, stepsDone);
    console.log('[แปลง E-Book] งาน #' + conv.id + ' สำเร็จ → ' +
      published.fileName + ' (' + published.size + ' ไบต์)');
  } catch (err) {
    try {
      await markFailed(job, {
        startedMs,
        progress: current.progress,
        stepsDone: current.stepsDone
      }, err.message);
    } catch (markErr) {
      console.error('[แปลง E-Book] บันทึกสถานะล้มเหลวไม่สำเร็จ:', markErr.message);
    }
    console.error('[แปลง E-Book] งาน #' + conv.id + ' ล้มเหลว:', err.message);
  } finally {
    try {
      await fsp.rm(tempDir, { recursive: true, force: true });
    } catch (e) { /* ไม่มีผล */ }
  }
}

/* ---------- ตรวจเครื่องมือที่ใช้แปลง (เรียกตอนเซิร์ฟเวอร์เริ่มทำงาน) ---------- */
function checkTools() {
  const out = {
    pdfinfo: false,
    pdftotext: false,
    java: false,
    epubcheckJar: fs.existsSync(ON.epubcheckJar),
    pdf2epubImage: false,
    ocrMode: ON.ocrMode,
    ocrImage: ON.ocrImage,
    ocrNative: hasNativeOcr(),
    ocrImageReady: false
  };
  try { out.pdfinfo = !spawnSync(ON.pdfinfoBin, ['-v'], { timeout: 10000 }).error; } catch (e) { /* ไม่มีผล */ }
  try { out.pdftotext = !spawnSync(ON.pdftotextBin, ['-v'], { timeout: 10000 }).error; } catch (e) { /* ไม่มีผล */ }
  try { out.java = !spawnSync(ON.javaBin, ['-version'], { timeout: 10000 }).error; } catch (e) { /* ไม่มีผล */ }
  try {
    const r = spawnSync('podman', ['image', 'exists', ON.pdf2epubImage], { timeout: 20000 });
    out.pdf2epubImage = !r.error && r.status === 0;
  } catch (e) { /* ไม่มีผล */ }
  try {
    const r = spawnSync('podman', ['image', 'exists', ON.ocrImage], { timeout: 20000 });
    out.ocrImageReady = !r.error && r.status === 0;
  } catch (e) { /* ไม่มีผล */ }
  return out;
}

module.exports = {
  enqueue,
  inspectPdf,
  queueStatus,
  checkTools,
  recoverInterruptedJobs,
  MIN_PAGES: ON.minPages
};
