# ระบบคลังจัดเก็บเล่มโครงงานและงานวิจัยในรูปแบบ E-Book

> E-Book Library System — โครงงานระดับปวส.2 | ปีการศึกษา 2569
> พัฒนาบน Fedora Linux (local development เท่านั้น — ไม่ใช้บริการ Cloud หรือบริการเสียเงินใด ๆ)

ระบบเว็บแอปพลิเคชันสำหรับสถานศึกษา จัดเก็บเล่มโครงงาน/งานวิจัยของนักศึกษาในรูปแบบ **E-Book (EPUB 3)** ครบวงจร ตั้งแต่ส่งผลงาน PDF → อาจารย์ตรวจสอบ → ระบบแปลงไฟล์เป็น EPUB → เผยแพร่ในคลัง → อ่านออนไลน์/ดาวน์โหลด พร้อมการควบคุมสิทธิ์ 3 บทบาท และปูมบันทึกการใช้งานทุกกิจกรรม

## ฟีเจอร์หลัก

- **3 บทบาท + คลังสาธารณะ** — นักศึกษา / อาจารย์ / ผู้ดูแลระบบ และหน้าคลังที่ทุกคนอ่านได้โดยไม่ต้องล็อกอิน
- **ส่งผลงานเป็น PDF จริง** (multipart upload, ตรวจ %PDF, จำกัดขนาด, ชื่อไฟล์ภาษาไทยไม่เพี้ยน) + ระบบส่งแก้ไขหลายรอบพร้อมความคิดเห็นของอาจารย์
- **แปลง PDF → EPUB อัตโนมัติด้วยโปรแกรมสำเร็จรูปทั้งสาย** (ดูด้านล่าง) — รองรับ PDF สแกนด้วย OCR ภาษาไทย+อังกฤษ พร้อมตรวจคุณภาพไฟล์ด้วย EPUBCheck ก่อนเผยแพร่เสมอ
- **ตัวอ่าน E-Book ในเบราว์เซอร์** ด้วย epub.js (self-host ไม่ใช้ CDN) — ฉากเปิดปกก่อนอ่าน, เล่มโปรเจกต์เปิด **ทีละหน้าทางขวา** โดยครึ่งซ้ายเป็นกระดาษขาวว่าง (ไม่เปิดสองหน้าแบบหนังสือนิทาน) พร้อมสันหนังสือ/แอนิเมชันพับหน้าจริง, มือถือเปิดหน้าเดียวเต็มความกว้าง, หน้าเล่มจัดกึ่งกลางและได้สัดส่วนตรงต้นฉบับทุกขนาดจอ ทำงานกับ EPUB 3 Fixed Layout
- **คลังไฟล์ PDF ต้นฉบับ** แยกจากคลัง E-Book (`/library/pdf.html`) — ค้นหา/กรอง/แบ่งหน้า, เปิดอ่านในตัวอ่าน PDF ของเบราว์เซอร์ หรือดาวน์โหลดไฟล์ต้นฉบับ
- **ปกหนังสือจริง** — สกัดจาก EPUB อัตโนมัติทุกเล่มที่เผยแพร่
- **ควบคุมสิทธิ์ตามโครงสร้างองค์กร** คณะ → สาขา → แผนก (อาจารย์เห็นเฉพาะแผนกที่ดูแล) + สิทธิ์ข้ามแผนก (View/Review)
- **ผู้ดูแลระบบครบเครื่อง** — จัดการหน่วยงาน/**บัญชีอาจารย์และนักศึกษา (สร้าง-ลบ)**, สแกนไฟล์ไม่มีเจ้าของ, ตรวจความสมบูรณ์ไฟล์ (SHA-256), ปูมการใช้งาน (กรอง/ส่งออก CSV), สำรอง-กู้คืนข้อมูล (pg_dump + tar)
- **สิทธิ์บัญชีชัดเจน** — ผู้ดูแลระบบเท่านั้นที่สร้าง/ลบบัญชีได้ ส่วนอาจารย์ดูรายชื่อและจัดการรหัสผ่าน/เปิด-ปิดบัญชีนักศึกษาในแผนกที่ดูแล โดยไม่สามารถสร้างหรือลบบัญชี
- **ความปลอดภัย** — รหัสผ่าน bcrypt, session เก็บใน PostgreSQL (HttpOnly cookie), rate limit, CSP จาก helmet, ป้องกัน Command Injection (spawn แบบ argument array), สิทธิ์ฐานข้อมูลแบบ least privilege

## สถาปัตยกรรม

```
เบราว์เซอร์ (Vanilla JS + epub.js self-host)
        │  HTTP :3000
        ▼
Node.js 22 + Express (server/)
   │  session เก็บใน PostgreSQL (connect-pg-simple)
   │
   ├──► PostgreSQL 18 — "ebook-pg" (Podman) 13 ตาราง + views/functions
   │       บัญชีแอป ebook_app (สิทธิ์ DML เท่านั้น — least privilege)
   │
   └──► คิวแปลง PDF → EPUB (server/services/conversion-runner.service.js)
           ทุกขั้นเรียกผ่าน spawn (argument array — ไม่ผ่าน shell):
           1. pdfinfo / pdftotext (native)     — ตรวจจำนวนหน้า/ชั้นข้อความ
           2. OCRmyPDF + Tesseract tha+eng (Podman) — เมื่อ PDF สแกน
           3. pdf2epubEX (Podman)              — แปลงเป็น EPUB 3 Fixed Layout
           4. EPUBCheck 5.4 (Java native)       — ตรวจ fatal/error = 0
           5. เผยแพร่ + สกัดปก → storage/covers

   ที่เก็บไฟล์: storage/originals (PDF) | storage/epub | storage/covers | storage/temp
   ไฟล์สำรอง:  backups/ (ฐานข้อมูล + ไฟล์ แพ็กเป็น .tar.gz)
```

## เทคโนโลยี

| ส่วน | เทคโนโลยี |
|---|---|
| Frontend | HTML5 + CSS3 + **Vanilla JavaScript** (ไม่มี framework) + epub.js 0.3.93 + JSZip (self-host) |
| Backend | Node.js 22 + Express 4 (CommonJS), multer 2.5, helmet, express-rate-limit, express-session |
| ฐานข้อมูล | PostgreSQL 18 — 13 ตาราง + ENUM 8 ชนิด + views/functions + ICU collation ไทย |
| การยืนยันตัวตน | express-session (เก็บใน PostgreSQL) + bcryptjs |
| การแปลงไฟล์ | poppler-utils (native) → OCRmyPDF+Tesseract (อิมเมจ Podman สร้างเอง ภาษาไทย) → pdf2epubEX (อิมเมจ Podman) → EPUBCheck 5.4 (Java) |
| คอนเทนเนอร์ | Podman — postgres:18-alpine, ebook-ocrmypdf-tha (สร้างเอง), dodeeric/pdf2epubex |

> ข้อกำหนดของโครงงาน: **ห้ามเขียนสคริปต์แปลง PDF→EPUB เอง** — ทุกขั้นตอนการแปลงใช้โปรแกรมสำเร็จรูปตามที่ระบุข้างบน

## เริ่มใช้งานอย่างรวดเร็ว

```bash
# สรุปย่อ — รายละเอียดทุกขั้นอยู่ใน docs/INSTALL.md
podman start ebook-pg          # ฐานข้อมูล (สร้างครั้งแรกตามคู่มือติดตั้ง)
npm start                      # เซิร์ฟเวอร์ native (ต้อง native เพราะ spawn podman)
curl -s http://127.0.0.1:3000/api/health
```

เปิดเบราว์เซอร์ที่ `http://127.0.0.1:3000` — บัญชีทดสอบ (รหัสผ่าน `demo1234`):

| บทบาท | รหัสผู้ใช้ |
|---|---|
| นักศึกษา | `66010001` |
| อาจารย์ | `teacher1` |
| ผู้ดูแลระบบ | `admin` |

> บัญชี `66010002` เป็นตัวอย่างผู้ใช้ใหม่ที่ยังไม่เปลี่ยนรหัสผ่านครั้งแรก (ระบบบังคับเปลี่ยนก่อนใช้งาน)

## โครงสร้างโฟลเดอร์

```
ebook-library/
├── public/               # หน้าเว็บ 21 หน้า (HTML/CSS/JS — Vanilla ทั้งหมด; 20 หน้าใช้งาน + หน้าเปลี่ยนรหัสผ่าน)
│   ├── student/  teacher/  admin/  library/   # แยกตามบทบาท + คลังสาธารณะ
│   ├── css/ (6 ไฟล์)  fonts/ (Noto Sans Thai — self-host, OFL)
│   └── js/ (shared 5 + pages 19 + vendor epub.js/JSZip)
├── server/               # Express backend (CommonJS)
│   ├── routes/ (auth/public/student/teacher/admin)
│   ├── services/ (10 ไฟล์ — works/users/conversions/storage/backup/...)
│   ├── middleware/ (auth/errors)
│   └── scripts/ (migrate.js / seed.js / extract-covers.js)
├── migrations/           # SQL 001–006 (extensions/types/tables/indexes/views/grants)
├── seed/                 # 001-demo.sql (ข้อมูลตัวอย่าง 12 บัญชี / 12 ผลงาน)
├── storage/              # originals/ epub/ covers/ temp/ (ไฟล์จริงของระบบ)
├── backups/              # ไฟล์สำรองข้อมูล (.tar.gz)
├── tests/                # สคริปต์ทดสอบทุก Phase + ผลลัพธ์ + ภาพหลักฐาน
│   ├── phase3..phase12 สคริปต์ + *.txt ผลรันจริง
│   ├── harness/phase8/  # หน้าช่วยทดสอบเบราว์เซอร์ (คัดลอกเข้า public/ ชั่วคราวตอนรัน)
│   ├── harness/phase11/ # ตัววัด layout ตัวอ่านผ่าน Chrome DevTools Protocol
│   ├── harness/phase12/ # ตรวจตัวอ่านหน้าเดียวทางขวา/คลัง PDF ผ่าน Chrome DevTools Protocol
│   └── screenshots/     # ภาพหลักฐานทุก Phase
├── tools/
│   ├── containers/ocrmypdf-tha/   # Containerfile อิมเมจ OCR ภาษาไทย
│   └── epubcheck/                  # EPUBCheck 5.4.0 (ไฟล์ .jar — รันบน Java)
├── docs/                 # เอกสารประกอบ (คู่มือทั้งหมดอยู่ที่นี่)
├── .env.example          # ตัวอย่างการตั้งค่า (คัดลอกเป็น .env — ห้าม commit .env)
└── PROJECT_STATUS.md     # บันทึกสถานะโครงการราย Phase (สำหรับทีมพัฒนา)
```

## เอกสารประกอบ

| เอกสาร | เนื้อหา |
|---|---|
| [docs/INSTALL.md](docs/INSTALL.md) | คู่มือติดตั้งระบบครบทุกขั้น (แพ็กเกจระบบ + Podman + ฐานข้อมูล + การตั้งค่า) |
| [docs/USER-GUIDE-STUDENT.md](docs/USER-GUIDE-STUDENT.md) | คู่มือนักศึกษา — ส่งผลงาน / ติดตามสถานะ / แก้ไขรอบใหม่ |
| [docs/USER-GUIDE-TEACHER.md](docs/USER-GUIDE-TEACHER.md) | คู่มืออาจารย์ — ตรวจผลงาน / จัดการนักศึกษา / สั่งแปลง E-Book |
| [docs/USER-GUIDE-ADMIN.md](docs/USER-GUIDE-ADMIN.md) | คู่มือผู้ดูแลระบบ — บัญชี / สิทธิ์ / พื้นที่จัดเก็บ / สำรอง-กู้คืน |
| [docs/TESTING.md](docs/TESTING.md) | สรุปผลการทดสอบจริงทุก Phase + วิธีรันทดสอบซ้ำ |

## ผลการทดสอบ (สรุปย่อ)

ทดสอบจริงทุกเฟส ไม่ใช่การอ้างอิงเอกสาร — รวม **738 รายการตรวจ ผ่านทั้งหมด** (ดูรายละเอียดใน [docs/TESTING.md](docs/TESTING.md)):

| Phase | สิ่งที่ทดสอบ | ผล |
|---|---|---|
| 3 | JavaScript ทุกหน้า×บทบาท (Chrome headless) | 64/64 |
| 4 | PostgreSQL 18 — โครงสร้าง/constraints/collation ไทย/สิทธิ์ | 33 กลุ่มตรวจ PASS ทั้งหมด |
| 5 | Backend API (Podman) | 171/171 |
| 6 | การแปลง PDF→EPUB จริง 4 สาย | 71/71 |
| 7 | คลัง E-Book + ตัวอ่าน epub.js | 47/47 |
| 8 | E2E ครบวงจร + Browser DOM + responsive 390px | 83/83 + 57/57 |
| 10 | กู้งานแปลง E-Book ที่ค้างหลังเซิร์ฟเวอร์รีสตาร์ต | 11/11 |
| 11 | ตัวอ่าน E-Book — ฉากเปิดปก + จัดหน้ากึ่งกลาง (เดสก์ท็อป/มือถือ) | 45/45 |
| 12 | เล่มโปรเจกต์อ่านทีละหน้า (กระดาษซ้าย/พับหน้า) + คลังไฟล์ PDF | 156/156 |

## License

MIT
