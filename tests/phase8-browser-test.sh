#!/usr/bin/env bash
# ============================================================
# tests/phase8-browser-test.sh — ทดสอบหน้าเว็บจริงด้วย Chrome headless (Phase 8)
# ------------------------------------------------------------
# วิธีใช้ (ต้องรันหลัง phase8-e2e-test.sh เพื่อให้มีผลงาน #113 เผยแพร่แล้ว):
#   ./tests/phase8-browser-test.sh | tee tests/phase8-browser-test-results.txt
#
# สิ่งที่ตรวจ:
#   ส่วน B — dump DOM หน้าจริงทุกบทบาท (login ผ่านหน้า bridge
#            __bridge8.html ใน Chrome run เดียวกัน เพราะ session cookie
#            เป็นแบบ session ไม่ persist ข้ามการรัน)
#   ส่วน C — responsive มือถือ 390px ผ่าน harness __resp8.html
#            (โหลดหน้าใน iframe 390px วัด scrollWidth)
#   + บันทึกภาพหลักฐานลง tests/screenshots/phase8/
#
# harness (__bridge8/__resp8) เก็บถาวรที่ tests/harness/phase8/ —
# สคริปต์คัดลอกเข้า public/ ชั่วคราวตอนเริ่มและลบออกอัตโนมัติเมื่อจบ
# (exit ทุกกรณี) webroot จึงสะอาดตอนไม่ได้ทดสอบ
# → $BASE ต้องเป็นเซิร์ฟเวอร์ที่ serve public/ ของ repo นี้เท่านั้น
#
# หมายเหตุ:
# - Chrome headless ไม่ยิง requestAnimationFrame (ตัวอ่าน epub.js ใช้ rAF
#   เป็น tick ของคิวงาน) → หน้า read.html ตรวจได้เฉพาะชื่อเรื่องจาก API
#   และกล่องข้อผิดพลาดที่ยังซ่อนอยู่ — ในเบราว์เซอร์จริงแสดงหน้าหนังสือปกติ
#   (พิสูจน์ด้วย Calibre แล้วใน phase7) — เป็น known quirk ของ headless
# ============================================================
set -u
BASE="${BASE:-http://127.0.0.1:3000}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
SHOT="$ROOT/tests/screenshots/phase8"
HARNESS="$ROOT/tests/harness/phase8"
mkdir -p "$SHOT"

# ---------- ติดตั้ง harness ชั่วคราวเข้า public/ ----------
# __bridge8/__resp8 ต้องเป็นไฟล์จริงใน webroot (session cookie ไม่ persist
# ข้ามการรัน Chrome + CSP บล็อก inline script) — คัดลอกจาก
# tests/harness/phase8/ แล้วลบทิ้งอัตโนมัติเมื่อจบสคริปต์ (ดู trap ด้านล่าง)
for f in "$HARNESS/__bridge8.html" "$HARNESS/js/__bridge8.js" \
         "$HARNESS/__resp8.html" "$HARNESS/js/__resp8.js"; do
  [ -f "$f" ] || { echo "ไม่พบไฟล์ harness: $f"; exit 1; }
done
cp "$HARNESS/__bridge8.html" "$ROOT/public/__bridge8.html"
cp "$HARNESS/js/__bridge8.js" "$ROOT/public/js/__bridge8.js"
cp "$HARNESS/__resp8.html" "$ROOT/public/__resp8.html"
cp "$HARNESS/js/__resp8.js" "$ROOT/public/js/__resp8.js"

# ---------- เก็บกวาดอัตโนมัติเมื่อจบ (exit ทุกกรณี) ----------
trap 'rm -f "$ROOT/public/__bridge8.html" "$ROOT/public/js/__bridge8.js" "$ROOT/public/__resp8.html" "$ROOT/public/js/__resp8.js"; rm -rf "$TMP"' EXIT

PASS=0; FAIL=0
CHROME="${CHROME:-google-chrome}"

# ---------- ตัวช่วย ----------
ok() { # คำอธิบาย ค่าที่คาดหวัง ค่าที่ได้จริง
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     คาดหวัง: %s\n     ได้รับ : %s\n' "$1" "$2" "$3"; fi
}
okhas() { # คำอธิบาย ข้อความที่ต้องมี ค่าที่ได้จริง
  if printf '%s' "$3" | grep -qF "$2"; then PASS=$((PASS+1)); printf 'PASS  %s\n' "$1"
  else FAIL=$((FAIL+1))
    printf 'FAIL  %s\n     ต้องมีคำว่า: %s\n     ได้รับ (บางส่วน): %s\n' "$1" "$2" "$(printf '%s' "$3" | head -c 300)"; fi
}
section() { printf '\n===== %s =====\n' "$1"; }

# โหลดหน้าผ่าน Chrome headless → DOM อยู่ใน $DOM
# DOM URL [PROFILE] [BUDGET_MS]
getdom() {
  local url="$1" profile="${2:-$TMP/profile-anon}" budget="${3:-9000}"
  mkdir -p "$profile"
  DOM="$(timeout 90 "$CHROME" --headless=new --disable-gpu --no-sandbox \
    --hide-scrollbars --user-data-dir="$profile" \
    --virtual-time-budget="$budget" --dump-dom "$url" 2>/dev/null || true)"
}

# ถ่ายภาพหน้า (ผ่าน bridge ถ้าระบุผู้ใช้)
# shot FILE URL [USER] [W] [H] [BUDGET]
shot() {
  local file="$1" url="$2" user="${3:-}" w="${4:-1280}" h="${5:-900}" budget="${6:-9000}"
  local full="$url"
  if [ -n "$user" ]; then
    full="$BASE/__bridge8.html?u=$user&p=$url"
  else
    full="$BASE$url"
  fi
  timeout 90 "$CHROME" --headless=new --disable-gpu --no-sandbox \
    --hide-scrollbars --user-data-dir="$TMP/profile-shot" \
    --virtual-time-budget="$budget" \
    --window-size="$w,$h" --screenshot="$file" "$full" >/dev/null 2>&1 || true
}

# ---------- ตรวจเซิร์ฟเวอร์ ----------
code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 3 "$BASE/api/health" 2>/dev/null || true)"
if [ "$code" != "200" ]; then
  echo "เซิร์ฟเวอร์ยังไม่พร้อมที่ $BASE (health=$code) — เปิดก่อนรันสคริปต์นี้"
  exit 1
fi

# ============================================================
section "B-1) หน้าสาธารณะ (ไม่ต้องล็อกอิน)"
# ============================================================
getdom "$BASE/index.html"
okhas "หน้าแรก: ฟอร์มเข้าสู่ระบบแสดงครบ" 'id="login-form"' "$DOM"
okhas "หน้าแรก: คำอธิบายระบบเป็นภาษาไทย" "ระบบคลังจัดเก็บเล่มโครงงานและงานวิจัย" "$DOM"

getdom "$BASE/library/index.html"
okhas "คลังสาธารณะ: สรุปผลการค้นหา = เผยแพร่แล้ว 5 เรื่อง" \
  'พบผลงานที่เผยแพร่แล้ว 5 เรื่อง' "$DOM"
okhas "คลังสาธารณะ: การ์ดเล่มใหม่ #113 (จาก E2E) แสดง" \
  'การทดสอบบูรณาการระบบระบบคลังเอกสาร' "$DOM"
okhas "คลังสาธารณะ: การ์ดใช้ปกจริงจาก API" 'src="/api/library/113/cover"' "$DOM"
okhas "คลังสาธารณะ: ป้ายสถานะ 'เผยแพร่แล้ว'" 'เผยแพร่แล้ว' "$DOM"

getdom "$BASE/library/book.html?id=113"
okhas "รายละเอียดเล่ม: ชื่อเรื่อง #113" \
  'id="book-title">การทดสอบบูรณาการระบบระบบคลังเอกสาร' "$DOM"
okhas "รายละเอียดเล่ม: จำนวนหน้า 3 หน้า" 'id="book-pages">3 หน้า' "$DOM"
okhas "รายละเอียดเล่ม: ยอดดาวน์โหลด 1 ครั้ง (จาก E2E)" 'id="book-downloads">1 ครั้ง' "$DOM"
okhas "รายละเอียดเล่ม: ปุ่มอ่านออนไลน์ชี้ไปตัวอ่าน" 'href="/library/read.html?id=113"' "$DOM"
okhas "รายละเอียดเล่ม: ปกใหญ่ใช้รูปจริง" 'src="/api/library/113/cover"' "$DOM"
okhas "รายละเอียดเล่ม: ขนาดไฟล์ EPUB แสดง" 'id="book-epub-size"' "$DOM"

getdom "$BASE/library/read.html?id=113" "$TMP/profile-anon" 12000
okhas "ตัวอ่าน: ชื่อเรื่องโหลดจาก API จริง" \
  'id="reader-title">การทดสอบบูรณาการระบบระบบคลังเอกสาร' "$DOM"
okhas "ตัวอ่าน: กล่องข้อผิดพลาดยังซ่อนอยู่ (โหลด EPUB ไม่ล้มเหลว)" \
  'id="reader-error" hidden' "$DOM"
okhas "ตัวอ่าน: ชื่อแท็บเอกสารเป็นชื่อเรื่อง (อ่านออนไลน์)" \
  'การทดสอบบูรณาการระบบระบบคลังเอกสาร (อ่านออนไลน์)' "$DOM"

# ============================================================
section "B-2) นักศึกษา (ล็อกอิน 66010001 ผ่าน bridge)"
# ============================================================
PS="$TMP/profile-student"
getdom "$BASE/__bridge8.html?u=66010001&p=/student/dashboard.html" "$PS" 12000
okhas "แดชบอร์ดนักศึกษา: ชื่อจริงจาก session" \
  'ยินดีต้อนรับ นายสมชาย ใจดี' "$DOM"
okhas "แดชบอร์ดนักศึกษา: สถิติรวม 5 ผลงาน" 'id="stat-total">5' "$DOM"
okhas "แดชบอร์ดนักศึกษา: เผยแพร่แล้ว 2 เล่ม" 'id="stat-published">2' "$DOM"
okhas "แดชบอร์ดนักศึกษา: ตารางล่าสุดมีเล่ม E2E" \
  'การทดสอบบูรณาการระบบระบบคลังเอกสาร' "$DOM"

getdom "$BASE/student/my-works.html" "$PS"
N_WORKS="$(printf '%s' "$DOM" | grep -o 'class="work-item"' | wc -l | tr -d ' ')"
ok "ผลงานของฉัน: การ์ด 5 รายการ (+1 template ที่ซ่อนอยู่)" "6" "$N_WORKS"
okhas "ผลงานของฉัน: ความคิดเห็นอนุมัติของอาจารย์แสดง" \
  'แก้ไขครบถ้วนแล้ว ผ่านการตรวจ' "$DOM"
okhas "ผลงานของฉัน: ประวัติการส่งแก้ไขรอบ 2 (โน้ต)" \
  'เพิ่มรูปและตารางประกอบครบทุกบทแล้ว' "$DOM"
okhas "ผลงานของฉัน: ชื่อไฟล์รอบ 1 ภาษาไทยแสดงในประวัติ" \
  'โครงงานบูรณาการระบบ.pdf' "$DOM"
okhas "ผลงานของฉัน: ชื่อไฟล์รอบ 2 แสดงในประวัติ" \
  'thai-tables-images.pdf' "$DOM"
okhas "ผลงานของฉัน: ปุ่มดูในคลังของเล่มที่เผยแพร่แล้ว" \
  'href="/library/book.html?id=113"' "$DOM"

# ============================================================
section "B-3) อาจารย์ (ล็อกอิน teacher1 ผ่าน bridge)"
# ============================================================
PT="$TMP/profile-teacher"
getdom "$BASE/__bridge8.html?u=teacher1&p=/teacher/dashboard.html" "$PT" 12000
okhas "แดชบอร์ดอาจารย์: งานรอตรวจ 3 ชิ้น (หลัง E2E)" \
  'id="stat-pending-review">3' "$DOM"
okhas "แดชบอร์ดอาจารย์: ตารางกลุ่มที่ดูแลแสดง" 'ดูแลโดยตรง' "$DOM"

getdom "$BASE/teacher/conversions.html" "$PT"
okhas "หน้าแปลง E-Book: ตารางผลงานอนุมัติแล้วมีเล่ม E2E" \
  'การทดสอบบูรณาการระบบระบบคลังเอกสาร' "$DOM"
okhas "หน้าแปลง E-Book: ประวัติการแปลงแสดงผลสำเร็จ" 'สำเร็จ' "$DOM"
okhas "หน้าแปลง E-Book: เล่มที่เผยแพร่แล้วระบุไม่ต้องสั่งซ้ำ" \
  'อยู่ในกระบวนการแปลง/เผยแพร่แล้ว' "$DOM"

getdom "$BASE/teacher/group-library.html" "$PT"
okhas "คลังกลุ่ม: เห็นเล่ม E2E เผยแพร่แล้ว" \
  'การทดสอบบูรณาการระบบระบบคลังเอกสาร' "$DOM"

# ============================================================
section "B-4) ผู้ดูแลระบบ (ล็อกอิน admin ผ่าน bridge)"
# ============================================================
PA="$TMP/profile-admin"
getdom "$BASE/__bridge8.html?u=admin&p=/admin/dashboard.html" "$PA" 12000
okhas "แดชบอร์ดแอดมิน: ผลงานรวม 13" 'id="stat-works">13' "$DOM"
okhas "แดชบอร์ดแอดมิน: เผยแพร่แล้ว 5" 'id="stat-published">5' "$DOM"
okhas "แดชบอร์ดแอดมิน: สถานะเชื่อมฐานข้อมูลจริง" 'เชื่อมต่อปกติ' "$DOM"

getdom "$BASE/admin/audit-logs.html" "$PA"
N_LOGROWS="$(printf '%s' "$DOM" | grep -o 'class="log-row"' | wc -l | tr -d ' ')"
ok "บันทึกการใช้งาน: ตารางวาดแถวจริงจาก backend" "yes" \
  "$([ "$N_LOGROWS" -ge 1 ] 2>/dev/null && echo yes || echo no)"
okhas "บันทึกการใช้งาน: ตัวกรองกิจกรรมมีป้ายไทยครบทุกกลุ่ม" 'อนุมัติผลงาน' "$DOM"
okhas "บันทึกการใช้งาน: ตัวกรองดาวน์โหลดใช้รหัส action ตรง backend (download)" \
  'value="download">ดาวน์โหลด E-Book' "$DOM"

# ============================================================
section "B-5) คุมสิทธิ์ข้ามบทบาท (นักศึกษาเปิดหน้าแอดมิน)"
# ============================================================
getdom "$BASE/admin/dashboard.html" "$PS"
okhas "นักศึกษาเปิดหน้าแอดมิน → แสดงแผง 'ไม่มีสิทธิ์เข้าถึงหน้านี้' (ไม่ redirect หลุด session)" \
  'ไม่มีสิทธิ์เข้าถึงหน้านี้' "$DOM"
okhas "แผงปฏิเสธระบุชื่อบัญชี + ปุ่มกลับหน้าหลักของฉัน" 'กลับหน้าหลักของฉัน' "$DOM"

# ============================================================
section "C) Responsive มือถือ 390px (iframe + scrollWidth)"
# ============================================================
resp() { # USER PAGES_CSV LABEL
  local user="$1" pages="$2" label="$3"
  local url profile
  profile="$TMP/profile-resp-$label"
  if [ -n "$user" ]; then url="$BASE/__resp8.html?u=$user&p=$pages";
  else url="$BASE/__resp8.html?p=$pages"; fi
  getdom "$url" "$profile" 90000
  okhas "responsive $label: สรุปผลวัดครบทุกหน้า" 'สรุป responsive 390px:' "$DOM"
  printf '%s\n' "$DOM" | grep -oE '<li>[^<]*</li>' | sed 's/<[^>]*>//g' | sed 's/^/     /'
  N_PASS="$(printf '%s' "$DOM" | grep -oE 'ผ่าน [0-9]+/[0-9]+' | head -1 | grep -oE '[0-9]+/[0-9]+')"
  N_OK="${N_PASS%%/*}"; N_ALL="${N_PASS##*/}"
  if [ -z "$N_ALL" ]; then N_OK="?"; N_ALL="(วัดไม่ได้)"; fi
  ok "responsive $label: ไม่มีแถบเลื่อนแนวนอนทุกหน้า ($N_OK/$N_ALL)" "$N_ALL" "$N_OK"
}

resp "" "/index.html,/library/index.html,/library/book.html%3Fid%3D113,/library/read.html%3Fid%3D113" "สาธารณะ"
resp "66010001" "/student/dashboard.html,/student/my-works.html,/student/submit.html,/student/search.html" "นักศึกษา"
resp "teacher1" "/teacher/dashboard.html,/teacher/review.html,/teacher/conversions.html,/teacher/group-library.html,/teacher/students.html" "อาจารย์"
resp "admin" "/admin/dashboard.html,/admin/audit-logs.html,/admin/backup.html,/admin/storage.html,/admin/teachers.html,/admin/students.html,/admin/departments.html,/admin/permissions.html" "แอดมิน"

# ============================================================
section "ภาพหลักฐาน (tests/screenshots/phase8/)"
# ============================================================
shot "$SHOT/library-shelf.png" "/library/index.html"
ok "ภาพชั้นหนังสือบนจอเดสก์ท็อป" "yes" \
  "$([ -s "$SHOT/library-shelf.png" ] && echo yes || echo no)"
shot "$SHOT/book-detail.png" "/library/book.html?id=113"
ok "ภาพรายละเอียดเล่ม #113" "yes" \
  "$([ -s "$SHOT/book-detail.png" ] && echo yes || echo no)"
shot "$SHOT/reader.png" "/library/read.html?id=113" "" 1280 900 15000
ok "ภาพตัวอ่านออนไลน์" "yes" \
  "$([ -s "$SHOT/reader.png" ] && echo yes || echo no)"
shot "$SHOT/student-dashboard.png" "/student/dashboard.html" "66010001"
ok "ภาพแดชบอร์ดนักศึกษา" "yes" \
  "$([ -s "$SHOT/student-dashboard.png" ] && echo yes || echo no)"
shot "$SHOT/teacher-conversions.png" "/teacher/conversions.html" "teacher1"
ok "ภาพหน้าแปลง E-Book ของอาจารย์" "yes" \
  "$([ -s "$SHOT/teacher-conversions.png" ] && echo yes || echo no)"
shot "$SHOT/admin-audit-logs.png" "/admin/audit-logs.html" "admin"
ok "ภาพบันทึกการใช้งานของแอดมิน" "yes" \
  "$([ -s "$SHOT/admin-audit-logs.png" ] && echo yes || echo no)"

# ภาพมือถือ 390x844 (ผ่าน bridge เพื่อให้เป็นหน้าที่ล็อกอินแล้ว)
shot "$SHOT/mobile-library.png" "/library/index.html" "" 390 844
ok "ภาพคลังบนมือถือ (390px)" "yes" \
  "$([ -s "$SHOT/mobile-library.png" ] && echo yes || echo no)"
shot "$SHOT/mobile-student-dashboard.png" "/student/dashboard.html" "66010001" 390 844 15000
ok "ภาพแดชบอร์ดนักศึกษาบนมือถือ" "yes" \
  "$([ -s "$SHOT/mobile-student-dashboard.png" ] && echo yes || echo no)"
shot "$SHOT/mobile-teacher-dashboard.png" "/teacher/dashboard.html" "teacher1" 390 844 15000
ok "ภาพแดชบอร์ดอาจารย์บนมือถือ" "yes" \
  "$([ -s "$SHOT/mobile-teacher-dashboard.png" ] && echo yes || echo no)"
shot "$SHOT/mobile-admin-dashboard.png" "/admin/dashboard.html" "admin" 390 844 15000
ok "ภาพแดชบอร์ดแอดมินบนมือถือ" "yes" \
  "$([ -s "$SHOT/mobile-admin-dashboard.png" ] && echo yes || echo no)"

# ============================================================
printf '\n===== สรุปผล =====\n'
printf 'ผ่าน: %d / ทั้งหมด %d\n' "$PASS" "$((PASS+FAIL))"
if [ "$FAIL" -gt 0 ]; then
  printf 'ไม่ผ่าน: %d รายการ\n' "$FAIL"
  exit 1
fi
printf 'ทุกรายการผ่าน\n'
