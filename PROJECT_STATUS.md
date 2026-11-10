# PROJECT_STATUS — ระบบคลัง E-Book Library

> ไฟล์นี้ใช้บันทึกสถานะโครงการเพื่อความต่อเนื่องเมื่อเริ่ม Session ใหม่
> อัปเดตทุกครั้งเมื่อจบแต่ละ Phase

## ข้อมูลโครงการ
- ชื่อ: ระบบคลังจัดเก็บเล่มโครงงานและงานวิจัยในรูปแบบ E-Book
- ระดับ: ปวส.2 | ปีการศึกษา 2569
- เส้นทางโปรเจกต์: `/home/chonlachatchaichana/Projects/ebook-library`
- สภาพแวดล้อม: Fedora Linux 45 (Workstation) — Local development เท่านั้น

## สถานะ Phase ปัจจุบัน

| Phase | งาน | สถานะ |
|---|---|---|
| 0 | Project Initialization | 🔄 95% (ค้างติดตั้งแพ็กเกจระบบโดยผู้ใช้) |
| 1 | HTML Development (20 หน้า) | ✅ เสร็จสมบูรณ์ — ตรวจรับผ่านแล้ว |
| 2 | CSS Development | ✅ เสร็จสมบูรณ์ — ตรวจรับผ่านแล้ว |
| 3 | JavaScript Development | ✅ เสร็จสมบูรณ์ — รอตรวจรับ |
| 4 | PostgreSQL Database | ⬜ ยังไม่เริ่ม (ติดตั้งแพ็กเกจก่อน) |
| 5 | Backend (Node.js + Express) | ⬜ ยังไม่เริ่ม (ติดตั้งแพ็กเกจก่อน) |
| 6 | PDF → EPUB System | ⬜ ยังไม่เริ่ม |
| 7 | E-Book Library | ⬜ ยังไม่เริ่ม |
| 8 | Integration & Testing | ⬜ ยังไม่เริ่ม |
| 9 | Documentation | ⬜ ยังไม่เริ่ม |

## บันทึกความคืบหน้า (ล่าสุดอยู่บนสุด)

### 2026-11-10 — PHASE 3 เสร็จสมบูรณ์ (JAVASCRIPT DEVELOPMENT)
- ✅ JavaScript ครบ 23 ไฟล์ (Vanilla JS ล้วน — IIFE + `defer`, ไม่มี framework ตามข้อกำหนด):
  - **Shared 5 ไฟล์** `public/js/`:
    - `demo-data.js` (~1750 บรรทัด) — Mock backend โหมดสาธิต: seed ผู้ใช้ 19 บัญชี/ผลงาน 12 เล่ม/หน่วยงาน 9/สิทธิ์ข้ามแผนก/backup 2/audit log 30+; ตอบ `{status, body}` เลียนแบบ HTTP ครบทุก endpoint ที่หน้าเว็บใช้ (≈60 route); state เก็บใน localStorage (`ebook-demo-state-v1`), session (`ebook-demo-session-v1`); จำลอง tickConversion (converting→published ~4 วิ/ขั้น)
    - `api.js` — ชั้นขนส่ง: `fetch('/api/*')` จริงก่อน → ล้ม = fallback `DemoData.request()` อัตโนมัติ (Backend Phase 5 มาแทนที่เอง ไม่ต้องแก้หน้าเว็บ) + API.download (โหมดสาธิตสร้างไฟล์ .txt แจ้ง)
    - `ui.js` — esc(), fmtDate/fmtDateTime/fmtBytes (ไทย), badge สถานะ/บทบาท, modal, pagination, emptyRow, formMessage
    - `validation.js` — ตรวจฟอร์มไทยครบ (รหัสผ่าน 8+ ตัว/มีตัวเลข, รหัสนักศึกษา, อีเมล, เบอร์โทร, ชื่อไฟล์ PDF, ขนาดไฟล์ 50MB)
    - `auth.js` — login/logout/เปลี่ยนรหัสผ่านครั้งแรก (mustChangePassword บังคับ), Auth.require(roles) ป้องกันหน้า, แสดงชื่อ/ป้ายบทบาท/ลิงก์เมนูตาม role
  - **Page 18 ไฟล์** `public/js/pages/`: library (index/book), student (dashboard/submit/my-works/search), teacher (dashboard/students/review/conversions/group-library), admin (dashboard/departments/teachers/permissions/storage/audit-logs/backup) — login/change-password อยู่ใน auth.js
- ✅ เพิ่ม `<script defer>` เข้า HTML ทั้ง 20 หน้า (การแก้ HTML เท่าที่จำเป็น: shared 5 ไฟล์ทุกหน้า + page script 18 หน้า, ไม่แตะโครงสร้างอื่น)
- ✅ ฟีเจอร์ครบตามข้อกำหนด: สถานะ 6 แบบ, ปกกรมท่า=เผยแพร่/ขาว=ยังไม่สมบูรณ์, สิทธิ์ 3 บทบาท, ป้องกันข้ามแผนก (ผลงาน/นักศึกษา/คิวตรวจกรองตาม departmentIds + grants), ส่งออก CSV audit (UTF-8 BOM), backup/restore, สแกน/ลบไฟล์ orphan (เลือกเฉพาะไฟล์), ตรวจ SHA-256, ให้/เพิกถอนสิทธิ์ข้ามแผนก (View/Review + เหตุผลลง audit log)
- ✅ modal/กล่องที่ HTML ไม่มี (resubmit, ตรวจผลงาน, ผล verify) — สร้าง element ด้วย JS ล้วน
- ✅ **ทดสอบจริงทุกหน้าด้วย Chrome headless** (โหลดหน้าจริงผ่าน iframe + ตั้ง session + เช็ค DOM ที่ render แล้ว): **25 รอบ / 64 PASS / 0 FAIL** — `tests/phase3-smoke-results.txt`
  - ทุกหน้า×บทบาทเจ้าของงาน (20), guard บทบาทผิด (student→admin, teacher→student = ปฏิเสธ), ไม่ล็อกอิน→redirect, แยกแผนก (teacher3 เห็นเฉพาะงาน 103), grant ข้ามแผนก (teacher1 เห็น 101)
  - ภาพหลักฐาน: `tests/screenshots/phase3/` (9 ภาพ)
- 🐛 บั๊กที่พบระหว่างเทสต์และแก้แล้ว: `admin-departments.js` ใช้ selector `.summary` แต่ template มีแท็ก `<summary>` (ไม่มี class) → render ต้นไม้ตาย → แก้เป็น tag selector `summary`
- 📝 ไฟล์ทดสอบชั่วคราว (`__page-smoke.html`, `__debug-api.html`) **ลบออกแล้วก่อน commit** — เซิร์ฟเวอร์ทดสอบ (python http.server :8123) หยุดแล้ว
- บัญชีทดสอบ (รหัส demo1234): `66010001` นักศึกษา 4 ผลงานหลายสถานะ | `66010002` ต้องเปลี่ยนรหัสผ่านครั้งแรก | `teacher1` แผนก 100+grant 101 | `teacher3` แผนก 103 | `admin`
- ⚠️ ข้อจำกัดโหมดสาธิต: ข้อมูลเก็บใน localStorage (รีเซ็ต browser คืน seed), อัปโหลดไฟล์/แปลงจริงยังเป็นการจำลอง — จะเป็นจริงเมื่อ Phase 5-6 เชื่อ Backend

### 2026-11-10 — PHASE 2 เสร็จสมบูรณ์ (CSS DEVELOPMENT)
- ✅ สร้าง CSS 6 ไฟล์ตามหน้าที่ (เฉพาะ CSS ล้วน — ไม่มี JS แทรกตามข้อกำหนด):
  - `public/css/base.css` — Design Tokens (สีกรมท่า/ขาว/เทา), @font-face Noto Sans Thai 4 น้ำหนัก, Reset, Typography ไทย (line-height 1.75), Accessibility (skip-link/visually-hidden/:focus-visible), prefers-reduced-motion
  - `public/css/layout.css` — site-header/brand/main-nav (sticky)/main/footer, panel, stat-grid, action-grid, breadcrumb, responsive 2 จุด
  - `public/css/components.css` — ปุ่ม 4 แบบ+ขนาด, Badge สถานะ 6 แบบ (submitted/returned/approved/converting/published/convert_failed) + badge บทบาท, notice, modal (JS คุม display), pagination, progress bar, empty-state, review-list, health-list, form-message
  - `public/css/forms.css` — input/select/textarea, สถานะ focus/hover/invalid (aria-invalid), field-hint/field-error, password-rules (data-passed), checkbox/radio group, form-actions, search-filter-bar, responsive
  - `public/css/tables.css` — data-table (หัวกรมท่า), detail-table, detail-list, tree-view (แผนผังหน่วยงาน details/summary), log output (พื้นกรมท่า), responsive ตาราง
  - `public/css/pages.css` — login 2 คอลัมน์, bookshelf/book-grid, **ปกกรมท่า (.cover-published = เผยแพร่แล้ว) vs ปกขาว (ยังไม่สมบูรณ์)**, book-detail 2 คอลัมน์, review-modal-body 2 คอลัมน์, pipeline steps (counter), work-item, backup/restore, responsive
- ✅ ฟอนต์ self-host: `public/fonts/NotoSansThai-{Regular,Medium,SemiBold,Bold}.ttf` (คัดลอกจากไฟล์ระบบ /usr/share/fonts/google-noto) + `OFL-NotoSansThai.txt` (SIL OFL 1.1 — อนุญาตใช้/แจกจ่าย/ฝังได้, เขียนไฟล์สัญญาเองเพราะดาวน์โหลดต้นฉบับไม่ได้จากเครือข่าย)
- ✅ เพิ่ม `<link rel="stylesheet">` 6 ไฟล์เข้า `<head>` ของ HTML ทั้ง 20 หน้า (การแก้ HTML เท่าที่จำเป็น — +120 บรรทัด, ไม่กระทบโครงสร้างอื่น) ใช้ absolute path `/css/...` สอดคล้องกับลิงก์หน้าของ Phase 1
- ✅ ผลตรวจสอบทุกไฟล์ (รันจริง):
  - วงเล็บ `{}` สมดุลครบทั้ง 6 ไฟล์ (36/57/64/44/46/86)
  - xmllint --html: PASS 20/20 หลังแก้ไข
  - เปิดผ่าน HTTP server จริง: CSS 6 ไฟล์ + ฟอนต์ 4 ไฟล์ = 200 text/css | font/ttf ทุกไฟล์
  - Chrome console: 0 CSS parse error
  - **Computed style จากเบราว์เซอร์จริง**: fontFamily="Noto Sans Thai", header/btn/badge/ปกกรมท่า = สีกรมท่าจริง, ปกขาว = rgb(255,255,255), input invalid = ขอบแดง, line-height=28px — cascade 6 ชั้นทำงานครบ
  - ภาพหลักฐาน: `tests/screenshots/phase2/` (login, admin-dashboard, library, login-nostyle เปรียบเทียบไร้สไตล์)
- ⚠️ หมายเหตุ: ข้อมูลในหน้าเป็นข้อมูลตัวอย่าง static จาก Phase 1 — JS Phase 3 จะเติมข้อมูลจริงจาก API

### 2026-11-10 — PHASE 1 เสร็จสมบูรณ์ (HTML DEVELOPMENT)
- ✅ สร้าง HTML ครบ 20 หน้า (เฉพาะ HTML ล้วน — ไม่มี CSS/JS/SQL/Backend แทรกตามข้อกำหนด)
- รายการไฟล์ (20):
  - `public/index.html` (เข้าสู่ระบบ), `public/change-password.html` (เปลี่ยนรหัสผ่านครั้งแรก)
  - `public/library/index.html` (ชั้นหนังสือคลังสาธารณะ), `public/library/book.html` (รายละเอียด+ดาวน์โหลด EPUB)
  - student (4): dashboard, submit (ฟอร์มส่ง PDF), my-works (สถานะ+ความคิดเห็นอาจารย์+ส่งแก้ไข), search
  - teacher (5): dashboard, students (สร้างบัญชีนักศึกษา), review (ตรวจ/อนุมัติ/ตีกลับ), conversions (สั่งแปลง+ประวัติ), group-library
  - admin (7): dashboard, departments (คณะ→สาขา→แผนก), teachers, permissions (สิทธิ์ข้ามแผนก), storage, audit-logs, backup
- ✅ ผลตรวจสอบทุกไฟล์ (รันจริง):
  - xmllint HTML structure: PASS 20/20
  - องค์ประกอบสำคัญ (DOCTYPE/lang=th/charset=UTF-8/title/viewport/skip-link): ครบ 20/20
  - Encoding: UTF-8 Unicode จริง (file command ยืนยัน)
  - Accessibility: ทุก input/select/textarea มี `<label for>` คู่ครบ (0 ปัญหา)
  - ฟอร์มเปิด/ปิดครบถ้วน 100%
- คุณสมบัติที่รองรับ: Semantic HTML5, ภาษาไทย, สถานะ 6 แบบ (submitted/returned/approved/converting/published/convert_failed) พร้อม badge class hooks, โครงสร้างปกกรมท่า/ขาว, modal 6 จุด, template สำหรับ JS Phase 3, pagination hooks, ตารางข้อมูลทุกหน้า admin/teacher
- หมายเหตุ: หน้าเว็บยังไม่สวยงาม (ยังไม่มี CSS ตามลำดับ Phase) — เปิดดูโครงสร้างได้ที่ file:// หรือ http://localhost:3000 เมื่อถึง Phase 5

### 2026-11-10 — PHASE 0 (ใกล้เสร็จ: รอผู้ใช้ติดตั้งแพ็กเกจระบบ)
- ✅ ตรวจสอบสภาพแวดล้อม: Fedora 45, Git 2.56.0, Podman 6.1.3, Java OpenJDK 25, Noto Sans Thai (OFL) มีในเครื่อง
- ✅ สร้างโครงสร้างโฟลเดอร์ทั้งหมด + `git init` (branch: main)
- ✅ `podman pull docker.io/dodeeric/pdf2epubex` สำเร็จ (pdf2htmlEX 0.18.8.rc2 ภายในอิมเมจ)
- ✅ ดาวน์โหลด EPUBCheck v5.4.0 (official W3C release) ไว้ที่ `tools/epubcheck/` — รันบน Java 25 ได้ (ไม่ต้องติดตั้ง Java เพิ่ม)
- ✅ สร้างไฟล์ฐานโครงสร้าง: `.gitignore`, `.env.example`, `package.json`, `PROJECT_STATUS.md`, `.gitkeep` ใน storage ทั้ง 3 โฟลเดอร์
- ✅ **SMOKE TEST ผ่าน**: PDF ไทย 3 หน้า → EPUB 3 Fixed Layout (png 150dpi)
  - EPUBCheck: **0 fatal / 0 error / 0 warning** — ผ่านเกณฑ์ EPUB 3.4 ครบ
  - ฟอนต์ไทยฝังในไฟล์จริง (woff 5 ไฟล์) + ข้อความไทยเป็น text layer จริง (ค้นหาได้)
  - การขับเคลื่อนแบบ non-interactive ผ่าน stdin สำเร็จ (10 บรรทัด: n/png/150/title/author/publisher/year/th/tags)
  - บันทึก evidence ไว้ที่ `tests/fixtures/`
- ⚠️ ข้อจำกัดที่บันทึกไว้ (จัดการใน PHASE 6):
  1. PDF 1 หน้า → nav.xhtml อ้าง mybook0002.xhtml ทำให้ EPUBCheck error (PDF 2+ หน้าไม่มีปัญหา) — ต้องตรวจจำนวนหน้าก่อนแปลง
  2. สระบางตัวถูกแยกเป็น span ต่างหาก (การแสดงผลถูกต้อง 100% แต่ค้นหาข้าม span อาจไม่เจอ) และบางคำถูก decompose (เช่น นำ→นํา)
  3. `:Z` จำเป็นต้องใช้กับ volume บน Fedora (SELinux)
- ⏳ รอผู้ใช้รันคำสั่ง sudo dnf ติดตั้ง: nodejs, npm, postgresql-server+contrib, ocrmypdf, tesseract (+tha/eng), calibre, qpdf และสร้าง role/db: ebook_app / ebook_library
- ⏳ สิ่งที่ต้องทำต่อใน Phase 0: npm install, ตรวจสอบการเชื่อมต่อฐานข้อมูล, git commit ครั้งแรก (ต้องตั้ง git user.name/email ก่อน)

## การตัดสินใจที่ได้รับอนุมัติจากเจ้าของโครงการ
1. อนุมัติ sudo dnf ติดตั้งแพ็กเกจทั้งหมด (ผู้ใช้รันเองผ่าน Terminal — แจ้งแล้วตามข้อกำหนด Section 2)
2. ชื่อโฟลเดอร์โปรเจกต์: `ebook-library`
3. การอ่าน E-Book: เริ่มด้วยดาวน์โหลด + Calibre ebook-viewer แล้วพัฒนาตัวอ่านในเบราว์เซอร์ (epub.js) เพิ่มภายหลังเมื่อทดสอบผ่าน

## เทคโนโลยีที่ยืนยันแล้ว
- Frontend: HTML5 + CSS3 + Vanilla JS (ห้าม framework)
- Backend: Node.js 22 + Express
- DB: PostgreSQL 18 (local) — 9 ตารางหลัก + เสนอเพิ่ม `files`, `sessions` (รวม 11)
- Auth: express-session + connect-pg-simple + bcryptjs
- แปลงไฟล์: ocrmypdf (tha+eng) → pdf2epubEX (Podman) → EPUBCheck 5.4.0
- ที่เก็บไฟล์: `storage/originals`, `storage/epub`, `storage/temp` — ชื่อไฟล์สุ่มด้วย crypto

## กฎการทำงานที่ต้องจำ
- ทำทีละ Phase ให้เสร็จก่อนข้ามไป Phase ถัดไป และหยุดรายงานทุกจบ Phase
- Phase 1 สร้างเฉพาะ HTML / Phase 2 เฉพาะ CSS / Phase 3 เฉพาะ JS / Phase 4 SQL
- ห้าม Python script เขียนเอง, ห้าม Cloud/Supabase/บริการเสียเงิน
- เรียกโปรแกรมแปลงผ่าน spawn (argument array) ป้องกัน Command Injection
