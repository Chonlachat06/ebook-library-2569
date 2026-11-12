/* ============================================================
   config.js — ค่าตั้งค่าระบบระบบคลังเอกสาร (อ่านจาก .env)
   ------------------------------------------------------------
   - ฐานข้อมูล: DB_* (บัญชีทำงาน ebook_app — สิทธิน้อยที่สุด)
   - บัญชีผู้ดูแล: ADMIN_DB_* (ใช้กับ migrate/seed/backup เท่านั้น)
   - ที่จัดเก็บไฟล์: STORAGE_DIR (originals/ epub/ temp/)
   - ขนาดไฟล์สูงสุด: MAX_PDF_MB
   - ป้ายสถานะภาษาไทยทุกตัวตรงกับ public/js/demo-data.js
   ============================================================ */
'use strict';

const path = require('path');
const fs = require('fs');

require('dotenv').config();

/* โฟลเดอร์รากของโปรเจกต์ (server/ อยู่ลึก 1 ระดับ) */
const ROOT_DIR = path.resolve(__dirname, '..');

const isProd = process.env.NODE_ENV === 'production';

const storageDir = path.resolve(ROOT_DIR, process.env.STORAGE_DIR || './storage');
const maxPdfMb = parseInt(process.env.MAX_PDF_MB || '100', 10) || 100;

const config = {
  env: process.env.NODE_ENV || 'development',
  isProd,
  port: parseInt(process.env.PORT || '3000', 10) || 3000,

  /* ฐานข้อมูลหลัก — บัญชี ebook_app (INSERT/SELECT/UPDATE เท่านั้น) */
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '5432', 10) || 5432,
    database: process.env.DB_NAME || 'ebook_library',
    user: process.env.DB_USER || 'ebook_app',
    password: process.env.DB_PASSWORD || ''
  },

  /* บัญชีผู้ดูแลฐานข้อมูล — ใช้กับ scripts/migrate.js, seed.js
     และการสำรอง/กู้คืนข้อมูล (pg_dump/pg_restore) เท่านั้น */
  adminDb: {
    host: process.env.ADMIN_DB_HOST || process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.ADMIN_DB_PORT || process.env.DB_PORT || '5432', 10) || 5432,
    database: process.env.ADMIN_DB_NAME || process.env.DB_NAME || 'ebook_library',
    user: process.env.ADMIN_DB_USER || 'postgres',
    password: process.env.ADMIN_DB_PASSWORD || ''
  },

  sessionSecret: process.env.SESSION_SECRET || '',

  /* ที่จัดเก็บไฟล์จริง */
  storageDir,
  storageDirs: {
    originals: path.join(storageDir, 'originals'),
    epub: path.join(storageDir, 'epub'),
    covers: path.join(storageDir, 'covers'),
    temp: path.join(storageDir, 'temp')
  },
  backupsDir: path.join(ROOT_DIR, 'backups'),

  maxPdfMb,
  maxPdfBytes: maxPdfMb * 1024 * 1024,

  /* โควตาแสดงผลหน้าข้อมูลจัดเก็บ (ตรงโหมดสาธิต) */
  quotaBytes: 10 * 1024 * 1024 * 1024,

  /* จำกัดความถี่: เข้าสู่ระบบผิดพลาด (นับเฉพาะครั้งที่ไม่สำเร็จ) */
  loginRateLimit: {
    windowMs: 15 * 60 * 1000,
    max: parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '20', 10) || 20
  },

  /* จำกัดความถี่รวมของทุก /api */
  apiRateLimit: {
    windowMs: 60 * 1000,
    max: parseInt(process.env.API_RATE_LIMIT_MAX || '500', 10) || 500
  },

  /* ---------- ระบบแปลง PDF → EPUB (Phase 6) ----------
     ใช้เฉพาะโปรแกรมสำเร็จรูป: OCRmyPDF/Tesseract, pdf2epubEX (Podman), EPUBCheck
     - OCR_MODE = auto (ใช้ ocrmypdf ในเครื่องถ้ามี / ไม่มีใช้ Podman)
                  native (บังคับใช้ ocrmypdf ในเครื่อง)
                  podman (บังคับใช้ Podman)
     - ไม่มีขั้นตอนแปลงที่เขียนเองทั้งหมด — เป็นการเรียกเครื่องมือผ่าน spawn */
  conversion: {
    concurrency: Math.max(1, parseInt(process.env.CONVERSION_CONCURRENCY || '1', 10) || 1),
    toolTimeoutMs: Math.max(60000, parseInt(process.env.CONVERSION_TIMEOUT_MS || '1800000', 10) || 1800000),

    pdfinfoBin: process.env.PDFINFO_BIN || 'pdfinfo',
    pdftotextBin: process.env.PDFTOTEXT_BIN || 'pdftotext',
    javaBin: process.env.JAVA_BIN || 'java',
    epubcheckJar: process.env.EPUBCHECK_JAR
      ? path.resolve(ROOT_DIR, process.env.EPUBCHECK_JAR)
      : path.join(ROOT_DIR, 'tools', 'epubcheck', 'epubcheck.jar'),

    pdf2epubImage: process.env.PDF2EPUB_IMAGE || 'docker.io/dodeeric/pdf2epubex',
    pdf2epubEntrypoint: process.env.PDF2EPUB_ENTRYPOINT || '/usr/bin/pdf2epubEX',

    ocrMode: (process.env.OCR_MODE || 'auto').toLowerCase(),
    ocrBin: process.env.OCRMYPDF_BIN || 'ocrmypdf',
    ocrImage: process.env.OCR_IMAGE || 'localhost/ebook-ocrmypdf-tha:latest',
    ocrLanguages: process.env.OCR_LANGUAGES || 'tha+eng',

    /* จำนวนอักขระที่ไม่ใช่ช่องว่างขั้นต่ำที่ถือว่า PDF มีชั้นข้อความ */
    minTextChars: parseInt(process.env.PDF_MIN_TEXT_CHARS || '20', 10) || 20,
    /* PDF 1 หน้าไม่สามารถแปลงได้ (nav.xhtml ของ pdf2epubEX อ้างหน้าที่ 2 ที่ไม่มี) */
    minPages: 2
  }
};

/* ---------- ตรวจความถูกต้องของค่าที่จำเป็น ---------- */
if (!config.sessionSecret || config.sessionSecret.length < 32) {
  if (isProd) {
    console.error('[ข้อผิดพลาด] ต้องตั้งค่า SESSION_SECRET ยาวอย่างน้อย 32 ตัวอักษรในไฟล์ .env ก่อนเปิดใช้งานจริง');
    process.exit(1);
  }
  console.warn('[คำเตือน] ยังไม่ได้ตั้ง SESSION_SECRET — ระบบสร้างค่าชั่วคราวให้ (เซสชันจะหายเมื่อรีสตาร์ท)');
  config.sessionSecret = 'dev-only-' + require('crypto').randomBytes(24).toString('hex');
}

/* ---------- สร้างโฟลเดอร์ที่จัดเก็บถ้ายังไม่มี ---------- */
for (const dir of [config.storageDirs.originals, config.storageDirs.epub,
                   config.storageDirs.covers, config.storageDirs.temp,
                   config.backupsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

/* ---------- ป้ายสถานะภาษาไทย (ตรง demo-data.js ทุกตัว) ---------- */
const STATUS_LABEL = {
  submitted: 'รอตรวจ',
  returned: 'ถูกส่งกลับ',
  approved: 'อนุมัติแล้ว',
  converting: 'กำลังแปลง',
  published: 'เผยแพร่แล้ว',
  convert_failed: 'แปลงไม่สำเร็จ'
};

const CONV_LABEL = {
  queued: 'รอคิว', processing: 'กำลังแปลง', ocr: 'กำลัง OCR',
  success: 'สำเร็จ', failed: 'ล้มเหลว'
};

/* ป้ายกิจกรรมของบันทึกการใช้งาน — เพิ่ม download สำหรับระบบจริง
   (demo-data.js ไม่มีปุ่มดาวน์โหลดจริง จึงไม่มี label นี้) */
const ACTION_LABELS = {
  login: 'เข้าสู่ระบบ', login_failed: 'เข้าสู่ระบบไม่สำเร็จ', logout: 'ออกจากระบบ',
  password_change: 'เปลี่ยนรหัสผ่าน', password_reset: 'ตั้งรหัสผ่านใหม่',
  book_submit: 'ส่งผลงาน', book_resubmit: 'ส่งผลงานแก้ไข', book_approve: 'อนุมัติผลงาน', book_return: 'ส่งกลับผลงาน',
  convert_start: 'เริ่มแปลง E-Book', convert_success: 'แปลง E-Book สำเร็จ', convert_fail: 'แปลงไม่สำเร็จ',
  user_create: 'สร้างบัญชีผู้ใช้', user_update: 'แก้ไขบัญชีผู้ใช้', user_delete: 'ลบบัญชีผู้ใช้',
  dept_create: 'สร้างหน่วยงาน', dept_delete: 'ลบหน่วยงาน', access_grant: 'ให้สิทธิ์ข้ามแผนก', access_revoke: 'เพิกถอนสิทธิ์',
  backup: 'สำรองข้อมูล', restore: 'กู้คืนข้อมูล',
  storage_scan: 'สแกนไฟล์', storage_clean: 'ลบไฟล์ไม่มีเจ้าของ', storage_verify: 'ตรวจความถูกต้องไฟล์',
  download: 'ดาวน์โหลด E-Book'
};

/* ---------- ขนาดหน้าการแบ่งหน้า (ตรง demo-data.js) ---------- */
const PAGING = {
  libraryPageSize: 12,   /* หน้าคลัง/คลังกลุ่ม */
  listPageSize: 10,      /* ตารางทั่วไป */
  maxPerPage: 10000     /* ส่งออก CSV บันทึกการใช้งานต้องการทั้งหมด */
};

module.exports = {
  config,
  STATUS_LABEL,
  CONV_LABEL,
  ACTION_LABELS,
  PAGING,
  ROOT_DIR
};
