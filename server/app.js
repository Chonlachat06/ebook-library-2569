/* ============================================================
   app.js — เว็บเซิร์ฟเวอร์หลักของระบบระบบคลังเอกสาร
   ------------------------------------------------------------
   ลำดับการทำงานของมิดเดิลแวร์ (สำคัญ — ห้ามสลับ):
   1. helmet (ป้องกัน header อันตราย + CSP)
   2. express-session (เก็บเซสชันใน PostgreSQL ตาราง sessions)
   3. express.json (รับ JSON จาก Frontend)
   4. rate limit ต่อ /api ทั้งหมด + เข้มขึ้นที่หน้า login
   5. loadUser (อ่านเซสชัน → req.user + สิทธิ์แผนก + IP)
   6. /api/auth/*  (ยังไม่บังคับเปลี่ยนรหัสผ่านครั้งแรก)
   7. gateMustChangePassword (บัญชีใหม่ใช้ได้เฉพาะเปลี่ยนรหัสผ่าน)
   8. ชุด route สาธารณะ / นักศึกษา / อาจารย์ / แอดมิน
   9. ทุกข้อผิดพลาดตอบเป็น JSON เสมอ (api.js ตรวจ res.json)
   10. ไฟล์ static จาก public/ + หน้า 404
   ============================================================ */
'use strict';

const path = require('path');
const fs = require('fs');

const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const connectPgSimple = require('connect-pg-simple');

const { config, ROOT_DIR } = require('./config');
const { pool, ping } = require('./db');
const { loadUser, gateMustChangePassword } = require('./middleware/auth');
const { apiNotFound, errorHandler } = require('./middleware/errors');

const authRoutes = require('./routes/auth');
const publicRoutes = require('./routes/public');
const studentRoutes = require('./routes/student');
const teacherRoutes = require('./routes/teacher');
const adminRoutes = require('./routes/admin');
const conversionRunner = require('./services/conversion-runner.service');

const app = express();
app.disable('x-powered-by');

/* ---------- ความปลอดภัยพื้นฐาน ---------- */
app.use(helmet({
  /* CSP เปิดให้ data:/blob: เฉพาะรูปและ iframe พรีวิว (โหมดสาธิตใช้ data: URL)
     blob: ที่ style/img/font ใช้กับตัวอ่าน EPUB (epub.js สร้าง blob URL
     จาก JSZip สำหรับ stylesheet/รูป/ฟอนต์ในเนื้อหาหนังสือ) */
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'blob:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", 'data:', 'blob:'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  },
  /* รัน HTTP ภายในเครื่อง (ไม่มี HTTPS ในสถานศึกษา) */
  crossOriginEmbedderPolicy: false
}));

/* ---------- เซสชัน (เก็บใน PostgreSQL) ---------- */
const PgSession = connectPgSimple(session);
const sessionStore = new PgSession({
  pool,
  tableName: 'sessions',        /* สร้างไว้แล้วใน migrations/003 */
  createTableIfNotExist: false  /* ตารางมีแล้ว — ห้ามสร้างซ้ำ */
});

app.use(session({
  store: sessionStore,
  secret: config.sessionSecret,
  name: 'ebook.sid',
  resave: false,
  saveUninitialized: false,
  rolling: true,                /* ต่ออายุคุกกี้ทุกครั้งที่ใช้งาน */
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,              /* HTTP ภายในเครื่อง (ยังไม่มี TLS) */
    maxAge: 12 * 60 * 60 * 1000 /* 12 ชั่วโมง */
  }
}));

/* ---------- ตัวรับข้อมูล ---------- */
app.use(express.json({ limit: '1mb' }));

/* ---------- CORS สำหรับแยก Frontend/Backend โฮสต์ ---------- */
app.use(function (req, res, next) {
  const origin = process.env.FRONTEND_ORIGIN;
  if (origin && req.headers.origin === origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Accept');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

/* ---------- จำกัดความถี่ (ข้อความตอบเป็น JSON เสมอ) ---------- */
const apiLimiter = rateLimit({
  windowMs: config.apiRateLimit.windowMs,
  limit: config.apiRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' }
});

const loginLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: config.loginRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, /* นับเฉพาะครั้งที่เข้าไม่สำเร็จ */
  message: { error: 'พยายามเข้าสู่ระบบถี่เกินไป กรุณารอประมาณ 15 นาทีแล้วลองใหม่' }
});

app.use('/api', apiLimiter);

/* ---------- โหลดผู้ใช้จากเซสชัน (ก่อนทุก route) ---------- */
app.use(loadUser);

/* ---------- เข้าสู่ระบบ / ออกจากระบบ (ก่อน gate เปลี่ยนรหัสผ่าน) ---------- */
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth', authRoutes);

/* ---------- บัญชีใหม่ที่ยังไม่เปลี่ยนรหัสผ่านครั้งแรก ---------- */
app.use('/api', gateMustChangePassword);

/* ---------- ชุด route หลัก ---------- */
app.use('/api', publicRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/admin', adminRoutes);

/* ตรวจสุขภาพระบบ (ใช้ตอนเปิดเครื่อง/เช็ก service) */
app.get('/api/health', asyncWrapHealth);

/* /api/* ที่ไม่มี route = 404 แบบ JSON */
app.use('/api', apiNotFound);

/* ---------- ไฟล์ static (หน้าเว็บทั้งหมด) ---------- */
app.use(express.static(path.join(ROOT_DIR, 'public'), {
  extensions: ['html'],
  maxAge: config.isProd ? '1h' : 0
}));

/* หน้า 404 ของเว็บ (มีไฟล์ 404.html → ใช้ไฟล์ ไม่มี → ข้อความสั้น) */
app.use((req, res) => {
  const notFoundPage = path.join(ROOT_DIR, 'public', '404.html');
  if (fs.existsSync(notFoundPage)) {
    return res.status(404).sendFile(notFoundPage);
  }
  res.status(404).send('ไม่พบหน้าที่ร้องขอ (404)');
});

/* ---------- ตัวจัดการข้อผิดพลาดกลาง (ต้องอยู่ท้ายสุด) ---------- */
app.use(errorHandler);

function asyncWrapHealth(req, res, next) {
  ping()
    .then((ok) => res.json({ ok: true, db: ok }))
    .catch(() => res.status(500).json({ ok: false, db: false }));
}

/* ---------- เริ่มทำงาน ---------- */
async function start() {
  /* ตรวจฐานข้อมูลก่อนเปิดรับคำขอ */
  try {
    await ping();
    console.log('[เริ่มทำงาน] เชื่อมต่อ PostgreSQL สำเร็จ (' +
      config.db.user + '@' + config.db.host + ':' + config.db.port + '/' + config.db.database + ')');
  } catch (err) {
    console.error('[ข้อผิดพลาด] เชื่อมต่อ PostgreSQL ไม่ได้:', err.message);
    console.error('            ตรวจไฟล์ .env (DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD)');
    process.exit(1);
  }

  /* กู้งานแปลงที่ค้างจากการรีสตาร์ต/เซิร์ฟเวอร์หยุดกลางทาง —
     คิวแปลงอยู่ในหน่วยความจำ ถ้าไม่ปิดงานค้าง ผลงานจะค้างที่ "กำลังแปลง"
     และอาจารย์สั่งแปลงใหม่ไม่ได้ */
  try {
    const recovered = await conversionRunner.recoverInterruptedJobs();
    if (recovered.length) {
      console.log('[เริ่มทำงาน] กู้งานแปลงที่ค้าง ' + recovered.length + ' งาน → ' +
        'ตั้งเป็นล้มเหลวเพื่อให้สั่งแปลงใหม่ได้ (#' +
        recovered.map((r) => r.id).join(', #') + ')');
    }
  } catch (err) {
    console.error('[คำเตือน] กู้งานแปลงที่ค้างไม่สำเร็จ:', err.message);
  }

  app.listen(config.port, () => {
    console.log('[เริ่มทำงาน] ระบบระบบคลังเอกสาร เปิดใช้ที่ http://localhost:' + config.port);
    console.log('[เริ่มทำงาน] ที่จัดเก็บไฟล์: ' + config.storageDir);

    /* สถานะเครื่องมือแปลง E-Book (Phase 6) — แจ้งเตือนถ้าขาด */
    const tools = conversionRunner.checkTools();
    const missing = [];
    if (!tools.pdfinfo) missing.push('pdfinfo');
    if (!tools.pdftotext) missing.push('pdftotext');
    if (!tools.java) missing.push('java');
    if (!tools.epubcheckJar) missing.push('EPUBCheck (' + config.conversion.epubcheckJar + ')');
    if (!tools.pdf2epubImage) missing.push('อิมเมจ ' + config.conversion.pdf2epubImage);
    const ocrOk = tools.ocrNative ||
      (tools.ocrMode !== 'native' && tools.ocrImageReady);
    if (!ocrOk) missing.push('OCRmyPDF (native หรืออิมเมจ ' + tools.ocrImage + ')');
    if (missing.length) {
      console.error('[คำเตือน] เครื่องมือแปลง E-Book ยังไม่พร้อม: ' + missing.join(', ') +
        ' — การสั่งแปลงใหม่จะล้มเหลวจนกว่าจะติดตั้งครบ');
    } else {
      console.log('[เริ่มทำงาน] ระบบแปลง E-Book พร้อม (OCR ' +
        (tools.ocrNative ? 'native' : 'Podman: ' + tools.ocrImage) + ')');
    }

    if (!config.isProd) {
      console.log('[คำเตือน] โหมดพัฒนา (NODE_ENV != production)');
    }
  });
}

/* เรียกใช้เมื่อรันโดยตรง (node server/app.js) */
if (require.main === module) {
  start();
}

module.exports = { app, start };
