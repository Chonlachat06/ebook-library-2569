# คู่มือติดตั้งระบบระบบคลังเอกสาร Library

> เอกสารนี้อธิบายการติดตั้งระบบตั้งแต่เครื่องเปล่าจนใช้งานได้
> ทุกคำสั่งเป็นคำสั่งที่**ทดสอบจริงแล้ว**บน Fedora Linux 45 (Workstation)
> เครื่องอื่นที่เป็น Linux รุ่นใหม่ใช้ได้เช่นกัน — เปลี่ยนชื่อแพ็กเกจ `dnf` เป็นตัวจัดการแพ็กเกจของเครื่อง (เช่น `apt`)

## สิ่งที่ระบบต้องการ

| ส่วน | ทำหน้าที่ | จำเป็น? |
|---|---|---|
| Node.js ≥ 22 + npm | เซิร์ฟเวอร์ | ✅ จำเป็น |
| Podman | รันคอนเทนเนอร์ PostgreSQL / OCR / แปลงไฟล์ | ✅ จำเป็น |
| poppler-utils (`pdfinfo`, `pdftotext`) | ตรวจไฟล์ PDF ก่อนแปลง | ✅ จำเป็น |
| Java (OpenJDK รุ่นใหม่) | รัน EPUBCheck ตรวจคุณภาพ EPUB | ✅ จำเป็น |
| `postgresql` (client: `pg_dump`/`pg_restore`) | คำสั่งสำรอง/กู้คืนข้อมูล | ⚠️ เฉพาะใช้ฟีเจอร์สำรองข้อมูล |
| Calibre | เปิดอ่าน EPUB นอกเบราว์เซอร์ (ตัวอ่านในเว็บมีอยู่แล้ว) | ทางเลือก |
| Google Chrome | รันสคริปต์ทดสอบอัตโนมัติ | ทางเลือก |

> **หมายเหตุสำคัญ:** เซิร์ฟเวอร์ต้องรัน **native** (`npm start`) ไม่ใช่ในคอนเทนเนอร์ เพราะต้อง `spawn` เรียก podman/poppler/java บนเครื่องจริงเพื่อแปลงไฟล์

## ขั้นที่ 1 — ติดตั้งแพ็กเกจระบบ

```bash
sudo dnf install -y nodejs nodejs-npm poppler-utils java-openjdk-headless postgresql

# ทางเลือก (ไม่จำเป็นต่อการใช้งานระบบ):
sudo dnf install -y calibre          # เปิดอ่าน EPUB ด้วยโปรแกรมมาตรฐาน
```

> Google Chrome ติดตั้งจาก repo ของ Google เอง (ใช้เฉพาะการรันสคริปต์ทดสอบ — ดู `docs/TESTING.md`)

ตรวจสอบเวอร์ชันที่ทดสอบจริง:

```bash
node --version    # v22.23.1
podman --version  # 6.1.3
java -version     # OpenJDK 25
```

## ขั้นที่ 2 — เตรียมอิมเมจคอนเทนเนอร์ (ครั้งแรกเท่านั้น)

```bash
# PostgreSQL 18
podman pull docker.io/library/postgres:18-alpine

# ตัวแปลง PDF → EPUB (pdf2htmlEX อยู่ในอิมเมจ)
podman pull docker.io/dodeeric/pdf2epubex

# อิมเมจ OCR ภาษาไทย — สร้างเองเพราะอิมเมจทางการไม่มีภาษาไทย
# (Containerfile อยู่ในโปรเจกต์: OCRmyPDF + Tesseract + traineddata ภาษาไทย)
podman build -t localhost/ebook-ocrmypdf-tha:latest tools/containers/ocrmypdf-tha/
```

## ขั้นที่ 3 — สร้างฐานข้อมูล (ครั้งแรกเท่านั้น)

```bash
# สร้างเครือข่าย + volume เก็บข้อมูลถาวร
podman network create ebook-test
podman volume create ebook-pg-data

# รัน PostgreSQL (เปิดเฉพาะ 127.0.0.1 ไม่เปิดออกเครื่องอื่น)
podman run -d --name ebook-pg \
  --network ebook-test \
  -p 127.0.0.1:5432:5432 \
  -v ebook-pg-data:/var/lib/postgresql \
  -e POSTGRES_HOST_AUTH_METHOD=scram-sha-256 \
  -e POSTGRES_PASSWORD='<รหัสผ่านบัญชี postgres ของคุณ>' \
  docker.io/library/postgres:18-alpine
```

สร้างบัญชีแอปพลิเคชัน + ฐานข้อมูล:

```bash
# บัญชีทำงานของระบบ (สิทธิน้อยที่สุด — ทำได้เฉพาะ DML)
podman exec -it ebook-pg psql -U postgres \
  -c "CREATE ROLE ebook_app WITH LOGIN PASSWORD '<รหัสผ่านแอปของคุณ>';"

# ฐานข้อมูล (เจ้าของ = postgres)
podman exec -it ebook-pg psql -U postgres -c "CREATE DATABASE ebook_library;"
```

> ⚠️ **ห้าม**สร้างฐานข้อมูลด้วย `OWNER ebook_app` (เช่น `createdb -O ebook_app`) —
> มิฉะนั้นบัญชีแอปกลายเป็นเจ้าของโครงสร้าง และสามารถ `DROP TABLE` ได้
> (ค้นพบจากการทดสอบจริงใน Phase 4 — ดู `docs/TESTING.md`)
> สิทธิ์ที่ถูกต้องถูกกำหนดโดย `migrations/006_grants.sql` อัตโนมัติ

## ขั้นที่ 4 — ติดตั้งโค้ด + ตั้งค่า

```bash
# อยู่ที่โฟลเดอร์รากของโปรเจกต์
npm install

# สร้างไฟล์ตั้งค่าจากตัวอย่าง
cp .env.example .env
```

แก้ค่าใน `.env` (คำอธิบายทุกตัวแปรอยู่ในไฟล์ตัวอย่างครบ):

| ตัวแปร | ตั้งเป็น |
|---|---|
| `DB_PASSWORD` | รหัสผ่านบัญชี `ebook_app` (ขั้นที่ 3) |
| `ADMIN_DB_PASSWORD` | รหัสผ่านบัญชี `postgres` (ขั้นที่ 3) |
| `SESSION_SECRET` | สตริงสุ่มยาว ≥ 32 ตัวอักษร — **ห้ามใช้ค่าตัวอย่างในการใช้งานจริง** |
| `PORT` | พอร์ตเว็บเซิร์ฟเวอร์ (ค่าเริ่มต้น 3000) |

ค่าอื่นใช้ค่าเริ่มต้นได้ทั้งหมด (`OCR_MODE=auto` — ใช้ `ocrmypdf` ในเครื่องถ้ามี ไม่มีก็ใช้อิมเมจ Podman อัตโนมัติ)

> 🔒 ไฟล์ `.env` ถูกกำหนดใน `.gitignore` แล้ว — **ห้าม commit ขึ้น Git**

## ขั้นที่ 5 — สร้างโครงสร้างฐานข้อมูล + ข้อมูลตัวอย่าง

```bash
npm run migrate   # รัน migrations/001–006 (ตาราง 13 + ดัชนี + views + สิทธิ์)
npm run seed      # ข้อมูลตัวอย่าง: 9 หน่วยงาน / 12 บัญชี / 12 ผลงาน / ปูม 16 รายการ
```

บัญชีตัวอย่างทั้งหมดใช้รหัสผ่าน `demo1234` (เปลี่ยนได้ภายหลังจากในระบบ)

## ขั้นที่ 6 — เริ่มใช้งาน

```bash
npm start
```

ตรวจสอบว่าพร้อม:

```bash
curl -s http://127.0.0.1:3000/api/health
# ตอบ: {"status":"ok","database":"connected", ...}
```

เปิดเบราว์เซอร์ที่ **http://127.0.0.1:3000** แล้วล็อกอินด้วยบัญชีทดสอบ:

| บทบาท | รหัสผู้ใช้ | รหัสผ่าน |
|---|---|---|
| นักศึกษา | `66010001` | `demo1234` |
| อาจารย์ | `teacher1` | `demo1234` |
| ผู้ดูแลระบบ | `admin` | `demo1234` |

วิธีใช้งานแต่ละบทบาท ดูคู่มือผู้ใช้: [นักศึกษา](USER-GUIDE-STUDENT.md) · [อาจารย์](USER-GUIDE-TEACHER.md) · [ผู้ดูแลระบบ](USER-GUIDE-ADMIN.md)

## การใช้งานประจำวัน (เปิดเครื่องใหม่)

```bash
podman start ebook-pg    # ฐานข้อมูล
npm start                # เซิร์ฟเวอร์
```

หยุดระบบ: `Ctrl+C` ที่เทอร์มินัลเซิร์ฟเวอร์ แล้ว `podman stop ebook-pg`

> ถ้าเคยรันสคริปต์ทดสอบ E2E จะมีเซิร์ฟเวอร์ค้างใน unit ชื่อ `ebook-e2e-server` —
> หยุดก่อนด้วย `systemctl --user stop ebook-e2e-server`

## ตรวจสอบว่าระบบแปลงไฟล์ทำงาน

ล็อกอินเป็นนักศึกษา → ส่งผลงาน PDF (2 หน้าขึ้นไป) → ล็อกอินเป็นอาจารย์ → อนุมัติ →
สั่งแปลง E-Book — ตัวติดตามความคืบหน้าจะแสดง 5 ขั้นจนเผยแพร่เป็น E-Book จริง

หรือรันการทดสอบครบวงจรอัตโนมัติ (รีเซ็ตข้อมูลทั้งหมด):

```bash
./tests/phase8-e2e-test.sh | tee tests/phase8-e2e-test-results.txt
```

## แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุ/วิธีแก้ |
|---|---|
| เปิดเว็บแล้วเจอ "เชื่อมต่อฐานข้อมูลไม่ได้" | `podman start ebook-pg` ก่อน — ตรวจ `DB_*` ใน `.env` ตรงกับขั้นที่ 3 |
| สั่งแปลงแล้วขึ้นข้อผิดพลาดเรื่อง OCR | ยังไม่สร้างอิมเมจ `ebook-ocrmypdf-tha` — รันคำสั่งในขั้นที่ 2 |
| สำรองข้อมูลแล้วขึ้น "ไม่พบโปรแกรม pg_dump" | `sudo dnf install -y postgresql` (client สำหรับสำรองข้อมูล) |
| พอร์ต 5432 ไม่ว่าง | มี PostgreSQL รัน native อยู่แล้ว — เลือกได้: หยุดตัวเก่า หรือเปลี่ยนพอร์ต publish แล้วแก้ `DB_PORT`/`ADMIN_DB_PORT` |
| พอร์ต 3000 ไม่ว่าง | เปลี่ยน `PORT` ใน `.env` |
| Podman mount ล้มเหลวบน Fedora (SELinux) | ระบบใส่ `:Z` ให้ volume อัตโนมัติแล้ว — ถ้าพบเพิ่มเติมให้ตรวจ `podman info` ว่ารันแบบ rootless |
| `npm run migrate` ล้มเหลวตอนเชื่อมต่อ | ตรวจ `ADMIN_DB_*` ใน `.env` — migrate ใช้บัญชีผู้ดูแล ไม่ใช่บัญชีแอป |
| ชื่อไฟล์ PDF ภาษาไทยเพี้ยนหลังอัปโหลด | ใช้ Node.js ≥ 22 และ multer ≥ 2.5 (กำหนดใน `package.json` แล้ว) — ตรวจ `npm ls multer` |
