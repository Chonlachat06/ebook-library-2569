# PROJECT_STATUS — ระบบระบบคลังเอกสาร Library

> ไฟล์นี้ใช้บันทึกสถานะโครงการเพื่อความต่อเนื่องเมื่อเริ่ม Session ใหม่
> อัปเดตทุกครั้งเมื่อจบแต่ละ Phase

## ▶️ แผน Session ถัดไป (ส่งมอบ / ตรวจรับ)
- **Phase 9: Documentation** — ✅ เขียนเอกสารครบ 6 ไฟล์แล้ว (รอผู้ใช้ตรวจรับ)
- **Phase 11: Reader UX** — ✅ เปิดปกก่อนอ่าน + หน้าเล่มกึ่งกลางทุกเล่ม (ทดสอบ 45/45, รอผู้ใช้ตรวจรับ)
- **Phase 12: Book Experience + PDF Library** — ✅ เปิดสองหน้าเหมือนเล่มจริง + คลังไฟล์ PDF แยกจาก EPUB (ทดสอบ 148/148, รอผู้ใช้ตรวจรับ)
- **Phase 13: Single-page Project Reader** — ✅ ปรับเล่มโปรเจกต์เป็นหน้าเดียวทางขวา + กระดาษขาวครึ่งซ้าย + พับหน้าจริง (ทดสอบ 156/156, รอผู้ใช้ตรวจรับ)
- **Phase 14: Account Permissions** — ✅ ผู้ดูแลระบบเท่านั้นที่สร้าง/ลบบัญชี (อาจารย์+นักศึกษา), เพิ่มหน้าบัญชีนักศึกษา, อาจารย์สร้าง/ลบไม่ได้ (รอผู้ใช้ตรวจรับ)
- ขั้นถัดไป:
  1. ผู้ใช้ตรวจเอกสาร + ระบบจริง แล้วแจ้งผลตรวจรับ
  2. เมื่อตรวจรับ Phase 8 และ Phase 9: เติม "— ตรวจรับผ่านแล้ว" ในตารางสถานะทั้งสองแถว
  3. เตรียมสิ่งส่งมอบ: ซอร์สโค้ด (ห้ามรวม `.env`), `README.md` + `docs/` 5 ไฟล์, ไฟล์สำรองข้อมูลล่าสุด, และบัญชีทดสอบ
- สภาพแวดล้อมปัจจุบัน (เปิดค้างไว้ได้): `ebook-pg` (Postgres, publish 127.0.0.1:5432) + **เซิร์ฟเวอร์รัน native** (`npm start` — ต้องรัน native เพราะต้อง spawn podman แปลงไฟล์) + อิมเมจ OCR `localhost/ebook-ocrmypdf-tha:latest` — หลังเปิดเครื่องใหม่: `podman start ebook-pg` → `npm start` → `curl -s http://127.0.0.1:3000/api/health` (ถ้าเคยรัน E2E: หยุด unit เก่าก่อนด้วย `systemctl --user stop ebook-e2e-server`)
- บัญชีทดสอบ (demo1234): student `66010001`, teacher `teacher1`, admin `admin` — DB ปัจจุบัน = หลัง Phase 10 (seed + ผลงานทดสอบ #113 จาก E2E + #106 ที่แปลงใหม่สำเร็จ) → คลังสาธารณะ **8 เล่ม** มีปกจริงครบ, #113 ดาวน์โหลด 1 ครั้ง — ถ้าต้องการผล Phase 8 browser test แบบ 57/57 ต้องรัน E2E รีเซ็ต DB ใหม่ (ตัวเลข 5 เล่ม/2 เผยแพร่ในสคริปต์เป็นค่าหลัง E2E)

## ข้อมูลโครงการ
- ชื่อ: ระบบคลังจัดเก็บเล่มโครงงานและงานวิจัยในรูปแบบ E-Book
- ระดับ: ปวส.2 | ปีการศึกษา 2569
- เส้นทางโปรเจกต์: `/home/chonlachatchaichana/Projects/ebook-library`
- สภาพแวดล้อม: Fedora Linux 45 (Workstation) — Local development เท่านั้น

## สถานะ Phase ปัจจุบัน

| Phase | งาน | สถานะ |
|---|---|---|
| 0 | Project Initialization | ✅ เสร็จสมบูรณ์ — เครื่องมือพร้อม (native node/poppler/java/chrome + Podman postgres/OCR/แปลงไฟล์) |
| 1 | HTML Development (20 หน้า) | ✅ เสร็จสมบูรณ์ — ตรวจรับผ่านแล้ว |
| 2 | CSS Development | ✅ เสร็จสมบูรณ์ — ตรวจรับผ่านแล้ว |
| 3 | JavaScript Development | ✅ เสร็จสมบูรณ์ — ตรวจรับผ่านแล้ว |
| 4 | PostgreSQL Database | ✅ เสร็จสมบูรณ์ — ตรวจรับผ่านแล้ว |
| 5 | Backend (Node.js + Express) | ✅ เสร็จสมบูรณ์ — ทดสอบจริงผ่าน 171/171 — ตรวจรับผ่านแล้ว |
| 6 | PDF → EPUB System | ✅ เสร็จสมบูรณ์ — ทดสอบจริงผ่าน 71/71 — ตรวจรับผ่านแล้ว |
| 7 | E-Book Library | ✅ เสร็จสมบูรณ์ — ทดสอบจริงผ่าน 47/47 + Calibre + Chrome headless — ตรวจรับผ่านแล้ว |
| 8 | Integration & Testing | ✅ เสร็จสมบูรณ์ — ทดสอบจริงผ่าน E2E 83/83 + Browser 57/57 (responsive 20 หน้า) |
| 9 | Documentation | ✅ เสร็จสมบูรณ์ — เอกสารครบ 6 ไฟล์ (README + INSTALL + คู่มือ 3 บทบาท + TESTING) |
| 10 | แก้ปัญหาการทำ E-Book | ✅ เสร็จสมบูรณ์ — กู้งานแปลงที่ค้างอัตโนมัติ, retry ได้จริง, ทดสอบ 11/11 + แปลงจริง 36 หน้า |
| 11 | Reader UX (เปิดปก + จัดหน้ากึ่งกลาง) | ✅ เสร็จสมบูรณ์ — ฉากเปิดปกทุกเล่ม, หน้าเล่มกึ่งกลางเดสก์ท็อป/มือถือ, ทดสอบ 45/45 |
| 12 | Book Experience + PDF Library | ✅ เสร็จสมบูรณ์ — เปิดสองหน้าเหมือนเล่มจริง (สัน/พลิกหน้า/โซนคลิก/เต็มจอ) + คลังไฟล์ PDF แยกจาก EPUB, ทดสอบ 148/148 |
| 13 | Single-page Project Reader | ✅ เสร็จสมบูรณ์ — เล่มโปรเจกต์อ่านทีละหน้า เอกสารชิดขวา ครึ่งซ้ายเป็นกระดาษขาวว่าง, พับหน้าจริง, มือถือหน้าเดียวเต็มความกว้าง, ทดสอบ 156/156 |
| 14 | Account Permissions | ✅ เสร็จสมบูรณ์ — แอดมินเท่านั้นสร้าง/ลบบัญชี (อาจารย์+นักศึกษา), เพิ่มหน้าบัญชีนักศึกษา, อาจารย์สร้าง/ลบไม่ได้ (ตรวจ API จริงผ่าน) |

## บันทึกความคืบหน้า (ล่าสุดอยู่บนสุด)

### 2026-11-12 — PHASE 14 ACCOUNT PERMISSIONS — แอดมินเท่านั้นสร้าง/ลบบัญชี
- 🔐 **กติกาสิทธิ์ใหม่**: ผู้ดูแลระบบเป็นผู้สร้างและลบบัญชีได้เพียงฝ่ายเดียว ทั้งบัญชีอาจารย์และนักศึกษา; อาจารย์ยังดูรายชื่อ/รีเซ็ตรหัสผ่าน/ปิด-เปิดใช้งานนักศึกษาในแผนกที่ดูแลได้ แต่ **สร้างหรือลบบัญชีไม่ได้**
- 🛠️ **Backend**:
  - `server/services/users.service.js` — `createStudent()` บังคับ `role === 'admin'` และตรวจแผนกระดับ department/อีเมล; เพิ่ม `listStudents()`, `deleteStudent()`, `deleteTeacher()`; `toggleStudentActive()`/`resetStudentPassword()` เปิดให้แอดมินจัดการได้ทุกแผนก (อาจารย์ยังจำกัดแผนกที่ดูแล)
  - `server/routes/teacher.js` — `POST /api/teacher/students` ตอบ **403 "เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้"**
  - `server/routes/admin.js` — เพิ่ม `GET/POST /api/admin/students`, `POST /api/admin/students/:id/reset-password|toggle-active`, `DELETE /api/admin/students/:id`, `DELETE /api/admin/teachers/:id`
  - `server/config.js` — เพิ่มป้าย audit `user_delete: 'ลบบัญชีผู้ใช้'`
  - การลบป้องกันข้อมูลสูญหาย: ถ้านักศึกษามีผลงาน หรืออาจารย์มีผลงานที่ปรึกษา/ประวัติตรวจ/งานแปลง/สิทธิ์ที่ให้ไว้ จะตอบ **409** พร้อมแนะนำให้ "ปิดใช้งานบัญชี" แทน
- 🖥️ **Frontend**:
  - หน้าใหม่ `public/admin/students.html` + `public/js/pages/admin-students.js` — สร้าง/ลบบัญชีนักศึกษาทุกแผนก, ค้นหา/กรองแผนก, รีเซ็ตรหัสผ่าน, ปิด/เปิดใช้งาน
  - `public/admin/teachers.html` + `admin-teachers.js` — เพิ่มปุ่ม **ลบบัญชีถาวร** พร้อมคำอธิบายข้อจำกัด
  - `public/teacher/students.html` + `teacher-students.js` — เอาแบบฟอร์มสร้างบัญชีออก แสดง notice ว่าสร้าง/ลบต้องติดต่อผู้ดูแลระบบ; คงการค้นหา/รีเซ็ตรหัส/ปิด-เปิดบัญชี
  - เพิ่มเมนู **บัญชีนักศึกษา** ในทุกหน้าแอดมิน (8 หน้า) + การ์ดทางลัดในแดชบอร์ด; ปรับการ์ดทางลัดฝั่งอาจารย์เป็น "รายชื่อนักศึกษา"
  - อัปเดตโหมดสาธิต `public/js/demo-data.js` ให้ตรงกับ API/สิทธิ์ใหม่
- ✅ **ตรวจ API จริงกับเซิร์ฟเวอร์ (curl + session cookie)**: teacher สร้างนักศึกษา → 403; admin สร้างนักศึกษา → 200; admin ลบนักศึกษาใหม่ → 200; ลบนักศึกษาที่มีผลงาน → 409; ลบอาจารย์ที่มีผลงาน → 409; สร้าง+ลบอาจารย์ใหม่ → 200; teacher เรียกเส้นทางลบของแอดมิน → 403; หน้า `/admin/students.html` และ JS โหลด 200
- 🧪 ปรับ `tests/phase5-api-test.sh` ให้คาดหวังสิทธิ์ใหม่ + เพิ่มชุดตรวจสร้าง/ลบบัญชีของแอดมิน และ `tests/phase8-browser-test.sh` เพิ่มหน้า `admin/students.html` ใน responsive
- 📄 อัปเดต `README.md`, `docs/USER-GUIDE-ADMIN.md`, `docs/USER-GUIDE-TEACHER.md` และสถานะ Phase 14 ในไฟล์นี้
- 🔒 ไม่ commit `.env`; ไม่เพิ่ม Cloud/บริการเสียเงิน; ไม่แตะระบบแปลง PDF→EPUB

### 2026-11-12 — PHASE 13 SINGLE-PAGE PROJECT READER — หน้าเดียวทางขวา + กระดาษขาวครึ่งซ้าย
- 🛠️ **`public/js/pages/reader.js`**:
  - เปลี่ยนจากโหมดสองหน้า (spread) เป็น **เล่มโปรเจกต์อ่านทีละหน้า**: ตั้ง `spread: 'none'` ให้ epub.js ใช้ divisor=1 จึงมี iframe เดียวเสมอ; ลบการเติม `page-spread-left/right` และ patch `handleNextPrePaginated` แบบเดิมออก
  - `layoutStage()` แบ่งพื้นที่ตามอัตราส่วนหน้าจริง: จอกว้างใช้ `stage = 2 × หน้า` แล้วให้ `#reader-view` กว้าง 50% ชิดขวา, ครึ่งซ้ายเป็นกระดาษขาว; จอแคบ (หน้าต่ำกว่า 300px) สลับเป็นหน้าเดียวเต็มความกว้างอัตโนมัติ — ใช้ได้ทุกเล่ม/ทุกขนาดจอ
  - แอนิเมชันพับหน้าจริง: กดถัดไป → หมุน `#reader-view` รอบขอบซ้ายด้วย `rotateY(-104deg)` ให้หน้าเดิมพับพ้น 90° (เห็นกระดาษว่าง) แล้วค่อยเลื่อนหน้าและคลี่หน้าถัดไปขึ้นทางขวา; กดก่อนหน้า → คลี่หน้าก่อนหน้าจากสันกลับมาทางขวา (โหมดมือถือยังใช้แผ่นกระดาษพลิกเดิม)
  - คงปุ่มก่อนหน้า/ถัดไป, โซนคลิกซ้าย/ขวา, ปัดนิ้ว, คีย์ลูกศร, เต็มหน้าจอ, แถบความคืบหน้า และการปิดปุ่มที่ขอบเล่ม; เพิ่ม `resetTurn()` กันสถานะพับค้างเมื่อ resize/เปลี่ยนโหมด/ออกเต็มจอ
- 🛠️ **`public/library/read.html` + `public/css/pages.css`**: เพิ่มแผง `reader-paper` ครึ่งซ้าย (กระดาษขาว + เงาใกล้สัน), `#reader-view` โหมด book ชิดขวา 50%, `transform-origin: left center` + `backface-visibility: hidden`, คลาส `is-turning-next`, ขยายโซนย้อนกลับเป็นครึ่งซ้ายทั้งด้าน, ซ่อนกระดาษ/สันโน้มมือถือ, เคารพ `prefers-reduced-motion`
- ✅ **ทดสอบกับเล่มจริง**: #114 แนวนอน 156 section → `1 / 156` อยู่ขวา ครึ่งซ้ายเป็นกระดาษขาว (ตรวจพิกเซลซ้ายเรียบ/ขวามีเนื้อหา), กดถัดไป → `2 / 156` และกลับหน้าแรกได้; #113 → กดถัดไป 2 ครั้งถึง `3 / 3` อยู่ขวา ปุ่มถัดไปปิด; #107 แนวตั้ง → หน้าเดียว 554×783 อัตราส่วน 0.707 ตรงต้นฉบับ; แท็บเล็ต 768px → ยังเป็นหน้าเดียวทางขวา; มือถือ 390px → หน้าเดียวเต็มความกว้าง ไม่มี scroll แนวนอน
- 🧪 **`tests/phase12-test.sh` ผ่าน 156/156** (API+ไฟล์ที่เสิร์ฟ 66 + reader 65 + PDF 25 + ภาพ 13) — ปรับ `tests/harness/phase12/reader-check.js` ให้ตรวจ iframe เดียว/กระดาษซ้าย/ตำแหน่งชิดขวา/คลาสพับหน้า/ตัวชี้หน้า `1 / N`; ภาพหลักฐานใหม่ `reader-book-desktop.png`, `reader-book-next.png`
- 📄 อัปเดต `README.md`, `docs/TESTING.md` (รวม **738 รายการตรวจ** = 582 + 156), `docs/USER-GUIDE-STUDENT.md` และสถานะ Phase 13 ในไฟล์นี้
- 🔒 ไม่ commit `.env`; ไม่เพิ่ม Cloud/บริการเสียเงิน; ไม่เขียนสคริปต์แปลง PDF→EPUB เอง (ใช้สายเดิม)

### 2026-11-12 — PHASE 12 BOOK EXPERIENCE + PDF LIBRARY — เปิดสองหน้าเหมือนเล่มจริง + คลัง PDF แยกจาก EPUB
- 🛠️ **`public/js/pages/reader.js`** (เขียนใหม่ทั้งตัว):
  - จอใหญ่เปิด **สองหน้า (spread)** เหมือนหนังสือจริง — จอเล็ก/mobile เปิดหน้าละหน้า; ตัดสินจากพื้นที่จริง (`SPREAD_MIN_WIDTH=560` ตรงกับ `minSpreadWidth` ของ epub.js)
  - อ่าน **สัดส่วนหน้าจริงของแต่ละเล่ม** จาก `<meta name="viewport" content="width=…, height=…">` ของ XHTML หน้าแรก *ก่อน* `display()` แล้วจัดเวทีให้ตรงสัดส่วน (แนวตั้ง 0.707 / แนวนอน 1.778) ไม่บิดเบี้ยว — ไม่ใช้ค่าตายตัวแบบ A4
  - เติม `page-spread-left` (index คู่) / `page-spread-right` (index คี่) ให้ spine และ **patch `handleNextPrePaginated` หลัง `rendition.started`** เพื่อให้หน้าแรกจับคู่ `1–2` ได้จริง (epub.js ตั้งใจเว้นหน้า index 0 ไว้); หน้าเดี่ยวท้ายเล่มคี่อยู่ขวาตามหนังสือจริง
  - ล้าง `body{margin:8px}` ของ iframe ผ่าน `hooks.content` แล้วจัดหน้า Fixed Layout กึ่งกลางแนวตั้ง/แนวนอน (โหมดสองหน้าข้ามการเลื่อนแนวนอนเพื่อไม่ให้หลุดสัน)
  - เพิ่มสันหนังสือกลางเล่ม, แอนิเมชันกระดาษพลิก (`is-next`/`is-prev`), โซนคลิกซ้าย/ขวา, ปัดนิ้ว, คีย์ลูกศรใน iframe, คีย์ `F` เต็มหน้าจอ, แถบความคืบหน้า, ปุ่มก่อนหน้า/ถัดไป **ปิดที่ขอบเล่ม**, `revealBook()` เลื่อนแถบเครื่องมือไปใต้ sticky nav เฉพาะเมื่อเล่มล้นจอ
- 🛠️ **`public/library/read.html` + `public/css/pages.css`**: โครง `reader-stage` + `reader-spine` + `reader-flip` + `reader-zone-prev/next` + `reader-progress` + ปุ่มเต็มจอ; CSS สันหนังสือ/เงา/`@keyframes readerFlipNext|Prev`, โหมด single ซ่อนสัน, responsive 720px/600px ให้ toolbar กะทัดรัดและตัวเล่มได้พื้นที่สูงสุด
- 🛠️ **Backend คลัง PDF**: `server/services/works.service.js` เพิ่ม `queryPdfLibrary()` (published + `EXISTS work_rounds JOIN files mime LIKE 'application/pdf%'`) และ `server/routes/public.js` เพิ่ม `GET /api/library/pdfs` (ประกาศก่อน `/library/:id`) — ทดสอบได้ 9 ไฟล์จริง; ปรับ `/api/library/:id/pdf` รองรับ `?inline=1` พร้อมบันทึก audit log "เปิดอ่าน"/"ดาวน์โหลด"
- 🛠️ **หน้าใหม่ `public/library/pdf.html` + `public/js/pages/pdf-library.js`**: ค้นหา/กรองปีการศึกษา/แผนก/แบ่งหน้า, การ์ดแสดงจำนวนหน้า+ขนาดไฟล์, ปุ่มเปิดอ่าน inline (แท็บใหม่) และดาวน์โหลด (`download`), empty state ภาษาไทย; เพิ่มลิงก์ **«คลังไฟล์ PDF»** ใน nav ของ `library/index.html`, `book.html`, `read.html` และปรับข้อความสิทธิ์ PDF ใน `book.html` (เปิดให้ทุกคนเข้าถึง); `library.js` เติมปีการศึกษาจากผล API
- ✅ **ทดสอบกับเล่มจริง**: #114 แนวนอน 156 section → `1–2 / 156` สองหน้า ชิดสัน กึ่งกลาง ±2px; #113 → `1–2 / 3` แล้วหน้าสุดท้าย `3 / 3` อยู่ขวา; #107 แนวตั้ง → อัตราส่วน 0.707 ตรงต้นฉบับ; mobile 390px → หน้าละหน้าเต็มความกว้าง ไม่มี scroll แนวนอน
- 🧪 **`tests/phase12-test.sh` ผ่าน 148/148** (API+ไฟล์ที่เสิร์ฟ 49 + reader 61 + PDF 25 + ภาพ 13) — harness ใหม่ `tests/harness/phase12/reader-check.js` และ `pdf-check.js` ต่อ Chrome ผ่าน CDP (ฉีด rAF shim) พร้อม **แก้ race ของการนำทาง** ให้รอ URL/id ใหม่ก่อนวัดผล; ภาพหลักฐาน `tests/screenshots/phase12/` 13 ภาพ
- ⚠️ **Fullscreen ใน Chrome headless ถูก SKIP** (`TypeError: not granted`) — ทดสอบได้ในเบราว์เซอร์จริงด้วยปุ่ม ⛶ หรือคีย์ `F`
- 📄 อัปเดต `README.md`, `docs/TESTING.md` (รวม **730 รายการตรวจ** = 582 + 148), `docs/USER-GUIDE-STUDENT.md`, `docs/USER-GUIDE-TEACHER.md` และสถานะ Phase 12 ในไฟล์นี้
- 🔒 ไม่ commit `.env`; ไม่เพิ่ม Cloud/บริการเสียเงิน; ไม่เขียนสคริปต์แปลง PDF→EPUB เอง (ใช้สายเดิม)

### 2026-11-12 — PHASE 11 READER UX — เปิดปกก่อนอ่าน + หน้าเล่มกึ่งกลาง (ทุกเล่ม)
- 🛠️ **`public/library/read.html`**: ครอบพื้นที่อ่านด้วย `reader-stage` และเพิ่มฉากเปิดปก `reader-cover` — รูปปกจริง, ชื่อเรื่อง, ปุ่ม «เปิดหนังสือ» และปกสำรองสำหรับเล่มที่ยังไม่มีรูปปก
- 🛠️ **`public/js/pages/reader.js`**:
  - ดึงปกจาก `/api/library/:id/cover` (ทุกเล่ม) แสดงก่อนเนื้อหาเสมอ; ปุ่มจะกดได้เมื่อ EPUB เรนเดอร์พร้อม (ระหว่างนั้นขึ้น "กำลังเตรียมหนังสือ…")
  - เปิดปกได้ทั้งคลิกที่ตัวเล่ม, ปุ่ม, หรือ Enter/Space → ปกหมุนเปิด (3D) แล้วเข้าสู่หน้าแรก; รองรับ `prefers-reduced-motion`
  - เพิ่ม `centerPage()` วัดความกว้างจริงของ `body` ใน iframe แล้วเลื่อน `html` ด้วย `margin-left` ให้หน้า Fixed Layout อยู่กึ่งกลางพอดี — เรียกซ้ำทุก `rendered`, `resized`, resize หน้าต่าง และตอนเปิดปก (EPUB reflow ที่เต็มความกว้างจะข้ามอัตโนมัติ)
  - กันคีย์ลูกศรไม่ให้พลิกหน้าก่อนเปิดปก และไม่ให้กดเปิดซ้ำระหว่างแอนิเมชัน
- 🛠️ **`public/css/pages.css`**: สไตล์ฉากเปิดปก (ปก 3D + สันหนังสือ + เงา + ท่าหมุนเปิด), ปรับขนาดสำหรับมือถือ 390px, รองรับ reduced motion
- ✅ **ทดสอบกับเล่มจริง 5 เล่ม (103/106/108/109/113)**: ปกโหลดขึ้นทุกเล่ม, หน้าเล่มกึ่งกลางช่องว่างซ้าย-ขวาเท่ากัน (desktop 1440px) และกึ่งกลางบนมือถือ 390px, พลิกหน้าแล้วยังกึ่งกลาง
- 🧪 **`tests/phase11-reader-test.sh` ผ่าน 45/45** — ตรวจ HTML/JS/CSS ที่เสิร์ฟจริง + ขับ Chrome จริงผ่าน CDP (ฉีด rAF shim) วัดตำแหน่งหน้า ±2px และคลิกเปิดปก; ภาพหลักฐาน `tests/screenshots/phase11/`
- 📄 อัปเดต `README.md`, `docs/TESTING.md` (รวม **582 รายการตรวจ** = 537 + 45), `docs/USER-GUIDE-STUDENT.md` และสถานะ Phase 11 ในไฟล์นี้
- ⚠️ ไม่แก้ backend/ฐานข้อมูล — ตัวอ่านยังใช้ไฟล์ EPUB ที่ระบบแปลงไว้ (Fixed Layout จาก pdf2htmlEX) เหมือนเดิม

### 2026-11-12 — PHASE 10 แก้ปัญหาการทำ E-Book — งานแปลงค้างกู้ได้ + สั่งแปลงใหม่ได้จริง
- 🔎 **สาเหตุจากข้อมูลจริง (ไม่ใช่การเดา)**: งานแปลงที่ผู้ใช้เห็นค้างสถานะ "กำลังแปลง" คือ `conversions #205` (ผลงาน #106) — คิวแปลงอยู่ในหน่วยความจำ พอเซิร์ฟเวอร์หยุด/รีสตาร์ต งานที่ `status='processing'` จะค้างตลอดไป และผลงานค้างที่ `converting` ทำให้ **กดสั่งแปลงใหม่ไม่ได้** เพราะ API retry รับเฉพาะงาน `failed`; seed เดิมก็มีงานค้างนี้อยู่จริง
- ✅ **ทดสอบสมรรถนะจริงก่อนแก้**: PDF สแกน 36 หน้า (สร้างจาก `tests/fixtures/thai-scanned.pdf` ซ้ำ 6 รอบ, ไม่มีชั้นข้อความ) → OCRmyPDF + pdf2epubEX + EPUBCheck สำเร็จใน **36 วินาที** (EPUBCheck 0 errors/0 warnings, EPUB ~1.7 MB) — ยืนยันว่าสายการแปลงไม่ได้พัง ปัญหาคือสถานะค้าง/กู้ไม่ได้
- 🛠️ **`server/services/conversion-runner.service.js`**: เพิ่ม `recoverInterruptedJobs()` — ปิดงาน `processing` ทั้งหมดเป็น `failed` พร้อมเหตุผล "เซิร์ฟเวอร์หยุดหรือรีสตาร์ตระหว่างแปลงไฟล์", เปลี่ยนผลงาน `approved/converting` เป็น `convert_failed`, บันทึก audit log, ล้าง container `ebook-conv-*` + โฟลเดอร์ `storage/temp/conv-*` ที่ค้าง (idempotent — เรียกซ้ำไม่ทำอะไร)
- 🛠️ **`server/app.js`**: เรียกกู้งานอัตโนมัติทุกครั้งที่บูต ก่อนเปิดรับคำขอ + log จำนวนงานที่กู้
- 🛠️ **`seed/001-demo.sql`**: ลบสถานะค้างจงใจ — ผลงาน #106 เป็น `convert_failed` + งานแปลง #205 เป็น `failed` (สาเหตุจำลองหน่วยความจำไม่พอ) และปรับข้อความ #108 จาก OPF-015 (ความหมายผิด) เป็น RSC-005 ที่สมจริง; งานค้างจากการรีสตาร์ตยังทดสอบได้ด้วยสคริปต์ Phase 10
- ✅ **พิสูจน์ปลายทางจริง**: หลังบูตใหม่ ระบบกู้ #205 → #106 เป็น `convert_failed` → กด retry ผ่าน API อาจารย์ → งาน #211 แปลงสำเร็จ 6 วินาที (EPUBCheck 0/0) → ผลงาน #106 เป็น `published` และมี EPUB+ปกในคลัง
- 🧪 **`tests/phase10-recovery-test.sh` ผ่าน 11/11** — จำลองงานค้าง → กู้ → ตรวจ DB/audit/ล้าง temp → เรียกซ้ำ; ปรับค่าคาดหวังใน `tests/phase5-api-test.sh` และ `tests/phase6-conversion-test.sh` ให้สอดคล้องกับ seed ใหม่ (ไม่มีงานค้างจงใจแล้ว)
- 📄 อัปเดต `README.md`, `docs/TESTING.md` (เพิ่ม Phase 10, รวม **537 รายการตรวจ** = 526 + 11) และสถานะ Phase 10 ในไฟล์นี้

### 2026-11-11 — PHASE 9 เสร็จสมบูรณ์ (DOCUMENTATION) — เอกสารส่งมอบครบ 6 ไฟล์
- ✅ **README.md** — ภาพรวมโครงการ ฟีเจอร์หลัก สถาปัตยกรรม (เบราว์เซอร์ → Express → PostgreSQL + สายการแปลง 5 เครื่องมือ) ตารางเทคโนโลยี โครงสร้างโฟลเดอร์ quick start บัญชีทดสอบ ตารางผลทดสอบ และสารบัญเอกสาร
- ✅ **docs/INSTALL.md** — คู่มือติดตั้งจริง 6 ขั้น: แพ็กเกจระบบ → อิมเมจ Podman (postgres/pdf2epubex/OCR ไทย) → สร้าง DB แบบ least privilege → `npm install` + `.env` → `migrate` + `seed` → `npm start`; พร้อมการใช้งานประจำวัน วิธีตรวจสายการแปลง และตารางแก้ปัญหา 9 อาการ
- ✅ **docs/USER-GUIDE-STUDENT.md** — เข้าสู่ระบบ/บังคับเปลี่ยนรหัสครั้งแรก, เมนู 4 หน้า, ฟอร์มส่งผลงาน (สมาชิกหลายคน/ขนาด 100MB/ชื่อไฟล์ไทย), วงจร 6 สถานะ, ส่งไฟล์แก้ไขใหม่, ค้นหา-อ่านออนไลน์-ดาวน์โหลด EPUB
- ✅ **docs/USER-GUIDE-TEACHER.md** — ขอบเขตแผนก + สิทธิ์ข้ามแผนก, เมนู 5 หน้า, ตรวจผลงาน (โมดัลดู PDF + สัญลักษณ์มี/ไม่มีชั้นข้อความ), อนุมัติ/ส่งกลับพร้อมเหตุผลบังคับ, จัดการนักศึกษา, สั่งแปลง 5 ขั้น + ประวัติ/retry, คลังของกลุ่ม
- ✅ **docs/USER-GUIDE-ADMIN.md** — ครบ 7 หน้า: หน่วยงาน 3 ระดับ (คณะ/สาขา/แผนก) + ต้นไม้/สมาชิก, บัญชีอาจารย์ (สุ่มรหัส/มอบหมายแผนก/รีเซ็ต/ปิดบัญชี), สิทธิ์ข้ามแผนก View-Review + เหตุผลบังคับ, storage (orphan/SHA-256/ลบ), audit logs (กรอง + CSV UTF-8 BOM), สำรอง-กู้คืน (พิมพ์คำว่า "กู้คืน" ยืนยัน, ต้องมี pg_dump) + ตารางงานประจำ
- ✅ **docs/TESTING.md** — ตารางผลทุก Phase รวม **526 รายการตรวจ** (64+33+171+71+47+83+57; ต่อมา Phase 10 เพิ่มเป็น **537**), สภาพแวดล้อมจริง (Fedora/Node 22.23.1/Podman 6.1.3/PostgreSQL 18.6/Chrome headless/OpenJDK 25), วิธีรันซ้ำแต่ละสคริปต์พร้อมเงื่อนไข, known quirks (headless ไม่ยิง rAF, E2E ข้าม backup จริง, E2E รีเซ็ต DB + `OWNER ebook_app` เฉพาะทดสอบ, rate limit ท้าย phase5, phase3/4 ไม่มีสคริปต์ใน repo), โครงสร้าง `tests/` และวิธีแก้ปัญหา
- 🐛 **แก้ข้อมูลผิด/ลิงก์ค้าง 2 จุด**: `README.md` ตัวเลขรวม 466 → **526** (นับจากผลจริงซ้ำแล้ว); `public/admin/backup.html` อ้าง `docs/admin-guide.md` ที่ไม่มีอยู่จริง → **`docs/USER-GUIDE-ADMIN.md`**
- 📌 เอกสารทุกไฟล์เขียนจากโค้ด/HTML/JS/ผลทดสอบจริง (เก็บรายละเอียด UI ด้วย grep ก่อนเขียน) — ไม่คาดเดาปุ่ม/ฟอร์ม
- ⚠️ ยังไม่เติม "ตรวจรับผ่านแล้ว" ในตาราง Phase 8/9 — รอผู้ใช้ตรวจรับตามธรรมเนียม

### 2026-11-11 — PHASE 8 เสร็จสมบูรณ์ (INTEGRATION & TESTING) — ทดสอบจริงผ่าน E2E 83/83 + Browser 57/57
- ✅ **ส่วน A: ทดสอบ E2E ครบวงจรผ่าน 83/83 (PASS ทั้งหมด)** — หลักฐาน: `tests/phase8-e2e-test-results.txt` (สคริปต์ `tests/phase8-e2e-test.sh` — **รีเซ็ตสภาพแวดล้อมเองทุกครั้ง**: ล้าง DB → migrate+seed → ลบไฟล์ id≥113 ใน storage → เริ่มเซิร์ฟเวอร์ใหม่ผ่าน `systemd-run --user --unit=ebook-e2e-server`, log `/tmp/opencode/phase8-server.log`):
  - เวิร์กโฟลว์เต็มเส้นทางด้วย API จริง: นักศึกษาส่ง #113 (PDF จริง ชื่อไฟล์ไทย) → อาจารย์ส่งกลับพร้อมเหตุผล → นักศึกษาแก้ไขรอบ 2 → อาจารย์อนุมัติ → สั่งแปลง PDF→EPUB จริง 5 ขั้น (poll รอจนจบ ไม่ใช้ sleep ตายตัว) → **EPUBCheck 0 fatal/0 error** → เผยแพร่อัตโนมัติ + สกัดปก → คลังสาธารณะ 5 เล่ม
  - พฤติกรรมตามสเปก: อ่านออนไลน์ inline **ไม่นับยอดดาวน์โหลด** / ดาวน์โหลดจริง +1 / ค้นหา-ตัวกรองเจอเล่มใหม่ / แดชบอร์ดสถิติทุกบทบาทอัปเดต / ปูมการใช้งานบันทึกครบทุก action / งานแปลงที่ล้มเหลว retry ได้
  - สำรองข้อมูล: ตรวจ graceful degradation — เครื่องไม่มี pg_dump → 400 + ข้อความไทยแนะนำติดตั้ง postgresql-client (การสำรอง/กู้คืนจริง pg_dump/pg_restore พิสูจน์แล้ว phase5 ผ่าน 171/171 — ถ้าจะทดสอบจริงบนเครื่องนี้: `sudo dnf install -y postgresql`)
- ✅ **ส่วน B+C: ทดสอบเบราว์เซอร์จริง (Chrome headless) ผ่าน 57/57** — หลักฐาน: `tests/phase8-browser-test-results.txt` (สคริปต์ `tests/phase8-browser-test.sh`) + ภาพหลักฐาน 10 ไฟล์ `tests/screenshots/phase8/` (desktop 6 + mobile 390px 4):
  - dump DOM ทุกหน้า×บทบาทเจ้าของงาน ใช้ข้อมูลจริงจาก backend (เล่ม #113 จาก E2E โผล่ครบ: คลัง/รายละเอียด/คลังกลุ่ม/แดชบอร์ด/หน้าแปลง/ผลงานของฉัน) + คุมสิทธิ์ข้ามบทบาท (นักศึกษาเปิดหน้าแอดมิน → แผง "ไม่มีสิทธิ์เข้าถึงหน้านี้" คง session ไว้)
  - **responsive มือถือ 390px ครบ 20 หน้า ไม่มีแถบเลื่อนแนวนอนทั้งหน้า** (4 สาธารณะ + 4 นักศึกษา + 5 อาจารย์ + 7 แอดมิน) — วัด scrollWidth จริงผ่าน iframe same-origin
  - harness login (`__bridge8` — จำเป็นเพราะ session cookie ไม่ persist ข้าม Chrome run + CSP บล็อก inline) / ตัววัด responsive (`__resp8`) เก็บถาวรที่ **`tests/harness/phase8/`** — สคริปต์คัดลอกเข้า `public/` ชั่วคราวระหว่างรันและ**ลบออกอัตโนมัติเมื่อจบ (exit ทุกกรณี ผ่าน trap)** → webroot สะอาดตอนไม่ได้ทดสอบ
- 🐛 **บั๊กจริงที่พบระหว่างทดสอบและแก้แล้ว (2 จุด — ตรวจพบจากการรันจริง ไม่ใช่คาดเดา)**:
  1. **ตารางล้นแนวนอนบนมือถือ 7 หน้า** (student/dashboard 581px, teacher/dashboard 596px, teacher/review 604px, teacher/conversions 695px, admin/dashboard 784px, admin/audit-logs 484px, admin/backup 532px เทียบ viewport 390px) — สาเหตุ: `th` เป็น nowrap + คอลัมน์เยอะแต่ไม่มีที่เลื่อน → แก้ด้วย **wrapper `<div class="table-scroll">`** (rule ใหม่ใน `tables.css`: `overflow-x: auto`) ครอบ `.data-table` **ทั้ง 18 จุดใน 14 ไฟล์ HTML** — เลือกวิธีนี้แทน `display:block` บน table เพราะรักษา table semantics ให้ screen reader และทำงานทุกความกว้าง (ตรวจซ้ำ: ตารางคงความกว้างเนื้อหาจริง 611-772px เห็นครบทุกแถว เลื่อนภายใน wrapper ได้)
  2. **ตัวกรองกิจกรรมหน้าบันทึกการใช้งานใช้รหัสผิด** — dropdown เดิม `value="book_download"` แต่ backend บันทึก action `download` → กรอง "ดาวน์โหลด" ได้ **0 แถวเสมอ** (ยืนยันผ่าน API: book_download=0, download=2) → แก้เป็น `download` + label ตรง ACTION_LABELS ของ backend + เติม action ที่หาย (password_reset, storage_scan, storage_clean, storage_verify)
- 🧪 วิธีทดสอบซ้ำ: เซิร์ฟเวอร์ native เปิด → `./tests/phase8-e2e-test.sh | tee tests/phase8-e2e-test-results.txt` (รีเซ็ตทุกอย่างเอง รันซ้ำได้ไม่จำกัด) → ตามด้วย `./tests/phase8-browser-test.sh | tee tests/phase8-browser-test-results.txt` (ต้องรันหลัง E2E เพราะอ้างเล่ม #113 และสถิติ post-E2E)
- ⚠️ ข้อจำกัด/known quirk: (1) Chrome headless ไม่ยิง requestAnimationFrame → หน้า read.html ตรวจได้แค่ชื่อเรื่องจาก API + กล่องข้อผิดพลาดยังซ่อน — ในเบราว์เซอร์จริงแสดงหน้าหนังสือปกติ (พิสูจน์ด้วย Calibre แล้วใน phase7) (2) E2E ข้ามการสำรองข้อมูลจริงตามที่เจ้าของโครงการเลือก (เครื่องไม่มี pg_dump — ดูข้างบน)

### 2026-11-11 — PHASE 7 เสร็จสมบูรณ์ (E-BOOK LIBRARY เต็มรูปแบบ) — ทดสอบจริงผ่าน 47/47 + Calibre + Chrome headless
- ✅ **ทดสอบจริงผ่าน 47/47 (PASS ทั้งหมด)** — หลักฐาน: `tests/phase7-library-test-results.txt` (สคริปต์ `tests/phase7-library-test.sh`) + ภาพหลักฐาน `tests/screenshots/phase7/` (ชั้นหนังสือปกจริง / หน้ารายละเอียด / ตัวอ่านเรนเดอร์เนื้อหาจริง)
- ✅ **ปกหนังสือจริงจาก EPUB (ทุกเล่ม)**:
  - `server/file-utils.js` เพิ่ม `extractEpubCover()` — spawn `unzip -o <epub> OEBPS/cover.png -d <tmp>` (argument array ไม่ผ่าน shell ตามกฎ) แล้ว copy เป็น `storage/covers/<workId>.png` — สำเร็จทุกเล่มที่สกัด (7/7)
  - ตัวแปลง Phase 6 (`conversion-runner.service.js`) **สกัดปกอัตโนมัติทุกงานที่เผยแพร่** (ไม่ fatal ถ้าไม่มีปก — บันทึก log line ในปูมงานแปลง)
  - `npm run covers` (`server/scripts/extract-covers.js`) สกัดย้อนหลังให้เล่มที่เผยแพร่ก่อน Phase 7 (seed 101/102/107/109 + Phase 6 #113-115) — idempotent (มีปกแล้วข้าม)
  - API ใหม่ `GET /api/library/:id/cover` — เฉพาะเล่ม published + มีไฟล์ → 200 image/png **inline + cache ได้ (public, max-age=3600)**, ไม่งั้น 404; `hasCover` เพิ่มใน list/detail ทุกชั้นข้อมูล
  - Frontend: `UI.insertCoverImg()` (ui.js) แทรก `<img class="book-cover-img">` ในการ์ดหนังสือ **ทุกหน้าที่ใช้ fillBookCard** (ชั้นหนังสือ + คลังกลุ่มเรียนอาจารย์) + ปกใหญ่หน้ารายละเอียด + related — โหลดพลาด = fallback ปกกรมท่าเดิม (onerror), ปีการศึกษา/ป้ายสถานะลอยเหนือรูป (z-index)
- ✅ **ข้อมูลเล่มเสริม** (มีอยู่ใน DB แล้ว แค่ frontend ไม่เคยแสดง): หน้ารายละเอียดเพิ่มแถว ขนาดไฟล์ E-Book / จำนวนหน้า / วันที่เผยแพร่ / ยอดดาวน์โหลด (book.html + book.js)
- ✅ **ตัวอ่าน E-Book ในเบราว์เซอร์ด้วย epub.js (self-host ไม่ใช้ CDN)**:
  - ไฟล์ `public/js/vendor/epub.min.js` (epub.js 0.3.93, 224KB) + `jszip.min.js` (3.10.1, 98KB — epub.js ต้องการ global JSZip) — โหลดจากเซิร์ฟเวอร์ตัวเอง
  - หน้าใหม่ `public/library/read.html` + `public/js/pages/reader.js` (Vanilla JS): fetch `/api/library/:id/epub?inline=1` เป็น arrayBuffer → `ePub(buf)` → `renderTo` FXL พลิกทีละหน้า (`spread: none`) — ปุ่มก่อนหน้า/ถัดไป + คีย์ลูกศร ←/→ + ตัวชี้หน้า `X / N` (จาก `relocated` + `spineItems`), ปุ่มกลับไปรายละเอียด, ข้อความสถานะกำลังโหลด/ผิดพลาดภาษาไทย
  - ปุ่ม "อ่านออนไลน์" ใน book.html เดิมโหมดจำลอง (โหลด EPUB เหมือนดาวน์โหลด) → ตอนนี้ลิงก์จริงไป `/library/read.html?id=<id>`
  - **โหมด inline ไม่นับยอดดาวน์โหลด**: `GET /api/library/:id/epub?inline=1` ส่ง Content-Disposition inline และข้าม recordDownload (ทดสอบยืนยัน: อ่านออนไลน์จำนวนครั้งคงเดิม, ดาวน์โหลดจริงเพิ่ม 1)
  - CSP เพิ่ม `blob:` ที่ img-src/font-src/style-src (epub.js สร้าง blob URL จาก JSZip สำหรับ stylesheet/รูป/ฟอนต์ในเนื้อหา) — frame-src มี blob: อยู่แล้ว
- ✅ **หลักฐานเรนเดอร์จริง (Chrome headless)**: หน้าชั้นหนังสือแสดงปกจริง 7/7 เล่ม (DOM `book-cover-img` ครบ + โหลดสำเร็จ), หน้ารายละเอียดแสดงปกใหญ่ + related มีปก + แถวข้อมูลเสริมเต็ม (3.0 MB / 48 หน้า / 21 ม.ค. 2569 / 34 ครั้ง), ตัวอ่านเรนเดอร์ iframe เนื้อหาไทยจริง (styleSheets 2 ชุด 95 rules + รูปโหลด + ข้อความ "โครงงานทดสอบระบบแปลง E-Book…" มองเห็นเป็นพิกเซลข้อความจริง)
  - ⚠️ ข้อจำกัดเครื่องมือ: epub.js ใช้ requestAnimationFrame เป็น tick ของ Queue ภายใน → **Chrome headless dump-dom/screenshot ไม่ยิง rAF ทำให้เห็นว่าค้าง แต่เบราว์เซอร์ปกติทำงานปกติ** — พิสูจน์ด้วยหน้า debug ชั่วคราว (shim rAF→setTimeout) แล้วเรนเดอร์ครบทุกขั้น; หน้า debug ลบออกก่อน commit แล้ว
- ✅ **Calibre ติดตั้งและทดสอบผ่าน (9.17)**: `ebook-viewer` เปิดไฟล์ `storage/epub/113.epub` จริงบนจอ (รันผ่าน DISPLAY=:0 ไม่มี error) + `ebook-convert` อ่านเนื้อหาไทยออกมาได้จริง (exit 0) — ยืนยัน EPUB เปิดอ่านในโปรแกรม E-Book Reader มาตรฐานได้
- 🧪 วิธีทดสอบซ้ำ (สคริปต์ไม่แก้ข้อมูลถาวร — ดาวน์โหลด +1 ต่อเล่มทดสอบ ถือเป็นพฤติกรรมปกติ): เซิร์ฟเวอร์เปิด → `./tests/phase7-library-test.sh | tee tests/phase7-library-test-results.txt` (ถ้า seed ใหม่: รัน `npm run covers` ก่อนเพื่อสกัดปกเล่ม seed)

### 2026-11-11 — PHASE 6 เสร็จสมบูรณ์ (ระบบแปลง PDF → EPUB จริง) — ทดสอบจริงผ่าน 71/71
- ✅ **ทดสอบจริงผ่าน 71/71 (PASS ทั้งหมด)** — หลักฐาน: `tests/phase6-conversion-test-results.txt` (สคริปต์ `tests/phase6-conversion-test.sh`) — แปลงไฟล์จริง 4 สาย: ไทยทั่วไป (ไม่ OCR) / สแกนไม่มีชั้นข้อความ (OCR) / ตาราง+รูปภาพ / ปฏิเสธ PDF 1 หน้า
- ✅ **ใช้โปรแกรมสำเร็จรูปเท่านั้นตลอดสาย** (ตามข้อกำหนด — ไม่มีสคริปต์แปลงที่เขียนเอง):
  1. **ตรวจ PDF ก่อนแปลง** (native poppler-utils): `pdfinfo` จำนวนหน้า + `pdftotext` ตรวจชั้นข้อความ → PDF 1 หน้าถูกปฏิเสธ 400 "ไม่สามารถแปลงเป็น E-Book ได้ (ต้องมีอย่างน้อย 2 หน้า)" (ข้อจำกัด pdf2epubEX จาก Phase 0) โดย work ยัง approved
  2. **OCRmyPDF** ผ่าน Podman อิมเมจ `localhost/ebook-ocrmypdf-tha:latest` (สร้างจาก Containerfile `tools/containers/ocrmypdf-tha/` — OCRmyPDF 17.14.1 + Tesseract 5.5.0 + ภาษาไทย เพราะอิมเมจทางการไม่มี tha) — ใช้เมื่อไม่มีชั้นข้อความ: `--force-ocr --language tha+eng` (จำเป็น เพราะ PDF จาก Chrome เป็น Tagged PDF แม้ไม่มีข้อความ)
  3. **pdf2epubEX** ผ่าน Podman (`docker.io/dodeeric/pdf2epubex`): ขับเคลื่อนแบบ non-interactive ผ่าน stdin 10 บรรทัด (n/png/150/title/author/publisher/year/th/identifier/tags) — ค่าที่เป็น XML escape ก่อนส่ง; volume mount ใช้ `:Z` (SELinux); ผลลัพธ์ EPUB 3 Fixed Layout (ภาพ png 150dpi + ข้อความเป็น text layer จริง + ฟอนต์ไทย woff ฝังในไฟล์)
  4. **EPUBCheck 5.4.0** (native Java): `--json` แล้ว parse `messages[].severity` — ผ่านเมื่อ fatal+errors=0 (บันทึก warnings ได้) — ผลจริงทุกงาน 0/0
  5. **เผยแพร่อัตโนมัติ**: บันทึกไฟล์ `storage/epub/<workId>.epub` (original_name `<workId>.epub`, dc:identifier `ebook-library-<workId>`) + ตาราง files/conversions + `works.status = published` → ปรากฏในคลังสาธารณะทันที ดาวน์โหลดได้
- ✅ **โค้ดใหม่หลัก 1 ไฟล์**: `server/services/conversion-runner.service.js` — คิวแปลงเบื้องหลัง (concurrency 1), `runCommand` เรียก **spawn แบบ argument array ไม่มี shell** (กัน Command Injection), อัปเดต steps_done/progress/log_text ลงตาราง conversions ตลอดสาย, temp dir ต่องาน (ล้างเสมอ แม้ล้มเหลว), markFailed บันทึก error_message ตาม constraint
- ✅ ปรับ `server/services/conversions.service.js` — startConversion ตรวจ PDF จริง (pages/has_text_layer บันทึกลง files) + enqueue; list เพิ่ม `progress`; detail เพิ่ม `stepsDone`/`progress` (เพื่อ UI แสดงความคืบหน้า)
- ✅ **Frontend แก้ 1 ไฟล์ + 1 หน้า**: `public/js/pages/teacher-conversions.js` — watch() รีเฟรชตาราง**ตลอดช่วงกำลังแปลง** (เดิม refresh ครั้งเดียวแล้วค้าง) + รีเฟรชรอบสุดท้ายเมื่องานจบ + โมดัลรายละเอียดที่เปิดดูอยู่อัปเดตปูมสด; ตาราง/โมดัลแสดง `progress %` ระหว่างแปลง; `public/teacher/conversions.html` เพิ่มช่อง "ความคืบหน้า" ในโมดัล
- ✅ **ไฟล์ทดสอบสร้างด้วยเครื่องมือสำเร็จรูป** `tests/fixtures/make-phase6-fixtures.sh` (Chrome headless print-to-pdf + pdftoppm + magick rasterize): `thai-normal.pdf` (3 หน้า มี text layer), `thai-tables-images.pdf` (3 หน้า), `thai-scanned.pdf` (ภาพล้วน ไม่มี text layer → บังคับเส้นทาง OCR), `one-page.pdf` (ทดสอบปฏิเสธ)
- ✅ ผลการแปลงจริง (ตัวอย่างจากการทดสอบ): ไทยทั่วไป 3 หน้า ~6 วิ (~93KB), สแกน 6 หน้า OCR ~11 วิ (~402KB), EPUBCheck 0 errors 0 warnings ทุกเล่ม, ข้อความไทยที่ OCR ได้ฝังในไฟล์จริง (ค้นหาได้), ฟอนต์ไทย woff ครบ, metadata ไทยถูกต้อง (dc:title/creator/language=th)
- 🔧 **สภาพแวดล้อมเปลี่ยนจาก Phase 5**:
  - เซิร์ฟเวอร์รัน **native** (`npm start`) แทน container `ebook-server` เดิม — เพราะต้อง spawn podman/เครื่องมือ native; ลบ container ebook-server ทิ้งแล้ว
  - `ebook-pg` สร้างใหม่: volume `ebook-pg-data`, เครือข่าย `ebook-test`, **publish 127.0.0.1:5432:5432** — `.env` ใช้ `DB_HOST=127.0.0.1`, `OCR_MODE=podman`
  - อิมเมจ OCR: `podman build -t localhost/ebook-ocrmypdf-tha:latest tools/containers/ocrmypdf-tha/` (สร้างครั้งเดียว)
  - เครื่องมือ native ที่ใช้: node 22.23.1, poppler-utils (pdfinfo/pdftotext), Java (EPUBCheck), Google Chrome (fixtures) — ไม่มี ocrmypdf/tesseract/calibre native (ใช้ Podman แทน)
- 🧪 วิธีทดสอบซ้ำ (สคริปต์แก้ข้อมูลจริง ต้องล้างก่อนทุกครั้ง): หยุดเซิร์ฟเวอร์ → ลบ `storage/epub/{113..116}.epub` + `storage/originals/{113..116}-r1.pdf` → DROP/CREATE DATABASE → `npm run migrate && npm run seed` → `npm start` (ล้าง rate limit) → `./tests/phase6-conversion-test.sh | tee tests/phase6-conversion-test-results.txt`
- 📌 หมายเหตุพฤติกรรมตามสัญญา demo-data.js: DB enum conversion_status มีแค่ pending/processing/success/failed — ระหว่างแปลงใช้ status=processing + progress/log แทน (ไม่มีสถานะ 'ocr'/'queued' แยก); **Phase 10 เปลี่ยนแนวทางแล้ว**: ไม่มีงานค้างจงใจใน seed และเพิ่ม startup-recovery งาน `processing` ที่ค้างตอนบูตเป็น `failed` เพื่อให้สั่งแปลงใหม่ได้ (ดูบันทึก Phase 10 ด้านบน)
- ⚠️ Calibre ยังไม่ติดตั้ง (ไว้ใช้เปิดอ่าน EPUB ใน Phase 7 — ไม่ใช่ขั้นตอนของ pipeline แปลง)

### 2026-11-10 — PHASE 5 เสร็จสมบูรณ์ (BACKEND NODE.JS + EXPRESS) — ทดสอบจริงผ่าน 171/171
- ✅ **ทดสอบจริงผ่าน 171/171 (PASS ทั้งหมด)** — หลักฐาน: `tests/phase5-api-test-results.txt` (สคริปต์ `tests/phase5-api-test.sh`) รันบน Podman: `ebook-pg` (postgres:18-alpine) + `ebook-server` (node:22-alpine) เครือข่าย `ebook-test`
- ✅ โครงสร้างแบ็กเอนด์ 23 ไฟล์ (~3,470 บรรทัด, CommonJS):
  - `server/app.js` — Express + helmet(CSP เปิด data:/blob: เฉพาะรูป/iframe พรีวิว) + session เก็บ PostgreSQL (connect-pg-simple ตาราง sessions) + rate limit ทั้ง /api (300/15น.) + เข้มหน้า login (20 ครั้งพลาด/15น. skipSuccess) + static + 404 JSON/HTML
  - `server/config.js` / `db.js` / `api-error.js` / `file-utils.js` (Content-Disposition ชื่อไฟล์ไทย RFC 5987)
  - `server/middleware/auth.js` — loadUser ดึงข้อมูลสดทุกคำขอ (ระงับบัญชีมีผลทันที), requireLogin/requireRole/gateMustChangePassword, deptIds: admin=null(ทุกแผนก) / teacher=ดูแล+grant view / student=แผนกตน
  - `server/middleware/errors.js` — asyncWrap + errorHandler ตอบ JSON ไทยทุกกรณี
  - `server/routes/` — auth, public(คลัง/ค้นหา/ดาวน์โหลด PDF+EPUB), student(ส่ง/แก้ไข multipart จริง), teacher(คิวตรวจ/ตรวจ/นักศึกษา/แปลง), admin(แดชบอร์ด/หน่วยงาน/บัญชี/สิทธิ์/storage/บันทึก/สำรอง)
  - `server/services/` — works(คลัง/ส่ง/ตรวจ/แดชบอร์ด), users, conversions, departments, grants, storage(สแกน/ลบ/ตรวจ SHA-256), backups(pg_dump/pg_restore จริง Custom Format + tar), logs, audit
  - `server/scripts/migrate.js` + `seed.js` — `npm run migrate` / `npm run seed` (อ่าน migrations/001–006 + seed/001 ตามลำดับ, ใช้บัญชี ADMIN_DB_* จาก .env)
- ✅ **ผลทดสอบจริง 8 หมวด (171 รายการ)**:
  1. ระบบ/ล็อกอิน/เซสชัน (21) — login สำเร็จ/ผิด(400 ไทย)/ไม่มีบัญชี(ข้อความเดียวกัน กันสำรวจบัญชี), cookie HttpOnly, mustChangePassword gate 403, กฎรหัสผ่าน 8+/ตัวพิมพ์ใหญ่/เลข, รหัสเก่าใช้ไม่ได้หลังเปลี่ยน, logout
  2. คลังสาธารณะ (10) — 4 เล่ม published, ตัวกรองแผนก/ปี/ชนิด, ค้นหาคำไทย ILIKE, รายละเอียดเล่ม, 404 ไทย
  3. นักศึกษาอัปโหลด PDF จริง multipart (25) — สร้าง #113 + sha256 ตรงไฟล์จริง, ชื่อไฟล์ไทยไม่เพี้ยน, ตรวจ %PDF, ไฟล์เกิน 50MB→400, สมาชิกหลายคน (FormData array), ส่งแก้รอบ 2 หลังถูกส่งกลับ
  4. อาจารย์ (35) — คิวตรวจ 4 (submitted 3 + returned 1), ส่งกลับ→แก้ไขรอบ 2→อนุมัติ #104, ดู PDF ต้นฉบับ, จัดการนักศึกษา (สร้าง/รีเซ็ตรหัส/ปิด-เปิดใช้งาน), ค้นหาชื่อไทย
  5. การแปลง E-Book (17) — สั่งแปลง #104 → processing + neededOcr, steps_done/progress บันทึก DB จริง, ปูมงานแปลงไทย, ประวัติ/ตัวกรอง, retry เฉพาะงานล้มเหลว
  6. สิทธิ์ข้ามบทบาท/404/ความปลอดภัย (18) — นักศึกษาเข้าหน้าอาจารย์→403, อาจารย์ต่างแผนกสั่งแปลง/ดู PDF→403 ไทย, นักศึกษาคนอื่นแก้ผลงาน→403, หัว header ปลอดภัย (helmet/cookie/x-powered-by)
  7. ผู้ดูแลระบบ (42) — แดชบอร์ด (13 ผลงาน/9 นักศึกษา/14 บัญชี), หน่วยงาน+sequence id อัตโนมัติ, สร้างอาจารย์+ปรับแผนกดูแล (เซสชันเดิมเห็นทันที), สิทธิ์ข้ามแผนกให้/เพิกถอน (+1/-1 ผลงานที่เห็น), storage (PDF 16/EPUB 4/สรุปรายแผนก 5), สแกน+ลบไฟล์ orphan จริง, ตรวจ SHA-256 (แก้ไฟล์→checksum ไม่ตรง→คืนไฟล์ผ่าน), บันทึกการใช้+กรอง login_failed, **สำรองข้อมูลจริง pg_dump + กู้คืนจริง pg_restore** (คลัง 4 เล่ม + #113 อยู่ครบหลังกู้คืน)
  8. Rate limit ล็อกอิน (2) — พลาด ~20 ครั้ง → 429 ข้อความไทย
- 🐛 **บั๊กโค้ดจริงที่พบระหว่างทดสอบและแก้แล้ว (4 จุด — ตรวจพบจากการรันจริง ไม่ใช่คาดเดา)**:
  1. **500 ที่ /api/teacher/dashboard** — `works.service.js` import `toPublicUser` จาก `./users.service` ซึ่งไม่ได้ export → แก้ import จาก `../middleware/auth` ตรง ๆ
  2. **ชื่อไฟล์ไทยใน multipart เพี้ยน (mojibake)** — multer 1.4.5 ใช้ busboy ที่ถอดรหัสพารามิเตอร์เป็น latin1 → **อัปเกรด multer 2.5.0** (API เดิม) + ตั้ง `defParamCharset: 'utf8'` ใน `routes/student.js`
  3. **ช่องโหว่สิทธิ์** — `/api/teacher/{dashboard,group-library,works/:id,works/:id/pdf}` เดิมใช้ `requireLogin` → นักศึกษาเรียกดูคิวตรวจ/คลังกลุ่ม/PDF ของอาจารย์ได้ → แก้เป็น `requireRole('teacher')` ทั้ง 4 route
  4. `audit addLog(executor)` รับ executor เป็น `query`/pool/client ได้ทั้งหมด + `insertPdfFile` ย้ายไฟล์ temp→originals `<workId>-r<round>.pdf` + คำนวณ sha256 ในธุรกรรมเดียวกับ INSERT (ยกเลิกธุรกรรม = ลบไฟล์กลับ)
- 🎨 **แก้ Frontend 3 ไฟล์ (เท่าที่จำเป็นเพื่อต่อแบ็กเอนด์จริง)**: `public/js/api.js` (เพิ่ม `API.upload`/`API.xhrUpload` พร้อมความคืบหน้า % + ส่ง array ใน FormData ทีละค่า), `public/js/pages/student-submit.js`, `public/js/pages/student-my-works.js` (เปลี่ยนจากโหมดสาธิตไปใช้ upload จริง) — หน้าอื่นใช้ `API.get/post` อยู่แล้วโดยไม่ต้องแก้
- 📄 แก้ `.env.example` — เพิ่มกลุ่ม `ADMIN_DB_*` (บัญชีผู้ดูแล ใช้เฉพาะ migrate/seed/pg_dump/pg_restore) ตามที่ Phase 4 ออกแบบ least-privilege ไว้
- 🧪 วิธีทดสอบซ้ำ (ต้องล้างข้อมูลก่อน เพราะสคริปต์แก้ข้อมูลจริง): ลบ `storage/originals/{113-r1,104-r2}.pdf` + `backups/ebook-backup-*.tar.gz` → DROP/CREATE DATABASE → `npm run migrate && npm run seed` → `podman restart ebook-server` (ล้าง rate limit ใน memory) → `./tests/phase5-api-test.sh | tee tests/phase5-api-test-results.txt`
- 📌 หมายเหตุพฤติกรรมตามสัญญา demo-data.js: ล็อกอินบัญชีถูกระงับ → 400 "บัญชีนี้ถูกระงับการใช้งาน" **ไม่บันทึก login_failed** (โหมดสาธิตเดิมก็เช่นกัน); `/api/teacher/conversions/approved` รวมสถานะ approved/converting/published/convert_failed ของแผนกที่อาจารย์มองเห็น
- ⚠️ node/npm native ยังไม่ติดตั้งบนเครื่อง — ทดสอบ Phase 5 ด้วย Podman (node:22-alpine) เสร็จสมบูรณ์; ติดตั้ง native เมื่อถึงขั้นทดสอบรับ ผู้ใช้รันเอง (คำสั่งอยู่ในบันทึก Phase 4)

### 2026-11-10 — PHASE 4 เสร็จสมบูรณ์ (POSTGRESQL DATABASE)
- ✅ **ทดสอบจริงบน PostgreSQL 18** ผ่าน Podman `postgres:18-alpine` (เวอร์ชันเดียวกับ native ที่จะติดตั้ง — ไฟล์ SQL เดียวกันใช้ได้ทั้งคู่) — หลักฐาน: `tests/phase4-db-test-results.txt`
- ✅ ไฟล์ SQL 7 ไฟล์:
  - `migrations/001_extensions.sql` — pgcrypto (bcrypt `crypt()/gen_salt('bf',10)` ตรวจได้ด้วย bcryptjs ใน Phase 5) + citext (username ไม่สน case)
  - `migrations/002_types.sql` — ENUM 8 ชนิด + ICU collation "thai" (สร้างแบบ graceful ถ้าเซิร์ฟเวอร์ไม่มี ICU)
  - `migrations/003_tables.sql` — 13 ตาราง: departments(โครง 3 ระดับ อ้างตัวเอง), users, teacher_departments, works, work_members, files, work_rounds, reviews, conversions, cross_dept_access, audit_logs, backups, sessions(connect-pg-simple) — IDENTITY, TIMESTAMPTZ, COMMENT, FK, CHECK สอดคล้องสถานะ-วันเวลา
  - `migrations/004_indexes.sql` — ดัชนีทุกจุดค้นหา + partial unique index สิทธิ์ข้ามแผนกที่ยัง active + ดัชนีเรียงภาษาไทย (เฉพาะเมื่อมี collation "thai")
  - `migrations/005_views_functions.sql` — v_published_books / v_department_stats / v_storage_by_department + set_updated_at trigger + fn_dept_path + fn_next_round
  - `migrations/006_grants.sql` — GRANT least-privilege ให้ ebook_app (SELECT/INSERT/UPDATE/DELETE/USAGE/EXECUTE)
  - `seed/001-demo.sql` — ข้อมูลตรง demo-data.js ทุกค่า (9 หน่วยงาน/12 ผู้ใช้/12 ผลงาน/18 สมาชิก/18 ไฟล์/14 รอบ/11 reviews/6 conversions/1 grant/2 backups/16 logs) + `setval()` sync ลำดับทั้ง 10 ตาราง
- ✅ **ผลทดสอบจริง (ทั้งหมด PASS)**:
  - รัน 001→006 + seed จากฐานข้อมูลเปล่า ผ่านทั้งหมด; ตาราง 13 / ข้อมูลตรง seed ทุกตาราง
  - Views คืนค่าตรงโหมดสาธิต: v_published_books=4 เล่ม (101/102/107/109 พร้อมชื่อ EPUB), v_department_stats, v_storage_by_department
  - `fn_dept_path(100)` = 'คณะเทคโนโลยีอุตสาหกรรม > สาขาวิชาเทคโนโลยีสารสนเทศ > แผนกเทคโนโลยีสารสนเทศ'; `fn_next_round(101)`=3
  - รหัสผ่าน `demo1234` ตรวจผ่าน 12/12 บัญชี (bcrypt), รหัสผิดผ่าน 0 บัญชี; login ผ่าน scram-sha-256, รหัสผ่านผิดถูกปฏิเสธ
  - **Constraint ปฏิเสธข้อมูลผิด 20 กรณี** (สถานะ-วันเวลาขัดกัน, ชื่อสั้น, โครงหน่วยงานผิดกฎ, นักศึกษาไม่มีแผนก, username ซ้ำ case-insensitive, ENUM นอกระบบ, FK, สิทธิ์ซ้ำ, รอบซ้ำ, ไฟล์ 0 ไบต์, conversion ผิดกฎ, ปีการศึกษาผิดรูป ฯลฯ) + ข้อมูลถูกกฎเข้าได้ + trigger updated_at ทำงาน + เพิกถอนสิทธิ์แล้วให้ใหม่ได้
  - Collation ไทย ICU: พยัญชนะเรียง ก ข ค...ฮ ถูกต้อง + เรียงสระ/วรรณยุกต์แบบพจนานุกรม (ด่า<ดำ ต่างจาก code-point)
  - **Least privilege ผ่านจริง**: ebook_app ทำ SELECT/INSERT/UPDATE/DELETE/crypt()/sessions ได้ แต่ DROP/TRUNCATE/ALTER/CREATE TABLE ถูกปฏิเสธทั้งหมด
- 🐛 **บั๊กที่พบระหว่างทดสอบและแก้แล้ว (2 จุด)**:
  1. `fn_dept_path`: `ARRAY[]` เปล่า → PG18 ปฏิเสธ "cannot determine type" → แก้เป็น `ARRAY[]::TEXT[]`
  2. **ความปลอดภัยสำคัญ**: ถ้าฐานข้อมูลเป็น `OWNER ebook_app` → ebook_app กลายเป็นเจ้าของ schema public โดยปริยาย (ผ่าน role `pg_database_owner`) และ **DROP ตารางใดก็ได้** (เอกสาร PG: "Only the table owner, the schema owner, and superuser can drop a table") — ทดสอบจริงยืนยันดรอปสำเร็จ → **แก้โดยให้ฐานข้อมูลเป็นของ postgres** แล้ว ebook_app เหลือเฉพาะ DML ตาม GRANT → ทดสอบซ้ำ DROP/TRUNCATE/ALTER/CREATE ถูกปฏิเสธครบ
- ⚠️ แพ็กเกจระบบ native ยังไม่ติดตั้ง (node/npm/psql/ocrmypdf/calibre/qpdf) — **ไม่บล็อก Phase 4** (ทดสอบด้วย Podman เสร็จแล้ว) แต่**บล็อก Phase 5-6**; ผู้ใช้รันเองเมื่อพร้อม:
  ```
  sudo dnf install -y nodejs nodejs-npm postgresql-server postgresql-contrib ocrmypdf tesseract tesseract-langpack-tha tesseract-langpack-eng calibre qpdf
  sudo postgresql-setup --initdb && sudo systemctl enable --now postgresql
  sudo -u postgres psql -c "CREATE ROLE ebook_app WITH LOGIN PASSWORD 'เปลี่ยนรหัสจริง';"
  sudo -u postgres createdb ebook_library        # ⚠️ ห้ามใส่ -O ebook_app (มิฉะนั้นแอปดรอปตารางได้ — ดูบั๊กข้อ 2)
  ```
  จากนั้นรัน migration/seed ด้วย: `psql -U postgres -d ebook_library -f migrations/001_...sql` (ตามลำดับ 001→006) แล้ว `psql -U postgres -d ebook_library -f seed/001-demo.sql` (Phase 5 จะมี `npm run migrate` อัตโนมัติ)
- 📝 เตือนความปลอดภัยใช้งานจริง: เปลี่ยน `DB_PASSWORD` ใน `.env` ให้ตรงรหัสจริงตอนสร้าง role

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
- DB: PostgreSQL 18 (local) — 13 ตารางจริงตาม migrations 003 (รวม files, sessions) + ENUM 8 ชนิด + views/functions
- Auth: express-session + connect-pg-simple + bcryptjs
- แปลงไฟล์: ocrmypdf (tha+eng) → pdf2epubEX (Podman) → EPUBCheck 5.4.0
- ที่เก็บไฟล์: `storage/originals`, `storage/epub`, `storage/temp` — ชื่อไฟล์สุ่มด้วย crypto

## กฎการทำงานที่ต้องจำ
- ทำทีละ Phase ให้เสร็จก่อนข้ามไป Phase ถัดไป และหยุดรายงานทุกจบ Phase
- Phase 1 สร้างเฉพาะ HTML / Phase 2 เฉพาะ CSS / Phase 3 เฉพาะ JS / Phase 4 SQL
- ห้าม Python script เขียนเอง, ห้าม Cloud/Supabase/บริการเสียเงิน
- เรียกโปรแกรมแปลงผ่าน spawn (argument array) ป้องกัน Command Injection
