# คู่มือการทดสอบระบบ (Testing)

> เอกสารนี้สรุป**ผลการทดสอบจริง**ของทุก Phase พร้อมวิธีรันซ้ำ
> ตัวเลขทั้งหมดมาจากไฟล์ผลลัพธ์ใน `tests/` (ไม่ใช่การประเมินหรือคาดเดา)

## ภาพรวม

| Phase | สิ่งที่ทดสอบ | ผลจริง | ไฟล์หลักฐาน |
|---|---|---|---|
| 3 | JavaScript ทุกหน้า × บทบาท (Chrome headless) | **64 / 64** | `tests/phase3-smoke-results.txt` |
| 4 | PostgreSQL 18 — โครงสร้าง / constraints / collation ไทย / สิทธิ์ | **33 กลุ่มตรวจ PASS ทั้งหมด** | `tests/phase4-db-test-results.txt` |
| 5 | Backend API (Node.js + Express + PostgreSQL) | **171 / 171** | `tests/phase5-api-test-results.txt` |
| 6 | การแปลง PDF → EPUB จริง 4 สาย | **71 / 71** | `tests/phase6-conversion-test-results.txt` |
| 7 | ระบบคลังเอกสาร + ตัวอ่าน epub.js | **47 / 47** | `tests/phase7-library-test-results.txt` |
| 8 | E2E ครบวงจร + Browser DOM + responsive 390px | **83 / 83** + **57 / 57** | `tests/phase8-e2e-test-results.txt`, `tests/phase8-browser-test-results.txt` |
| 10 | กู้งานแปลง E-Book ที่ค้างหลังเซิร์ฟเวอร์รีสตาร์ต | **11 / 11** | `tests/phase10-recovery-test-results.txt` |
| 11 | ตัวอ่าน E-Book — ฉากเปิดปก + หน้าเล่มกึ่งกลาง (เดสก์ท็อป/มือถือ) | **45 / 45** | `tests/phase11-reader-test-results.txt` |
| 12 | เล่มโปรเจกต์อ่านทีละหน้า (กระดาษซ้าย/พับหน้า) + คลังไฟล์ PDF | **156 / 156** | `tests/phase12-test-results.txt` |
| 14 | สิทธิ์บัญชี — แอดมินเท่านั้นสร้าง/ลบ (อาจารย์+นักศึกษา) | **30 / 30** | `tests/phase14-account-permissions-test-results.txt` |

**รวม 768 รายการตรวจ ผ่านทั้งหมด** (64 + 33 + 171 + 71 + 47 + 83 + 57 + 11 + 45 + 156 + 30)

> หมายเหตุ: Phase 4 นับเป็น "33 บรรทัด PASS" (แต่ละบรรทัดสรุปหลายกรณี เช่น constraint 20 กรณีในบรรทัดเดียว) จึงใช้เป็นกลุ่มตรวจ ไม่ใช่จำนวนรายการย่อย

ภาพหลักฐานหน้าจอ: `tests/screenshots/phase2/`, `phase3/`, `phase7/`, `phase8/`, `phase11/`, `phase12/`

## สภาพแวดล้อมที่ใช้ทดสอบจริง

| ส่วน | เวอร์ชัน/รูปแบบ |
|---|---|
| ระบบปฏิบัติการ | Fedora Linux (Workstation) |
| Node.js | v22.23.1 (รัน native — จำเป็นเพราะต้อง `spawn` podman/poppler/java) |
| Podman | 6.1.3 (rootless) |
| PostgreSQL | 18.6 — คอนเทนเนอร์ `postgres:18-alpine` ชื่อ `ebook-pg` (127.0.0.1:5432) |
| Chrome | Google Chrome headless (`--headless=new`) สำหรับ Phase 3/8 |
| Java | OpenJDK 25 (รัน EPUBCheck 5.4) |
| เครื่องมือเสริม | `curl`, `jq`, `pdfinfo`/`pdftotext` (poppler-utils) |

สคริปต์ทดสอบทั้งหมดคาดหวัง:

- ฐานข้อมูล `ebook_library` พร้อมใช้ และรัน `npm run migrate` + `npm run seed` แล้ว
- เซิร์ฟเวอร์ตอบที่ `http://127.0.0.1:3000` (เปลี่ยนได้ด้วย `BASE=...`)
- ไฟล์ `.env` ตั้งค่า `DB_*` / `ADMIN_DB_*` ถูกต้อง (ดู `docs/INSTALL.md`)

## วิธีรันทดสอบซ้ำ

### ลำดับที่แนะนำ

```bash
# 1) เตรียมฐานข้อมูลทดสอบ
podman start ebook-pg
npm run migrate && npm run seed

# 2) เริ่มเซิร์ฟเวอร์ (อีกเทอร์มินัล)
npm start

# 3) รันตามลำดับ (Phase 8 E2E รีเซ็ตข้อมูลเอง)
./tests/phase5-api-test.sh       | tee tests/phase5-api-test-results.txt
./tests/phase6-conversion-test.sh| tee tests/phase6-conversion-test-results.txt
./tests/phase7-library-test.sh   | tee tests/phase7-library-test-results.txt
./tests/phase8-e2e-test.sh       | tee tests/phase8-e2e-test-results.txt
./tests/phase8-browser-test.sh   | tee tests/phase8-browser-test-results.txt
# Phase 11 เป็นหลักฐานประวัติ — ตัวอ่านเปลี่ยนเป็นหน้าเดียวทางขวาใน Phase 12 ให้ใช้ phase12 แทน
./tests/phase12-test.sh          | tee tests/phase12-test-results.txt
```

> ⚠️ สคริปต์ Phase 5–8 **แก้ไข/ลบข้อมูลจริง** — ใช้กับฐานข้อมูลทดสอบเท่านั้น
> ถ้าต้องการรันซ้ำ ให้ล้างฐานข้อมูลแล้ว `migrate` + `seed` ใหม่ก่อน

### Phase 3 — JavaScript smoke test (64/64)

ทดสอบทุกหน้า × บทบาทด้วย Chrome headless: โหลดหน้าเว็บจริงใน iframe, ตั้ง session
ของแต่ละบทบาท แล้วตรวจ DOM ที่ render แล้ว (การ์ด/ตาราง/สิทธิ์การเข้าถึง/การเปลี่ยนเส้นทาง)

- สคริปต์เป็น harness ชั่วคราวที่**ลบออกก่อน commit** (Phase 3 ยังเป็นโหมดสาธิต localStorage)
- ตรวจซ้ำได้ด้วยวิธีเดียวกัน (Chrome headless + iframe + เช็ค DOM) หรือใช้ Phase 8 browser test แทนสำหรับสถานะปัจจุบัน
- หลักฐาน: `tests/phase3-smoke-results.txt` (25 รอบ / 64 PASS / 0 FAIL) + ภาพ 9 ภาพใน `tests/screenshots/phase3/`

### Phase 4 — PostgreSQL (33 กลุ่มตรวจ)

ทดสอบไฟล์ SQL จริงบน PostgreSQL 18: รัน `001`→`006` + seed จากฐานข้อมูลเปล่า,
ตรวจจำนวนตาราง/ข้อมูล, views/functions, bcrypt 12 บัญชี, constraint ปฏิเสธข้อมูลผิด 20 กรณี,
collation ไทย ICU และ least privilege (`ebook_app` ทำ DROP/TRUNCATE/ALTER/CREATE ไม่ได้)

- รันด้วย `psql` โดยตรง (สคริปต์ไม่ได้เก็บไว้ใน repo — หลักฐานคือผลลัพธ์)
- ตรวจซ้ำแบบย่อ:

```bash
podman exec -it ebook-pg psql -U postgres -c 'DROP DATABASE IF EXISTS ebook_library;'
podman exec -it ebook-pg psql -U postgres -c 'CREATE DATABASE ebook_library;'   # เจ้าของ = postgres
npm run migrate && npm run seed
podman exec -it ebook-pg psql -U postgres -d ebook_library -c '\dt'             # ต้องได้ 13 ตาราง
curl -s http://127.0.0.1:3000/api/health
```

### Phase 5 — Backend API (171/171)

```bash
# ต้องเริ่มจากข้อมูลสะอาด + เซิร์ฟเวอร์เพิ่งเริ่ม (rate limit อยู่ในหน่วยความจำ)
./tests/phase5-api-test.sh | tee tests/phase5-api-test-results.txt
```

ต้องมี `curl` และ `jq` — สคริปต์แก้ข้อมูลจริง (อนุมัติ/ส่งกลับ/สร้างบัญชี/สั่งแปลง/สำรอง-กู้คืน)
และ**ช่วงท้ายทดสอบ Rate Limit** ซึ่งจะล็อกการล็อกอินจาก IP นั้นชั่วคราว
→ ถ้าจะทดสอบต่อให้รีสตาร์ตเซิร์ฟเวอร์เพื่อล้างตัวนับ

### Phase 6 — การแปลง PDF → EPUB (71/71)

```bash
# เตรียมฐานข้อมูลใหม่จาก seed (สคริปต์แก้ข้อมูลจริง) แล้วรีสตาร์ตเซิร์ฟเวอร์
./tests/phase6-conversion-test.sh | tee tests/phase6-conversion-test-results.txt
```

ทดสอบการแปลงจริง 4 สาย: PDF ปกติ, PDF สแกน (OCR ไทย+อังกฤษ), PDF ที่มีตาราง, และกรณีที่ควรล้มเหลว
ใช้เวลาหลายนาที (แต่ละงาน ~10–30 วินาที ขึ้นกับจำนวนหน้า) — ต้องมีอิมเมจ `ebook-ocrmypdf-tha` และ EPUBCheck พร้อม

### Phase 7 — ระบบคลังเอกสาร + ตัวอ่าน (47/47)

```bash
npm run covers    # สกัดปกย้อนหลัง (idempotent) ถ้ายังไม่เคยรัน
./tests/phase7-library-test.sh | tee tests/phase7-library-test-results.txt
```

ต้องมีเล่มที่เผยแพร่แล้วและมีไฟล์ EPUB อย่างน้อย 1 เล่ม (seed 101/102/107/109 หรือผลจาก Phase 6)

### Phase 8 — E2E ครบวงจร (83/83)

```bash
./tests/phase8-e2e-test.sh | tee tests/phase8-e2e-test-results.txt
```

สคริปต์**รีเซ็ตสภาพแวดล้อมเอง**:

1. หยุดเซิร์ฟเวอร์เดิม → `DROP`/`CREATE DATABASE` → `npm run migrate` + `npm run seed`
2. ลบไฟล์ผลงาน `id ≥ 113` ที่ค้างใน `storage/` (ผลงานทดสอบได้ `#113` เสมอ)
3. เริ่มเซิร์ฟเวอร์ใหม่ผ่าน `systemd-run --user --unit=ebook-e2e-server` (fallback: `setsid nohup`)
4. รันเวิร์กโฟลว์เต็ม: ส่ง PDF ชื่อไทย → อาจารย์ส่งกลับ → ส่งแก้รอบ 2 → อนุมัติ →
   สั่งแปลงจริง (poll จนจบ) → สกัดปก → เผยแพร่ → อ่านออนไลน์ → ดาวน์โหลด → แดชบอร์ดทุกบทบาท → ปูมการใช้งาน → สำรองข้อมูล

หลังรันเสร็จ เซิร์ฟเวอร์อาจยังทำงานใน unit `ebook-e2e-server` — หยุดด้วย
`systemctl --user stop ebook-e2e-server` ก่อนรันทดสอบอื่นหรือใช้งานปกติ

### Phase 8 — Browser DOM + responsive (57/57)

```bash
./tests/phase8-browser-test.sh | tee tests/phase8-browser-test-results.txt
```

- **ต้องรันหลัง Phase 8 E2E** เพราะทดสอบหน้ารายละเอียด/อ่านออนไลน์ของเล่ม `#113` ที่ E2E เผยแพร่
- ตรวจ DOM จริงทุกบทบาท + responsive 390px ครบ 20 หน้า (ไม่รวมหน้าเปลี่ยนรหัสผ่าน) + บันทึกภาพลง `tests/screenshots/phase8/`
- harness เก็บถาวรที่ `tests/harness/phase8/` — สคริปต์คัดลอกเข้า `public/` ชั่วคราว
  และ `trap` ลบออกอัตโนมัติทุกกรณี (webroot สะอาดหลังรัน)
- ต้องมี `google-chrome` (หรือกำหนด `CHROME=/path/to/chrome`)

### Phase 10 — กู้งานแปลงที่ค้างหลังรีสตาร์ต (11/11)

```bash
./tests/phase10-recovery-test.sh | tee tests/phase10-recovery-test-results.txt
```

- ต้องเปิดเซิร์ฟเวอร์และฐานข้อมูล `ebook-pg` ก่อน (ใช้ได้กับข้อมูลปัจจุบัน ไม่ต้องรีเซ็ต DB)
- สคริปต์จำลองงานแปลงค้าง (`processing` + ผลงาน `converting`) แล้วเรียก
  `recoverInterruptedJobs()` ซึ่งเป็นฟังก์ชันเดียวกับตอนเซิร์ฟเวอร์บูต
- ตรวจว่าปิดงานเป็น `failed` / `convert_failed`, แจ้งสาเหตุ "รีสตาร์ต", ล้างโฟลเดอร์ชั่วคราว,
  บันทึก audit log, และเรียกซ้ำแล้วไม่ทำอะไร (idempotent)
- สร้างผลงานชั่วคราว `#990` แล้วลบทิ้งอัตโนมัติ (แม้สคริปต์หยุดกลางทาง)

### Phase 11 — ตัวอ่าน E-Book: ฉากเปิดปก + หน้าเล่มกึ่งกลาง (45/45)

```bash
./tests/phase11-reader-test.sh | tee tests/phase11-reader-test-results.txt
```

- **ต้องรันหลัง Phase 8 E2E** (ใช้เล่มทดสอบ `#113`) และเปิดเซิร์ฟเวอร์ + ฐานข้อมูลก่อน
- ตรวจ 2 ชั้น:
  1. ไฟล์จริงที่เสิร์ฟ — มี `reader-stage` / `reader-cover` / ปุ่มเปิดหนังสือ /
     ปกสำรองใน HTML, มีตรรกะ `data-reader-centered` + `marginLeft` ใน JS,
     มีสไตล์ฉากเปิดปกใน CSS และไม่ดึง CDN ภายนอก
  2. เบราว์เซอร์จริงผ่าน **Chrome DevTools Protocol** — เปิดปกก่อนเนื้อหา,
     คลิกเปิดหนังสือแล้วเข้าหน้าแรก, วัดช่องว่างซ้าย-ขวาของหน้าเล่ม
     ให้เท่ากัน (±2px) ทั้งเดสก์ท็อป 1440px และมือถือ 390px, พลิกหน้าแล้วยังกึ่งกลาง
- Chrome headless ไม่ยิง `requestAnimationFrame` เอง — harness `tests/harness/phase11/layout-check.js`
  ฉีด rAF shim ผ่าน CDP ก่อนโหลดหน้า จึงเห็น layout จริงของ epub.js
- สคริปต์เปิด Chrome ด้วยพอร์ต debugging สุ่มเองและปิดทิ้งเมื่อจบ (ไม่แตะข้อมูล/ยอดดาวน์โหลด)
- ภาพหลักฐาน: `tests/screenshots/phase11/` (ปกเดสก์ท็อป/มือถือ + หน้าแรกหลังเปิดปก)
- ⚠️ **ผล 45/45 เป็นประวัติ ณ ตอนนั้น** — Phase 12 เปลี่ยน desktop เป็น **หน้าเดียว
  ทางขวา + กระดาษขาวครึ่งซ้าย** (ตัวชี้ `1 / N`, วัด iframe เดียว) ค่าที่ Phase 11
  ตรวจจึงไม่ตรงกับพฤติกรรมปัจจุบัน; ใช้ `tests/phase12-test.sh` เป็นชุดตรวจตัวอ่านปัจจุบัน

### Phase 12 — เล่มโปรเจกต์อ่านทีละหน้า + คลังไฟล์ PDF (156/156)

```bash
./tests/phase12-test.sh | tee tests/phase12-test-results.txt
```

- ต้องมีเล่มทดสอบที่เผยแพร่แล้ว `#114` (แนวนอน 156 section), `#113` (3 section)
  และ `#107` (แนวตั้ง 3 section) พร้อมเซิร์ฟเวอร์ + ฐานข้อมูล
- ตรวจ 3 ชั้น:
  1. **API คลัง PDF** — `/api/library/pdfs` คืนเฉพาะผลงานเผยแพร่ที่มีไฟล์ PDF จริง,
     มีจำนวนหน้า; `/api/library/:id/pdf?inline=1` ตอบ `Content-Type: application/pdf`
     + `Content-Disposition: inline` ส่วนแบบไม่มี `inline` เป็น `attachment`
  2. **ไฟล์จริงที่เสิร์ฟ** — `read.html` มี `reader-stage`/`reader-paper`/`reader-spine`/
     `reader-flip`/โซนคลิกซ้าย-ขวา/แถบความคืบหน้า/ปุ่มเต็มหน้าจอ; `reader.js` มีการอ่าน
     สัดส่วนหน้าจาก `<meta name="viewport">`, ตั้ง `spread: 'none'` เพื่ออ่านทีละหน้า,
     พับหน้าจริงด้วยคลาส `is-turning-next`, swipe, fullscreen;
     `pages.css` มีกระดาษขาวครึ่งซ้าย + สันหนังสือ + keyframes พลิกหน้า;
     `pdf.html` + `pdf-library.js` มีค้นหา/กรอง/แบ่งหน้า
  3. **เบราว์เซอร์จริง (CDP + rAF shim)** — จอ 1440px เปิด **หน้าเดียวทางขวา**
     ครึ่งซ้ายเป็นกระดาษว่าง มี iframe เดียว หน้าแรก `1 / N` อยู่ขวาของสันและกึ่งกลาง ±2px,
     เล่มแนวนอน/แนวตั้งได้อัตราส่วนตรงต้นฉบับ, หน้าสุดท้ายของเล่ม `#113` อยู่ขวา,
     ปุ่มปิดที่ขอบเล่ม, มีแอนิเมชัน `is-turning-next`, โซนคลิกและคีย์ลูกศรใช้ได้,
     มือถือ 390px เปิดหน้าเดียวเต็มความกว้าง, คลัง PDF ค้นหา/กรอง/ล้างตัวกรอง/
     ลิงก์ inline + attachment ทำงาน
- จำนวนหน้าของตัวอ่านคือ **จำนวน section ใน EPUB** (ไม่ใช่จำนวนหน้า PDF) —
  ไฟล์ตัวอย่าง `#107` มี PDF 55 หน้าแต่ EPUB แปลงได้ 3 section จึงแสดง `1 / 3`
- Chrome headless ไม่ให้สิทธิ์ Fullscreen API (`not granted`) — harness จะรายงาน
  `SKIP เต็มหน้าจอ` และไม่นับเป็น FAIL; ทดสอบเต็มจอได้ในการเปิดเบราว์เซอร์จริง
- ภาพหลักฐาน: `tests/screenshots/phase12/` (หน้าเดียวทางขวา/แอนิเมชันพับหน้า/แท็บเล็ต/
  มือถือ/เล่มสั้น/เล่มแนวตั้ง + คลัง PDF เดสก์ท็อป/empty/mobile)

## ข้อจำกัด/พฤติกรรมที่ควรรู้ (Known Quirks)

| เรื่อง | รายละเอียด |
|---|---|
| Chrome headless ไม่ยิง `requestAnimationFrame` | หน้า `read.html` ใช้ epub.js ซึ่งใช้ rAF เป็น tick — Phase 8 browser test จึงตรวจได้เฉพาะข้อมูลจาก API; **Phase 11 แก้ด้วยการฉีด rAF shim ผ่าน CDP** แล้ววัด layout/ทดสอบเปิดปกได้จริง |
| Chrome headless ไม่ให้สิทธิ์เต็มหน้าจอ | `requestFullscreen()` ตอบ `TypeError: not granted` — Phase 12 harness รายงาน `SKIP` และตรวจเฉพาะเมื่อเบราว์เซอร์อนุญาต (เปิด Chrome จริงแล้วกด `F` เพื่อทดสอบ) |
| จำนวนหน้าของ reader = จำนวน section ใน EPUB | ไม่ใช่จำนวนหน้า PDF — EPUB จาก pdf2htmlEX ปกติ 1 section = 1 หน้า แต่ไฟล์ตัวอย่างบางเล่ม (เช่น #107) มี PDF 55 หน้าและ EPUB 3 section จึงแสดง `1 / 3` ตามข้อมูลจริงในไฟล์ |
| E2E ข้ามการสำรองข้อมูลจริง | เครื่องทดสอบไม่มี `pg_dump` → E2E ตรวจเฉพาะการปฏิเสธอย่างสุภาพ (400) ส่วน `pg_dump` + `pg_restore` จริงพิสูจน์แล้วใน Phase 5 (171/171) |
| E2E รีเซ็ตฐานข้อมูลเอง | `DROP`/`CREATE DATABASE` — ข้อมูลเดิมหายทั้งหมด อย่ารันกับฐานข้อมูลที่ใช้งานจริง |
| E2E สร้าง DB ด้วย `OWNER ebook_app` | เพื่อความสะดวกรวดเร็วในการทดสอบ — **การติดตั้งจริงต้องให้เจ้าของเป็น `postgres`** ตาม `docs/INSTALL.md` (มิฉะนั้นบัญชีแอปจะ DROP ตารางได้) |
| Phase 5 ล็อก IP ชั่วคราว | ทดสอบ Rate Limit ท้ายสคริปต์ → รีสตาร์ตเซิร์ฟเวอร์ก่อนทดสอบอื่น |
| Phase 3/4 ไม่มีสคริปต์ใน repo | เป็นการทดสอบช่วงแรก (Phase 3 harness ชั่วคราวถูกลบ, Phase 4 รันด้วย `psql`) — หลักฐานคือไฟล์ผลลัพธ์ |
| เซิร์ฟเวอร์ต้องรัน native | `npm start` บนเครื่องจริง เพราะต้อง `spawn` podman/poppler/java — รันในคอนเทนเนอร์จะแปลงไฟล์ไม่ได้ |
| ห้ามรันเซิร์ฟเวอร์ซ้อนสองตัวบน DB เดียวกัน | คิวแปลงอยู่ในหน่วยความจำและ startup-recovery จะปิดงาน `processing` ของอีก instance เป็น `failed` — ระบบออกแบบให้รันตัวเดียว (`CONVERSION_CONCURRENCY=1`) |

## โครงสร้างไฟล์ทดสอบ

```
tests/
├── phase5-api-test.sh              # API 171 รายการ
├── phase6-conversion-test.sh       # แปลง PDF→EPUB 71 รายการ
├── phase7-library-test.sh          # คลัง + ตัวอ่าน 47 รายการ
├── phase8-e2e-test.sh              # E2E 83 รายการ (รีเซ็ต DB เอง)
├── phase8-browser-test.sh          # Chrome headless 57 รายการ
├── phase10-recovery-test.sh         # กู้งานแปลงที่ค้าง 11 รายการ
├── phase11-reader-test.sh           # ตัวอ่าน: เปิดปก + จัดหน้ากึ่งกลาง 45 รายการ
├── phase12-test.sh                  # หน้าเดียวทางขวา + คลัง PDF 156 รายการ
├── phase*-results.txt              # ผลรันจริงทุก Phase (หลักฐาน)
├── harness/phase8/                 # __bridge8 / __resp8 (คัดลอกเข้า public/ ชั่วคราว)
├── harness/phase11/                # layout-check.js (ต่อ Chrome ผ่าน CDP + rAF shim)
├── harness/phase12/                # reader-check.js / pdf-check.js (CDP + rAF shim)
├── fixtures/                       # ไฟล์ PDF ตัวอย่างสำหรับทดสอบ
└── screenshots/                    # ภาพหลักฐานแยกตาม Phase
```

## แก้ปัญหาการทดสอบเบื้องต้น

| อาการ | วิธีแก้ |
|---|---|
| `curl: (7) Failed to connect` | เซิร์ฟเวอร์ไม่ทำงาน — `npm start` หรือตรวจ `BASE` |
| ผลทดสอบไม่ตรงเพราะข้อมูลค้าง | ล้าง DB → `migrate` + `seed` ใหม่ (หรือรัน E2E ที่รีเซ็ตเอง) |
| Phase 5 ล็อกอินไม่ผ่านทันที | Rate limit จากรอบก่อน — รีสตาร์ตเซิร์ฟเวอร์ |
| Phase 6 ล้มเหลวเรื่อง OCR | ยังไม่มีอิมเมจ `ebook-ocrmypdf-tha` — สร้างตาม `docs/INSTALL.md` ขั้นที่ 2 |
| Browser test ไม่พบ Chrome | ติดตั้ง Google Chrome หรือกำหนด `CHROME=` |
| Browser test FAIL เรื่องเล่ม #113 | ยังไม่ได้รัน Phase 8 E2E ก่อน |
| ค้างหน่วย `ebook-e2e-server` | `systemctl --user stop ebook-e2e-server` |
