#!/usr/bin/env bash
# ============================================================
# tests/phase5-api-test.sh — ทดสอบ API จริงของ Phase 5 (Backend Node.js + Express)
# ------------------------------------------------------------
# วิธีใช้ (สภาพแวดล้อมทดสอบด้วย Podman):
#   1) เปิด PostgreSQL + รัน migrate + seed + เปิดเซิร์ฟเวอร์ที่พอร์ต 3000
#   2) ./tests/phase5-api-test.sh | tee tests/phase5-api-test-results.txt
#
# หมายเหตุสำคัญ:
# - สคริปต์นี้ "แก้ไขข้อมูลจริง" (อนุมัติ/ส่งกลับ/สร้างบัญชี/สั่งแปลง/สำรอง-กู้คืน)
#   ถ้าต้องการรันซ้ำ ให้ล้างฐานข้อมูลแล้ว migrate + seed ใหม่ก่อนทุกครั้ง
# - ช่วงท้ายมีการทดสอบ Rate Limit ซึ่งจะล็อกการเข้าสู่ระบบจาก IP นี้
#   ชั่วคราว (~15 นาที) จึงต้องเป็นขั้นตอนสุดท้ายเสมอ
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
JARS="$(mktemp -d)"
TMP="$(mktemp -d)"
trap 'rm -rf "$JARS" "$TMP"' EXIT

PASS=0; FAIL=0; LOGIN_FAILS=0

# ---------- ตัวช่วย ----------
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

# ---------- ตรวจว่าเซิร์ฟเวอร์เปิดอยู่ ----------
req GET /api/health /dev/null
if [ "$CODE" != "200" ]; then
  echo "เซิร์ฟเวอร์ยังไม่พร้อมที่ $BASE (health=$CODE) — เปิดก่อนรันสคริปต์นี้"
  exit 1
fi

A="$JARS/admin.jar"      # ผู้ดูแลระบบ (admin)
T1="$JARS/teacher1.jar"  # อาจารย์แผนก 100 + สิทธิ์ดู 101
T2="$JARS/teacher2.jar"  # อาจารย์แผนก 101, 102
T3="$JARS/teacher3.jar"  # อาจารย์แผนก 103
S10="$JARS/student10.jar" # นักศึกษา 66010001 (แผนก 100)
S11="$JARS/student11.jar" # นักศึกษา 66010002 (ต้องเปลี่ยนรหัสครั้งแรก)

# ============================================================
section "1) ระบบ / การเข้าสู่ระบบ / เซสชัน"
# ============================================================
req GET /api/health /dev/null
ok "GET /api/health ตอบ 200 และเชื่อมฐานข้อมูลได้" '{"ok":true,"db":true}' "$BODY"

req GET /api/auth/me /dev/null
ok "me โดยไม่ล็อกอิน → 401" "401" "$CODE"
ok "ข้อความ 401 เป็นภาษาไทย" "ยังไม่ได้เข้าสู่ระบบ" "$(jq1 '.error')"

# ล็อกอินสำเร็จ + ตรวจคุกกี้เซสชัน
CODE=$(curl -sS -D "$TMP/headers.txt" -o "$TMP/out.bin" -w '%{http_code}' \
  -c "$A" -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"demo1234"}' "$BASE/api/auth/login" 2>/dev/null)
BODY=$(cat "$TMP/out.bin")
ok "ล็อกอิน admin/demo1234 → 200" "200" "$CODE"
ok "ข้อมูลผู้ใช้คืนมาเป็น JSON ถูกบทบาท" "admin" "$(jq1 '.user.role')"
ok "คุกกี้ชื่อ ebook.sid เป็น HttpOnly" "yes" \
  "$(grep -i '^set-cookie: ebook.sid' "$TMP/headers.txt" | grep -qi httponly && echo yes || echo no)"

req GET /api/auth/me "$A"
ok "me หลังล็อกอิน → 200 และเป็นบัญชี admin" "admin" "$(jq1 '.user.username')"

# ล็อกอินไม่สำเร็จ (รหัสผ่านผิด / ไม่มีผู้ใช้)
req POST /api/auth/login /dev/null '{"username":"admin","password":"ผิดพลาด"}'
LOGIN_FAILS=$((LOGIN_FAILS+1))
ok "รหัสผ่านผิด → 400 ข้อความไทย" "400|รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" \
  "$CODE|$(jq1 '.error')"
req POST /api/auth/login /dev/null '{"username":"ghost-user","password":"demo1234"}'
LOGIN_FAILS=$((LOGIN_FAILS+1))
ok "ผู้ใช้ไม่มีในระบบ → 400 ข้อความเดียวกัน (ป้องกันการสำรวจบัญชี)" \
  "400|รหัสผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" "$CODE|$(jq1 '.error')"

# บัญชีที่ต้องเปลี่ยนรหัสผ่านครั้งแรก
req POST /api/auth/login "$S11" '{"username":"66010002","password":"demo1234"}'
ok "ล็อกอินบัญช์ใหม่ได้ แต่ mustChangePassword = true" "true" "$(jq1 '.user.mustChangePassword')"
req GET /api/student/dashboard "$S11"
ok "ใช้ส่วนอื่นก่อนเปลี่ยนรหัส → 403" "403" "$CODE"
okhas "ข้อความบังคับเปลี่ยนรหัสผ่าน" "กรุณาเปลี่ยนรหัสผ่านก่อนใช้งานส่วนอื่น" "$BODY"
req POST /api/auth/change-password "$S11" \
  '{"oldPassword":"ผิด","newPassword":"Newpass1234"}'
ok "รหัสเดิมไม่ถูก → 400 ข้อความไทย" "400|รหัสผ่านเดิมไม่ถูกต้อง" "$CODE|$(jq1 '.error')"
req POST /api/auth/change-password "$S11" \
  '{"oldPassword":"demo1234","newPassword":"ง่ายเกิน"}'
ok "รหัสใหม่ไม่ผ่านกฎ → 400" "400" "$CODE"
okhas "กฎรหัสผ่านเป็นภาษาไทย" "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร" "$BODY"
req POST /api/auth/change-password "$S11" \
  '{"oldPassword":"demo1234","newPassword":"Newpass1234"}'
ok "เปลี่ยนรหัสผ่านสำเร็จ" "200|true" "$CODE|$(jq1 '.ok')"
req GET /api/student/dashboard "$S11"
ok "ใช้งานส่วนอื่นได้หลังเปลี่ยนรหัส" "200" "$CODE"
ok "mustChangePassword ถูกล้างแล้ว" "false" "$(jq1 '.user.mustChangePassword')"
req POST /api/auth/logout "$S11"
ok "ออกจากระบบ → {ok:true}" "200|true" "$CODE|$(jq1 '.ok')"
req GET /api/auth/me "$S11"
ok "me หลังออกจากระบบ → 401" "401" "$CODE"
req POST /api/auth/login /dev/null '{"username":"66010002","password":"demo1234"}'
LOGIN_FAILS=$((LOGIN_FAILS+1))
ok "รหัสผ่านเดิมใช้ไม่ได้อีก (เปลี่ยนจริง)" "400" "$CODE"

# ============================================================
section "2) คลังสาธารณะ (ไม่ต้องเข้าสู่ระบบ)"
# ============================================================
req GET /api/library /dev/null
ok "ชั้นหนังสือมี 4 เล่มที่เผยแพร่" "4|4" "$(jq1 '.total')|$(jq1 '.items | length')"
ok "ป้ายสถานะเป็นภาษาไทย" "เผยแพร่แล้ว" "$(jq1 '.items[0].statusLabel')"
req GET '/api/library?departmentId=103' /dev/null
ok "กรองตามแผนก (103 → 1 เล่ม คือ #109)" "1|109" \
  "$(jq1 '.total')|$(jq1 '.items[0].id')"
# curl ส่งอักขระไทยดิบใน URL ไม่ได้ (เบราว์เซอร์จะ encode ให้เอง) — ต้อง encode เหมือนเบราว์เซอร์
req GET "/api/library?q=$(jq -rn --arg x 'อาหาร' '$x|@uri')" /dev/null
ok "ค้นหาคำไทย 'อาหาร' เจอ 1 เล่ม" "1" "$(jq1 '.total')"
req GET '/api/library?year=2567' /dev/null
ok "กรองปีการศึกษา 2567 → 2 เล่ม" "2" "$(jq1 '.total')"
req GET '/api/library?docType=research' /dev/null
ok "กรองชนิดเอกสาร research ได้" "200" "$CODE"

req GET /api/library/101 /dev/null
ok "รายละเอียดเล่ม #101" "101|101.epub|2" \
  "$(jq1 '.id')|$(jq1 '.epub.fileName')|$(jq1 '.memberNames | length')"
ok "ยอดดาวน์โหลดเริ่มต้น 34 (จาก seed)" "34" "$(jq1 '.downloadCount')"
req GET /api/library/999 /dev/null
ok "เล่มที่ไม่มี → 404 ข้อความไทย" "404|ไม่พบข้อมูล" "$CODE|$(jq1 '.error')"
req GET /api/library/101/related /dev/null
ok "ผลงานที่เกี่ยวข้อง (แผนกเดียวกัน ไม่รวมตัวเอง) ≥ 1" "yes" \
  "$([ "$(jq1 'length')" -ge 1 ] 2>/dev/null && echo yes || echo no)"
req GET '/api/search?q=Arduino' /dev/null
ok "ค้นหา Arduino → #102" "1|102" "$(jq1 '.total')|$(jq1 '.items[0].id')"
req GET /api/departments /dev/null
ok "รายการแผนกครบ (มีแผนก 100 ระดับ department)" "yes" \
  "$(printf '%s' "$BODY" | jq -e 'any(.[]; .id == 100 and .level == "department")' >/dev/null 2>&1 && echo yes || echo no)"

# ดาวน์โหลด EPUB จริง
dl /api/library/101/epub /dev/null
ok "ดาวน์โหลด EPUB สาธารณะ → 200" "200" "$CODE"
ok "Content-Type เป็น application/epub+zip" "application/epub+zip" "$(hdrval 'Content-Type')"
ok "เนื้อไฟล์ EPUB มีขนาดจริง > 1000 ไบต์" "yes" \
  "$([ "$(stat -c%s "$TMP/out.bin")" -gt 1000 ] && echo yes || echo no)"
req GET /api/library/101 /dev/null
ok "ยอดดาวน์โหลดเพิ่มเป็น 35 หลังดาวน์โหลด" "35" "$(jq1 '.downloadCount')"
dl /api/library/103/epub /dev/null
ok "EPUB ของผลงานที่ยังไม่เผยแพร่ → 404" "404" "$CODE"
dl /api/library/101/pdf /dev/null
ok "ดาวน์โหลด PDF ต้นฉบับผลงานที่เผยแพร่ → 200" "200" "$CODE"
ok "Content-Type เป็น application/pdf" "application/pdf" "$(hdrval 'Content-Type')"
dl /api/library/103/pdf /dev/null
ok "PDF ของผลงานที่ยังไม่เผยแพร่ → 404" "404" "$CODE"

req GET /api/advisors "$A"
ok "รายชื่ออาจารย์ที่ปรึกษา (ต้องล็อกอิน) ≥ 1" "yes" \
  "$([ "$(jq1 'length')" -ge 1 ] 2>/dev/null && echo yes || echo no)"

# ============================================================
section "3) นักศึกษา — อัปโหลด PDF จริง (multipart)"
# ============================================================
req POST /api/auth/login "$S10" '{"username":"66010001","password":"demo1234"}'
ok "ล็อกอินนักศึกษา 66010001" "200|student" "$CODE|$(jq1 '.user.role')"
ok "นักศึกษาอยู่แผนก 100" "100" "$(jq1 '.user.departmentId')"
req GET /api/student/dashboard "$S10"
ok "แดชบอร์ดนักศึกษา: เป็นสมาชิก 4 ผลงาน" "4" "$(jq1 '.stats.total')"
req GET /api/student/works "$S10"
ok "ผลงานของฉัน = 4 รายการ" "4" "$(jq1 'length')"
req GET /api/student/works/102 "$S10"
ok "ดูผลงานที่ตนไม่ได้เป็นสมาชิก → 404" "404" "$CODE"

# เตรียมไฟล์ทดสอบชื่อภาษาไทย (ทดสอบชื่อไฟล์ UTF-8 ตลอดสาย)
cp "$ROOT/tests/fixtures/thai-multipage.pdf" "$TMP/โครงงานทดสอบระบบ.pdf"

up /api/student/works "$S10" \
  -F 'title=การทดสอบระบบอัปโหลดไฟล์ PDF จริง' \
  -F 'docType=project' \
  -F 'academicYear=2569' \
  -F 'abstract=บทคัดย่อภาษาไทยเพื่อทดสอบการอัปโหลดไฟล์จริงผ่าน multipart/form-data' \
  -F 'keywords=ทดสอบ, ระบบจริง, ไฟล์ PDF' \
  -F 'memberCodes=66010003' \
  -F "file=@$TMP/โครงงานทดสอบระบบ.pdf;type=application/pdf"
ok "อัปโหลดผลงานใหม่สำเร็จ → 200 และได้รหัส #113" "200|113" "$CODE|$(jq1 '.id')"
ok "สถานะเริ่มต้น 'รอตรวจ'" "submitted|รอตรวจ" "$(jq1 '.status')|$(jq1 '.statusLabel')"
ok "บันทึกชื่อไฟล์ต้นฉบับภาษาไทย" "โครงงานทดสอบระบบ.pdf" "$(jq1 '.file.fileName')"
ok "ตรวจว่าเป็นไฟล์ PDF จริง" "true" "$(jq1 '.fileChecks.isPdf')"
ok "อาจารย์ที่ปรึกษา fallback อาจารย์แผนกเดียวกัน" "อาจารย์สมศักดิ์ ใจดีทำ" "$(jq1 '.advisorName')"
NEWID=$(jq1 '.id')

ok "ไฟล์ถูกย้ายไปที่จัดเก็บจริง (storage/originals/113-r1.pdf)" "yes" \
  "$([ -s "$ROOT/storage/originals/113-r1.pdf" ] && echo yes || echo no)"
ok "โฟลเดอร์ temp ไม่มีไฟล์ค้างหลังอัปโหลดสำเร็จ" "yes" \
  "$([ -z "$(ls -A "$ROOT/storage/temp" | grep -v '^\.gitkeep$')" ] && echo yes || echo no)"
if podman container exists ebook-pg >/dev/null 2>&1; then
  DB_SHA=$(podman exec ebook-pg psql -U postgres -d ebook_library -At \
    -c "SELECT sha256 FROM files WHERE stored_name='113-r1.pdf'" 2>/dev/null)
  DISK_SHA=$(sha256sum "$ROOT/storage/originals/113-r1.pdf" | cut -d' ' -f1)
  ok "checksum sha256 ในฐานข้อมูลตรงกับไฟล์จริงบนดิสก์" "$DISK_SHA" "$DB_SHA"
  DB_SIZE=$(podman exec ebook-pg psql -U postgres -d ebook_library -At \
    -c "SELECT size_bytes FROM files WHERE stored_name='113-r1.pdf'" 2>/dev/null)
  ok "ขนาดไฟล์บันทึกถูกต้อง" "$(stat -c%s "$ROOT/storage/originals/113-r1.pdf")" "$DB_SIZE"
fi

# การตรวจสอบข้อมูลที่ส่งมา
up /api/student/works "$S10" \
  -F 'title=ทดสอบสมาชิกต่างแผนก' -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบ' -F 'memberCodes=66030001' \
  -F "file=@$ROOT/tests/fixtures/thai-multipage.pdf;type=application/pdf"
okhas "สมาชิกต่างแผนกถูกปฏิเสธพร้อมข้อความไทย" "อยู่คนละแผนกกับคุณ" "$BODY"
up /api/student/works "$S10" \
  -F 'title=ทดสอบรหัสที่ไม่มี' -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบ' -F 'memberCodes=99999999' \
  -F "file=@$ROOT/tests/fixtures/thai-multipage.pdf;type=application/pdf"
okhas "รหัสนักศึกษาที่ไม่มีบัญชีถูกปฏิเสธ" "ไม่มีบัญชีในระบบ" "$BODY"
printf 'นี่ไม่ใช่ไฟล์ PDF' > "$TMP/not-a-pdf.txt"
up /api/student/works "$S10" \
  -F 'title=ทดสอบไฟล์ไม่ใช่ PDF' -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบ' -F "file=@$TMP/not-a-pdf.txt;type=text/plain"
ok "ไฟล์ที่ไม่ใช่ PDF ถูกปฏิเสธ (400 ข้อความไทย)" \
  "400|รองรับเฉพาะไฟล์ PDF เท่านั้น" "$CODE|$(jq1 '.error')"
req POST /api/student/works "$S10" '{"title":"ส่งแบบไม่มีไฟล์","docType":"project","academicYear":"2569"}'
ok "ส่งแบบไม่แนบไฟล์ → 400 ข้อความไทย" "400|กรุณาแนบไฟล์ PDF ก่อนส่ง" "$CODE|$(jq1 '.error')"
up /api/student/works "$S10" \
  -F 'title=สั้น' -F 'docType=project' -F 'academicYear=2569' \
  -F 'abstract=ทดสอบ' \
  -F "file=@$ROOT/tests/fixtures/thai-multipage.pdf;type=application/pdf"
ok "ชื่อเรื่องสั้นเกินไป → 400" "400" "$CODE"
ok "ไฟล์ temp ถูกล้างเมื่อส่งไม่สำเร็จ" "yes" \
  "$([ -z "$(ls -A "$ROOT/storage/temp" | grep -v '^\.gitkeep$')" ] && echo yes || echo no)"
req GET "/api/student/works/$NEWID" "$S10"
ok "นักศึกษาดูผลงานตนเองได้ (พร้อมรอบที่ 1)" "1" "$(jq1 '.rounds | length')"

# ============================================================
section "4) อาจารย์ — คิวตรวจ / ตรวจผลงาน / จัดการนักศึกษา"
# ============================================================
req POST /api/auth/login "$T1" '{"username":"teacher1","password":"demo1234"}'
ok "ล็อกอิน teacher1" "200|teacher" "$CODE|$(jq1 '.user.role')"
ok "teacher1 ดูแลแผนก 100" "100" "$(jq1 '.user.departmentIds[0]')"
req GET /api/teacher/dashboard "$T1"
ok "แดชบอร์ดอาจารย์: เห็น 2 กลุ่ม (ดูแลเอง + ได้รับสิทธิ์)" "2" "$(jq1 '.groups | length')"
ok "รวมงานรอตรวจของแผนกที่มองเห็น (รอตรวจ 104,112,113 + ส่งกลับ 105)" "4" "$(jq1 '.stats.pendingReview')"
req GET /api/teacher/review-queue "$T1"
ok "คิวตรวจ = 4 ผลงาน (รอตรวจ 3 + ถูกส่งกลับ 1)" "4" "$(jq1 '.total')"
req GET /api/teacher/group-library "$T1"
ok "คลังกลุ่มเห็น 10 ผลงาน (แผนก 100 + 101)" "10" "$(jq1 '.total')"
req GET '/api/teacher/group-library?status=published&departmentId=101' "$T1"
ok "กรองคลังกลุ่มตามสถานะ+แผนกที่ได้รับสิทธิ์ (#107)" "1|107" \
  "$(jq1 '.total')|$(jq1 '.items[0].id')"
req GET /api/teacher/works/107 "$T1"
ok "เห็นผลงานแผนก 101 (สิทธิ์ข้ามแผนก)" "200|107" "$CODE|$(jq1 '.id')"
req GET /api/teacher/works/110 "$T1"
ok "ไม่เห็นผลงานแผนก 103 → 404" "404" "$CODE"
req GET /api/teacher/works/$NEWID "$T1"
ok "เห็นผลงานที่เพิ่งส่ง (#113)" "200|113" "$CODE|$(jq1 '.id')"
dl "/api/teacher/works/$NEWID/pdf" "$T1"
ok "พรีวิว PDF ของผลงานที่อัปโหลด → 200" "200" "$CODE"
ok "ส่งชื่อไฟล์ภาษาไทยผ่าน header (RFC 5987)" "yes" \
  "$(grep -qi "filename\*=UTF-8''" "$TMP/headers.txt" && echo yes || echo no)"
req POST /api/teacher/works/107/review "$T1" '{"decision":"approve","comment":"ลองตรวจข้ามสิทธิ์"}'
ok "ตรวจผลงานแผนกที่ได้รับสิทธิ์ 'ดู' เท่านั้น → 403" "403|คุณไม่มีสิทธิ์ตรวจผลงานของแผนกนี้" \
  "$CODE|$(jq1 '.error')"

req POST /api/teacher/works/104/review "$T1" \
  '{"decision":"return","comment":"บทที่ 2 ยังไม่ครบ กรุณาเพิ่มตัวอย่างระบบงานจริง"}'
ok "ส่งกลับผลงาน #104 สำเร็จ" "200|returned|ถูกส่งกลับ" \
  "$CODE|$(jq1 '.status')|$(jq1 '.statusLabel')"
req GET /api/teacher/works/104 "$T1"
ok "สถานะ #104 = ถูกส่งกลับ" "returned" "$(jq1 '.status')"

# นักศึกษาส่งแก้ไขรอบ 2 (อัปโหลดไฟล์จริง)
up "/api/student/works/104/resubmit" "$S10" \
  -F 'note=เพิ่มตัวอย่างระบบงานจริงตามคำแนะนำ' \
  -F "file=@$ROOT/tests/fixtures/thai-multipage.pdf;type=application/pdf"
ok "ส่งแก้ไขรอบที่ 2 สำเร็จ" "200|2|submitted" \
  "$CODE|$(jq1 '.currentRound')|$(jq1 '.status')"
ok "ไฟล์รอบ 2 เก็บจริงที่ storage/originals/104-r2.pdf" "yes" \
  "$([ -s "$ROOT/storage/originals/104-r2.pdf" ] && echo yes || echo no)"
ok "ไฟล์รอบ 1 ยังอยู่ (ไม่ถูกลบ)" "yes" \
  "$([ -s "$ROOT/storage/originals/104-r1.pdf" ] && echo yes || echo no)"
req POST /api/teacher/works/104/review "$T1" \
  '{"decision":"approve","comment":"แก้ไขครบถ้วนแล้ว ผ่านการตรวจ"}'
ok "อนุมัติ #104 สำเร็จ" "200|approved|อนุมัติแล้ว" \
  "$CODE|$(jq1 '.status')|$(jq1 '.statusLabel')"
req GET '/api/teacher/review-queue?status=submitted' "$T1"
ok "คิวตรวจเหลือ 2 (112,113)" "2" "$(jq1 '.total')"

req GET /api/teacher/students "$T1"
ok "รายชื่อนักศึกษาแผนก 100 = 4 คน" "4" "$(jq1 'length')"
req GET "/api/teacher/students?q=$(jq -rn --arg x 'สมชาย' '$x|@uri')" "$T1"
ok "ค้นหานักศึกษาด้วยชื่อไทย" "1" "$(jq1 'length')"
req POST /api/teacher/students "$T1" \
  '{"username":"66019999","fullname":"นายทดสอบ ระบบจริง","departmentId":100}'
ok "อาจารย์สร้างบัญชีนักศึกษาไม่ได้ (แอดมินเท่านั้น) → 403" \
  "403|เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้" "$CODE|$(jq1 '.error')"
req POST /api/admin/students "$A" \
  '{"username":"66019999","fullname":"นายทดสอบ ระบบจริง","departmentId":100}'
ok "แอดมินสร้างบัญชีนักศึกษาใหม่สำเร็จ (ต้องเปลี่ยนรหัสครั้งแรก)" "200|true" \
  "$CODE|$(jq1 '.mustChangePassword')"
GEN_PWD=$(jq1 '.generatedPassword')
ok "ระบบสร้างรหัสผ่านชั่วคราวให้" "yes" "$([ -n "$GEN_PWD" ] && [ "$GEN_PWD" != "null" ] && echo yes || echo no)"
NEW_STUDENT_ID=$(jq1 '.id')
req POST /api/admin/students "$A" \
  '{"username":"66019999","fullname":"ซ้ำ","departmentId":100}'
ok "รหัสนักศึกษาซ้ำ → 400" "400" "$CODE"
req POST "/api/teacher/students/$NEW_STUDENT_ID/reset-password" "$T1" '{}'
ok "ตั้งรหัสผ่านใหม่ให้นักศึกษาได้" "200|yes" \
  "$CODE|$([ -n "$(jq1 '.generatedPassword')" ] && echo yes || echo no)"
STUDENT_RESET_PWD=$(jq1 '.generatedPassword')
req POST "/api/teacher/students/$NEW_STUDENT_ID/toggle-active" "$T1" '{}'
ok "ปิดใช้งานบัญชีนักศึกษาได้" "200|false" "$CODE|$(jq1 '.active')"
req POST /api/auth/login /dev/null "{\"username\":\"66019999\",\"password\":\"$STUDENT_RESET_PWD\"}"
LOGIN_FAILS=$((LOGIN_FAILS+1))
ok "บัญชีที่ถูกปิด → 400 ข้อความไทย" "400|บัญชีนี้ถูกระงับการใช้งาน" "$CODE|$(jq1 '.error')"
req POST "/api/teacher/students/$NEW_STUDENT_ID/toggle-active" "$T1" '{}'
ok "เปิดใช้งานคืนได้" "200|true" "$CODE|$(jq1 '.active')"

# ============================================================
section "5) การแปลง E-Book (สถานะจริงในฐานข้อมูล)"
# ============================================================
# หมายเหตุ: /api/teacher/conversions/approved = ผลงานสถานะ approved/converting/
# published/convert_failed ในแผนกที่อาจารย์มองเห็น (ดูแล + ได้รับสิทธิ์ดู)
# teacher1 เห็นแผนก 100+101 → #101,102,103,104,106 (แผนก 100) + #107,111 (แผนก 101) = 7
req GET /api/teacher/conversions/approved "$T1"
ok "รายการผลงานที่สั่งแปลงได้ (ครบทุกสถานะที่เกี่ยวข้อง, แผนกที่มองเห็น) = 7" "7" "$(jq1 'length')"
req POST /api/teacher/conversions "$T1" '{"workId":104}'
ok "สั่งแปลง #104 → สถานะ processing" "200|processing" "$CODE|$(jq1 '.status')"
ok "งานแปลงต้องใช้ OCR (ไฟล์ที่อัปโหลดยังไม่มีข้อมูลชั้นข้อความ)" "true" "$(jq1 '.neededOcr')"
ok "ปูมการทำงาน 2 ข้อความแรก" "2" "$(jq1 '.log | length')"
CONV_ID=$(jq1 '.id')
if podman container exists ebook-pg >/dev/null 2>&1; then
  DB_STEPS=$(podman exec ebook-pg psql -U postgres -d ebook_library -At \
    -c "SELECT steps_done || '|' || progress FROM conversions WHERE id = $CONV_ID" 2>/dev/null)
  ok "ฐานข้อมูลบันทึกขั้นตอนแรก (steps_done=1, progress=10)" "1|10" "$DB_STEPS"
fi
req GET '/api/teacher/conversions?status=processing' "$T1"
ok "ประวัติแปลงกรองสถานะ processing เจองานใหม่" "yes" \
  "$(printf '%s' "$BODY" | jq -e "any(.[]; .id == $CONV_ID)" >/dev/null 2>&1 && echo yes || echo no)"
req GET "/api/teacher/conversions/$CONV_ID" "$T1"
ok "รายละเอียดงานแปลง (มีไฟล์รอบล่าสุด)" "yes" \
  "$([ "$(jq1 '.file')" != "null" ] && echo yes || echo no)"
req GET /api/teacher/works/104 "$T1"
ok "สถานะผลงาน #104 เปลี่ยนเป็น กำลังแปลง" "converting|กำลังแปลง" \
  "$(jq1 '.status')|$(jq1 '.statusLabel')"
req POST "/api/teacher/conversions/$CONV_ID/retry" "$T1" '{}'
ok "สั่งแปลงใหม่งานที่ยังไม่ล้มเหลว → 400" "400|สั่งแปลงใหม่ได้เฉพาะงานที่ล้มเหลว" \
  "$CODE|$(jq1 '.error')"

req POST /api/auth/login "$T2" '{"username":"teacher2","password":"demo1234"}'
req POST /api/teacher/conversions "$T2" '{"workId":103}'
ok "teacher2 สั่งแปลงผลงานแผนก 100 (#103 สถานะ approved) → 403 ข้อความไทย" \
  "403|คุณไม่มีสิทธิ์สั่งแปลงผลงานของแผนกนี้" "$CODE|$(jq1 '.error')"
req GET /api/teacher/conversions "$T2"
ok "teacher2 เห็นเฉพาะประวัติแปลงของแผนกตน (107,108)" "2" "$(jq1 'length')"
req GET '/api/teacher/conversions?status=failed' "$T2"
ok "กรองประวัติแปลงที่ล้มเหลว (#108)" "1|108" "$(jq1 'length')|$(jq1 '.[0].workId')"

# ============================================================
section "6) การป้องกันสิทธิ์ข้ามบทบาท / 404 / ความปลอดภัย"
# ============================================================
req GET /api/teacher/dashboard "$S10"
ok "นักศึกษาเข้าหน้าอาจารย์ → 403" "403|ไม่มีสิทธิ์เข้าถึงส่วนนี้" "$CODE|$(jq1 '.error')"
req GET /api/admin/dashboard "$T2"
ok "อาจารย์เข้าหน้าแอดมิน → 403" "403|ไม่มีสิทธิ์เข้าถึงส่วนนี้" "$CODE|$(jq1 '.error')"
req GET /api/student/dashboard /dev/null
ok "ไม่ล็อกอินเข้าหน้านักศึกษา → 401" "401|ยังไม่ได้เข้าสู่ระบบ" "$CODE|$(jq1 '.error')"
req GET /api/teacher/students "$S10"
ok "นักศึกษาเรียกรายชื่อนักศึกษา → 403" "403" "$CODE"
req GET /api/teacher/students /dev/null
ok "ไม่ล็อกอินเรียกรายชื่อนักศึกษา → 401" "401" "$CODE"
req GET /api/nonexistent /dev/null
ok "API ที่ไม่มี → 404 แบบ JSON" "404|ไม่พบข้อมูล" "$CODE|$(jq1 '.error')"
CODE=$(curl -sS -o "$TMP/out.bin" -w '%{http_code}' "$BASE/" 2>/dev/null)
ok "หน้าแรก (/) เสิร์ฟได้ 200" "200" "$CODE"
okhas "หน้าแรกมีข้อความไทย" "คลัง" "$(cat "$TMP/out.bin")"
CODE=$(curl -sS -o "$TMP/out.bin" -w '%{http_code}' "$BASE/no-such-page" 2>/dev/null)
ok "หน้าเว็บที่ไม่มี → 404" "404" "$CODE"
curl -sS -D "$TMP/headers.txt" -o /dev/null "$BASE/api/library" 2>/dev/null
ok "header ป้องกัน (X-Content-Type-Options: nosniff)" "nosniff" "$(hdrval 'X-Content-Type-Options')"
ok "header Content-Security-Policy มี" "yes" \
  "$(grep -qi '^content-security-policy:' "$TMP/headers.txt" && echo yes || echo no)"

# ============================================================
section "7) ผู้ดูแลระบบ — หน่วยงาน/บัญชี/สิทธิ์/ที่จัดเก็บ/บันทึก/สำรอง"
# ============================================================
req GET /api/admin/dashboard "$A"
ok "แดชบอร์ด: ผลงานรวม 13 (12 seed + อัปโหลดใหม่ 1)" "13" "$(jq1 '.works.total')"
CONV_NOW=$(jq1 '.works.converting')
ok "แดชบอร์ด: งานกำลังแปลงเหลือ 0-1 (seed #205 ถูกกู้เป็น failed ตอนบูต; #104 อาจจบแล้ว)" "yes" \
  "$([ "$CONV_NOW" -ge 0 ] 2>/dev/null && [ "$CONV_NOW" -le 1 ] && echo yes || echo no)"
ok "แดชบอร์ด: นักศึกษา 9 คน (8 seed + สร้างใหม่ 1)" "9" "$(jq1 '.users.students')"
ok "แดชบอร์ด: สิทธิ์ข้ามแผนกที่มีผล = 1" "1" "$(jq1 '.grantsCount')"
req GET /api/admin/departments/tree "$A"
ok "ต้นไม้หน่วยงาน (คณะ 2)" "2" "$(jq1 'length')"
req POST /api/admin/departments "$A" \
  '{"code":"105","name":"แผนกทดสอบระบบ","level":"department","parentId":10}'
ok "สร้างหน่วยงานใหม่สำเร็จ (id อัตโนมัติ 104, code 105)" "200|104|105" \
  "$CODE|$(jq1 '.id')|$(jq1 '.code')"
NEW_DEPT_ID=$(jq1 '.id')
req POST /api/admin/departments "$A" \
  '{"code":"105","name":"ซ้ำ","level":"department","parentId":10}'
ok "รหัสหน่วยงานซ้ำ → 400" "400" "$CODE"

req GET /api/admin/teachers "$A"
ok "รายชื่ออาจารย์ 3 คน" "3" "$(jq1 'length')"
req POST /api/admin/teachers "$A" \
  "{\"username\":\"teacher9\",\"fullname\":\"อาจารย์ทดสอบ ระบบ\",\"email\":\"t9@college.ac.th\",\"departmentIds\":[$NEW_DEPT_ID]}"
ok "สร้างบัญชีอาจารย์ใหม่สำเร็จ" "200|teacher" "$CODE|$(jq1 '.role')"
T9_PWD=$(jq1 '.generatedPassword'); T9_ID=$(jq1 '.id')
req POST /api/admin/teachers "$A" \
  "{\"username\":\"teacher9\",\"fullname\":\"ซ้ำ\",\"departmentIds\":[$NEW_DEPT_ID]}"
ok "ชื่อบัญชีอาจารย์ซ้ำ → 400 ข้อความไทย" "400|รหัสผู้ใช้นี้มีในระบบแล้ว" "$CODE|$(jq1 '.error')"

req POST /api/auth/login "$T3" '{"username":"teacher3","password":"demo1234"}'
req POST "/api/admin/teachers/4/departments" "$A" "{\"departmentIds\":[103,$NEW_DEPT_ID]}"
ok "ปรับแผนกที่ดูแลของ teacher3 ได้" "200" "$CODE"
req GET /api/auth/me "$T3"
ok "teacher3 (เซสชันเดิม) เห็นแผนกใหม่ทันที [103,แผนกใหม่]" "103,$NEW_DEPT_ID" "$(jq1 '.user.departmentIds | join(",")')"
req POST "/api/admin/teachers/4/departments" "$A" '{"departmentIds":[103]}'
ok "คืนแผนกที่ดูแลเดิมให้ teacher3" "200" "$CODE"

req POST "/api/admin/teachers/$T9_ID/reset-password" "$A" '{}'
ok "ตั้งรหัสผ่านใหม่ให้อาจารย์ได้" "200|yes" \
  "$CODE|$([ -n "$(jq1 '.generatedPassword')" ] && echo yes || echo no)"
T9_RESET_PWD=$(jq1 '.generatedPassword')
req POST "/api/admin/teachers/$T9_ID/toggle-active" "$A" '{}'
ok "ปิดใช้งานบัญชีอาจารย์ได้" "200|false" "$CODE|$(jq1 '.active')"
req POST /api/auth/login /dev/null "{\"username\":\"teacher9\",\"password\":\"$T9_RESET_PWD\"}"
LOGIN_FAILS=$((LOGIN_FAILS+1))
ok "อาจารย์ที่ถูกปิดล็อกอินไม่ได้" "400|บัญชีนี้ถูกระงับการใช้งาน" "$CODE|$(jq1 '.error')"
req POST "/api/admin/teachers/$T9_ID/toggle-active" "$A" '{}'
ok "เปิดใช้งานคืน" "200|true" "$CODE|$(jq1 '.active')"

# --- บัญชีนักศึกษา: แอดมินสร้าง/ลบได้ทุกแผนก ---
req GET /api/admin/students "$A"
ok "แอดมินเห็นรายชื่อนักศึกษาทุกแผนก" "9" "$(jq1 'length')"
req POST /api/admin/students "$A" \
  '{"username":"66029999","fullname":"นายทดสอบ ลบได้","departmentId":101}'
ok "แอดมินสร้างนักศึกษาแผนกอื่นได้" "200|student|101" \
  "$CODE|$(jq1 '.role')|$(jq1 '.departmentId')"
TMP_STUDENT_ID=$(jq1 '.id')
req DELETE "/api/admin/students/$TMP_STUDENT_ID" "$A"
ok "แอดมินลบบัญชีนักศึกษาที่ไม่มีผลงานได้" "200|true" "$CODE|$(jq1 '.ok')"
req DELETE /api/admin/students/10 "$A"
ok "ลบบัญชีนักศึกษาที่มีผลงาน → 409 พร้อมคำแนะนำ" "409" "$CODE"
okhas "ข้อความแนะนำให้ปิดใช้งานแทน" 'ใช้ "ปิดใช้งานบัญชี" แทน' "$(jq1 '.error')"

# --- บัญชีอาจารย์: ลบได้เฉพาะบัญชีที่ไม่มีข้อมูลผูก ---
req DELETE /api/admin/teachers/2 "$A"
ok "ลบอาจารย์ที่มีผลงาน/ประวัติตรวจ → 409" "409" "$CODE"
req POST /api/admin/teachers "$A" \
  "{\"username\":\"teacher-delete-me\",\"fullname\":\"อาจารย์ทดสอบลบ\",\"email\":\"td@college.ac.th\",\"departmentIds\":[$NEW_DEPT_ID]}"
ok "สร้างบัญชีอาจารย์ชั่วคราวสำหรับทดสอบลบ" "200|teacher" "$CODE|$(jq1 '.role')"
TMP_TEACHER_ID=$(jq1 '.id')
req DELETE "/api/admin/teachers/$TMP_TEACHER_ID" "$A"
ok "แอดมินลบบัญชีอาจารย์ที่ไม่มีข้อมูลผูกได้" "200|true" "$CODE|$(jq1 '.ok')"
req POST /api/teacher/students "$T1" \
  '{"username":"66029999","fullname":"นายทดสอบ","departmentId":100}'
ok "อาจารย์ยังสร้างบัญชีไม่ได้แม้ในแผนกตัวเอง → 403" \
  "403|เฉพาะผู้ดูแลระบบเท่านั้นที่สร้างบัญชีได้" "$CODE|$(jq1 '.error')"

# --- สิทธิ์ข้ามแผนก ---
req GET /api/admin/grants "$A"
ok "สิทธิ์ข้ามแผนกเริ่มต้น 1 รายการ (teacher1 ดู 101)" "1" "$(jq1 'length')"
req GET /api/teacher/group-library "$T3"
BEFORE_T3=$(jq1 '.total')
req POST /api/admin/grants "$A" \
  '{"userId":4,"departmentId":102,"level":"view","reason":"ทดสอบการให้สิทธิ์ข้ามแผนก"}'
ok "ให้สิทธิ์ teacher3 ดูแผนก 102 สำเร็จ" "200|view|102" \
  "$CODE|$(jq1 '.level')|$(jq1 '.departmentId')"
GRANT_ID=$(jq1 '.id')
req GET /api/teacher/group-library "$T3"
ok "teacher3 เห็นผลงานเพิ่มหลังได้รับสิทธิ์ (+1)" "$((BEFORE_T3+1))" "$(jq1 '.total')"
req POST /api/admin/grants "$A" \
  '{"userId":4,"departmentId":102,"level":"view","reason":"ซ้ำ"}'
ok "ให้สิทธิ์ซ้ำ → 400" "400|มีสิทธิ์นี้อยู่แล้วในระบบ" "$CODE|$(jq1 '.error')"
req POST /api/admin/grants "$A" \
  '{"userId":4,"departmentId":103,"level":"view","reason":"แผนกตัวเอง"}'
ok "ให้สิทธิ์แผนกที่ตนดูแลอยู่แล้ว → 400" "400|อาจารย์ท่านนี้ดูแลแผนกนี้อยู่แล้ว" \
  "$CODE|$(jq1 '.error')"
req DELETE "/api/admin/grants/$GRANT_ID" "$A"
ok "เพิกถอนสิทธิ์สำเร็จ" "200|true" "$CODE|$(jq1 '.ok')"
req GET /api/teacher/group-library "$T3"
ok "teacher3 กลับไปเห็นเท่าเดิมหลังเพิกถอน" "$BEFORE_T3" "$(jq1 '.total')"

# --- ข้อมูลจัดเก็บไฟล์ ---
req GET /api/admin/storage "$A"
ok "ภาพรวม: PDF 16 ไฟล์ (14 seed + 2 ที่อัปโหลด)" "16" "$(jq1 '.pdfCount')"
ok "ภาพรวม: EPUB 4 ไฟล์" "4" "$(jq1 '.epubCount')"
ok "ภาพรวม: ไม่มีไฟล์ไม่มีเจ้าของ" "0" "$(jq1 '.orphanCount')"
ok "ภาพรวม: สรุปรายแผนก 5 แผนก (4 เดิม + แผนกใหม่ที่ยังไม่มีไฟล์)" "5" "$(jq1 '.breakdown | length')"
req POST /api/admin/storage/scan "$A" '{}'
ok "สแกนครั้งแรก: ไม่พบไฟล์แปลกปลอม" "0" "$(jq1 'length')"

printf 'ไฟล์แปลกปลอมทดสอบ' > "$ROOT/storage/temp/stray-test-1234.pdf"
STRAY_SIZE=$(stat -c%s "$ROOT/storage/temp/stray-test-1234.pdf")
req POST /api/admin/storage/scan "$A" '{}'
ok "สแกนพบไฟล์แปลกปลอม 1 ไฟล์" "1" "$(jq1 'length')"
ok "รายงานชนิด/ขนาดถูกต้อง" "pdf|$STRAY_SIZE" \
  "$(jq1 '.[0].kind')|$(jq1 '.[0].sizeBytes')"
req POST /api/admin/storage/clean "$A" '{"fileIds":["temp/stray-test-1234.pdf"]}'
ok "ลบไฟล์แปลกปลอมสำเร็จ (removedCount/freedBytes)" \
  "1|$STRAY_SIZE" \
  "$(jq1 '.removedCount')|$(jq1 '.freedBytes')"
ok "ไฟล์ถูกลบจากดิสก์จริง" "yes" \
  "$([ ! -e "$ROOT/storage/temp/stray-test-1234.pdf" ] && echo yes || echo no)"

req POST /api/admin/storage/verify "$A" '{}'
ok "ตรวจความถูกต้อง: ตรวจครบ 20 ไฟล์" "20" "$(jq1 '.totalChecked')"
ok "พบ 18 ปัญหา (ไฟล์ seed ยังไม่มี checksum — ตามข้อมูลตั้งต้น)" "18" \
  "$(jq1 '.problems | length')"
# ทดสอบตรวจจับไฟล์เสียหาย: แก้ไขไฟล์ที่อัปโหลดจริง 1 ไบต์
printf 'X' >> "$ROOT/storage/originals/113-r1.pdf"
req POST /api/admin/storage/verify "$A" '{}'
ok "ตรวจจับ checksum ไม่ตรงหลังไฟล์ถูกแก้" "19" "$(jq1 '.problems | length')"
okhas "รายงานปัญหาเป็นภาษาไทย" "checksum ไม่ตรงกับไฟล์จริง" "$(jq1 '.problems[18].issue')"
cp "$ROOT/tests/fixtures/thai-multipage.pdf" "$ROOT/storage/originals/113-r1.pdf"
req POST /api/admin/storage/verify "$A" '{}'
ok "คืนไฟล์เดิมแล้วผ่านการตรวจอีกครั้ง" "18" "$(jq1 '.problems | length')"

# --- บันทึกการใช้งาน ---
req GET '/api/admin/logs?perPage=5' "$A"
ok "บันทึกการใช้งานแบ่งหน้า (หน้าละ 5)" "5|yes" \
  "$(jq1 '.items | length')|$([ "$(jq1 '.total')" -gt 10 ] && echo yes || echo no)"
req GET '/api/admin/logs?action=login_failed&perPage=10000' "$A"
ok "กรองบันทึก login_failed ได้ ≥ 3 รายการ (รหัสผิด×2 + รหัสเก่าหลังเปลี่ยน×1; บัญชีระงับไม่บันทึกตามสัญญา demo)" "yes" \
  "$([ "$(jq1 '.items | length')" -ge 3 ] && echo yes || echo no)"
okhas "รายละเอียดบันทึกระบุรหัสผู้ใช้ที่พยายาม" "พยายามเข้าสู่ระบบ" "$(jq1 '.items[0].detail')"
req GET /api/admin/logs/actions "$A"
ok "รายการกิจกรรมมีป้ายไทย" "yes" \
  "$(printf '%s' "$BODY" | grep -q 'เข้าสู่ระบบไม่สำเร็จ' && echo yes || echo no)"

req GET /api/admin/users "$A"
ok "รายชื่อผู้ใช้ทั้งหมด 14 บัญชี (12 seed + สร้างใหม่ 2)" "14" "$(jq1 'length')"

# --- สำรอง/กู้คืนข้อมูล ---
req GET /api/admin/backups "$A"
ok "ไฟล์สำรองเริ่มต้น (seed) 2 รายการ" "2" "$(jq1 'length')"
req POST /api/admin/backups/1/restore "$A" '{"confirmText":"ผิด"}'
ok "ยืนยันผิด → 400 ข้อความไทย" '400|กรุณาพิมพ์คำ "กู้คืน" ให้ถูกต้องเพื่อยืนยัน' \
  "$CODE|$(jq1 '.error')"
req POST /api/admin/backups/1/restore "$A" '{"confirmText":"กู้คืน"}'
ok "กู้คืนไฟล์สำรอง seed (ไม่มีไฟล์จริงบนดิสก์) → 404 ข้อความไทย" \
  "404" "$CODE"
okhas "ระบุว่าไม่พบไฟล์บนดิสก์" "ไม่พบไฟล์สำรองบนดิสก์" "$BODY"

req POST /api/admin/backups "$A" \
  '{"parts":["database","files"],"note":"สำรองเต็มรูปแบบก่อนทดสอบกู้คืน"}'
ok "สำรองข้อมูลจริง (pg_dump + tar) สำเร็จ" "200|yes" \
  "$CODE|$([ "$(jq1 '.sizeBytes')" -gt 1000 ] && echo yes || echo no)"
NEW_BACKUP_ID=$(jq1 '.id'); NEW_BACKUP_FILE=$(jq1 '.fileName')
ok "ไฟล์สำรอง .tar.gz อยู่ในโฟลเดอร์ backups/ จริง" "yes" \
  "$([ -s "$ROOT/backups/$NEW_BACKUP_FILE" ] && echo yes || echo no)"
req GET /api/admin/backups "$A"
ok "รายการสำรองเพิ่มเป็น 3" "3" "$(jq1 'length')"

req POST "/api/admin/backups/$NEW_BACKUP_ID/restore" "$A" '{"confirmText":"กู้คืน"}'
ok "กู้คืนข้อมูลจริง (pg_restore + คลายไฟล์) สำเร็จ" "200|true" "$CODE|$(jq1 '.ok')"

# หลังกู้คืน: ระบบยังใช้ได้ ข้อมูลครบตามตอนสำรอง
req POST /api/auth/login "$A" '{"username":"admin","password":"demo1234"}'
req GET /api/library /dev/null
ok "หลังกู้คืน: คลังสาธารณะยังครบ 4 เล่ม" "4" "$(jq1 '.total')"
req POST /api/auth/login "$S10" '{"username":"66010001","password":"demo1234"}'
req GET /api/student/works/113 "$S10"
ok "หลังกู้คืน: ผลงานที่อัปโหลย (#113) ยังอยู่ครบ" "200|113" "$CODE|$(jq1 '.id')"

# ============================================================
section "8) Rate limit การเข้าสู่ระบบ (ทดสอบสุดท้าย)"
# ============================================================
# พยายามเข้าสู่ระบบผิดพลาดต่อเนื่องจนระบบล็อกชั่วคราว
HIT429=no
for i in $(seq 1 30); do
  req POST /api/auth/login /dev/null '{"username":"admin","password":"wrong"}'
  if [ "$CODE" = "429" ]; then HIT429=yes; break; fi
done
ok "ล็อกอินผิดพลาดต่อเนื่อง → 429 ถูกล็อกชั่วคราว" "yes" "$HIT429"
okhas "ข้อความ 429 เป็นภาษาไทย" "พยายามเข้าสู่ระบบถี่เกินไป" "$BODY"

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
