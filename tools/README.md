# tools/ — เครื่องมือสำเร็จรูปที่ระบบแปลงใช้

โปรเจกต์นี้ใช้โปรแกรมสำเร็จรูปเท่านั้นในการแปลง PDF → EPUB
(ไม่มีสคริปต์แปลงที่เขียนเอง) — เตรียมเครื่องมือตามนี้ครั้งเดียว

## 1) EPUBCheck 5.4.0 (Java) — ไม่ถูก commit (ไบนารี ~35MB)

ดาวน์โหลด official release จาก W3C แล้วแตกไว้ที่ `tools/epubcheck/`:

```bash
cd tools
curl -LO https://github.com/w3c/epubcheck/releases/download/v5.4.0/epubcheck-5.4.0.zip
unzip epubcheck-5.4.0.zip
mv epubcheck-5.4.0 epubcheck
rm epubcheck-5.4.0.zip
```

ต้องมี Java (OpenJDK) ในเครื่อง: `java -jar tools/epubcheck/epubcheck.jar --help`

## 2) อิมเมจ OCRmyPDF + Tesseract ภาษาไทย (Podman)

อิมเมจทางการ `docker.io/jbarlow83/ocrmypdf` ไม่มีภาษาไทย
จึงมี Containerfile เพิ่ม `tesseract-ocr-tha` — build ครั้งเดียว:

```bash
podman build -t localhost/ebook-ocrmypdf-tha:latest tools/containers/ocrmypdf-tha/
podman run --rm localhost/ebook-ocrmypdf-tha:latest --version
```

## 3) pdf2epubEX (Podman) — pull จาก Docker Hub

```bash
podman pull docker.io/dodeeric/pdf2epubex
```

## 4) เครื่องมือ native ที่ใช้ (ติดตั้งผ่าน dnf)

- `nodejs` + `nodejs-npm` (รันเซิร์ฟเวอร์ + เรียกเครื่องมือแปลง)
- `poppler-utils` — pdfinfo / pdftotext (ตรวจจำนวนหน้า + ชั้นข้อความ)
- `google-chrome` — ใช้สร้างไฟล์ทดสอบ (tests/fixtures/make-phase6-fixtures.sh) เท่านั้น
- PostgreSQL ใช้ผ่าน Podman (`ebook-pg`) ตามคู่มือ PROJECT_STATUS.md

หมายเหตุ: ไม่จำเป็นต้องติดตั้ง ocrmypdf/tesseract/calibre native
(ระบบเรียกผ่านอิมเมจ Podman ข้อ 2-3 แทน)
