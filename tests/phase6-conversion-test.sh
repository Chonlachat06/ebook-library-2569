#!/usr/bin/env bash
# ============================================================
# tests/phase6-conversion-test.sh — ทดสอบระบบแปลง PDF→EPUB จริง (Phase 6)
# ------------------------------------------------------------
# วิธีใช้ (สภาพแวดล้อมทดสอบ):
#   1) เตรียมฐานข้อมูลใหม่จาก seed (สคริปต์แก้ข้อมูลจริง):
#      podman exec ebook-pg psql -U postgres -c 'DROP DATABASE IF EXISTS ebook_library;'
#      podman exec ebook-pg psql -U postgres -c 'CREATE DATABASE ebook_library OWNER ebook_app;'
#      npm run migrate && npm run seed
#   2) เริ่มเซิร์ฟเวอร์ใหม่ (npm start) — ล้าง rate limit และโหลดโค้ดล่าสุด
#   3) ./tests/phase6-conversion-test.sh | tee tests/phase6-conversion-test-results.txt
#
# หมายเหตุสำคัญ:
# - การแปลงใช้โปรแกรมสำเร็จรูปจริงตลอดสาย: OCRmyPDF + Tesseract
#   (tha+eng, ผ่านอิมเมจ Podman localhost/ebook-ocrmypdf-tha), pdf2epubEX
#   (ผ่าน Podman), EPUBCheck (Java) — ต้อง build อิมเมจ OCR ก่อน
#   ดู tools/containers/ocrmypdf-tha/Containerfile
# - งานแปลงแต่ละงานใช้เวลา ~5-20 วินาที (งาน OCR ช้ากว่า)
#   สคริปต์ poll รอจนงานจบ ไม่ใช้ sleep ตายตัว
# - ไฟล์ทดสอบสร้างด้วย tests/fixtures/make-phase6-fixtures.sh
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
JARS="$(mktemp -d)"
TMP="$(mktemp -d)"
trap 'rm -rf "$JARS" "$TMP"' EXIT

PASS=0; FAIL=0

# ---------- ตัวช่วย (รูปแบบเดียวกับ phase5-api-test.sh) ----------
req() { # METHOD PATH JAR [JSON]
  local m="$1" p="$2" jar="$3" data="${4:-}" out
  if [ -n "$data" ]; then
    out=$(curl -sS -w $'\n%{http_code}' -X "$m" -b "$jar" -c "$jar" \
      -H 'Content-Type: application/json' -d "$data" "$BASE$p" 2>/dev/null)
  else
    out=$(curl -sS -w $'\n%{http_code}' -X "$m" -b "$jar" -c "$jar" "$BASE$p" 2>/dev/null)
  fi
  CODE="${out##*$'\n'}"; BODY="${out%$'\n'*}"
}
up() { # PATH JAR [ตัวเลือก curl เพิ่ม เช่น -F ...]
  local p="$1" jar="$2"; shift 2
  local out
  out=$(curl -sS -w $'\n%{http_code}' -b "$jar" -c "$jar" "$@" "$BASE$p" 2>/dev/null)
  CODE="${out##*$'\n'}"; BODY="${out%$'\n'*}"
}
dl() { # PATH JAR — ดาวน์โหลดไฟล์ เก็บ header ที่ $TMP/headers.txt ไฟล์ที่ $TMP/out.bin
  CODE=$(curl -sS -D "$TMP/headers.txt" -o "$TMP/out.bin" -w '%{http_code}' \
    -b "$2" -c "$2" "$BASE$1" 2>/dev/null)
}
jq1() { printf '%s' "$BODY" | jq -r "$1" 2>/dev/null; }
ok() { # คำอธิบาย ค่าที่คาดหวัง ค่าที่ได้จริง
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     คาดหวัง: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
okhas() { # คำอธิบาย ข้อความที่ต้องมี ค่าที่ได้จริง
  if printf '%s' "$3" | grep -qF "$2"; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องมีคำว่า: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
hdrval() { tr -d '\r' < "$TMP/headers.txt" | grep -i "^$1:" | head -1 | cut -d' ' -f2-; }
section() { printf '\n===== %s =====\n' "$1"; }

# poll จนงานแปลงจบ (สำเร็จ/ล้มเหลว) — คืนค่าผ่านตัวแปร
# LAST_STATUS / SEEN_PROCESSING / MAX_STEPS / FINAL_BODY
waitconv() { # CONV_ID JAR
  local id="$1" jar="$2" tries=0
  LAST_STATUS=""; SEEN_PROCESSING="no"; MAX_STEPS=0; FINAL_BODY=""
  while [ "$tries" -lt 150 ]; do
    req GET "/api/teacher/conversions/$id" "$jar"
    FINAL_BODY="$BODY"
    LAST_STATUS="$(jq1 '.status')"
    if [ "$LAST_STATUS" = "processing" ]; then
      SEEN_PROCESSING="yes"
      local s
      s="$(jq1 '.stepsDone')"
      case "$s" in (*[!0-9]*|"") : ;; (*) [ "$s" -gt "$MAX_STEPS" ] && MAX_STEPS="$s" ;; esac
    fi
    if [ "$LAST_STATUS" = "success" ] || [ "$LAST_STATUS" = "failed" ]; then return 0; fi
    sleep 1; tries=$((tries+1))
  done
  return 1
}

# แตก EPUB ไว้ตรวจ $TMP/epub/<ชื่อโฟลเดอร์>
unzip_epub() { # EPUB_PATH DIRNAME
  rm -rf "$TMP/epub/$2"; mkdir -p "$TMP/epub/$2"
  unzip -qo "$1" -d "$TMP/epub/$2" >/dev/null 2>&1
}

# ---------- ตรวจว่าเซิร์ฟเวอร์เปิดอยู่ ----------
req GET /api/health /dev/null
if [ "$CODE" != "200" ]; then
  echo "เซิร์ฟเวอร์ยังไม่พร้อมที่ $BASE (health=$CODE) — เปิดก่อนรันสคริปต์นี้"
  exit 1
fi

S10="$JARS/student10.jar" # นักศึกษา 66010001 (แผนก 100)
T1="$JARS/teacher1.jar"   # อาจารย์แผนก 100 + สิทธิ์ดู 101
A="$JARS/admin.jar"       # ผู้ดูแลระบบ

# ============================================================
section "1) ความพร้อมระบบและสภาพข้อมูลตั้งต้น"
# ============================================================
req GET /api/health /dev/null
ok "GET /api/health ตอบ 200 และเชื่อมฐานข้อมูลได้" '{"ok":true,"db":true}' "$BODY"
req GET /api/library /dev/null
ok "คลังสาธารณะเริ่มต้น = 4 เล่ม (ข้อมูล seed; ถ้าไม่ตรงให้รีเซ็ต DB ก่อน)" \
  "4" "$(jq1 '.total')"
ls "$ROOT/tests/fixtures/thai-scanned.pdf" >/dev/null 2>&1
ok "ไฟล์ทดสอบ Phase 6 ครบ (fixtures/thai-scanned.pdf มีอยู่)" "yes" \
  "$([ -s "$ROOT/tests/fixtures/thai-scanned.pdf" ] && echo yes || echo no)"

# ============================================================
section "2) นักศึกษาอัปโหลดชุดไฟล์ทดสอบ 4 ไฟล์"
# ============================================================
req POST /api/auth/login "$S10" '{"username":"66010001","password":"demo1234"}'
ok "ล็อกอินนักศึกษา 66010001 (แผนก 100)" "200|student" "$CODE|$(jq1 '.user.role')"

up /api/student/works "$S10" \
  -F 'title=โครงงานทดสอบการแปลงไทยทั่วไป' \
  -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบเส้นทางแปลงปกติ ไฟล์มีชั้นข้อความพร้อมอยู่แล้ว' \
  -F 'keywords=ทดสอบ, แปลง, ไทยทั่วไป' \
  -F "file=@$ROOT/tests/fixtures/thai-normal.pdf;type=application/pdf"
ok "อัปโหลด thai-normal.pdf สำเร็จ" "200|submitted" "$CODE|$(jq1 '.status')"
ID_NORMAL=$(jq1 '.id')

up /api/student/works "$S10" \
  -F 'title=โครงงานทดสอบ OCR เอกสารสแกน' \
  -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบเส้นทาง OCR เอกสารสแกนไม่มีชั้นข้อความ' \
  -F 'keywords=ทดสอบ, OCR, สแกน' \
  -F "file=@$ROOT/tests/fixtures/thai-scanned.pdf;type=application/pdf"
ok "อัปโหลด thai-scanned.pdf สำเร็จ" "200|submitted" "$CODE|$(jq1 '.status')"
ID_SCAN=$(jq1 '.id')

up /api/student/works "$S10" \
  -F 'title=โครงงานทดสอบตารางและรูปภาพ' \
  -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบการแปลงเอกสารที่มีตารางและรูปภาพประกอบ' \
  -F 'keywords=ทดสอบ, ตาราง, รูปภาพ' \
  -F "file=@$ROOT/tests/fixtures/thai-tables-images.pdf;type=application/pdf"
ok "อัปโหลด thai-tables-images.pdf สำเร็จ" "200|submitted" "$CODE|$(jq1 '.status')"
ID_TABLE=$(jq1 '.id')

up /api/student/works "$S10" \
  -F 'title=โครงงานหน้าเดียวที่ต้องถูกปฏิเสธ' \
  -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบการปฏิเสธ PDF หน้าเดียวก่อนสั่งแปลง' \
  -F 'keywords=ทดสอบ, หน้าเดียว' \
  -F "file=@$ROOT/tests/fixtures/one-page.pdf;type=application/pdf"
ok "อัปโหลด one-page.pdf สำเร็จ" "200|submitted" "$CODE|$(jq1 '.status')"
ID_ONE=$(jq1 '.id')

printf 'รหัสผลงาน: normal=%s scan=%s table=%s one=%s\n' "$ID_NORMAL" "$ID_SCAN" "$ID_TABLE" "$ID_ONE"

# ============================================================
section "3) อาจารย์อนุมัติทั้ง 4 ผลงาน"
# ============================================================
req POST /api/auth/login "$T1" '{"username":"teacher1","password":"demo1234"}'
ok "ล็อกอิน teacher1 (แผนก 100)" "200|teacher" "$CODE|$(jq1 '.user.role')"
for W in "$ID_NORMAL" "$ID_SCAN" "$ID_TABLE" "$ID_ONE"; do
  req POST "/api/teacher/works/$W/review" "$T1" \
    "{\"decision\":\"approve\",\"comment\":\"อนุมัติเพื่อทดสอบการแปลง Phase 6\"}"
  ok "อนุมัติผลงาน #$W" "200|approved" "$CODE|$(jq1 '.status')"
done

# ============================================================
section "4) ปฏิเสธ PDF หน้าเดียวก่อนเข้าคิวแปลง"
# ============================================================
req POST /api/teacher/conversions "$T1" "{\"workId\":$ID_ONE}"
ok "สั่งแปลง PDF 1 หน้า → 400 (ข้อจำกัด pdf2epubEX)" "400" "$CODE"
okhas "ข้อความปฏิเสธเป็นภาษาไทย ระบุจำนวนหน้า" "อย่างน้อย 2 หน้า" "$BODY"
req GET "/api/teacher/works/$ID_ONE" "$T1"
ok "ผลงาน #$ID_ONE ยังคงสถานะ approved (ไม่ถูกดึงเข้าคิว)" "approved" "$(jq1 '.status')"
req GET '/api/teacher/conversions?status=all' "$T1"
ok "ไม่มีงานแปลงถูกสร้างสำหรับ #$ID_ONE" "no" \
  "$(printf '%s' "$BODY" | jq -e "any(.[]; .workId == $ID_ONE)" >/dev/null 2>&1 && echo yes || echo no)"

# ============================================================
section "5) แปลงจริง — ไทยทั่วไป 3 หน้า (มีชั้นข้อความ ไม่ต้อง OCR)"
# ============================================================
req POST /api/teacher/conversions "$T1" "{\"workId\":$ID_NORMAL}"
ok "สั่งแปลง #$ID_NORMAL → สถานะ processing ทันที" "200|processing" "$CODE|$(jq1 '.status')"
ok "ตรวจแล้วไม่ต้องใช้ OCR (มีชั้นข้อความอยู่แล้ว)" "false" "$(jq1 '.neededOcr')"
okhas "ปูมการทำงานเริ่มบันทึกแล้ว (log)" "เริ่มงานแปลงงาน" "$BODY"
CONV_NORMAL=$(jq1 '.id')
req GET "/api/teacher/works/$ID_NORMAL" "$T1"
ok "สถานะผลงานเปลี่ยนเป็น กำลังแปลง" "converting" "$(jq1 '.status')"

waitconv "$CONV_NORMAL" "$T1"
ok "งานแปลง #$CONV_NORMAL จบสำเร็จ (poll รอจนจบ)" "success" "$LAST_STATUS"
BODY="$FINAL_BODY"
ok "ครบทั้ง 5 ขั้นตอน" "5" "$(jq1 '.stepsDone')"
ok "progress ถึง 100" "100" "$(jq1 '.progress')"
ok "ต้องใช้ OCR = false ตลอดสาย" "false" "$(jq1 '.neededOcr')"
ok "EPUBCheck ผ่าน: 0 errors 0 warnings" "0|0" "$(jq1 '.epubcheck.errors')|$(jq1 '.epubcheck.warnings')"
okhas "ปูมมีขั้นตอน pdf2epubEX" "pdf2epubEX" "$(jq1 '.log | join("\n")')"
okhas "ปูมมีขั้นตอน EPUBCheck" "EPUBCheck" "$(jq1 '.log | join("\n")')"
okhas "ปูมมีขั้นตอนเผยแพร่" "เผยแพร่" "$(jq1 '.log | join("\n")')"

req GET "/api/teacher/works/$ID_NORMAL" "$T1"
ok "ผลงาน #$ID_NORMAL เผยแพร่แล้ว (published)" "published" "$(jq1 '.status')"
ok "มีไฟล์ EPUB แนบผลงาน" "$ID_NORMAL.epub" "$(jq1 '.epub.fileName')"

ok "ไฟล์ EPUB เก็บจริงที่ storage/epub/$ID_NORMAL.epub" "yes" \
  "$([ -s "$ROOT/storage/epub/$ID_NORMAL.epub" ] && echo yes || echo no)"
EPUB_NORMAL_SIZE=$(stat -c%s "$ROOT/storage/epub/$ID_NORMAL.epub" 2>/dev/null || echo 0)
ok "EPUB มีขนาดจริง > 10000 ไบต์" "yes" \
  "$([ "$EPUB_NORMAL_SIZE" -gt 10000 ] && echo yes || echo no)"

unzip_epub "$ROOT/storage/epub/$ID_NORMAL.epub" normal
OPF="$TMP/epub/normal/OEBPS/content.opf"
okhas "dc:identifier เป็น ebook-library-$ID_NORMAL (ตามรูปแบบระบบ)" \
  "ebook-library-$ID_NORMAL" "$(cat "$OPF" 2>/dev/null)"
okhas "dc:title เป็นชื่อเรื่องภาษาไทยที่ส่งมา" "โครงงานทดสอบการแปลงไทยทั่วไป" "$(cat "$OPF" 2>/dev/null)"
okhas "dc:language = th" "<dc:language>th</dc:language>" "$(cat "$OPF" 2>/dev/null)"
THAI_TEXT=$(sed -e 's/<[^>]*>/\n/g' "$TMP/epub/normal/OEBPS/mybook0001.xhtml" 2>/dev/null \
  | grep -P '[\p{Thai}]{4,}' | head -1)
ok "เนื้อหาหน้าแรกมีข้อความไทยจริง" "yes" "$([ -n "$THAI_TEXT" ] && echo yes || echo no)"
ok "ฝังฟอนต์ไทยใน EPUB (woff)" "yes" \
  "$(ls "$TMP/epub/normal/OEBPS/"*.woff >/dev/null 2>&1 && echo yes || echo no)"

dl "/api/library/$ID_NORMAL/epub" /dev/null
ok "ดาวน์โหลด EPUB จากคลังสาธารณะ → 200" "200" "$CODE"
ok "Content-Type เป็น application/epub+zip" "application/epub+zip" "$(hdrval 'Content-Type')"
ok "ขนาดที่ดาวน์โหลดตรงกับไฟล์ในที่จัดเก็บ" "$EPUB_NORMAL_SIZE" "$(stat -c%s "$TMP/out.bin")"
req GET "/api/library/$ID_NORMAL" /dev/null
ok "ยอดดาวน์โหลดบันทึก = 1" "1" "$(jq1 '.downloadCount')"

# ============================================================
section "6) แปลงจริง — เอกสารสแกน 6 หน้า (ต้องผ่าน OCRmyPDF)"
# ============================================================
req POST /api/teacher/conversions "$T1" "{\"workId\":$ID_SCAN}"
ok "สั่งแปลง #$ID_SCAN → สถานะ processing" "200|processing" "$CODE|$(jq1 '.status')"
ok "ตรวจพบว่าต้องใช้ OCR (ไฟล์สแกนไม่มีชั้นข้อความ)" "true" "$(jq1 '.neededOcr')"
CONV_SCAN=$(jq1 '.id')

waitconv "$CONV_SCAN" "$T1"
ok "งานแปลง OCR #$CONV_SCAN จบสำเร็จ" "success" "$LAST_STATUS"
BODY="$FINAL_BODY"
ok "ครบทั้ง 5 ขั้นตอน" "5" "$(jq1 '.stepsDone')"
ok "progress ถึง 100" "100" "$(jq1 '.progress')"
ok "neededOcr = true" "true" "$(jq1 '.neededOcr')"
ok "EPUBCheck ผ่าน: 0 errors" "0" "$(jq1 '.epubcheck.errors')"
LOG_ALL="$(jq1 '.log | join("\n")')"
okhas "ปูมมีขั้นตอน OCRmyPDF" "OCRmyPDF" "$LOG_ALL"
okhas "ปูมระบุใช้ Tesseract ภาษาไทย+อังกฤษ" "ภาษาไทย+อังกฤษ" "$LOG_ALL"
printf '     (ข้อมูลเพิ่มเติม: เห็นสถานะ processing ระหว่างแปลง = %s, stepsDone สูงสุดที่เห็น = %s)\n' \
  "$SEEN_PROCESSING" "$MAX_STEPS"

req GET "/api/teacher/works/$ID_SCAN" "$T1"
ok "ผลงาน #$ID_SCAN เผยแพร่แล้ว" "published" "$(jq1 '.status')"
ok "ไฟล์ EPUB เก็บจริงที่ storage/epub/$ID_SCAN.epub" "yes" \
  "$([ -s "$ROOT/storage/epub/$ID_SCAN.epub" ] && echo yes || echo no)"

unzip_epub "$ROOT/storage/epub/$ID_SCAN.epub" scan
THAI_OCR=$(find "$TMP/epub/scan/OEBPS" -name '*.xhtml' -print0 2>/dev/null \
  | xargs -0 sed -e 's/<[^>]*>/\n/g' 2>/dev/null \
  | grep -P '[\p{Thai}]{4,}' | head -1)
ok "ข้อความไทยที่ OCR ได้ถูกฝังใน EPUB จริง" "yes" "$([ -n "$THAI_OCR" ] && echo yes || echo no)"

# ============================================================
section "7) แปลงจริง — เอกสารตารางและรูปภาพ"
# ============================================================
req POST /api/teacher/conversions "$T1" "{\"workId\":$ID_TABLE}"
ok "สั่งแปลง #$ID_TABLE → สถานะ processing" "200|processing" "$CODE|$(jq1 '.status')"
ok "ไฟล์นี้ไม่ต้องใช้ OCR" "false" "$(jq1 '.neededOcr')"
CONV_TABLE=$(jq1 '.id')

waitconv "$CONV_TABLE" "$T1"
ok "งานแปลง #$CONV_TABLE จบสำเร็จ" "success" "$LAST_STATUS"
BODY="$FINAL_BODY"
ok "EPUBCheck ผ่าน: 0 errors" "0" "$(jq1 '.epubcheck.errors')"
req GET "/api/teacher/works/$ID_TABLE" "$T1"
ok "ผลงาน #$ID_TABLE เผยแพร่แล้ว" "published" "$(jq1 '.status')"
unzip_epub "$ROOT/storage/epub/$ID_TABLE.epub" table
ok "EPUB เก็บภาพหน้าปก (cover.png)" "yes" \
  "$([ -s "$TMP/epub/table/OEBPS/cover.png" ] && echo yes || echo no)"

# ============================================================
section "8) ผลลัพธ์รวมและความถูกต้องของข้อมูล"
# ============================================================
req GET '/api/teacher/conversions?status=success' "$T1"
ok "ประวัติแปลงกรองสถานะ success มีครบ 3 งานใหม่" "yes" \
  "$(printf '%s' "$BODY" | jq -e "any(.[]; .workId == $ID_NORMAL) and any(.[]; .workId == $ID_SCAN) and any(.[]; .workId == $ID_TABLE)" >/dev/null 2>&1 && echo yes || echo no)"
ok "รายการประวัติส่ง progress กลับมาด้วย" "yes" \
  "$(printf '%s' "$BODY" | jq -e 'all(.[]; .progress != null)' >/dev/null 2>&1 && echo yes || echo no)"

req POST "/api/teacher/conversions/$CONV_NORMAL/retry" "$T1" '{}'
ok "สั่งแปลงใหม่งานที่สำเร็จแล้ว → 400" "400|สั่งแปลงใหม่ได้เฉพาะงานที่ล้มเหลว" \
  "$CODE|$(jq1 '.error')"

ok "โฟลเดอร์ temp ไม่มีไฟล์ค้างหลังงานแปลงทั้งหมด" "yes" \
  "$([ -z "$(ls -A "$ROOT/storage/temp" | grep -v '^\.gitkeep$')" ] && echo yes || echo no)"

EPUB_COUNT=$(ls "$ROOT/storage/epub"/*.epub 2>/dev/null | wc -l)
ok "ที่จัดเก็บ EPUB รวม 7 ไฟล์ (seed 4 + แปลงใหม่ 3)" "7" "$EPUB_COUNT"

req POST /api/auth/login "$A" '{"username":"admin","password":"demo1234"}'
req GET /api/admin/storage "$A"
ok "ภาพรวมแอดมิน: นับ EPUB 7 ไฟล์" "7" "$(jq1 '.epubCount')"
req GET /api/admin/dashboard "$A"
ok "แดชบอร์ดแอดมิน: ผลงานเผยแพร่รวม 7 (seed 4 + ใหม่ 3)" "7" "$(jq1 '.works.published')"
ok "แดชบอร์ดแอดมิน: งานกำลังแปลงเหลือ 0 (seed #205 ถูกกู้เป็น failed ตอนบูต)" "0" "$(jq1 '.works.converting')"
req GET /api/library /dev/null
ok "คลังสาธารณะเพิ่มเป็น 7 เล่ม" "7" "$(jq1 '.total')"

# ตรวจฐานข้อมูลโดยตรง (constraints ของตาราง conversions)
if podman container exists ebook-pg >/dev/null 2>&1; then
  DB_ROW=$(podman exec ebook-pg psql -U postgres -d ebook_library -At \
    -c "SELECT status || '|' || coalesce(output_file_id::text,'NULL') || '|' || coalesce(error_message,'NULL') FROM conversions WHERE id = $CONV_NORMAL" 2>/dev/null)
  ok "DB: งานสำเร็จมี output_file_id และไม่มี error_message" "yes" \
    "$(printf '%s' "$DB_ROW" | grep -qE '^success\|[0-9]+\|NULL$' && echo yes || echo no)"
  DB_EPUB=$(podman exec ebook-pg psql -U postgres -d ebook_library -At \
    -c "SELECT f.original_name FROM files f JOIN conversions c ON c.output_file_id = f.id WHERE c.id = $CONV_SCAN" 2>/dev/null)
  ok "DB: ไฟล์ผลลัพธ์งาน OCR ชื่อ $ID_SCAN.epub" "$ID_SCAN.epub" "$DB_EPUB"
fi

# ============================================================
section "สรุปผลการทดสอบ"
# ============================================================
printf '\nผ่าน: %d รายการ\nไม่ผ่าน: %d รายการ\nรวม: %d รายการ\n' \
  "$PASS" "$FAIL" "$((PASS+FAIL))"
if [ "$FAIL" -gt 0 ]; then
  printf '\n===> มีรายการที่ไม่ผ่าน กรุณาตรวจรายการ FAIL ด้านบน\n'
  exit 1
fi
printf '\n===> ผ่านการทดสอบทั้งหมด\n'
exit 0
